/* swiss-transport-card — a departure board (Abfahrtstafel) for a Swiss
 * Transport station sensor: one row per upcoming departure with a colored
 * line badge, destination, platform, countdown, and delay. Vanilla JS +
 * Shadow DOM, no dependencies. */

const LANG_FALLBACK = "en";

// Column headers, mirroring a real departure board (Zeit · Nach · Gleis ·
// Hinweis; the symbol column is unlabeled).
const HDR_TIME = { de: "Zeit", en: "Time", fr: "Heure", it: "Ora" };
const HDR_IN = { de: "in", en: "in", fr: "dans", it: "tra" };
const HDR_TO = { de: "Nach", en: "To", fr: "Direction", it: "Direzione" };
// Arrival boards: the API returns the journey's origin in the same field, so
// only the column header changes (Nach → Von), mirroring real arrival boards.
const HDR_FROM = { de: "Von", en: "From", fr: "Provenance", it: "Provenienza" };
const HDR_PLATFORM = { de: "Gleis", en: "Platform", fr: "Voie", it: "Binario" };
const HDR_PLATFORM_SHORT = { de: "Gl.", en: "Pl.", fr: "Voie", it: "Bin." };
const HDR_OCC = { de: "Ausl.", en: "Occ.", fr: "Occ.", it: "Occ." };
const HDR_INFO = { de: "Hinweis", en: "Info", fr: "Info", it: "Info" };
const NOW_WORD = { de: "jetzt", en: "now", fr: "maint.", it: "ora" };
const CANCELLED_WORD = { de: "Ausfall", en: "Cancelled", fr: "Supprimé", it: "Soppresso" };
const MORE_ALERTS = { de: "+{n} weitere", en: "+{n} more", fr: "+{n} de plus", it: "+{n} altre" };

// Occupancy: coarse 1 (low) .. 3 (high), shown as a small icon.
const OCC_ICON = { 1: "mdi:account", 2: "mdi:account-multiple", 3: "mdi:account-group" };
const OCC_COLOR = { 1: "#2e7d32", 2: "#f9a825", 3: "#c62828" };
const LATE_FMT = {
  de: "+{n} Min",
  en: "+{n} min",
  fr: "+{n} min",
  it: "+{n} min",
};
const NO_DEP_WORD = {
  de: "Keine Abfahrten",
  en: "No departures",
  fr: "Aucun départ",
  it: "Nessuna partenza",
};
// Small label shown top-right of each card, naming what it is.
const TYPE_DEPARTURES = { de: "Abfahrten", en: "Departures", fr: "Départs", it: "Partenze" };
const TYPE_ARRIVALS = { de: "Ankünfte", en: "Arrivals", fr: "Arrivées", it: "Arrivi" };
const NO_ARR_WORD = { de: "Keine Ankünfte", en: "No arrivals", fr: "Aucune arrivée", it: "Nessun arrivo" };
// Shown instead when the sensor is unavailable or the timetable request failed.
const NO_DATA_WORD = {
  de: "Zurzeit keine Daten",
  en: "No data at the moment",
  fr: "Aucune donnée pour le moment",
  it: "Al momento nessun dato",
};
const TYPE_CONNECTION = { de: "Verbindung", en: "Connection", fr: "Liaison", it: "Collegamento" };

const LOCALE = { de: "de-CH", en: "en-GB", fr: "fr-CH", it: "it-CH" };

/* Current date and time, formatted for the card language. */
function nowParts(lang) {
  const loc = LOCALE[lang] || "de-CH";
  const now = new Date();
  return {
    date: now.toLocaleDateString(loc, { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" }),
    time: now.toLocaleTimeString(loc, { hour: "2-digit", minute: "2-digit" }),
  };
}

/* Shared CSS for the clock bar + header row, used by both cards. */
const HEAD_CSS = `
  .clockbar {
    display: flex; justify-content: space-between; align-items: baseline;
    font-size: 0.8em; color: var(--secondary-text-color);
    padding-bottom: 6px; margin-bottom: 8px;
    border-bottom: 1px solid var(--divider-color, rgba(127,127,127,.2));
  }
  .clockbar .time { font-weight: 600; font-variant-numeric: tabular-nums; }
  .headrow { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .typelabel {
    flex: none; font-size: 0.75em; font-weight: 600; letter-spacing: .03em;
    text-transform: uppercase; color: var(--secondary-text-color);
  }`;

/* Transport mode from the product category, driving the pictogram + color. */
function transportMode(category) {
  const c = (category || "").toUpperCase();
  if (["T", "TRM", "NFT"].includes(c)) return "tram";
  if (["B", "BUS", "NFB", "EXB", "KB"].includes(c)) return "bus";
  if (["BAT", "SHIP"].includes(c)) return "ship";
  if (["GB", "FUN", "PB", "CC", "SL"].includes(c)) return "cableway";
  return "train";
}

const MODE_ICON = {
  train: "/swiss_transport_files/mode-train.svg",
  tram: "/swiss_transport_files/mode-tram.svg",
  bus: "/swiss_transport_files/mode-bus.svg",
  ship: "/swiss_transport_files/mode-ship.svg",
  cableway: "/swiss_transport_files/mode-cableway.svg",
};

const MODE_COLOR = {
  train: "#2b6cb0",
  tram: "#2e7d32",
  bus: "#00558c",
  ship: "#0277bd",
  cableway: "#5a5a5a",
};

/* The classic look (card option `style: classic`): Material Design icons
 * coloured per transport mode and plain mode-coloured badges, as the cards
 * drew them before the SBB pictograms and the operator line colours. */
const MODE_ICON_CLASSIC = {
  train: "mdi:train",
  tram: "mdi:tram",
  bus: "mdi:bus",
  ship: "mdi:ferry",
  cableway: "mdi:gondola",
};
const MODE_COLOR_CLASSIC = { ...MODE_COLOR, cableway: "#6a1b9a" };
function isClassic(config) {
  return !!config && config.style === "classic";
}
const STYLE_LABELS = {
  sbb: { de: "SBB-Piktogramme & Linienfarben", en: "SBB pictograms & line colours", fr: "Pictogrammes CFF & couleurs de lignes", it: "Pittogrammi FFS & colori delle linee" },
  classic: { de: "Klassisch (Material-Symbole, Modusfarben)", en: "Classic (Material icons, mode colours)", fr: "Classique (icônes Material, couleurs par mode)", it: "Classico (icone Material, colori per modalità)" },
};
function styleSelector(lang) {
  return {
    select: {
      mode: "dropdown",
      options: ["sbb", "classic"].map((v) => ({ value: v, label: STYLE_LABELS[v][lang] || STYLE_LABELS[v].en })),
    },
  };
}

// Per-line colors are loaded at runtime from a separate JSON file so they can
// be regenerated independently (see scripts/generate_line_colors.py).
let _lineColorData = null;
let _lineColorFetchStarted = false;
const _lineColorCallbacks = [];
function ensureLineColorData(cb) {
  if (_lineColorData) {
    if (cb) cb();
    return;
  }
  if (cb) _lineColorCallbacks.push(cb);
  if (!_lineColorFetchStarted) {
    _lineColorFetchStarted = true;
    fetch("/swiss_transport_files/line-colors.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        _lineColorData = data || null;
        const cbs = _lineColorCallbacks.splice(0);
        cbs.forEach((fn) => {
          try {
            fn();
          } catch (e) {}
        });
      })
      .catch(() => {
        _lineColorData = null;
        const cbs = _lineColorCallbacks.splice(0);
        cbs.forEach((fn) => {
          try {
            fn();
          } catch (e) {}
        });
      });
  }
}

/* Per-line colors sourced from Traewelling/line-colors (line-colors-CH.csv):
 * real operator line colors for Swiss buses and trams. Keyed by a canonical
 * operator code (derived from the API's operator field) -> { line: {bg, fg,
 * border?} }. */

/* Line-badge product class, following the common Swiss departure-board
 * styling: the S-Bahn gets a white chip with a border and dark text, the
 * InterCity/InterRegio family a red chip with white text, everything else a
 * filled chip in its transport-mode color. */
function productClass(category) {
  const c = (category || "").toUpperCase();
  if (c === "S" || c === "SN") return "sbahn";
  if (["IC", "ICE", "EC", "IR", "IRE", "RE", "R", "PE", "TGV", "RJ", "RJX", "EN", "NJ", "ICN", "VAE"].includes(c)) {
    return "ir";
  }
  return "other";
}

/* Canonical operator code from the API's operator field, so it can be matched
 * against the line-colors tables above. */
function canonicalOperator(op) {
  const raw = String(op || "").trim();
  if (!raw) return null;
  const code = raw.split(/\s+/)[0].toUpperCase();
  if (code.startsWith("TRN")) return "TRN";
  if (code.startsWith("VBZ")) return "VBZ";
  if (code === "VLM") return "VLM";
  if (code === "AB" || code.startsWith("AB-")) return "AB";
  if (code === "AAGL") return "AAGL";
  if (code === "BLT") return "BLT";
  if (code === "BVB") return "BVB";
  if (code === "VBSH" || code.startsWith("VBSH")) return "VBSH";
  if (code === "PAG") return "PAG";
  // Bern S-Bahn operators (line-colors.json carries RBS and BLS trains).
  if (code === "RBS") return "RBS";
  // The API names BLS "BLS-bls" (and its subsidiaries alike).
  if (code === "BLS" || code.startsWith("BLS-")) return "BLS";
  return null;
}

/* Look up a per-line color for a bus/tram departure. Returns
 * { bg, fg, border } or null when no color is known. */
function lineColor(dep, stationName) {
  if (!_lineColorData) return null;
  const op = canonicalOperator(dep && dep.operator);
  const line = String((dep && dep.line) || "").trim();
  if (!op || !line) return null;
  if (op === "PAG") {
    // PostAuto: Jura network uses varied colors, the Basel region is yellow.
    const nm = String(stationName || "").toLowerCase();
    const jura = /del[eé]mont|porrentruy|saignel[eé]gier|moutier|bassecourt|glovelier|tavannes|sonceboz/.test(nm);
    const tbl = jura ? _lineColorData.LINE_COLORS_PAG_MOBIJU : _lineColorData.LINE_COLORS_PAG_TNW;
    return cleanLineColor(ownValue(tbl, line));
  }
  // trains carry the category apart from the number ("S" + "9"),
  // the table keys are the full label ("S9"); buses and tram are keyed by number.
  // The label may be only "S" (option line_label), so the number is tried too.
  const cat = String((dep && dep.category) || "").trim();
  const num = String((dep && dep.number) || "").trim();
  const table = ownValue(_lineColorData.LINE_COLORS, op);
  // Category + number first: a train "9" must not take the colour of a bus "9".
  const hit =
    (cat && num ? ownValue(table, cat + num) : null) ||
    ownValue(table, line) ||
    (cat ? ownValue(table, cat + line) : null);
  const lc = cleanLineColor(hit);
  // Only for the operators added here; the existing bus and tram tables keep their text colour.
  return op === "RBS" || op === "BLS" ? readableOnLight(lc) : lc;
}

/* the table has white text on light backgrounds (BLS S52 yellow);
 * switch such a label to black. */
function readableOnLight(lc) {
  if (!lc || lc.fg.toLowerCase() !== "#ffffff") return lc;
  const lum = hexLuminance(lc.bg);
  return lum != null && lum > 0.6 ? { ...lc, fg: "#000000" } : lc;
}

/* Line numbers and operators come from entity attributes, so lookups only
 * match the table's own keys, and the colours that end up in a style
 * attribute must look like colours. */
function ownValue(table, key) {
  return table && typeof table === "object" && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : null;
}
function safeColor(value) {
  return typeof value === "string" && /^#[0-9a-f]{3,8}$/i.test(value) ? value : null;
}
function cleanLineColor(lc) {
  if (!lc || typeof lc !== "object") return null;
  const bg = safeColor(lc.bg);
  const fg = safeColor(lc.fg);
  return bg && fg ? { bg, fg, border: safeColor(lc.border) } : null;
}

/* Detect dark mode from Home Assistant's own state: the root element gets a
 * "dark" class, and hass.themes.darkMode is set accordingly. */
function isDarkTheme(el) {
  try {
    if (typeof document !== "undefined" && document.documentElement &&
        document.documentElement.classList && document.documentElement.classList.contains("dark")) {
      return true;
    }
  } catch (e) {}
  try {
    if (el && el._hass && el._hass.themes && el._hass.themes.darkMode === true) {
      return true;
    }
  } catch (e) {}
  return false;
}

/* luminance (0..1) of #rgb or #rrggbb, null for anything else. */
function hexLuminance(hex) {
  const h = String(hex || "").trim().replace("#", "");
  if (h.length !== 3 && h.length !== 6) return null;
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const r = parseInt(full.substr(0, 2), 16);
  const g = parseInt(full.substr(2, 2), 16);
  const b = parseInt(full.substr(4, 2), 16);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/* True when a hex color is dark enough to need a light border for contrast. */
function isDarkColor(hex) {
  // Relative luminance (sRGB). Only near-black backgrounds get a light
  // border for contrast; dark (but not black) colors keep their own look.
  const lum = hexLuminance(hex);
  return lum != null && lum < 0.12;
}

// Labels for the "timetable mode" banner shown when a card is following the
// global date/time selection rather than the live board.
const TT_TIMETABLE = { de: "Fahrplan", en: "Timetable", fr: "Horaire", it: "Orario" };
const TT_DEPART = { de: "Abfahrt", en: "Departure", fr: "Départ", it: "Partenza" };
const TT_ARRIVE = { de: "Ankunft", en: "Arrival", fr: "Arrivée", it: "Arrivo" };

const API_BASE = "https://transport.opendata.ch/v1";

/* Selected instant (from a datetime entity's state) → local date/time parts
 * the API expects. Uses the browser's local timezone. */
function fmtSelected(state) {
  const dt = new Date(state);
  if (isNaN(dt.getTime())) return null;
  const p = (n) => String(n).padStart(2, "0");
  const date = `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
  const time = `${p(dt.getHours())}:${p(dt.getMinutes())}`;
  return { date, time, datetime: `${date} ${time}`, dateObj: dt };
}

/* Line label from the API's category and number (mirrors the coordinator's
 * _line_label): bus and tram show the number; a train is named by its
 * category ("S", the default), category and number ("full", "S9") or the
 * number ("number", "9"). A zero-padded number is a run id, so only the
 * category remains. */
const LOCAL_CATEGORIES = ["B", "T", "BUS", "TRM", "NFB", "NFT"];
function lineLabel(category, number, mode) {
  if (LOCAL_CATEGORIES.includes(category) && number) return number;
  const isDigit = /^\d+$/.test(number);
  if (!number || (isDigit && number.startsWith("0"))) return category || number;
  if (mode === "number") return number;
  if (mode !== "full" && isDigit) return category || number;
  return `${category}${number}`;
}

/* Expected occupancy 1 (low) .. 3 (high): the fuller of the two classes, from
 * the API's capacity1st / capacity2nd (mirrors the coordinator). */
function capacityLevel(entry) {
  const levels = [entry.capacity1st, entry.capacity2nd].filter(
    (n) => Number.isInteger(n) && n >= 1 && n <= 3
  );
  return levels.length ? Math.max(...levels) : null;
}

/* Flatten one stationboard entry (mirrors the coordinator's _parse_departure).
 * The API keeps the board time in the departure fields for both departure and
 * arrival boards (arrival timestamps come back null), so we always read those;
 * `type=arrival` already selects the right set of trains. */
function parseBoardEntry(entry, labelMode) {
  const stop = entry.stop || {};
  const ts = stop.departureTimestamp;
  if (!ts) return null;
  const category = (entry.category || "").trim();
  const number = (entry.number || "").trim();
  const line = lineLabel(category, number, labelMode) || "?";
  const [platform, platformChanged] = effectivePlatform(stop);
  const dep = {
    line,
    category,
    number,
    to: entry.to,
    operator: entry.operator,
    departure: stop.departure,
    departure_ts: parseInt(ts, 10),
    delay: typeof stop.delay === "number" ? stop.delay : null,
    platform,
    platform_changed: platformChanged,
    cancelled: entry.cancelled === true,
  };
  const occupancy = capacityLevel(entry);
  if (occupancy !== null) dep.occupancy = occupancy;
  return dep;
}

function durationToMinutes(value) {
  try {
    const [d, rest] = String(value).split("d");
    const [h, m] = rest.split(":");
    return parseInt(d, 10) * 1440 + parseInt(h, 10) * 60 + parseInt(m, 10);
  } catch (e) {
    return null;
  }
}

/* The platform of a departure or an arrival, and whether the forecast
   names another one than the timetable (platform change). */
function effectivePlatform(stop) {
  const planned = (stop || {}).platform;
  const forecast = ((stop || {}).prognosis || {}).platform;
  return forecast && forecast !== planned ? [forecast, true] : [planned, false];
}

/* Mirrors the coordinator's _parse_connection (incl. legs/changes). */
function parseConnectionEntry(con, labelMode) {
  const frm = con.from || {};
  const to = con.to || {};
  if (!frm.departureTimestamp) return null;
  const legs = [];
  for (const sec of con.sections || []) {
    const j = sec.journey;
    if (!j) continue;
    const cat = (j.category || "").trim();
    const num = (j.number || "").trim();
    const line = lineLabel(cat, num, labelMode);
    const sd = sec.departure || {};
    const sa = sec.arrival || {};
    const [fromPlatform, fromChanged] = effectivePlatform(sd);
    const [toPlatform, toChanged] = effectivePlatform(sa);
    const leg = {
      line,
      category: cat,
      number: num,
      operator: j.operator,
      from_name: (sd.station || {}).name,
      from_platform: fromPlatform,
      to_name: (sa.station || {}).name,
      to_platform: toPlatform,
    };
    if (fromChanged) leg.from_platform_changed = true;
    if (toChanged) leg.to_platform_changed = true;
    legs.push(leg);
  }
  const changes = [];
  for (let i = 0; i < legs.length - 1; i++) {
    const change = {
      station: legs[i].to_name,
      arr_platform: legs[i].to_platform,
      dep_platform: legs[i + 1].from_platform,
    };
    if (legs[i + 1].from_platform_changed) change.dep_platform_changed = true;
    changes.push(change);
  }
  const [depPlatform, platformChanged] = effectivePlatform(frm);
  return {
    departure: frm.departure,
    departure_ts: parseInt(frm.departureTimestamp, 10),
    dep_platform: depPlatform,
    dep_platform_planned: platformChanged ? frm.platform : null,
    platform_changed: platformChanged,
    delay: typeof frm.delay === "number" ? frm.delay : null,
    arrival: to.arrival,
    arrival_ts: to.arrivalTimestamp ? parseInt(to.arrivalTimestamp, 10) : null,
    arr_platform: effectivePlatform(to)[0],
    duration_min: durationToMinutes(con.duration),
    transfers: con.transfers,
    products: con.products || [],
    legs, // the board options need the legs in timetable mode, too
    changes,
  };
}

/* The body of an answer. A refused request (HTTP 429 when asked too often)
 * can carry a body as well, which would read as an empty timetable. */
async function readAnswer(resp) {
  if (resp.ok) return resp.json();
  const err = new Error(`HTTP ${resp.status}`);
  err.status = resp.status;
  throw err;
}

/* Whether a card has to ask for the timetable of `sig` now: it has not yet,
 * or the last request failed and its waiting time is over. */
function claimFetch(card, sig) {
  if (sig === card._sig && !(Date.now() >= card._retryAt)) return false;
  card._sig = sig;
  card._retryAt = Infinity;
  return true;
}

/* When a failed request may be repeated: after a minute, or, when the
 * service throttles, after half an hour like the integration itself. */
function retryTime(err) {
  return Date.now() + (err && err.status === 429 ? 1800000 : 60000);
}

/* A sensor without data: missing or unavailable. "unknown" is a board that
 * was read and holds no departure. */
function isDown(st) {
  return !st || st.state === "unavailable";
}

async function fetchBoard(stationId, limit, datetime, arrival, labelMode) {
  // showCancelled keeps cancelled journeys on the board, marked as such.
  const p = new URLSearchParams({ id: stationId, limit: String(limit), showCancelled: "1" });
  if (datetime) p.set("datetime", datetime);
  if (arrival) p.set("type", "arrival");
  const resp = await fetch(`${API_BASE}/stationboard?${p.toString()}`);
  const data = await readAnswer(resp);
  return (data.stationboard || [])
    .map((e) => parseBoardEntry(e, labelMode))
    .filter((x) => x)
    .sort((a, b) => a.departure_ts - b.departure_ts);
}

async function fetchConnections(fromId, toId, limit, date, time, isArrival, labelMode) {
  const p = new URLSearchParams({ from: fromId, to: toId, limit: String(limit) });
  if (date) p.set("date", date);
  if (time) p.set("time", time);
  if (isArrival) p.set("isArrivalTime", "1");
  const resp = await fetch(`${API_BASE}/connections?${p.toString()}`);
  const data = await readAnswer(resp);
  return (data.connections || [])
    .map((con) => parseConnectionEntry(con, labelMode))
    .filter((x) => x)
    .sort((a, b) => a.departure_ts - b.departure_ts);
}

/* Timetable-mode banner ("Fahrplan: Di 21.07. 08:00 · Abfahrt"). */
function timetableBanner(sel, mode, lang, escape) {
  const loc = LOCALE[lang] || "de-CH";
  const when = sel.dateObj.toLocaleString(loc, {
    weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
  const kind = mode === "arrive" ? TT_ARRIVE[lang] || TT_ARRIVE.en : TT_DEPART[lang] || TT_DEPART.en;
  return `<div class="ttbar"><ha-icon icon="mdi:clock-outline"></ha-icon><span>${
    TT_TIMETABLE[lang] || TT_TIMETABLE.en
  }: ${escape(when)} · ${escape(kind)}</span></div>`;
}

/* A card-level rows limit above what the sensor fetches silently shows
 * fewer rows than asked for. Explain where the count really comes from:
 * the integration's Configure dialog, not the card. */
const LIMIT_HINT = {
  de: "Der Sensor liefert höchstens {n} Einträge — mehr zeigt die Karte nicht an. Erhöhe die Anzahl im Konfigurationsdialog der Integration, um mehr zu sehen.",
  en: "The sensor fetches at most {n} entries — the card cannot show more. Raise the count in the integration's Configure dialog to see more.",
  fr: "Le capteur fournit au maximum {n} entrées — la carte ne peut pas en afficher davantage. Augmentez le nombre dans la boîte de configuration de l'intégration.",
  it: "Il sensore fornisce al massimo {n} elementi — la scheda non può mostrarne di più. Aumenta il numero nella finestra di configurazione dell'integrazione.",
};

/* The number of entries the integration is configured to fetch: the
 * sensor's `limit` attribute (1.5.0+). Older sensors only carry the count
 * delivered in the last refresh, which is used as the fallback. */
function fetchLimit(st, countAttr) {
  const attrs = (st && st.attributes) || {};
  const limit = parseInt(attrs.limit, 10);
  if (Number.isFinite(limit) && limit > 0) return limit;
  const count = parseInt(attrs[countAttr], 10);
  return Number.isFinite(count) && count > 0 ? count : NaN;
}

/* The hint text, or "" when the pinned rows limit fits within what the
 * sensor fetches (or nothing is pinned). */
function limitHintText(hass, config, countAttr, lang) {
  const n = parseInt(config.rows, 10);
  if (!Number.isFinite(n) || n <= 0) return "";
  const st = hass && hass.states[config.entity];
  const fetched = fetchLimit(st, countAttr);
  if (!Number.isFinite(fetched) || fetched <= 0 || n <= fetched) return "";
  return (LIMIT_HINT[lang] || LIMIT_HINT.en).replace("{n}", fetched);
}

/* Writes a card's content. The <ha-card> stays in place and only what is in
 * it is replaced, and only when it differs: a new <ha-card> has no height
 * until it has rendered itself, the page would be shorter for that moment and
 * the browser would lose its scroll position. Returns whether anything was
 * replaced. */
function paint(card, css, html) {
  if (!card._frame) {
    card._root.innerHTML = "<style></style><ha-card></ha-card>";
    card._frame = { style: card._root.querySelector("style"), body: card._root.querySelector("ha-card") };
  }
  const frame = card._frame;
  if (frame.css !== css) {
    frame.style.textContent = css;
    frame.css = css;
  }
  if (frame.html === html) return false;
  frame.body.innerHTML = html;
  frame.html = html;
  return true;
}

/* Home Assistant hands over a new `hass` with every state change of any
 * entity. Whether one of these entities, the language or the theme is
 * another one than at the last call. */
function inputsChanged(card, entityIds) {
  const hass = card._hass;
  const now = [hass.language, isDarkTheme(card), ...entityIds.map((id) => id && hass.states[id])];
  const before = card._inputs;
  card._inputs = now;
  return !before || before.length !== now.length || now.some((v, i) => v !== before[i]);
}

class SwissTransportCard extends HTMLElement {
  setConfig(config) {
    if (!config.entity) {
      throw new Error("swiss-transport-card: 'entity' is required");
    }
    this._config = config;
    this._inputs = null; // the next hass renders
    if (!this._root) this._root = this.attachShadow({ mode: "open" });
  }

  set hass(hass) {
    this._hass = hass;
    this._maybeFetch();
    if (!_lineColorData && !this._lcPending) {
      this._lcPending = true;
      ensureLineColorData(() => {
        this._lcPending = false;
        this._render();
      });
    }
    if (inputsChanged(this, this._entityIds())) this._render();
  }

  /* The entities the content comes from. */
  _entityIds() {
    return [this._config.entity, this._config.mode_entity, this._config.datetime_entity];
  }

  connectedCallback() {
    // Keep the clock and countdown fresh even when no state changes arrive.
    this._timer = setInterval(() => this._render(), 30000);
    this._render();
  }

  _mode() {
    const e = this._config.mode_entity && this._hass && this._hass.states[this._config.mode_entity];
    return (e && e.state) || "live";
  }

  _selTime() {
    const e = this._config.datetime_entity && this._hass && this._hass.states[this._config.datetime_entity];
    if (!e || ["unknown", "unavailable", ""].includes(e.state)) return null;
    return fmtSelected(e.state);
  }

  // Fetch the timetable for the selected moment when not in live mode. Keyed so
  // it only re-fetches when the query actually changes.
  _maybeFetch() {
    const mode = this._mode();
    const sel = this._selTime();
    if (mode === "live" || !sel) {
      this._sig = null;
      this._fetched = null;
      return;
    }
    const st = this._hass.states[this._config.entity];
    const stationId = st && st.attributes && st.attributes.station_id;
    if (!stationId) return;
    const arrival = mode === "arrive";
    const labelMode = st.attributes.line_label;
    const sig = `${stationId}|${sel.datetime}|${arrival}|${this._maxRows()}|${labelMode}`;
    if (!claimFetch(this, sig)) return;
    fetchBoard(stationId, this._maxRows(), sel.datetime, arrival, labelMode)
      .then((list) => {
        if (this._sig === sig) {
          this._fetched = list;
          this._failed = false;
          this._render();
        }
      })
      .catch((err) => {
        if (this._sig === sig) {
          this._fetched = [];
          this._failed = true;
          this._retryAt = retryTime(err);
          this._render();
        }
      });
  }

  disconnectedCallback() {
    if (this._timer) clearInterval(this._timer);
  }

  static getConfigElement() {
    return document.createElement("swiss-transport-card-editor");
  }

  static getStubConfig(hass, entities) {
    const e = (entities || []).find((x) => x.startsWith("sensor.swiss_transport_"));
    return { entity: e || "" };
  }

  getCardSize() {
    const deps = this._departures();
    return 1 + Math.min(deps.length || 3, this._maxRows());
  }

  // Full width by default and resizeable in the sections view — without
  // getGridOptions the grid offers no resize handle.
  getGridOptions() {
    return { columns: "full", rows: "auto", min_columns: 4 };
  }

  _lang() {
    const l = ((this._hass && this._hass.language) || LANG_FALLBACK).split("-")[0];
    return ["de", "en", "fr", "it"].includes(l) ? l : LANG_FALLBACK;
  }

  _maxRows() {
    const n = parseInt(this._config.rows, 10);
    if (Number.isFinite(n) && n > 0) return n;
    // No card-level limit: follow the number of departures the integration
    // was configured to fetch (departure_count attribute).
    const st = this._hass && this._hass.states[this._config.entity];
    const count = fetchLimit(st, "departure_count");
    return Number.isFinite(count) && count > 0 ? count : 8;
  }

  _departures() {
    // In timetable mode show the client-fetched board; otherwise the live one.
    if (this._mode() !== "live" && this._selTime() && Array.isArray(this._fetched)) {
      return this._fetched;
    }
    const st = this._hass && this._hass.states[this._config.entity];
    const deps = st && st.attributes && st.attributes.departures;
    return Array.isArray(deps) ? deps : [];
  }

  /* Whether an empty board means that nothing is known, not that nothing leaves. */
  _noData(ttMode) {
    return ttMode && Array.isArray(this._fetched) ? !!this._failed : this._sensorDown();
  }

  _sensorDown() {
    return isDown(this._hass.states[this._config.entity]);
  }

  /* Title and address line of the card head. */
  _headInfo(st) {
    const title =
      this._config.title ||
      (st && st.attributes && st.attributes.station_name) ||
      (st && st.attributes && st.attributes.friendly_name) ||
      "";
    const address = (st && st.attributes && st.attributes.address) || "";
    return { title, address };
  }

  /* Disruption messages; live-only, in timetable mode the card fetches
   * its own data and has none. */
  _alertsList(ttMode) {
    const st = this._hass.states[this._config.entity];
    const attrs = (st && st.attributes) || {};
    return !ttMode && Array.isArray(attrs.alerts) ? attrs.alerts : [];
  }

  /* Live-only: in timetable mode the card fetches its own data, so the
   * sensor's fetch count does not cap the board there. */
  _limitHint(ttMode, lang) {
    return ttMode ? "" : limitHintText(this._hass, this._config, "departure_count", lang);
  }

  /* A colour for a stripe at the row's left edge, or null for none. */
  _rowStripe(d) {
    return null;
  }

  /* The title in the head row. */
  _titleHtml(title, lang) {
    return `<div class="title">${this._escape(title)}</div>`;
  }

  /* Extra markup below the title row (the stop legend of the multi-stop card). */
  _legendHtml(lang) {
    return "";
  }

  /* Extra style rules of a subclass. */
  _extraCss() {
    return "";
  }

  _render() {
    if (!this._hass || !this._config) return;
    const lang = this._lang();
    const st = this._hass.states[this._config.entity];
    const { title, address } = this._headInfo(st);
    const now = nowParts(lang);
    const deps = this._departures().slice(0, this._maxRows());
    const nowMs = Date.now();
    // Hide the platform column entirely when not a single departure has one
    // (bus/tram stops). The destination column flexes to fill the card, so
    // nothing overflows regardless.
    const anyPlatform = deps.some((d) => d.platform);
    // Occupancy column only appears when the source forecasts the occupancy
    // of at least one departure.
    const anyOcc =
      this._config.show_occupancy !== false &&
      deps.some((d) => Number.isFinite(d.occupancy) && d.occupancy > 0);
    // minmax(0, 1fr) lets the destination shrink (with ellipsis) so the board
    // never overflows the card at any width/zoom.
    // Three layouts by the width of the card (chosen by container queries):
    // all columns, without the occupancy, and without the countdown too, so
    // that the destination keeps room on a narrow card.
    const layout = (occ, countdown) =>
      ["auto", "auto", ...(countdown ? ["auto"] : []), "minmax(0, 1fr)", ...(anyPlatform ? ["auto"] : []), ...(occ ? ["auto"] : []), "auto"].join(" ");
    const cols = `--cols:${layout(anyOcc, true)};--cols-m:${layout(false, true)};--cols-s:${layout(false, false)};`;

    // In arrival view the direction column shows where the service comes from.
    const arrView = this._mode() === "arrive" && !!this._selTime();
    const hdrDir = arrView ? HDR_FROM[lang] || HDR_FROM.en : HDR_TO[lang] || HDR_TO.en;
    const anyStripe = deps.some((d) => safeColor(this._rowStripe(d)));
    const header = `
      <div class="cell hdr${anyStripe ? " striped" : ""}"></div>
      <div class="cell hdr">${HDR_TIME[lang] || HDR_TIME.en}</div>
      <div class="cell hdr c-in">${HDR_IN[lang] || HDR_IN.en}</div>
      <div class="cell hdr">${hdrDir}</div>
      ${anyPlatform ? `<div class="cell hdr"><span class="h-long">${HDR_PLATFORM[lang] || HDR_PLATFORM.en}</span><span class="h-short">${HDR_PLATFORM_SHORT[lang] || HDR_PLATFORM_SHORT.en}</span></div>` : ""}
      ${anyOcc ? `<div class="cell hdr occ c-occ">${HDR_OCC[lang] || HDR_OCC.en}</div>` : ""}
      <div class="cell hdr">${HDR_INFO[lang] || HDR_INFO.en}</div>`;

    const darkMode = isDarkTheme(this);
    const classic = isClassic(this._config);
    const rows = deps
      .map((d) => {
        const m = transportMode(d.category);
        const pcls = productClass(d.category);
        // Train line reads "IR 55" / "S 15"; bus/tram badge is just the line.
        // Run ids come back as zero-padded strings (e.g. "000904") for some
        // IC/EC/IR services, so strip leading zeros for a readable badge.
        const trainNum = /^\d+$/.test(String(d.number || ""))
          ? String(parseInt(d.number, 10))
          : String(d.number || "").trim();
        const badgeText =
          m === "train" && d.category && d.number
            ? `${d.category} ${trainNum}`
            : d.line || d.category || "?";
        // Per-line colors for buses/trams from line-colors (when known).
        // trains too (RBS, BLS); lineColor() returns null for operators without a table.
        const stationName = d._station || (st && st.attributes && st.attributes.station_name) || title || "";
        const lc = !classic ? lineColor(d, stationName) : null;
        const badgeStyle = classic
          ? (pcls === "other" ? `background:${MODE_COLOR_CLASSIC[m]};color:#fff;` : "")
          : lc
          ? `background:${lc.bg};color:${lc.fg};${
              lc.border
                ? `border:1.5px solid ${lc.border};`
                : isDarkColor(lc.bg) && darkMode
                  ? "border:1.5px solid rgba(255,255,255,0.55);"
                  : ""
            }`
          : (m === "bus" || m === "tram"
              ? "background:#fff;color:#000;border:1.5px solid #b0b0b0;"
              : (pcls === "other" ? `background:${MODE_COLOR[m]};color:#fff;` : ""));
        const cancelled = !!d.cancelled;
        const delay = Number.isFinite(d.delay) ? d.delay : null;
        const timeStr = d.departure ? String(d.departure).substr(11, 5) : "";
        // Countdown to the real (delay-adjusted) departure.
        const depMs = (d.departure_ts || 0) * 1000 + (delay ? delay * 60000 : 0);
        const minsLeft = Math.round((depMs - nowMs) / 60000);
        const countdown = cancelled
          ? ""
          : minsLeft <= 0
            ? (NOW_WORD[lang] || NOW_WORD.en)
            : `${minsLeft}′`;
        // Hint column: cancellation takes precedence, then a delay. Both are
        // controlled text, safe as HTML. Station-wide disruptions are shown in
        // the banner above rather than marking every row.
        let hintHtml = "";
        if (cancelled) {
          hintHtml = `<span class="cxl">${CANCELLED_WORD[lang] || CANCELLED_WORD.en}</span>`;
        } else if (delay && delay > 0) {
          hintHtml = this._escape((LATE_FMT[lang] || LATE_FMT.en).replace("{n}", delay));
        }
        const occCell = anyOcc
          ? `<div class="cell occ c-occ">${
              Number.isFinite(d.occupancy) && d.occupancy > 0
                ? `<ha-icon icon="${OCC_ICON[d.occupancy]}" style="color:${OCC_COLOR[d.occupancy]};--mdc-icon-size:20px;"></ha-icon>`
                : ""
            }</div>`
          : "";
        const stripe = safeColor(this._rowStripe(d));
        return `
          <div class="cell linecell${stripe ? " striped" : ""}"${stripe ? ` style="box-shadow:inset 4px 0 0 ${stripe};"` : ""}>
            ${classic
              ? `<ha-icon class="mode" icon="${MODE_ICON_CLASSIC[m]}" style="color:${MODE_COLOR_CLASSIC[m]};"></ha-icon>`
              : `<img class="mode mode-img" src="${MODE_ICON[m]}" alt="" />`}
            <div class="badge ${pcls}" style="${badgeStyle}">${this._escape(badgeText)}</div>
          </div>
          <div class="cell zeit${cancelled ? " cancelled" : ""}">${this._escape(timeStr)}</div>
          <div class="cell cd c-in">${this._escape(countdown)}</div>
          <div class="cell to"><span class="totxt">${this._escape(d.to || "")}</span></div>
          ${anyPlatform ? `<div class="cell platform${d.platform_changed ? " chg" : ""}">${this._escape(d.platform || "")}</div>` : ""}
          ${occCell}
          <div class="cell hint">${hintHtml}</div>`;
      })
      .join("");

    // Station-wide disruption messages (OJP only), shown as a banner above the
    // board. Toggleable via the visual editor.
    // Timetable mode: card is following the global date/time selection.
    const selTime = this._selTime();
    const ttMode = this._mode() !== "live" && selTime;
    const arrivalView = ttMode && this._mode() === "arrive";
    const ttHtml = ttMode ? timetableBanner(selTime, this._mode(), lang, (s) => this._escape(s)) : "";
    const limitHint = this._limitHint(ttMode, lang);
    const typeLabel = arrivalView ? TYPE_ARRIVALS : TYPE_DEPARTURES;
    const emptyWord = this._noData(ttMode) ? NO_DATA_WORD : arrivalView ? NO_ARR_WORD : NO_DEP_WORD;

    const alerts = this._alertsList(ttMode);
    // How many disruption messages to show; 0 (or negative) means all.
    const maxAlertsCfg = parseInt(this._config.max_alerts, 10);
    const maxAlerts = Number.isFinite(maxAlertsCfg) ? maxAlertsCfg : 3;
    const alertsShown = maxAlerts <= 0 ? alerts : alerts.slice(0, maxAlerts);
    const alertsMore = alerts.length - alertsShown.length;
    const alertsHtml =
      this._config.show_alerts !== false && alerts.length
        ? `<div class="alerts">${alertsShown
            .map((a) => `<div class="alert"><ha-icon icon="mdi:alert"></ha-icon><span>${this._escape(a)}</span></div>`)
            .join("")}${
            alertsMore > 0
              ? `<div class="alert-more">${this._escape((MORE_ALERTS[lang] || MORE_ALERTS.en).replace("{n}", alertsMore))}</div>`
              : ""
          }</div>`
        : "";

    paint(this, `
        .wrap { padding: 10px 14px 12px; }
        ${HEAD_CSS}
        .title {
          font-size: 1.15em; font-weight: 500;
          color: var(--primary-text-color);
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        }
        .addr {
          font-size: 0.85em; color: var(--secondary-text-color);
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        }
        .head { margin-bottom: 8px; }
        .board {
          display: grid;
          /* Real-board column order: symbol · Zeit · in · Nach · Gleis ·
           * Hinweis. The destination flexes (1fr) so the card never overflows;
           * the column layouts are set inline as --cols, --cols-m and
           * --cols-s (the Gleis column is dropped for bus/tram stops). */
          grid-template-columns: var(--cols);
          column-gap: 12px; align-items: center;
        }
        ha-card { container-type: inline-size; }
        .h-short { display: none; }
        /* A narrow card drops the occupancy first, then the countdown. */
        @container (max-width: 440px) {
          .board { grid-template-columns: var(--cols-m); column-gap: 8px; }
          .cell.c-occ, .h-long { display: none; }
          .h-short { display: inline; }
        }
        @container (max-width: 360px) {
          .board { grid-template-columns: var(--cols-s); }
          .cell.c-in { display: none; }
          .wrap { padding: 10px 10px 12px; }
        }
        .cell {
          display: flex; align-items: center; min-height: 34px;
          padding: 4px 0;
          border-top: 1px solid var(--divider-color, rgba(127,127,127,.2));
          font-size: 1em; color: var(--primary-text-color); white-space: nowrap;
        }
        .hdr {
          min-height: 0; border-top: none; padding: 0 0 4px;
          font-size: 0.8em; font-weight: 600; color: var(--secondary-text-color);
        }
        .linecell { gap: 6px; }${this._extraCss()}
        .mode { --mdc-icon-size: 22px; flex: none; }
        .mode-img { height: 22px; width: auto; }
        .badge {
          font-weight: 700; font-size: 0.85em;
          box-sizing: border-box; min-width: 22px; text-align: center; padding: 2px 7px; border-radius: 4px;
          white-space: nowrap; margin: 0 auto;
        }
        .badge.sbahn { background: #fff; color: #000; border: 1.5px solid #b0b0b0; }
        .badge.ir { background: #eb0000; color: #fff; font-style: italic; }
        .zeit { font-weight: 600; }
        .cd { color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
        .to { min-width: 0; overflow: hidden; }
        .totxt { max-width: 168px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .platform { font-weight: 700; }
        .platform.chg { color: var(--warning-color, #f9a825); }
        .occ { justify-content: center; }
        .hint { color: var(--error-color, #c62828); font-weight: 600; font-size: 0.9em; }
        .hint .cxl { color: var(--error-color, #c62828); font-weight: 700; }
        .zeit.cancelled { text-decoration: line-through; color: var(--secondary-text-color); font-weight: 500; }
        .alerts { display: flex; flex-direction: column; gap: 4px; margin: 2px 0 10px; }
        .alert {
          display: flex; gap: 6px; align-items: flex-start; white-space: normal;
          font-size: 0.85em; color: var(--primary-text-color);
          background: rgba(249, 168, 37, 0.12);
          border-left: 3px solid var(--warning-color, #f9a825);
          padding: 5px 8px; border-radius: 4px;
        }
        .alert ha-icon { --mdc-icon-size: 18px; color: var(--warning-color, #f9a825); flex: none; }
        .alert-more { font-size: 0.8em; color: var(--secondary-text-color); padding: 0 8px; }
        .ttbar {
          display: flex; gap: 6px; align-items: center; margin: 2px 0 10px;
          font-size: 0.85em; font-weight: 600; color: var(--primary-text-color);
          background: rgba(41, 121, 255, 0.12);
          border-left: 3px solid var(--info-color, #2979ff);
          padding: 5px 8px; border-radius: 4px;
        }
        .ttbar ha-icon { --mdc-icon-size: 18px; color: var(--info-color, #2979ff); flex: none; }
        .empty { padding: 14px 0; color: var(--secondary-text-color); text-align: center; }
        .limit-hint { padding: 8px 0 2px; font-size: 0.8em; color: var(--secondary-text-color); text-align: center; }
      `, `
        <div class="wrap">
          ${this._config.show_clock === false ? "" : `<div class="clockbar">
            <span class="date">${this._escape(now.date)}</span>
            <span class="time">${this._escape(now.time)}</span>
          </div>`}
          <div class="head">
            <div class="headrow">
              ${this._titleHtml(title, lang)}
              ${this._config.show_type === false ? "" : `<div class="typelabel">${typeLabel[lang] || typeLabel.en}</div>`}
            </div>
            ${address ? `<div class="addr">${this._escape(address)}</div>` : ""}${this._legendHtml(lang)}
          </div>
          ${ttHtml}
          ${alertsHtml}
          ${rows ? `<div class="board" style="${cols}">${header}${rows}</div>` : `<div class="empty">${emptyWord[lang] || emptyWord.en}</div>`}
          ${limitHint ? `<div class="limit-hint">${this._escape(limitHint)}</div>` : ""}
        </div>
      `);
  }

  _escape(s) {
    const div = document.createElement("div");
    div.textContent = s == null ? "" : String(s);
    return div.innerHTML;
  }
}

customElements.define("swiss-transport-card", SwissTransportCard);

const EDITOR_LABELS = {
  entity: { de: "Sensor", en: "Sensor", fr: "Capteur", it: "Sensore" },
  title: { de: "Titel (optional)", en: "Title (optional)", fr: "Titre (optionnel)", it: "Titolo (opzionale)" },
  style: { de: "Darstellung", en: "Style", fr: "Style", it: "Stile" },
  rows: { de: "Maximale Zeilen", en: "Max rows", fr: "Lignes max.", it: "Righe max." },
  show_clock: { de: "Datum & Uhrzeit anzeigen", en: "Show date & time", fr: "Afficher date & heure", it: "Mostra data e ora" },
  show_type: { de: "Typ-Label anzeigen", en: "Show type label", fr: "Afficher le libellé de type", it: "Mostra etichetta tipo" },
  show_occupancy: { de: "Auslastung anzeigen", en: "Show occupancy", fr: "Afficher l'occupation", it: "Mostra occupazione" },
  show_alerts: { de: "Störungsmeldungen anzeigen", en: "Show disruptions", fr: "Afficher les perturbations", it: "Mostra perturbazioni" },
  max_alerts: { de: "Max. Störungsmeldungen (0 = alle)", en: "Max disruptions (0 = all)", fr: "Perturbations max. (0 = toutes)", it: "Perturbazioni max. (0 = tutte)" },
  show_changes: { de: "Umsteigepunkte anzeigen", en: "Show transfers", fr: "Afficher les changements", it: "Mostra cambi" },
  datetime_entity: { de: "Datum/Zeit-Entität (optional)", en: "Date/time entity (optional)", fr: "Entité date/heure (opt.)", it: "Entità data/ora (opz.)" },
  mode_entity: { de: "Modus-Entität (optional)", en: "Mode entity (optional)", fr: "Entité mode (opt.)", it: "Entità modalità (opz.)" },
  // board options of the connection card
  from: { de: "Nur ab Haltestelle (Namensanfang)", en: "Only from stop (name prefix)", fr: "Seulement depuis l'arrêt (début du nom)", it: "Solo dalla fermata (inizio nome)" },
  hide_departed: { de: "Abgefahrene ausblenden", en: "Hide departed", fr: "Masquer les départs passés", it: "Nascondi partiti" },
  group_by_mode: { de: "Nach Verkehrsmittel gruppieren", en: "Group by mode", fr: "Grouper par mode", it: "Raggruppa per mezzo" },
  show_arrival: { de: "Ankunft & Dauer anzeigen", en: "Show arrival & duration", fr: "Afficher arrivée & durée", it: "Mostra arrivo e durata" },
  stale_threshold: { de: "Veraltet nach (Sekunden, 0 = aus)", en: "Stale after (seconds, 0 = off)", fr: "Périmé après (secondes, 0 = off)", it: "Obsoleto dopo (secondi, 0 = off)" },
  // multi-stop card
  entities: { de: "Haltestellen", en: "Stops", fr: "Arrêts", it: "Fermate" },
  stop_name: { de: "Name in der Legende (optional)", en: "Name in the legend (optional)", fr: "Nom dans la légende (optionnel)", it: "Nome nella legenda (opzionale)" },
  stop_color: { de: "Farbe", en: "Colour", fr: "Couleur", it: "Colore" },
};

/* The options the station board and the multi-stop board share: the form
 * fields, their values for the form, and the clean-up that keeps a saved
 * config to what differs from the defaults. */
function boardOptionSchema(lang) {
  return [
    { name: "title", selector: { text: {} } },
    { name: "style", selector: styleSelector(lang) },
    { name: "rows", selector: { number: { min: 1, max: 20, mode: "box" } } },
    { name: "show_clock", selector: { boolean: {} } },
    { name: "show_type", selector: { boolean: {} } },
    { name: "show_occupancy", selector: { boolean: {} } },
    { name: "show_alerts", selector: { boolean: {} } },
    { name: "max_alerts", selector: { number: { min: 0, max: 20, mode: "box" } } },
    { name: "datetime_entity", selector: { entity: { domain: "datetime" } } },
    { name: "mode_entity", selector: { entity: { domain: "select" } } },
  ];
}

function boardOptionData(config, autoRows) {
  return {
    title: config.title || "",
    style: isClassic(config) ? "classic" : "sbb",
    rows: config.rows || autoRows,
    show_clock: config.show_clock !== false,
    show_type: config.show_type !== false,
    show_occupancy: config.show_occupancy !== false,
    show_alerts: config.show_alerts !== false,
    max_alerts: Number.isFinite(parseInt(config.max_alerts, 10)) ? parseInt(config.max_alerts, 10) : 3,
    datetime_entity: config.datetime_entity || "",
    mode_entity: config.mode_entity || "",
  };
}

function cleanBoardOptions(config, autoRows) {
  if (!config.title) delete config.title;
  // Unset or matching the integration's count means "auto": don't
  // pin it, so later Configure-dialog changes keep applying.
  if (!config.rows || config.rows === autoRows) delete config.rows;
  // Keep the config clean: only store the toggles when turned off.
  if (config.show_clock !== false) delete config.show_clock;
  if (config.show_type !== false) delete config.show_type;
  if (config.show_occupancy !== false) delete config.show_occupancy;
  if (config.show_alerts !== false) delete config.show_alerts;
  // Default is 3; only persist when the user chose something else.
  if (config.max_alerts === "" || config.max_alerts === null || config.max_alerts === 3) delete config.max_alerts;
  if (!config.datetime_entity) delete config.datetime_entity;
  if (!config.mode_entity) delete config.mode_entity;
  return config;
}

class SwissTransportCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  // The limit the card falls back to when no explicit rows value is set:
  // the departure_count the integration was configured to fetch.
  _autoRows() {
    const st = this._hass && this._hass.states[this._config.entity];
    const count = fetchLimit(st, "departure_count");
    return Number.isFinite(count) && count > 0 ? count : 8;
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const config = cleanBoardOptions({ type: "custom:swiss-transport-card", ...ev.detail.value }, this._autoRows());
        this.dispatchEvent(
          new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true })
        );
      });
      this.appendChild(this._form);
      // Shown when the pinned rows limit exceeds what the sensor fetches.
      this._hint = document.createElement("div");
      this._hint.setAttribute(
        "style",
        "color: var(--secondary-text-color); font-size: 0.85em; padding: 6px 2px 0;"
      );
      this.appendChild(this._hint);
    }
    const lang = ((this._hass.language || "en").split("-")[0]);
    this._form.hass = this._hass;
    this._form.data = {
      entity: this._config.entity || "",
      ...boardOptionData(this._config, this._autoRows()),
    };
    this._form.schema = [
      { name: "entity", required: true, selector: { entity: { domain: "sensor", integration: "swiss_transport" } } },
      ...boardOptionSchema(lang),
    ];
    this._form.computeLabel = (schema) =>
      (EDITOR_LABELS[schema.name] && (EDITOR_LABELS[schema.name][lang] || EDITOR_LABELS[schema.name].en)) ||
      schema.name;
    this._hint.textContent = limitHintText(this._hass, this._config, "departure_count", lang);
  }
}

customElements.define("swiss-transport-card-editor", SwissTransportCardEditor);

window.customCards = window.customCards || [];

/* The specialized board cards are deliberately NOT registered in the card
 * picker: the unified swiss-transport-board-card covers both, and its
 * stub-config preview always renders the board that matches the sensor
 * it finds, while these would show an empty board when they stub the
 * other sensor type. The custom elements stay defined, so dashboards
 * that already use these card types keep working. */


/* ------------------------------------------------------------------ *
 * swiss-transport-connection-card — a board for a saved from -> to    *
 * route sensor: one row per upcoming connection with departure time,  *
 * countdown, the line(s), arrival, duration and transfers, and delay. *
 * ------------------------------------------------------------------ */

const C_HDR_DEP = { de: "Ab", en: "Dep", fr: "Dép", it: "Part" };
const C_HDR_IN = HDR_IN;
const C_HDR_LINE = { de: "Linie", en: "Line", fr: "Ligne", it: "Linea" };
const C_HDR_ARR = { de: "An", en: "Arr", fr: "Arr", it: "Arr" };
const C_HDR_DUR = { de: "Dauer", en: "Duration", fr: "Durée", it: "Durata" };
const XFER_WORD = { de: "Umst.", en: "chg.", fr: "corr.", it: "camb." };
// connection card board options (from, hide_departed, group_by_mode,
// show_arrival, stale_threshold), pinned by tests/frontend/connection-card.test.mjs.
const STALE_WORD = { de: "Veraltet", en: "Stale", fr: "Périmé", it: "Obsoleto" };
const MODE_ORDER = Object.keys(MODE_ICON);
const MODE_WORD = {
  train: { de: "Zug", en: "Train", fr: "Train", it: "Treno" },
  tram: { de: "Tram", en: "Tram", fr: "Tram", it: "Tram" },
  bus: { de: "Bus", en: "Bus", fr: "Bus", it: "Bus" },
  ship: { de: "Schiff", en: "Ship", fr: "Bateau", it: "Battello" },
  cableway: { de: "Seilbahn", en: "Cableway", fr: "Téléphérique", it: "Funivia" },
};

// Connections are planner results: one can start with a walk to another stop,
// so the first ridden leg (walks carry none) decides where and how it boards.
function firstLeg(c) {
  return c && Array.isArray(c.legs) && c.legs.length ? c.legs[0] : null;
}
function connDepartureMs(c) {
  const delay = Number.isFinite(c.delay) ? c.delay : 0;
  return c.departure_ts ? c.departure_ts * 1000 + delay * 60000 : null;
}
// Card options `from` (keep connections boarding at a stop whose name starts
// with it) and `hide_departed` (drop connections that already left; they stay
// in the sensor until its next poll and would push a real departure out of the
// `rows` limit). Both are off by default.
function filterConnections(cons, config, nowMs) {
  const from = String(config.from || "").trim().toLowerCase();
  return cons.filter((c) => {
    if (from) {
      const leg = firstLeg(c);
      if (!leg || !String(leg.from_name || "").toLowerCase().startsWith(from)) return false;
    }
    const t = connDepartureMs(c);
    return !(config.hide_departed === true && t != null && t <= nowMs);
  });
}
const PF_ABBR = { de: "Gl.", en: "Pl.", fr: "V.", it: "Bin." };
const CHANGE_WORD = { de: "Umsteigen", en: "Change", fr: "Changement", it: "Cambio" };

function connProductClass(label) {
  const c = (String(label).split(/\s+/)[0] || "").toUpperCase();
  return productClass(c);
}

class SwissTransportConnectionCard extends HTMLElement {
  setConfig(config) {
    if (!config.entity) throw new Error("swiss-transport-connection-card: 'entity' is required");
    this._config = config;
    this._inputs = null; // the next hass renders
    if (!this._root) this._root = this.attachShadow({ mode: "open" });
  }

  set hass(hass) {
    this._hass = hass;
    this._maybeFetch();
    if (!_lineColorData && !this._lcPending) {
      this._lcPending = true;
      ensureLineColorData(() => {
        this._lcPending = false;
        this._render();
      });
    }
    if (inputsChanged(this, this._entityIds())) this._render();
  }

  /* The entities the content comes from. */
  _entityIds() {
    return [this._config.entity, this._config.mode_entity, this._config.datetime_entity];
  }

  connectedCallback() {
    this._timer = setInterval(() => this._render(), 30000);
    this._render();
  }

  disconnectedCallback() {
    if (this._timer) clearInterval(this._timer);
  }

  _mode() {
    const e = this._config.mode_entity && this._hass && this._hass.states[this._config.mode_entity];
    return (e && e.state) || "live";
  }

  _selTime() {
    const e = this._config.datetime_entity && this._hass && this._hass.states[this._config.datetime_entity];
    if (!e || ["unknown", "unavailable", ""].includes(e.state)) return null;
    return fmtSelected(e.state);
  }

  _maybeFetch() {
    const mode = this._mode();
    const sel = this._selTime();
    if (mode === "live" || !sel) {
      this._sig = null;
      this._fetched = null;
      return;
    }
    const st = this._hass.states[this._config.entity];
    const a = (st && st.attributes) || {};
    if (!a.from_id || !a.to_id) return;
    const isArrival = mode === "arrive";
    const sig = `${a.from_id}|${a.to_id}|${sel.datetime}|${isArrival}|${this._maxRows()}|${a.line_label}`;
    if (!claimFetch(this, sig)) return;
    fetchConnections(a.from_id, a.to_id, this._maxRows(), sel.date, sel.time, isArrival, a.line_label)
      .then((list) => {
        if (this._sig === sig) {
          this._fetched = list;
          this._failed = false;
          this._render();
        }
      })
      .catch((err) => {
        if (this._sig === sig) {
          this._fetched = [];
          this._failed = true;
          this._retryAt = retryTime(err);
          this._render();
        }
      });
  }

  static getConfigElement() {
    return document.createElement("swiss-transport-connection-card-editor");
  }

  static getStubConfig(hass, entities) {
    const e = (entities || []).find((x) => x.startsWith("sensor.swiss_transport_"));
    return { entity: e || "" };
  }

  getCardSize() {
    return 2 + Math.min(filterConnections(this._connections() || [], this._config, Date.now()).length || 3, this._maxRows());
  }

  // Full width by default and resizeable in the sections view — without
  // getGridOptions the grid offers no resize handle.
  getGridOptions() {
    return { columns: "full", rows: "auto", min_columns: 4 };
  }

  _lang() {
    const l = ((this._hass && this._hass.language) || LANG_FALLBACK).split("-")[0];
    return ["de", "en", "fr", "it"].includes(l) ? l : LANG_FALLBACK;
  }

  _maxRows() {
    const n = parseInt(this._config.rows, 10);
    if (Number.isFinite(n) && n > 0) return n;
    // No card-level limit: follow the number of connections the integration
    // was configured to fetch (connection_count attribute).
    const st = this._hass && this._hass.states[this._config.entity];
    const count = fetchLimit(st, "connection_count");
    return Number.isFinite(count) && count > 0 ? count : 6;
  }

  _connections() {
    if (this._mode() !== "live" && this._selTime() && Array.isArray(this._fetched)) {
      return this._fetched;
    }
    const st = this._hass && this._hass.states[this._config.entity];
    const c = st && st.attributes && st.attributes.connections;
    return Array.isArray(c) ? c : [];
  }

  _render() {
    if (!this._hass || !this._config) return;
    const lang = this._lang();
    const st = this._hass.states[this._config.entity];
    const attrs = (st && st.attributes) || {};
    const darkMode = isDarkTheme(this);
    const classic = isClassic(this._config);
    const title =
      this._config.title ||
      (attrs.from_name && attrs.to_name ? `${attrs.from_name} → ${attrs.to_name}` : attrs.friendly_name || "");
    const nowMs = Date.now();
    // board options (from, hide_departed, group_by_mode, show_arrival,
    // stale_threshold). A timetable for another time is no use to hide_departed.
    const inTimetable = this._mode() !== "live" && this._selTime();
    const filterCfg = inTimetable ? { ...this._config, hide_departed: false } : this._config;
    let cons = filterConnections(this._connections(), filterCfg, nowMs).slice(0, this._maxRows());
    // group_by_mode: one heading per transport mode, only when more than one
    // mode is present (a single heading would repeat the card title).
    let groups = null;
    if (this._config.group_by_mode === true) {
      const byMode = {};
      // A connection without a ridden leg (walk only) has no mode to group by.
      cons = cons.filter((c) => firstLeg(c));
      cons.forEach((c) => {
        const mode = transportMode(firstLeg(c).category);
        (byMode[mode] = byMode[mode] || []).push(c);
      });
      groups = MODE_ORDER.filter((m) => byMode[m]).map((m) => ({ mode: m, items: byMode[m] }));
      if (groups.length > 1) cons = groups.flatMap((g) => g.items);
      else groups = null;
    }
    const now = nowParts(lang);
    const selTime = this._selTime();
    const ttMode = this._mode() !== "live" && selTime;
    const ttHtml = ttMode ? timetableBanner(selTime, this._mode(), lang, (s) => this._escape(s)) : "";
    // Live-only: in timetable mode the card fetches its own data, so the
    // sensor's fetch count does not cap the board there.
    const limitHint = ttMode ? "" : limitHintText(this._hass, this._config, "connection_count", lang);
    // An empty board while nothing is known is not "no departures".
    const noData = ttMode && Array.isArray(this._fetched) ? !!this._failed : isDown(st);
    const emptyWord = noData ? NO_DATA_WORD : NO_DEP_WORD;
    // stale_threshold (seconds): the first connection of the sensor left longer
    // ago than that, so several polls were missed. Live view only; off by default.
    const staleSec = Number(this._config.stale_threshold);
    const first = this._connections()[0];
    const firstMs = first && connDepartureMs(first);
    const stale = staleSec > 0 && !ttMode && firstMs != null && nowMs - firstMs > staleSec * 1000;

    // Platform columns (Gleis) for departure and arrival, shown like on the
    // departure board — and dropped when no connection has that platform.
    // show_arrival: false drops the arrival columns and the duration.
    const showArr = this._config.show_arrival !== false;
    const anyDepPf = cons.some((c) => c.dep_platform);
    const anyArrPf = showArr && cons.some((c) => c.arr_platform);
    // Ab · [Gleis] · in · Linie · An · [Gleis] · Dauer. A narrow card
    // (container query) drops the duration so that the rest keeps its room.
    const cLayout = (dur) =>
      ["auto", ...(anyDepPf ? ["auto"] : []), "auto", "1fr", ...(showArr ? ["auto"] : []), ...(anyArrPf ? ["auto"] : []), ...(showArr && dur ? ["auto"] : [])].join(" ");
    const cCols = `--cols:${cLayout(true)};--cols-s:${cLayout(false)};`;
    const pfHdr = `<span class="h-long">${HDR_PLATFORM[lang] || HDR_PLATFORM.en}</span><span class="h-short">${HDR_PLATFORM_SHORT[lang] || HDR_PLATFORM_SHORT.en}</span>`;

    const header = `
      <div class="cell hdr">${C_HDR_DEP[lang] || C_HDR_DEP.en}</div>
      ${anyDepPf ? `<div class="cell hdr">${pfHdr}</div>` : ""}
      <div class="cell hdr">${C_HDR_IN[lang] || C_HDR_IN.en}</div>
      <div class="cell hdr">${C_HDR_LINE[lang] || C_HDR_LINE.en}</div>
      ${showArr ? `<div class="cell hdr">${C_HDR_ARR[lang] || C_HDR_ARR.en}</div>` : ""}
      ${anyArrPf ? `<div class="cell hdr">${pfHdr}</div>` : ""}
      ${showArr ? `<div class="cell hdr c-dur">${C_HDR_DUR[lang] || C_HDR_DUR.en}</div>` : ""}`;

    const rows = cons
      .map((c) => {
        const delay = Number.isFinite(c.delay) ? c.delay : null;
        const depStr = c.departure ? String(c.departure).substr(11, 5) : "";
        const arrStr = c.arrival ? String(c.arrival).substr(11, 5) : "";
        const depMs = connDepartureMs(c) || 0;
        const minsLeft = Math.round((depMs - nowMs) / 60000);
        // A cancelled first train (known from the departure board of the
        // start station) takes the place of the countdown.
        const cancelled = !!c.cancelled;
        const countdown = cancelled ? "" : minsLeft <= 0 ? (NOW_WORD[lang] || NOW_WORD.en) : `${minsLeft}′`;
        const delayStr = !cancelled && delay && delay > 0 ? ` <span class="delay">+${delay}</span>` : "";
        const badges = (c.products || [])
          .map((p) => {
            const cls = connProductClass(p);
            // Color bus/tram connection badges from line-colors when we can
            // match the product to a ridden bus/tram leg (which carries the
            // operator). Train badges keep the Swiss product scheme.
            const leg = (Array.isArray(c.legs) ? c.legs : []).find((l) => {
              // trains too (RBS, BLS). Bus and tram match by number as
              // before; a train is matched as category + number ("S9", the API
              // writes "IC 6" with a space), so a bus "9" never claims a train "9".
              const m = transportMode(l.category);
              const prod = String(p || "").trim();
              if (m === "bus" || m === "tram") {
                return String(l.number || "").trim() === prod || String(l.line || "").trim() === prod;
              }
              const compact = (v) => String(v || "").replace(/\s+/g, "");
              // A purely numeric label ("9" with line_label number) says nothing about
              // the leg's mode, so only a label with letters counts.
              const labelHit = !/^\d+$/.test(compact(l.line)) && compact(l.line) === compact(prod);
              return compact(l.category) + compact(l.number) === compact(prod) || labelHit;
            });
            const lc = leg && !classic
              ? lineColor(
                  { operator: leg.operator, line: leg.number || leg.line, number: leg.number, category: leg.category },
                  attrs.from_name || ""
                )
              : null;
            const style = lc
              ? `background:${lc.bg};color:${lc.fg};${
                  lc.border
                    ? `border:1.5px solid ${lc.border};`
                    : isDarkColor(lc.bg) && darkMode
                      ? "border:1.5px solid rgba(255,255,255,0.55);"
                      : ""
                }`
              : (!classic && /^\d+$/.test(String(p || "").trim())
                  ? "background:#fff;color:#000;border:1.5px solid #b0b0b0;"
                  : (cls === "other" ? "background:#455a64;color:#fff;" : ""));
            return `<span class="badge ${cls}" style="${style}">${this._escape(p)}</span>`;
          })
          .join(" ");
        const dur = Number.isFinite(c.duration_min)
          ? (c.duration_min >= 60
              ? `${Math.floor(c.duration_min / 60)}h${String(c.duration_min % 60).padStart(2, "0")}`
              : `${c.duration_min} min`)
          : "";
        const xfer = Number.isFinite(c.transfers) && c.transfers > 0
          ? ` · ${c.transfers} ${XFER_WORD[lang] || XFER_WORD.en}`
          : "";
        const pf = PF_ABBR[lang] || PF_ABBR.en;
        // Transfer points: where to change, with arrival → onward platform.
        const changes = Array.isArray(c.changes) ? c.changes : [];
        const changesHtml =
          this._config.show_changes !== false && changes.length
            ? `<div class="changes"><ha-icon icon="mdi:transit-transfer"></ha-icon><span>${
                CHANGE_WORD[lang] || CHANGE_WORD.en
              }: ${changes
                .map((ch) => {
                  const st = this._escape(ch.station || "");
                  const pfs =
                    ch.arr_platform || ch.dep_platform
                      ? ` (${pf} ${this._escape(ch.arr_platform || "?")} → ${
                          ch.dep_platform_changed
                            ? `<span class="chg">${this._escape(ch.dep_platform || "?")}</span>`
                            : this._escape(ch.dep_platform || "?")
                        })`
                      : "";
                  return st + pfs;
                })
                .join(", ")}</span></div>`
            : "";
        const grp = groups && groups.find((g) => g.items[0] === c);
        const grpHtml = grp ? `<div class="grp">${(MODE_WORD[grp.mode] || {})[lang] || grp.mode}</div>` : "";
        return `
          ${grpHtml}
          <div class="cell dep${cancelled ? " cancelled" : ""}">${this._escape(depStr)}${delayStr}</div>
          ${anyDepPf ? `<div class="cell platform${c.platform_changed ? " chg" : ""}">${this._escape(c.dep_platform || "")}</div>` : ""}
          <div class="cell cd">${
            cancelled ? `<span class="cxl">${CANCELLED_WORD[lang] || CANCELLED_WORD.en}</span>` : this._escape(countdown)
          }</div>
          <div class="cell lines">${badges}</div>
          ${showArr ? `<div class="cell arr">${this._escape(arrStr)}</div>` : ""}
          ${anyArrPf ? `<div class="cell platform">${this._escape(c.arr_platform || "")}</div>` : ""}
          ${showArr ? `<div class="cell dur c-dur">${this._escape(dur)}${xfer}</div>` : ""}
          ${changesHtml}`;
      })
      .join("");

    paint(this, `
        .wrap { padding: 10px 14px 12px; }
        ${HEAD_CSS}
        .headrow { margin-bottom: 8px; }
        .title {
          font-size: 1.15em; font-weight: 500;
          color: var(--primary-text-color);
          overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        }
        .board {
          display: grid;
          /* The column layouts are set inline as --cols and --cols-s: Ab ·
           * [Gleis] · in · Linie · An · [Gleis] · Dauer — platform columns
           * dropped when unavailable. */
          grid-template-columns: var(--cols);
          column-gap: 14px; align-items: center;
        }
        ha-card { container-type: inline-size; }
        .h-short { display: none; }
        /* A narrow card shortens the platform header, then drops the duration. */
        @container (max-width: 440px) {
          .board { column-gap: 8px; }
          .h-long { display: none; }
          .h-short { display: inline; }
        }
        @container (max-width: 400px) {
          .board { grid-template-columns: var(--cols-s); }
          .cell.c-dur { display: none; }
        }
        .cell {
          display: flex; align-items: center; min-height: 32px; gap: 4px;
          padding: 4px 0; white-space: nowrap;
          border-top: 1px solid var(--divider-color, rgba(127,127,127,.2));
          color: var(--primary-text-color);
        }
        .hdr {
          min-height: 0; border-top: none; padding: 0 0 4px;
          font-size: 0.8em; font-weight: 600; color: var(--secondary-text-color);
        }
        .dep, .arr { font-weight: 600; font-variant-numeric: tabular-nums; gap: 4px; }
        .cd { color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
        .dur { font-size: 0.85em; color: var(--secondary-text-color); }
        .lines { min-width: 0; flex-wrap: wrap; }
        .delay { color: var(--error-color, #c62828); font-weight: 600; font-size: 0.85em; }
        .platform { font-weight: 700; }
        .platform.chg, .changes .chg { color: var(--warning-color, #f9a825); font-weight: 700; }
        .dep.cancelled { text-decoration: line-through; color: var(--secondary-text-color); font-weight: 500; }
        .cd .cxl { color: var(--error-color, #c62828); font-weight: 700; }
        .changes {
          grid-column: 1 / -1; display: flex; gap: 6px; align-items: center;
          font-size: 0.8em; color: var(--secondary-text-color);
          padding: 0 0 6px; white-space: normal;
        }
        .changes ha-icon { --mdc-icon-size: 16px; color: var(--secondary-text-color); flex: none; }
        .badge {
          font-weight: 700; font-size: 0.8em; padding: 1px 6px; border-radius: 4px; white-space: nowrap;
        }
        .badge.sbahn { background: #fff; color: #000; border: 1.5px solid #b0b0b0; }
        .badge.ir { background: #eb0000; color: #fff; font-style: italic; }
        .ttbar {
          display: flex; gap: 6px; align-items: center; margin: 2px 0 10px;
          font-size: 0.85em; font-weight: 600; color: var(--primary-text-color);
          background: rgba(41, 121, 255, 0.12);
          border-left: 3px solid var(--info-color, #2979ff);
          padding: 5px 8px; border-radius: 4px;
        }
        .ttbar ha-icon { --mdc-icon-size: 18px; color: var(--info-color, #2979ff); flex: none; }
        .empty { padding: 14px 0; color: var(--secondary-text-color); text-align: center; }
        .limit-hint { padding: 8px 0 2px; font-size: 0.8em; color: var(--secondary-text-color); text-align: center; }
        /* group_by_mode and stale_threshold */
        .grp { grid-column: 1 / -1; padding: 8px 0 2px; font-size: 0.8em; font-weight: 600; color: var(--secondary-text-color); }
        .stale {
          font-size: 0.75em; font-weight: 500; padding: 1px 6px; border-radius: 8px;
          color: var(--warning-color, #ffa726); border: 1px solid currentColor; white-space: nowrap;
          margin-left: auto;
        }
      `, `
        <div class="wrap">
          ${this._config.show_clock === false ? "" : `<div class="clockbar">
            <span class="date">${this._escape(now.date)}</span>
            <span class="time">${this._escape(now.time)}</span>
          </div>`}
          <div class="headrow">
            <div class="title">${this._escape(title)}</div>
            ${stale ? `<div class="stale">${STALE_WORD[lang] || STALE_WORD.en}</div>` : ""}
            ${this._config.show_type === false ? "" : `<div class="typelabel">${TYPE_CONNECTION[lang] || TYPE_CONNECTION.en}</div>`}
          </div>
          ${ttHtml}
          ${rows ? `<div class="board" style="${cCols}">${header}${rows}</div>` : `<div class="empty">${emptyWord[lang] || emptyWord.en}</div>`}
          ${limitHint ? `<div class="limit-hint">${this._escape(limitHint)}</div>` : ""}
        </div>
      `);
  }

  _escape(s) {
    const div = document.createElement("div");
    div.textContent = s == null ? "" : String(s);
    return div.innerHTML;
  }
}

customElements.define("swiss-transport-connection-card", SwissTransportConnectionCard);

class SwissTransportConnectionCardEditor extends HTMLElement {
  setConfig(config) { this._config = config; this._render(); }
  set hass(hass) { this._hass = hass; this._render(); }

  // The limit the card falls back to when no explicit rows value is set:
  // the connection_count the integration was configured to fetch.
  _autoRows() {
    const st = this._hass && this._hass.states[this._config.entity];
    const count = fetchLimit(st, "connection_count");
    return Number.isFinite(count) && count > 0 ? count : 6;
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const config = { type: "custom:swiss-transport-connection-card", ...ev.detail.value };
        if (!config.title) delete config.title;
        // Unset or matching the integration's count means "auto": don't
        // pin it, so later Configure-dialog changes keep applying.
        if (!config.rows || config.rows === this._autoRows()) delete config.rows;
        if (config.show_clock !== false) delete config.show_clock;
        if (config.show_type !== false) delete config.show_type;
        if (config.show_changes !== false) delete config.show_changes;
        if (!config.datetime_entity) delete config.datetime_entity;
        if (!config.mode_entity) delete config.mode_entity;
        // board options
        if (!config.from) delete config.from;
        if (!config.hide_departed) delete config.hide_departed;
        if (!config.group_by_mode) delete config.group_by_mode;
        if (config.show_arrival !== false) delete config.show_arrival;
        if (!config.stale_threshold) delete config.stale_threshold;
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
      // Shown when the pinned rows limit exceeds what the sensor fetches.
      this._hint = document.createElement("div");
      this._hint.setAttribute(
        "style",
        "color: var(--secondary-text-color); font-size: 0.85em; padding: 6px 2px 0;"
      );
      this.appendChild(this._hint);
    }
    const lang = ((this._hass.language || "en").split("-")[0]);
    this._form.hass = this._hass;
    this._form.data = {
      entity: this._config.entity || "",
      title: this._config.title || "",
      style: isClassic(this._config) ? "classic" : "sbb",
      rows: this._config.rows || this._autoRows(),
      show_clock: this._config.show_clock !== false,
      show_type: this._config.show_type !== false,
      show_changes: this._config.show_changes !== false,
      datetime_entity: this._config.datetime_entity || "",
      mode_entity: this._config.mode_entity || "",
      from: this._config.from || "",
      hide_departed: this._config.hide_departed === true,
      group_by_mode: this._config.group_by_mode === true,
      show_arrival: this._config.show_arrival !== false,
      stale_threshold: this._config.stale_threshold || 0,
    };
    this._form.schema = [
      { name: "entity", required: true, selector: { entity: { domain: "sensor", integration: "swiss_transport" } } },
      { name: "title", selector: { text: {} } },
      { name: "style", selector: styleSelector(lang) },
      { name: "rows", selector: { number: { min: 1, max: 12, mode: "box" } } },
      { name: "show_clock", selector: { boolean: {} } },
      { name: "show_type", selector: { boolean: {} } },
      { name: "show_changes", selector: { boolean: {} } },
      { name: "show_arrival", selector: { boolean: {} } },
      { name: "from", selector: { text: {} } },
      { name: "hide_departed", selector: { boolean: {} } },
      { name: "group_by_mode", selector: { boolean: {} } },
      { name: "stale_threshold", selector: { number: { min: 0, max: 86400, mode: "box" } } },
      { name: "datetime_entity", selector: { entity: { domain: "datetime" } } },
      { name: "mode_entity", selector: { entity: { domain: "select" } } },
    ];
    this._form.computeLabel = (schema) =>
      (EDITOR_LABELS[schema.name] && (EDITOR_LABELS[schema.name][lang] || EDITOR_LABELS[schema.name].en)) || schema.name;
    this._hint.textContent = limitHintText(this._hass, this._config, "connection_count", lang);
  }
}

customElements.define("swiss-transport-connection-card-editor", SwissTransportConnectionCardEditor);

/* Kept out of the card picker for the same reason as the station card
 * above — the unified swiss-transport-board-card covers it. */


/* ------------------------------------------------------------------ *
 * swiss-transport-board-card — the one card to insert by hand: pick    *
 * any Swiss Transport sensor (stop or route) and it renders the       *
 * matching board, so the card picker needs no decision between two    *
 * card types up front. A thin wrapper that delegates to the          *
 * specialized cards and reuses their editors.                        *
 * ------------------------------------------------------------------ */

class SwissTransportBoardCard extends HTMLElement {
  setConfig(config) {
    if (!config.entity) {
      throw new Error("swiss-transport-board-card: 'entity' is required");
    }
    this._config = config;
    if (!this._root) this._root = this.attachShadow({ mode: "open" });
    this._syncCard();
  }

  set hass(hass) {
    this._hass = hass;
    this._syncCard();
  }

  static getConfigElement() {
    return document.createElement("swiss-transport-board-card-editor");
  }

  static getStubConfig(hass, entities) {
    const e = (entities || []).find((x) => x.startsWith("sensor.swiss_transport_"));
    return { entity: e || "" };
  }

  getCardSize() {
    return this._card ? this._card.getCardSize() : 4;
  }

  // Same layout preferences as the board cards it wraps: full width by
  // default, resizeable in the sections view.
  getGridOptions() {
    return { columns: "full", rows: "auto", min_columns: 4 };
  }

  // A route sensor exposes a connections attribute, a stop sensor a
  // departures one. Until the state is known, a stop board is assumed.
  _isConnectionSensor() {
    const st = this._hass && this._hass.states[this._config.entity];
    return !!(st && st.attributes && Array.isArray(st.attributes.connections));
  }

  _syncCard() {
    if (!this._hass || !this._config) return;
    const connection = this._isConnectionSensor();
    if (!this._card || this._connection !== connection) {
      this._connection = connection;
      this._card = document.createElement(
        connection ? "swiss-transport-connection-card" : "swiss-transport-card"
      );
      this._root.replaceChildren(this._card);
      this._cardConfig = null;
    }
    if (this._cardConfig !== this._config) {
      this._cardConfig = this._config;
      this._card.setConfig(this._config);
    }
    this._card.hass = this._hass;
  }
}

customElements.define("swiss-transport-board-card", SwissTransportBoardCard);

class SwissTransportBoardCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _isConnectionSensor() {
    const st = this._hass && this._hass.states[(this._config && this._config.entity) || ""];
    return !!(st && st.attributes && Array.isArray(st.attributes.connections));
  }

  // Delegates to the specialized editor that matches the picked sensor,
  // so the form always shows the options relevant to the board type.
  _render() {
    if (!this._hass || !this._config) return;
    const connection = this._isConnectionSensor();
    if (!this._editor || this._connection !== connection) {
      this._connection = connection;
      this._editor = document.createElement(
        connection ? "swiss-transport-connection-card-editor" : "swiss-transport-card-editor"
      );
      this._editor.addEventListener("config-changed", (ev) => {
        ev.stopPropagation();
        // Hand the config on under the unified card type.
        this.dispatchEvent(
          new CustomEvent("config-changed", {
            detail: {
              config: { ...ev.detail.config, type: "custom:swiss-transport-board-card" },
            },
            bubbles: true,
            composed: true,
          })
        );
      });
      this.replaceChildren(this._editor);
    }
    // The specialized editors read and write the same config keys; only
    // the card type differs.
    this._editor.setConfig(this._config);
    this._editor.hass = this._hass;
  }
}

customElements.define("swiss-transport-board-card-editor", SwissTransportBoardCardEditor);

window.customCards.push({
  type: "swiss-transport-board-card",
  name: "Swiss Transport",
  description: "A departure board of a stop or a board of a saved route. Pick your stop or route.",
  preview: true,
});

/* ------------------------------------------------------------------ *
 * swiss-transport-multi-stop-card — several stops on one board: the   *
 * departures of two or more station sensors merged into one list,     *
 * ordered by when they really leave (timetable plus delay). A coloured *
 * stripe at the row's left edge names the stop, explained by a legend  *
 * in the head. Reuses the station card's rendering.                    *
 * ------------------------------------------------------------------ */

// Stop colours by position: told apart from each other and from the
// mode colours, readable on light and dark themes.
const STOP_PALETTE = ["#e65100", "#8e24aa", "#00897b", "#d81b60", "#fbc02d", "#546e7a"];

/* `entities` entries may be an entity id or { entity, name, color }. */
function normalizeStops(entities) {
  return (Array.isArray(entities) ? entities : [])
    .map((e) => (typeof e === "string" ? { entity: e } : e))
    .filter((e) => e && typeof e.entity === "string" && e.entity);
}

function stopColor(stop, idx) {
  return safeColor(stop && stop.color) || STOP_PALETTE[idx % STOP_PALETTE.length];
}

/* A station sensor carries `departures`; a route sensor (`connections`)
 * has no place on a departure board. */
function isStationSensor(st) {
  return !!(st && st.attributes && Array.isArray(st.attributes.departures));
}

/* Real departure in seconds: the timetable plus the delay. */
function realDepartureTs(d) {
  return (d.departure_ts || 0) + (Number.isFinite(d.delay) ? d.delay * 60 : 0);
}

/* Merge the boards of several stops and order them by real departure; at
 * the same moment the stop listed first comes first.
 *
 * `limits` names how many departures were asked of each stop. A stop that
 * delivered that many has more to come after its last one, which the card
 * does not know: the merged list is complete only up to that moment, so it
 * ends there. Otherwise its tail would hold the other stops alone and look
 * as if the first one had no departures any more. `cutBy` on the result is
 * the count of the stop that ended the list, when departures were left out. */
function mergeBoards(lists, limits = []) {
  let horizon = Infinity;
  let cutBy = null;
  lists.forEach((list, i) => {
    const limit = limits[i];
    if (!Number.isFinite(limit) || limit <= 0 || list.length < limit) return;
    const last = Math.max(...list.map((d) => d.departure_ts || 0));
    if (last < horizon) {
      horizon = last;
      cutBy = limit;
    }
  });
  const all = lists.flat();
  const merged = all
    .filter((d) => (d.departure_ts || 0) <= horizon)
    .sort((a, b) => realDepartureTs(a) - realDepartureTs(b) || a._stop - b._stop);
  merged.cutBy = merged.length < all.length ? cutBy : null;
  return merged;
}

class SwissTransportMultiStopCard extends SwissTransportCard {
  setConfig(config) {
    const stops = normalizeStops(config && config.entities);
    if (!stops.length) {
      throw new Error("swiss-transport-multi-stop-card: 'entities' is required");
    }
    this._stopCfg = stops;
    // The inherited code reads `entity`; it points at the first stop.
    this._config = { ...config, entity: stops[0].entity };
    this._inputs = null; // the next hass renders
    if (!this._root) this._root = this.attachShadow({ mode: "open" });
  }

  static getConfigElement() {
    return document.createElement("swiss-transport-multi-stop-card-editor");
  }

  static getStubConfig(hass, entities) {
    const states = (hass && hass.states) || {};
    const found = (entities || [])
      .filter((x) => x.startsWith("sensor.swiss_transport_") && isStationSensor(states[x]))
      .slice(0, 2);
    return { entities: found };
  }

  _entityIds() {
    return [...this._stopCfg.map((s) => s.entity), this._config.mode_entity, this._config.datetime_entity];
  }

  /* The configured stops whose sensor is a station board, with their
   * position in the config (which keeps a stop's default colour). */
  _stops() {
    const states = (this._hass && this._hass.states) || {};
    return this._stopCfg
      .map((cfg, idx) => ({ ...cfg, idx, st: states[cfg.entity] }))
      .filter((s) => isStationSensor(s.st));
  }

  _stopName(s) {
    const a = (s.st && s.st.attributes) || {};
    return s.name || a.station_name || a.friendly_name || s.entity;
  }

  // One stop without data is enough: whether something leaves there is unknown.
  _sensorDown() {
    return this._stopCfg.some((s) => isDown(this._hass.states[s.entity]));
  }

  _tag(list, s) {
    const station = (s.st && s.st.attributes && s.st.attributes.station_name) || "";
    return list.map((d) => ({ ...d, _stop: s.idx, _station: station }));
  }

  _departures() {
    if (this._mode() !== "live" && this._selTime() && Array.isArray(this._fetched)) {
      return this._fetched;
    }
    const stops = this._stops();
    return mergeBoards(
      stops.map((s) => this._tag(s.st.attributes.departures, s)),
      stops.map((s) => fetchLimit(s.st, "departure_count"))
    );
  }

  // Timetable mode: fetch the board of every stop for the selected moment.
  // A stop whose request fails shows nothing until the next try; the others
  // stay on the board.
  _maybeFetch() {
    const mode = this._mode();
    const sel = this._selTime();
    if (mode === "live" || !sel) {
      this._sig = null;
      this._fetched = null;
      return;
    }
    const stops = this._stops().filter((s) => s.st.attributes.station_id);
    if (!stops.length) return;
    const arrival = mode === "arrive";
    const limit = this._maxRows();
    const ids = stops.map((s) => `${s.idx}:${s.st.attributes.station_id}:${s.st.attributes.line_label}`).join(",");
    const sig = `${ids}|${sel.datetime}|${arrival}|${limit}`;
    if (!claimFetch(this, sig)) return;
    let failure = null;
    Promise.all(
      stops.map((s) =>
        fetchBoard(s.st.attributes.station_id, limit, sel.datetime, arrival, s.st.attributes.line_label)
          .then((list) => this._tag(list, s))
          .catch((err) => {
            // the longest waiting time of the failed requests counts
            failure = Math.max(failure || 0, retryTime(err));
            return [];
          })
      )
    ).then((lists) => {
      if (this._sig === sig) {
        this._fetched = mergeBoards(lists, lists.map(() => limit));
        this._failed = failure !== null;
        if (failure !== null) this._retryAt = failure;
        this._render();
      }
    });
  }

  // The largest number of departures any of the stops fetches. The merged
  // list can be shorter: it ends where the first stop runs out (mergeBoards).
  _fetchMax() {
    const counts = this._stops()
      .map((s) => fetchLimit(s.st, "departure_count"))
      .filter((n) => Number.isFinite(n) && n > 0);
    return counts.length ? Math.max(...counts) : NaN;
  }

  _maxRows() {
    const n = parseInt(this._config.rows, 10);
    if (Number.isFinite(n) && n > 0) return n;
    const max = this._fetchMax();
    return Number.isFinite(max) ? max : 8;
  }

  _headInfo() {
    return { title: this._config.title || "", address: "" };
  }

  // Without a title, the legend takes the title row.
  _titleHtml(title, lang) {
    if (title) return super._titleHtml(title, lang);
    return this._legend("astitle");
  }

  _legendHtml() {
    return this._config.title ? this._legend("") : "";
  }

  _legend(cls) {
    const items = this._stops()
      .map(
        (s) =>
          `<span class="stop"><span class="dot" style="background:${stopColor(s, s.idx)};"></span><span class="stopname">${this._escape(this._stopName(s))}</span></span>`
      )
      .join("");
    return `<div class="legend${cls ? ` ${cls}` : ""}">${items}</div>`;
  }

  // The disruptions of all stops; one that several stops report shows once.
  _alertsList(ttMode) {
    if (ttMode) return [];
    const seen = new Set();
    const out = [];
    for (const s of this._stops()) {
      const alerts = Array.isArray(s.st.attributes.alerts) ? s.st.attributes.alerts : [];
      for (const a of alerts) {
        if (!seen.has(a)) {
          seen.add(a);
          out.push(a);
        }
      }
    }
    return out;
  }

  _limitHint(ttMode, lang) {
    if (ttMode) return "";
    const n = parseInt(this._config.rows, 10);
    if (!Number.isFinite(n) || n <= 0) return "";
    const hint = (count) => (LIMIT_HINT[lang] || LIMIT_HINT.en).replace("{n}", count);
    // Fewer rows than asked for because one stop ran out: name its count.
    const deps = this._departures();
    if (deps.cutBy && deps.length < n) return hint(deps.cutBy);
    const max = this._fetchMax();
    return Number.isFinite(max) && n > max ? hint(max) : "";
  }

  _rowStripe(d) {
    return Number.isInteger(d._stop) ? stopColor(this._stopCfg[d._stop], d._stop) : null;
  }

  _extraCss() {
    return `
        .striped { padding-left: 10px; }
        .legend {
          display: flex; flex-wrap: wrap; gap: 2px 14px; min-width: 0;
          font-size: 0.85em; color: var(--secondary-text-color);
        }
        .legend.astitle { font-size: 1.15em; font-weight: 500; color: var(--primary-text-color); }
        .legend .stop { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
        .legend .stopname { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .legend .dot { flex: none; width: 4px; height: 1em; border-radius: 2px; }`;
  }
}

customElements.define("swiss-transport-multi-stop-card", SwissTransportMultiStopCard);

// The colour picker of the editor knows red, green and blue only: of a
// colour with transparency (#rgba, #rrggbbaa) it shows the colour itself.
const hexToRgb = (hex) => {
  const h = safeColor(hex);
  if (!h || ![4, 5, 7, 9].includes(h.length)) return null;
  const digits = h.slice(1);
  const full = digits.length <= 4 ? digits.split("").map((c) => c + c).join("") : digits;
  return [0, 2, 4].map((i) => parseInt(full.substr(i, 2), 16));
};
// The colour the editor writes back: the configured one as it is while the
// picker still shows it, so that a transparency or a short notation survives
// a change of another field.
const pickedColor = (rgb, configured) => {
  const old = safeColor(configured);
  const shown = hexToRgb(old);
  if (old && shown && Array.isArray(rgb) && shown.every((n, i) => n === rgb[i])) return old;
  return rgbToHex(rgb);
};
const rgbToHex = (rgb) =>
  Array.isArray(rgb) && rgb.length === 3 && rgb.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
    ? "#" + rgb.map((n) => n.toString(16).padStart(2, "0")).join("")
    : null;

class SwissTransportMultiStopCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _autoRows() {
    const states = (this._hass && this._hass.states) || {};
    const counts = normalizeStops(this._config.entities)
      .map((s) => fetchLimit(states[s.entity], "departure_count"))
      .filter((n) => Number.isFinite(n) && n > 0);
    return counts.length ? Math.max(...counts) : 8;
  }

  _render() {
    if (!this._hass || !this._config) return;
    const stops = normalizeStops(this._config.entities);
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", (ev) => {
        ev.stopPropagation();
        const v = { ...ev.detail.value };
        const prev = normalizeStops(this._config.entities);
        // Name and colour are keyed by the entity id, so they follow their
        // stop when another one is added or removed.
        const entities = (v.entities || []).map((id, idx) => {
          const old = prev.find((s) => s.entity === id) || {};
          const name = (v[`name:${id}`] !== undefined ? v[`name:${id}`] : old.name || "").trim();
          const picked = v[`color:${id}`] !== undefined ? pickedColor(v[`color:${id}`], old.color) : safeColor(old.color);
          const color = picked && picked !== STOP_PALETTE[idx % STOP_PALETTE.length] ? picked : null;
          if (!name && !color) return id;
          const e = { entity: id };
          if (name) e.name = name;
          if (color) e.color = color;
          return e;
        });
        for (const k of Object.keys(v)) {
          if (k.startsWith("name:") || k.startsWith("color:")) delete v[k];
        }
        const config = cleanBoardOptions(
          { type: "custom:swiss-transport-multi-stop-card", ...v, entities },
          this._autoRows()
        );
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
      this._hint = document.createElement("div");
      this._hint.setAttribute("style", "color: var(--secondary-text-color); font-size: 0.85em; padding: 6px 2px 0;");
      this.appendChild(this._hint);
    }
    const lang = (this._hass.language || "en").split("-")[0];
    const label = (key) => (EDITOR_LABELS[key] && (EDITOR_LABELS[key][lang] || EDITOR_LABELS[key].en)) || key;
    const states = this._hass.states;
    // Only station boards can be picked; route sensors have no departures.
    const stationSensors = Object.keys(states).filter(
      (id) => id.startsWith("sensor.") && isStationSensor(states[id])
    );
    const data = {
      entities: stops.map((s) => s.entity),
      ...boardOptionData(this._config, this._autoRows()),
    };
    const stopSchema = stops.map((s, idx) => {
      data[`name:${s.entity}`] = s.name || "";
      data[`color:${s.entity}`] = hexToRgb(stopColor(s, idx));
      const st = states[s.entity];
      return {
        type: "expandable",
        name: `stop_${idx}`,
        flatten: true,
        title: (st && st.attributes && (st.attributes.station_name || st.attributes.friendly_name)) || s.entity,
        schema: [
          { name: `name:${s.entity}`, selector: { text: {} } },
          { name: `color:${s.entity}`, selector: { color_rgb: {} } },
        ],
      };
    });
    this._form.hass = this._hass;
    this._form.data = data;
    this._form.schema = [
      {
        name: "entities",
        required: true,
        selector: {
          entity: { multiple: true, domain: "sensor", integration: "swiss_transport", include_entities: stationSensors },
        },
      },
      ...stopSchema,
      ...boardOptionSchema(lang),
    ];
    this._form.computeLabel = (schema) => {
      if (schema.name.startsWith("name:")) return label("stop_name");
      if (schema.name.startsWith("color:")) return label("stop_color");
      return label(schema.name);
    };
    const n = parseInt(this._config.rows, 10);
    const max = this._autoRows();
    this._hint.textContent =
      Number.isFinite(n) && n > max ? (LIMIT_HINT[lang] || LIMIT_HINT.en).replace("{n}", max) : "";
  }
}

customElements.define("swiss-transport-multi-stop-card-editor", SwissTransportMultiStopCardEditor);

window.customCards.push({
  type: "swiss-transport-multi-stop-card",
  name: "Swiss Transport (several stops)",
  description: "One departure board for several stops, ordered by when the departures really leave. A coloured stripe names the stop.",
  preview: true,
});


/* ------------------------------------------------------------------ *
 * swiss-transport-controls-card — the global date/time + mode selector *
 * bar. A compact segmented control (Live / Departure / Arrival) plus a  *
 * date/time picker with ‹ › stepping. Drives the shared datetime and    *
 * select entities that every board follows.                            *
 * ------------------------------------------------------------------ */

const CTRL_LIVE = { de: "Live", en: "Live", fr: "Live", it: "Live" };

class SwissTransportControlsCard extends HTMLElement {
  setConfig(config) {
    this._config = {
      time_entity: "datetime.swiss_transport_time",
      mode_entity: "select.swiss_transport_mode",
      ...config,
    };
    if (!this._root) this._root = this.attachShadow({ mode: "open" });
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  static getStubConfig() {
    return { time_entity: "datetime.swiss_transport_time", mode_entity: "select.swiss_transport_mode" };
  }

  getCardSize() {
    return 1;
  }

  // Full width by default, like the strategy dashboard places it, and
  // resizeable in the sections view (needs getGridOptions for the
  // resize handle to appear at all).
  getGridOptions() {
    return { columns: "full", rows: "auto", min_columns: 4 };
  }

  _lang() {
    const l = ((this._hass && this._hass.language) || LANG_FALLBACK).split("-")[0];
    return ["de", "en", "fr", "it"].includes(l) ? l : LANG_FALLBACK;
  }

  _mode() {
    const e = this._hass.states[this._config.mode_entity];
    return (e && e.state) || "live";
  }

  _timeDate() {
    const e = this._hass.states[this._config.time_entity];
    const d = e && e.state ? new Date(e.state) : new Date();
    return isNaN(d.getTime()) ? new Date() : d;
  }

  _setMode(m) {
    // Leaving Live with a time that is long gone (left over from an earlier
    // browse) would show empty boards, so the time moves to now first.
    if (m !== "live" && this._config.time_entity && this._timeDate().getTime() < Date.now() - 60 * 60 * 1000) {
      this._writeTime(new Date());
    }
    this._hass.callService("select", "select_option", { entity_id: this._config.mode_entity, option: m });
  }

  _writeTime(d) {
    const p = (n) => String(n).padStart(2, "0");
    const v = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:00`;
    this._hass.callService("datetime", "set_value", { entity_id: this._config.time_entity, datetime: v });
  }

  _setTime(d) {
    this._writeTime(d);
    if (this._mode() === "live") this._setMode("depart");
  }

  _step(min) {
    const d = this._timeDate();
    d.setMinutes(d.getMinutes() + min);
    this._setTime(d);
  }

  _render() {
    if (!this._hass || !this._config) return;
    // Don't clobber the picker while the user is interacting with it.
    if (this._root.activeElement && this._root.activeElement.tagName === "INPUT") return;
    const lang = this._lang();
    const mode = this._mode();
    const d = this._timeDate();
    const p = (n) => String(n).padStart(2, "0");
    const inputVal = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
    const pill = (m, txt) => `<button class="pill${mode === m ? " active" : ""}" data-m="${m}">${this._escape(txt)}</button>`;

    const isNew = paint(this, `
        ha-card { padding: 8px 12px; }
        .bar { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: center; justify-content: space-between; }
        .pills { display: inline-flex; background: var(--divider-color, rgba(127,127,127,.18)); border-radius: 999px; padding: 3px; }
        .pill {
          border: none; background: transparent; cursor: pointer;
          font: inherit; font-size: 0.9em; font-weight: 600;
          color: var(--secondary-text-color); padding: 5px 14px; border-radius: 999px;
        }
        .pill.active { background: var(--card-background-color, #fff); color: var(--primary-color); box-shadow: 0 1px 3px rgba(0,0,0,.2); }
        .timectl { display: inline-flex; align-items: center; gap: 4px; opacity: 1; transition: opacity .15s; }
        .timectl.off { opacity: .4; }
        .nav {
          border: none; background: transparent; cursor: pointer; color: var(--primary-text-color);
          display: inline-flex; align-items: center; border-radius: 50%; padding: 4px;
        }
        .nav:hover { background: var(--divider-color, rgba(127,127,127,.18)); }
        input[type="datetime-local"] {
          font: inherit; font-size: 0.95em; color: var(--primary-text-color);
          background: var(--divider-color, rgba(127,127,127,.14));
          border: none; border-radius: 8px; padding: 6px 10px; color-scheme: light dark;
        }
      `, `
        <div class="bar">
          <div class="pills">
            ${pill("live", CTRL_LIVE[lang] || "Live")}
            ${pill("depart", TT_DEPART[lang] || TT_DEPART.en)}
            ${pill("arrive", TT_ARRIVE[lang] || TT_ARRIVE.en)}
          </div>
          <div class="timectl ${mode === "live" ? "off" : ""}">
            <button class="nav" data-step="-30" title="-30 min"><ha-icon icon="mdi:chevron-left"></ha-icon></button>
            <input type="datetime-local" value="${inputVal}">
            <button class="nav" data-step="30" title="+30 min"><ha-icon icon="mdi:chevron-right"></ha-icon></button>
          </div>
        </div>
      `);

    const inp = this._root.querySelector("input");
    if (!isNew) {
      // The markup is the same, but the picker may still show a time that was not taken over.
      if (inp && inp.value !== inputVal) inp.value = inputVal;
      return;
    }
    this._root.querySelectorAll(".pill").forEach((b) => {
      b.onclick = () => this._setMode(b.dataset.m);
    });
    this._root.querySelectorAll(".nav").forEach((b) => {
      b.onclick = () => this._step(parseInt(b.dataset.step, 10));
    });
    if (inp) {
      inp.onchange = () => {
        if (inp.value) this._setTime(new Date(inp.value));
      };
    }
  }

  _escape(s) {
    const div = document.createElement("div");
    div.textContent = s == null ? "" : String(s);
    return div.innerHTML;
  }
}

customElements.define("swiss-transport-controls-card", SwissTransportControlsCard);

window.customCards.push({
  type: "swiss-transport-controls-card",
  name: "Swiss Transport Controls",
  description: "The Live / Departure / Arrival switch with a date/time picker, for browsing any board at another time. Boards follow it automatically.",
  preview: false,
});

/* ===================================================================== */
/* The strategy block below is wrapped in an IIFE: several of these       */
/* integrations ship the same core, and without the wrapper two of them   */
/* installed side by side would declare the same consts in one scope.     */
/* ===================================================================== */
(() => {
/* =====================================================================
 * Dashboard strategy core — shared building blocks
 * =====================================================================
 * A Lovelace dashboard strategy generates a dashboard in the browser at
 * render time. Nothing is written to .storage: the dashboard belongs to
 * the user, the integration only supplies the recipe.
 *
 * ⚠️ This block is duplicated into every integration that ships a
 * strategy. Each integration is its own HACS repository and must not
 * depend on another one being installed, so a shared file is not an
 * option. Keep the copies in sync and bump CORE_VERSION when the shared
 * part changes — it identifies which revision a copy was taken from.
 * ===================================================================== */

const CORE_VERSION = "1.1.1";

/* 1.1.1 - review follow-ups on the `strategy:` options
 *   (a) `map: false` only dropped the view with path "map". Where the map is
 *       a section inside another view (or a card in a panel view) it stayed
 *       visible. The option now also strips map cards out of every view: a
 *       section left with nothing but headings is dropped, and a view that
 *       ends up without any sections or cards is dropped as well.
 *   (b) The view flavour hardcoded max_columns: 2 and discarded the user's
 *       `max_columns`. It now uses the option when valid, else the value of
 *       the first sections view, else 2.
 *   (c) The view flavour copied only sections and cards, losing a view's
 *       `header` and `badges`. Both are carried over from the first view
 *       that has them. */

/* --- Registry access -------------------------------------------------
 * The registries are the only reliable way to find an integration's
 * entities: entity_id patterns are user-editable, unique_id is not.
 * Both calls are cheap and cached by the frontend for the render pass.
 */
async function loadRegistry(hass) {
  const [entities, devices] = await Promise.all([
    hass.callWS({ type: "config/entity_registry/list" }),
    hass.callWS({ type: "config/device_registry/list" }),
  ]);
  return { entities, devices };
}

/** All registry entries belonging to one integration (platform == domain). */
function entriesOfDomain(entities, domain) {
  return entities.filter((e) => e.platform === domain && !e.disabled_by);
}

/** Registry entries of one config entry, keyed by unique_id suffix.
 *  Mirrors the `f"{entry_id}_{suffix}"` convention the integrations use. */
function bySuffix(entities, configEntryId) {
  const out = {};
  const prefix = `${configEntryId}_`;
  for (const e of entities) {
    if (e.config_entry_id !== configEntryId) continue;
    if (typeof e.unique_id === "string" && e.unique_id.startsWith(prefix)) {
      out[e.unique_id.slice(prefix.length)] = e.entity_id;
    }
  }
  return out;
}

/** Group an integration's entities by the device they belong to.
 *  Returns [{device, entities:[registryEntry,...]}] sorted by device name. */
function groupByDevice(domainEntries, devices) {
  const byId = new Map(devices.map((d) => [d.id, d]));
  const groups = new Map();
  for (const e of domainEntries) {
    if (!e.device_id) continue;
    if (!groups.has(e.device_id)) groups.set(e.device_id, []);
    groups.get(e.device_id).push(e);
  }
  return [...groups.entries()]
    .map(([id, list]) => ({ device: byId.get(id), entities: list }))
    .filter((g) => g.device)
    .sort((a, b) => deviceName(a.device).localeCompare(deviceName(b.device)));
}

function deviceName(device) {
  return device.name_by_user || device.name || "";
}

/* --- Card helpers ---------------------------------------------------- */

const heading = (text, icon, badges) => {
  const card = { type: "heading", heading: text };
  if (icon) card.icon = icon;
  if (badges && badges.length) card.badges = badges;
  return card;
};

const grid = (cards, columnSpan) => {
  const section = { type: "grid", cards: cards.filter(Boolean) };
  if (columnSpan) section.column_span = columnSpan;
  return section;
};

const tile = (entity, extra = {}) => ({ type: "tile", entity, ...extra });

/** Map card fed from the integration's geo_location source.
 *  Deliberately uses geo_location_sources instead of an entity list: the
 *  markers are hidden entities, and the source keeps working when the
 *  set of markers changes between renders.
 *  labelAttribute writes the marker label into the source object, which is
 *  where the map card reads a geo-location source's label config from — the
 *  card-level label_mode only applies to `entities`. */
const mapCard = (domain, opts = {}) => ({
  type: "map",
  geo_location_sources: [
    opts.labelAttribute
      ? { source: domain, label_mode: "attribute", attribute: opts.labelAttribute }
      : domain,
  ],
  entities: opts.entities || ["zone.home"],
  default_zoom: opts.zoom ?? 8,
  theme_mode: "auto",
  grid_options: { columns: 12, rows: opts.rows ?? 6 },
});

/** Shown instead of an empty dashboard — an empty dashboard looks broken
 *  and gives the user nothing to act on. */
const emptyNotice = (text) => ({
  type: "markdown",
  content: text,
});

/* --- Localisation ----------------------------------------------------
 * Strategies run in the frontend, so hass.language is authoritative.
 * Falls back to English for any language the integration does not ship.
 */
function translator(strings, hass) {
  const lang = (hass.language || "en").split("-")[0];
  const table = strings[lang] || strings.en;
  return (key) => (table && table[key]) || (strings.en && strings.en[key]) || key;
}

/* --- Strategy base ---------------------------------------------------
 * Wraps the parts every strategy repeats: load registries, bail out
 * gracefully when the integration is not set up, and hand the concrete
 * strategy a prepared context.
 */

/* Options a user may put under `strategy:` in the raw configuration editor.
 * They are handled here in the core, so every integration supports the same
 * set without shipping its own option code:
 *
 *   map: false        drop the map: the full-screen map view as well as the
 *                     map cards inside section and panel views
 *   title: "..."      override the title
 *   max_columns: 3    column count of the generated section views (the view
 *                     flavour honours it too)
 *
 * Unknown keys are ignored on purpose - a strategy config is free-form, and a
 * typo should not take the dashboard down. */
const validColumns = (value) => {
  const cols = Number(value);
  return Number.isFinite(cols) && cols > 0 ? cols : undefined;
};

const isMapCard = (card) => Boolean(card) && card.type === "map";
const isHeadingCard = (card) => Boolean(card) && card.type === "heading";

/* Remove the map cards of one view. A section is dropped once only headings
 * remain - a heading merely labels the map that was just removed. Returns
 * null when nothing is left to show; views without a map card come back
 * untouched. */
const withoutMapCards = (view) => {
  let touched = false;
  const out = { ...view };
  if (Array.isArray(view.sections)) {
    out.sections = [];
    for (const section of view.sections) {
      const cards = Array.isArray(section.cards) ? section.cards : [];
      if (!cards.some(isMapCard)) {
        out.sections.push(section);
        continue;
      }
      touched = true;
      const rest = cards.filter((c) => !isMapCard(c));
      if (rest.some((c) => !isHeadingCard(c))) out.sections.push({ ...section, cards: rest });
    }
  }
  if (Array.isArray(view.cards) && view.cards.some(isMapCard)) {
    touched = true;
    out.cards = view.cards.filter((c) => !isMapCard(c));
  }
  if (!touched) return view;
  const empty = !(out.sections && out.sections.length) && !(out.cards && out.cards.length);
  return empty ? null : out;
};

const applyViewOptions = (views, config) => {
  const cfg = config || {};
  let out = views;
  if (cfg.map === false) {
    out = out
      .filter((v) => v.path !== "map")
      .map(withoutMapCards)
      .filter(Boolean);
  }
  const cols = validColumns(cfg.max_columns);
  if (cols) {
    out = out.map((v) => (v.type === "sections" ? { ...v, max_columns: cols } : v));
  }
  return out;
};

/* A view strategy must return exactly ONE view, while build() yields a list.
 * Section views are merged by concatenating their sections. A panel view (the
 * map) has no sections, so its cards become one full-width section instead -
 * that keeps the map visible rather than silently dropping it. */
const flattenToView = (views, title, icon, config) => {
  const sections = [];
  for (const v of views) {
    if (Array.isArray(v.sections) && v.sections.length) {
      sections.push(...v.sections);
    } else if (Array.isArray(v.cards) && v.cards.length) {
      sections.push(
        grid(
          v.cards.map((c) => ({
            ...c,
            grid_options: { columns: "full", rows: (c.grid_options || {}).rows ?? 8 },
          }))
        )
      );
    }
  }
  const sized = views.find((v) => v.type === "sections" && validColumns(v.max_columns));
  const view = {
    title,
    icon,
    type: "sections",
    max_columns: validColumns((config || {}).max_columns) ?? (sized ? validColumns(sized.max_columns) : 2),
    sections,
  };
  // header and badges live outside the sections and would be lost by the
  // merge above - keep the first ones the build produced.
  const withHeader = views.find((v) => v.header);
  if (withHeader) view.header = withHeader.header;
  const withBadges = views.find((v) => Array.isArray(v.badges) && v.badges.length);
  if (withBadges) view.badges = withBadges.badges;
  return view;
};

function defineDashboardStrategy(name, { domain, title, icon, build, strings, description }) {
  /* Shared by both strategy flavours: everything up to the finished view list. */
  const buildViews = async (config, hass) => {
    const t = translator(strings || {}, hass);
    let registry;
    try {
      registry = await loadRegistry(hass);
    } catch (err) {
      // Registry unreachable: render a readable message rather than
      // letting the dashboard fail with a blank screen.
      return [{ title: title, cards: [emptyNotice(`\u26a0\ufe0f ${err}`)] }];
    }
    const domainEntries = entriesOfDomain(registry.entities, domain);
    if (!domainEntries.length) {
      return [{ title: title, icon, cards: [emptyNotice(t("not_configured"))] }];
    }
    const views = await build({
      hass,
      config,
      t,
      domain,
      entities: domainEntries,
      devices: registry.devices,
      allEntities: registry.entities,
      helpers: { heading, grid, tile, mapCard, emptyNotice, bySuffix, groupByDevice, deviceName },
    });
    return applyViewOptions(views, config);
  };

  class Strategy extends HTMLElement {
    static async generate(config, hass) {
      const views = await buildViews(config, hass);
      return { title: (config && config.title) || title, views };
    }
  }

  /* The view flavour: fills a single view of a dashboard the user built
   * themselves, so adjusting the layout no longer requires "take control". */
  class ViewStrategy extends HTMLElement {
    static async generate(config, hass) {
      const views = await buildViews(config, hass);
      return flattenToView(views, (config && config.title) || title, icon, config);
    }
  }

  // getCreateSuggestions lets Home Assistant offer sensible defaults when the
  // strategy is picked from the "new dashboard" dialog.
  Strategy.getCreateSuggestions = () => ({ title, icon });

  customElements.define(`ll-strategy-dashboard-${name}`, Strategy);
  customElements.define(`ll-strategy-view-${name}`, ViewStrategy);

  // Announce the strategy to the frontend so it appears in the dashboard
  // creation dialog instead of having to be typed into the raw editor.
  window.customStrategies = window.customStrategies || [];
  if (!window.customStrategies.some((s) => s.type === name)) {
    window.customStrategies.push({
      type: name,
      strategyType: "dashboard",
      name: title,
      description: description || "",
    });
  }
  return Strategy;
}


/* =====================================================================
 * Dashboard strategy: Swiss Transport
 * =====================================================================
 * Reproduces the departure-board dashboard that earlier versions created
 * in the user's Lovelace storage — but generated in the browser at render
 * time, so nothing is written to .storage and the user stays in control.
 *
 * Usage: create an empty dashboard, open the raw editor and use
 *
 *     strategy:
 *       type: custom:swiss-transport
 *     views: []
 *
 * Every configured station and connection gets its own section, so a newly
 * added board appears by itself — no dashboard editing needed. Optional
 * `title:` overrides the dashboard title.
 * ===================================================================== */

const ST_STRINGS = {
  en: {
    view: "Departures",
    not_configured:
      "### Swiss Transport is not set up yet\nAdd a station or connection under **Settings → Devices & services** first — this dashboard fills itself automatically afterwards.",
    no_boards:
      "### No departure board yet\nThe integration is set up, but no station or connection was found. Add one under **Settings → Devices & services**.",
  },
  de: {
    view: "Abfahrten",
    not_configured:
      "### Swiss Transport ist noch nicht eingerichtet\nFüge zuerst eine Haltestelle oder Verbindung unter **Einstellungen → Geräte & Dienste** hinzu — dieses Dashboard füllt sich danach von selbst.",
    no_boards:
      "### Noch keine Abfahrtstafel\nDie Integration ist eingerichtet, aber es wurde keine Haltestelle oder Verbindung gefunden. Füge eine unter **Einstellungen → Geräte & Dienste** hinzu.",
  },
  fr: {
    view: "Départs",
    not_configured:
      "### Swiss Transport n'est pas encore configuré\nAjoutez d'abord un arrêt ou une liaison sous **Paramètres → Appareils et services**.",
    no_boards:
      "### Aucun tableau des départs\nL'intégration est configurée, mais aucun arrêt ni liaison n'a été trouvé. Ajoutez-en un sous **Paramètres → Appareils et services**.",
  },
  it: {
    view: "Partenze",
    not_configured:
      "### Swiss Transport non è ancora configurato\nAggiungi prima una fermata o un collegamento in **Impostazioni → Dispositivi e servizi**.",
    no_boards:
      "### Nessun tabellone delle partenze\nL'integrazione è configurata, ma non è stata trovata alcuna fermata o collegamento. Aggiungine uno in **Impostazioni → Dispositivi e servizi**.",
  },
};

// Card types and the unique_id suffixes the integration assigns to its
// sensors — the suffix is what tells a station board from a connection.
const ST_CARD_STATION = "custom:swiss-transport-card";
const ST_CARD_CONNECTION = "custom:swiss-transport-connection-card";
const ST_CARD_CONTROLS = "custom:swiss-transport-controls-card";
const ST_SUFFIX_STATION = "_departures";
const ST_SUFFIX_CONNECTION = "_connections";

// The shared time/mode controls are singletons with fixed unique_ids (they
// are not bound to a config entry, so the suffix lookup does not apply).
const ST_UNIQUE_TIME = "swiss_transport_time";
const ST_UNIQUE_MODE = "swiss_transport_mode";

defineDashboardStrategy("swiss-transport", {
  domain: "swiss_transport",
  title: "Swiss Transport",
  icon: "mdi:train",
  description:
    "Departure boards and connections, one section per station — new boards appear automatically.",
  strings: ST_STRINGS,

  async build({ t, entities, devices, helpers }) {
    const { grid, emptyNotice, groupByDevice } = helpers;

    // Resolve the shared controls by unique_id rather than by entity_id: a
    // user may rename the entities, the unique_id stays put.
    const byUnique = (uid) => entities.find((e) => e.unique_id === uid)?.entity_id;
    const timeEntity = byUnique(ST_UNIQUE_TIME) || "datetime.swiss_transport_time";
    const modeEntity = byUnique(ST_UNIQUE_MODE) || "select.swiss_transport_mode";

    const sections = [];

    // Selector bar across the full width, exactly as the previous dashboard
    // placed it. grid_options replaces the deprecated layout_options.
    sections.push(
      grid(
        [
          {
            type: ST_CARD_CONTROLS,
            time_entity: timeEntity,
            mode_entity: modeEntity,
            grid_options: { columns: "full" },
          },
        ],
        4
      )
    );

    // One section per station / connection, ordered by device name so the
    // dashboard stays stable across renders.
    let boards = 0;
    for (const group of groupByDevice(entities, devices)) {
      const sensor = group.entities.find(
        (e) =>
          typeof e.unique_id === "string" &&
          (e.unique_id.endsWith(ST_SUFFIX_STATION) ||
            e.unique_id.endsWith(ST_SUFFIX_CONNECTION))
      );
      // Skips the controls device, which holds only the datetime/select pair.
      if (!sensor) continue;

      const isConnection = sensor.unique_id.endsWith(ST_SUFFIX_CONNECTION);
      sections.push(
        grid([
          {
            type: isConnection ? ST_CARD_CONNECTION : ST_CARD_STATION,
            entity: sensor.entity_id,
            datetime_entity: timeEntity,
            mode_entity: modeEntity,
          },
        ])
      );
      boards += 1;
    }

    if (!boards) {
      sections.push(grid([emptyNotice(t("no_boards"))], 4));
    }

    return [
      {
        title: t("view"),
        path: "departures",
        type: "sections",
        icon: "mdi:train",
        sections,
      },
    ];
  },
});
})();
