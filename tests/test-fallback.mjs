// Without HA's panel element (a future HA release could move it): config via the WebSocket command; German header
import {setup, sleep, pop, go, ok, done, load} from './setup.mjs';

const config = {views: [{cards: [pop('#kitchen', 'Küche')]}]};
const {hr, wsCalls, subs, warnings} = setup({panel: false, lang: 'de', path: '/dashboard-test/0', ws: () => structuredClone(config)});
history.replaceState(null, '', '/dashboard-test/0#kitchen');   // page loaded with a pop-up hash
await load(); await sleep(60);
const R = () => hr.querySelector('dash-popup-host')?.shadowRoot;
ok(wsCalls.length === 1 && wsCalls[0].type === 'lovelace/config' && wsCalls[0].url_path === 'dashboard-test', 'reads the config over WebSocket', wsCalls);
ok(subs.some(s => s.type === 'lovelace_updated'), 'follows dashboard edits');
ok(R()?.querySelector('.tt .n').textContent === 'Küche', 'opens the hash the page was loaded with');
ok(R().querySelector('.x').title === 'Schließen', 'German header text');
ok(window.dashPopup.open('#none') === false, 'unknown hash refused');

// the dashboard is edited: next use reads it again
config.views[0].cards.push(pop('#hall', 'Flur'));
subs[0].cb({event_type: 'lovelace_updated'});
history.pushState(null, '', '/dashboard-test/0'); window.dispatchEvent(new window.CustomEvent('location-changed')); await sleep(20);
ok(window.dashPopup.open('#hall') === true, 'open() while the new config loads'); await sleep(60);
ok(wsCalls.length === 2 && R().querySelector('.tt .n').textContent === 'Flur', 'edited dashboard: new pop-up opens', wsCalls.length);
ok(warnings.length === 0, 'no warnings', warnings);
done('test-fallback');
