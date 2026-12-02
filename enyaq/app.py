"""FastAPI app: read API, SSE stream, and the (guarded) command endpoint."""

import asyncio
import json
import logging
import secrets
import time
from contextlib import asynccontextmanager, suppress
from dataclasses import replace
from urllib.parse import urlparse

import aiohttp
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from . import brands, config, wattson
from .actions import SPECS, ActionError, Throttle, validate
from .hub import Hub
from .sources import make_source
from .store import Store

log = logging.getLogger("enyaq.app")
STATIC = config.ROOT / "static"


async def authenticate_account(brand: str, email: str, password: str) -> list[str]:
    """Check credentials against the brand's backend (no live events) and return the VINs of the account."""
    if brand != "skoda":
        from . import vag

        return await asyncio.to_thread(vag.authenticate, brand, email, password)
    from myskoda import MySkoda

    async with aiohttp.ClientSession() as http:
        api = MySkoda(http, mqtt_enabled=False)
        await api.connect(email, password)
        return await api.list_vehicle_vins()


class LoginGuard:
    """Stop after repeated failures so a typo loop can't get the MySkoda account locked."""

    def __init__(self, max_fail: int = 5, window: int = 600) -> None:
        self.max_fail, self.window, self.fails = max_fail, window, []

    def check(self) -> None:
        now = time.monotonic()
        self.fails = [t for t in self.fails if now - t < self.window]
        if len(self.fails) >= self.max_fail:
            wait = int(self.window - (now - self.fails[0])) + 1
            raise HTTPException(429, f"trop d'échecs, réessaie dans {wait // 60 + 1} min")

    def fail(self) -> None:
        self.fails.append(time.monotonic())

    def ok(self) -> None:
        self.fails.clear()


class Runtime:
    """Owns the running data source so it can be swapped when the account changes."""

    def __init__(self, hub: Hub) -> None:
        self.hub, self.source, self.task = hub, None, None

    def start(self) -> None:
        cfg = self.hub.settings
        self.source = make_source(self.hub)
        if self.source:
            self.task = asyncio.create_task(self.source.run())

    async def stop(self) -> None:
        if self.task:
            self.task.cancel()
            with suppress(asyncio.CancelledError):
                await self.task
        self.task = self.source = None
        self.hub.connected = False


def create_app(settings: config.Settings | None = None, store: Store | None = None,
               authenticate=authenticate_account) -> FastAPI:
    cfg = settings or config.load()
    store = store or Store(config.DATA_DIR / "enyaq.db")
    hub = Hub(cfg, store)
    rt = Runtime(hub)
    login_guard = LoginGuard()
    token = secrets.token_urlsafe(32)  # per-process; only the page we serve ever sees it
    throttle = Throttle()
    action_lock = asyncio.Lock()
    allowed_hosts = {f"127.0.0.1:{cfg.port}", f"localhost:{cfg.port}", f"[::1]:{cfg.port}"}
    if cfg.host not in ("127.0.0.1", "localhost", "::1"):
        allowed_hosts.add(f"{cfg.host}:{cfg.port}")

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        rt.start()
        yield
        await rt.stop()

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.hub, app.state.token = hub, token

    @app.middleware("http")
    async def guard(request: Request, call_next):
        # Host allow-list blocks DNS-rebinding; Origin check + token block cross-site POSTs.
        if request.headers.get("host", "") not in allowed_hosts:
            return JSONResponse({"error": "host refusé"}, status_code=403)
        if request.method == "POST":
            origin = request.headers.get("origin")
            if origin and urlparse(origin).netloc not in allowed_hosts:
                return JSONResponse({"error": "origine refusée"}, status_code=403)
            if not secrets.compare_digest(request.headers.get("x-enyaq-token", ""), token):
                return JSONResponse({"error": "jeton invalide"}, status_code=403)
        resp = await call_next(request)
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"  # map tile servers need an origin
        resp.headers["Cache-Control"] = "no-store"
        return resp

    @app.get("/", response_class=HTMLResponse)
    def index() -> str:
        return (STATIC / "index.html").read_text(encoding="utf-8").replace("__TOKEN__", token)

    @app.get("/healthz")
    def healthz() -> dict:
        return {"ok": True, "connected": hub.connected, "demo": cfg.demo}

    @app.get("/api/state")
    def state() -> dict:
        return hub.view()

    @app.get("/api/data")
    def data() -> dict:
        return hub.snaps

    @app.get("/api/data/{name}")
    def one(name: str) -> dict:
        if name not in hub.snaps:
            raise HTTPException(404, "inconnu")
        return hub.snaps[name]

    @app.get("/api/history")
    def history(hours: float = 6, session_id: int | None = None) -> list[dict]:
        if session_id is not None:
            return store.session_samples(session_id)
        return store.history(min(max(hours, 0.01), 24 * 90))

    @app.get("/api/sessions")
    def sessions() -> list[dict]:
        return store.sessions()

    @app.get("/api/locations")
    def locations(days: float = 30) -> list[dict]:
        return store.locations(min(days, 365))

    @app.get("/api/actions")
    def actions() -> list[dict]:
        return store.actions()

    @app.post("/api/action")
    async def action(request: Request) -> dict:
        try:
            body = await request.json()
            name = body.get("name", "")
            params, interval = validate(name, body.get("params", {}))
            throttle.check(name, interval)
        except ActionError as e:
            raise HTTPException(400, str(e)) from None
        except (ValueError, AttributeError):
            raise HTTPException(400, "requête invalide") from None
        source = rt.source
        if source is None or not hub.connected:
            raise HTTPException(503, "véhicule non connecté")
        if name not in hub.capabilities:
            raise HTTPException(400, f"« {SPECS[name][2]} » n'est pas disponible pour ce véhicule ({brands.get(cfg.brand).label})")
        async with action_lock:  # one command at a time
            try:
                detail = await asyncio.wait_for(source.execute(name, params), 90)
            except asyncio.TimeoutError:
                # the order was posted (a failed POST raises at once); only the car's confirmation is late
                detail = "envoyée, confirmation de la voiture en attente"
            except Exception as e:  # noqa: BLE001
                status = getattr(e, "status", None)   # aiohttp.ClientResponseError
                if status:
                    msg = (f"{brands.get(hub.settings.brand).label} a répondu {status} : commande non acceptée (voiture endormie "
                           "ou indisponible, ou refus du serveur). Réessaie dans un moment.")
                else:
                    msg = f"{type(e).__name__}: {e}"[:200]
                log.warning("command %s failed: %s", name, f"HTTP {status}" if status else type(e).__name__)
                store.log_action(name, params, False, msg)
                hub.add_event("error", f"Commande {name} échouée : {msg}")
                raise HTTPException(502, msg) from None
        store.log_action(name, params, True, detail)
        hub.alerts.note_action(name)
        hub.add_event("action", f"Commande {name} {json.dumps(params)} → {detail}")
        return {"ok": True, "detail": detail}

    @app.post("/api/login")
    async def login(request: Request) -> dict:
        try:
            body = await request.json()
            email, password, vin = str(body.get("email", "")).strip(), body.get("password", ""), str(body.get("vin", "")).strip()
            brand = str(body.get("brand") or brands.DEFAULT_BRAND)
            if brand not in brands.BRANDS:
                raise ValueError
        except (ValueError, AttributeError):
            raise HTTPException(400, "requête invalide") from None
        if not (3 <= len(email) <= 254 and "@" in email) or not isinstance(password, str) or not 1 <= len(password) <= 256:
            raise HTTPException(400, "email ou mot de passe invalide")
        login_guard.check()
        try:
            vins = await asyncio.wait_for(authenticate(brand, email, password), 90 if brand != "skoda" else 45)
        except Exception as e:  # noqa: BLE001  (message never contains the password)
            login_guard.fail()
            log.warning("login refused: %s", type(e).__name__)
            raise HTTPException(401, f"Connexion refusée ({type(e).__name__}). Vérifie tes identifiants, ou accepte "
                                     f"d'éventuelles nouvelles conditions dans l'app {brands.get(brand).app}.") from None
        login_guard.ok()
        if not vins:
            raise HTTPException(400, f"aucun véhicule électrique dans ce compte {brands.get(brand).app}")
        if len(vins) > 1 and vin not in vins:
            return {"ok": False, "choose_vin": vins}
        keep_vin = vin if len(vins) > 1 else ""
        try:
            config.save_account(email, password, keep_vin, brand)  # keyring first: nothing changes if it fails
        except Exception as e:  # noqa: BLE001
            raise HTTPException(500, f"Gestionnaire d'identifiants indisponible ({type(e).__name__})") from None
        await rt.stop()
        if hub.settings.demo or store.get_meta("has_demo_data") == "1":
            store.clear_all()  # demo data must never mix with the real car's history
            store.set_meta("has_demo_data", "0")
        hub.settings = replace(hub.settings, email=email, password=password, vin=keep_vin, brand=brand, demo=False)
        hub.reset()
        rt.start()
        hub.add_event("system", f"Compte {config.mask_email(email)} enregistré")
        return {"ok": True}

    @app.get("/api/wattson")
    def wattson_get() -> dict:
        return wattson.load(store.get_meta(wattson.META_KEY))

    @app.post("/api/wattson")
    async def wattson_set(request: Request) -> dict:
        try:
            look = wattson.clean(await request.json())
        except (ValueError, AttributeError) as e:
            raise HTTPException(400, str(e) if isinstance(e, ValueError) and str(e) else "réglages invalides") from None
        store.set_meta(wattson.META_KEY, json.dumps(look))
        return look

    @app.post("/api/notify")
    async def notify_settings(request: Request) -> dict:
        try:
            body = await request.json()
            enabled, step = body.get("enabled"), body.get("step")
            if enabled is not None and not isinstance(enabled, bool):
                raise ValueError
            if step is not None and (not isinstance(step, int) or isinstance(step, bool) or step not in (5, 10, 20, 25)):
                raise ValueError
        except (ValueError, AttributeError):
            raise HTTPException(400, "réglage invalide") from None
        hub.alerts.configure(enabled, step)
        return hub.alerts.view()

    @app.post("/api/notify/test")
    async def notify_test() -> dict:
        hub.alerts.test()
        return {"ok": True}

    @app.post("/api/logout")
    async def logout() -> dict:
        await rt.stop()
        config.clear_account()
        from . import vag

        vag.clear_tokens()
        hub.settings = replace(hub.settings, email="", password="", vin="", demo=False)
        hub.reset()
        hub.add_event("system", "Compte supprimé de cet ordinateur")
        return {"ok": True}

    @app.get("/api/stream")
    async def stream() -> StreamingResponse:
        q: asyncio.Queue = asyncio.Queue(maxsize=500)
        hub.subscribers.add(q)

        async def gen():
            try:
                yield f"data: {json.dumps({'hello': True})}\n\n"
                while True:
                    try:
                        yield f"data: {json.dumps(await asyncio.wait_for(q.get(), 25))}\n\n"
                    except asyncio.TimeoutError:
                        yield ": ping\n\n"
            finally:
                hub.subscribers.discard(q)

        return StreamingResponse(gen(), media_type="text/event-stream")

    app.mount("/static", StaticFiles(directory=STATIC), name="static")
    return app
