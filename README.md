# Dash Pop-up

Pop-ups for Home Assistant dashboards that open from a URL hash, plus three small layout cards that go well inside them.

- **`custom:dash-popup`**: a pop-up made of ordinary cards. Any view of the dashboard opens it by navigating to its
  `#hash`. Pop-ups can open other pop-ups; closing one returns to the one before.
- **`custom:dash-row`**: cards side by side, all as tall as the tallest, stacked on narrow screens.
- **`custom:dash-stack`**: a box: cards in one frame, with an optional header (icon, name, and live texts, pills, buttons
  or switches at the right).
- **`custom:dash-heading`**: a section header bar that stays readable on busy backgrounds.

No other custom cards are needed. One JavaScript file, no build step, no dependencies.

![A pop-up with a header, two heading bars, three tiles side by side and a graph](images/popup-desktop.png)

<img src="images/popup-phone.png" alt="The same pop-up as a bottom sheet on a phone" width="260">

*The images are rendered by the real `dash-popup.js` in a test page with stand-in cards and invented data, with Home
Assistant's default dark colours. They are not screenshots of a real Home Assistant.*

## What the pop-ups do

- Desktop: a centred dialog that looks and animates like Home Assistant's own dialogs (same scrim variables).
- Phones (below 640 px): a bottom sheet with safe-area padding; swipe down on its header to close.
- Close with the ✕ button, Esc, a click beside it, or the browser's back button.
- Nested pop-ups: opening a pop-up from inside another adds one history step. The header shows a back link, and
  closing returns to the previous pop-up.
- Optional header entity: its icon opens the entity's more-info dialog, its state shows under the title, and
  switches, lights, fans, input booleans and automations get an on/off toggle.
- Reloading the page or opening a link that carries the hash opens the pop-up directly.
- Built pop-ups are kept (the last 8), so reopening one is instant.
- Optional header card: live information next to the title, so the pop-up's cards need no header of their own.
- Visual editors for all four cards, in English and German.
- Header texts follow Home Assistant's language: English and German are built in, other languages use English. State
  texts come from Home Assistant and are translated as usual.

<!-- ha-marketplace:exclude-start -->
## Installation

### Marketplace (Home Assistant 2026.11 and later)

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=Cataclysm&repository=dash-popup&category=plugin)

Dash Pop-up is not in the Marketplace catalogue yet; the button above opens it in your Home Assistant. Or add it from its
link:

1. **Settings → Marketplace → Add from link**.
2. Enter `https://github.com/Cataclysm/dash-popup` and approve the GitHub sign-in when asked.
3. Install **Dash Pop-up**, then reload the browser.

If the cards don't show in the card picker after the reload, check that Settings → Dashboards → ⋮ → **Resources** lists
`dash-popup.js`.

### HACS (before Home Assistant 2026.11)

HACS → ⋮ → **Custom repositories** → repository `https://github.com/Cataclysm/dash-popup`, type **Dashboard**; then
install **Dash Pop-up** and reload the browser.

### Manual

1. Copy `dash-popup.js` to `/config/www/dash-popup.js`.
2. Settings → Dashboards → ⋮ → **Resources** → add `/local/dash-popup.js` as **JavaScript module**.
3. Reload the browser.
<!-- ha-marketplace:exclude-end -->

## Usage

### 1. Define a pop-up

Put a `custom:dash-popup` card anywhere in the dashboard. The pop-up's cards are not shown on the view; the card itself
shows as a small entry with the pop-up's name and hash, and clicking it opens the pop-up. A tidy place for all of them is
a view of their own with **Hide from the navigation bar** (`visible: false`) set:

```yaml
views:
  - title: Pop-ups
    path: popups
    visible: false
    cards:
      - type: custom:dash-popup
        hash: "#living-room"
        name: Living room
        icon: mdi:sofa
        entity: light.living_room
        cards:
          - type: custom:dash-heading
            heading: Lights
            icon: mdi:lightbulb
          - type: custom:dash-row
            min: 220
            cards:
              - type: tile
                entity: light.ceiling
              - type: tile
                entity: light.floor_lamp
          - type: history-graph
            entities:
              - sensor.living_room_temperature
```

| Option | Required | Description |
|---|---|---|
| `hash` | yes | The pop-up's address, e.g. `"#living-room"`. The `#` may be left out. Quote it in YAML. |
| `name` | no | Title in the header. |
| `icon` | no | Header icon (default `mdi:dock-window`). |
| `entity` | no | Header entity: state text, more-info on the icon, toggle for switch, light, fan, input_boolean and automation. |
| `header_card` | no | A card at the right of the header, shown without a frame; on phones on its own line under the title. |
| `active` | no | Entity ids: the header icon is highlighted while one of them is on (the header entity does so too). |
| `active_color` | no | Highlight colour of the icon (default `dash-on`). |
| `aliases` | no | More hashes that open the same pop-up, e.g. `["#lounge"]`. |
| `cards` | no | The pop-up's cards (any cards, laid out in a vertical stack). |

Pop-ups belong to their dashboard: a hash opens a pop-up defined anywhere in the same dashboard.

### 2. Open it

With any card's tap action:

```yaml
tap_action:
  action: navigate
  navigation_path: "#living-room"
```

From JavaScript (for example in a custom card or a template card):

```js
if (!window.dashPopup?.open('#living-room')) { /* fall back, e.g. to more-info */ }
```

`window.dashPopup`:

| Member | Description |
|---|---|
| `open(hash)` | Opens the pop-up. Returns `false` when this dashboard has no such pop-up, or when the dashboard's configuration cannot be read (see below); `true` otherwise. |
| `close()` | Closes the top pop-up (back to the previous one, if nested). |
| `has(hash)` | `true` when the current dashboard defines the pop-up. |
| `version` | The loaded version. |

## Layout cards

### dash-row

```yaml
type: custom:dash-row
min: 260          # px per card; narrower than cards × min → one column
cards:
  - type: tile
    entity: light.a
  - type: tile
    entity: light.b
```

Unlike the grid card, the cards stretch to the same height, and the row becomes a single column on narrow screens.

### dash-stack

```yaml
type: custom:dash-stack
name: Living room
icon: mdi:sofa
entity: sensor.living_room_temperature
cards:
  - type: entities
    entities: [sensor.living_room_humidity]
  - type: history-graph
    entities: [sensor.living_room_temperature]
```

![Four boxes: a temperature, a robot vacuum with two buttons, doors with two pills, lights with a switch](images/boxes.png)

One frame around all cards; the inner cards lose their own border, shadow and background. Without header options the box
is only the frame. The visual editor covers all options; cards are edited with Home Assistant's own editors.

| Option | Description |
|---|---|
| `cards` | The cards in the box (required, may be an empty list). |
| `name`, `secondary` | Header text and a small second line under it. The header is as high with a second line as without one. |
| `icon`, `icon_color` | Header icon. |
| `size` | `large` for a big icon and name, for example a temperature. |
| `entity` | Its state shows at the right, and a tap on the header opens its details. |
| `text` | Text at the right instead of the entity's state (`""` for none): a string, `{text, color}`, or a list of both. |
| `tap_action` | A [tap action](https://www.home-assistant.io/dashboards/actions/) for icon, name and `text`. |
| `items` | More at the right, see below. |
| `badges` | Badges as in Home Assistant's [heading card](https://www.home-assistant.io/dashboards/heading/). |
| `header_card` | Any card at the right, shown without a frame. |
| `active`, `active_color` | Entity ids: the icon is highlighted while one of them is on (the header entity does so too). |

`items` is a list. `style` is `text` (default), `pill`, `button`, `switch` or `choice`:

```yaml
items:
  - text: Details
    tap_action: { action: navigate, navigation_path: "#living-room" }   # a text that navigates ends in ›
  - style: pill
    icon: mdi:window-open-variant
    entity: binary_sensor.living_room_window
    color: orange
  - style: switch
    entity: light.living_room
  - style: button
    icon: mdi:power
    title: Everything off
    tap_action:
      action: perform-action
      perform_action: script.all_off
      confirmation: { text: Switch everything off? }
```

| Item option | Description |
|---|---|
| `entity` | The item follows it: state as text, `active` while it is on. A tap toggles it (`button`, `switch`) or opens its details. |
| `text`, `icon`, `color` | As for the header. |
| `active` | A button or option is highlighted, a switch is on. |
| `title` | Tooltip, and the label for screen readers. Give one to every button and switch. |
| `tap_action` | What a tap does. |
| `options` | For `choice`: the options side by side, each with `text`, `active`, `tap_action`. |

#### Live headers from a card

A card inside the box can set the header while it runs, for example to show a count it works out anyway. It fires a
`dash-header` event with the options above in `detail` (all except `cards`, `badges` and `header_card`); they win over
the box's own. Each event replaces the one before.

```js
const boxed = !this.dispatchEvent(new CustomEvent('dash-header', {
  bubbles: true, composed: true, cancelable: true,
  detail: {text: '3 of 5 online', icon_color: 'var(--error-color)'},
}));
// boxed: a box shows it. Otherwise there is no box around this card, and it can draw a header of its own
```

[Waste Calendar Card](https://github.com/Cataclysm/waste-calendar-card) and
[Power and Meter Cards](https://github.com/Cataclysm/power-meter-cards) do this from version 1.1.0: put one in a
`dash-stack` and the box shows its header.

### dash-heading

```yaml
type: custom:dash-heading
heading: Climate
icon: mdi:thermometer
```

Same keys as Home Assistant's heading card; spans the full width of a section.

## Theming

All variables are optional; set them in your theme.

| Variable | Default | Used for |
|---|---|---|
| `dash-pop-bg` | `primary-background-color` | Pop-up background |
| `dash-pop-width` | `760px` | Pop-up width on desktop |
| `dash-pop-radius` | `24px` | Pop-up corner radius on desktop |
| `dash-card-solid` | `card-background-color` | Card background inside pop-ups (cards in pop-ups are never transparent) |
| `dash-on` | `primary-color` | Header icons, buttons and switches that are on |
| `dash-row-gap` | `12px` | Gap between cards in `dash-row` |
| `dash-stack-border` | the card border | Frame of `dash-stack` |
| `dash-stack-shadow` | `ha-card-box-shadow` | Shadow of `dash-stack` |
| `dash-stack-header-padding` | `14px 16px 0` | Space around the header of `dash-stack` |
| `dash-heading-accent` | `primary-color` | Accent stripe and tint of `dash-heading` |
| `dash-heading-background` | accent tint over the card colour | Full background of `dash-heading` |
| `dash-heading-shadow` | `0 4px 14px rgba(0,0,0,.2)` | Drop shadow of `dash-heading` |
| `dash-hl` | `dash-heading-accent` | Icon colour of `dash-heading` |

The scrim behind the pop-up uses Home Assistant's own dialog variables (`ha-dialog-scrim-backdrop-filter`,
`mdc-dialog-scrim-color`).

## How it reads the dashboard, and what happens when that fails

The pop-ups need the dashboard's configuration to find their definitions. They read it from Home Assistant's panel
element first: that is immediate and follows edits without a reload, but the element is internal to Home Assistant's
frontend and could move in a future release. If it can't be found, the configuration is read through Home Assistant's
public WebSocket command `lovelace/config` instead (and read again after the dashboard is saved).

If neither works:

- the browser console shows one warning starting with `dash-popup`;
- `dashPopup.open()` returns `false`, so callers can fall back (for example to more-info);
- nothing else on the page changes.

If Home Assistant's card helpers (`window.loadCardHelpers`) are missing, an open pop-up shows a short message instead of
its cards, and the console says why. Errors in a pop-up's own cards show as Home Assistant's usual error cards inside it.

## Development

```sh
npm install
npm test          # jsdom tests: overlay, nesting, failure behaviour, layout cards
```

`tests/test-design.mjs` checks the design rules these cards share with the other Cataclysm cards: one type scale, colours from
the theme with a default, clickable things that light up under the pointer, nothing nudged into place by pixels.

## Licence

MIT, see [LICENSE](LICENSE).
