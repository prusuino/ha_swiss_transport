// When the cards write to the page — run:
//   node tests/frontend/refresh.test.mjs
//
// Home Assistant hands a new `hass` to every card with each state change of any
// entity. A card that rebuilds its <ha-card> then has no height for a moment,
// and the dashboard jumps back to the top (issue #10). So: the <ha-card> is
// made once, and its content is written only when it differs.

import assert from "node:assert/strict";

const defined = {};
class ElementShim {
  attachShadow() {
    const root = { frames: 0, writes: 0, css: 0 };
    let html = "";
    const input = { value: "", tagName: "INPUT" };
    const body = { get innerHTML() { return html; }, set innerHTML(v) { html = v; root.writes += 1; } };
    const style = { set textContent(v) { root.css += 1; } };
    Object.assign(root, {
      querySelector: (sel) => ({ style, "ha-card": body, input })[sel] || null,
      querySelectorAll: () => [],
      replaceChildren(c) { root.child = c; },
      addEventListener() {},
      input,
    });
    Object.defineProperty(root, "innerHTML", { get: () => html, set: () => { root.frames += 1; } });
    return (this.shadowRoot = root);
  }
}
globalThis.HTMLElement = ElementShim;
globalThis.customElements = { define: (name, cls) => (defined[name] = cls) };
globalThis.window = globalThis;
globalThis.setInterval = () => 0;
globalThis.clearInterval = () => {};
globalThis.fetch = async () => ({ ok: true, json: async () => ({}) });
globalThis.document = {
  createElement: (name) => {
    if (defined[name]) return new defined[name]();
    return { set textContent(v) { this.innerHTML = String(v); } };
  },
};
// The clock stands still, or a minute that passes would change the content.
const RealDate = Date;
let now = RealDate.parse("2026-12-30T10:00:05Z");
globalThis.Date = class extends RealDate {
  constructor(...a) { super(...(a.length ? a : [now])); }
  static now() { return now; }
};

await import("../../custom_components/swiss_transport/frontend/swiss-transport-card.js");

const ts = now / 1000 + 600;
const at = "2026-12-30T11:10:05+0100";
const stop = { state: "x", attributes: { station_name: "Stop", departures: [{ line: "1", category: "T", to: "A", departure: at, departure_ts: ts }] } };
const route = { state: "x", attributes: { from_name: "A", to_name: "B", connections: [{ departure: at, departure_ts: ts, legs: [], products: ["S1"] }] } };
const base = {
  "sensor.stop": stop,
  "sensor.route": route,
  "select.mode": { state: "live" },
  "datetime.t": { state: "2026-12-30T10:00:00+00:00" },
};
const hassWith = (extra = {}, more = {}) => ({ language: "de", themes: { darkMode: false }, states: { ...base, ...extra }, ...more });

const CARDS = [
  ["swiss-transport-card", { entity: "sensor.stop" }, "sensor.stop", stop],
  ["swiss-transport-connection-card", { entity: "sensor.route" }, "sensor.route", route],
  ["swiss-transport-multi-stop-card", { entities: ["sensor.stop"] }, "sensor.stop", stop],
  ["swiss-transport-board-card", { entity: "sensor.route" }, "sensor.route", route],
  ["swiss-transport-controls-card", { mode_entity: "select.mode", time_entity: "datetime.t" }, "select.mode", null],
];
for (const [name, config, entity, st] of CARDS) {
  const card = new defined[name]();
  card.setConfig(config);
  card.hass = hassWith();
  await new Promise((r) => setTimeout(r, 0)); // the line colours
  const root = card.shadowRoot.child ? card.shadowRoot.child.shadowRoot : card.shadowRoot;
  assert.equal(root.frames, 1, `${name}: one frame`);
  assert.equal(root.writes, 1, `${name}: written once`);

  // Another entity changes: nothing is written.
  for (let i = 0; i < 5; i++) card.hass = hassWith({ "sensor.other": { state: String(i) } });
  assert.equal(root.writes, 1, `${name}: another entity's change writes nothing`);

  // Its own entity changes: the content is written, the frame stays.
  const changed = st
    ? { ...st, attributes: { ...st.attributes, [st === stop ? "departures" : "connections"]: [] } }
    : { state: "depart" };
  card.hass = hassWith({ [entity]: changed });
  assert.equal(root.writes, 2, `${name}: its own change is shown`);
  card.hass = hassWith({}, { language: "en" });
  assert.equal(root.writes, 3, `${name}: the language is followed`);
  assert.equal(root.frames, 1, `${name}: still the same frame`);
  assert.equal(root.css, 1, `${name}: the style is written once`);
}

// The countdown moves on without any state change (the 30 s timer).
{
  const card = new defined["swiss-transport-card"]();
  card.setConfig({ entity: "sensor.stop" });
  card.hass = hassWith();
  assert.ok(card.shadowRoot.innerHTML.includes("10′"));
  now += 60000;
  card._render();
  assert.ok(card.shadowRoot.innerHTML.includes("9′"));
  // A new config shows with the next hass, though no entity changed.
  const n = card.shadowRoot.writes;
  card.setConfig({ entity: "sensor.stop", title: "Other" });
  card.hass = hassWith();
  assert.equal(card.shadowRoot.writes, n + 1);
  assert.ok(card.shadowRoot.innerHTML.includes("Other"));
}

// The colours of the theme are followed.
{
  const card = new defined["swiss-transport-card"]();
  card.setConfig({ entity: "sensor.stop" });
  card.hass = hassWith();
  let renders = 0;
  const render = card._render.bind(card);
  card._render = () => { renders += 1; render(); };
  card.hass = hassWith({}, { themes: { darkMode: true } });
  assert.equal(renders, 1);
}

// A time the picker shows but that was not taken over goes back.
{
  const card = new defined["swiss-transport-controls-card"]();
  card.setConfig({ mode_entity: "select.mode", time_entity: "datetime.t" });
  card.hass = hassWith();
  card.shadowRoot.input.value = "2030-01-01T00:00";
  card.hass = hassWith();
  assert.match(card.shadowRoot.input.value, /^2026-12-30T/);
}
console.log("refresh: ok");
