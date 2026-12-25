// dash-popup: URL-hash pop-ups for Home Assistant dashboards, plus three layout cards (dash-row, dash-stack, dash-heading).
// https://github.com/Cataclysm/dash-popup · MIT licence
//
// A pop-up is a card of type `custom:dash-popup` anywhere in the dashboard's configuration (a hidden view is a good
// place): {hash, name, icon?, entity?, header_card?, active?, active_color?, aliases?, cards}. Any view of the same dashboard opens it by putting its hash into
// the URL: a `navigate` tap action to '#hash', HA's own navigation, or `window.dashPopup.open('#hash')`.
//
// Back behaviour: a pop-up opened from another pop-up is one history step on top of it, so closing it (button, Esc,
// click beside it, browser back) returns to the pop-up before. Closing the first pop-up removes the hash.
//
// The overlay lives in <home-assistant>'s shadow root, so card events (more-info, notifications) reach HA as usual.
// Cards are created with HA's card helpers inside a vertical stack.
//
// Where the configuration comes from: the dashboard's live config, read from HA's panel element (immediate, follows edits
// without a reload). That element is internal to HA's frontend; if a future HA release moves it, the pop-ups read the
// same config through HA's public WebSocket command `lovelace/config` instead. If neither works, a single console
// warning says so, `dashPopup.open()` returns false (so callers can fall back) and nothing else on the page changes.
//
// Phones: below 640 px the pop-up is a bottom sheet (safe areas, dynamic viewport height, swipe down on its header to
// close).

const VERSION = '1.2.1';
const TAG = 'dash-popup';
const P = globalThis.__dashPopup || (globalThis.__dashPopup = {});

// --- texts --------------------------------------------------------------------------------------------------------------
const TEXT = {
  en: {details: 'Details', toggle: 'On/off', back: 'Back', backTo: 'Back to {name}', close: 'Close',
       noHash: 'dash-popup: "hash" is required', noCards: '{card}: "cards" must be a list of cards',
       noHelpers: 'This pop-up cannot be shown: Home Assistant\'s card helpers are not available.',
       failed: 'This pop-up cannot be shown: {error}',
       normal: 'Normal', large: 'Large', f_name: 'Name', f_secondary: 'Second line', f_icon: 'Icon', f_size: 'Size', f_entity: 'Entity',
       f_tap_action: 'Tap action', f_active: 'Highlight the icon while one of these is on', h_entity: 'Its state shows on the right.',
       h_cards: 'The cards, and what else the header can show, are set in the code editor.'},
  de: {details: 'Details', toggle: 'Ein/Aus', back: 'Zurück', backTo: 'Zurück zu {name}', close: 'Schließen',
       noHash: 'dash-popup: „hash“ fehlt', noCards: '{card}: „cards“ muss eine Liste von Karten sein',
       noHelpers: 'Dieses Pop-up kann nicht angezeigt werden: Die Karten-Hilfsfunktionen von Home Assistant fehlen.',
       failed: 'Dieses Pop-up kann nicht angezeigt werden: {error}',
       normal: 'Normal', large: 'Groß', f_name: 'Name', f_secondary: 'Zweite Zeile', f_icon: 'Symbol', f_size: 'Größe', f_entity: 'Entität',
       f_tap_action: 'Aktion beim Tippen', f_active: 'Symbol hervorheben, solange eine davon an ist', h_entity: 'Ihr Zustand steht rechts.',
       h_cards: 'Die Karten und die weiteren Angaben im Kopf werden im Code-Editor gesetzt.'},
};
function lang() {
  const l = hass()?.locale?.language || hass()?.language || document.documentElement.lang || navigator.language || 'en';
  return String(l).toLowerCase().split(/[-_]/)[0];
}
function t(key, vars = {}) {
  const s = (TEXT[lang()] || TEXT.en)[key] ?? TEXT.en[key];
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

const warned = new Set();
function warn(key, ...args) {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`${TAG} ${VERSION}:`, ...args);
}

const CSS = `
:host { position:fixed; inset:0; z-index:7; pointer-events:none; }
/* scrim like HA's dialogs (the same variables; HA's default is brightness(68%), no blur) */
.scrim { position:absolute; inset:0; background-color:var(--mdc-dialog-scrim-color, transparent);
         backdrop-filter:var(--ha-dialog-scrim-backdrop-filter, var(--dialog-backdrop-filter, brightness(68%)));
         -webkit-backdrop-filter:var(--ha-dialog-scrim-backdrop-filter, var(--dialog-backdrop-filter, brightness(68%)));
         opacity:0; transition:opacity .18s ease; pointer-events:none; touch-action:none; }
.sheet { position:absolute; left:50%; top:4vh; width:min(var(--dash-pop-width, 760px), calc(100vw - 32px)); max-height:92vh; max-height:92dvh; overscroll-behavior:contain; transform:translate(-50%, 0) scale(.92); transform-origin:50% 40%;
         display:flex; flex-direction:column; opacity:0; transition:opacity .2s cubic-bezier(0,0,.2,1), transform .2s cubic-bezier(0,0,.2,1);
         background:var(--dash-pop-bg, var(--primary-background-color, #111)); color:var(--primary-text-color);
         border:1px solid var(--ha-card-border-color, rgba(127,127,127,.2)); border-radius:var(--dash-pop-radius, 24px);
         box-shadow:0 18px 60px rgba(0,0,0,.55); pointer-events:none; overflow:hidden; box-sizing:border-box;
         --ha-card-background:var(--dash-card-solid, var(--card-background-color, #1c1c1c)); --ha-card-backdrop-filter:none; }   /* cards in a pop-up stay solid */
:host(.open) .scrim { opacity:1; pointer-events:auto; }
:host(.open) .sheet { pointer-events:auto; }
:host(:not(.open)) { visibility:hidden; transition:visibility 0s .34s; }   /* closed: nothing of it may catch a click */
:host(.open) .sheet { opacity:1; transform:translate(-50%, 0) scale(1); }
/* desktop: like HA's own dialogs, grow from 92 % + fade in, shrink back + fade out (faster) */
@media (min-width:641px) {
  :host(:not(.open)) .sheet { transition:opacity .15s cubic-bezier(.4,0,1,1), transform .15s cubic-bezier(.4,0,1,1); }
}
.hd { display:flex; align-items:center; gap:12px; padding:14px 14px 12px 16px; flex:none; position:relative; }
.grab { display:none; }
.ic { width:42px; height:42px; border-radius:50%; flex:none; display:flex; align-items:center; justify-content:center;
      background:rgba(127,127,127,.12); color:var(--secondary-text-color); cursor:default; }
.ic.ent { cursor:pointer; }
.ic.on { background:color-mix(in srgb, var(--dash-on, var(--primary-color, #03a9f4)) 18%, transparent); color:var(--dash-on, var(--primary-color, #03a9f4)); }
.ic ha-icon { --mdc-icon-size:22px; }
.tt { flex:1; min-width:0; }
/* header_card: any card, at the right of the header, without a frame of its own; its text can follow --dash-header-align */
.hc { flex:0 1 auto; min-width:0; max-width:60%; --dash-header-align:right; text-align:right; font-size:13px; color:var(--secondary-text-color);
      --ha-card-background:transparent; --ha-card-border-width:0; --ha-card-box-shadow:none; }
.hc > * { display:block; }
.tt .n { font-size:20px; line-height:1.2; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.tt .s { font-size:12px; color:var(--secondary-text-color); margin-top:1px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.tg { position:relative; width:44px; height:26px; border-radius:999px; background:rgba(127,127,127,.3); cursor:pointer; flex:none; transition:background .2s; }
.tg::after { content:''; position:absolute; top:3px; left:3px; width:20px; height:20px; border-radius:50%; background:#cfcfcf; transition:left .2s, background .2s; }
.tg.on { background:var(--dash-on, var(--primary-color, #03a9f4)); } .tg.on::after { left:21px; background:#fff; }
.tg.na { opacity:.35; pointer-events:none; }
.x { width:40px; height:40px; border-radius:50%; flex:none; display:flex; align-items:center; justify-content:center; cursor:pointer;
     background:rgba(127,127,127,.12); color:var(--primary-text-color); }
.x:active { background:rgba(127,127,127,.24); }
@media (hover:hover) { .x:hover, .ic.ent:hover { background:rgba(127,127,127,.24); } .ic.on.ent:hover, .tg:hover { filter:brightness(1.2); } .bk:hover { color:var(--primary-text-color); } }
.x ha-icon { --mdc-icon-size:22px; }
.bk { font-size:12px; color:var(--secondary-text-color); padding:0 4px; white-space:nowrap; cursor:pointer; }
.bd { overflow:auto; overscroll-behavior:contain; -webkit-overflow-scrolling:touch; padding:0 14px 16px; flex:1; --vertical-stack-card-gap:12px; }
.bd > * { display:block; }
.bd.fade { animation:fade .16s ease; }
@keyframes fade { from { opacity:.25; } to { opacity:1; } }
.miss { padding:24px 16px 28px; color:var(--secondary-text-color); font-size:14px; }
@media (max-width:640px) {
  /* bottom sheet; dvh follows the mobile browser's collapsing toolbars, vh is the fallback */
  .sheet { left:0; right:0; top:auto; bottom:0; width:100%; max-height:calc(100vh - 24px); max-height:calc(100dvh - 24px - env(safe-area-inset-top));
           border-radius:22px 22px 0 0; border-bottom:none;
           padding:0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); }
  /* slides in from below the screen edge (decelerating), leaves faster (accelerating) */
  .sheet { transform:translateY(100%); opacity:1; transition:transform .34s cubic-bezier(.2,.9,.25,1); }
  :host(.open) .sheet { transform:translateY(0); }
  :host(:not(.open)) .sheet { transition:transform .26s cubic-bezier(.5,0,.9,.6); }
  .scrim { transition:opacity .3s ease; }
  .sheet.drag { transition:none; }
  .hd { padding:18px 10px 10px 14px; gap:10px; touch-action:none; }   /* the header is the drag handle: no page scroll from it */
  .grab { display:block; position:absolute; top:7px; left:50%; width:36px; height:4px; margin-left:-18px; border-radius:2px; background:rgba(127,127,127,.4); }
  .x { width:44px; height:44px; }                       /* touch targets */
  .bk { padding:12px 4px; }
  .tt .n { font-size:18px; }
  .bd { padding:0 10px 14px; }
  /* too narrow beside the title: the header card gets a line of its own, under the title */
  .hd.has-hc { flex-wrap:wrap; row-gap:6px; }
  .hd.has-hc .tt { flex-basis:0; }
  .hc { order:1; flex-basis:100%; max-width:none; box-sizing:border-box; padding-left:52px; --dash-header-align:left; text-align:left; }
}
@media (prefers-reduced-motion:reduce) { .sheet, .scrim, :host(:not(.open)) .sheet { transition:none !important; } .bd.fade { animation:none; } }`;

let haEl = null;
const ha = () => (haEl && haEl.isConnected) ? haEl : (haEl = document.querySelector('home-assistant'));
const hass = () => ha()?.hass;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fire = () => window.dispatchEvent(new CustomEvent('location-changed', {detail: {replace: false}}));
const norm = h => { h = String(h ?? '').trim(); return !h ? '' : h.startsWith('#') ? h : '#' + h; };

// --- registry: every custom:dash-popup card of the current dashboard ------------------------------------------------
// 1st source: the live config on HA's panel element (internal, but immediate and follows edits)
function panelConfig() {
  const main = ha()?.shadowRoot?.querySelector('home-assistant-main');
  const panel = main?.shadowRoot?.querySelector('ha-drawer partial-panel-resolver ha-panel-lovelace')
             || main?.shadowRoot?.querySelector('partial-panel-resolver ha-panel-lovelace');
  return panel?.lovelace?.config || null;
}
// 2nd source: HA's public WebSocket command, per dashboard (url_path null = the default dashboard 'lovelace')
const ws = {key: undefined, conf: null, busy: false, sub: false};
const dashKey = () => location.pathname.split('/')[1] || '';
function fetchConfig() {
  const key = dashKey(), h = hass();
  if (ws.busy || ws.key === key || !h?.callWS) return;
  ws.busy = true;
  if (!ws.sub && h.connection?.subscribeEvents) {
    ws.sub = true;   // dashboard saved in the editor: read it again on the next use
    h.connection.subscribeEvents(() => { ws.key = undefined; }, 'lovelace_updated').catch(() => { ws.sub = false; });
  }
  h.callWS({type: 'lovelace/config', url_path: key === 'lovelace' ? null : key})
    .then(conf => { ws.key = key; ws.conf = conf; regConf = null; },
          err => { ws.key = key; ws.conf = null; warn('ws:' + key, 'could not read the dashboard configuration:', err?.message || err); })
    .finally(() => { ws.busy = false; adopt(); });
}
let regConf = null, REG = null;
function collect(o, out) {
  if (Array.isArray(o)) { for (const x of o) collect(x, out); return; }
  if (!o || typeof o !== 'object') return;
  if (o.type === 'custom:dash-popup' && o.hash) {
    out[norm(o.hash)] = o;
    for (const a of [].concat(o.aliases || [])) out[norm(a)] = o;
    return;
  }
  for (const k in o) if (typeof o[k] === 'object') collect(o[k], out);
}
// the pop-ups of the current dashboard, or null while (or if) its configuration can't be read
function registry() {
  let conf = panelConfig();
  if (!conf) {
    if (ws.key === dashKey()) conf = ws.conf;
    else if (curHash() || P.wantConfig) fetchConfig();   // only on a dashboard that is asked for a pop-up
  }
  if (!conf) return null;
  if (conf !== regConf) { regConf = conf; REG = {}; collect(conf.views || [], REG); built.clear(); }
  return REG;
}
// the configuration arrived after the URL already had a pop-up hash: open it now
function adopt() {
  const reg = registry(), h = curHash();
  if (reg && reg[h] && !trail.length) { trail = [{hash: h, pushed: false}]; render(); }
}

// --- history trail: the pop-ups stacked on top of each other in this tab ------------------------------------------
// entries {hash, pushed}: pushed = this pop-up was one history step on top of the previous URL (so back() closes it)
let trail = [];
const curHash = () => { try { return decodeURIComponent(location.hash || ''); } catch { return location.hash || ''; } };

function onNav(ev) {
  const reg = registry(), h = curHash(), def = reg && reg[h];
  const top = trail[trail.length - 1];
  if (ev.type === 'popstate') {
    if (!def) trail = [];
    else if (trail.length > 1 && trail[trail.length - 2].hash === h) trail.pop();
    else if (!top || top.hash !== h) trail = [{hash: h, pushed: false}];
  } else {
    const replaced = ev.detail && ev.detail.replace;
    if (!def) trail = [];
    else if (top && top.hash === h) { if (!replaced) history.back(); }   // opened twice (double click): drop the second step
    else if (replaced) { if (top) top.hash = h; else trail = [{hash: h, pushed: false}]; }
    else trail.push({hash: h, pushed: true});
  }
  render();
}

function close() {
  const top = trail[trail.length - 1];
  if (top && top.pushed) { history.back(); return; }
  trail = [];
  history.replaceState(history.state, '', location.pathname + location.search);
  fire();
}

// --- overlay ----------------------------------------------------------------------------------------------------------
// hass is polled while a pop-up is open (4x per second): HA replaces the hass object on every state batch (from 2027.1
// on only its states: the cards then get them from HA themselves), and a timer instead of a per-frame loop lets phones
// idle between updates
const PUMP_MS = 250;
let host = null, root = null, shown = null, stack = null, lastHass = null, headStates = [], headCard = null, raf = 0, building = 0, scrollLock = '';
// built pop-ups are kept (most recently used first) so reopening one is instant
const built = new Map(), KEEP = 8;
function mount() {
  if (host && host.isConnected) return true;
  const parent = ha()?.shadowRoot;
  if (!parent) { warn('mount', 'the <home-assistant> element was not found; pop-ups cannot be shown.'); return false; }
  host = document.createElement('dash-popup-host');
  root = host.attachShadow({mode: 'open'});
  root.innerHTML = `<style>${CSS}</style><div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true"><div class="hd"></div><div class="bd"></div></div>`;
  root.querySelector('.scrim').addEventListener('click', close);
  root.querySelector('.hd').addEventListener('click', ev => {
    const a = ev.target.closest('[data-a]'); if (!a) return;
    const def = shown && REG && REG[shown], h = hass();
    if (a.dataset.a === 'close') close();
    else if (a.dataset.a === 'info' && def?.entity) host.dispatchEvent(new CustomEvent('hass-more-info', {bubbles: true, composed: true, detail: {entityId: def.entity}}));
    else if (a.dataset.a === 'toggle' && def?.entity && h) h.callService('homeassistant', 'toggle', {entity_id: def.entity});
  });
  swipe(root.querySelector('.sheet'), root.querySelector('.hd'));
  parent.appendChild(host);
  return true;
}

// bottom sheet (phones): drag the header down to close; a short or slow drag snaps back.
// Touch events, not pointer events: the browser fires pointercancel as soon as it decides a touch is a scroll or
// pull-to-refresh. Touch events keep coming in that case, and preventDefault on touchmove keeps the page still.
function swipe(sheet, handle) {
  let y0 = 0, t0 = 0, dy = 0, on = false;
  const phone = () => matchMedia('(max-width:640px)').matches;
  handle.addEventListener('touchstart', ev => {
    if (!phone() || ev.touches.length !== 1 || ev.composedPath().some(n => n.matches?.('[data-a], [onclick]'))) return;
    on = true; y0 = ev.touches[0].clientY; t0 = ev.timeStamp; dy = 0;
    sheet.classList.add('drag');
  }, {passive: true});
  handle.addEventListener('touchmove', ev => {
    if (!on) return;
    if (ev.cancelable) ev.preventDefault();
    dy = Math.max(0, ev.touches[0].clientY - y0);
    sheet.style.transform = `translateY(${dy}px)`;
  }, {passive: false});
  const end = ev => {
    if (!on) return;
    on = false; sheet.classList.remove('drag'); sheet.style.transform = '';
    const v = dy / Math.max(1, ev.timeStamp - t0);            // px/ms
    if (ev.type === 'touchend' && (dy > sheet.offsetHeight * 0.25 || (dy > 40 && v > 0.5))) close();
  };
  handle.addEventListener('touchend', end);
  handle.addEventListener('touchcancel', end);
}

const ON = ['on', 'open', 'heat', 'cool', 'heat_cool', 'playing', 'cleaning', 'home'];
// the states the header shows: the header entity's and those that light up its icon
const watched = def => [def.entity, ...[].concat(def.active || [])].filter(Boolean);
const isLit = (def, h) => watched(def).some(id => ON.includes(h?.states?.[id]?.state));
function header(def) {
  const h = hass(), s = def.entity && h?.states?.[def.entity];
  headStates = watched(def).map(id => h?.states?.[id]);
  const live = s && !['unavailable', 'unknown'].includes(s.state), on = s && ON.includes(s.state);
  const lit = isLit(def, h);
  const sub = s ? (h.formatEntityState ? h.formatEntityState(s) : s.state) : '';   // HA's own, translated state text
  const canToggle = s && /^(switch|light|fan|input_boolean|automation)\./.test(def.entity);
  const prev = trail.length > 1 ? REG[trail[trail.length - 2].hash] : null;
  return `<div class="grab"></div><div class="ic ${s ? 'ent' : ''} ${lit ? 'on' : ''}" ${lit && def.active_color ? `style="--dash-on:${esc(def.active_color)}"` : ''} ${s ? `data-a="info" title="${esc(t('details'))}"` : ''}><ha-icon icon="${esc(def.icon || 'mdi:dock-window')}"></ha-icon></div>
    <div class="tt"><div class="n">${esc(def.name || '')}</div>${sub ? `<div class="s">${esc(sub)}</div>` : ''}</div>
    ${def.header_card ? '<div class="hc"></div>' : ''}
    ${canToggle ? `<div class="tg ${on ? 'on' : ''} ${live ? '' : 'na'}" data-a="toggle" role="switch" aria-checked="${on ? 'true' : 'false'}" title="${esc(t('toggle'))}"></div>` : ''}
    ${prev ? `<span class="bk" data-a="close" title="${esc(t('back'))}">‹ ${esc(prev.name)}</span>` : ''}
    <div class="x" data-a="close" role="button" title="${esc(prev ? t('backTo', {name: prev.name || ''}) : t('close'))}"><ha-icon icon="${prev ? 'mdi:arrow-left' : 'mdi:close'}"></ha-icon></div>`;
}

// the header's markup is replaced when a state it shows changes; the header card is an element of its own and moves over
function paintHeader(def) {
  const hd = root.querySelector('.hd');
  hd.classList.toggle('has-hc', !!def.header_card);
  hd.innerHTML = header(def);
  if (headCard) hd.querySelector('.hc')?.append(headCard);
}

function pump() {
  raf = 0;
  if (!shown) return;
  const h = hass(), def = REG && REG[shown];
  if (h && def) {
    if (h !== lastHass) { lastHass = h; if (stack) stack.hass = h; if (headCard) headCard.hass = h; }
    if (watched(def).some((id, i) => h.states?.[id] !== headStates[i])) paintHeader(def);
  }
  raf = setTimeout(pump, PUMP_MS);
}

function message(text) {
  const d = document.createElement('div');
  d.className = 'miss'; d.textContent = text;
  return d;
}

async function build(def) {
  if (typeof window.loadCardHelpers !== 'function') { warn('helpers', 'window.loadCardHelpers is missing.'); return message(t('noHelpers')); }
  try {
    const helpers = await window.loadCardHelpers();
    const el = helpers.createCardElement({type: 'vertical-stack', cards: Array.isArray(def.cards) ? def.cards : []});
    if (def.header_card) el._head = helpers.createCardElement(def.header_card);   // kept and dropped with the pop-up's cards
    return el;
  } catch (err) {
    warn('build:' + def.hash, `pop-up ${def.hash} could not be built:`, err);
    return message(t('failed', {error: err?.message || err}));
  }
}

async function render() {
  const reg = registry();
  const top = trail[trail.length - 1];
  const def = top && reg && reg[top.hash];
  if (!def) { hide(); return; }
  if (!mount()) return;
  const id = ++building;                                   // also stops a pop-up that is still being built
  if (shown && reg[shown] === def) { paintHeader(def); return; }
  let el = built.get(def);
  if (!el) {
    el = await build(def);
    if (id !== building) return;
    if (el.classList.contains('miss')) el._failed = true;
  }
  built.delete(def);
  if (!el._failed) { built.set(def, el); for (const k of built.keys()) { if (built.size <= KEEP) break; built.delete(k); } }
  el.hass = hass();
  const bd = root.querySelector('.bd');
  bd.replaceChildren(el);
  bd.scrollTop = 0;
  const first = !shown;
  if (!first) { bd.classList.remove('fade'); void bd.offsetWidth; bd.classList.add('fade'); }
  shown = top.hash; stack = el; lastHass = hass();
  headCard = el._head || null;
  if (headCard) headCard.hass = hass();
  paintHeader(def);
  root.querySelector('.sheet').setAttribute('aria-label', def.name || '');
  if (first) {
    scrollLock = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    // start the slide-in only after the new content had a frame to lay out and paint
    void host.offsetWidth;
    requestAnimationFrame(() => requestAnimationFrame(() => { if (shown) host.classList.add('open'); }));
  }
  if (!raf) raf = setTimeout(pump, PUMP_MS);
}

function hide() {
  building++;
  if (!shown) return;
  shown = null; stack = null; headCard = null; lastHass = null;
  if (raf) { clearTimeout(raf); raf = 0; }
  document.documentElement.style.overflow = scrollLock;
  const r = root;
  host.classList.remove('open');
  setTimeout(() => { if (!shown) { r.querySelector('.bd').replaceChildren(); r.querySelector('.hd').replaceChildren(); } }, 380);   // after the exit animation
}

// --- public API ---------------------------------------------------------------------------------------------------------
// dashPopup.open('#hash') -> true when the pop-up exists (or the dashboard is still loading), false when it doesn't exist
// or the dashboard's configuration can't be read; a caller can then fall back (e.g. to more-info)
if (!window.dashPopup) window.dashPopup = {
  version: VERSION,
  has: h => !!(registry() || {})[norm(h)],
  open(h) {
    h = norm(h);
    P.wantConfig = true;
    const reg = registry();
    if (reg ? !reg[h] : P.gaveUp || ws.key === dashKey()) return false;
    history.pushState(history.state, '', location.pathname + location.search + h);
    fire();
    return true;
  },
  close,
};

if (!P.wired) {
  P.wired = true;
  window.addEventListener('location-changed', onNav);
  window.addEventListener('popstate', onNav);
  // Esc closes the pop-up, unless it belongs to a dialog opened on top of it (more-info, confirm)
  window.addEventListener('keydown', ev => {
    if (ev.key !== 'Escape' || !shown || ev.defaultPrevented) return;
    if (ev.composedPath().some(n => n.tagName && /DIALOG/.test(n.tagName))) return;
    close();
  });
  // a URL that already carries a pop-up hash (reload, link): open it once the dashboard is there (up to 20 s)
  let tries = 0;
  const boot = () => {
    if (registry()) { adopt(); return; }
    if (++tries < 80) { setTimeout(boot, 250); return; }
    P.gaveUp = true;
    if (curHash()) warn('boot', 'the dashboard configuration could not be read; pop-ups cannot be opened.');
  };
  boot();
  console.info(`%c ${TAG.toUpperCase()} %c ${VERSION} `, 'background:#555;color:#fff;border-radius:3px 0 0 3px', 'background:#03a9f4;color:#fff;border-radius:0 3px 3px 0');
}

// --- shared bits of the layout cards ------------------------------------------------------------------------------------
async function helpers() {
  if (typeof window.loadCardHelpers !== 'function') throw new Error('window.loadCardHelpers is missing');
  return window.loadCardHelpers();
}
function needCards(c, card) {
  if (!c || !Array.isArray(c.cards)) throw new Error(t('noCards', {card}));
}

// --- custom:dash-popup: the definition. On a view it is a small index entry that opens its pop-up ----------------------
class DashPopupCard extends HTMLElement {
  static getStubConfig() { return {hash: '#my-popup', name: 'My pop-up', icon: 'mdi:dock-window', cards: [{type: 'markdown', content: 'Hello'}]}; }
  setConfig(c) {
    if (!c || !norm(c.hash)) throw new Error(t('noHash'));
    if (c.cards !== undefined) needCards(c, 'dash-popup');
    this._c = c; this._r = false;
  }
  set hass(h) {
    if (this._r) return; this._r = true;
    const c = this._c, hash = norm(c.hash), aliases = [].concat(c.aliases || []).map(norm);
    this.innerHTML = `<ha-card style="display:flex;align-items:center;gap:12px;padding:10px 14px;cursor:pointer">
      <ha-icon icon="${esc(c.icon || 'mdi:dock-window')}" style="color:var(--secondary-text-color)"></ha-icon>
      <div style="min-width:0"><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(c.name || hash)}</div>
      <div style="font-size:12px;color:var(--secondary-text-color)">${esc(hash)}${aliases.length ? ' · ' + esc(aliases.join(' ')) : ''}</div></div></ha-card>`;
    this.onclick = () => window.dashPopup.open(hash);
  }
  getCardSize() { return 1; }
  getGridOptions() { return {columns: 6, rows: 1}; }
}

// --- custom:dash-row: cards side by side, all as tall as the tallest; stacked when the row is narrower than
// cards x min (px). {type: custom:dash-row, min: 260, cards: [...]}. HA's grid card keeps its column count on phones
// and does not stretch its cards.
class DashRow extends HTMLElement {
  static getStubConfig() { return {min: 260, cards: [{type: 'markdown', content: 'A'}, {type: 'markdown', content: 'B'}]}; }
  setConfig(c) { needCards(c, 'dash-row'); this._c = c; this._els = null; if (this._h) this.hass = this._h; }
  _watch() { if (!this._ro && typeof ResizeObserver === 'function') { this._ro = new ResizeObserver(() => this._fit()); this._ro.observe(this); } }
  async _build() {
    const hp = await helpers(), c = this._c;                // read after the wait: the config may be a newer one by then
    if (!this.shadowRoot) {
      this.attachShadow({mode: 'open'}).innerHTML = `<style>
        :host { display:block; } .r { display:grid; gap:var(--dash-row-gap, 12px); align-items:stretch; }
        .r > * { display:block; min-width:0; height:100%; }</style><div class="r"></div>`;
    }
    if (this.isConnected) this._watch();
    this._els = c.cards.map(cc => {
      const el = hp.createCardElement(cc);
      el.addEventListener('ll-rebuild', ev => { ev.stopPropagation(); this._els = null; this._build(); }, {once: true});
      if (this._h) el.hass = this._h;
      return el;
    });
    this.shadowRoot.querySelector('.r').replaceChildren(...this._els);
    this._fit();
  }
  _fit() {
    const r = this.shadowRoot?.querySelector('.r'); if (!r || !this._c) return;
    const n = this._c.cards.length || 1, w = this.clientWidth;
    const cols = w && w < n * (this._c.min || 260) ? 1 : n;
    if (r._cols !== cols) { r._cols = cols; r.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`; }
  }
  set hass(h) {
    this._h = h;
    if (!this._c) return;
    if (!this._els) {
      if (!this._pending) { this._pending = true; this._build().catch(err => warn('row', 'dash-row:', err)).finally(() => { this._pending = false; }); }
      return;
    }
    for (const el of this._els) el.hass = h;
  }
  disconnectedCallback() { this._ro?.disconnect(); this._ro = null; }
  connectedCallback() { if (this.shadowRoot) { this._watch(); this._fit(); } }
  getCardSize() { return 3; }
}

// --- custom:dash-stack: a box: several cards in one card frame, with an optional header. HA's vertical stack lays the
// cards out (a single card stands alone); the frame is one ha-card with the theme's border and shadow, and the cards
// inside lose their own frame.
//
// The header: icon and name on the left, `items` (texts, pills, buttons, switches, choices), Home Assistant's heading
// badges and any card on the right. It comes from the configuration, and a card inside the box can set or change it while
// it runs: it fires a `dash-header` event (bubbles, composed, cancelable) with the same keys in `detail`. So a card that
// computes its content works out the header's live texts in the same go. The box answers with preventDefault(): when
// dispatchEvent() returns true, there is no box around the card and it can show the texts itself.
const STACK_CSS = `
:host { display:block; min-width:0; }
ha-card { display:flex; flex-direction:column; height:100%; box-sizing:border-box; overflow:hidden;
  border:var(--dash-stack-border, var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, #e0e0e0)));
  box-shadow:var(--dash-stack-shadow, var(--ha-card-box-shadow, none));
  background:var(--ha-card-background, var(--card-background-color, #fff));
  -webkit-backdrop-filter:var(--ha-card-backdrop-filter, none); backdrop-filter:var(--ha-card-backdrop-filter, none); }
.s, .hc { --ha-card-border-width:0px; --ha-card-box-shadow:none; --ha-card-background:transparent; --ha-card-border-radius:0px; --ha-card-backdrop-filter:none; }
.s { flex:1 1 auto; min-width:0; } .s > * { display:block; height:100%; } .s > [hidden] { display:none; }
.h { display:flex; align-items:center; gap:10px; min-height:32px; padding:var(--dash-stack-header-padding, 14px 16px 0); line-height:normal; }
.h.end { padding-bottom:14px; }   /* a header without cards below it */
.h[hidden] { display:none; }
.l { display:flex; align-items:center; gap:10px; flex:1; min-width:min-content; }
.l ha-icon { flex:none; display:flex; --mdc-icon-size:22px; color:var(--secondary-text-color); }
.l.on ha-icon { color:var(--dash-on, var(--primary-color, #03a9f4)); }
.l ha-icon[hidden] { display:none; }
.n { font-size:18px; color:var(--primary-text-color); }
.n2 { font-size:12px; color:var(--secondary-text-color); } .n2:empty { display:none; }
/* the header keeps its height (32 px, two lines or not) however narrow the box is: first the text at the right wraps, and
   only then the name, a pill or the second line ends in an ellipsis */
.h:not(.large) .l { flex:1 1 auto; min-width:0; } .h:not(.large) .l > div { flex:1; min-width:0; }
.h:not(.large) .n { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } .h:not(.large) .l.two .n { line-height:19px; }
.h:not(.large) .n2 { width:0; min-width:100%; line-height:13px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.h.large ha-icon.li { --mdc-icon-size:46px; } .h.large .n { font-size:34px; font-weight:300; line-height:1; } .h.large .n2 { margin-top:4px; }
.i { display:contents; }
[data-i] { cursor:pointer; } .l[data-i]:focus-visible, .i [data-i]:focus-visible { outline:2px solid var(--primary-color, #03a9f4); outline-offset:2px; border-radius:4px; }
.m { flex:0 99999 auto; font-size:12px; color:var(--secondary-text-color); text-align:right; }
.m.ic { display:inline-flex; align-items:center; gap:4px; } .m ha-icon { flex:none; display:flex; --mdc-icon-size:16px; }
.m + .m { margin-left:12px; }
.m[data-i] { transition:filter .15s, color .15s; }
.p { display:inline-flex; flex:0 99999 auto; min-width:0; box-sizing:border-box; align-items:center; gap:4px; font-size:12px; padding:4px 10px; border-radius:999px; white-space:nowrap;
  color:var(--primary-text-color); background:color-mix(in srgb, var(--primary-text-color, #888) 6%, transparent); }
.p.c { color:color-mix(in srgb, var(--c) 65%, var(--primary-text-color)); background:color-mix(in srgb, var(--c) 17%, transparent); }
.p > .x { overflow:hidden; text-overflow:ellipsis; } .p.ic { padding-left:7px; } .p ha-icon { flex:none; display:flex; --mdc-icon-size:14px; }
.p + .p, .b + .b { margin-left:-4px; } .p + .b { margin-left:4px; }
.b { width:32px; height:32px; flex:none; border-radius:50%; display:flex; align-items:center; justify-content:center; color:var(--primary-text-color);
  background:color-mix(in srgb, var(--primary-text-color, #888) 6%, transparent); }
.b.on { --a:var(--c, var(--dash-on, var(--primary-color, #03a9f4))); color:var(--a); background:color-mix(in srgb, var(--a) 16%, transparent); }
.b ha-icon { display:flex; --mdc-icon-size:18px; }
.w { position:relative; width:44px; height:26px; flex:none; border-radius:999px; transition:background .2s;
  background:color-mix(in srgb, var(--primary-text-color, #888) 14%, transparent); }
.w::after { content:''; position:absolute; top:3px; left:3px; width:20px; height:20px; border-radius:50%; background:#cfcfcf; transition:left .2s, background .2s; }
.w.on { background:var(--c, var(--dash-on, var(--primary-color, #03a9f4))); } .w.on::after { left:21px; background:#fff; }
.g { display:flex; flex:none; max-width:100%; border-radius:9px; overflow:hidden; background:color-mix(in srgb, #000 25%, transparent); }
.g span { padding:6px 11px; font-size:12px; white-space:nowrap; color:var(--primary-text-color); }
.g span.on { background:var(--c, var(--primary-color, #03a9f4)); color:var(--text-primary-color, #fff); }
.hc { min-width:0; max-width:100%; font-size:12px; color:var(--secondary-text-color); text-align:var(--dash-header-align, right);
  --dash-header-align:right; --ha-heading-card-title-min-width:0px; }
.hc > * { display:block; }
/* badges, a card or a choice can be wide: they go below the name when both do not fit side by side */
.h.wide { flex-wrap:wrap; justify-content:flex-end; row-gap:6px; } .h.wide .l { flex:1 0 auto; max-width:100%; }
@media (hover:hover) {
  .m[data-i]:hover { filter:brightness(1.4); color:var(--primary-text-color); }
  .b[data-i]:hover { background:color-mix(in srgb, var(--primary-text-color, #888) 12%, transparent); }
  .p[data-i]:hover, .w[data-i]:hover { filter:brightness(1.2); }
  .l[data-i]:hover { filter:brightness(1.3); }
  .g span[data-i]:hover { background:color-mix(in srgb, var(--primary-text-color, #888) 6%, transparent); }
}`;
const HEADER_KEYS = ['name', 'secondary', 'icon', 'entity', 'text', 'items', 'badges', 'header_card'];
const canTap = a => !!a && a.action !== 'none';
// an item with an entity follows it: its state is the text and whether it is on, a tap toggles it or shows its details
function liveItem(it, h) {
  if (!it.entity) return it;
  const press = ['button', 'switch'].includes(it.style);
  return {text: press ? undefined : stateText(it.entity, h), active: ON.includes(h?.states?.[it.entity]?.state), tap_action: {action: press ? 'toggle' : 'more-info'}, ...it};
}
const stateText = (id, h) => { const s = h?.states?.[id]; return !s ? '–' : h.formatEntityState ? h.formatEntityState(s) : s.state; };
const headEntities = d => [...watched(d), ...(d.items || []).map(it => it?.entity).filter(Boolean)];
// one entry of the header's right side; `i` is where its action is found again on a click ("2", or "2.1" in a choice)
function headerItem(it, i) {
  const st = it.style || 'text', nav = it.tap_action?.action === 'navigate';
  const attrs = (cls, x, at, role = 'button') => `class="${cls}${x.active ? ' on' : ''}"${x.color ? ` style="--c:${esc(x.color)}${st === 'text' ? ';color:var(--c)' : ''}"` : ''}`
    + `${x.title ? ` title="${esc(x.title)}" aria-label="${esc(x.title)}"` : ''}${canTap(x.tap_action) ? ` data-i="${at}" role="${role}" tabindex="0"` : ''}`;
  const icon = it.icon ? `<ha-icon icon="${esc(it.icon)}"></ha-icon>` : '', ic = icon ? ' ic' : '';
  const text = [].concat(it.text ?? []).map(x => x && typeof x === 'object' ? `<span${x.color ? ` style="color:${esc(x.color)}"` : ''}>${esc(x.text)}</span>` : esc(x)).join('');
  if (st === 'button') return `<span ${attrs('b', it, i)}>${icon}</span>`;
  if (st === 'switch') return `<span ${attrs('w', it, i, 'switch')} aria-checked="${it.active ? 'true' : 'false'}"></span>`;
  if (st === 'pill') return `<span ${attrs('p' + ic + (it.color ? ' c' : ''), it, i)}>${icon}<span class="x">${text}</span></span>`;
  if (st === 'choice') return `<span class="g">${(it.options || []).map((o, k) => `<span ${attrs('o', o, `${i}.${k}`)}>${esc(o.text)}</span>`).join('')}</span>`;
  // a text that leads somewhere else ends in an arrow
  return `<span ${attrs('m' + ic, it, i)}>${icon}<span>${text}${nav ? ' <span style="position:relative;top:-.08em">›</span>' : ''}</span></span>`;
}
class DashStack extends HTMLElement {
  static getStubConfig() { return {name: 'My box', icon: 'mdi:home', cards: [{type: 'markdown', content: 'A'}, {type: 'markdown', content: 'B'}]}; }
  // the visual editor: Home Assistant builds it from this list; the cards and the lists stay in the YAML editor
  static getConfigForm() {
    const text = name => ({name, selector: {text: {}}});
    return {
      schema: [
        text('name'), text('secondary'),
        {type: 'grid', name: '', schema: [
          {name: 'icon', selector: {icon: {}}, context: {icon_entity: 'entity'}},
          {name: 'size', selector: {select: {mode: 'dropdown', options: [{value: 'normal', label: t('normal')}, {value: 'large', label: t('large')}]}}}]},
        {name: 'entity', selector: {entity: {}}},
        {name: 'tap_action', selector: {ui_action: {default_action: 'more-info'}}},
        {name: 'active', selector: {entity: {multiple: true}}},
      ],
      computeLabel: s => t('f_' + s.name),
      computeHelper: s => s.name === 'entity' ? t('h_entity') : s.name === 'active' ? t('h_cards') : undefined,
    };
  }
  constructor() {
    super();
    this.addEventListener('dash-header', ev => {
      if (ev.composedPath()[0] === this) return;             // its own, meant for a box around this one
      ev.stopPropagation(); ev.preventDefault();
      this._live = ev.detail || null;
      this._header();
    });
  }
  setConfig(c) { needCards(c, 'dash-stack'); this._c = c; this._el = null; this._live = null; if (this._h) this.hass = this._h; }
  _frame() {
    const root = this.attachShadow({mode: 'open'});
    root.innerHTML = `<style>${STACK_CSS}</style><ha-card><div class="h" hidden><div class="l"><ha-icon class="li"></ha-icon><div><div class="n"></div><div class="n2"></div></div></div><div class="i"></div></div><div class="s"></div></ha-card>`;
    const tap = ev => {
      const at = ev.target.closest?.('[data-i]')?.dataset.i;
      if (at === undefined || (ev.type === 'keydown' && !['Enter', ' '].includes(ev.key))) return;
      ev.preventDefault(); ev.stopPropagation();
      const d = this._head, [i, k] = at.split('.');
      const x = at === 'l' ? {tap_action: d.tap} : k === undefined ? d.items[i] : d.items[i].options[k];
      this.dispatchEvent(new CustomEvent('hass-action', {bubbles: true, composed: true, detail: {action: 'tap', config: {entity: x.entity || d.entity, tap_action: x.tap_action}}}));
    };
    const h = root.querySelector('.h');
    h.addEventListener('click', tap); h.addEventListener('keydown', tap);
  }
  async _build() {
    if (!this.shadowRoot) this._frame();
    const hp = await helpers(), c = this._c;                 // read after the wait: the config may be a newer one by then
    const make = cc => {
      const el = hp.createCardElement(cc);
      el.addEventListener('ll-rebuild', ev => { ev.stopPropagation(); this._el = null; this._build(); }, {once: true});
      if (this._h) el.hass = this._h;
      return el;
    };
    // a card with visibility conditions needs the stack, which evaluates them
    const single = c.cards.length === 1 && !c.cards[0]?.visibility;
    const el = make(single ? c.cards[0] : {type: 'vertical-stack', cards: c.cards});
    // the badges are those of HA's heading card, drawn by a heading card without a heading
    this._right = [c.badges?.length ? {type: 'heading', badges: c.badges} : null, c.header_card].filter(Boolean).map(make);
    this._el = el;
    const h = this.shadowRoot.querySelector('.h');
    h.querySelectorAll('.hc').forEach(x => x.remove());
    for (const x of this._right) { const d = document.createElement('div'); d.className = 'hc'; d.append(x); h.append(d); }
    this._header();
    this.shadowRoot.querySelector('.s').replaceChildren(...(c.cards.length ? [el] : []));
  }
  // draws the header; only what has changed is touched, so icons do not blink
  _header() {
    const h = this.shadowRoot?.querySelector('.h');
    if (!h || !this._c) return;
    const d = {...this._c, ...this._live};
    h.hidden = !HEADER_KEYS.some(k => d[k] != null && d[k] !== '');
    if (h.hidden) return;
    const text = d.text ?? (d.entity && !d.items ? stateText(d.entity, this._h) : '');
    const tap = d.tap_action || (d.entity ? {action: 'more-info'} : null);
    const items = [...(text !== '' && [].concat(text).length ? [{text, tap_action: tap}] : []), ...(d.items || []).filter(Boolean).map(it => liveItem(it, this._h))];
    this._head = {entity: d.entity, tap, items};
    const l = h.querySelector('.l'), icon = l.querySelector('ha-icon'), lit = isLit(d, this._h);
    const set = (el, k, v) => { if (v == null) el.removeAttribute(k); else if (el.getAttribute(k) !== v) el.setAttribute(k, v); };
    icon.hidden = !d.icon;
    set(icon, 'icon', d.icon || null);
    set(icon, 'style', d.icon_color ? `color:${d.icon_color}` : lit && d.active_color ? `color:${d.active_color}` : null);
    l.classList.toggle('on', lit);
    for (const [k, v] of [['data-i', 'l'], ['role', 'button'], ['tabindex', '0']]) set(l, k, canTap(tap) ? v : null);
    for (const [cls, v] of [['.n', d.name], ['.n2', d.secondary]]) {
      const n = l.querySelector(cls), t = String(v ?? '');
      if (n.textContent !== t) n.textContent = t;
    }
    l.classList.toggle('two', !!d.secondary);
    h.classList.toggle('large', d.size === 'large');
    h.classList.toggle('wide', !!this._right?.length || items.some(x => x.style === 'choice'));
    h.classList.toggle('end', !this._c.cards.length);
    const box = h.querySelector('.i'), html = items.map(headerItem);
    html.forEach((x, i) => {
      const old = box.children[i];
      if (old?._html === x) return;
      const t = document.createElement('template'); t.innerHTML = x;
      const el = t.content.firstElementChild; el._html = x;
      if (old) old.replaceWith(el); else box.append(el);
    });
    while (box.children.length > html.length) box.lastElementChild.remove();
  }
  set hass(h) {
    const old = this._seen;
    this._h = h;
    if (!this._c) return;
    if (!this._el) {
      if (!this._pending) { this._pending = true; this._build().catch(err => warn('stack', 'dash-stack:', err)).finally(() => { this._pending = false; }); }
      return;
    }
    this._el.hass = h;
    for (const x of this._right) x.hass = h;
    // the header itself shows few states: draw it again only when one of them is new
    this._seen = headEntities({...this._c, ...this._live}).map(id => h?.states?.[id]);
    if (!old || old.length !== this._seen.length || old.some((x, i) => x !== this._seen[i])) this._header();
  }
  getCardSize() {
    const n = this._el?.getCardSize ? this._el.getCardSize() : (this._c?.cards.length || 1);
    if (!this._c || !HEADER_KEYS.some(k => this._c[k] != null)) return n;
    return n?.then ? n.then(x => x + 1) : n + 1;
  }
}

// --- custom:dash-heading: a section header as a solid bar (stays readable on busy backgrounds). Same keys as HA's
// heading card (heading, icon); one grid row like the heading card.
class DashHeading extends HTMLElement {
  static getStubConfig() { return {heading: 'Heading', icon: 'mdi:home'}; }
  setConfig(c) {
    this._c = c || {};
    if (!this.shadowRoot) this.attachShadow({mode: 'open'});
    const accent = 'var(--dash-heading-accent, var(--primary-color, #03a9f4))';
    this.shadowRoot.innerHTML = `<style>
      :host { display:block; height:100%; }
      .w { height:100%; display:flex; align-items:flex-end; }
      .b { box-sizing:border-box; width:100%; height:44px; display:flex; align-items:center; gap:10px; padding:0 14px;
        border-radius:var(--ha-card-border-radius, 12px); border:1px solid var(--ha-card-border-color, var(--divider-color, rgba(127,127,127,.25)));
        background:var(--dash-heading-background, linear-gradient(90deg, color-mix(in srgb, ${accent} 16%, transparent), color-mix(in srgb, ${accent} 4%, transparent) 45%, transparent 80%),
          color-mix(in srgb, var(--dash-card-solid, var(--ha-card-background, var(--card-background-color, #1c1c1c))) 50%, transparent));
        box-shadow:inset 2px 0 0 color-mix(in srgb, ${accent} 85%, transparent), var(--dash-heading-shadow, 0 4px 14px rgba(0,0,0,.2));
        -webkit-backdrop-filter:blur(6px); backdrop-filter:blur(6px); }
      ha-icon { --mdc-icon-size:20px; color:var(--dash-hl, ${accent}); display:flex; }
      .t { font-size:14px; font-weight:600; letter-spacing:.09em; text-transform:uppercase; color:var(--primary-text-color);
        white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      </style><div class="w"><div class="b">${this._c.icon ? `<ha-icon icon="${esc(this._c.icon)}"></ha-icon>` : ''}<span class="t">${esc(this._c.heading)}</span></div></div>`;
  }
  set hass(h) { this._h = h; }
  getCardSize() { return 1; }
  getGridOptions() { return {columns: 'full', rows: 1, min_columns: 3}; }
}

for (const [tag, cls] of [['dash-popup', DashPopupCard], ['dash-row', DashRow], ['dash-stack', DashStack], ['dash-heading', DashHeading],
                          ['dash-popup-host', class extends HTMLElement {}]])
  if (!customElements.get(tag)) customElements.define(tag, cls);

window.customCards = window.customCards || [];
for (const c of [
  {type: 'dash-popup', name: 'Dash pop-up', description: 'A pop-up, opened from any view of the dashboard by its #hash.'},
  {type: 'dash-row', name: 'Dash row', description: 'Cards side by side, equally tall; stacked on narrow screens.'},
  {type: 'dash-stack', name: 'Dash stack', description: 'A box: several cards in one frame, with an optional header.'},
  {type: 'dash-heading', name: 'Dash heading', description: 'A section header bar that stays readable on busy backgrounds.'},
]) if (!window.customCards.some(x => x.type === c.type)) window.customCards.push(c);
