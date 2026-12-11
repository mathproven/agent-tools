// Mathproven agent tools 0.1.10. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
// packages/core/src/money.ts
var AmountError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "AmountError";
  }
};
function assertCents(value, label = "amount") {
  if (!Number.isSafeInteger(value)) {
    throw new AmountError(`${label} must be a whole number of cents, got ${value}`);
  }
  return value;
}
var NUMBER_BODY = /^(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d{1,2})?$/;
function parseAmount(raw, options = {}) {
  const crIsNegative = options.crIsNegative ?? true;
  let s = raw.trim();
  if (!s) throw new AmountError("empty amount");
  let negative = false;
  let signs = 0;
  s = s.replace(/^\$\s*(?=\()/, "");
  if (s.startsWith("(") && s.endsWith(")")) {
    negative = !negative;
    signs++;
    s = s.slice(1, -1).trim();
  }
  const suffix = /\s*(CR|DR)$/i.exec(s);
  if (suffix) {
    const tag = suffix[1].toUpperCase();
    if (tag === "CR" && crIsNegative) negative = !negative;
    if (tag === "DR" && !crIsNegative) negative = !negative;
    signs++;
    s = s.slice(0, suffix.index).trim();
  }
  if (s.endsWith("-")) {
    negative = !negative;
    signs++;
    s = s.slice(0, -1).trim();
  }
  if (s.startsWith("-") || s.startsWith("+")) {
    if (s.startsWith("-")) negative = !negative;
    signs++;
    s = s.slice(1).trim();
  }
  if (s.startsWith("$")) s = s.slice(1).trim();
  if (s.startsWith("-") || s.startsWith("+")) {
    if (s.startsWith("-")) negative = !negative;
    signs++;
    s = s.slice(1).trim();
  }
  if (signs > 1) throw new AmountError(`conflicting signs in amount "${raw}"`);
  if (!s || s === "." || !NUMBER_BODY.test(s)) {
    throw new AmountError(`not a valid amount: "${raw}"`);
  }
  const [whole = "", frac = ""] = s.replace(/,/g, "").split(".");
  const cents = Number(whole || "0") * 100 + Number((frac + "00").slice(0, 2));
  assertCents(cents, `amount "${raw}"`);
  return negative && cents !== 0 ? -cents : cents;
}
function decimalToCents(raw) {
  const m = /^([+-])?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(raw.trim());
  if (!m || !m[2] && !m[3]) throw new AmountError(`not a valid number: "${raw}"`);
  const negative = m[1] === "-";
  const frac = m[3] ?? "";
  const exponent = m[4] ? Number(m[4]) : 0;
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 30) throw new AmountError(`number out of range: "${raw}"`);
  const digits = BigInt((m[2] ?? "") + frac || "0");
  const scale = frac.length - exponent - 2;
  let cents;
  let clean = true;
  if (scale <= 0) {
    cents = digits * 10n ** BigInt(-scale);
  } else {
    const divisor = 10n ** BigInt(scale);
    const rem = digits % divisor;
    const roundsUp = 2n * rem >= divisor;
    cents = digits / divisor + (roundsUp ? 1n : 0n);
    clean = (roundsUp ? divisor - rem : rem) * 1000000n < divisor;
  }
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) throw new AmountError(`number out of range: "${raw}"`);
  const n = Number(cents);
  return { cents: negative && n !== 0 ? -n : n, clean };
}
function toDecimal(cents) {
  assertCents(cents);
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}${whole}.${frac}`;
}
function formatUSD(cents) {
  assertCents(cents);
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100).toLocaleString("en-US");
  const frac = String(abs % 100).padStart(2, "0");
  return `${sign}$${whole}.${frac}`;
}
function sum(values) {
  let total = 0;
  for (const v of values) {
    assertCents(v);
    total = assertCents(total + v, "running total");
  }
  return total;
}

// packages/core/src/verify.ts
var CheckList = class {
  items = [];
  /** Two cent amounts must match exactly. */
  cents(id, label, expected, actual, severity = "error") {
    const passed = expected === actual;
    this.items.push({
      id,
      label,
      passed,
      severity,
      expected: formatUSD(expected),
      actual: formatUSD(actual),
      ...passed ? {} : { detail: `off by ${formatUSD(actual - expected)}` }
    });
    return passed;
  }
  /** Two plain values must match exactly. */
  equal(id, label, expected, actual, severity = "error") {
    const passed = expected === actual;
    this.items.push({ id, label, passed, severity, expected: String(expected), actual: String(actual) });
    return passed;
  }
  /** A condition must hold. */
  that(id, label, condition, detail, severity = "error") {
    this.items.push({ id, label, passed: condition, severity, ...detail && !condition ? { detail } : {} });
    return condition;
  }
  add(check) {
    this.items.push(check);
  }
  addAll(checks) {
    for (const c of checks) this.items.push(c);
  }
  get all() {
    return [...this.items];
  }
  get passed() {
    return passedAll(this.items);
  }
};
function passedAll(checks) {
  return checks.every((c) => c.passed || c.severity === "warning");
}
function failures(checks) {
  return checks.filter((c) => !c.passed && c.severity === "error");
}
function warnings(checks) {
  return checks.filter((c) => !c.passed && c.severity === "warning");
}
async function sha256Hex(data) {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
async function certify(tool, toolVersion, checks, output, now = /* @__PURE__ */ new Date()) {
  const cert = {
    tool,
    toolVersion,
    generatedAt: now.toISOString(),
    passed: passedAll(checks),
    checksRun: checks.length,
    checksFailed: failures(checks).length,
    warnings: warnings(checks).length,
    checks: [...checks]
  };
  if (output !== void 0) cert.outputSha256 = await sha256Hex(output);
  return cert;
}
function certificateText(cert) {
  const lines = [
    `Reconciliation certificate: ${cert.tool} v${cert.toolVersion}`,
    `Generated: ${cert.generatedAt}`,
    `Result: ${cert.passed ? "PASSED" : "FAILED"} (${cert.checksRun} checks, ${cert.checksFailed} failed, ${cert.warnings} warnings)`
  ];
  for (const c of cert.checks) {
    const mark = c.passed ? "PASS" : c.severity === "warning" ? "WARN" : "FAIL";
    let line = `  [${mark}] ${c.label}`;
    if (c.expected !== void 0 || c.actual !== void 0) line += ` (expected ${c.expected}, got ${c.actual})`;
    if (c.detail) line += ` — ${c.detail}`;
    lines.push(line);
  }
  if (cert.outputSha256) lines.push(`Output SHA-256: ${cert.outputSha256}`);
  return lines.join("\n");
}

// packages/core/src/statements/reconcile.ts
var ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
function isIsoDate(value) {
  if (!ISO_DATE.test(value)) return false;
  const d = /* @__PURE__ */ new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// packages/core/src/property/sheetCells.ts
function pmCellToCents(raw, options = {}) {
  const s = raw.trim().replace(/−/g, "-").replace(/^USD\s*/i, "").replace(/\s*USD$/i, "");
  try {
    return parseAmount(s, { crIsNegative: options.crIsNegative ?? true });
  } catch {
  }
  if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) {
    const { cents, clean } = decimalToCents(s);
    if (clean) return cents;
  }
  throw new AmountError(`not a valid amount: "${raw}"`);
}
var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
var DAY_MS = 864e5;
function iso(year, month, day, raw) {
  const value = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (!isIsoDate(value)) throw new Error(`not a real date: "${raw}"`);
  return value;
}
function pmCellToIsoDate(raw, order = "mdy") {
  const s = raw.trim();
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]), raw);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:\s.*)?$/.exec(s);
  if (m) {
    const yy = Number(m[3]);
    const year = m[3].length === 2 ? yy < 30 ? 2e3 + yy : 1900 + yy : yy;
    return order === "dmy" ? iso(year, Number(m[2]), Number(m[1]), raw) : iso(year, Number(m[1]), Number(m[2]), raw);
  }
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(s);
  if (m) {
    const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    if (month >= 0) return iso(Number(m[3]), month + 1, Number(m[2]), raw);
  }
  m = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{4})$/.exec(s);
  if (m) {
    const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    if (month >= 0) return iso(Number(m[3]), month + 1, Number(m[1]), raw);
  }
  m = /^(\d{5})(?:\.\d+)?$/.exec(s);
  if (m) {
    const serial = Number(m[1]);
    if (serial >= 2e4 && serial <= 8e4) return new Date(Date.UTC(1899, 11, 30) + serial * DAY_MS).toISOString().slice(0, 10);
  }
  throw new Error(`not a recognizable date: "${raw}"`);
}
function pmNormalizeHeader(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// packages/core/src/sheetInput.ts
function sheetIsTotalWord(cell) {
  return /^(?:grand|statement|report|page|sub)?[\s-]*totals?\b/i.test(cell.trim());
}
function sheetRowList(rows) {
  const MAX_REASONS = 8;
  const MAX_ROWS = 20;
  const byReason = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const list = byReason.get(r.reason);
    if (list) list.push(r.rowNumber);
    else byReason.set(r.reason, [r.rowNumber]);
  }
  const parts = [];
  let shown = 0;
  for (const [reason, numbers] of byReason) {
    if (parts.length === MAX_REASONS) break;
    const first = numbers.slice(0, MAX_ROWS);
    parts.push(`${reason}: row(s) ${first.join(", ")}${numbers.length > first.length ? ` and ${numbers.length - first.length} more` : ""}`);
    shown += numbers.length;
  }
  if (shown < rows.length) parts.push(`and ${rows.length - shown} more row(s) for other reasons`);
  return parts.join("; ");
}
function sheetRowChecks(problems, leftOut) {
  return [
    {
      id: "rows-read",
      label: "Every row with data could be read",
      passed: problems.length === 0,
      severity: "error",
      ...problems.length ? { detail: `${problems.length} row(s) could not be read and are not in the result. ${sheetRowList(problems)}` } : {}
    },
    {
      id: "rows-left-out",
      label: "No row with data was left out of the result",
      passed: leftOut.length === 0,
      severity: "warning",
      ...leftOut.length ? { detail: `${leftOut.length} row(s) with data are not used. ${sheetRowList(leftOut)}` } : {}
    }
  ];
}
function sheetNormalizeHeader(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function matchRow(header, roles, synonyms) {
  const names = header.map(sheetNormalizeHeader);
  const used = /* @__PURE__ */ new Set();
  const columns = {};
  let hits = 0;
  for (const role of roles) columns[role] = -1;
  for (const exact of [true, false]) {
    for (const role of roles) {
      if (columns[role] >= 0) continue;
      for (const word of synonyms[role]) {
        const col = names.findIndex((n, i) => !used.has(i) && n !== "" && (exact ? n === word : ` ${n} `.includes(` ${word} `)));
        if (col >= 0) {
          columns[role] = col;
          used.add(col);
          hits++;
          break;
        }
      }
    }
  }
  return { columns, hits };
}
function sheetGuessColumns(rows, roles, synonyms, atHeaderRow) {
  if (atHeaderRow !== void 0) return { headerRow: atHeaderRow, columns: matchRow(rows[atHeaderRow] ?? [], roles, synonyms).columns };
  let best = { headerRow: 0, ...matchRow(rows[0] ?? [], roles, synonyms) };
  for (let i = 1; i < Math.min(rows.length, 20); i++) {
    const m = matchRow(rows[i] ?? [], roles, synonyms);
    if (m.hits > best.hits) best = { headerRow: i, ...m };
  }
  return { headerRow: best.headerRow, columns: best.columns };
}
function sheetDataRows(rows, headerRow) {
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const cells = rows[i] ?? [];
    if (cells.some((c) => c.trim() !== "")) out.push({ rowNumber: i + 1, cells });
  }
  return out;
}
function sheetCell(cells, col) {
  return col >= 0 ? (cells[col] ?? "").trim() : "";
}
function scaledParse(raw, places, label = "number") {
  let s = raw.trim().replace(/−/g, "-");
  let negative = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  const m = /^([+-])?((?:\d{1,3}(?:,\d{3})+|\d*))(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(s);
  if (!m || !m[2] && !m[3]) throw new Error(`The ${label} "${raw}" is not a number.`);
  if (negative && m[1]) throw new Error(`The ${label} "${raw}" has conflicting signs.`);
  if (m[1] === "-") negative = !negative;
  const whole = (m[2] ?? "").replace(/,/g, "");
  const frac = m[3] ?? "";
  const exponent = m[4] ? Number(m[4]) : 0;
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > 40) throw new Error(`The ${label} "${raw}" is out of range.`);
  const digits = BigInt(whole + frac || "0");
  const scale = frac.length - exponent - places;
  let value;
  if (scale <= 0) {
    value = digits * 10n ** BigInt(-scale);
  } else {
    const divisor = 10n ** BigInt(scale);
    const rem = digits % divisor;
    const roundsUp = 2n * rem >= divisor;
    const noise = (roundsUp ? divisor - rem : rem) * 1000000n < divisor;
    if (rem !== 0n && !noise) throw new Error(`The ${label} "${raw}" has more than ${places} decimal places.`);
    value = digits / divisor + (roundsUp ? 1n : 0n);
  }
  return negative ? -value : value;
}
function scaledParseNumber(raw, places, label = "number") {
  const v = scaledParse(raw, places, label);
  if (v > BigInt(Number.MAX_SAFE_INTEGER) || v < -BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(`The ${label} "${raw}" is out of range.`);
  return Number(v);
}
function scaledFormat(value, places, trim = false) {
  const v = BigInt(value);
  const abs = (v < 0n ? -v : v).toString().padStart(places + 1, "0");
  let out = places === 0 ? abs : `${abs.slice(0, abs.length - places)}.${abs.slice(abs.length - places)}`;
  if (trim && places > 0) out = out.replace(/\.?0+$/, "");
  return (v < 0n ? "-" : "") + out;
}

// packages/core/src/trucking/input.ts
function trkJurisdiction(raw) {
  return raw.trim().toUpperCase().replace(/\s+/g, " ");
}
var JURISDICTION_NAMES = [
  ["AL", "Alabama"],
  ["AK", "Alaska"],
  ["AZ", "Arizona"],
  ["AR", "Arkansas"],
  ["CA", "California"],
  ["CO", "Colorado"],
  ["CT", "Connecticut"],
  ["DE", "Delaware"],
  ["DC", "District of Columbia"],
  ["FL", "Florida"],
  ["GA", "Georgia"],
  ["HI", "Hawaii"],
  ["ID", "Idaho"],
  ["IL", "Illinois"],
  ["IN", "Indiana"],
  ["IA", "Iowa"],
  ["KS", "Kansas"],
  ["KY", "Kentucky"],
  ["LA", "Louisiana"],
  ["ME", "Maine"],
  ["MD", "Maryland"],
  ["MA", "Massachusetts"],
  ["MI", "Michigan"],
  ["MN", "Minnesota"],
  ["MS", "Mississippi"],
  ["MO", "Missouri"],
  ["MT", "Montana"],
  ["NE", "Nebraska"],
  ["NV", "Nevada"],
  ["NH", "New Hampshire"],
  ["NJ", "New Jersey"],
  ["NM", "New Mexico"],
  ["NY", "New York"],
  ["NC", "North Carolina"],
  ["ND", "North Dakota"],
  ["OH", "Ohio"],
  ["OK", "Oklahoma"],
  ["OR", "Oregon"],
  ["PA", "Pennsylvania"],
  ["RI", "Rhode Island"],
  ["SC", "South Carolina"],
  ["SD", "South Dakota"],
  ["TN", "Tennessee"],
  ["TX", "Texas"],
  ["UT", "Utah"],
  ["VT", "Vermont"],
  ["VA", "Virginia"],
  ["WA", "Washington"],
  ["WV", "West Virginia"],
  ["WI", "Wisconsin"],
  ["WY", "Wyoming"],
  ["AB", "Alberta"],
  ["BC", "British Columbia"],
  ["MB", "Manitoba"],
  ["NB", "New Brunswick"],
  ["NL", "Newfoundland and Labrador"],
  ["NS", "Nova Scotia"],
  ["NT", "Northwest Territories"],
  ["NU", "Nunavut"],
  ["ON", "Ontario"],
  ["PE", "Prince Edward Island"],
  ["QC", "Quebec"],
  ["QC", "Québec"],
  ["SK", "Saskatchewan"],
  ["YT", "Yukon"]
];
var CODE_OF_NAME = new Map(JURISDICTION_NAMES.map(([code, name]) => [trkJurisdiction(name), code]));
var JURISDICTION_CODES = new Set(JURISDICTION_NAMES.map(([code]) => code));
function trkJurisdictionCode(raw) {
  const j = trkJurisdiction(raw);
  return CODE_OF_NAME.get(j) ?? j;
}
function trkJurisdictionFromLocation(location) {
  const m = /(?:,\s*([A-Za-z]{2})(?:\s+\d{5}(?:-\d{4})?)?|\s([A-Za-z]{2})\s+\d{5}(?:-\d{4})?)\s*$/.exec(location.trim());
  return m ? (m[1] ?? m[2]).toUpperCase() : "";
}
function trkIsKnownJurisdiction(cell) {
  return JURISDICTION_CODES.has(trkJurisdictionCode(cell));
}
var isKnownJurisdiction = trkIsKnownJurisdiction;
var TOTAL_TOKEN = /^(?:[a-z0-9]*(?:totals?|ttls?)|sums?|(?:totals?|ttls?)\d+)$/;
var words = (cell) => cell.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w !== "");
function trkHasTotalWord(cell) {
  return words(cell).some((w) => TOTAL_TOKEN.test(w));
}
var hasTotalWord = trkHasTotalWord;
var isTotalLabel = sheetIsTotalWord;
function trkIsExactTotal(cell) {
  return /^(?:grand\s+|sub[-\s]?)?totals?\s*:?$/i.test(cell.trim());
}
function trkHasRowTotal(cells, keyCols, othersStartingWithTotal = false) {
  return cells.some((cell, i) => keyCols.includes(i) ? hasTotalWord(cell) : trkIsExactTotal(cell) || othersStartingWithTotal && sheetIsTotalWord(cell));
}
var KEY_HEADER = /\b(?:unit|truck|tractor|vehicle|equipment|date)\b/;
var NOT_A_KEY_HEADER = /\b(?:miles|mileage|distance|odometer|odo|reading|price|cost|amount|total|gallons|qty|quantity|units)\b/;
function trkKeyColumns(header, cols) {
  const named = header.map((h, i) => {
    const n = sheetNormalizeHeader(h);
    return KEY_HEADER.test(n) && !NOT_A_KEY_HEADER.test(n) ? i : -1;
  });
  return [...new Set([...cols, ...named].filter((i) => i >= 0))];
}
function trkRepeatedBlocks(data, kinds, isLabel, keyOf) {
  const blocks = [];
  let open = false;
  let cut = { label: -1, blank: -1, hard: false };
  data.forEach((row, i) => {
    if (i > 0 && row.rowNumber > data[i - 1].rowNumber + 1) {
      open = false;
      if (cut.blank < 0) cut.blank = data[i - 1].rowNumber + 1;
    }
    const kind = kinds[i];
    if (kind === "header" || kind === "total") {
      open = false;
      cut.hard = true;
    } else if (kind === "none") {
      if (isLabel(i)) {
        open = false;
        cut.label = i;
      }
    } else if (kind === "data") {
      if (!open) {
        blocks.push({ keys: /* @__PURE__ */ new Set(), ...cut });
        cut = { label: -1, blank: -1, hard: false };
        open = true;
      }
      const key = keyOf(i);
      if (key !== "") blocks[blocks.length - 1].keys.add(key);
    }
  });
  const labels = /* @__PURE__ */ new Set();
  const blankRows = [];
  for (let b = 1; b < blocks.length; b++) {
    const block = blocks[b];
    if (block.hard || block.label < 0 && block.blank < 0) continue;
    if (![...block.keys].some((key) => blocks[b - 1].keys.has(key))) continue;
    if (block.label >= 0) labels.add(block.label);
    else blankRows.push(block.blank);
  }
  return { labels, blankRows };
}
function trkIsKilometreCell(cell) {
  return /^(?:km|kms|kilomet(?:er|re)s?)\.?$/i.test(cell.trim());
}
function trkRowsAhead(kinds) {
  const next = [];
  const nextPastTotals = [];
  for (let k = kinds.length - 1, ahead = false, aheadPastTotals = false; k >= 0; k--) {
    next[k] = ahead;
    nextPastTotals[k] = aheadPastTotals;
    if (kinds[k] !== "none") ahead = kinds[k] === "data";
    if (kinds[k] !== "none" && kinds[k] !== "total") aheadPastTotals = kinds[k] === "data";
  }
  return { first: kinds.indexOf("data"), next, nextPastTotals };
}
var isNumberCell = (cell) => /^\(?[-+−]?\$?(?:\d{1,3}(?:,\d{3})+|\d*)(?:\.\d+)?\)?$/.test(cell.trim()) && /\d/.test(cell);
var isDateCell = (cell) => cell.trim() !== "" && !isNumberCell(cell) && readsAsDate(cell);
var readsAsDate = (cell) => {
  try {
    pmCellToIsoDate(cell);
    return true;
  } catch {
    return false;
  }
};
function trkPickColumn(header, words2, taken, allowed) {
  const names = header.map(sheetNormalizeHeader);
  for (const exact of [true, false]) {
    for (const word of words2) {
      const col = names.findIndex((n, i) => !taken.has(i) && n !== "" && allowed(n, i) && (exact ? n === word : ` ${n} `.includes(` ${word} `)));
      if (col >= 0) return col;
    }
  }
  return -1;
}
function trkTaken(columns, except) {
  return new Set(Object.keys(columns).filter((r) => r !== except && columns[r] >= 0).map((r) => columns[r]));
}
var TRK_MILES_ROLES = ["jurisdiction", "miles"];
var TRK_MILES_LABELS = { jurisdiction: "Jurisdiction (state or province)", miles: "Miles" };
var MILES_SYNONYMS = {
  jurisdiction: ["jurisdiction", "state", "state province", "province", "state code", "juris"],
  miles: ["total miles", "miles", "distance", "distance miles", "mileage", "taxable miles"]
};
var OTHER_DISTANCE_UNIT = /\b(?:km|kms|kilometers?|kilometres?|m|meters?|metres?|ft|feet)\b/;
var NAMES_MILES = /\b(?:mi|mile|miles|mileage)\b/;
var isOtherDistanceUnit = (normalized) => OTHER_DISTANCE_UNIT.test(normalized) && !NAMES_MILES.test(normalized);
function trkGuessMilesColumns(rows, atHeaderRow) {
  const m = sheetGuessColumns(rows, TRK_MILES_ROLES, MILES_SYNONYMS, atHeaderRow);
  const header = rows[m.headerRow] ?? [];
  const col = m.columns.miles;
  if (col >= 0 && isOtherDistanceUnit(sheetNormalizeHeader(header[col] ?? ""))) {
    const columns = { ...m.columns, miles: trkPickColumn(header, MILES_SYNONYMS.miles, trkTaken(m.columns, "miles"), (n) => !isOtherDistanceUnit(n)) };
    return { headerRow: m.headerRow, columns };
  }
  return m;
}
function trkMilesOfCell(text) {
  if (/\d\s*(?:km|kms|kilomet(?:er|re)s?)\.?$/i.test(text)) throw new Error(`The miles "${text}" are written in kilometres.`);
  const unit = /^(.*\d)\s*(?:mi|miles?)\.?$/i.exec(text);
  return scaledParseNumber(unit ? unit[1] : text, 3, "miles");
}
var isMilesWord = (cell, role) => MILES_SYNONYMS[role].includes(sheetNormalizeHeader(cell));
function trkRowsAboveHeader(rows, headerRow, isHeaderRow, shapes) {
  const out = [];
  for (let i = 0; i < headerRow; i++) {
    const cells = (rows[i] ?? []).map((cell) => cell.trim());
    if (isHeaderRow(cells)) {
      out.push({ rowNumber: i + 1, reason: "a header row above the one read: the file holds more than one table" });
    } else if (shapes.some((shape) => shape.length > 0 && shape.every(({ col, is }) => col >= 0 && is(cells[col] ?? "")))) {
      out.push({ rowNumber: i + 1, reason: "a row above the header shaped like the rows under it: the file holds a table above the one read" });
    }
  }
  return out;
}
var trkIsStateCell = (cell) => isKnownJurisdiction(cell);
var trkIsDateCell = (cell) => isDateCell(cell);
var trkIsMilesCell = (cell) => isMilesNumber(cell);
var trkIsNumberCell = (cell) => isNumberCell(cell);
var isMilesNumber = (cell) => {
  if (!/\d/.test(cell)) return false;
  try {
    trkMilesOfCell(cell);
    return true;
  } catch {
    return false;
  }
};
function trkExtractMiles(rows, mapping) {
  const c = mapping.columns;
  for (const role of TRK_MILES_ROLES) if (c[role] < 0) throw new Error(`Choose the column that holds: ${TRK_MILES_LABELS[role]}.`);
  const out = { rows: [], problems: [], skipped: [] };
  const isHeader = (cells) => isMilesWord(sheetCell(cells, c.jurisdiction), "jurisdiction") || isMilesWord(sheetCell(cells, c.miles), "miles") || cells.some((cell) => isMilesWord(cell, "jurisdiction")) && cells.some((cell) => isMilesWord(cell, "miles"));
  const headerWords = (cells) => cells.some((cell) => cell !== "" && (isMilesWord(cell, "jurisdiction") || isMilesWord(cell, "miles")));
  out.problems.push(...trkRowsAboveHeader(rows, mapping.headerRow, headerWords, [[{ col: c.jurisdiction, is: isKnownJurisdiction }, { col: c.miles, is: isMilesNumber }]]));
  const data = sheetDataRows(rows, mapping.headerRow);
  const keyCols = trkKeyColumns(rows[mapping.headerRow] ?? [], [c.jurisdiction, 0]);
  const isTotalLine = (cells) => {
    const jurisdictionText = sheetCell(cells, c.jurisdiction);
    return isTotalLabel(jurisdictionText) || jurisdictionText === "" && trkIsExactTotal(sheetCell(cells, 0));
  };
  const kinds = data.map(({ cells }) => isHeader(cells) ? "header" : isTotalLine(cells) ? "total" : sheetCell(cells, c.miles) ? "data" : "none");
  const { nextPastTotals: milesNextPastTotals } = trkRowsAhead(kinds);
  const isLabel = (index) => {
    const cells = data[index].cells;
    const jurisdictionText = sheetCell(cells, c.jurisdiction);
    const filled = cells.filter((cell) => cell.trim() !== "");
    return jurisdictionText !== "" ? !isKnownJurisdiction(jurisdictionText) : filled.length === 1 && /[A-Za-z]/.test(filled[0]);
  };
  const repeated = trkRepeatedBlocks(data, kinds, isLabel, (index) => trkJurisdictionCode(sheetCell(data[index].cells, c.jurisdiction)));
  for (const rowNumber of repeated.blankRows) {
    out.problems.push({ rowNumber, reason: "a blank line between two blocks of miles that name the same states: the rows under it may be a second table with no header of its own, which may repeat miles" });
  }
  data.forEach(({ rowNumber, cells }, index) => {
    if (kinds[index] === "header") {
      out.problems.push({ rowNumber, reason: "a header row inside the miles: the file holds more than one table, which may repeat miles or hold others" });
      return;
    }
    const jurisdictionText = sheetCell(cells, c.jurisdiction);
    const jurisdiction = trkJurisdictionCode(jurisdictionText);
    const milesText = sheetCell(cells, c.miles);
    if (kinds[index] === "total") {
      if (milesNextPastTotals[index]) out.problems.push({ rowNumber, reason: "a total line with more miles under it: the file holds a second table with no header of its own, which may repeat miles" });
      else out.skipped.push({ rowNumber, reason: "total line" });
      return;
    }
    if (!milesText) {
      if (repeated.labels.has(index)) {
        const filled = cells.filter((cell) => cell.trim() !== "");
        out.problems.push({ rowNumber, reason: `a line with no miles between rows of miles ("${filled.join(" ").trim()}"): the rows under it may be another table, which may repeat miles` });
      } else {
        out.skipped.push({ rowNumber, reason: "no miles" });
      }
      return;
    }
    try {
      if (trkHasRowTotal(cells, keyCols, true)) throw new Error("a row with a total word in it: it may repeat miles already read");
      if (cells.some((cell, i) => i !== c.miles && trkIsKilometreCell(cell))) throw new Error("a row that names kilometres: its distance may not be in miles");
      if (!jurisdiction) throw new Error("miles with no jurisdiction");
      const milesK = trkMilesOfCell(milesText);
      if (milesK < 0) throw new Error("miles are negative");
      out.rows.push({ rowNumber, jurisdiction, milesK });
    } catch (err) {
      out.problems.push({ rowNumber, reason: err instanceof Error ? err.message : "could not be read" });
    }
  });
  return out;
}
var TRK_FUEL_ROLES = ["date", "jurisdiction", "location", "gallons", "volumeUnit", "amount", "currency", "unit", "card"];
var TRK_FUEL_LABELS = {
  date: "Date",
  jurisdiction: "Jurisdiction (state or province)",
  location: "Location or merchant address",
  gallons: "Gallons",
  volumeUnit: "Volume unit (gallons or litres, row by row)",
  amount: "Amount",
  currency: "Currency of the amount (row by row)",
  unit: "Unit or truck",
  card: "Card or driver"
};
var FUEL_SYNONYMS = {
  date: ["transaction date", "date", "trans date", "purchase date", "posted date"],
  jurisdiction: ["jurisdiction", "state", "state province", "province", "merchant state", "st"],
  location: ["location", "merchant city", "city", "merchant", "site", "merchant name", "station", "address"],
  gallons: ["gallons", "quantity", "qty", "units", "fuel gallons", "volume", "gal", "liters", "litres"],
  volumeUnit: ["uom", "unit of measure", "units of measure", "unit type", "volume unit", "measure", "quantity unit", "fuel uom", "gallons liters", "gallons litres", "liters gallons", "litres gallons", "u m", "um", "u o m"],
  amount: ["total amount", "amount", "total", "net amount", "total cost", "cost", "sale amount", "gross dollars", "total dollars", "gross amount", "net dollars", "dollars"],
  currency: ["currency", "curr", "ccy", "billing currency", "currency code", "transaction currency", "iso currency", "usd cad mxn"],
  unit: ["unit", "unit number", "truck", "vehicle", "vehicle id", "unit id", "truck number"],
  card: ["card", "card number", "driver", "driver name", "card id", "driver id"]
};
var NEVER_THE_AMOUNT = /\b(?:rebate|rebates|fee|fees|surcharge|surcharges|saved|saving|savings|per|ppg|ppu|rate|rates|unit price|unit cost)\b/;
var DISCOUNT = /\b(?:discount|discounts)\b/;
var AFTER_DISCOUNT = /\bafter (?:discount|discounts)\b/;
var TAX = /\b(?:tax|taxes|vat|gst|hst|pst|qst|excise)\b/;
var WITH_TAX = /\b(?:w|with|incl|including|included|inc|after) (?:tax|taxes|vat|gst|hst|pst|qst|excise)\b|\b(?:tax|taxes|vat|gst|hst|pst|qst|excise) (?:included|incl|inc)\b/;
var BEFORE_TAX = /\b(?:before|excl|excluding|ex|pre) (?:tax|taxes|vat|gst|hst|pst|qst|excise)\b/;
var isTaxPart = (n) => TAX.test(n) && !WITH_TAX.test(n) && !BEFORE_TAX.test(n);
var notTheAmount = (n) => NEVER_THE_AMOUNT.test(n) || DISCOUNT.test(n) && !AFTER_DISCOUNT.test(n) || isTaxPart(n);
function trkFuelHasAmountHeader(header) {
  return header.some((h) => {
    const n = sheetNormalizeHeader(h);
    return n !== "" && FUEL_SYNONYMS.amount.some((word) => n === word || ` ${n} `.includes(` ${word} `));
  });
}
function trkFuelAmountColumnChecks(mapping) {
  if (mapping.columns.amount >= 0) return [];
  return [
    {
      id: "trk-fuel-amount-column",
      label: "The fuel file has a column of amounts to add up",
      passed: false,
      severity: "error",
      detail: "no amount column is chosen, so every dollar figure would read $0.00; choose the column that holds the amount"
    }
  ];
}
var GALLON_CELLS = ["g", "gal", "gals", "gallon", "gallons", "us gal", "us gallon", "us gallons"];
var LITRE_CELLS = ["l", "lt", "lts", "ltr", "liter", "liters", "litre", "litres"];
var HEADER_GALLON_WORDS = ["g", "gal", "gals", "gallon", "gallons", "usg"];
var HEADER_LITRE_WORDS = ["l", "lt", "lts", "ltr", "ltrs", "liter", "liters", "litre", "litres"];
var NOT_A_VOLUME = /\b(?:per|price|cost|rate|rates|ppg|ppu|ppl|amount|amt|dollars|tax|taxes|mpg|km|kms|kilometers|kilometres|miles)\b/;
function trkVolumeUnitOfCell(text) {
  const t = text.trim().toLowerCase().replace(/\s+/g, " ");
  if (t === "") return "";
  if (GALLON_CELLS.includes(t)) return "gal";
  if (LITRE_CELLS.includes(t)) return "l";
  return null;
}
function trkVolumeUnitOfHeader(header) {
  const words2 = sheetNormalizeHeader(header).split(" ");
  const gal = words2.some((w) => HEADER_GALLON_WORDS.includes(w));
  const litre = words2.some((w) => HEADER_LITRE_WORDS.includes(w));
  if (gal && litre) return "both";
  if (litre) return "l";
  if (gal) return words2.includes("imp") || words2.includes("imperial") ? "imp" : "gal";
  return "";
}
function trkCurrencyOfCell(text) {
  const t = text.trim().toUpperCase().replace(/\s+/g, "");
  if (t === "") return "";
  if (t === "USD" || t === "US$" || t === "$") return "USD";
  if (t === "CAD" || t === "CDN") return "CAD";
  if (t === "MXN" || t === "EUR" || t === "GBP") return t;
  return null;
}
var HEADER_CURRENCY_MARKS = [
  [/(?<![A-Za-z])(?:USD|US ?\$|\$ ?US|U\.?S\.? dollars?)(?![A-Za-z])|(?<![A-Za-z])U\.?S\.?(?![A-Za-z])/i, "USD"],
  [/(?<![A-Za-z])(?:CAD|CDN|CAN|canadian)(?![A-Za-z])|(?<![A-Za-z])(?:CAN|CA|C) ?\/? ?\$|\$ ?(?:CAD|CDN|CAN|CA|C)(?![A-Za-z])/i, "CAD"],
  [/(?<![A-Za-z])(?:MXN|pesos?|mexican)(?![A-Za-z])|(?<![A-Za-z])MX ?\$|\$ ?MX(?![A-Za-z])/i, "MXN"],
  [/(?<![A-Za-z])(?:EUR|euros?)(?![A-Za-z])/i, "EUR"],
  [/(?<![A-Za-z])GBP(?![A-Za-z])/i, "GBP"]
];
function trkCurrencyOfHeader(header) {
  const named = HEADER_CURRENCY_MARKS.filter(([mark]) => mark.test(header)).map(([, code]) => code);
  if (named.length > 1) return "both";
  return named[0] ?? "";
}
var GENERIC_MONEY_WORDS = /* @__PURE__ */ new Set(["currency", "curr", "cur", "ccy", "code", "type", "iso", "amount", "amt", "total", "cost", "dollars", "value", "usd", "cad", "mxn", "eur", "gbp", "us", "the", "of", "in"]);
var qualifiers = (header) => sheetNormalizeHeader(header).split(" ").filter((w) => w !== "" && !GENERIC_MONEY_WORDS.has(w));
var isCurrencyHeader = (header) => {
  const n = sheetNormalizeHeader(header);
  if (/^usd cad(?: mxn)?$/.test(n)) return true;
  const words2 = n.split(" ").filter(Boolean);
  if (words2.some((w) => ["amount", "amt", "total", "cost", "dollars", "value", "price"].includes(w))) return false;
  while (words2.length > 1 && ["code", "type", "iso"].includes(words2[words2.length - 1])) words2.pop();
  return words2.length > 0 && ["currency", "curr", "cur", "ccy"].includes(words2[words2.length - 1]);
};
var TRK_CURRENCY_UNPAIRED = -2;
var amountColumns = (header) => header.map((h, i) => {
  const n = sheetNormalizeHeader(h);
  return n !== "" && FUEL_SYNONYMS.amount.some((word) => n === word || ` ${n} `.includes(` ${word} `)) && !notTheAmount(n) ? i : -1;
}).filter((i) => i >= 0);
var SIDE_WORDS = [["billing", "billed", "bill"], ["local"], ["transaction", "trans", "txn", "tran"]];
var sidesOf = (header) => new Set(qualifiers(header).map((w) => SIDE_WORDS.findIndex((side) => side.includes(w))).filter((i) => i >= 0));
var namesAnotherSide = (amountHeader, currencyHeader) => {
  const a = sidesOf(amountHeader);
  const b = sidesOf(currencyHeader);
  return a.size > 0 && b.size > 0 && ![...a].some((side) => b.has(side));
};
function trkPairedCurrencyColumn(header, amountCol) {
  const anyCurrency = header.some(isCurrencyHeader);
  const currencyCols = header.map((h, i) => isCurrencyHeader(h) && !notTheAmount(sheetNormalizeHeader(h)) ? i : -1).filter((i) => i >= 0);
  if (currencyCols.length === 0) return anyCurrency ? null : -1;
  const amountQ = qualifiers(header[amountCol] ?? "");
  const shares = (col) => qualifiers(header[col] ?? "").some((w) => amountQ.includes(w));
  if (currencyCols.length === 1) {
    const col = currencyCols[0];
    if (namesAnotherSide(header[amountCol] ?? "", header[col] ?? "")) return null;
    const plain = qualifiers(header[col] ?? "").length === 0 && amountQ.length === 0;
    return plain || shares(col) || amountColumns(header).length <= 1 ? col : null;
  }
  const sharing = currencyCols.filter(shares);
  if (sharing.length === 1) return sharing[0];
  if (sharing.length === 0 && amountQ.length === 0) {
    const plain = currencyCols.filter((col) => qualifiers(header[col] ?? "").length === 0);
    if (plain.length === 1) return plain[0];
  }
  return null;
}
var isCashColumn = (h) => {
  const n = sheetNormalizeHeader(h);
  return /\b(?:cash|advance|advances)\b/.test(n) && !/\b(?:price|per|rate|rates|ppg|ppu)\b/.test(n);
};
var centsOrNull = (cell) => {
  if (cell.trim() === "") return null;
  try {
    return pmCellToCents(cell);
  } catch {
    return null;
  }
};
var NOT_A_TRUCK = /\b(?:price|cost|rate|per|amount|total|ppg|ppu|gallons?|qty|quantity|units|uom|measure|type|odometer|odo|reading|make|model|year|vin|description|desc|class|plate|mpg|miles|mileage|hours|business|org|organization|organisation|department|dept|division|branch|region|center|centre)\b/;
function trkGuessFuelColumns(rows, atHeaderRow) {
  const m = sheetGuessColumns(rows, TRK_FUEL_ROLES, FUEL_SYNONYMS, atHeaderRow);
  const header = rows[m.headerRow] ?? [];
  const columns = { ...m.columns };
  if (columns.volumeUnit < 0) {
    const data = sheetDataRows(rows, m.headerRow);
    const col = header.findIndex((h, i) => i !== columns.gallons && ["unit", "units"].includes(sheetNormalizeHeader(h)) && data.some(({ cells }) => trkVolumeUnitOfCell(sheetCell(cells, i))));
    if (col >= 0) {
      columns.volumeUnit = col;
      if (columns.unit === col) columns.unit = -1;
    }
  }
  if (columns.unit < 0 || NOT_A_TRUCK.test(sheetNormalizeHeader(header[columns.unit] ?? ""))) {
    columns.unit = -1;
    columns.unit = trkPickColumn(header, FUEL_SYNONYMS.unit, trkTaken(columns, "unit"), (n) => !NOT_A_TRUCK.test(n));
  }
  const amountHeader = () => sheetNormalizeHeader(header[columns.amount] ?? "");
  if (columns.amount >= 0 && notTheAmount(amountHeader())) {
    columns.amount = trkPickColumn(header, FUEL_SYNONYMS.amount, trkTaken(columns, "amount"), (n) => !notTheAmount(n));
  }
  if (columns.amount >= 0 && BEFORE_TAX.test(sheetNormalizeHeader(header[columns.amount] ?? ""))) {
    const withTax = trkPickColumn(header, FUEL_SYNONYMS.amount, trkTaken(columns, "amount"), (n) => WITH_TAX.test(n) && !NEVER_THE_AMOUNT.test(n));
    if (withTax >= 0) columns.amount = withTax;
  }
  if (header.some(isCashColumn)) columns.amount = -1;
  const ownCurrency = columns.amount >= 0 ? trkCurrencyOfHeader(header[columns.amount] ?? "") : "";
  const paired = columns.amount < 0 ? -1 : trkPairedCurrencyColumn(header, columns.amount);
  columns.currency = paired ?? (ownCurrency !== "" && ownCurrency !== "both" ? -1 : TRK_CURRENCY_UNPAIRED);
  return { headerRow: m.headerRow, columns };
}
var LITRES_PER_US_GALLON_NANO = 3785411784n;
var TRK_LITRES_PER_US_GALLON = "3.785411784";
function trkLitresToGallonsK(litresK) {
  const n = BigInt(litresK) * 1000000000n;
  const negative = n < 0n;
  const a = negative ? -n : n;
  const q = a / LITRES_PER_US_GALLON_NANO + (2n * (a % LITRES_PER_US_GALLON_NANO) >= LITRES_PER_US_GALLON_NANO ? 1n : 0n);
  return Number(negative ? -q : q);
}
function trkExtractFuelCard(rows, mapping) {
  const c = mapping.columns;
  if (c.gallons < 0) throw new Error(`Choose the column that holds: ${TRK_FUEL_LABELS.gallons}.`);
  const out = { rows: [], problems: [], skipped: [] };
  const header = rows[mapping.headerRow] ?? [];
  const headerUnit = trkVolumeUnitOfHeader(sheetCell(header, c.gallons));
  const headerCurrency = trkCurrencyOfHeader(sheetCell(header, c.amount));
  const data = sheetDataRows(rows, mapping.headerRow);
  const unitCol = c.volumeUnit ?? -1;
  const currencyCol = c.currency ?? -1;
  const isGallons = (cell) => isNumberCell(cell);
  out.problems.push(
    ...trkRowsAboveHeader(rows, mapping.headerRow, () => false, [
      [{ col: c.date, is: isDateCell }, { col: c.gallons, is: isGallons }],
      [{ col: c.jurisdiction, is: isKnownJurisdiction }, { col: c.gallons, is: isGallons }]
    ])
  );
  const gallonsUnit = headerUnit === "" ? "gal" : headerUnit;
  const otherVolumeCols = header.map((h, i) => {
    const unit = trkVolumeUnitOfHeader(h);
    return i !== c.gallons && i !== unitCol && (unit === "gal" || unit === "l") && unit !== gallonsUnit && !NOT_A_VOLUME.test(sheetNormalizeHeader(h)) ? i : -1;
  }).filter((i) => i >= 0);
  const amountCurrency = headerCurrency === "" ? "USD" : headerCurrency;
  const otherAmountCols = c.amount < 0 ? [] : amountColumns(header).filter((i) => i !== c.amount);
  const inAnotherCurrency = (col) => {
    const code = trkCurrencyOfHeader(header[col] ?? "");
    return code !== "" && code !== "both" && code !== amountCurrency;
  };
  const dated = c.date >= 0;
  const keyCols = (cells) => [c.date, c.jurisdiction, c.unit, ...sheetCell(cells, c.jurisdiction) === "" ? [c.location] : []].filter((col) => col >= 0);
  const kinds = data.map(({ cells }) => {
    const dateText = sheetCell(cells, c.date);
    if ((!dateText || isTotalLabel(dateText)) && cells.some(isTotalLabel)) return "total";
    return sheetCell(cells, c.gallons) ? "data" : "none";
  });
  const { first: firstGallons, next: gallonsNext } = trkRowsAhead(kinds);
  const currencyUnpaired = currencyCol === TRK_CURRENCY_UNPAIRED;
  const unitColumnNames = unitCol >= 0 && data.some(({ cells }) => sheetCell(cells, unitCol) !== "");
  const fileHasOtherCurrency = currencyCol >= 0 && data.some(({ cells }) => {
    const code = trkCurrencyOfCell(sheetCell(cells, currencyCol));
    return code !== "" && code !== "USD";
  });
  data.forEach(({ rowNumber, cells }, index) => {
    const gallonsText = sheetCell(cells, c.gallons);
    const dateText = sheetCell(cells, c.date);
    if (kinds[index] === "total") {
      out.skipped.push({ rowNumber, reason: "total line" });
      return;
    }
    if (!gallonsText) {
      const volume = otherVolumeCols.find((col) => /[1-9]/.test(sheetCell(cells, col)));
      const filled = cells.filter((cell) => cell.trim() !== "");
      const wordsAlone = filled.some((cell) => /[A-Za-z]/.test(cell)) && !filled.some((cell) => /\d/.test(cell));
      if (volume !== void 0) {
        out.problems.push({ rowNumber, reason: `no gallons in the "${sheetCell(header, c.gallons)}" column, and the "${sheetCell(header, volume)}" column holds a volume` });
      } else if (dated && !readsAsDate(dateText) && wordsAlone && firstGallons >= 0 && firstGallons < index && gallonsNext[index]) {
        out.problems.push({ rowNumber, reason: `a line with no date and no gallons between purchases ("${filled.join(" ")}"): the rows under it may be a section the reader cannot place` });
      } else {
        out.skipped.push({ rowNumber, reason: "no gallons" });
      }
      return;
    }
    try {
      if (trkHasRowTotal(cells, keyCols(cells))) throw new Error("a row with a total word in it: it may repeat purchases already read");
      if (c.date >= 0 && !dateText) throw new Error("gallons with no date");
      const place = sheetCell(cells, c.location);
      const row = {
        rowNumber,
        date: dateText ? pmCellToIsoDate(dateText) : "",
        jurisdiction: trkJurisdictionCode(sheetCell(cells, c.jurisdiction)) || trkJurisdictionFromLocation(place),
        location: place,
        unit: sheetCell(cells, c.unit),
        card: sheetCell(cells, c.card),
        gallonsK: 0,
        amount: 0
      };
      const unitText = sheetCell(cells, unitCol);
      const cellUnit = trkVolumeUnitOfCell(unitText);
      if (cellUnit === null) throw new Error(`the volume unit "${unitText}" is not a gallon or litre word`);
      let volumeUnit;
      if (cellUnit !== "" && headerUnit !== "" && headerUnit !== "both" && headerUnit !== cellUnit) throw new Error(`the unit cell says "${unitText}" and the volume column's header says otherwise`);
      if (cellUnit !== "") volumeUnit = cellUnit;
      else if (unitColumnNames) throw new Error("no volume unit, where the unit column names one on other rows");
      else if (headerUnit === "both") throw new Error("the volume column is headed for gallons or litres and the row does not say which");
      else if (headerUnit === "imp") throw new Error("the volume is in imperial gallons, which are not read");
      else if (headerUnit !== "") volumeUnit = headerUnit;
      else volumeUnit = "gal";
      if (volumeUnit === "l") {
        row.litresK = scaledParseNumber(gallonsText, 3, "litres");
        row.gallonsK = trkLitresToGallonsK(row.litresK);
      } else {
        row.gallonsK = scaledParseNumber(gallonsText, 3, "gallons");
      }
      const amountText = sheetCell(cells, c.amount);
      const cents = amountText ? pmCellToCents(amountText) : 0;
      const elsewhere = cents === 0 ? otherAmountCols.find((col) => Boolean(centsOrNull(sheetCell(cells, col)))) : void 0;
      if (elsewhere !== void 0) {
        throw new Error(`no amount in the "${sheetCell(header, c.amount)}" column, and the "${sheetCell(header, elsewhere)}" column holds one${inAnotherCurrency(elsewhere) ? " in another currency" : ""}`);
      }
      if (cents !== 0) {
        if (currencyUnpaired) throw new Error("the file has a currency column that could not be told to belong to the amount column: choose it, or none");
        const currencyText = sheetCell(cells, currencyCol);
        const cellCurrency = trkCurrencyOfCell(currencyText);
        if (cellCurrency === null) throw new Error(`the currency "${currencyText}" is not a currency code`);
        let currency;
        if (cellCurrency !== "" && headerCurrency !== "" && headerCurrency !== "both" && headerCurrency !== cellCurrency) throw new Error(`the currency cell says "${currencyText}" and the amount column's header names another`);
        if (cellCurrency !== "") currency = cellCurrency;
        else if (headerCurrency === "both") throw new Error("the amount column is headed for more than one currency and the row does not say which");
        else if (headerCurrency !== "") currency = headerCurrency;
        else if (fileHasOtherCurrency) throw new Error("no currency, in a file whose other rows are in another currency");
        else currency = "USD";
        if (currency === "USD") {
          row.amount = cents;
        } else {
          row.currency = currency;
          row.currencyAmount = cents;
        }
      }
      out.rows.push(row);
    } catch (err) {
      out.problems.push({ rowNumber, reason: err instanceof Error ? err.message : "could not be read" });
    }
  });
  return out;
}
function trkRowList(items) {
  const MAX = 12;
  return `${items.slice(0, MAX).join("; ")}${items.length > MAX ? `; and ${items.length - MAX} more` : ""}`;
}
function trkFuelReadChecks(rows, withAmounts = true) {
  const out = [];
  const litres = rows.filter((r) => r.litresK !== void 0);
  if (litres.length > 0) {
    out.push({
      id: "trk-fuel-litres",
      label: "Every volume was written in US gallons",
      passed: false,
      severity: "warning",
      detail: `${litres.length} row(s) were written in litres and are counted in US gallons at exactly ${TRK_LITRES_PER_US_GALLON} litres to the gallon, rounded to 3 decimals: ${trkRowList(litres.map((r) => `row ${r.rowNumber}, ${scaledFormat(r.litresK, 3)} litres = ${scaledFormat(r.gallonsK, 3)} gallons`))}`
    });
  }
  const other = withAmounts ? rows.filter((r) => r.currency !== void 0) : [];
  if (other.length > 0) {
    const byCurrency = /* @__PURE__ */ new Map();
    for (const r of other) {
      const entry = byCurrency.get(r.currency) ?? { total: 0n, rows: [] };
      entry.total += BigInt(r.currencyAmount ?? 0);
      entry.rows.push(r.rowNumber);
      byCurrency.set(r.currency, entry);
    }
    const parts = [...byCurrency].map(([code, e]) => `${code} ${scaledFormat(e.total, 2)} on row(s) ${e.rows.slice(0, 20).join(", ")}${e.rows.length > 20 ? ` and ${e.rows.length - 20} more` : ""}`);
    out.push({
      id: "trk-fuel-currency",
      label: "Every amount is in US dollars",
      passed: false,
      severity: "warning",
      detail: `${other.length} row(s) have an amount in another currency; their gallons are counted and their amounts are in no dollar total: ${parts.join("; ")}`
    });
  }
  return out;
}
function trkParseRateText(text) {
  const out = { rates: [], problems: [] };
  const lines = text.split(/\r?\n/);
  let first = true;
  lines.forEach((line, index) => {
    const parts = line.trim().split(/\s*[\t,]\s*|\s+/).filter((p) => p !== "");
    if (parts.length === 0) return;
    const isFirst = first;
    first = false;
    const rateText = parts[parts.length - 1].replace(/^\$/, "");
    const jurisdiction = trkJurisdictionCode(parts.length > 2 ? parts.slice(0, -1).join(" ") : parts[0]);
    try {
      if (parts.length < 2) throw new Error("needs a jurisdiction and a rate");
      const rateTenThousandths = scaledParseNumber(rateText, 4, "rate");
      if (rateTenThousandths < 0) throw new Error("rate is negative");
      out.rates.push({ jurisdiction, rateTenThousandths });
    } catch (err) {
      if (isFirst && !/\d/.test(rateText)) return;
      out.problems.push({ rowNumber: index + 1, reason: err instanceof Error ? err.message : "could not be read" });
    }
  });
  return out;
}

export {
  parseAmount,
  toDecimal,
  formatUSD,
  sum,
  CheckList,
  passedAll,
  failures,
  warnings,
  certify,
  certificateText,
  pmNormalizeHeader,
  sheetIsTotalWord,
  sheetRowChecks,
  sheetNormalizeHeader,
  sheetGuessColumns,
  sheetDataRows,
  sheetCell,
  scaledParseNumber,
  scaledFormat,
  trkJurisdiction,
  trkJurisdictionCode,
  trkJurisdictionFromLocation,
  trkIsKnownJurisdiction,
  trkHasTotalWord,
  trkIsExactTotal,
  trkHasRowTotal,
  trkKeyColumns,
  trkRepeatedBlocks,
  trkIsKilometreCell,
  trkRowsAhead,
  TRK_MILES_ROLES,
  TRK_MILES_LABELS,
  trkGuessMilesColumns,
  trkRowsAboveHeader,
  trkIsStateCell,
  trkIsDateCell,
  trkIsMilesCell,
  trkIsNumberCell,
  trkExtractMiles,
  TRK_FUEL_ROLES,
  TRK_FUEL_LABELS,
  trkFuelHasAmountHeader,
  trkFuelAmountColumnChecks,
  TRK_CURRENCY_UNPAIRED,
  trkGuessFuelColumns,
  TRK_LITRES_PER_US_GALLON,
  trkLitresToGallonsK,
  trkExtractFuelCard,
  trkFuelReadChecks,
  trkParseRateText
};
