# Swiss Transport

![Swiss Transport](docs/readme-header.png)

[![marketplace_badge](https://img.shields.io/badge/Marketplace-Default-41BDF5.svg)](https://hacs.xyz/docs/marketplace/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://github.com/prusuino/ha_swiss_transport/blob/main/LICENSE)
[![Release](https://img.shields.io/github/v/release/prusuino/ha_swiss_transport)](https://github.com/prusuino/ha_swiss_transport/releases)
[![Validate](https://github.com/prusuino/ha_swiss_transport/actions/workflows/validate.yml/badge.svg)](https://github.com/prusuino/ha_swiss_transport/actions/workflows/validate.yml)
[![Tests](https://github.com/prusuino/ha_swiss_transport/actions/workflows/tests.yml/badge.svg)](https://github.com/prusuino/ha_swiss_transport/actions/workflows/tests.yml)
[![Home Assistant](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fprusuino%2Fha_swiss_transport%2Fmain%2Fhacs.json&query=%24.homeassistant&label=Home%20Assistant&suffix=%2B&color=41BDF5)](https://www.home-assistant.io/)
[![Quality scale](https://img.shields.io/badge/Quality%20Scale-Platinum-e5e4e2.svg)](https://developers.home-assistant.io/docs/core/integration-quality-scale/)
[![Downloads](https://img.shields.io/github/downloads/prusuino/ha_swiss_transport/total?label=Downloads&color=brightgreen)](https://github.com/prusuino/ha_swiss_transport/releases)
<a href="https://www.buymeacoffee.com/prusuino"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="20"></a>

A Home Assistant custom integration for Swiss public transport, sourced from the free public **transport.opendata.ch** timetable API (no account required; it answers from the national timetable and real-time feed of opentransportdata.swiss). Two things it does:

- **Departure boards** — the live Abfahrtstafel of any station (train, tram, bus, ship, cableway).
- **Connections** — a saved route (from → to), e.g. your daily commute, showing the next departures with times, platforms, duration and transfers.
- **Optional real-time** — delays, cancellations and occupancy are on the board without an account; plug in a free [opentransportdata.swiss](https://github.com/prusuino/ha_swiss_transport#real-time-optional) token for delays to the second, platform changes and disruption messages.

Both come with a bundled Lovelace card styled like a station departure board, plus a dashboard strategy that assembles a complete departures dashboard for you.

## Highlights

- **A station display at home**: departure boards laid out like the ones at the station, with the real operator colours of bus and tram lines
- **Several stops on one board**: a tram stop and the bus stop around the corner as one list, ordered by when the departures really leave
- **Any stop in Switzerland**: train, tram, bus, ship and cableway, and saved connections from A to B, no account needed
- **Delays, cancellations and occupancy**: on the board without an account; a cancelled train stays, struck through and marked
- **Real-time token on top**: delays to the second, platform changes and disruption messages with a free token
- **One side of the street**: at a tram or bus stop, a board of only the lines and directions you take
- **Browse the timetable**: every board switches from live to any date and time, or to an arrivals board
- **For automations**: four triggers, two conditions, two blueprints and two actions, no templates needed
- **Ask your voice assistant**: with a language model behind it, it answers timetable questions for any stop in Switzerland ([how it works](https://github.com/prusuino/ha_swiss_transport#voice-assistant))
- **A dashboard without building one**: the bundled strategy lays out your boards and connections by itself

![A departures dashboard: two departure boards with line colours, occupancy, delays and a disruption banner, and a saved connection with its changes](docs/dashboard-example.png)

[![Open in Marketplace](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=prusuino&repository=ha_swiss_transport&category=integration)

The integration polls sparingly, boards about every 90 seconds and connections every 5 minutes, to go easy on the free API. Setup takes a minute: type part of a station name and pick the stop. Names are in German, English, French and Italian.

## What it provides

When you add the integration you first choose a **mode** — a departure board of a station, or a saved connection (from → to). Repeat for as many stations/routes as you like; each becomes its own device.

### Departure board

| Entity | Type | Description |
|---|---|---|
| `sensor.swiss_transport_<station>_<tag>` | Sensor | State = the next departure (timestamp). Attributes: `departures` (the full upcoming board — line, category, destination, platform, delay, operator, departure time, `cancelled`, `occupancy` when the source forecasts it, and `color` / `text_color` when the operator's line colour is known), `departure_count`, station name, **address** (reverse-geocoded), coordinates, `line_label` (how train lines are named, see the options), `realtime` (bool) and `alerts` (disruption messages, real-time only). |

### Connection (from → to)

| Entity | Type | Description |
|---|---|---|
| `sensor.swiss_transport_<from>_<to>_<tag>` | Sensor | State = the next connection's departure (timestamp). Attributes: `connections` (each with departure/arrival time and platform, `platform_changed` and `dep_platform_planned` when the train leaves from another platform than planned, `cancelled` when a departure board of the start station is set up (see below), delay, `departure_prognosis` — the forecast departure time when the source has one —, `duration_min`, `transfers`, the `products`/lines used, and `changes` — the transfer stations with arrival → onward platform), `connection_count`, `line_label`, from/to names and station ids. |

**Cancelled trains on a route.** The connection search does not say that a train is cancelled, the departure board does. When you also have a departure board of the station a route starts at, each connection whose first train is on that board carries `cancelled`, and the connection card strikes it through. This costs no extra request. Without such a board, or for a train the board does not reach yet, a connection says nothing about cancellation.

The lists (`departures`, `alerts`, `connections`) are on the live state only: the recorder leaves them out, because they change with nearly every refresh and would fill the database. The state and the other attributes are recorded as usual.

`<station>`, `<from>` and `<to>` are the stop names as the timetable API returns them, slugified; `<tag>` is a short discriminator — the last four characters of the config entry id, lower-cased — that keeps two stops whose names slugify to the same text apart (say the railway station "Zürich HB" and a tram stop "Zürich, HB"). The board of Zürich HB is thus something like `sensor.swiss_transport_zurich_hb_k7q2`, the connection Bern → Zürich HB `sensor.swiss_transport_bern_zurich_hb_m3xz`. The integration suggests these object ids when an entity is first created, so they do not depend on your Home Assistant language — only the entity's displayed name ("Departures" / "Abfahrten") is localized. Entities created by versions before 1.4.0 keep the ids they have (without the tag). Like any entity, they can be renamed in the entity settings afterwards.

Station boards refresh about every 90 seconds. Saved connections refresh every 5 minutes — a connection search is the costlier request for the free transport.opendata.ch API, and its answer changes less from minute to minute. If the API ever answers with "too many requests" (HTTP 429), the affected entry pauses for 30 minutes and then resumes automatically.

## Timetable browsing (optional)

Every board can be switched from the live view to **any date and time** — e.g. "which trains leave tomorrow at 07:00?" or "what arrives before my meeting?". The integration creates two helper entities for this — once, shared by every station board and saved connection you add (a second entry does not get its own pair), with these fixed entity ids:

| Entity | Purpose |
|---|---|
| `datetime.swiss_transport_time` | The date/time to browse |
| `select.swiss_transport_mode` | `live` (default), `depart` (departures at the selected time) or `arrive` (**arrivals** by the selected time) |

The dashboard strategy puts a selector bar (`swiss-transport-controls-card`) at the top; changing it switches **all** cards on the dashboard at once. Cards you added manually follow along as soon as their `datetime_entity`/`mode_entity` options point at the two helpers (visual editor: "Date/time entity" / "Mode entity").

What the cards show:

- **Departure mode** — the station board / connections from the selected time, with a blue "Timetable: …" banner.
- **Arrival mode** — station boards flip to an **arrivals board**: the label changes to "Ankünfte"/"Arrivals" and the direction column changes from *Nach/To* to *Von/From*, showing where each service comes from. Connection cards interpret the selected time as the **latest arrival**.
- **Live** — back to the normal live board.

Timetable data is fetched by your browser directly from transport.opendata.ch. In timetable mode boards show what transport.opendata.ch knows for that time, including cancellations; the disruption messages and the other additions of the optional real-time token apply to the live view.

## Real-time (optional)

By default all data comes from transport.opendata.ch: delays to the minute, cancellations (struck through and marked on the board) and, for trains, the expected occupancy. You can **optionally** enrich station boards with the official **Open Journey Planner (OJP 2.0)** real-time feed from [opentransportdata.swiss](https://opentransportdata.swiss/), which adds:

- **second-accurate delays**,
- **platform changes**, and
- **disruption messages** (shown as a banner).

This is completely optional. Without a token nothing changes and everything keeps working from transport.opendata.ch.

With a token you can also limit a station board to **some lines and directions** — see [One direction only](https://github.com/prusuino/ha_swiss_transport#one-direction-only-needs-a-token).

### Getting a token (free)

The token is free. On [opentransportdata.swiss](https://opentransportdata.swiss/) → **API Manager**:

1. Log in (create an account if needed).
2. Choose the **OJP 2.0** API and open it.
3. Click **Access with this plan** and select (or create) an app — give it a name and description.
4. Open the app under **my apps** and copy the **TOKEN** (the *Token Hash* is **not** needed).

The current OJP 2.0 plan allows 20 000 calls/day and 50 calls/minute — far more than this integration needs (it makes one call per station per ~90 s refresh).

### Enabling it

Paste the token into the **Real-time token** field when adding a station, or later via the station's **Configure** dialog. Entered once, it enriches **every** station board. Leave it empty to use transport.opendata.ch only.

If opentransportdata.swiss rejects the token later (expired, revoked or replaced in the API Manager), Home Assistant shows **Reauthentication required** for the integration. The station boards keep running without real-time data in the meantime. Enter the new token there once and it applies to every board again; an empty field removes the token.

> Note: the token is a credential — treat it like a password. It is stored in Home Assistant like any other integration secret and never leaves your instance except in requests to opentransportdata.swiss.

## One direction only (needs a token)

At a tram or bus stop the two directions leave from the two sides of the street, and a board of the whole stop is half full of departures you cannot take from where you stand. With a real-time token the station's **Configure** dialog offers **Only these lines and directions**: it lists what leaves from the stop, one entry per line and direction, named after the destination most journeys of that direction have (`6 → Bahnhofplatz/HB`, `6 → Zoo`). Tick what you take and the board, its sensor state and every card on it show only those departures. Leave it empty for the whole stop.

- The **direction** is what the real-time source says for every journey (outward or return). A tram that turns short at another destination keeps its direction, so it stays on your board — which is where filtering by destination text fails.
- At the large stops that name their Haltekanten (`A`, `D`, a track number) the entry also shows the one the direction usually leaves from (`6 → Bahnhofplatz/HB · D`), so you can recognise your side. The Haltekante itself is not what is filtered on: many stops have none in the data, and at others only part of the departures carry one.
- The list holds what leaves **now**, at the **next working-day morning and evening peak** and in the **next night to Saturday**, so rush-hour lines and the night network can be ticked at any time of day. That costs three more requests each time the dialog is opened, none in normal operation.
- The board also **remembers** every line and direction it has seen at the stop and offers those too; this catches what the look ahead misses (a line that runs only on Sundays, a diversion). Until a line is ticked it is not on a filtered board. The remembered list survives restarts and is deleted with the station.
- To still fill the board, three times as many departures as shown are asked for (up to 60) and the others are thrown away. The number of requests stays the same.
- A departure of a ticked line whose direction is **not known yet** stays on the board: the timetable reaches further ahead than the real-time answer, and a destination seen for the first time (a late short-turn) cannot be placed until the real-time source has named it once. One row too many was judged the smaller mistake than a hidden tram.
- Without a token, or while the token is rejected, the board shows the whole stop. What you ticked is kept.
- Each departure in the `departures` attribute carries `direction` (`H` outward, `R` return) and `direction_id` (`6|H`) when the real-time source named them; the sensor attribute `direction_filter` lists what the board is limited to.

## Options

Via the integration's Configure dialog you can change the **number of departures/connections**, and for a station board restrict the **transport types** shown (train / tram / bus / ship / cableway). Changes apply immediately. The bundled cards follow this count automatically — the card option `rows` only needs to be set when you want a card to show *fewer* rows than the integration fetches. If you set it *higher* than the integration fetches, the card and its editor show a hint that the sensor delivers at most the configured number, so you know to raise the count in the Configure dialog instead.

## Actions (for scripts, automations and Assist)

Two actions answer ad-hoc questions for stops and routes you have **not** configured as entities — for a script, an automation or an Assist LLM that can call actions. Both return response data; use `response_variable` to read it.

| Action | Fields | Returns |
|---|---|---|
| `swiss_transport.get_departures` | `station` (name or station id), `limit` (1–40, default 10), `transportations` (optional list: `train`, `tram`, `bus`, `ship`, `cableway`) | `station_id`, `station_name`, `departures` — each with `line`, `category`, `number`, `to`, `operator`, `departure` (ISO time), `in_minutes`, `delay`, `platform`, `platform_changed`, `cancelled` |
| `swiss_transport.get_connections` | `from`, `to` (names or station ids), `limit` (1–12, default 6) | `from_name`, `to_name`, `connections` — each with `departure`, `in_minutes`, `arrival`, `duration_min`, `transfers`, `delay`, `dep_platform`, `arr_platform`, `products`, `legs`, `changes` |

A stop given by name goes through the timetable's station search and the first match is used — the response tells you which stop that was. Station ids are the numeric ids the timetable API uses (the config flow shows them). An unknown stop or an unreachable service raises a readable error.

```yaml
script:
  next_trains_home:
    sequence:
      - action: swiss_transport.get_connections
        data:
          from: "Zürich HB"
          to: "Bern"
          limit: 3
        response_variable: result
      - action: notify.mobile_app_phone
        data:
          message: >
            {% for c in result.connections %}
            {{ c.departure | as_timestamp | timestamp_custom('%H:%M') }} → {{ c.arrival | as_timestamp | timestamp_custom('%H:%M') }}
            ({{ c.duration_min }} min, {{ c.transfers }} transfers){% if c.delay %}, +{{ c.delay }} min{% endif %}
            {% endfor %}
```

Every lookup is a request to the free API, which throttles a client that asks too often. While it does, the action raises an error instead of returning stale data.

## Voice assistant

If your voice assistant uses a language model (one of Home Assistant's conversation integrations for cloud or local models, with **Assist** selected under *Control Home Assistant*), it can look up the Swiss timetable by itself, from Home Assistant 2026.10 on. There is nothing to configure. Ask for example:

- "When does the next train to Bern leave from Olten?"
- "How do I get from Zürich HB to Chur by nine tomorrow morning?"
- "Is the 17:02 to Luzern on time, and from which platform?"

It works for every stop in Switzerland, not only for the ones you have set up. Good to know:

- **Your own stops.** If you expose the sensor of a board or a route to the assistant (**Settings → Voice assistants → Expose**), the language model is told its name, so "when is my next bus?" works. Without that, the names of your stops are not passed on. What you ask, and the answer of the timetable, always go to the model you have chosen.
- **Only reading.** The two tools read the public timetable and change nothing.
- **Not without a language model.** Home Assistant's built-in assistant only understands fixed sentences and does not use these tools.
- Every question is a request to the free timetable service, like the [actions](https://github.com/prusuino/ha_swiss_transport#actions-for-scripts-automations-and-assist) above.

## Automations

### Blueprint: remind me before the next departure

The repository ships a blueprint that sends a notification to your phone a few minutes before the next departure of a stop or the next connection of a saved route: line, destination, platform and delay, or that it is cancelled. Import it once, then create an automation from it and pick the sensor, the lead time and your phone:

[![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2Fprusuino%2Fha_swiss_transport%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fdeparture_reminder.yaml)

It reminds you of every departure that comes into the window, so at a busy stop set the active hours to the time you actually leave. An action field takes your own steps; the text is available there as `{{ message }}`.

### Blueprint: tell me when my train is late, cancelled or on another platform

A second blueprint watches the trains you take and stays quiet as long as they run as planned. Pick a saved route (or a stop), the time of day your train leaves (for example 07:05 to 07:20), the days and your phone. It then tells you about a delay, a cancellation or a platform change of those trains, and when a train runs as planned again:

[![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2Fprusuino%2Fha_swiss_transport%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fcommuter_alert.yaml)

```
07:12 IC 6: +8 min
07:12 IC 6: platform 5 instead of 4
07:12 IC 6: cancelled
07:12 IC 6: as planned again
```

It looks at every train of the list inside your time of day, not only at the next one, from an hour before the departure (adjustable). A growing delay is reported again at every further five minutes. For a cancellation on a route, set up a departure board of its start station as well (see *Cancelled trains on a route*).

### Triggers in the automation editor

On Home Assistant 2026.10 or newer the integration adds four entries to the automation editor's trigger list:

| Trigger | Fires when |
|---|---|
| **Next departure delayed** | the next departure of a stop (or the next connection of a route) reaches a **minimum delay** in minutes; it fires once when the delay is reached, not again while it stays |
| **Next departure cancelled** | the next departure of a stop is cancelled; for the next connection of a route with a departure board of its start station; it fires once for every cancelled train |
| **Platform changed** | the next departure of a stop (or the next connection of a route) leaves from another platform than the timetable says; once for every train |
| **Disruption reported** | a disruption message appears for a stop (real-time source only) |

All target the integration's own sensors (pick an entity, the stop's device or an area); the usual *for* duration and behaviour options apply.

**After an outage.** Home Assistant ignores a change that comes out of "unavailable", which is what an entity shows while the timetable cannot be reached. These triggers compare with the state before the outage instead: what began in the meantime still fires, and what was already there does not fire a second time.

```yaml
triggers:
  - trigger: swiss_transport.departure_delayed
    target:
      entity_id: sensor.swiss_transport_bern_zurich_hb_m3xz
    options:
      minimum_delay: 5
```

### Conditions in the automation editor

On Home Assistant 2026.11 or newer the integration also adds two conditions: **Next departure is delayed** (by at least a **minimum delay** in minutes) and **Disruption reported** (real-time source only). They target the same sensors as the triggers.

```yaml
conditions:
  - condition: swiss_transport.is_departure_delayed
    target:
      entity_id: sensor.swiss_transport_bern_zurich_hb_m3xz
    options:
      minimum_delay: 3
```

## Bundled Lovelace cards

The integration ships five cards, all with a visual editor. It serves the card file but does not write to your dashboard configuration — [registering the resource](https://github.com/prusuino/ha_swiss_transport#1-register-the-card-resource-once) is a short, one-time step.

**`swiss-transport-board-card`** — *the card to pick when you just want a board on your dashboard.* Insert it in any dashboard's card picker, select your stop or route under **Sensor**, done: the card recognizes whether the sensor is a station board or a saved connection and renders the matching board. It takes the same options as the specialized cards below, and the editor only shows the ones that apply to the board you picked.

```yaml
type: custom:swiss-transport-board-card
entity: sensor.swiss_transport_<station>_<tag>
```

**`swiss-transport-card`** — a real departure board, laid out like a station display: **symbol · time · countdown · destination · platform · info**, with a live date/time bar on top and an "Abfahrten" label. Colored **line badges** matching the Swiss product scheme (S-Bahn white chip, IC/IR family red, tram/bus/ship/cableway in their mode color) with a transport-mode icon. The platform column is dropped for bus/tram stops; delays show in red. When the optional [real-time source](https://github.com/prusuino/ha_swiss_transport#real-time-optional) is enabled, cancelled departures are struck through and marked, a disruption banner appears, and an occupancy column is shown when data is available.

```yaml
type: custom:swiss-transport-card
entity: sensor.swiss_transport_<station>_<tag>
title: Zürich HB      # optional
style: sbb            # optional, "sbb" (SBB pictograms, operator line colours) or "classic" (Material icons, mode colours)
rows: 8               # optional, max departures shown; unset = the count configured in the integration
show_clock: true      # optional, show the date/time bar
show_type: true       # optional, show the "Departures" label
show_occupancy: true  # optional, show the occupancy column
show_alerts: true     # optional, show the disruption banner (real-time only)
max_alerts: 3         # optional, disruptions shown before "+N more" (0 = all)
datetime_entity: datetime.swiss_transport_time  # optional, follow timetable browsing
mode_entity: select.swiss_transport_mode        # optional, follow timetable browsing
```

**`swiss-transport-connection-card`** — a board for a saved route: **departure · platform · countdown · line(s) · arrival · platform · duration/transfers**, with the same date/time bar and a "Verbindung" label. Transfers are listed per connection with the change station and its arrival → onward platform.

```yaml
type: custom:swiss-transport-connection-card
entity: sensor.swiss_transport_<from>_<to>_<tag>
title: Bern → Zürich HB    # optional
style: sbb                 # optional, "sbb" or "classic" (see the departure board)
from: Aarau        # optional, only connections boarding at a stop whose name starts with this
hide_departed: true        # optional, drop connections that already left
group_by_mode: true        # optional, one heading per transport mode (train, tram, bus)
show_arrival: false        # optional, hide arrival, platform and duration
stale_threshold: 1800      # optional, seconds; shows a badge when the first connection left that long ago
datetime_entity: datetime.swiss_transport_time  # optional, follow timetable browsing
mode_entity: select.swiss_transport_mode        # optional, follow timetable browsing
```

`from`, `hide_departed`, `group_by_mode`, `show_arrival` and `stale_threshold` make the card a compact board of one stop: the planner also offers a walk to a neighbouring stop and a ride from there, which `from` leaves out. `rows` applies after `from` and `hide_departed`. Line colours exist for RBS and BLS S-Bahn trains as well as for the bus and tram networks in `line-colors.json`.

The integration's **Options** (Settings → Devices & services → Configure) have a **Line name** for trains: `S` (the category only, default), `S9` (category and number) or `9`. Bus and tram always show the number. The cards name the lines the same way while you browse the timetable.

**`swiss-transport-multi-stop-card`** — one departure board for several stops, for example a tram stop and a bus stop just around the corner. The departures of all stops are merged into one list, ordered by when they really leave (timetable plus delay). A coloured stripe at the left of each row names the stop, and a legend in the head explains the colours; without a `title` the legend is the head line. Pick the stops under **Stops** in the visual editor; each one can get its own name and colour. Only station boards can be added, routes have no place on a departure board.

```yaml
type: custom:swiss-transport-multi-stop-card
title: Home                # optional; without it the legend is the head line
entities:
  - entity: sensor.swiss_transport_<tram_stop>_<tag>
    name: Tram             # optional, the name in the legend (default: the station name)
    color: "#2e7d32"       # optional, the stripe colour (default: a colour by position)
  - sensor.swiss_transport_<bus_stop>_<tag>   # the short form takes the defaults
rows: 10                   # optional; unset = the largest count configured for the stops
```

It takes the other options of `swiss-transport-card` as well (`style`, `show_clock`, `show_type`, `show_occupancy`, `show_alerts`, `max_alerts`, `datetime_entity`, `mode_entity`). Disruptions of all stops are shown together, one that several stops report only once. A line that serves both stops appears once per stop.

Every stop delivers as many departures as its entry is configured to fetch. The merged list ends at the last departure of the stop that runs out first, because the card does not know what leaves there afterwards. For a longer list raise the count of that stop under **Configure**; stops with the same count give the most even board.

**`swiss-transport-controls-card`** — the [timetable browsing](https://github.com/prusuino/ha_swiss_transport#timetable-browsing-optional) selector bar: a **Live / Departure / Arrival** toggle plus a date/time picker. The [dashboard strategy](https://github.com/prusuino/ha_swiss_transport#2a-ready-made-dashboard-recommended) puts it at the top, and you can place it on any dashboard yourself. On a sections view it spans the full width by default and can be resized:

```yaml
type: custom:swiss-transport-controls-card
```

Both the date/time bar and the type label can be toggled off in the visual editor.

**Two looks.** By default the boards use the SBB transport pictograms and the real operator colours of bus and tram lines (Zürich, Basel, Schaffhausen, Neuchâtel, Liechtenstein, PostBus; other lines get a neutral white badge). `style: classic`, also offered in the visual editor, keeps the previous look with Material Design icons and one colour per transport mode.

### 1. Register the card resource (once)

1. Go to **Settings → Dashboards → ⋮ (top right) → Resources → + Add resource**. The *Resources* entry is only shown when **Advanced mode** is enabled in your user profile (click your name at the bottom of the sidebar).
2. URL: `/swiss_transport_files/swiss-transport-card.js`
3. Resource type: **JavaScript module**
4. Reload the page.

### 2a. Ready-made dashboard (recommended)

The integration includes a **dashboard strategy** that builds the departures dashboard at display time: the selector bar on top, then one section per station board and saved connection. Nothing is written to your configuration, and a station you add later appears by itself — no dashboard editing.

Create a new empty dashboard (**Settings → Dashboards → + Add dashboard**; the strategy also appears in that dialog), then open **⋮ → Raw configuration editor** and replace its contents with:

```yaml
strategy:
  type: custom:swiss-transport
views: []
```

### Adjusting the strategy

A strategy dashboard has no card editor — the layout is generated fresh on every load. You still have two ways to shape it without giving that up:

**Options.** Anything you add under `strategy:` is passed to the recipe:

```yaml
strategy:
  type: custom:swiss-transport
  title: My title
  max_columns: 3
views: []
```

| Option | Effect |
|---|---|
| `title` | dashboard title |
| `max_columns` | column count of the generated section views |

**One view inside your own dashboard.** Instead of a separate dashboard, let the strategy fill a single view of one you already have. Open your dashboard's raw configuration editor and add a view:

```yaml
views:
  - title: Home
    # ... your own cards ...
  - title: Swiss Transport
    strategy:
      type: custom:swiss-transport
```

That view is regenerated like the full dashboard is, so new config entries still appear by themselves, while every other view stays yours to edit. The same options work here too.

> **Take control** (⋮ menu) turns a strategy dashboard into a static one you can edit card by card — but it is one-way: the dashboard stops following your config entries from then on. Prefer the two approaches above.

### 2b. Or build the cards yourself

On any dashboard, select **Edit → ⋮ → Add card** and pick **Swiss Transport** in the card picker — the visual editor asks for your stop or route and that is all. For most cases this is the easiest way; the YAML for manual configuration looks like this:

```yaml
type: custom:swiss-transport-board-card
entity: sensor.swiss_transport_<station>_<tag>
```

Replace the entity ID with your own — they are built from the stop names plus a short tag (see [What it provides](https://github.com/prusuino/ha_swiss_transport#what-it-provides)), not from the localized entity name. The specialized cards (`custom:swiss-transport-card`, `custom:swiss-transport-connection-card`) keep working for dashboards that already use them, but they are no longer offered in the card picker — the unified card covers both, and only it always picks the right board type for the sensor.

> **After updating the integration:** since this version the browser checks the card file on every page load, so a new version arrives on its own; an existing resource entry with `?v=…` keeps working.

## Language

Entity names and card labels follow your Home Assistant language — German, English, French, and Italian, with English as the fallback.

## Installation

### Home Assistant Marketplace (recommended)

1. Open **Settings → Marketplace** (Home Assistant 2026.11 or newer; on older versions open **HACS**), search for **"Swiss Transport"** and download it — or use the button, which opens the integration directly in your Marketplace:

   [![Open in Marketplace](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=prusuino&repository=ha_swiss_transport&category=integration)

2. Restart Home Assistant.

The integration is listed in the Marketplace default catalog (formerly the HACS default store), so no custom repository is needed.

### Manual

1. Copy the `custom_components/swiss_transport` folder into your Home Assistant `config/custom_components/` directory.
2. Restart Home Assistant.

## Setup

1. **Settings → Devices & Services → Add Integration**, search for **"Swiss Transport"**.
2. Choose a mode:
   - **Departure board** — type part of a station name (e.g. "Bern", "Zürich HB", "Luzern, Bahnhof"), pick the exact stop, set how many departures to show, optionally limit the transport types.
   - **Connection (from → to)** — type both station names, pick the exact stops, set how many connections to show. Great for a daily commute (add the reverse direction as a second connection for the way back).
3. Done — add the integration again for another station or route.

**Changing an entry later.** Open the entry's menu (⋮) under **Settings → Devices & Services** and choose **Reconfigure**: a departure board runs the stop search again, a connection the origin and destination search. The entry keeps its id and its options; at another stop the chosen lines and directions are dropped, because they belong to the old one. The board or connection entity is recreated when the stop or route changes.

## Removal

1. **Settings → Devices & services → Swiss Transport**, open the entry's menu (⋮) and choose **Delete**; repeat for every board and connection. The entities, their history and the device go with the entry. The shared time and mode controls disappear with the last entry.
2. If you registered the bundled card as a dashboard resource, remove it under **Settings → Dashboards → Resources**.
3. Remove the integration itself in the **Marketplace** (or HACS), then restart Home Assistant. With a manual installation, delete `custom_components/swiss_transport` instead.

## Troubleshooting

- **The cards are not in the card picker.** The card file is not registered as a dashboard resource yet: the integration serves it but does not write to your dashboard configuration. See [Register the card resource](https://github.com/prusuino/ha_swiss_transport#1-register-the-card-resource-once).
- **A board or a connection is "unavailable".** The timetable could not be read. If transport.opendata.ch answered with "too many requests" (HTTP 429), the entry pauses for 30 minutes and then resumes by itself. After three failed refreshes in a row a notice appears under **Settings → Repairs**; it disappears with the next successful refresh (see [Notes](https://github.com/prusuino/ha_swiss_transport#notes)).
- **No platform changes and no disruption messages on a board.** Both come from the optional real-time token; without one the board shows delays to the minute, cancellations and occupancy only. See [Real-time (optional)](https://github.com/prusuino/ha_swiss_transport#real-time-optional).
- **Home Assistant shows "Reauthentication required".** opentransportdata.swiss rejected the token (expired, revoked or replaced). The boards keep running without real-time data in the meantime; enter the new token once and it applies to every board again (see [Enabling it](https://github.com/prusuino/ha_swiss_transport#enabling-it)).
- **A cancelled train is not marked on a saved route.** The connection search does not say that a train is cancelled, the departure board does. Set up a departure board of the station the route starts at (see [Connection (from → to)](https://github.com/prusuino/ha_swiss_transport#connection-from--to)).
- **Half of the departures on a board go the wrong way.** A board shows the whole stop. With a real-time token it can be limited to the lines and directions you take (see [One direction only](https://github.com/prusuino/ha_swiss_transport#one-direction-only-needs-a-token)).
- **A line is missing on a board limited to some directions.** Until a line and direction is ticked it is not on a filtered board. Open the station's **Configure** dialog and tick it (see [One direction only](https://github.com/prusuino/ha_swiss_transport#one-direction-only-needs-a-token)).
- **The card shows fewer rows than its `rows` option says.** The sensor delivers at most the number configured in the integration. Raise the count in the **Configure** dialog (see [Options](https://github.com/prusuino/ha_swiss_transport#options)).
- **The `departures` or `connections` list is not in the history.** The recorder leaves the lists out, because they change with nearly every refresh; they are on the live state only (see [What it provides](https://github.com/prusuino/ha_swiss_transport#what-it-provides)).
- **Something else.** Switch on debug logging on the integration's page (**Enable debug logging**), reproduce the problem, switch it off again and attach the log together with the entry's **Download diagnostics** file to an [issue](https://github.com/prusuino/ha_swiss_transport/issues). Coordinates and the token are redacted; entity ids and names can contain a stop name.

## Quality scale

The integration declares **Platinum** on the [Home Assistant integration quality scale](https://developers.home-assistant.io/docs/core/integration-quality-scale/). Bronze: a config flow with tests, unique ids for every entity, brand images, installation and removal instructions, a connection check before an entry is created, no duplicate entries, runtime data on the config entry. Silver on top of it: the entities turn unavailable when the timetable cannot be read and that is logged once, entries unload cleanly, a rejected token asks for a new one instead of failing silently, the actions raise an error when they cannot do what was asked, every setup and Configure parameter is documented, parallel updates are declared, and the tests cover more than 95 % of the code (the test workflow fails below that). Gold on top of that: a device per departure board and per connection, a diagnostics download, repair notices, a Reconfigure flow, entity names, icons and error messages from the translation files in German, English, French and Italian, and documentation of the data updates, use cases, examples, known limitations and troubleshooting; every entity is a primary value, so none is disabled by default. Platinum on top of that: no Python dependencies and Home Assistant's own web session for every request, and the whole code is typed and checked by mypy in strict mode on every push. The tier is self-assessed, as it is for every custom integration; the per-rule status is in `custom_components/swiss_transport/quality_scale.yaml`.

## Notes

- **Repairs.** When transport.opendata.ch has not answered for three refreshes in a row (including a rate limit), a notice appears under **Settings → Repairs**; it disappears on its own with the next successful refresh.
- Only relevant for stops within Switzerland (and directly connected cross-border stations covered by the Swiss timetable).
- transport.opendata.ch is a free community service shared by thousands of applications. It has no fixed limit per client but throttles one that asks too often — the integration polls conservatively (station boards ~90 s, saved connections ~5 min) and backs off automatically after an HTTP 429. Note that the cards' timetable-browsing mode queries the API directly from your browser. A platform change is only shown with the optional real-time token.
- Unofficial; not affiliated with Opendata.ch, opentransportdata.swiss, OpenStreetMap, or any transport operator.
- **Download diagnostics** (entry menu under **Settings → Devices & services**) gives the entry's configuration, what the integration last fetched and the current state of its entities, with coordinates, credentials and the entry's title and unique id redacted. Entity ids and names stay readable and can contain a place or stop name, so look through the file before attaching it to a public issue.

## Data source & license

Source code: MIT — see [LICENSE](https://github.com/prusuino/ha_swiss_transport/blob/main/LICENSE). Data sources and their required attribution — timetable & departures from transport.opendata.ch (which takes them from opentransportdata.swiss), optional real-time from opentransportdata.swiss (OJP), and station addresses from OpenStreetMap contributors (ODbL) — are documented in [NOTICE.md](https://github.com/prusuino/ha_swiss_transport/blob/main/NOTICE.md). Every entity sets Home Assistant's `attribution` attribute to credit the sources actually used.

## Disclaimer

This integration is provided **as-is, without any warranty**. Timetable and real-time data come from a third-party service and may be inaccurate, delayed, incomplete, or unavailable. Do not rely on it as your sole source for catching a connection — always check official displays. The author(s) accept **no responsibility or liability** for any missed connection, damage, or loss arising from using this integration.

## Related integrations

More Home Assistant integrations from the same author:

- [Swiss Waters](https://github.com/prusuino/ha_swiss_waters) — live water temperature, water level, discharge and flood danger levels of Swiss rivers and lakes
- [Swiss Charging Stations](https://github.com/prusuino/ha_swiss_charging_stations) — real-time availability and prices of public EV charging stations in Switzerland
- [Austrian Charging Stations](https://github.com/prusuino/ha_austrian_charging_stations) — real-time availability of public EV charging stations in Austria
- [Swiss Parking](https://github.com/prusuino/ha_swiss_parking) — live free parking spaces in Swiss cities
- [Swiss Electricity Price](https://github.com/prusuino/ha_swiss_electricity_price) — electricity tariffs of any Swiss grid operator (ElCom)
- [Swiss Solar Reference Price](https://github.com/prusuino/ha_swiss_solar_reference_price) — the Swiss solar reference market price (SFOE)
- [Swiss Earthquakes](https://github.com/prusuino/ha_swiss_earthquakes) — recent Swiss earthquakes on the built-in map
- [Swiss Public Alerts](https://github.com/prusuino/ha_swiss_public_alerts) — official Swiss public alerts (Alertswiss) with home-location matching
- [Swiss Avalanche Bulletin](https://github.com/prusuino/ha_swiss_avalanche_bulletin) — the official SLF avalanche bulletin for your location
- [Innoxel Master 3](https://github.com/prusuino/ha_innoxel_master3) — local control of the Innoxel Master 3 home-automation system
- [Swiss Hail Protection](https://github.com/prusuino/ha_swiss_hail_protection) — Swiss hail warnings for your blinds: the official VKF hail-protection signal or the MeteoSwiss hail radar around your location
- [Swiss Lottery](https://github.com/prusuino/ha_swiss_lottery) — the latest Swiss Lotto, EuroMillions and EuroDreams draws from Swisslos, your tickets checked against every draw, with a dashboard card
- [Swiss Meteo](https://github.com/prusuino/ha_swiss_meteo) — MeteoSwiss open data: local forecast, live station values, official warnings, pollen, station history and dashboard cards
- [Swiss Solar Forecast](https://github.com/prusuino/ha_swiss_solar_forecast) — PV production forecast from the MeteoSwiss local forecast and the Sonnendach solar cadastre
- [Marstek Venus Surplus Control](https://github.com/prusuino/ha_venus_surplus_control) — runs a Marstek Venus battery from PV surplus, also next to an inverter battery
- [Swiss Shared Mobility](https://github.com/prusuino/ha_swiss_shared_mobility) — shared bikes, e-scooters and cars available near you in Switzerland
- [RD30 Digital Interface](https://github.com/prusuino/ha_rd30) — 30 contact inputs of an AK MODUL-BUS RD30 over a serial device server
- [Swiss Webcams](https://github.com/prusuino/ha_swiss_webcams) — the weather cameras of MeteoSwiss and any webcam of your own, with a card for panoramas

## Support

If this integration is useful to you, you can support its development:

<a href="https://www.buymeacoffee.com/prusuino"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="41"></a>
