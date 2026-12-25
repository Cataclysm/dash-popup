// The visual editors: every option of the README, both languages, and nothing changes that you did not change
import {setup, sleep, ok, done, load} from './setup.mjs';
import {open, check, documented, same} from './editor-check.mjs';
// Home Assistant's editor of a card: here one element for all, with the configuration it was given
const {w, hass} = setup({config: {views: []}});
const HaEditor = class extends HTMLElement { setConfig(c) { this.config = c; } };
for (const type of ['vertical-stack', 'heading']) { const E = class extends HaEditor {}; customElements.define(`x-${type}-editor`, E);
  customElements.define(`hui-${type}-card`, class extends HTMLElement { static getConfigElement() { return document.createElement(`x-${type}-editor`); } }); }
await load();
const md = {type: 'markdown', content: 'A'}, L = 'light.a', tap_action = {action: 'more-info', confirmation: {text: 'Sure?'}};
const popup = {type: 'custom:dash-popup', hash: '#a', name: 'A', icon: 'mdi:sofa', entity: L, aliases: ['#b'], header_card: md, active: L, active_color: 'orange', cards: [md]};
const items = [{style: 'pill', text: 'armed', icon: 'mdi:shield', color: 'green', title: 'T'}, {style: 'switch', entity: L, active: true}, {style: 'button', icon: 'mdi:power', title: 'Off', tap_action}, {style: 'choice', options: [{text: 'Off', active: true, tap_action}, {text: 'On'}]}, {text: 'plain'}];
const stack = {type: 'custom:dash-stack', name: 'Box', secondary: 's', icon: 'mdi:sofa', icon_color: 'red', size: 'large', entity: L, text: ['2 of 3 ', {text: 'offline', color: 'red'}], tap_action, items, badges: [{type: 'entity', entity: L}], header_card: md, active: [L, 'switch.demo'], active_color: 'blue', cards: [md]};
const names = await check(ok, [{tag: 'dash-popup', config: popup}, {tag: 'dash-stack', config: stack}, {tag: 'dash-stack', config: {type: stack.type, entity: L, text: '', cards: []}}, {tag: 'dash-stack', config: {type: stack.type, text: 'fixed', cards: []}},
  {tag: 'dash-row', config: {type: 'custom:dash-row', min: 300, cards: [md, md]}}, {tag: 'dash-heading', config: {type: 'custom:dash-heading', heading: 'H', icon: 'mdi:home'}}], hass);
const all = [...documented(), 'min', 'heading', 'style', 'text', 'color', 'options'];
ok(!all.some(n => !names.has(n)), 'the editors have every option of the README', all.filter(n => !names.has(n)));

let e = await open('dash-stack', stack, hass);
e.remove('items', 0); ok(same(e.config, {...stack, items: items.slice(1)}), 'one item removed, nothing else');
e.close(); e = await open('dash-popup', popup, hass); await sleep(20);
const stacks = [...e.el.shadowRoot.querySelectorAll('x-vertical-stack-editor'), ...[...e.panels()].flatMap(p => [...p.querySelectorAll('x-vertical-stack-editor')])], [cards, head] = ['cards', 'header_card'].map(k => stacks.find(s => s.parentNode.dataset.option === k));
ok(same(cards.config, {type: 'vertical-stack', cards: [md]}) && same(head.config.cards, [md]), "the cards are in Home Assistant's own editor");
const put = (el, L) => { el.dispatchEvent(new CustomEvent('config-changed', {bubbles: true, detail: {config: {type: 'vertical-stack', cards: L}}})); return e.config; };
ok(same(put(cards, [md, {type: 'tile'}]).cards, [md, {type: 'tile'}]), 'a card added');
ok(same(put(head, [md, {type: 'tile'}]).header_card, {type: 'horizontal-stack', cards: [md, {type: 'tile'}]}), 'a second header card makes a row of both');
ok(!('header_card' in put(head, [])), 'no header card');
done('test-editor');
