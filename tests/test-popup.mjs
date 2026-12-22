// Pop-up overlay: opening, nesting, back behaviour, header, aliases (live config from the panel element)
import {setup, sleep, pop, go, ok, done, load} from './setup.mjs';

const config = {views: [{path: 'home'}, {path: 'popups', visible: false, cards: [
  pop('#living-room', 'Living room', {aliases: ['#lounge']}), pop('lamp', 'Lamp', {entity: 'switch.demo'})]}]};
const {w, ha, hr, hass, calls, made, warnings} = setup({config});
let infos = 0; ha.addEventListener('hass-more-info', ev => { infos++; ok(ev.detail.entityId === 'switch.demo', 'more-info for the entity'); });
await load();
const host = () => hr.querySelector('dash-popup-host'), R = () => host().shadowRoot;
const name = () => R().querySelector('.tt .n').textContent;

go('#living-room'); await sleep(40);
ok(host()?.classList.contains('open'), 'opens #living-room');
ok(name() === 'Living room', 'shows its name');
ok(R().querySelector('.x ha-icon').getAttribute('icon') === 'mdi:close' && R().querySelector('.x').title === 'Close', 'first level: close button');
ok(made.length === 1 && made[0].type === 'vertical-stack' && made[0].cards[0].content === 'Living room', 'cards built in a vertical stack');

go('#lamp'); await sleep(40);
ok(name() === 'Lamp', 'hash without # in the config opens');
ok(R().querySelector('.bk')?.textContent.includes('Living room'), 'nested: back link to the previous pop-up');
ok(R().querySelector('.x').title === 'Back to Living room', 'nested: back button text');
ok(R().querySelector('.tt .s').textContent === 'On', 'state text from HA');
ok(R().querySelector('.tg.on')?.getAttribute('aria-checked') === 'true', 'switch shows on');
R().querySelector('.tg').click(); ok(calls.length === 1 && calls[0][1] === 'toggle' && calls[0][2].entity_id === 'switch.demo', 'switch toggles the entity');
R().querySelector('.ic').click(); ok(infos === 1, 'icon opens more-info');

R().querySelector('.x').click(); await sleep(60);
ok(location.hash === '#living-room' && name() === 'Living room', 'closing returns to the previous pop-up');
go('#lamp'); await sleep(40); ok(made.length === 2, 'reopening reuses the built pop-up');
w.dispatchEvent(new w.KeyboardEvent('keydown', {key: 'Escape', bubbles: true})); await sleep(60);
ok(location.hash === '#living-room', 'Esc goes back one level');
R().querySelector('.x').click(); await sleep(300);
ok(location.hash === '' && !host().classList.contains('open'), 'closing the first level removes the hash and closes');
ok(document.documentElement.style.overflow === '', 'page scroll lock released');
ok(R().innerHTML.includes(':host(:not(.open)) { visibility:hidden'), 'closed overlay lets clicks through');

ok(window.dashPopup.open('#nope') === false && location.hash === '', 'unknown hash: open() returns false, URL unchanged');
ok(window.dashPopup.has('lounge') && window.dashPopup.open('#lounge') === true, 'alias opens'); await sleep(40);
ok(name() === 'Living room', 'alias shows its pop-up');

ha.hass = {...hass, states: {'switch.demo': {entity_id: 'switch.demo', state: 'unavailable', attributes: {}}}};
go('#lamp'); await sleep(40);
ok(R().querySelector('.tg.na') && R().querySelector('.tt .s').textContent === 'Unavailable', 'unavailable entity: switch disabled');
ha.hass = {...ha.hass, states: {'switch.demo': {entity_id: 'switch.demo', state: 'off', attributes: {}}}}; await sleep(300);
ok(R().querySelector('.tg') && !R().querySelector('.tg.on') && R().querySelector('.tt .s').textContent === 'Off', 'header follows state changes');

history.pushState(null, '', '/lovelace/other'); w.dispatchEvent(new w.CustomEvent('location-changed')); await sleep(60);
ok(!host().classList.contains('open'), 'leaving the hash closes the pop-up');
ok(R().querySelector('.hd .grab'), 'header has the drag handle');

// names are escaped
config.views[1].cards.push(pop('#x', '<img src=x onerror=alert(1)>'));
const pl = hr.querySelector('home-assistant-main').shadowRoot.querySelector('ha-panel-lovelace');
pl.lovelace = {config: {...config}};   // an edited dashboard is a new config object
go('#x'); await sleep(40);
ok(!R().querySelector('.tt img') && name() === '<img src=x onerror=alert(1)>', 'pop-up name is shown as text');
ok(warnings.length === 0, 'no warnings', warnings);
done('test-popup');
