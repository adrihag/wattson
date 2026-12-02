'use strict';
const $ = id => document.getElementById(id);
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const cssState = () => getComputedStyle(document.body).getPropertyValue('--state').trim();   // set per <body data-state>
const TOKEN = document.querySelector('meta[name=enyaq-token]').content;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fmt = (v, d = 0, u = '') => v == null || isNaN(v) ? '—' : v.toFixed(d) + u;
const hm = m => m == null ? '—' : `${Math.floor(m / 60)}h${String(Math.round(m % 60)).padStart(2, '0')}`;
const clock = ts => new Date(ts).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});

let st = {}, snaps = {}, last = null, hist = [], viewSession = null, cap = 77, price = .25, gridV = 230;
let tab = 'charge', dirtyClimate = false, selectedEp = null, loginShown = false;

/* ---------- API helpers ---------- */
const get = async p => (await fetch(p)).json();
function toast(msg, err = false) {
  const d = document.createElement('div'); d.textContent = msg; if (err) d.className = 'err';
  $('toast').append(d); setTimeout(() => d.remove(), err ? 7000 : 3500);
}
async function act(name, params = {}, btn) {
  if (btn) btn.disabled = true;
  try {
    const r = await fetch('/api/action', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Enyaq-Token': TOKEN}, body: JSON.stringify({name, params})});
    const j = await r.json();
    if (!r.ok) throw new Error(j.detail || j.error || r.status);
    toast(`✅ C'est parti ! (${name})`);
    dirtyClimate = false; setTimeout(loadSnaps, 1500);
  } catch (e) { toast(`😕 ${name} : ${e.message}`, true); }
  finally { if (btn) btn.disabled = false; }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.confirm && !confirm(b.dataset.confirm)) return;
  act(b.dataset.act, {}, b);
});

/* ---------- generic formatting ---------- */
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const DATA_IMG = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/;
function val(v) {
  if (v === true) return '<span class="ok">✔</span>';
  if (v === false) return '<span class="ko">✘</span>';
  if (v == null) return '<span class="dim">—</span>';
  if (typeof v === 'string' && ISO.test(v)) return esc(new Date(v).toLocaleString('fr-FR'));
  if (typeof v === 'string' && v.length > 160) return DATA_IMG.test(v) ? `<img src="${v}" width="28" height="28" alt="">` : `<span title="${esc(v)}">${esc(v.slice(0, 120))}…</span>`;
  if (typeof v === 'number') return esc(Number.isInteger(v) ? v : v.toFixed(2));
  return esc(v);
}
function flat(o, p = '', out = []) {
  if (Array.isArray(o)) {
    if (!o.length) out.push([p, '[]']);
    else if (o.every(x => x === null || typeof x !== 'object')) out.push([p, o.join(', ')]);
    else o.forEach((x, i) => flat(x, `${p}[${i + 1}]`, out));
  } else if (o && typeof o === 'object') {
    const ks = Object.keys(o); if (!ks.length && p) out.push([p, '{}']);
    for (const k of ks) flat(o[k], p ? `${p}.${k}` : k, out);
  } else out.push([p, o]);
  return out;
}
const NOISE = /(^|\.)(timestamp|car_captured_timestamp)$/;
const kvHtml = (obj, skip = [], raw = false) => {
  if (!raw) return friendly(obj, skip);
  const rows = flat(obj ?? {}).filter(([k]) => (raw || !NOISE.test(k)) && !skip.some(s => k === s || k.startsWith(s + '[') || k.startsWith(s + '.')));
  return rows.length ? rows.map(([k, v]) => `<span>${esc(k.replace(/_/g, ' '))}</span><span>${val(v)}</span>`).join('') : '<span class="dim">pas de données</span><span></span>';
};
const d = n => snaps[n]?.data;

/* ---------- charts ---------- */
function drawRing(soc, target) {
  const c = $('ring'), g = c.getContext('2d'), W = c.width, r = W / 2 - 14;
  g.clearRect(0, 0, W, W); g.lineWidth = 14; g.lineCap = 'round';
  const a0 = .75 * Math.PI, sweep = 1.5 * Math.PI, pt = v => a0 + sweep * v / 100;
  g.strokeStyle = css('--soft-2'); g.beginPath(); g.arc(W / 2, W / 2, r, a0, a0 + sweep); g.stroke();
  if (soc != null) {
    const col = soc < 15 ? css('--bad') : cssState() || css('--ac');
    g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 18;
    g.beginPath(); g.arc(W / 2, W / 2, r, a0, pt(soc)); g.stroke(); g.shadowBlur = 0;
  }
  if (target) {
    const a = pt(target), P = k => [W / 2 + Math.cos(a) * (r + k), W / 2 + Math.sin(a) * (r + k)];
    g.strokeStyle = css('--tx'); g.lineWidth = 3; g.beginPath(); g.moveTo(...P(-14)); g.lineTo(...P(14)); g.stroke();
  }
}
function chart(canvas, series, o = {}) {
  // the logical height is read once: assigning canvas.height below rewrites the attribute, which used to compound on every redraw
  // on any screen scaled above 100 % (the chart then grew without end)
  const dpr = devicePixelRatio || 1, W = canvas.clientWidth, H = +(canvas.dataset.h ||= canvas.getAttribute('height'));
  if (!W) return;
  canvas.style.height = H + 'px';
  canvas.width = W * dpr; canvas.height = H * dpr;
  const g = canvas.getContext('2d'); g.scale(dpr, dpr); g.font = '600 11px ui-rounded,"Segoe UI Variable Display",system-ui,sans-serif';
  const L = 38, R = o.right ? 38 : 8, T = 8, B = 20, w = W - L - R, h = H - T - B;
  const all = series.flatMap(s => s.pts);
  if (!all.length) { g.fillStyle = css('--dim'); g.fillText('pas de données', L + 10, H / 2); return; }
  let x0 = o.x0 ?? Math.min(...all.map(p => p[0])), x1 = o.x1 ?? Math.max(...all.map(p => p[0]));
  if (x1 === x0) x1 = x0 + 1;
  const yr = ax => { const v = series.filter(s => s.axis === ax).flatMap(s => s.pts.map(p => p[1])); return v.length ? [0, Math.max(o['max' + ax] ?? 0, ...v) * (o['max' + ax] ? 1 : 1.08) || 1] : [0, 1]; };
  const rng = {l: yr('l'), r: yr('r')};
  const X = x => L + (x - x0) / (x1 - x0) * w, Y = (v, ax) => T + h - (v - rng[ax][0]) / (rng[ax][1] - rng[ax][0]) * h;
  g.strokeStyle = css('--line'); g.fillStyle = css('--dim');
  for (let i = 0; i <= 4; i++) {
    const y = T + h * i / 4; g.beginPath(); g.moveTo(L, y); g.lineTo(L + w, y); g.stroke();
    g.textAlign = 'right'; g.fillText((rng.l[1] - rng.l[1] * i / 4).toFixed(0), L - 4, y + 4);
    if (o.right) { g.textAlign = 'left'; g.fillText((rng.r[1] - rng.r[1] * i / 4).toFixed(0), L + w + 4, y + 4); }
  }
  g.textAlign = 'center';
  for (let i = 0; i <= 5; i++) { const x = x0 + (x1 - x0) * i / 5; g.fillText(o.xfmt ? o.xfmt(x) : x.toFixed(0), L + w * i / 5, H - 5); }
  for (const s of series) {
    g.strokeStyle = g.fillStyle = s.color; g.lineWidth = 2.6; g.lineJoin = g.lineCap = 'round';
    if (s.dots) { g.globalAlpha = .6; for (const p of s.pts) { g.beginPath(); g.arc(X(p[0]), Y(p[1], s.axis), 3.4, 0, 7); g.fill(); } g.globalAlpha = 1; continue; }
    g.beginPath(); s.pts.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1], s.axis)) : g.moveTo(X(p[0]), Y(p[1], s.axis))); g.stroke();
    if (s.fill) { g.lineTo(X(s.pts.at(-1)[0]), T + h); g.lineTo(X(s.pts[0][0]), T + h); const gr = g.createLinearGradient(0, T, 0, T + h); gr.addColorStop(0, s.color + '66'); gr.addColorStop(1, s.color + '00'); g.fillStyle = gr; g.fill(); }
  }
  g.textAlign = 'left'; let lx = L + 6;
  for (const s of series) if (s.name) { g.fillStyle = s.color; g.fillText('● ' + s.name, lx, T + 12); lx += 110; }
}
function drawCharts() {
  if (tab !== 'charge') return;
  const rows = hist.filter(r => r.power != null), now = Date.now() / 1000, hrs = +$('range_h').value;
  chart($('chTime'), [
    {name: 'kW', color: css('--pw'), axis: 'l', fill: true, pts: rows.map(r => [r.ts, r.power])},
    {name: 'SoC %', color: css('--ac'), axis: 'r', pts: rows.filter(r => r.soc != null).map(r => [r.ts, r.soc])},
  ], {right: true, maxr: 100, x0: Math.max(now - hrs * 3600, rows[0]?.ts ?? 0), x1: now, xfmt: x => clock(x * 1000)});
  const sid = viewSession ?? last?.session;
  const cur = rows.filter(r => r.session === sid && r.state === 'CHARGING' && r.soc != null);
  $('curveLbl').textContent = sid ? `session #${sid}` : '';
  chart($('chCurve'), [{color: css('--pw'), axis: 'l', dots: true, pts: cur.map(r => [r.soc, r.power])}], {xfmt: x => x.toFixed(0) + '%'});
}

/* ---------- Charge tab ---------- */
function renderCharge() {
  if (!last) return;
  const s = last, ch = s.state === 'CHARGING', chg = d('charging');
  cap = st.battery_kwh ?? cap; price = st.price ?? price; gridV = st.grid_v ?? gridV;
  renderHero(s, ch);
  $('soc').innerHTML = fmt(s.soc, 0) + '<small>%</small>';
  $('socKwh').textContent = s.soc != null ? `${(s.soc * cap / 100).toFixed(1)} / ${cap} kWh` : '';
  $('range').textContent = `${fmt(s.range_km, 0)} km d'autonomie`;
  $('stateTag').textContent = stateLabel(s.state); $('stateTag').classList.toggle('hot', ch);
  $('pw').innerHTML = fmt(s.power, 1) + '<small> kW</small>';
  $('pwbar').style.width = Math.min(100, (s.power || 0) / (s.ctype === 'DC' ? 135 : 11) * 100) + '%';
  $('ctype').textContent = s.ctype ?? '—';
  const amps = s.ctype === 'AC' && s.power ? s.power * 1000 / (3 * gridV) : null;
  $('amps').textContent = amps ? `~${amps.toFixed(1)} A /phase (3~)` : '—';
  $('kmh').textContent = fmt(s.rate_kmh, 0, ' km/h');
  const ac = d('air_conditioning');
  $('plug').textContent = ac ? `${enumLabel(ac.charger_connection_state)} · ${enumLabel(ac.charger_lock_state)}` : '—';
  const tgt = s.target, rows = hist.filter(r => r.session === s.session && r.state === 'CHARGING');
  const first = rows[0], dtH = first ? (s.ts - first.ts) / 3600 : 0, dSoc = first && s.soc != null ? s.soc - first.soc : 0;
  $('pph').textContent = ch && dtH > .005 ? `${(dSoc / dtH).toFixed(1)} %/h (moy.)` : '—';
  $('target').textContent = tgt ? tgt + ' %' : '—';
  const toGo = tgt && s.soc != null ? Math.max(0, (tgt - s.soc) * cap / 100) : null;
  $('toGo').textContent = toGo != null ? toGo.toFixed(1) + ' kWh' : '—';
  $('rem').textContent = ch ? hm(s.remaining_min) : '—';
  const mine = ch && toGo && s.power > .5 ? toGo / s.power * 60 : null;
  $('remMine').textContent = mine != null ? hm(mine) + ' (à puissance const.)' : '—';
  const etaMin = ch ? s.remaining_min : null;
  $('eta').textContent = etaMin != null ? clock(Date.now() + etaMin * 60000) : (ch ? '—' : 'au repos');
  $('etaSub').textContent = etaMin != null ? `fin de charge dans ${hm(etaMin)}` : s.state;
  drawRing(s.soc, tgt);
  $('sid').textContent = s.session ? `#${s.session}${s.session_active ? ' ● en cours' : ' (terminée)'}` : '—';
  const E = s.energy_kwh || 0, dur = rows.length ? (rows.at(-1).ts - rows[0].ts) / 3600 : 0;
  $('sE').textContent = fmt(E, 2, ' kWh'); $('sCost').textContent = fmt(E * price, 2, ' €');
  $('sAvg').textContent = dur > .003 ? fmt(E / dur, 1, ' kW') : '—';
  $('sPeak').textContent = rows.length ? fmt(Math.max(...rows.map(r => r.power || 0)), 1, ' kW') : '—';
  $('sDur').textContent = dur ? hm(dur * 60) : '—';
  $('sSoc').textContent = first ? `${fmt(first.soc, 0)} → ${fmt(s.soc, 0)} %` : '—';
  const dKm = first && first.range_km != null ? s.range_km - first.range_km : null;
  $('sKm').textContent = dKm != null ? '+' + fmt(dKm, 0, ' km') : '—';
  $('kmPct').textContent = s.soc ? fmt(s.range_km / s.soc, 2, ' km/%') : '—';
  if (chg?.settings) {
    const c = chg.settings;
    if (document.activeElement !== $('limit') && c.target_state_of_charge_in_percent) $('limit').value = c.target_state_of_charge_in_percent;
    $('reduced').checked = c.max_charge_current_ac === 'REDUCED';
    $('care').checked = String(c.charging_care_mode).toUpperCase() === 'ACTIVE';
    $('unlockPlug').checked = ['PERMANENT', 'ON'].includes(c.auto_unlock_plug_when_charged);
  }
}
$('setLimit').onclick = e => act('set_charge_limit', {limit: +$('limit').value}, e.target);
$('reduced').onchange = e => act('set_reduced_current', {reduced: e.target.checked});
$('care').onchange = e => act('set_care_mode', {enabled: e.target.checked});
$('unlockPlug').onchange = e => act('set_auto_unlock_plug', {enabled: e.target.checked});

/* ---------- Climate tab ---------- */
function renderClimate() {
  const a = d('air_conditioning'); if (!a) return;
  const on = String(a.state).toUpperCase() !== 'OFF';
  const label = {OFF: 'Éteinte 😴', COOLING: 'Rafraîchit ❄️', HEATING: 'Chauffe 🔥', VENTILATION: 'Ventile 🌬️'}[String(a.state).toUpperCase()] || a.state;
  $('acState').textContent = label; $('acState').classList.toggle('on', on); $('acCard').classList.toggle('active', on);
  const out = a.outside_temperature?.temperature_value;
  $('acMood').textContent = out == null ? '' : out < 3 ? `Brrr, ${out.toFixed(0)}° dehors : pense au dégivrage 🧊` : out < 12 ? `${out.toFixed(0)}° dehors, un petit préchauffage fait du bien 🧣` : out > 26 ? `${out.toFixed(0)}° dehors : l'habitacle va être une fournaise ☀️` : `${out.toFixed(0)}° dehors, un temps agréable 🌿`;
  $('acEta').textContent = a.estimated_date_time_to_reach_target_temperature ? `cible atteinte vers ${clock(a.estimated_date_time_to_reach_target_temperature)}` : (on ? 'en cours…' : 'à l\'arrêt');
  const t = a.target_temperature?.temperature_value, o = a.outside_temperature?.temperature_value;
  const seats = a.seat_heating_activated || {}, win = a.window_heating_state || {};
  $('acKv').innerHTML = [
    ['Température cible', fmt(t, 1, ' °C')], ['Température extérieure', fmt(o, 1, ' °C')],
    ['Source de chauffe', enumLabel(a.heater_source)],
    ['Siège gauche', val(!!seats.front_left)], ['Siège droit', val(!!seats.front_right)],
    ['Dégivrage avant', enumLabel(win.front)], ['Dégivrage arrière', enumLabel(win.rear)],
    ['Prise', `${enumLabel(a.charger_connection_state)} · ${enumLabel(a.charger_lock_state)}`],
    ['Mode camping', a.camping_mode?.enabled ? 'actif' : 'non'],
  ].map(([k, v]) => `<span>${k}</span><span>${v}</span>`).join('');
  if (!dirtyClimate) {
    if (t) { $('temp').value = t; $('tempVal').textContent = t.toFixed(1); }
    $('seatL').checked = !!seats.front_left; $('seatR').checked = !!seats.front_right;
    $('windows').checked = !!a.window_heating_enabled;
  }
  $('acNoPower').checked = !!a.air_conditioning_without_external_power;
  $('acUnlock').checked = !!a.air_conditioning_at_unlock;
  $('acTimers').innerHTML = (a.timers || []).length ? a.timers.map(x => `<div>${val(x.enabled)} ${esc(x.time)} — ${esc((x.selected_days || []).join(', ') || x.type)}</div>`).join('') : 'aucune';
}
['temp', 'seatL', 'seatR', 'windows'].forEach(id => $(id).addEventListener('input', () => { dirtyClimate = true; $('tempVal').textContent = (+$('temp').value).toFixed(1); }));
$('preheat').onclick = e => act('preheat', {temp: +$('temp').value, seat_left: $('seatL').checked, seat_right: $('seatR').checked, windows: $('windows').checked}, e.target);
document.querySelectorAll('.presets button').forEach(b => b.onclick = () => {
  dirtyClimate = true; $('temp').value = b.dataset.temp; $('tempVal').textContent = (+b.dataset.temp).toFixed(1);
  if (b.dataset.defrost) { $('seatL').checked = $('seatR').checked = $('windows').checked = true; }
});
const bump = dx => { dirtyClimate = true; const t = Math.min(30, Math.max(15.5, +$('temp').value + dx)); $('temp').value = t; $('tempVal').textContent = t.toFixed(1); };
$('tempMinus').onclick = () => bump(-.5); $('tempPlus').onclick = () => bump(.5);
$('acNoPower').onchange = e => act('ac_without_external_power', {enabled: e.target.checked});
$('acUnlock').onchange = e => act('ac_at_unlock', {enabled: e.target.checked});

/* ---------- Map tab ---------- */
let map, marker, trailLine;
function position() {
  const p = d('parking_position')?.parking_position;
  if (p) return {lat: p.gps_coordinates.latitude, lon: p.gps_coordinates.longitude, address: p.formatted_address};
  const v = d('positions')?.positions?.[0];
  if (v) { const a = v.address || {}; return {lat: v.gps_coordinates.latitude, lon: v.gps_coordinates.longitude, address: [a.street, a.house_number, a.zip_code, a.city, a.country].filter(Boolean).join(' ')}; }
}
async function renderMap() {
  const pos = position();
  $('addr').textContent = pos?.address || (pos ? '—' : 'position inconnue');
  if (!pos) return;
  $('posKv').innerHTML = `<span>Latitude</span><span>${pos.lat.toFixed(5)}</span><span>Longitude</span><span>${pos.lon.toFixed(5)}</span>` +
    `<span>Dernière mise à jour</span><span>${snaps.positions?.ts ? new Date(snaps.positions.ts * 1000).toLocaleTimeString('fr-FR') : '—'}</span>`;
  $('gmaps').href = `https://www.google.com/maps?q=${pos.lat},${pos.lon}`;
  if (typeof L === 'undefined') { $('map').textContent = 'Leaflet indisponible (pas de réseau ?)'; return; }
  if (!map) {
    map = L.map('map').setView([pos.lat, pos.lon], 16);
    const url = st.carto_key
      ? `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=${encodeURIComponent(st.carto_key)}`
      : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    L.tileLayer(url, {maxZoom: 19, attribution: '© OpenStreetMap © CARTO'}).addTo(map);
    marker = L.marker([pos.lat, pos.lon], {icon: L.divIcon({className: '', html: '<div class="carpin"><span>🚗</span></div>', iconSize: [42, 42], iconAnchor: [21, 40]})}).addTo(map);
  } else { marker.setLatLng([pos.lat, pos.lon]); }
  setTimeout(() => map.invalidateSize(), 50);
  const trail = await get('/api/locations?days=30');
  if (trailLine) trailLine.remove();
  if (trail.length > 1) trailLine = L.polyline(trail.map(t => [t.lat, t.lon]), {color: css('--pw'), weight: 3, dashArray: '4 6'}).addTo(map);
  $('trail').innerHTML = trail.length ? trail.slice().reverse().map(t => `<div>${new Date(t.ts * 1000).toLocaleString('fr-FR')} — ${esc(t.address || t.lat.toFixed(4) + ', ' + t.lon.toFixed(4))}</div>`).join('') : 'aucun déplacement enregistré';
}

/* ---------- Vehicle tab ---------- */
const NA = '<span class="dim">pas de données</span>';
const httpsUrl = u => typeof u === 'string' && /^https:\/\//.test(u);
const frDate = v => v ? new Date(v).toLocaleDateString('fr-FR') : null;
const spec = (icon, label, v) => v == null || v === '' ? '' : `<div class="spec"><em>${icon}</em><div><small>${label}</small><b>${v}</b></div></div>`;
const DAYS = {MONDAY: 'lun', TUESDAY: 'mar', WEDNESDAY: 'mer', THURSDAY: 'jeu', FRIDAY: 'ven', SATURDAY: 'sam', SUNDAY: 'dim'};
const inDays = n => n < 0 ? `en retard de ${-n} j` : n < 60 ? `${n} j` : n < 730 ? `${Math.round(n / 30.4)} mois` : `${(n / 365).toFixed(1)} ans`;
const km = v => v.toLocaleString('fr-FR') + ' km';
const due = (days, dist) => [days != null ? 'dans ' + inDays(days) : null, dist != null ? (days != null ? 'ou ' : 'dans ') + km(dist) : null].filter(Boolean).join(' · ') || null;
const safePhone = p => /^[+0-9 ()./-]{5,30}$/.test(p || '') ? p : null;
const safeMail = m => /^[^\s@<>"']+@[^\s@<>"']+$/.test(m || '') ? m : null;
function renderConn(c, r) {
  const yn = (v, good) => v == null ? null : `<span class="${good == null ? '' : v === good ? 'ok' : 'warn'}">${v ? 'oui' : 'non'}</span>`;
  const eng = r?.primary_engine_range || {};
  const rows = [['🔋 Batterie', eng.current_soc_in_percent != null ? eng.current_soc_in_percent + ' %' : null], ['🛣️ Autonomie totale', r?.total_range_in_km != null ? km(r.total_range_in_km) : null],
    ['⚙️ Motorisation', r?.car_type ? esc(enumLabel(r.car_type)) : null], ['📶 Joignable', c ? yn(!c.unreachable, true) : null],
    ['🚦 En mouvement', c ? yn(c.in_motion, false) : null], ['🔑 Contact mis', c ? yn(!!c.ignition_on, false) : null],
    ['🌱 Protection batterie active', c ? yn(c.battery_protection_limit_on, null) : null]].filter(x => x[1] != null);
  $('vConn').innerHTML = rows.length ? rows.map(([k, v]) => `<span>${k}</span><span>${v}</span>`).join('') : NA;
}
function renderMaint() {
  const m = d('maintenance_report') || {}, p = d('maintenance') || {};
  if (!d('maintenance_report') && !d('maintenance')) { $('vMaint').innerHTML = NA; return; }
  const sp = p.preferred_service_partner, pm = p.predictive_maintenance?.setting;
  const rows = [['🛣️ Kilométrage', m.mileage_in_km != null ? km(m.mileage_in_km) : null], ['🔍 Prochaine inspection', due(m.inspection_due_in_days, m.inspection_due_in_km)],
    ['🛢️ Prochain service', due(m.oil_service_due_in_days, m.oil_service_due_in_km)], ['🔔 Alertes prédictives', pm ? val(!!pm.service_activated) : null]].filter(x => x[1] != null);
  let html = `<div class="kv">${rows.map(([k, v]) => `<span>${k}</span><span>${v}</span>`).join('')}</div>`;
  if (sp) {
    const a = sp.address || {}, ct = sp.contact || {}, ph = safePhone(ct.phone), ml = safeMail(ct.email);
    const hours = (sp.opening_hours || []).map(h => {
      const days = h.period_start === h.period_end ? DAYS[h.period_start] : `${DAYS[h.period_start] || h.period_start}–${DAYS[h.period_end] || h.period_end}`;
      const times = (h.opening_times || []).map(t => `${String(t.start).slice(0, 5)}–${String(t.end).slice(0, 5)}`).join(', ');
      return `<span>${esc(days)}</span><span>${times ? esc(times) : '<span class="dim">fermé</span>'}</span>`;
    }).join('');
    html += `<div class="sub">🔧 Garage préféré</div><div class="garage"><b>${esc(sp.name || '')}</b>` +
      `<div class="dim">${esc([sp.brand, [a.street, a.house_number].filter(Boolean).join(' '), [a.zip_code, a.city].filter(Boolean).join(' ')].filter(Boolean).join(' · '))}</div>` +
      `<div class="btns" style="margin:10px 0">${ph ? `<a class="btn sm" href="tel:${esc(ph.replace(/[^+0-9]/g, ''))}">📞 ${esc(ph)}</a>` : ''}${ml ? `<a class="btn sm" href="mailto:${esc(ml)}">✉️ Email</a>` : ''}${httpsUrl(ct.url) ? `<a class="btn sm" href="${esc(ct.url)}" target="_blank" rel="noopener">🌐 Site</a>` : ''}</div>` +
      (hours ? `<div class="kv hours">${hours}</div>` : '') + '</div>';
  }
  $('vMaint').innerHTML = html;
}
function renderSoft() {
  const u = d('software_update_status'), i = d('info');
  if (!u && !i) { $('vSoft').innerHTML = NA; return; }
  const code = String(u?.status || '').toUpperCase();
  const [icon, label, cls] = code === 'UPDATE_AVAILABLE' ? ['🆕', 'Mise à jour disponible', ''] : code === 'UP_TO_DATE' ? ['✅', 'Logiciel à jour', 'good'] : ['🛠️', code ? code.replace(/_/g, ' ').toLowerCase() : 'Statut inconnu', ''];
  const ver = u?.current_software_version || i?.software_version;
  $('vSoft').innerHTML = `<div class="alert ${cls}"><em>${icon}</em><div><b>${esc(label)}</b><small>${ver ? 'version ' + esc(ver) : ''}</small></div></div>` +
    `<div class="kv">${u?.car_captured_timestamp ? `<span>Dernier relevé</span><span>${val(u.car_captured_timestamp)}</span>` : ''}</div>` +
    (httpsUrl(u?.release_notes_url) ? `<div class="btns" style="margin-top:12px"><a class="btn sm" href="${esc(u.release_notes_url)}" target="_blank" rel="noopener">📄 Notes de version</a></div>` : '');
}
function renderSpecs() {
  const i = d('info'); if (!i) { $('vInfo').innerHTML = NA; return; }
  const sp = i.specification || {}, dm = sp.exterior_dimensions || {};
  const caps = (i.capabilities?.capabilities || []).map(c => c.id).filter(Boolean);
  const kw = v => v == null ? null : esc(v) + ' kW';
  $('vInfo').innerHTML = '<div class="specs">' + [
    spec('🚗', 'Modèle', esc(sp.title || sp.model || '')), spec('🏷️', 'Finition', esc(sp.trim_level || '')), spec('🎨', 'Couleur', esc(sp.exterior_colour || '')),
    spec('📅', 'Année modèle', sp.model_year), spec('🏭', 'Fabriquée le', frDate(sp.manufacturing_date)),
    spec('🔋', 'Batterie utile', sp.battery?.capacity != null ? esc(sp.battery.capacity) + ' kWh' : null),
    spec('💪', 'Puissance', kw(sp.engine?.power)), spec('⚡', 'Charge max', kw(sp.max_charging_power)),
    spec('🚙', 'Carrosserie', esc(sp.body || '')),
    spec('📏', 'Dimensions', dm.length ? `${dm.length} × ${dm.width} × ${dm.height} mm` : null),
    spec('🪪', 'Plaque', esc(i.license_plate || '')), spec('🔖', 'Nom', esc(i.name || '')), spec('🔢', 'VIN', esc(i.vin || '')),
  ].join('') + '</div>' + (caps.length ? `<details class="caps"><summary>🧩 ${caps.length} fonctions du véhicule</summary><div class="chipcloud">${caps.map(c => `<span>${esc(enumLabel(c))}</span>`).join('')}</div></details>` : '');
}
function renderEquip() {
  const eq = d('vehicle_equipment')?.equipment || [];
  $('equipCount').textContent = eq.length ? `${eq.length} équipements · clic pour les détails` : '';
  $('vEquip').innerHTML = eq.length ? eq.map(e => `<details class="equip-item"><summary>${httpsUrl(e.video_thumbnail_url) ? `<img src="${esc(e.video_thumbnail_url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<span class=ph>✨</span>'">` : '<span class="ph">✨</span>'}<b>${esc(e.name || '')}</b></summary><p>${esc(e.description || '')}</p>${httpsUrl(e.video_url) ? `<a class="btn sm" href="${esc(e.video_url)}" target="_blank" rel="noopener">▶ Voir la vidéo</a>` : ''}</details>`).join('') : NA;
}
function renderScore() {
  const s = d('driving_score'); if (!s) { $('vScore').innerHTML = NA; return; }
  const per = [["Aujourd'hui", 'daily_score'], ['Semaine', 'weekly_score'], ['Mois', 'monthly_score'], ['Trimestre', 'quarterly_score']];
  const cats = [['braking', '🛑', 'Freinage'], ['in_flow', '🌊', 'Fluidité'], ['acceleration', '🚀', 'Accélération'], ['energy_level', '🔋', 'Énergie'],
    ['favorable_conditions', '🌤️', 'Conditions'], ['excessive_trip', '🛣️', 'Longs trajets'], ['average_consumption', '🌿', 'Consommation']];
  const w = s.weekly_score || {}, max = s.max_score || 100;
  $('vScore').innerHTML = `<div class="scores">${per.map(([l, k]) => `<div class="score"><b>${esc(s[k]?.main ?? '—')}</b><small>${l}</small></div>`).join('')}</div>` +
    cats.map(([k, ic, l]) => { const v = Number(w[k]); const ok = Number.isFinite(v); const cls = !ok ? '' : v >= 80 ? '' : v >= 55 ? 'mid' : 'low';
      return `<div class="barrow"><span>${ic} ${l}</span><div class="meter"><i class="${cls}" style="width:${ok ? Math.min(100, v / max * 100) : 0}%"></i></div><b>${ok ? v : '—'}</b></div>`; }).join('') +
    '<p class="dim small" style="margin:10px 0 0">Détail de la semaine · plus c\'est haut, mieux c\'est</p>';
}
function renderTrips() {
  const t = d('trip_statistics'); if (!t) { $('vTrips').innerHTML = NA; return; }
  const g = (...ks) => ks.map(k => t[k]).find(v => v != null);
  const tile = (icon, v, label) => v == null ? '' : `<div class="tile"><em>${icon}</em><b>${v}</b><small>${label}</small></div>`;
  const km = g('overall_mileage_in_km', 'overall_mileage'), mn = g('overall_travel_time_in_min', 'overall_travel_time');
  const sp = g('overall_average_speed_in_kmph', 'overall_average_speed'), co = g('overall_average_electric_consumption', 'overall_mean_electric_consumption');
  const days = (t.detailed_statistics || []).filter(x => (x.mileage_in_km ?? 0) > 0);
  $('vTrips').innerHTML = '<div class="mini-tiles">' + [tile('🛣️', km != null ? fmt(+km, 0, ' km') : null, 'distance'), tile('⏱️', mn != null ? hm(+mn) : null, 'au volant'),
    tile('🏎️', sp != null ? fmt(+sp, 0, ' km/h') : null, 'vitesse moyenne'), tile('🌿', co != null ? fmt(+co, 1, ' kWh') : null, 'aux 100 km')].join('') + '</div>' +
    (days.length ? `<table><thead><tr><th>Jour</th><th>km</th><th>Durée</th><th>kWh/100</th><th>km/h</th></tr></thead><tbody>${days.map(x => `<tr><td>${esc(new Date(x.date).toLocaleDateString('fr-FR', {weekday: 'short', day: '2-digit', month: '2-digit'}))}</td><td>${fmt(x.mileage_in_km, 0)}</td><td>${hm(x.travel_time_in_min)}</td><td>${fmt(x.average_electric_consumption, 1)}</td><td>${fmt(x.average_speed_in_kmph, 0)}</td></tr>`).join('')}</tbody></table>` : '<p class="dim">Aucun trajet cette semaine.</p>');
}
function renderVehicle() {
  const s = d('status'), c = d('connection_status'), r = d('driving_range'), h = d('health');
  const tile = (icon, label, ok, good, bad) => `<div class="tile ${ok == null ? '' : ok ? 'good' : 'bad'}"><em>${icon}</em><b>${ok == null ? '—' : ok ? good : bad}</b><small>${label}</small></div>`;
  const o = s?.overall || {}, dt = s?.detail || {}, closed = v => { const u = String(v).toUpperCase(); return u === 'CLOSED' ? true : u === 'OPEN' ? false : null; }, has = v => String(v).toUpperCase() !== 'UNSUPPORTED';
  const yes = v => v == null ? null : ['YES', 'LOCKED', 'TRUE'].includes(String(v).toUpperCase());
  $('vTiles').innerHTML = s || c ? [
    tile('🔒', 'Verrouillage', yes(o.locked), 'Verrouillée', 'Déverrouillée'), tile('🚪', 'Portes', closed(o.doors), 'Fermées', 'Ouvertes'),
    tile('🪟', 'Fenêtres', closed(o.windows), 'Fermées', 'Ouvertes'), tile('🧳', 'Coffre', closed(dt.trunk), 'Fermé', 'Ouvert'),
    tile('🛠️', 'Capot', closed(dt.bonnet), 'Fermé', 'Ouvert'), has(dt.sunroof) ? tile('🌞', 'Toit ouvrant', closed(dt.sunroof), 'Fermé', 'Ouvert') : '',
    tile('💡', 'Feux', o.lights == null ? null : String(o.lights).toUpperCase() === 'OFF', 'Éteints', 'Allumés'),
    tile('📶', 'Joignable', c ? !c.unreachable : null, 'En ligne', 'Injoignable'), tile('🚦', 'Mouvement', c ? !c.in_motion : null, "À l'arrêt", 'En route'),
  ].join('') : '<span class="dim">pas de données</span>';
  $('vOdo').innerHTML = h?.mileage_in_km != null ? `${h.mileage_in_km.toLocaleString('fr-FR')}<small> km</small>` : '—';
  renderConn(c, r);
  $('vHealth').innerHTML = h ? [['Kilométrage', h.mileage_in_km != null ? h.mileage_in_km.toLocaleString('fr-FR') + ' km' : null],
    ['Dernier relevé du véhicule', h.captured_at ?? h.car_captured_timestamp], ['Dernière synchro', h.timestamp]]
    .filter(r => r[1] != null).map(([k, v]) => `<span>${k}</span><span>${val(v)}</span>`).join('') : '<span class="dim">pas de données</span><span></span>';
  const w = h?.warning_lights || [];
  const defects = w.flatMap(x => (x.defects || []).map(f => ({...f, category: x.category})));
  $('vWarn').innerHTML = defects.length
    ? defects.map(f => `<div class="alert">${DATA_IMG.test(f.icon || '') ? `<img src="${f.icon}" width="34" height="34" alt="">` : '<em>⚠️</em>'}<div><b>${esc(f.text)}</b><small>${esc(String(f.category).toLowerCase())}</small></div></div>`).join('')
    : '<div class="alert good"><em>😌</em><div><b>Aucun voyant allumé</b><small>tout va bien</small></div></div>';
  renderMaint();
  renderSoft(); renderSpecs(); renderEquip(); renderScore(); renderTrips();
}

/* ---------- History / All / Log ---------- */
async function loadSessions() {
  const rows = await get('/api/sessions');
  $('sessions').tBodies[0].innerHTML = rows.map(r => `<tr class="click" data-id="${r.id}"><td>#${r.id}</td><td>${new Date(r.start * 1000).toLocaleString('fr-FR', {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'})}</td><td>${fmt(r.soc_start, 0)}→${fmt(r.soc_end, 0)}%</td><td>${fmt(r.energy_kwh, 1)}</td><td>${fmt(r.avg_kw, 1)}</td><td>${fmt(r.peak_kw, 1)}</td></tr>`).join('');
}
$('sessions').addEventListener('click', async e => {
  const tr = e.target.closest('tr[data-id]'); if (!tr) return;
  viewSession = +tr.dataset.id;
  const rows = await get('/api/history?session_id=' + viewSession);
  hist = hist.filter(r => r.session !== viewSession).concat(rows).sort((a, b) => a.ts - b.ts);
  showTab('charge');
});
function renderHistory() {
  $('hCharging').innerHTML = kvHtml(d('charging_history'));
  $('hTrips').innerHTML = kvHtml(d('single_trips'));
}
let rawMode = false;
function setMode(raw) { rawMode = raw; $('modeNice').classList.toggle('on', !raw); $('modeRaw').classList.toggle('on', raw); renderAll(); }
$('modeNice').onclick = () => setMode(false); $('modeRaw').onclick = () => setMode(true);
function renderAll() {
  const names = Object.keys(snaps).sort();
  $('endpoints').innerHTML = names.map(n => {
    const s = snaps[n], bad = s.error && !s.data;
    const [icon, name] = ENDPOINTS[n] || ['📄', labelOf(n)];
    return `<div class="ep ${n === selectedEp ? 'on' : ''}" data-ep="${esc(n)}" title="${esc(n)}"><span>${icon} ${esc(name)}</span><span class="${bad ? 'ko' : 'dim'}">${bad ? 'erreur' : s.ts ? new Date(s.ts * 1000).toLocaleTimeString('fr-FR') : ''}</span></div>`;
  }).join('') || '<span class="dim">aucune donnée</span>';
  if (!selectedEp && names.length) selectedEp = names[0];
  const s = snaps[selectedEp];
  const [eicon, ename] = ENDPOINTS[selectedEp] || ['📄', selectedEp || ''];
  $('epTitle').innerHTML = selectedEp ? `${eicon} ${esc(ename)} <span class="dim" style="font-weight:600">· ${esc(selectedEp)}</span>` : 'Données';
  $('epBody').classList.toggle('mono', rawMode);
  $('epBody').innerHTML = s ? (s.error ? `<span class="ko">${esc(s.error)}</span><span></span>` : '') + kvHtml(s.data, [], rawMode) : '';
}
$('endpoints').addEventListener('click', e => { const t = e.target.closest('[data-ep]'); if (t) { selectedEp = t.dataset.ep; renderAll(); } });
function renderLog() {
  $('log').innerHTML = (st.events || []).map(e => `<div class="${esc(e.kind)}"><span class="t">${new Date(e.ts * 1000).toLocaleTimeString('fr-FR')}</span> ${e.kind === 'mqtt' ? eventText(e.text) : esc(e.text)}</div>`).join('');
}
async function renderAudit() {
  const a = await get('/api/actions');
  $('audit').innerHTML = a.map(x => `<div class="${x.ok ? 'action' : 'error'}"><span class="t">${new Date(x.ts * 1000).toLocaleString('fr-FR')}</span> ${esc(x.name)} ${esc(x.params)} → ${esc(x.detail)}</div>`).join('') || '<span class="dim">aucune commande</span>';
}

/* ---------- Hero ---------- */
const greeting = () => { const h = new Date().getHours(); return h < 6 ? 'Bonne nuit 🌙' : h < 12 ? 'Bonjour ☀️' : h < 18 ? 'Bon après-midi 🌤️' : 'Bonsoir 🌆'; };
function carPhoto() {
  const ok = u => /^https:\/\//.test(u || '');
  const comps = [...(d('vehicle_renders')?.composite_renders || []), ...(d('info')?.composite_renders || [])];
  for (const view of ['EXTERIOR_SIDE', 'EXTERIOR_FRONT']) {
    const c = comps.find(x => String(x.view_type).includes(view));
    const l = (c?.layers || []).slice().sort((a, b) => a.order - b.order).find(x => ok(x.url));
    if (l) return l.url;
  }
  const rank = v => ['EXTERIOR_SIDE', 'MAIN', 'EXTERIOR_FRONT'].indexOf(String(v).toUpperCase());
  const simple = [...(d('vehicle_renders')?.renders || []), ...(d('info')?.renders || [])].filter(x => rank(x.view_point) >= 0 && ok(x.url));
  return simple.sort((a, b) => rank(a.view_point) - rank(b.view_point))[0]?.url;
}
function countTo(el, to) {
  const from = +el.dataset.v || 0; el.dataset.v = to ?? '';
  if (to == null) { el.textContent = '—'; return; }
  if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = Math.round(to); return; }
  const t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / 900), e = 1 - (1 - k) ** 3; el.textContent = Math.round(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function renderHero(s, ch) {
  $('hero').classList.toggle('charging', ch);
  countTo($('heroSoc'), s.soc);
  $('hello').textContent = greeting();
  const tgt = s.target, soc = s.soc, ac = d('air_conditioning');
  const climOn = ac && String(ac.state).toUpperCase() !== 'OFF';
  const cmode = !climOn ? '' : String(ac.state).toUpperCase() === 'COOLING' ? 'cooling' : 'heating';
  $('hero').classList.toggle('heating', cmode === 'heating'); $('hero').classList.toggle('cooling', cmode === 'cooling');
  document.body.dataset.state = st.connected === false ? 'offline' : s.soc != null && s.soc < 15 && !ch ? 'low' : ch ? 'charging' : cmode || 'idle';
  $('climBadge').hidden = !cmode; if (cmode) $('climBadge').textContent = `${cmode === 'heating' ? '🔥' : '❄️'} ${fmt(ac.target_temperature?.temperature_value, 1, ' °C')}`;
  const mood = Wattson.moodText({charging: ch, remaining_min: s.remaining_min, target: tgt, soc, power: s.power, ctype: s.ctype, state: s.state, range_km: s.range_km, climOn});
  $('mood').textContent = mood; Wattson.setDefault(mood);
  const mkey = st.connected === false ? 'sleepy' : ch ? 'charging' : (['CHARGING_ERROR', 'ERROR'].includes(s.state) || (soc != null && soc < 15)) ? 'worried' : tgt && soc >= tgt - .5 ? 'happy' : 'normal';
  Wattson.setState({base: mkey, plugged: s.state !== 'CONNECT_CABLE', charging: ch, scarf: cmode === 'heating', sun: cmode === 'cooling'});
  const chip = (icon, v, label) => `<div class="chip"><em>${icon}</em><div><b>${v}</b><small>${label}</small></div></div>`;
  const out = ac?.outside_temperature?.temperature_value, E = s.energy_kwh || 0;
  $('heroChips').innerHTML = [
    chip('🔋', fmt(soc, 0, ' %'), 'batterie'), chip('🛣️', fmt(s.range_km, 0, ' km'), 'autonomie'),
    ch ? chip('⚡', fmt(s.power, 1, ' kW'), 'puissance') : (tgt ? chip('🎯', tgt + ' %', 'objectif') : ''),
    ch && s.remaining_min != null ? chip('🕒', clock(Date.now() + s.remaining_min * 60000), 'fin de charge') : '',
    ch && E > 0 ? chip('💶', fmt(E * price, 2, ' €'), 'cette session') : '',
    out != null ? chip('🌡️', fmt(out, 0, ' °C'), 'dehors') : '',
  ].join('');
  const url = carPhoto(), img = $('carImg');
  img.hidden = !url; $('carSvg').toggleAttribute('hidden', !!url);  // SVG elements have no .hidden property
  if (url && img.getAttribute('src') !== url) { img.onerror = () => { img.hidden = true; $('carSvg').removeAttribute('hidden'); }; img.src = url; }
  const pct = Math.max(0, Math.min(100, soc ?? 0));
  $('carFill').setAttribute('width', pct / 100 * 426);
  $('heroFill').style.width = pct + '%';
  $('heroTarget').hidden = !tgt; if (tgt) $('heroTarget').style.left = `calc(${tgt}% - 1px)`;
}

/* ---------- Notifications ---------- */
function renderNotify() {
  const n = st.notify || {};
  $('notifyOn').checked = !!n.enabled;
  if (document.activeElement !== $('notifyStep')) $('notifyStep').value = String(n.step || 10);
  $('notifyTest').disabled = n.supported === false;
}
async function postJson(url, body, okMsg) {
  try {
    const r = await fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Enyaq-Token': TOKEN}, body: JSON.stringify(body || {})});
    const j = await r.json();
    if (!r.ok) throw new Error(j.detail || j.error || r.status);
    if (okMsg) toast(okMsg);
    return j;
  } catch (e) { toast(`😕 ${e.message}`, true); }
}
$('notifyOn').onchange = async e => { const j = await postJson('/api/notify', {enabled: e.target.checked}); if (j) { st.notify = j; renderNotify(); toast(j.enabled ? '🔔 Notifications activées' : '🔕 Notifications coupées'); } };
$('notifyStep').onchange = async e => { const j = await postJson('/api/notify', {step: +e.target.value}); if (j) { st.notify = j; renderNotify(); } };
$('notifyTest').onclick = () => postJson('/api/notify/test', {}, '🔔 Notification envoyée, regarde en bas à droite de ton écran');

/* ---------- Theme & fun ---------- */
const isDark = () => document.documentElement.dataset.theme !== 'light';   // dark is the default look
function setTheme(t) {
  document.documentElement.dataset.theme = t; $('themeBtn').textContent = isDark() ? '☀️' : '🌙';
  try { localStorage.setItem('theme', t); } catch { /* private mode: not persisted */ }
  drawCharts(); drawRing(last?.soc, last?.target);
}
try { const t = localStorage.getItem('theme'); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; } catch { /* ignore */ }
$('themeBtn').textContent = isDark() ? '☀️' : '🌙';
$('themeBtn').onclick = () => setTheme(isDark() ? 'light' : 'dark');
function party() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  Wattson.react('party');
  const em = ['🎉', '⚡', '🔋', '🐟', '✨', '🥳', '🐾'];
  for (let i = 0; i < 28; i++) {
    const e = document.createElement('span'); e.className = 'confetti'; e.textContent = em[i % em.length];
    e.style.left = Math.random() * 100 + 'vw'; e.style.animationDelay = Math.random() * .8 + 's'; e.style.fontSize = 18 + Math.random() * 16 + 'px';
    document.body.append(e); setTimeout(() => e.remove(), 4200);
  }
}

/* ---------- Brand & capabilities ---------- */
/* The car's backend decides what can be done: buttons/rows are shown only when the action is offered. */
function applyBrand() {
  document.querySelectorAll('.appName:not(#loginForm .appName)').forEach(e => e.textContent = st.brand_app || 'MySkoda');
  const caps = new Set(st.capabilities || []);
  // hide only when the backend states what the car offers; an older backend (no list), or no data yet, shows everything
  const known = Array.isArray(st.capabilities) && (st.connected || caps.size > 0);
  document.querySelectorAll('[data-act]').forEach(b => { b.hidden = known && !caps.has(b.dataset.act); });
  document.querySelectorAll('[data-brand]').forEach(e => { e.hidden = (st.brand || 'skoda') !== e.dataset.brand; });   // Škoda-only data
  document.querySelectorAll('[data-cap]').forEach(e => { e.hidden = known && !e.dataset.cap.split(' ').some(c => caps.has(c)); });
}
function fillBrands() {
  const sel = $('lBrand'); if (!st.brands || sel.options.length) return;
  sel.innerHTML = st.brands.map(b => `<option value="${esc(b.id)}">${esc(b.label)}${b.tested ? '' : ' (bêta)'}</option>`).join('');
  sel.value = st.brand || 'skoda';
  sel.onchange = () => brandHint();
  brandHint();
}
function brandHint() {
  const b = (st.brands || []).find(x => x.id === $('lBrand').value);
  document.querySelectorAll('#loginForm .appName').forEach(e => e.textContent = b?.app || 'MySkoda');
  $('lExp').hidden = !b || b.tested;
}

/* ---------- Login / account ---------- */
function showLogin() {
  fillBrands();
  const loggedIn = !!st.account;
  $('loginForm').hidden = loggedIn; $('accountBox').hidden = !loggedIn;
  $('accEmail').textContent = st.account || '';
  $('login').hidden = false;
  if (!loggedIn) setTimeout(() => ($('lEmail').value ? $('lPass') : $('lEmail')).focus(), 50);
}
const hideLogin = () => { $('login').hidden = true; $('lPass').value = ''; $('lErr').textContent = ''; };
$('accountBtn').onclick = () => showLogin();
['lClose', 'aClose'].forEach(id => $(id).onclick = hideLogin);
$('login').addEventListener('click', e => { if (e.target === $('login')) hideLogin(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('login').hidden) hideLogin(); });
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('lGo'); btn.disabled = true; btn.textContent = 'Vérification…'; $('lErr').textContent = '';
  try {
    const r = await fetch('/api/login', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Enyaq-Token': TOKEN},
      body: JSON.stringify({brand: $('lBrand').value, email: $('lEmail').value, password: $('lPass').value, vin: $('lVinRow').hidden ? '' : $('lVin').value})});
    const j = await r.json();
    if (!r.ok) throw new Error(j.detail || j.error || r.status);
    if (j.choose_vin) {
      $('lVin').innerHTML = j.choose_vin.map(v => `<option>${esc(v)}</option>`).join('');
      $('lVinRow').hidden = false; $('lErr').textContent = 'Plusieurs véhicules : choisis le tien puis valide.';
      return;
    }
    hideLogin(); $('lVinRow').hidden = true; toast('✔ Compte enregistré, connexion en cours…');
    await resync();
  } catch (err) { $('lErr').textContent = err.message; }
  finally { btn.disabled = false; btn.textContent = 'Se connecter'; $('lPass').value = ''; }
});
$('logoutBtn').onclick = async () => {
  if (!confirm(`Supprimer le mot de passe ${st.brand_app || 'MySkoda'} de cet ordinateur ?`)) return;
  const r = await fetch('/api/logout', {method: 'POST', headers: {'X-Enyaq-Token': TOKEN}});
  if (r.ok) { hideLogin(); toast('Déconnecté'); await resync(); } else toast('Échec de la déconnexion', true);
};
async function resync() { await refreshState(); await loadSnaps(); await loadHistory(); }

/* ---------- orchestration ---------- */
function renderTab() {
  ({charge: () => { renderCharge(); drawCharts(); }, climate: renderClimate, map: renderMap, vehicle: renderVehicle,
    history: () => { renderHistory(); loadSessions(); }, all: renderAll, log: () => { renderNotify(); renderLog(); renderAudit(); }, wattson: () => {}})[tab]();
}
function showTab(t) {
  tab = t; Wattson.place(t);
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  document.querySelectorAll('.tab').forEach(m => m.classList.toggle('on', m.id === 'tab-' + t));
  renderTab();
}
$('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) showTab(b.dataset.tab); });

async function loadSnaps() { snaps = await get('/api/data'); renderTab(); }
async function loadHistory() { hist = await get('/api/history?hours=' + Math.max(6, +$('range_h').value)); drawCharts(); }
$('range_h').onchange = loadHistory;
async function refreshState() {
  st = await get('/api/state');
  $('conn').textContent = st.connected ? 'connecté' : 'déconnecté'; $('dot').classList.toggle('on', st.connected);
  $('model').textContent = st.model ?? '—'; $('demo').hidden = !st.demo;
  applyBrand();
  last = st.last ?? last; if (tab === 'charge') renderCharge(); if (tab === 'log') renderLog();
  if (st.login_required && $('login').hidden && !loginShown) { loginShown = true; showLogin(); }
}
function connect() {
  const es = new EventSource('/api/stream');
  es.onmessage = async m => {
    const msg = JSON.parse(m.data);
    if (msg.sample) { last = msg.sample; hist.push(last); if (hist.length > 30000) hist.shift(); if (tab === 'charge') { renderCharge(); drawCharts(); } }
    if (msg.event?.kind === 'session' && /^Fin de session/.test(msg.event.text) && last?.target && last.soc >= last.target - 1) { party(); toast('🎉 Charge terminée !'); }
    if (msg.event && ['action', 'error', 'session'].includes(msg.event.kind)) Wattson.react(msg.event.kind, msg.event.text);
    if (msg.event) { st.events = [msg.event, ...(st.events || [])].slice(0, 120); if (tab === 'log') renderLog(); }
    if (msg.reset) { last = null; hist = []; snaps = {}; resync(); }
    if (msg.snap) { snaps[msg.snap] = await get('/api/data/' + msg.snap); if (tab !== 'map') renderTab(); }
  };
  es.onerror = () => { $('conn').textContent = 'flux perdu…'; $('dot').classList.remove('on'); };
  es.onopen = () => { refreshState(); loadSnaps(); };
}
setInterval(() => { if (last) $('age').textContent = `dernière mesure il y a ${Math.round(Date.now() / 1000 - last.ts)} s`; }, 1000);
setInterval(refreshState, 15000);
addEventListener('resize', drawCharts);
(async () => { await refreshState(); await loadSnaps(); await loadHistory(); connect(); })();
Wattson.init();

/* ---------- Little joys ---------- */
document.body.dataset.state = document.body.dataset.state || 'offline';
document.querySelector('.hero-car').addEventListener('click', () => {
  const c = document.querySelector('.hero-car'); c.classList.remove('honk'); void c.offsetWidth; c.classList.add('honk');
  Wattson.temp('surprised', 1500, 'point');
  Wattson.say(['Pouet pouet ! 📯 (c\'est moi qui klaxonne)', 'Hé, c\'est ma voiture… enfin, celle de mon humain 🚗', 'Vroum… enfin, zzzzt ⚡ (elle est électrique)'][Math.floor(Math.random() * 3)]);
});
