# Changelog

## 1.23.1 — 2027-01-01

- **Fixed: the time and mode controls went away with their station.** The two shared controls belong to one of the stations; when that one was disabled, removed or reloaded, they stayed unavailable until another station was reloaded. Another loaded station now takes them over at once, with their values.
- **Fixed: `get_departures` returns 10 departures by default,** as the description and the interface say. It returned 8. Pass `limit` for another number.
- Fixed: the address of a stop without a street was asked for again at every update. It is now asked once, and after a failure again only some hours later. An unexpected answer to that question no longer makes the departure board unavailable.
- Fixed: the times returned by the actions carry the time zone of Home Assistant, not that of the operating system.

## 1.23.0 — 2026-12-31

- **New: the line colour is part of each departure** ([#11](https://github.com/prusuino/ha_swiss_transport/issues/11), suggested by @benchjito). In the `departures` attribute of a station board a departure now carries `color` and `text_color` (for example `#009640` and `#ffffff`), so other cards and templates can show the lines in the operators' colours, as the bundled cards do. Lines whose colour is not known have neither field.

## 1.22.4 — 2026-12-30

- **Fixed: the dashboard jumped back to the top while scrolling** ([#10](https://github.com/prusuino/ha_swiss_transport/issues/10), reported by @schmidi198). Every state change of any entity rebuilt all cards, and for a moment they had no height. The cards now stay in place, and their content is written only when it changes. This concerns all cards of the integration.

## 1.22.3 — 2026-12-27

- **Fixed: a failed request wrote the stops of a board or a connection into the log**, and into the message at the entry. aiohttp puts the whole address of a request into some of its messages; now only what went wrong is said.

## 1.22.2 — 2026-12-27

- **Fixed: the real-time token could not be removed by emptying the field.** Home Assistant leaves an emptied field out of the answer, and the dialog put the old text back.

## 1.22.1 — 2026-12-25

- **Fixed: the language model could mistake the day** when a voice assistant was asked about "tomorrow" or a weekday. It is now told today's date with the timetable tools.

## 1.22.0 — 2026-12-25

- **New: ask your voice assistant about any stop.** "When does the next train to Bern leave?", "How do I get from Olten to Chur by nine tomorrow?" If your assistant uses a language model with access to Assist, it now has two tools for the Swiss timetable: departures at any stop and connections between any two stops, now or at a given time, with delay, platform, changes and cancellations. Nothing to set up; it needs Home Assistant 2026.10 or newer. Home Assistant's built-in assistant without a language model does not use them.
- The names of your own stops and routes are given to the language model only where you have exposed their sensor to the assistant.

## 1.21.3 — 2026-12-25

- **Fixed: a new real-time token entered under *Reconfigure* was ignored** when a token was already stored; the old one stayed in use. It now replaces the old one on every board and connection, as it does under *Configure*. The same goes for a new token entered while adding a station.

## 1.21.2 — 2026-12-24

- **Quality scale: Platinum.** The whole code is typed and checked by mypy in strict mode on every push (the last open rule, `strict-typing`). Nothing changes in what the integration does: entities, ids, attributes and settings are as before.

## 1.21.1 — 2026-12-22

- **Fixed: the commuter blueprint missed most delays, cancellations and platform changes.** It only looked when the next departure changed. Import the blueprint again to get the change.
- **Fixed: a board marked a platform change but showed the old platform.**
- **Fixed: cancelled trains were announced as running.** The action `get_departures` returns `cancelled`, and the reminder blueprint says so (import it again).
- **Fixed: a board moved to another stop could stay empty**, because the lines and directions of the old stop were kept. The number of departures and the transport types entered under *Reconfigure* now apply as well.
- **Fixed: the cards showed "No departures" during an outage.** They now say that there is no data at the moment, and try a failed timetable request again.

## 1.21.0 — 2026-12-18

- **The boards fit a narrow card.** On a phone or in a narrow dashboard column the destination was squeezed to a few letters. The cards now follow their own width: the departure boards (also the one for several stops) drop the occupancy column first and the countdown next, the connection card drops the duration, and the platform header is shortened ("Pl."). A card of normal width looks as before.
- README: the card for several stops is among the highlights.

## 1.20.0 — 2026-12-18

- **New card: several stops on one board**, contributed by @cnb2412 ([#9](https://github.com/prusuino/ha_swiss_transport/pull/9)) — thank you. `swiss-transport-multi-stop-card` merges the departure boards of two or more stops, for example a tram stop and a bus stop around the corner, into one list ordered by when the departures really leave (timetable plus delay). A coloured stripe at the left of each row names the stop, with a legend in the head; name and colour of each stop can be set in the visual editor. It follows timetable browsing like the other boards and shows the disruptions of all stops together. The other cards are unchanged.
- The merged list ends where the first stop runs out of fetched departures, so its tail never holds one stop alone; a row count pinned above that shows the hint that names the count to raise.
- In the editor of the new card a stop colour with transparency (`#2e7d3280`) is shown by its colour and stays as written when another field changes.

## 1.19.1 — 2026-12-15

- **README rewritten.** Short highlights at the top, the features as chapters of their own before the installation, then automations and troubleshooting. All links are full links, so they also work where the README is shown outside GitHub.
- New screenshots.
- Nothing changes in how the integration works.

## 1.19.0 — 2026-12-01

- **Quality scale: Gold.** The integration now meets the Gold rules of the Home Assistant integration quality scale (before: Silver). The names of the sensors and of the two dashboard controls come from Home Assistant's translation files instead of the integration's own word list, their icons moved to `icons.json`, and the message of a failed refresh is translated into German, English, French and Italian, as the errors of the actions already were.
- **What you notice: nearly nothing.** Entity ids, values, attributes and history stay as they are, so automations, dashboards and the bundled cards keep working. The names read as before, with the device in front: *Bern Departures*, *Bern → Thun Connections*. A name you set yourself is kept. The icons are the same, but they are no longer repeated as an `icon` attribute on the state. No entity is disabled by default, because each one is a primary value.

## 1.18.2 — 2026-11-30

- **The card updates itself.** The card file is now served so that the browser asks Home Assistant on every page load whether it has changed, and loads it again only when it has. After an update of the integration the new card is there with the next page load, without a hard reload. The resource URL needs no `?v=…`; existing resource entries keep working.

## 1.18.1 — 2026-11-28

- **Fixed: a departure board for one direction sometimes showed the other direction too.** When both directions of a line leave in the same minute, which is common in the evening, and one tram's destination reads differently in the timetable and in the real-time source (a journey that turns short), both rows could be given the same real-time departure and with it the same direction. Each real-time departure now goes to one row only, and only to a row of its own line; a row that cannot be told apart gets no direction rather than a guessed one. Delay, cancellation and platform of such rows are no longer taken from the wrong tram either. Thanks to @benchjito for the report and the analysis (#8).

## 1.18.0 — 2026-11-28

- **A saved route shows a platform change.** The connection search names the platform a train really leaves from, but the route sensor and the connection card showed the one of the timetable. The departure platform, the arrival platform and the platforms at a transfer are now the real ones; a changed departure platform is highlighted in the card as on the departure board, and the sensor carries `platform_changed` and `dep_platform_planned`.
- **A saved route shows a cancelled train, with a departure board of its start station.** The connection search does not say that a train is cancelled, the departure board does. When a board of the station a route starts at is set up, each connection whose first train is on that board carries `cancelled`, and the card strikes it through and names it. The board is read anyway, so this costs no request, and a cancellation shows with the next refresh of the board.
- **Two new triggers: Next departure cancelled and Platform changed.** Both fire once for every train, for a departure board and for a saved route.
- **New blueprint: tell me when my train is late, cancelled or on another platform.** It watches the trains inside the time of day you leave, on the days you choose, and sends a notification only when something is wrong, and again when the train runs as planned.

## 1.17.1 — 2026-11-23

- **Fixed: a delay or disruption that was there after an outage was not reported.** While the timetable cannot be read a board is unavailable, and Home Assistant ignores every change out of "unavailable". When the board came back with a delayed next departure or with a disruption message, *Departure delayed* and *Disruption reported* stayed silent. Both triggers now compare with the board before the outage: a delay or disruption that is new fires, one that was already there does not fire a second time.

## 1.17.0 — 2026-11-23

- **Night and rush-hour lines in the choice of lines and directions.** The **Configure** dialog listed only what leaves from the stop in the next 60 departures, so a night line or a rush-hour line could be ticked only while it ran, and was missing from a filtered board the rest of the time. The dialog now also looks ahead: at the next working-day morning and evening peak and at the next night to Saturday. That is three more requests each time the dialog is opened, none in normal operation.
- **The board remembers what it has seen.** Each station board keeps every line and direction the real-time source has named at its stop, and the dialog offers those as well, which catches what the look ahead misses (a line that runs only on Sundays, a diversion). The list is kept across restarts and deleted with the station.

Both reported and suggested by @benchjito ([#7](https://github.com/prusuino/ha_swiss_transport/issues/7)).

## 1.16.2 — 2026-11-22

- **The last row of a board gets its real-time data too.** The real-time source sometimes lists a journey the timetable board does not, so the same number of results ended a row earlier than the board, and the last departure had no second-accurate delay and no direction. Five more results are now asked for. The number of requests is unchanged.

## 1.16.1 — 2026-11-22

- **Real-time data now reaches every tram and bus departure.** The real-time source gives the scheduled time of many tram and bus journeys to the second (07:42:24), the timetable board to the minute. The two were matched on the exact time, so such a departure found no match and got no second-accurate delay, no cancellation or platform change from the real-time source, and no direction; at one Zürich stop this was 28 of 60 departures. They are now matched on the minute. The delay is measured against the real-time source's own scheduled time, so a tram due at :54 and on time does not read as a minute late.
- **The direction filter of 1.16.0 places more departures** for the same reason: fewer rows of a ticked line stay on the board with an unknown direction.

## 1.16.0 — 2026-11-22

- **A board for one direction only.** At a tram or bus stop the two directions leave from the two sides of the street; a station board can now be limited to the lines and directions you take. With a real-time token the **Configure** dialog of a station lists what leaves from the stop (`6 → Bahnhofplatz/HB`, `6 → Zoo`), you tick yours, and the board, the sensor and the cards show only those. The direction comes from the real-time source for every journey, so a tram that turns short at another destination stays on the board. At large stops the entry also names the Haltekante the direction leaves from. Needs a token; without one the board shows the whole stop as before. Suggested by @benchjito ([#7](https://github.com/prusuino/ha_swiss_transport/issues/7)).
- **New attributes.** With a token, each departure carries `direction` (`H` outward, `R` return) and `direction_id` (`6|H`); the board sensor has `direction_filter`, the list the board is limited to (empty for the whole stop).

## 1.15.1 — 2026-11-22

- **The lists are no longer written to the database.** The attributes `departures`, `alerts` and `connections` change with nearly every refresh, and the recorder stored a full copy each time — for a busy station that is a few megabytes a day that nobody reads. They are now left out of the recorder. Nothing changes for cards, templates, triggers, conditions and actions: they read the live state, which still carries the lists. The state itself (time of the next departure) and the small attributes are recorded as before. Reported by @izacus (#6).

## 1.15.0 — 2026-11-22

transport.opendata.ch was rebuilt in October 2026: it no longer passes requests on to search.ch but answers from its own copy of the national timetable and real-time feed of opentransportdata.swiss. The integration works with it unchanged; this version uses what the new service adds and drops what only the old one needed.

- **Cancelled journeys without a token.** A journey that does not run, or passes the stop without calling, stays on the departure board, struck through and marked, also when you browse the timetable for another time. Until now it silently disappeared from the board unless the optional real-time token was set. Every row of `departures` now carries `cancelled` (true or false).
- **Occupancy without a token.** Trains carry the expected occupancy (`occupancy`, 1 low to 3 high, the fuller of the two classes), and the cards show the occupancy column for them.
- **Occupancy from the real-time token is read.** OJP 2.0 writes the occupancy as SIRI elements, which the integration did not find; boards with a token showed no occupancy.
- **The second request for a board that seemed to start an hour late is gone.** It worked around a fault of the old service on the day of the clock change (version 1.4.1). With the new service it only cost a second request whenever the next departure was more than 45 minutes away.
- **Attribution** names the source as it is now: `Data: transport.opendata.ch (opentransportdata.swiss)`; the device manufacturer reads `transport.opendata.ch`.
- **Texts no longer speak of a daily quota.** The service has no fixed limit per client any more and throttles one that asks too often; the pause of 30 minutes after an HTTP 429 stays.
- A platform change, disruption messages and delays to the second still need the optional real-time token.

## 1.14.0 — 2026-11-20

- **Entity names follow the Home Assistant convention** (`has_entity_name`): an entity carries its own short name and Home Assistant puts the device name in front. Current Home Assistant versions already showed the names that way, so nothing changes there; the entity ids stay as they are. On an older Home Assistant the device name now appears in front of the entity name, and a name you gave an entity yourself is kept.
- **Tests.** The tests now cover more than 95 % of the code, and the test workflow fails below that. Nothing changes in how the integration works.
- **Quality scale: Silver.** With the two points above the integration meets the Silver rules.

## 1.13.0 — 2026-11-19

- **A rejected real-time token asks for a new one.** When opentransportdata.swiss no longer accepts the token (HTTP 401/403), Home Assistant shows a reauthentication for the integration. Enter the new token once and every station board uses it; an empty field removes the token. The boards keep running without real-time data in the meantime, as before. Until now the rejection was only visible in the log and in the Configure dialog.
- **`PARALLEL_UPDATES` declared** on the sensor, select and datetime platforms. No change in behaviour.
- The Home Assistant Marketplace lists the integration under *Vehicles & transport → Public transport*. The repository is marked as made for Switzerland.

## 1.12.0 — 2026-11-12

- **A compact board from the connection card, Bern S-Bahn colours and a choice of line names**, contributed by @sbaerlocher (#5) — the five entries that follow.
- **Option `line_label`** names train lines `S` (category only, the default and the label so far), `S9` (category and number) or `9`. It applies to the sensors and to the connection legs, so cards and templates agree; bus and tram keep showing the number. Set it under Configure.
- **Line colours for RBS and BLS trains.** The Bern S-Bahn lines (RBS S7 to S9, BLS S1 to S6 and variants) get their line colour from `line-colors.json` (Traewelling/line-colors, `scripts/generate_line_colors.py` keeps those two train networks). The cards look trains up as category plus number ("S9"), buses and trams by number as before, and white text on a light colour turns black.
- **Connection card options for a compact board.** `from` keeps connections that board at a stop whose name starts with the value (the planner also offers a walk to a neighbouring stop and a ride from there), `hide_departed` drops connections that already left, `group_by_mode` adds a heading per transport mode, `show_arrival: false` hides arrival and duration, and `stale_threshold` (seconds) shows a badge when the sensor's first connection left that long ago. All are off by default and available in the visual editor; `rows` now applies after `from` and `hide_departed`. `node tests/frontend/connection-card.test.mjs` covers them.
- **Connections carry `departure_prognosis`**, the forecast departure time (null when the source has none), next to `delay`.
- **Fetch timeout 45 s** instead of 30 s: `/connections` answered in up to 36.5 s in measurements and was cut off.
- **Bus and tram legs of a connection carry the line number.** `legs[].line` held the category (`B`, `T`) and now holds the number (`34`), as the departure board always did. A template that reads the `line` of a leg sees the new value.
- **Timetable browsing names the lines the same way.** The cards read the timetable for another time themselves; they now follow the option `line_label` there as well. Both sensors carry the new attribute `line_label` for that.

## 1.11.2 — 2026-11-09

- **Controls card: no empty boards after a long break.** Switching from Live to Departure or Arrival with a date/time that is more than an hour in the past (left over from an earlier browse) moves the time to now first.

## 1.11.1 — 2026-11-09

- **Card hardening.** Line-colour lookups match own table keys only and the colours are validated before they reach a style attribute. Follow-up to the HACS review of Swiss Lottery by @frenck.

## 1.11.0 — 2026-11-09

- **SBB pictograms and operator line colours on the cards**, contributed by @amuelli (#4): the departure board and the connection card show the SBB transport-mode pictograms, bus and tram badges carry the real colours of their line (from the Traewelling/line-colors collection) and dark mode gets contrast borders. The colour table ships with the integration and is regenerated with `scripts/generate_line_colors.py`.
- **Card option `style`.** `sbb` (default) is the new look, `classic` keeps the Material icons and mode colours; selectable in the visual editor of both cards.
- **Version on the service card.** The integration's version now appears on its service card under Settings → Devices & services, where the entities are listed.

## 1.10.0 — 2026-11-09

- **Quality scale Bronze.** The integration keeps its coordinator in the config entry's runtime data, the README gained removal instructions and a quality-scale section, and the manifest declares the **bronze** tier. A test suite (board, connection and OJP real-time parsers, rate-limit backoff, config flow with departure board, connection, duplicate, rejected token and reconfigure) runs on every push. No change to entities or configuration.

## 1.9.0 — 2026-11-08

- **New: repair notice** under **Settings → Repairs** when transport.opendata.ch has not answered for three refreshes in a row; it clears itself with the next successful refresh. In all four languages.
- **New: reconfigure an entry in place.** The entry's menu under **Settings → Devices & services** now offers *Reconfigure*, which runs the same steps as the setup: another stop for a departure board, another origin or destination for a connection. The entry keeps its id and the user's options; entities of a selection that stays keep their ids and history, entities of one that is replaced are recreated. A change that would duplicate another entry is refused.
- **New: conditions in the automation editor** (Home Assistant 2026.11 or newer). *Next departure is delayed* (by at least a minimum delay in minutes) and *Disruption reported* mirror the two triggers for use as conditions. In all four languages; on older versions the entries are simply not offered.

## 1.8.2 — 2026-11-06

- **Fixed: the blueprint *remind me before the next departure* stayed silent at busy stops.** With a departure always inside the window it never fired; it now reminds you of every departure that comes into the window. New optional inputs *Active from* and *Active until* limit the hours; the former tip to add a condition in the action field could not have worked, because those actions run after the notification. Re-import the blueprint to get the fix (Settings → Automations & scenes → Blueprints → the blueprint's menu → Re-import).

## 1.8.1 — 2026-11-06

- **Fixed: the diagnostics download could contain private values.** The entry's unique id went out unredacted: depending on the integration it holds the coordinates of the entry or, for a VKF entry of Swiss Hail Protection, the device serial. The text of the last error could also repeat a request URL. The unique id, the entry title and the entry's name and location fields are now redacted, and only the type of the last error is reported. If you have shared a diagnostics file from the previous version, consider it exposed.

## 1.8.0 — 2026-11-06

- **New: diagnostics download.** The entry menu under **Settings → Devices & services** offers *Download diagnostics*: the entry's configuration, what was last fetched and the current state of its entities, with coordinates, credentials and other personal values redacted and long lists cut. Attach it to an issue report.

## 1.7.0 — 2026-11-06

- **New: triggers in the automation editor** (Home Assistant 2026.10 or newer). *Next departure delayed* fires when the next departure of a stop or the next connection of a route reaches a minimum delay you set; *Disruption reported* when a disruption message appears for a stop (real-time source). Both target the integration's own sensors, with the usual *for* and behaviour options, in all four languages. On older versions the entries are simply not offered.
- **New: a blueprint, *remind me before the next departure*.** One-click import from the README: picks a stop or route sensor, the lead time in minutes and your phone, and sends line, destination, platform and delay; an action field takes your own steps with the text as `{{ message }}`.

## 1.6.0 — 2026-11-06

- **New: actions with response data.** `swiss_transport.get_departures` (a stop by name or id, how many, optionally which transport types) and `swiss_transport.get_connections` (from, to, how many) answer ad-hoc questions for stops and routes that are not configured as entities — for scripts, automations and Assist LLMs. They return the same records the sensors carry, plus an `in_minutes` countdown and ISO times, and raise a readable error for an unknown stop, an unreachable service or an exhausted API quota. Field names and descriptions in all four languages; the README has an example with `response_variable`.

## 1.5.0 — 2026-11-05

The cards now respect the count configured in the integration. The card improvements in this release were contributed by @borismacek in #3 — thank you.

- **New: `swiss-transport-board-card`, one card for stops and routes.** Inserting a board into your own dashboard no longer requires knowing which of the two specialized cards fits: the new card appears in the card picker as **Swiss Transport**, you pick your stop or route sensor, and it renders the matching board — the editor shows only the options that apply. The specialized cards keep working unchanged.
- **The card picker is decluttered.** The specialized station and connection cards are no longer offered in the card picker — the unified card covers both, and only it always renders the board type that matches the picked sensor (the specialized cards' previews could end up empty when they stubbed the other sensor type). Existing dashboards and the strategy dashboard keep using them as before; only the picker shows fewer, clearer choices. The **Swiss Transport Controls** card stays in the picker with a description that says what it does.
- **New: a hint when `rows` exceeds what the sensor fetches.** A card-level `rows` value above the integration's configured count silently showed fewer rows than asked for. The cards now show a small hint below the board — and the editors one below the form — that the sensor delivers at most the configured number, and that the count is raised in the integration's Configure dialog. (The count cannot be raised from the card itself: a dashboard card does not write integration configuration.)
- **The cards are now proper citizens of the sections view.** All cards declare `getGridOptions()`: without it, the sections grid offers no resize handle, so cards added by hand could not be stretched or shrunk at all. The controls bar and the boards default to the full section width — the same spot the strategy dashboard gives them — and can be resized down to a third of the width. Height follows their content.
- **Fixed: cards capped at 8 rows regardless of the configured count.** Both bundled cards hard-coded a maximum of 8 rows when their `rows` option was not set, so a station board or connection configured to show more (e.g. 14 departures) still rendered only 8. Unset `rows` now follows the `departure_count` / `connection_count` the integration fetches — i.e. the number from the integration's Configure dialog — and only an explicit `rows` value limits a card further.
- **Fixed: the visual editors pinned `rows: 8` into the card config.** Merely opening a card's editor and changing an unrelated option (e.g. the title) stored `rows: 8` permanently, overriding the integration's count. The editors now only persist `rows` when it differs from what the integration fetches.
- **The sensors expose the configured count as `limit`.** `departure_count` and `connection_count` are the entries delivered by the last refresh, which can be fewer than configured late in the evening or at a small stop; the cards and their hint now follow the configured `limit` instead, so the hint no longer appears just because few departures are left, and the editors no longer pin or drop `rows` depending on the time of day. Older sensors without the attribute fall back to the delivered count.

## 1.4.1 — 2026-10-25

Workaround for a timing bug in the data source.

- **Departure boards one hour late since the DST change.** Since the switch from CEST to CET on 2026-10-25, transport.opendata.ch's `/stationboard` endpoint serves the board one hour late — the first row is always at least an hour away, both for "now" and for an explicit time (`/connections` is not affected; reported upstream as OpendataCH/Transport#224). The integration and the card now notice a board whose first row is that far ahead, ask once more for the window one hour earlier and drop the rows that have already left. Once the API is correct again the second request simply returns the same rows, so nothing changes for you then. Costs one extra `/stationboard` call per refresh while the bug lasts (well within the 10 080/day quota).

## 1.4.0 — 2026-08-29

Hardening of the optional real-time token, and a small entity-id change for new entries.

- **The real-time token is checked when you enter it.** The setup and Configure dialogs send one probe request to opentransportdata.swiss before the token is stored. A rejected token (HTTP 401/403) now shows up right in the form instead of being accepted and failing silently; if the service cannot be reached, the form says so and you can try again.
- **A rejected token is logged, once.** Enrichment stays best-effort — a failing OJP request never breaks the board — but the first HTTP 401/403 is now logged at WARNING level with the status code instead of vanishing into debug output. The warning is not repeated until the token has been accepted again in between.
- **New entities get a short tag in their entity id.** The object id suggested for a new station board or connection sensor now ends in the last four characters of its config entry, lower-cased — e.g. `sensor.swiss_transport_zurich_hb_k7q2` — so two stops whose names slugify to the same text no longer end up as `..._2`. Unique ids are unchanged, and **entities you already have keep their ids**; the tag only applies to entities created from now on. The README describes the new shape.
- Fixed: saving a connection entry's Configure dialog dropped the copy of the real-time token that the integration keeps in every entry's options, breaking the single-source-of-truth rule the token sync relies on.
- Fixed: if serving the bundled card file failed once during startup, the integration remembered that as done and the card stayed unavailable until the next restart. The next entry setup now retries.
- SECURITY.md brought up to date: it now describes the optional opentransportdata.swiss token and the one-time Nominatim address lookup instead of claiming the integration uses no credentials.

**Upgrading:** nothing to do. Existing entities keep their ids; an already configured token keeps working and is only re-checked when you save a dialog that contains it.

## 1.3.1 — 2026-08-29

- **New: strategy options.** Keys under `strategy:` are now honoured — `title`, `max_columns`. Unknown keys are ignored, so a typo cannot break the dashboard.
- **New: view strategy.** Next to the dashboard strategy the card file now also registers `ll-strategy-view-...`, so a single view of your own dashboard can be filled by the strategy (`views: - strategy: {type: custom:...}`) while every other view stays hand-editable. Until now the only way to change anything was *Take control*, which permanently stops the dashboard from following your config entries.
- No changes to the integration itself; only the bundled card file and the README.

## 1.3.0 — 2026-08-29

The integration no longer creates or maintains a dashboard. A dashboard strategy replaces it.

- **Removed: the automatic dashboard.** Earlier versions created an "ÖV Abfahrten" / "Departures" dashboard on first setup, added a card for every station or connection, and removed those cards again when an entry was deleted. All of that wrote into Lovelace's storage — another component's configuration, which is not an integration's to manage. The code that did it is gone.
- **Removed: automatic Lovelace resource registration.** The card file is still served by the integration at `/swiss_transport_files/swiss-transport-card.js`, but registering it as a dashboard resource is now a one-time manual step, documented in the README.
- **New: dashboard strategy `custom:swiss-transport`.** It builds the same layout — the Live/Departure/Arrival selector bar on top, then one section per station board and saved connection — but in the browser at display time, writing nothing to your configuration. A station added later appears by itself, so the effect of the old auto-maintained dashboard is preserved without the storage writes. Set it up with an empty dashboard and `strategy: {type: custom:swiss-transport}`; see the README.
- **Minimum Home Assistant version is now 2024.12.0** (was 2024.1.0). The integration already relied on APIs newer than the declared floor; this states the real requirement.
- Added `translations/en.json` so the config and options flow are translated from the packaged translations like every other language.

**Upgrading:** dashboards you already have are left exactly as they are — this release removes the code that would touch them, not the dashboards themselves. If you want the strategy instead, create a new dashboard for it and delete the old one yourself. The Lovelace resource that earlier versions registered for you keeps working; nothing needs to change there. One leftover remains in `.storage/swiss_transport.dashboard` — a small marker file the old code used to remember that it had already created the dashboard. It is never read again and can be deleted when Home Assistant is stopped, or simply left alone.

## 1.2.1 — 2026-07-24

Fixes "too many requests" (HTTP 429) from transport.opendata.ch.

- **Connection polling slowed to 5 minutes** (station boards keep their 90 s cadence). The API allows only 1000 connection queries per day — the previous 90 s poll used 960 of those for a single saved route, so a second route exhausted the quota by midday.
- **Automatic backoff on HTTP 429** — when the daily quota is exhausted, the affected entry pauses for 30 minutes instead of hammering the API, and resumes its normal cadence with the next successful update.

## 1.2.0 — 2026-07-20

Timetable browsing (any date/time, departures or arrivals) and connection details.

- **Timetable browsing** — two new global helper entities, `datetime.swiss_transport_time` and `select.swiss_transport_mode` (`live` / `depart` / `arrive`), let every card show the board for **any date and time** instead of only the live view. A new **`swiss-transport-controls-card`** (Live / Departure / Arrival toggle + date/time picker) is added to the top of the auto-created dashboard and switches all its cards at once; manually placed cards follow via the new `datetime_entity`/`mode_entity` card options. Timetable data is fetched by the browser directly from transport.opendata.ch; in timetable mode the planned schedule is shown (no real-time enrichment) with a "Timetable: …" banner.
- **Arrivals board** — in arrival mode station boards flip to an arrivals view: label "Ankünfte"/"Arrivals" and the direction column switches from *Nach/To* to *Von/From*, showing where each service comes from. Connection cards interpret the selected time as the latest arrival.
- **Connection card: platforms & transfers** — platform columns for both departure and arrival (hidden when empty, as on the station board), plus a transfer line per connection: the change station with its arrival → onward platform.
- **New sensor attributes**: connection entries gain `changes` (transfer stations with platforms); the connection sensor exposes the from/to station ids.

## 1.1.0 — 2026-07-19

Optional real-time enrichment.

- **Real-time via opentransportdata.swiss (OJP 2.0)** — configure a free API token to enrich station boards with fresher, second-accurate delays, **cancellations**, platform changes, **disruption messages** and **occupancy**. Entirely optional: without a token everything keeps working from transport.opendata.ch. The token is entered once (in the station's setup or Configure dialog) and enriches every board.
- **Card additions** (station board): cancelled departures are struck through and marked, a disruption banner is shown above the board, and an occupancy column appears when data is available. New visual-editor toggles `show_occupancy` and `show_alerts`, plus `max_alerts` to control how many disruption messages are shown before "+N more" (0 = all).
- **New sensor attributes**: `realtime` (bool) and `alerts` (disruption messages); `departures` entries gain `cancelled` and `occupancy` when real-time is enabled.
- **Attribution**: the station sensor now credits every source actually used — transport.opendata.ch (search.ch), OpenStreetMap contributors (address), and opentransportdata.swiss (OJP, when real-time is active). See NOTICE.md.

## 1.0.0 — 2026-07-19

Initial release.

- **Departure boards** — the live Abfahrtstafel of any Swiss public transport station (train, tram, bus, ship, cableway). Search by name when adding the integration, repeatable for more stations. One sensor per station: state = next departure (timestamp), attributes = the full upcoming board plus the reverse-geocoded station address.
- **Connections (from → to)** — a saved route, e.g. a daily commute. One sensor per route with the next connections as attributes (departure/arrival times and platforms, delay, duration, transfers, lines used).
- **Two bundled Lovelace cards**, self-registering with a visual editor:
  - `swiss-transport-card` — a real departure board (symbol · time · countdown · destination · platform · info) with a live date/time bar, Swiss-scheme line badges (S-Bahn white, IC/IR red, tram/bus/ship/cableway in mode colors) and transport-mode icons. The platform column is dropped for bus/tram stops.
  - `swiss-transport-connection-card` — a board for a saved route (departure · countdown · line(s) · arrival · duration/transfers).
  - Both show the current date/time and a type label; both can be toggled off in the editor.
- **Automatic dashboard** — an "ÖV Abfahrten" / "Departures" dashboard is created on first setup, with one card per station/connection added and removed automatically.
- Optional filter by transport type and adjustable number of results, live-editable via the options dialog.
- Localized in German, English, French, and Italian.
- Data from the free public transport.opendata.ch timetable API (search.ch); no account required. Provided as-is, without warranty — see the README disclaimer.
