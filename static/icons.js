'use strict';
/* Inline icon set (24x24, stroke) + a converter that swaps the structural emojis used by the markup for these icons.
   Playful emojis inside sentences (mood line, toasts) are left alone on purpose: they carry the tone. */
const ICONS = {
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  battery: '<rect x="2" y="7" width="17" height="10" rx="2.5"/><path d="M22 10.5v3"/><path d="M6 11v2M10 11v2"/>',
  flame: '<path d="M12 3c.6 3.2 5 5.2 5 10a5 5 0 0 1-10 0c0-2 1-3.2 2.2-4.2.1 1.8.9 2.8 2 2.8-.6-3-.4-5.4.8-8.6z"/>',
  pin: '<path d="M12 21s7-6 7-11.2A7 7 0 0 0 5 9.8C5 15 12 21 12 21z"/><circle cx="12" cy="10" r="2.5"/>',
  car: '<path d="M4 17v-4l2-5.5A1.5 1.5 0 0 1 7.4 6.5h9.2A1.5 1.5 0 0 1 18 7.5L20 13v4"/><path d="M3 17h18M4 13h16"/><circle cx="7.5" cy="17" r="1.6"/><circle cx="16.5" cy="17" r="1.6"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  bars: '<path d="M6 20V11M12 20V4M18 20v-6"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2.5"/>',
  thermo: '<path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v11h14V10M10 21v-6h4v6"/>',
  map: '<path d="M9 3 3 5.5v15.5l6-2.5 6 2.5 6-2.5V3l-6 2.5z"/><path d="M9 3v15.5M15 5.5V21"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  road: '<path d="M8 3 5 21M16 3l3 18M12 4v3M12 11v3M12 18v3"/>',
  power: '<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>',
  pulse: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
  wrench: '<path d="M14.5 6.5a4 4 0 0 0 5 5L22 9l-2-2 2-1.5A5 5 0 0 0 15 3.5z" transform="translate(-1 .5)"/><path d="M13.5 11.5 4 21"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  idcard: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2"/><path d="M14 10h4M14 14h4M6 16c.6-2 5.4-2 6 0"/>',
  toolbox: '<rect x="3" y="8" width="18" height="12" rx="2.5"/><path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
  flag: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  plug: '<path d="M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4"/>',
  folder: '<path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H9l2 2h7.5A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>',
  route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a2 2 0 0 0 3.4 0"/>',
  bellOff: '<path d="M6 8a6 6 0 0 1 9-5.2M18 8c0 3 .6 5 1.5 6.5M3 17s3-2 3-9M10.3 21a2 2 0 0 0 3.4 0M3 3l18 18"/>',
  seat: '<path d="M9 3.5 7 14.2a2 2 0 0 0 2 2.3h8.5a2 2 0 0 1 2 2V20M9 3.5h2a2 2 0 0 1 2 2.3l-.8 6.2M8 20h12"/>',
  window: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M4 12h16M12 3v18"/>',
  signal: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 20h.01"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 19a1.6 1.6 0 0 0 1.4 2.3h12.2a1.6 1.6 0 0 0 1.4-2.3L14 9V3"/>',
  gamepad: '<rect x="2" y="7" width="20" height="11" rx="5.5"/><path d="M7 10.5v4M5 12.5h4M16 11.5h.01M18.5 13.5h.01"/>',
  leaf: '<path d="M11 20A7 7 0 0 1 4 13c0-6 6-9 16-9 0 9-3 16-9 16z"/><path d="M4 21c2-5 5-8 9-10"/>',
  snow: '<path d="M12 2v20M4.9 7l14.2 10M4.9 17 19.1 7M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  signalBars: '<path d="M4 20v-4M9 20v-8M14 20V8M19 20V4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  door: '<path d="M6 3h12v18H6z"/><path d="M15 12h.01"/>',
  case: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4.5M12 17.5h.01"/>',
  euro: '<path d="M18 7a7 7 0 1 0 0 10M4 10h10M4 14h10"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  tag: '<path d="M3 12V3h9l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1"/>',
  sparkles: '<path d="M11 3l1.8 5.2L18 10l-5.2 1.8L11 17l-1.8-5.2L4 10l5.2-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  gauge: '<path d="M4 18a9 9 0 1 1 16 0"/><path d="M12 14l4-4"/>',
  timer: '<circle cx="12" cy="14" r="8"/><path d="M12 14V9M9 2h6"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 7l9 6 9-6"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  ruler: '<rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/>',
  wave: '<path d="M2 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0"/>',
  droplet: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  factory: '<path d="M3 21V10l6 4v-4l6 4V6h3v15z"/>',
  paw: '<circle cx="6" cy="11" r="2.2"/><circle cx="10" cy="6.5" r="2.2"/><circle cx="14" cy="6.5" r="2.2"/><circle cx="18" cy="11" r="2.2"/><path d="M12 12c-3 0-6 3-6 6 0 2 2 2.5 3.5 2 1-.4 1.7-.7 2.5-.7s1.5.3 2.5.7c1.5.5 3.5 0 3.5-2 0-3-3-6-6-6z"/>',
};

/* emoji -> icon */
const EMO = {
  '⚡': 'bolt', '🔋': 'battery', '🔥': 'flame', '📍': 'pin', '🚗': 'car', '🚙': 'car', '📈': 'trend', '📉': 'trend', '📜': 'list', '🧩': 'grid',
  '🌙': 'moon', '☀': 'sun', '🌞': 'sun', '🌤': 'sun', '👤': 'user', '🎯': 'target', '📊': 'bars', '🧾': 'receipt', '🎛': 'sliders', '⚙': 'sliders',
  '▶': 'play', '⏸': 'pause', '⏹': 'stop', '🌡': 'thermo', '⏰': 'clock', '🕒': 'clock', '🏠': 'home', '🗺': 'map', '🧭': 'compass', '🛡': 'shield',
  '🛣': 'road', '⏻': 'power', '🩺': 'pulse', '🔧': 'wrench', '🛠': 'wrench', '💾': 'chip', '🪪': 'idcard', '🧰': 'toolbox', '🏁': 'flag',
  '🗓': 'calendar', '📅': 'calendar', '🔌': 'plug', '🗂': 'folder', '🛤': 'route', '🔔': 'bell', '🔕': 'bellOff', '🪑': 'seat', '🪟': 'window',
  '📡': 'signal', '📶': 'signalBars', '🧪': 'flask', '🕹': 'gamepad', '🌱': 'leaf', '🌿': 'leaf', '❄': 'snow', '🧊': 'snow', '🔒': 'lock',
  '🚪': 'door', '🧳': 'case', '💡': 'bulb', '⚠': 'alert', '💶': 'euro', '🌐': 'globe', '🏷': 'tag', '✨': 'sparkles', '🎨': 'sparkles',
  '🏎': 'gauge', '⏱': 'timer', '📄': 'file', '🖼': 'image', '🔗': 'link', '🔑': 'key', '🔍': 'search', '✉': 'mail', '📞': 'phone', '📏': 'ruler',
  '🌊': 'wave', '🐾': 'paw', '🐱': 'paw', '🛢': 'droplet', '🏭': 'factory', '🧬': 'sparkles', '📋': 'list', '🔖': 'tag', '🔢': 'grid', '🚦': 'signalBars',
};
const stripVS = s => s.replace(/️/g, '');
const icon = name => `<svg class="ic" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;

const SPRITE = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
  Object.entries(ICONS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join('') + '</defs></svg>';

const WHOLE = 'em, nav button > span:first-child, .logo i, .iconbtn, .carpin span, .ph';
const LEADING = '.btn, .pill, .tg span, .presets button, .climate-badge, .kv > span, .mini-tiles *, .score small, .ep span:first-child, .seg button';
const LEAD_RE = /^\s*([\p{Extended_Pictographic}⏻]️?)\s*/u;

function iconize(root) {
  const within = sel => [...(root.matches?.(sel) ? [root] : []), ...(root.querySelectorAll?.(sel) || [])];
  for (const el of within(WHOLE)) {
    const name = EMO[stripVS(el.textContent.trim())];
    if (name && !el.querySelector('svg')) el.innerHTML = icon(name);
  }
  for (const el of within(LEADING)) {
    const n = el.firstChild;
    if (!n || n.nodeType !== 3) continue;
    const m = n.nodeValue.match(LEAD_RE), name = m && EMO[stripVS(m[1])];
    if (name) { n.nodeValue = n.nodeValue.slice(m[0].length); el.insertAdjacentHTML('afterbegin', icon(name)); }
  }
}
document.body.insertAdjacentHTML('afterbegin', SPRITE);
iconize(document.body);
new MutationObserver(recs => { for (const r of recs) for (const n of r.addedNodes) { const el = n.nodeType === 1 ? n : n.parentElement; if (el) iconize(el); } })
  .observe(document.body, {childList: true, subtree: true});
