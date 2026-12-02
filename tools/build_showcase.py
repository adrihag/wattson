"""Builds the static showcase (vitrine) of the dashboard: dist-showcase/wattson/

The real interface (static/) runs unchanged against a fake API living in the browser (tools/showcase_mock.js),
fed with the same demo snapshots as the app's demo mode. Nothing here talks to a car or to a server.

    python tools/build_showcase.py
"""

import json
import re
import shutil
import sys
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from enyaq import __version__  # noqa: E402
from enyaq.sources import DemoSource  # noqa: E402

OUT = ROOT / "dist-showcase" / "wattson"
FILES = ["style.css", "app.js", "labels.js", "icons.js", "wattson.js", "favicon.png"]

BAR_CSS = """
.vitrine-bar{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;padding:9px 16px;font-size:13px;font-weight:600;
  color:var(--tx);background:linear-gradient(90deg,color-mix(in srgb,var(--ac) 22%,transparent),color-mix(in srgb,var(--pw) 18%,transparent));
  border-bottom:1px solid var(--line);text-align:center}
.vitrine-bar b{color:var(--ac)}
.vitrine-bar span{color:var(--dim);font-weight:500}
"""
BAR_HTML = ('<div class="vitrine-bar" role="note"><b>Version vitrine</b> · tout est simulé, aucune voiture n\'est connectée. '
            '<span>Clique sur Wattson, lance un préchauffage, change son look dans l\'onglet « Wattson ».</span></div>')


def demo_snapshots() -> dict:
    hub = SimpleNamespace(settings=SimpleNamespace(battery_kwh=77), store=None)
    return json.loads(json.dumps(DemoSource(hub)._snaps(), default=str))


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)      # only our folder: a local server rooted in dist-showcase must not block a rebuild
    OUT.mkdir(parents=True, exist_ok=True)
    v = f"?v={__version__}"

    for f in FILES:
        shutil.copy(ROOT / "static" / f, OUT / f)

    mock = (ROOT / "tools" / "showcase_mock.js").read_text(encoding="utf-8").replace("__SNAPS__", json.dumps(demo_snapshots(), ensure_ascii=False))
    (OUT / "mock.js").write_text(mock, encoding="utf-8")
    (OUT / "vitrine.css").write_text(BAR_CSS.strip() + "\n", encoding="utf-8")

    html = (ROOT / "static" / "index.html").read_text(encoding="utf-8")
    html = html.replace("__TOKEN__", "vitrine")
    html = html.replace("<title>Wattson</title>", "<title>Wattson, version vitrine</title>\n<meta name=\"robots\" content=\"noindex\">"
                        "\n<meta name=\"description\" content=\"Wattson, le chat expert en véhicules électriques : démonstration du tableau de bord avec des données simulées.\">")
    html = re.sub(r'(href|src)="/static/([^"]+)"', lambda m: f'{m[1]}="./{m[2]}{v if m[2] != "favicon.png" else ""}"', html)
    html = html.replace('<link rel="stylesheet" href="./style.css' + v + '">', '<link rel="stylesheet" href="./style.css' + v + '">\n<link rel="stylesheet" href="./vitrine.css' + v + '">')
    html = html.replace('<script src="./icons.js' + v + '"></script>', '<script src="./mock.js' + v + '"></script>\n<script src="./icons.js' + v + '"></script>')
    html = html.replace("<body>", "<body>\n" + BAR_HTML, 1)
    assert "/static/" not in html, "absolute /static/ path left in index.html"
    assert html.index("mock.js") < html.index("wattson.js") < html.index("app.js"), "mock.js must load first"
    (OUT / "index.html").write_text(html, encoding="utf-8")

    size = sum(p.stat().st_size for p in OUT.iterdir())
    print(f"vitrine prête : {OUT} ({len(list(OUT.iterdir()))} fichiers, {size / 1024:.0f} Ko)")
    for p in sorted(OUT.iterdir()):
        print(f"  {p.name:14} {p.stat().st_size / 1024:7.1f} Ko")


if __name__ == "__main__":
    main()
