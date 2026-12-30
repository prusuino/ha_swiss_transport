// Self-check for the multi-stop card — run:
//   node tests/frontend/multi-stop-card.test.mjs
//
// The card renders in a browser, so this shims the few DOM pieces it touches
// and asserts on the generated markup: the boards of several stops merged and
// ordered by real departure, the stop stripe and legend, the short `entities`
// form, route sensors left out, the default row count, merged disruptions,
// timetable mode, and that the station card's markup did not change.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const defined = {};
class ElementShim {
  attachShadow() {
    // The card writes into a <style> and an <ha-card> that stay in place.
    const style = { textContent: "" };
    const body = { innerHTML: "" };
    this.shadowRoot = {
      querySelector: (sel) => ({ style, "ha-card": body })[sel] || null,
      get innerHTML() { return style.textContent + body.innerHTML; },
      set innerHTML(v) {},
      addEventListener() {},
    };
    return this.shadowRoot;
  }
}
globalThis.HTMLElement = ElementShim;
globalThis.customElements = { define: (name, cls) => (defined[name] = cls) };
globalThis.window = globalThis;
globalThis.setInterval = () => 0;
globalThis.clearInterval = () => {};
const LINE_COLORS = new URL("../../custom_components/swiss_transport/frontend/line-colors.json", import.meta.url);
globalThis.fetch = async (url) => {
  if (String(url).endsWith("line-colors.json")) {
    return { ok: true, json: async () => JSON.parse(readFileSync(LINE_COLORS, "utf8")) };
  }
  throw new Error("no network in tests");
};
globalThis.document = {
  createElement: () => {
    const el = {
      set textContent(v) {
        el.html = String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
      },
      get innerHTML() {
        return el.html;
      },
    };
    return el;
  },
};

await import("../../custom_components/swiss_transport/frontend/swiss-transport-card.js");
const Multi = defined["swiss-transport-multi-stop-card"];
const Station = defined["swiss-transport-card"];
assert.ok(Multi, "the card is defined");
assert.ok(defined["swiss-transport-multi-stop-card-editor"], "the editor is defined");
assert.ok(window.customCards.some((c) => c.type === "swiss-transport-multi-stop-card"), "the card is in the card picker");

const NOW = Date.now();
const dep = (min, to, o = {}) => ({
  line: "6", category: "T", number: "6", operator: "VBZ", to,
  departure: new Date(NOW + min * 60000).toISOString().replace("Z", "+0000"),
  departure_ts: Math.floor((NOW + min * 60000) / 1000),
  delay: 0, platform: null, ...o,
});
const TRAM = [dep(2, "Tram-A"), dep(5, "Tram-B"), dep(9, "Tram-C")];
const BUS = [
  dep(1, "Bus-A", { line: "31", category: "B", number: "31", delay: 3 }), // really leaves at +4
  dep(6, "Bus-B", { line: "31", category: "B", number: "31" }),
];
const states = (extra = {}) => ({
  "sensor.tram": { attributes: { station_name: "Tramstop", departures: TRAM, departure_count: 3, limit: 3 } },
  // The bus stop has only two departures left of the four it may deliver.
  "sensor.bus": { attributes: { station_name: "Busstop", departures: BUS, departure_count: 2, limit: 4 } },
  "sensor.route": { attributes: { connections: [], from_name: "A", to_name: "B" } },
  ...extra,
});
const render = (config, extra) => {
  const card = new Multi();
  card.setConfig({ show_clock: false, entities: ["sensor.tram", "sensor.bus"], rows: 5, ...config });
  card.hass = { language: "de", states: states(extra) };
  return card;
};
const order = (html) => [...html.matchAll(/class="totxt">([^<]*)</g)].map((m) => m[1]);

// Let the card fetch its line colours once.
await (async () => {
  render({});
  await new Promise((r) => setTimeout(r, 0));
})();

// Merged and ordered by real departure: the bus at +1 with 3 min delay
// leaves after the tram at +2.
let html = render({}).shadowRoot.innerHTML;
assert.deepEqual(order(html), ["Tram-A", "Bus-A", "Tram-B", "Bus-B", "Tram-C"]);

// Same real moment: the stop listed first comes first.
{
  const card = render({}, {
    "sensor.bus": { attributes: { station_name: "Busstop", departures: [dep(2, "Bus-same", { category: "B", line: "31" })] } },
  });
  assert.deepEqual(order(card.shadowRoot.innerHTML).slice(0, 2), ["Tram-A", "Bus-same"]);
}

// Every row carries the stripe of its stop: default palette by position.
const stripes = (h) => [...h.matchAll(/class="cell linecell striped" style="box-shadow:inset 4px 0 0 (#[0-9a-f]+);"/g)].map((m) => m[1]);
assert.deepEqual(stripes(html), ["#e65100", "#8e24aa", "#e65100", "#8e24aa", "#e65100"]);
assert.ok(html.includes('class="cell hdr striped"'), "the header cell is indented like the rows");

// Without a title the legend is the title row, with the station names.
assert.ok(html.includes('<div class="legend astitle">'), "legend takes the title row");
assert.ok(html.includes(">Tramstop<") && html.includes(">Busstop<"));
assert.ok(!html.includes('<div class="title">'), "no empty title");

// Object form: own name and colour; a title moves the legend below it.
html = render({
  title: "Zuhause",
  entities: [{ entity: "sensor.tram", name: "Tram", color: "#123456" }, "sensor.bus"],
}).shadowRoot.innerHTML;
assert.ok(html.includes('<div class="title">Zuhause</div>'));
assert.ok(html.includes('<div class="legend">') && html.includes(">Tram<") && html.includes(">Busstop<"));
assert.ok(stripes(html).includes("#123456") && stripes(html).includes("#8e24aa"));

// An invalid colour falls back to the palette; it never reaches a style attribute.
html = render({ entities: [{ entity: "sensor.tram", color: "red;x:y" }, "sensor.bus"] }).shadowRoot.innerHTML;
assert.ok(!html.includes("red;x:y") && stripes(html)[0] === "#e65100");

// A route sensor is left out; the stops after it keep their colour.
html = render({ entities: ["sensor.tram", "sensor.route", "sensor.bus"] }).shadowRoot.innerHTML;
assert.equal(order(html).length, 5);
assert.ok(stripes(html).includes("#00897b"), "the third entry keeps the third colour");

// A stop whose sensor is missing does not break the others.
html = render({ entities: ["sensor.gone", "sensor.bus"], rows: 2 }).shadowRoot.innerHTML;
assert.deepEqual(order(html), ["Bus-A", "Bus-B"]);

// An unavailable stop and one without departures: nothing is known.
{
  const empty = { attributes: { station_name: "Tramstop", departures: [] }, state: "unknown" };
  const down = { attributes: {}, state: "unavailable" };
  assert.ok(render({}, { "sensor.tram": empty, "sensor.bus": down }).shadowRoot.innerHTML.includes("Zurzeit keine Daten"));
  assert.ok(render({}, { "sensor.tram": empty, "sensor.bus": empty }).shadowRoot.innerHTML.includes("Keine Abfahrten"));
}

// No entities: a config error.
assert.throws(() => new Multi().setConfig({ entities: [] }), /entities/);
assert.throws(() => new Multi().setConfig({}), /entities/);

// Rows: by default the largest fetch count of the stops (4 here).
assert.equal(order(render({ rows: undefined }).shadowRoot.innerHTML).length, 4, "max(3, 4) rows");
assert.equal(order(render({ rows: 3 }).shadowRoot.innerHTML).length, 3);
// More rows than any sensor fetches: the hint names the largest count.
html = render({ rows: 9 }).shadowRoot.innerHTML;
assert.ok(html.includes('class="limit-hint"') && html.includes("höchstens 4 Einträge"));
assert.ok(!render({ rows: 3 }).shadowRoot.innerHTML.includes('class="limit-hint"'));
assert.ok(!render({ rows: undefined }).shadowRoot.innerHTML.includes('class="limit-hint"'));

// A stop that delivered all it fetches has more departures after its last
// one, which the card does not know. The list ends there, so that its tail
// does not hold the other stop alone: three trams every 2 minutes and eight
// buses every 5 leave out the buses after the last tram.
{
  const trams = [2, 4, 6].map((m) => dep(m, `Tram+${m}`));
  const buses = [5, 10, 15, 20, 25, 30, 35, 40].map((m) => dep(m, `Bus+${m}`, { category: "B", line: "31", number: "31" }));
  const uneven = {
    "sensor.tram": { attributes: { station_name: "Tramstop", departures: trams, departure_count: 3, limit: 3 } },
    "sensor.bus": { attributes: { station_name: "Busstop", departures: buses, departure_count: 8, limit: 8 } },
  };
  html = render({ rows: undefined }, uneven).shadowRoot.innerHTML;
  assert.deepEqual(order(html), ["Tram+2", "Tram+4", "Bus+5", "Tram+6"]);
  assert.ok(!html.includes('class="limit-hint"'), "no hint while no row count is pinned");
  // Fewer rows than pinned: the hint names the count of the stop that ran out.
  html = render({ rows: 6 }, uneven).shadowRoot.innerHTML;
  assert.equal(order(html).length, 4);
  assert.ok(html.includes('class="limit-hint"') && html.includes("höchstens 3 Einträge"));
  assert.ok(!render({ rows: 4 }, uneven).shadowRoot.innerHTML.includes('class="limit-hint"'));
  // A delayed departure scheduled before that moment stays on the board.
  const late = { ...uneven, "sensor.bus": { attributes: { ...uneven["sensor.bus"].attributes, departures: [dep(5, "Bus-late", { category: "B", delay: 4 }), ...buses.slice(1)] } } };
  assert.deepEqual(order(render({ rows: undefined }, late).shadowRoot.innerHTML), ["Tram+2", "Tram+4", "Tram+6", "Bus-late"]);
}

// Disruptions of all stops, a shared one once.
html = render({ max_alerts: 0 }, {
  "sensor.tram": { attributes: { station_name: "Tramstop", departures: TRAM, alerts: ["Baustelle", "Umleitung"] } },
  "sensor.bus": { attributes: { station_name: "Busstop", departures: BUS, alerts: ["Umleitung", "Ersatzbus"] } },
}).shadowRoot.innerHTML;
assert.equal((html.match(/class="alert"/g) || []).length, 3);

// Stub config: the first two station sensors, no route sensor.
assert.deepEqual(
  Multi.getStubConfig({ states: { ...states(), "sensor.swiss_transport_r": { attributes: { connections: [] } }, "sensor.swiss_transport_a": { attributes: { departures: [] } }, "sensor.swiss_transport_b": { attributes: { departures: [] } } } },
    ["sensor.swiss_transport_r", "sensor.swiss_transport_a", "sensor.swiss_transport_b"]),
  { entities: ["sensor.swiss_transport_a", "sensor.swiss_transport_b"] }
);

// Timetable mode: each stop's board is fetched and merged; a failed stop
// leaves the others on the board.
const api = (min, to, cat, num) => ({
  category: cat, number: num, to, operator: "VBZ",
  stop: { departure: new Date(NOW + min * 60000).toISOString(), departureTimestamp: Math.floor((NOW + min * 60000) / 1000), delay: 0 },
});
const asked = [];
globalThis.fetch = async (url) => {
  const id = new URL(url).searchParams.get("id");
  asked.push(id);
  if (id === "bad") throw new Error("down");
  const board = id === "1" ? [api(10, "TT-Tram-1", "T", "6"), api(30, "TT-Tram-2", "T", "6")] : [api(20, "TT-Bus", "B", "31")];
  return { ok: true, json: async () => ({ stationboard: board }) };
};
{
  const tt = {
    "sensor.tram": { attributes: { station_name: "Tramstop", station_id: "1", departures: TRAM } },
    "sensor.bus": { attributes: { station_name: "Busstop", station_id: "2", departures: BUS } },
    "sensor.down": { attributes: { station_name: "Down", station_id: "bad", departures: [] } },
    "datetime.t": { state: new Date(NOW).toISOString() },
    "select.m": { state: "depart" },
  };
  const card = new Multi();
  card.setConfig({ show_clock: false, entities: ["sensor.tram", "sensor.down", "sensor.bus"], datetime_entity: "datetime.t", mode_entity: "select.m" });
  card.hass = { language: "de", states: tt };
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
  card._render();
  assert.deepEqual(asked.sort(), ["1", "2", "bad"]);
  html = card.shadowRoot.innerHTML;
  assert.deepEqual(order(html), ["TT-Tram-1", "TT-Bus", "TT-Tram-2"]);
  assert.ok(html.includes('class="ttbar"'), "timetable banner");
  // Same query again: no new requests.
  card.hass = { language: "de", states: tt };
  assert.equal(asked.length, 3);
  // The failed stop is asked for again after a minute.
  const realNow = Date.now;
  Date.now = () => realNow() + 61000;
  card.hass = { language: "de", states: tt };
  assert.equal(asked.length, 6);
  Date.now = realNow;
  // Nothing but the failed stop: no data, not "no departures".
  const alone = new Multi();
  alone.setConfig({ show_clock: false, entities: ["sensor.down"], datetime_entity: "datetime.t", mode_entity: "select.m" });
  alone.hass = { language: "de", states: tt };
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(alone.shadowRoot.innerHTML.includes("Zurzeit keine Daten"));
}

// The editor: a colour with transparency is shown by its colour and survives
// a change of another field; a newly picked colour replaces it.
{
  const real = globalThis.document.createElement;
  const made = [];
  globalThis.document.createElement = () => {
    const el = { listeners: {}, addEventListener: (name, fn) => (el.listeners[name] = fn), setAttribute() {} };
    made.push(el);
    return el;
  };
  globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init.detail; } };
  const Editor = defined["swiss-transport-multi-stop-card-editor"];
  const open = (entities) => {
    made.length = 0;
    const editor = new Editor();
    const sent = [];
    editor.appendChild = () => {};
    editor.dispatchEvent = (ev) => sent.push(ev.detail.config);
    editor._hass = { language: "en", states: states() };
    editor.setConfig({ type: "custom:swiss-transport-multi-stop-card", entities });
    const form = made[0];
    const change = (patch) => {
      form.listeners["value-changed"]({ stopPropagation() {}, detail: { value: { ...form.data, ...patch } } });
      return sent[sent.length - 1].entities;
    };
    return { form, change };
  };
  for (const [color, rgb] of [["#2e7d3280", [46, 125, 50]], ["#abc8", [170, 187, 204]], ["#abc", [170, 187, 204]]]) {
    const { form, change } = open([{ entity: "sensor.tram", color }, "sensor.bus"]);
    assert.deepEqual(form.data["color:sensor.tram"], rgb, `${color} shown by its colour`);
    assert.deepEqual(change({ "name:sensor.tram": "Tram" }), [{ entity: "sensor.tram", name: "Tram", color }, "sensor.bus"]);
    assert.deepEqual(change({ "color:sensor.tram": [1, 2, 3] })[0], { entity: "sensor.tram", color: "#010203" });
  }
  // A stop without a colour of its own keeps the short form.
  assert.deepEqual(open(["sensor.tram", "sensor.bus"]).change({}), ["sensor.tram", "sensor.bus"]);
  globalThis.document.createElement = real;
}

// The station card itself is unchanged: no stripe, no legend, own title.
{
  const card = new Station();
  card.setConfig({ entity: "sensor.tram", show_clock: false });
  card.hass = { language: "de", states: states() };
  html = card.shadowRoot.innerHTML;
  assert.ok(!html.includes("striped") && !html.includes("legend"));
  assert.ok(html.includes('<div class="title">Tramstop</div>'));
}

// A narrow card: the board names three column layouts and the card picks one
// by its own width. The occupancy goes first, then the countdown; the
// destination keeps the flexible column in all three.
{
  const occupied = { "sensor.tram": { attributes: { station_name: "Tramstop", departures: [dep(2, "Occ", { occupancy: 2, platform: "3" })], departure_count: 1, limit: 8 } } };
  for (const Card of [Station, Multi]) {
    const card = new Card();
    card.setConfig({ entity: "sensor.tram", entities: ["sensor.tram"], show_clock: false });
    card.hass = { language: "de", states: states(occupied) };
    html = card.shadowRoot.innerHTML;
    const layout = (name) => html.match(new RegExp(`--${name}:([^;]+);`))[1].replace("minmax(0, 1fr)", "flex").split(" ");
    assert.equal(layout("cols").length, 7, "symbol, time, countdown, destination, platform, occupancy, info");
    assert.equal(layout("cols-m").length, 6, "without the occupancy");
    assert.equal(layout("cols-s").length, 5, "without the countdown too");
    for (const name of ["cols", "cols-m", "cols-s"]) assert.equal(layout(name).filter((c) => c === "flex").length, 1);
    assert.ok(html.includes("container-type: inline-size") && html.includes("@container (max-width: 360px)"));
    assert.ok(html.includes('class="cell occ c-occ"') && html.includes('class="cell cd c-in"'));
    assert.ok(html.includes('<span class="h-long">Gleis</span><span class="h-short">Gl.</span>'));
  }
}

console.log("multi-stop card: ok");
