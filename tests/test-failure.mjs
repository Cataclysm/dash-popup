// Neither source works, or HA's card helpers are missing: one warning, open() returns false, nothing breaks
import {setup, sleep, pop, go, ok, done, load} from './setup.mjs';

const {hr, warnings} = setup({panel: false, helpers: false, path: '/lovelace/0'});
await load();
ok(window.dashPopup.open('#kitchen') === true, 'first open() waits for the config');
await sleep(40);
ok(location.hash === '#kitchen' && !hr.querySelector('dash-popup-host'), 'nothing is shown when the config cannot be read');
ok(window.dashPopup.open('#kitchen') === false, 'later open() returns false so the caller can fall back');
ok(warnings.length === 1 && /could not read the dashboard configuration/.test(warnings[0]), 'one console warning', warnings);
go('#other'); await sleep(20);
ok(warnings.length === 1, 'no repeated warnings');

// helpers missing: the pop-up shows a message instead of its cards
const pl = document.createElement('ha-panel-lovelace');
const main = document.createElement('home-assistant-main'); hr.appendChild(main);
const res = document.createElement('partial-panel-resolver'); main.attachShadow({mode: 'open'}).appendChild(res); res.appendChild(pl);
pl.lovelace = {config: {views: [{cards: [pop('#kitchen', 'Kitchen')]}]}};
go('#kitchen'); await sleep(40);
const R = hr.querySelector('dash-popup-host')?.shadowRoot;
ok(R?.querySelector('.miss')?.textContent.includes('card helpers are not available'), 'message instead of the cards');
ok(warnings.some(w => /loadCardHelpers is missing/.test(w)), 'warning names the cause');
done('test-failure');
