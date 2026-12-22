// Fake Home Assistant page for the tests (jsdom): <home-assistant> with hass, optionally the panel tree that carries
// the dashboard's live config, and loadCardHelpers.
import {JSDOM} from 'jsdom';

export function setup({config, panel = true, helpers = true, ws, lang = 'en', path = '/lovelace/home'} = {}) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://ha.test' + path, pretendToBeVisual: true});
  const w = dom.window;
  const raf = f => setTimeout(f, 5);
  w.requestAnimationFrame = raf; w.cancelAnimationFrame = clearTimeout;
  w.ResizeObserver = class { constructor(f) { this.f = f; } observe() {} disconnect() {} };
  Object.assign(globalThis, {window: w, document: w.document, history: w.history, location: w.location,
    HTMLElement: w.HTMLElement, customElements: w.customElements, CustomEvent: w.CustomEvent, ResizeObserver: w.ResizeObserver,
    requestAnimationFrame: raf, cancelAnimationFrame: clearTimeout, matchMedia: () => ({matches: false})});
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: w.navigator});
  const ha = document.createElement('home-assistant'); document.body.appendChild(ha);
  const hr = ha.attachShadow({mode: 'open'});
  if (panel) {
    const main = document.createElement('home-assistant-main'); hr.appendChild(main);
    const mr = main.attachShadow({mode: 'open'});
    const res = document.createElement('partial-panel-resolver'); mr.appendChild(res);
    const pl = document.createElement('ha-panel-lovelace'); res.appendChild(pl);
    pl.lovelace = {config};
  }
  const calls = [], wsCalls = [], subs = [];
  const hass = {
    states: {'switch.demo': {entity_id: 'switch.demo', state: 'on', attributes: {}}},
    locale: {language: lang},
    formatEntityState: s => ({on: lang === 'de' ? 'An' : 'On', off: lang === 'de' ? 'Aus' : 'Off', unavailable: lang === 'de' ? 'Nicht verfügbar' : 'Unavailable'}[s.state] ?? s.state),
    callService: (...a) => calls.push(a),
    callWS: async msg => { wsCalls.push(msg); if (!ws) throw new Error('unknown command'); return ws(msg); },
    connection: {subscribeEvents: async (cb, type) => { subs.push({cb, type}); return () => {}; }},
  };
  ha.hass = hass;
  const made = [];
  if (helpers) w.loadCardHelpers = async () => ({createCardElement: c => {
    const e = document.createElement('div'); e.dataset.type = c.type; e.textContent = JSON.stringify(c); made.push(c); return e; }});
  const warnings = [];
  console.warn = (...a) => warnings.push(a.join(' '));
  console.info = () => {};
  return {w, ha, hr, hass, calls, wsCalls, subs, made, warnings};
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const pop = (hash, name, extra = {}) => ({type: 'custom:dash-popup', hash, name, icon: 'mdi:sofa', cards: [{type: 'markdown', content: name}], ...extra});
export const go = h => { history.pushState(null, '', location.pathname + h); window.dispatchEvent(new window.CustomEvent('location-changed')); };

let failed = 0, passed = 0;
export function ok(cond, name, detail) {
  if (cond) { passed++; console.log('PASS ' + name); return; }
  failed++; process.exitCode = 1;
  console.log('FAIL ' + name + (detail === undefined ? '' : '\n     ' + JSON.stringify(detail)));
}
export function done(file) { console.log(`${file}: ${passed} passed, ${failed} failed`); process.exit(); }
export const load = () => import(new URL('../dash-popup.js', import.meta.url));
