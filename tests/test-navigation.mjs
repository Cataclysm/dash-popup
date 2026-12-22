// Navigation while a pop-up is still being built or not on screen yet, and hass objects that keep their identity
// (Home Assistant 2027.1 replaces only hass.states)
import {setup, sleep, pop, go, ok, done, load} from './setup.mjs';

const config = {views: [{path: 'home'}, {path: 'popups', visible: false, cards: [
  pop('#a', 'A'), pop('#b', 'B'), pop('#lamp', 'Lamp', {entity: 'switch.demo'})]}]};
const {w, ha, hr, hass} = setup({config});
await load();
const host = () => hr.querySelector('dash-popup-host'), R = () => host().shadowRoot;
const name = () => R().querySelector('.tt .n').textContent, open = () => host().classList.contains('open');
const root = document.documentElement.style, x = () => R().querySelector('.x').click();

// a double click opens the same pop-up twice: one close is enough
root.overflow = 'auto';
go('#a'); go('#a'); await sleep(60);
ok(open() && name() === 'A', 'opened twice: shown');
x(); await sleep(60);
ok(location.hash === '' && !open(), 'opened twice: closed with one click', location.hash);

// two pop-ups right after each other, the first not on screen yet: the page scrolls again after closing
go('#a'); await sleep(1); go('#b'); await sleep(60);
ok(name() === 'B' && root.overflow === 'hidden', 'second pop-up shown, page scroll locked');
x(); await sleep(60); ok(name() === 'A', 'back to the first');
x(); await sleep(60); ok(!open() && root.overflow === 'auto', 'page scroll restored to what it was', root.overflow);

// going back while a pop-up is still being built: it must not appear afterwards
go('#a'); await sleep(60);
const helpers = w.loadCardHelpers;
w.loadCardHelpers = async () => { await sleep(80); return helpers(); };
config.views[1].cards.push(pop('#c', 'C'));
hr.querySelector('home-assistant-main').shadowRoot.querySelector('ha-panel-lovelace').lovelace = {config: {...config}};
go('#c'); await sleep(10); history.back(); await sleep(200);
ok(location.hash === '#a' && name() === 'A', 'back during the build: the pop-up before stays', [location.hash, name()]);
w.loadCardHelpers = helpers;
x(); await sleep(60);

// the header follows the state although hass stays the same object
go('#lamp'); await sleep(60);
ok(R().querySelector('.tg.on'), 'header: on');
hass.states = {'switch.demo': {entity_id: 'switch.demo', state: 'off', attributes: {}}}; await sleep(300);
ok(ha.hass === hass && !R().querySelector('.tg.on') && R().querySelector('.tt .s').textContent === 'Off', 'header follows the state with the same hass object');
x(); await sleep(60);

// a hash that is no valid URI
history.pushState(null, '', location.pathname + '#50%'); w.dispatchEvent(new w.CustomEvent('location-changed')); await sleep(20);
ok(!open(), 'a hash with a stray % is ignored');
done('test-navigation');
