'use strict';
/* Version vitrine : une fausse API qui tourne dans le navigateur.
   Elle répond à fetch('/api/...') et remplace EventSource('/api/stream'), avec la même logique que la démo de l'app :
   charge DC avec dégressivité, clim qui réagit aux commandes, historique, sessions, trajets. Rien n'est envoyé nulle part. */
(() => {
  const SNAPS = __SNAPS__;
  const CAP = 77, NOW = () => Date.now() / 1000;
  const CAPS = ['preheat', 'climate_start', 'climate_stop', 'set_temperature', 'set_seats', 'window_heating_start', 'window_heating_stop',
    'ac_without_external_power', 'ac_at_unlock', 'charging_start', 'charging_stop', 'set_charge_limit', 'set_reduced_current',
    'set_care_mode', 'set_auto_unlock_plug', 'wakeup'];
  const OUTSIDE = 6.5;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const DEFAULT_LOOK = {name: 'Wattson', fur: 'gris', pattern: 'uni', eyes: 'vert', glasses: 'expert', hat: 'aucun', collar: 'electrique', tone: 'jovial', dock: true};

  /* ---------- la voiture simulée ---------- */
  const car = {soc: rnd(24, 38), limit: 80, reduced: false, care: true, unlock: true, paused: false, session: 3, energy: 0, active: false, sessionStart: NOW()};
  const ac = {on: false, temp: 21, seat_left: false, seat_right: false, windows: false};
  const hist = [], events = [], actions = [], streams = new Set();
  const power = s => Math.max(8, Math.min(135 * Math.pow(1 - Math.max(0, s - 45) / 55, 1.6), 135));
  const mkSample = (ts, soc, p, charging, session, energy, remaining) => ({
    ts, soc: +soc.toFixed(1), range_km: soc * 5.3, power: +p.toFixed(1), state: charging ? 'CHARGING' : 'READY_FOR_CHARGING', ctype: 'DC',
    remaining_min: remaining, rate_kmh: p * 5.5, target: car.limit, session, session_active: charging, energy_kwh: energy});
  const addEvent = (kind, text) => { const ev = {ts: NOW(), kind, text}; events.unshift(ev); events.length = Math.min(events.length, 120); push({event: ev}); return ev; };

  // a few minutes of history, ending exactly now, so the charts are not empty (and not flat) on arrival
  (() => {
    let s = car.soc - 9, e = 0; const rows = [];
    while (s < car.soc) { const p = power(s) + rnd(-1.5, 1.5); e += p * 15 / 3600; s += p * 15 / 3600 / CAP * 100; rows.push([s, p, e]); }
    const n = rows.length;
    rows.forEach(([rs, rp, re], i) => hist.push(mkSample(NOW() - (n - 1 - i) * 15, rs, rp, true, 3, re, 20)));
    car.energy = e; car.soc = Math.max(car.soc, s);
  })();

  /* ---------- instantanés (mêmes formes que la vraie API) ---------- */
  const heatState = () => (!ac.on ? 'OFF' : ac.temp > OUTSIDE ? 'HEATING' : 'COOLING');
  function sync() {
    const c = SNAPS.charging, a = SNAPS.air_conditioning;
    Object.assign(c.settings, {max_charge_current_ac: car.reduced ? 'REDUCED' : 'MAXIMUM', auto_unlock_plug_when_charged: car.unlock ? 'PERMANENT' : 'OFF',
      charging_care_mode: car.care ? 'ACTIVE' : 'INACTIVE', target_state_of_charge_in_percent: car.limit});
    c.status.state = car.active ? 'CHARGING' : 'READY_FOR_CHARGING'; c.status.battery.state_of_charge_in_percent = Math.round(car.soc);
    Object.assign(a, {state: heatState(), target_temperature: {temperature_value: ac.temp, unit_in_car: 'CELSIUS'},
      seat_heating_activated: {front_left: ac.seat_left, front_right: ac.seat_right},
      window_heating_state: {front: ac.windows && ac.on ? 'ON' : 'OFF', rear: ac.windows && ac.on ? 'ON' : 'OFF'}, window_heating_enabled: ac.windows});
    SNAPS.driving_range.total_range_in_km = Math.round(car.soc * 5.3);
    SNAPS.driving_range.primary_engine_range.current_soc_in_percent = Math.round(car.soc);
    SNAPS.driving_range.primary_engine_range.remaining_range_in_km = Math.round(car.soc * 5.3);
  }
  sync();
  const snapMsg = () => { for (const n of ['charging', 'air_conditioning', 'driving_range']) push({snap: n}); };

  /* ---------- simulation ---------- */
  function step() {
    const was = car.active, charging = car.soc < car.limit && !car.paused;
    let p = 0;
    if (charging) { p = power(car.soc) + rnd(-1.5, 1.5); car.energy += p / 3600; car.soc += p / 3600 / CAP * 100; }
    if (charging && !was) { car.session += 1; car.energy = 0; car.sessionStart = NOW(); addEvent('session', `Début de session #${car.session}`); }
    if (!charging && was) addEvent('session', `Fin de session #${car.session} : ${car.energy.toFixed(2)} kWh`);
    car.active = charging;
    const rem = charging ? Math.max(0, Math.round((car.limit - car.soc) / Math.max(p, 5) * CAP / 100 * 60)) : 0;
    const s = mkSample(NOW(), car.soc, p, charging, car.session, car.energy, rem);
    hist.push(s); if (hist.length > 20000) hist.shift();
    sync();
    return s;
  }
  let tick = 0;
  setInterval(() => {
    const s = step(); tick++;
    push({sample: s});
    if (tick % 5 === 1) snapMsg();
    if (tick % 75 === 0) addEvent('mqtt', 'ServiceEventChangeSoc (simulé)');
  }, 1000);

  /* ---------- faux EventSource ---------- */
  function push(msg) { for (const es of streams) es.onmessage && es.onmessage({data: JSON.stringify(msg)}); }
  window.EventSource = class {
    constructor(url) { this.url = url; streams.add(this); setTimeout(() => this.onopen && this.onopen(), 30); }
    close() { streams.delete(this); }
  };

  /* ---------- historique, sessions, trajets ---------- */
  function pastSession(id) {   // synthetic curves for the two earlier sessions
    const dc = id === 2, soc0 = dc ? 9 : 22, soc1 = dc ? 78 : 80, rows = [];
    let s = soc0, e = 0, t = NOW() - (dc ? 3 * 86400 : 20 * 3600);
    const dt = dc ? 20 : 120;
    while (s < soc1) { const p = dc ? power(s) * .93 : 7.2 + rnd(-.1, .1); e += p * dt / 3600; s += p * dt / 3600 / CAP * 100; t += dt; rows.push({ts: t, soc: +s.toFixed(1), range_km: s * 5.3, power: +p.toFixed(1), state: 'CHARGING', ctype: dc ? 'DC' : 'AC', remaining_min: 0, rate_kmh: p * 5.5, target: 80, session: id, session_active: false, energy_kwh: e}); }
    return rows;
  }
  const sessionRow = rows => ({start: rows[0].ts, end: rows.at(-1).ts, soc_start: rows[0].soc, soc_end: rows.at(-1).soc, peak_kw: Math.max(...rows.map(r => r.power)),
    energy_kwh: rows.at(-1).energy_kwh, avg_kw: rows.reduce((a, r) => a + r.power, 0) / rows.length});
  const sessions = () => {
    const live = hist.filter(r => r.session === car.session);
    return [{id: car.session, ...sessionRow(live)}, ...[2, 1].map(id => ({id, ...sessionRow(pastSession(id))}))];
  };
  const trail = [[50.8503, 4.3517, 'Rue Neuve 12, 1000 Bruxelles', 0], [50.8438, 4.3589, 'Mont des Arts, 1000 Bruxelles', 1.2], [50.8271, 4.3722, 'Place Flagey, 1050 Ixelles', 3.5], [50.8404, 4.3938, 'Parc du Cinquantenaire, 1000 Bruxelles', 6.4]]
    .map(([lat, lon, address, d]) => ({ts: NOW() - d * 86400, lat, lon, address}));

  /* ---------- Wattson (le look est gardé dans le navigateur) ---------- */
  const look = () => { try { return {...DEFAULT_LOOK, ...JSON.parse(localStorage.getItem('wattson-look') || '{}')}; } catch { return {...DEFAULT_LOOK}; } };
  const saveLook = b => { const out = {...DEFAULT_LOOK}; for (const k of Object.keys(DEFAULT_LOOK)) if (k in b && typeof b[k] === typeof DEFAULT_LOOK[k]) out[k] = b[k];
    out.name = String(out.name).replace(/[^\p{L}\p{N} '’-]/gu, '').slice(0, 20) || 'Wattson'; try { localStorage.setItem('wattson-look', JSON.stringify(out)); } catch { /* private mode */ } return out; };

  /* ---------- commandes ---------- */
  const LABELS = {preheat: 'Préchauffage', climate_start: 'Clim', climate_stop: 'Arrêt clim', charging_start: 'Charge', charging_stop: 'Pause charge'};
  function apply(name, p) {
    if (name === 'preheat') Object.assign(ac, {on: true, temp: p.temp, seat_left: p.seat_left, seat_right: p.seat_right, windows: p.windows});
    else if (name === 'climate_start') Object.assign(ac, {on: true, temp: p.temp});
    else if (name === 'climate_stop') ac.on = false;
    else if (name === 'set_temperature') ac.temp = p.temp;
    else if (name === 'set_seats') Object.assign(ac, {seat_left: p.seat_left, seat_right: p.seat_right});
    else if (name === 'window_heating_start') ac.windows = true;
    else if (name === 'window_heating_stop') ac.windows = false;
    else if (name === 'charging_start') car.paused = false;
    else if (name === 'charging_stop') car.paused = true;
    else if (name === 'set_charge_limit') { car.limit = p.limit; car.paused = false; }
    else if (name === 'set_reduced_current') car.reduced = p.reduced;
    else if (name === 'set_care_mode') car.care = p.enabled;
    else if (name === 'set_auto_unlock_plug') car.unlock = p.enabled;
    sync(); snapMsg();
  }

  /* ---------- faux fetch ---------- */
  const view = () => ({
    connected: true, demo: true, model: 'Enyaq 85 (vitrine)', vin: 'DEMO0000000000000', last: hist.at(-1) || null, events,
    battery_kwh: CAP, price: .25, grid_v: 230, carto_key: '', notify: {enabled: false, step: 10, supported: false},
    login_required: false, account: '', snap_ts: Object.fromEntries(Object.keys(SNAPS).map(n => [n, NOW()])), snap_err: {},
    brand: 'skoda', brand_label: 'Škoda', brand_app: 'MySkoda', tested: true,
    brands: [{id: 'skoda', label: 'Škoda', app: 'MySkoda', tested: true}, {id: 'volkswagen', label: 'Volkswagen', app: 'We Connect', tested: false},
      {id: 'cupra', label: 'Cupra / Seat', app: 'My CUPRA / My SEAT', tested: false}, {id: 'audi', label: 'Audi', app: 'myAudi', tested: false}],
    capabilities: CAPS});
  const ok = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {'Content-Type': 'application/json'}});
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    const m = url.pathname.match(/\/api\/(.*)$/);
    if (!m) return realFetch(input, init);
    const path = m[1], method = (init.method || 'GET').toUpperCase(), q = url.searchParams;
    let body = {}; try { body = init.body ? JSON.parse(init.body) : {}; } catch { /* ignore */ }
    await new Promise(r => setTimeout(r, method === 'POST' && path === 'action' ? 650 : 25));
    if (path === 'state') return ok(view());
    if (path === 'data') return ok(Object.fromEntries(Object.entries(SNAPS).map(([n, d]) => [n, {ts: NOW(), data: d}])));
    if (path.startsWith('data/')) { const n = path.slice(5); return SNAPS[n] ? ok({ts: NOW(), data: SNAPS[n]}) : ok({detail: 'inconnu'}, 404); }
    if (path === 'history') {
      if (q.get('session_id')) { const id = +q.get('session_id'); return ok(id === car.session ? hist.filter(r => r.session === id) : pastSession(id)); }
      const since = NOW() - (+q.get('hours') || 6) * 3600; return ok(hist.filter(r => r.ts > since));
    }
    if (path === 'sessions') return ok(sessions());
    if (path === 'locations') return ok(trail);
    if (path === 'actions') return ok(actions);
    if (path === 'wattson') return ok(method === 'POST' ? saveLook(body) : look());
    if (path === 'notify') return ok({enabled: body.enabled ?? false, step: body.step ?? 10, supported: false});
    if (path === 'notify/test') return ok({ok: true});
    if (path === 'login') return ok({detail: 'Version vitrine : la connexion est désactivée. C\'est une démo, rien n\'est envoyé à une voiture 😺'}, 400);
    if (path === 'logout') return ok({ok: true});
    if (path === 'action') {
      apply(body.name, body.params || {});
      actions.unshift({ts: NOW(), name: body.name, params: JSON.stringify(body.params || {}), ok: 1, detail: 'ok (simulé)'});
      addEvent('action', `Commande ${body.name} ${JSON.stringify(body.params || {})} → ok (simulé)`);
      return ok({ok: true, detail: 'ok (simulé)'});
    }
    return ok({detail: 'inconnu'}, 404);
  };
  addEvent('system', 'Version vitrine : données simulées');
})();
