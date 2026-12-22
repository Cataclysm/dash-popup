// The layout cards: dash-row, dash-stack, dash-heading, and the dash-popup definition card; German texts
import {setup, sleep, pop, ok, done, load} from './setup.mjs';

const {hass, made} = setup({config: {views: []}, lang: 'de'});
await load();

const row = document.createElement('dash-row'); document.body.appendChild(row);
row.setConfig({type: 'custom:dash-row', min: 300, cards: [{type: 'a'}, {type: 'b'}]});
Object.defineProperty(row, 'clientWidth', {configurable: true, get: () => 800});
row.hass = hass; await sleep(20);
const cells = [...row.shadowRoot.querySelector('.r').children];
ok(cells.length === 2 && cells.every(c => c.hass === hass), 'dash-row builds its cards and passes hass');
ok(row.shadowRoot.querySelector('.r').style.gridTemplateColumns.startsWith('repeat(2'), 'dash-row: 2 columns at 800 px');
Object.defineProperty(row, 'clientWidth', {configurable: true, get: () => 390}); row._fit();
ok(row.shadowRoot.querySelector('.r').style.gridTemplateColumns.startsWith('repeat(1'), 'dash-row: stacked at 390 px');
const h2 = {...hass}; row.hass = h2; ok(cells.every(c => c.hass === h2), 'dash-row passes a new hass on');
row.setConfig({cards: [{type: 'old'}]}); row.setConfig({cards: [{type: 'new'}]}); await sleep(20);   // typing in the card editor
ok(row.shadowRoot.querySelector('.r').textContent === '{"type":"new"}', 'dash-row draws the configuration set last', row.shadowRoot.querySelector('.r').textContent);

const st = document.createElement('dash-stack'); document.body.appendChild(st);
st.setConfig({cards: [{type: 'c'}, {type: 'd'}]}); st.hass = hass; await sleep(20);
const inner = st.shadowRoot.querySelector('ha-card .s').firstElementChild;
ok(inner?.dataset.type === 'vertical-stack' && inner.hass === hass, 'dash-stack: one frame around a vertical stack');

const hd = document.createElement('dash-heading');
hd.setConfig({heading: 'Klima <b>', icon: 'mdi:thermometer'});
ok(hd.shadowRoot.querySelector('.t').textContent === 'Klima <b>' && hd.shadowRoot.querySelector('ha-icon').getAttribute('icon') === 'mdi:thermometer', 'dash-heading: text and icon');
ok(hd.getGridOptions().columns === 'full', 'dash-heading spans the section');
ok(/var\(--dash-heading-shadow, 0 4px 14px/.test(hd.shadowRoot.querySelector('style').textContent), 'dash-heading: the theme can set its shadow');

let err = '';
try { document.createElement('dash-row').setConfig({}); } catch (e) { err = e.message; }
ok(err === 'dash-row: „cards“ muss eine Liste von Karten sein', 'German config error (dash-row)', err);
try { document.createElement('dash-popup').setConfig({name: 'x'}); } catch (e) { err = e.message; }
ok(err === 'dash-popup: „hash“ fehlt', 'German config error (dash-popup)', err);

const def = document.createElement('dash-popup'); def.setConfig(pop('#a', 'A', {aliases: 'b'})); def.hass = hass;
ok(def.textContent.includes('#a · #b'), 'definition card lists hash and aliases');

for (const t of ['dash-popup', 'dash-row', 'dash-stack', 'dash-heading']) {
  const C = customElements.get(t);
  const c = document.createElement(t); c.setConfig(C.getStubConfig());
  ok(window.customCards.some(x => x.type === t), `${t}: in the card picker, stub config is valid`);
}
ok(made.length >= 3, 'cards were created through HA\'s helpers');
done('test-cards');
