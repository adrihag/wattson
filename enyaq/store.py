"""SQLite persistence: charge samples, endpoint snapshots, location trail, action audit log."""

import json
import sqlite3
import time
from pathlib import Path

SAMPLE_COLS = ["ts", "session", "soc", "power", "state", "ctype", "range_km", "remaining_min",
               "rate_kmh", "target", "energy_kwh"]


class Store:
    def __init__(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.executescript(
            """
            CREATE TABLE IF NOT EXISTS samples (
                ts REAL, session INTEGER, soc REAL, power REAL, state TEXT, ctype TEXT,
                range_km REAL, remaining_min REAL, rate_kmh REAL, target INTEGER, energy_kwh REAL);
            CREATE INDEX IF NOT EXISTS i_samples_ts ON samples(ts);
            CREATE TABLE IF NOT EXISTS snapshots (name TEXT PRIMARY KEY, ts REAL, body TEXT);
            CREATE TABLE IF NOT EXISTS locations (ts REAL, lat REAL, lon REAL, address TEXT);
            CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
            CREATE TABLE IF NOT EXISTS actions (ts REAL, name TEXT, params TEXT, ok INTEGER, detail TEXT);
            """
        )
        self.db.commit()

    def get_meta(self, key: str) -> str | None:
        row = self.db.execute("SELECT v FROM meta WHERE k=?", (key,)).fetchone()
        return row[0] if row else None

    def set_meta(self, key: str, value: str) -> None:
        self.db.execute("INSERT OR REPLACE INTO meta VALUES (?,?)", (key, value))
        self.db.commit()

    def clear_all(self) -> None:
        """Wipe collected data (used when leaving demo mode so fake data never mixes with the real car)."""
        self.db.executescript("DELETE FROM samples; DELETE FROM snapshots; DELETE FROM locations; DELETE FROM actions;")
        self.db.commit()

    def last_session_id(self) -> int:
        return self.db.execute("SELECT COALESCE(MAX(session), 0) FROM samples").fetchone()[0]

    def add_sample(self, s: dict) -> None:
        self.db.execute("INSERT INTO samples VALUES (?,?,?,?,?,?,?,?,?,?,?)", [s[c] for c in SAMPLE_COLS])
        self.db.commit()

    def history(self, hours: float) -> list[dict]:
        rows = self.db.execute("SELECT * FROM samples WHERE ts>? ORDER BY ts", (time.time() - hours * 3600,))
        return [dict(zip(SAMPLE_COLS, r)) for r in rows.fetchall()]

    def session_samples(self, session_id: int) -> list[dict]:
        rows = self.db.execute("SELECT * FROM samples WHERE session=? ORDER BY ts", (session_id,))
        return [dict(zip(SAMPLE_COLS, r)) for r in rows.fetchall()]

    def sessions(self) -> list[dict]:
        q = """SELECT session, MIN(ts), MAX(ts), MIN(soc), MAX(soc), MAX(power), MAX(energy_kwh),
                      AVG(CASE WHEN state='CHARGING' THEN power END)
               FROM samples WHERE session>0 GROUP BY session ORDER BY session DESC LIMIT 100"""
        keys = ["id", "start", "end", "soc_start", "soc_end", "peak_kw", "energy_kwh", "avg_kw"]
        return [dict(zip(keys, r)) for r in self.db.execute(q).fetchall()]

    def save_snapshot(self, name: str, ts: float, body: dict) -> None:
        self.db.execute("INSERT OR REPLACE INTO snapshots VALUES (?,?,?)", (name, ts, json.dumps(body)))
        self.db.commit()

    def load_snapshots(self) -> dict[str, dict]:
        return {n: {"ts": ts, "data": json.loads(b)} for n, ts, b in self.db.execute("SELECT * FROM snapshots")}

    def add_location(self, lat: float, lon: float, address: str | None) -> None:
        last = self.db.execute("SELECT lat, lon FROM locations ORDER BY ts DESC LIMIT 1").fetchone()
        if last and abs(last[0] - lat) < 1e-4 and abs(last[1] - lon) < 1e-4:
            return  # not moved (~10 m)
        self.db.execute("INSERT INTO locations VALUES (?,?,?,?)", (time.time(), lat, lon, address))
        self.db.commit()

    def locations(self, days: float) -> list[dict]:
        rows = self.db.execute("SELECT ts, lat, lon, address FROM locations WHERE ts>? ORDER BY ts",
                               (time.time() - days * 86400,))
        return [dict(zip(["ts", "lat", "lon", "address"], r)) for r in rows.fetchall()]

    def log_action(self, name: str, params: dict, ok: bool, detail: str) -> None:
        self.db.execute("INSERT INTO actions VALUES (?,?,?,?,?)",
                        (time.time(), name, json.dumps(params), int(ok), detail[:300]))
        self.db.commit()

    def actions(self, limit: int = 50) -> list[dict]:
        rows = self.db.execute("SELECT * FROM actions ORDER BY ts DESC LIMIT ?", (limit,))
        return [dict(zip(["ts", "name", "params", "ok", "detail"], r)) for r in rows.fetchall()]
