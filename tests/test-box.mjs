// The box: dash-stack with a header, from the configuration and from a card inside it (dash-header event)
import {setup, sleep, ok, done, load} from './setup.mjs';

const {hass, made, ha, warnings} = setup({config: {views: []}});
await load();
hass.states['sensor.t'] = {entity_id: 'sensor.t', state: '21', attributes: {}};
const actions = []; ha.addEventListener('hass-action', ev => actions.push(ev.detail));
const box = async conf => { const b = document.createElement('dash-stack'); ha.shadowRoot.appendChild(b); b.setConfig(conf); b.hass = hass; await sleep(20); return b; };
const $ = (b, q) => b.shadowRoot.querySelector(q), $$ = (b, q) => [...b.shadowRoot.querySelectorAll(q)];
const inner = b => $(b, '.s').firstElementChild;
const send = (el, detail) => el.dispatchEvent(new CustomEvent('dash-header', {bubbles: true, composed: true, cancelable: true, detail}));
const A = [{type: 'a'}];

const plain = await box({cards: [{type: 'a'}, {type: 'b'}]});
ok($(plain, '.h').hidden && inner(plain).dataset.type === 'vertical-stack', 'without header keys: only the frame, as before');
ok(plain.getCardSize() === 2, 'its size is unchanged');

const b = await box({name: 'Climate <b>', icon: 'mdi:sofa', entity: 'sensor.t', cards: A});
ok(!$(b, '.h').hidden && $(b, '.n').textContent === 'Climate <b>' && $(b, '.l ha-icon').getAttribute('icon') === 'mdi:sofa', 'name and icon, escaped');
ok($(b, '.m').textContent === '21', 'the entity\'s state on the right');
ok(inner(b).dataset.type === 'a', 'a single card needs no stack');
ok(b.getCardSize() === 2, 'the header counts in the size');
$(b, '.l').click();
ok(actions.length === 1 && actions[0].config.entity === 'sensor.t' && actions[0].config.tap_action.action === 'more-info', 'a tap on the name opens more-info', actions);
const m = $(b, '.m');
b.hass = {...hass}; ok($(b, '.m') === m, 'an unrelated update leaves the header alone');
b.hass = {...hass, states: {...hass.states, 'sensor.t': {entity_id: 'sensor.t', state: '22', attributes: {}}}};
ok($(b, '.m').textContent === '22', 'a new state shows');
ok($(await box({name: 'X', entity: 'sensor.none', cards: A}), '.m').textContent === '–', 'missing entity: a dash');
ok($$(await box({name: 'X', entity: 'sensor.t', text: '', cards: A}), '.m').length === 0, 'text: "" hides the state');

const lit = await box({name: 'L', icon: 'mdi:a', active: ['switch.demo'], active_color: 'red', cards: A});
ok($(lit, '.l').classList.contains('on') && $(lit, '.l ha-icon').getAttribute('style') === 'color:red', 'active lights up the icon');

const svc = {action: 'perform-action', perform_action: 'light.toggle', target: {entity_id: 'light.x'}};
const it = await box({name: 'Items', cards: A, items: [
  {text: ['2 of 3 ', {text: 'offline "x"', color: '#f00'}], tap_action: {action: 'navigate', navigation_path: '#net'}},
  {style: 'pill', text: 'armed', icon: 'mdi:shield', color: 'green'}, null,
  {style: 'button', icon: 'mdi:play', title: 'Start', tap_action: svc},
  {style: 'switch', active: true, tap_action: svc},
  {style: 'choice', options: [{text: 'Off', active: true}, {text: 'Away', tap_action: svc}]}]});
ok($(it, '.m').textContent === '2 of 3 offline "x" ›', 'text parts; an arrow when it navigates', $(it, '.m').textContent);
ok($(it, '.m span span').getAttribute('style') === 'color:#f00', 'coloured part');
ok($(it, '.p').classList.contains('c') && $(it, '.p ha-icon'), 'pill with icon and colour');
ok(!$(it, '.p').hasAttribute('data-i') && $(it, '.b').getAttribute('aria-label') === 'Start', 'only items with an action can be tapped; the title is the label');
ok($(it, '.w').getAttribute('aria-checked') === 'true', 'switch');
actions.length = 0; $(it, '.b').click(); $(it, '.w').click(); $$(it, '.g span')[1].click(); $$(it, '.g span')[0].click(); $(it, '.m').click();
ok(actions.length === 4 && actions.slice(0, 3).every(x => x.config.tap_action === svc) && actions[3].config.tap_action.navigation_path === '#net', 'taps run the item\'s own action', actions);
$(it, '.b').dispatchEvent(new window.KeyboardEvent('keydown', {key: 'Enter', bubbles: true})); ok(actions.length === 5, 'Enter works like a tap');
ok($(it, '.h').classList.contains('wide'), 'a choice may go on a line of its own');

hass.states['light.x'] = {entity_id: 'light.x', state: 'on', attributes: {}};
const le = await box({name: 'Lights', cards: A, items: [{entity: 'sensor.t'}, {style: 'switch', entity: 'light.x'}, {style: 'button', icon: 'mdi:a', entity: 'light.x', tap_action: svc}]});
ok($(le, '.m').textContent === '21' && $(le, '.w').classList.contains('on') && $(le, '.b').classList.contains('on'), 'an item with an entity shows its state');
actions.length = 0; $(le, '.m').click(); $(le, '.w').click(); $(le, '.b').click();
ok(actions.map(x => x.config.entity + ' ' + x.config.tap_action.action).join() === 'sensor.t more-info,light.x toggle,light.x perform-action', 'and a tap shows its details, toggles it, or does what is set', actions);
le.hass = {...hass, states: {...hass.states, 'light.x': {entity_id: 'light.x', state: 'off', attributes: {}}}};
ok(!$(le, '.w').classList.contains('on'), 'and follows it');

made.length = 0;
const r = await box({name: 'R', cards: A, badges: [{type: 'entity', entity: 'sensor.t'}], header_card: {type: 'graph'}});
ok($$(r, '.hc').length === 2 && made.some(c => c.type === 'heading' && !c.heading && c.badges.length === 1), 'badges through HA\'s heading card, and a header card');
const h2 = {...hass}; r.hass = h2;
ok($$(r, '.hc > *').every(x => x.hass === h2), 'both get every new hass');

// a card inside sets the header
const live = await box({icon: 'mdi:lock', name: 'Door', cards: A});
ok(send(inner(live), {icon: 'mdi:lock-open', icon_color: 'orange', text: 'open', items: [{style: 'button', icon: 'mdi:lock', tap_action: svc}]}) === false, 'the box answers the event');
ok($(live, '.n').textContent === 'Door' && $(live, '.m').textContent === 'open' && $(live, '.l ha-icon').getAttribute('style') === 'color:orange', 'its values go over the configuration');
const btn = $(live, '.b'), ic = $(live, '.l ha-icon');
send(inner(live), {icon: 'mdi:lock-open', text: 'ajar', items: [{style: 'button', icon: 'mdi:lock', tap_action: svc}]});
ok($(live, '.m').textContent === 'ajar' && $(live, '.b') === btn && $(live, '.l ha-icon') === ic, 'only what changed is drawn again');
send(inner(live), {}); ok(!$(live, '.m') && !$(live, '.b') && $(live, '.l ha-icon').getAttribute('icon') === 'mdi:lock', 'empty again: the configuration\'s header');
const bare = await box({cards: A}); send(inner(bare), {name: 'From inside'});
ok(!$(bare, '.h').hidden && $(bare, '.n').textContent === 'From inside', 'a box without header keys gets one');
let up = 0; ha.addEventListener('dash-header', () => up++); send(inner(live), {text: 'x'}); ok(up === 0, 'the event stops at the nearest box');
ok(send(document.body.appendChild(document.createElement('i')), {text: 'x'}) === true, 'without a box nobody answers: the card can show it itself');
live.setConfig({name: 'New', cards: A}); await sleep(20);
ok($(live, '.n').textContent === 'New' && !$(live, '.m'), 'a new configuration starts afresh');
ok($(await box({name: 'Only a header', cards: []}), '.h').classList.contains('end'), 'a header alone');
const big = await box({name: '21°', secondary: 'Cloudy', size: 'large', icon: 'mdi:a', cards: A});
ok($(big, '.h').classList.contains('large') && $(big, '.n2').textContent === 'Cloudy', 'a second line, and the large size');

// the visual editor's form
const form = customElements.get('dash-stack').getConfigForm(), fields = form.schema.flatMap(s => s.schema || [s]);
ok(fields.every(s => s.selector && form.computeLabel(s) && !/f_|undefined/.test(form.computeLabel(s))), 'every field of the visual editor has a selector and a label', fields.map(form.computeLabel));
ok(warnings.length === 0, 'no warnings', warnings);
done('test-box');
