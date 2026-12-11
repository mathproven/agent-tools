// Mathproven agent tools 0.1.10. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
// packages/core/src/construction/usStates.ts
var US_STATES = [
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
  ["WY", "Wyoming"]
];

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
function percentToBasisPoints(percent) {
  const s = String(percent).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) throw new AmountError(`not a valid percent: "${percent}"`);
  const [whole = "0", frac = ""] = s.split(".");
  return Number(whole) * 100 + Number((frac + "00").slice(0, 2));
}

// packages/core/src/csv.ts
var PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;
var FORMULA_START = /^[=+\-@\t\r]/;
function guardCell(value) {
  if (PLAIN_NUMBER.test(value)) return value;
  return FORMULA_START.test(value) ? `'${value}` : value;
}
function encodeCell(cell, formulaGuard) {
  if (cell === null || cell === void 0) return "";
  let s = typeof cell === "number" ? String(cell) : cell;
  if (formulaGuard) s = guardCell(s);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function toCsv(rows, options = {}) {
  const guard = options.formulaGuard ?? true;
  const eol = options.lineEnding ?? "\r\n";
  return rows.map((row) => row.map((c) => encodeCell(c, guard)).join(",")).join(eol) + eol;
}
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  const src = text.charCodeAt(0) === 65279 ? text.slice(1) : text;
  while (i < src.length) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"' && /^[ \t]*$/.test(field)) {
      field = "";
      inQuotes = true;
      i++;
      continue;
    }
    if (ch === ",") {
      row.push(field);
      field = "";
      i++;
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      if (ch === "\r" && src[i + 1] === "\n") i++;
      i++;
      continue;
    }
    field += ch;
    i++;
  }
  if (inQuotes) throw new Error("CSV ends inside a quoted field");
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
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
function pmDaysBetween(from, to) {
  if (!isIsoDate(from) || !isIsoDate(to)) throw new Error(`not a valid date: "${isIsoDate(from) ? to : from}"`);
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}
function pmAddDays(date, days) {
  if (!isIsoDate(date)) throw new Error(`not a valid date: "${date}"`);
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}
function pmNormalizeHeader(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// packages/core/src/ecommerce/cells.ts
function ecCellToIsoDate(raw, order = "mdy") {
  const s = raw.trim();
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(\s.*)?$/.exec(s);
  if (m) return pmCellToIsoDate(order === "dmy" ? `${m[2]}/${m[1]}/${m[3]}` : `${m[1]}/${m[2]}/${m[3]}`);
  const named = /^([A-Za-z]{3,9}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4})\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp]\.?[Mm]\.?)?(?:\s+[A-Za-z]{2,5})?$/.exec(s);
  if (named) return pmCellToIsoDate(named[1]);
  return pmCellToIsoDate(s);
}
function fromDecimalComma(s) {
  const m = /\d[\d.,]*/.exec(s);
  if (!m) return s;
  const body = m[0];
  if (!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?$/.test(body)) throw new Error(`not an amount with a decimal comma: "${s}"`);
  return s.slice(0, m.index) + body.replace(/\./g, "").replace(",", ".") + s.slice(m.index + body.length);
}
function ecMoneyCell(raw, decimalComma = false) {
  const s = (raw ?? "").trim();
  if (s === "" || /^[-–—]+$/.test(s)) return void 0;
  return pmCellToCents(decimalComma ? fromDecimalComma(s) : s);
}
function ecDescriptionAmount(description) {
  const found = description.match(/\$\s?\d[\d,]*(?:\.\d{2})?/g) ?? [];
  if (found.length !== 1) return void 0;
  try {
    return parseAmount(found[0].replace(/\s/g, ""));
  } catch {
    return void 0;
  }
}
var EC_CATEGORIES = ["sale", "shipping", "tax", "fee", "refund", "adjustment", "payout"];
var EC_CATEGORY_LABELS = {
  sale: "Sales",
  shipping: "Shipping charged to buyers",
  tax: "Tax collected",
  fee: "Fees",
  refund: "Refunds",
  adjustment: "Adjustments",
  payout: "Deposits or payouts to the bank"
};
function ecNormalizeType(typeText) {
  return pmNormalizeHeader(typeText);
}
function ecGuessCategory(typeText) {
  const t = ` ${ecNormalizeType(typeText)} `;
  const has = (...words) => words.some((w) => t.includes(` ${w} `));
  if (has("refund", "refunds", "refunded", "return", "chargeback")) return "refund";
  if (has("deposit", "deposits", "payout", "payouts", "transfer", "disbursement", "withdrawal")) return "payout";
  if (has("fee", "fees", "marketing", "advertising", "ads", "listing", "commission", "subscription", "label", "labels", "postage")) return "fee";
  if (has("tax", "taxes", "vat", "gst")) return "tax";
  if (has("shipping", "delivery")) return "shipping";
  if (has("sale", "sales", "order", "orders", "payment", "charge")) return "sale";
  return "adjustment";
}
function ecFeeLabel(category, typeText, description) {
  const type = typeText.trim() || EC_CATEGORY_LABELS[category];
  if (category !== "fee") return `Fees on ${type} rows`;
  const head = description.split(":")[0].trim();
  return head || type;
}
function ecBalanceChainCheck(lines, setAside = [], openingBalance, unread = []) {
  const groups = /* @__PURE__ */ new Map();
  const group = (currency) => {
    const key = currency ?? "";
    const g = groups.get(key) ?? { rows: [], loose: [] };
    groups.set(key, g);
    return g;
  };
  const strays = [
    ...setAside.filter((s) => s.currency === void 0 && s.date !== void 0 && s.net !== void 0).map((s) => ({ rowNumber: s.rowNumber, date: s.date, net: s.net, why: s.reason, inBlankWalk: true })),
    ...unread.filter((p) => p.date !== void 0 && p.net !== void 0).map((p) => ({ rowNumber: p.rowNumber, date: p.date, net: p.net, why: p.reason, inBlankWalk: false }))
  ];
  for (const l of lines) {
    if (l.balance !== void 0 && /^\d{4}-\d{2}-\d{2}$/.test(l.date)) group(l.currency).rows.push({ rowNumber: l.rowNumber, date: l.date, net: l.amount + l.fees, balance: l.balance, read: true });
  }
  for (const s of setAside) {
    if (s.date === void 0 || s.net === void 0) continue;
    if (s.balance !== void 0) group(s.currency).rows.push({ rowNumber: s.rowNumber, date: s.date, net: s.net, balance: s.balance, read: false });
    else group(s.currency).loose.push(s);
  }
  if (![...groups.values()].some((g) => g.rows.some((r) => r.read))) return void 0;
  const walk = (blocks, between, farBetween) => {
    const out = { errors: [], unexplained: [] };
    let prev = openingBalance;
    let last;
    for (const block of blocks) {
      const pool = [...block];
      while (pool.length > 0) {
        if (prev === void 0) {
          const reads = pool.filter((r) => r.read);
          const start = reads.find((r) => !pool.some((o) => o !== r && o.balance + r.net === r.balance)) ?? reads[0] ?? pool[0];
          pool.splice(pool.indexOf(start), 1);
          if (start.read && out.firstUnchecked === void 0) out.firstUnchecked = start.rowNumber;
          prev = start.balance;
          last = start;
          continue;
        }
        const p = prev;
        const fits = pool.find((r) => r.read && p + r.net === r.balance) ?? pool.find((r) => !r.read && r.balance === p) ?? pool.find((r) => !r.read && p + r.net === r.balance);
        if (fits) {
          pool.splice(pool.indexOf(fits), 1);
          if (!fits.read && fits.net !== 0 && fits.balance !== p) out.errors.push(`row ${fits.rowNumber} is set aside, but its balance moved by its own net: money that moved was not read`);
          prev = fits.balance;
          last = fits;
          continue;
        }
        const next = pool.find((r) => r.read);
        if (!next) break;
        pool.splice(pool.indexOf(next), 1);
        const gap = next.balance - next.net - p;
        const near = between(last, next);
        const total = near.reduce((a, s) => a + s.net, 0);
        const one = near.find((s) => s.net === gap);
        const far = farBetween(last, next);
        const farTotal = far.reduce((a, s) => a + s.net, 0);
        const farOne = far.find((s) => s.net === gap);
        if (near.length > 0 && (total === gap || one)) {
          const named = total === gap ? near : [one];
          out.errors.push(`the balance before row ${next.rowNumber} moved by the net of set-aside row${named.length === 1 ? "" : "s"} ${named.map((s) => s.rowNumber).join(", ")}: money that moved was not read`);
        } else if (far.length > 0 && (farTotal === gap || farOne)) {
          const named = farTotal === gap ? far : [farOne];
          out.errors.push(`the balance before row ${next.rowNumber} moved by the net of row${named.length === 1 ? "" : "s"} ${named.map((s) => s.rowNumber).join(", ")} (left out of every total: ${[...new Set(named.map((s) => s.why))].join("; ")}): money that moved was not read`);
        } else if (near.length === 0) out.errors.push(`row ${next.rowNumber}'s balance is not the balance before it plus its net (off by ${formatUSD(gap)})`);
        else out.unexplained.push(`row ${next.rowNumber} (off by ${formatUSD(gap)}, with set-aside row${near.length === 1 ? "" : "s"} ${near.map((s) => s.rowNumber).join(", ")} between)`);
        prev = next.balance;
        last = next;
      }
    }
    return out;
  };
  const walks = [];
  for (const kind of ["file", "reverse", "date"]) {
    const total = { errors: [], unexplained: [] };
    for (const [key, g] of groups) {
      if (!g.rows.some((r) => r.read)) continue;
      const byFile = [...g.rows].sort((a, b) => a.rowNumber - b.rowNumber);
      const own = strays.filter((s) => key !== "" || !s.inBlankWalk);
      let w;
      if (kind !== "date") {
        const ordered = kind === "file" ? byFile : [...byFile].reverse();
        const lies = (n, last, next) => last === void 0 ? kind === "file" ? n < next.rowNumber : n > next.rowNumber : n > Math.min(last.rowNumber, next.rowNumber) && n < Math.max(last.rowNumber, next.rowNumber);
        w = walk(
          ordered.map((r) => [r]),
          (last, next) => g.loose.filter((s) => lies(s.rowNumber, last, next)),
          (last, next) => own.filter((s) => lies(s.rowNumber, last, next))
        );
      } else {
        const newestFirst = byFile.length > 1 && byFile[0].date > byFile[byFile.length - 1].date;
        const dates = [...new Set(g.rows.map((r) => r.date))].sort();
        const blocks = dates.map((d) => (newestFirst ? [...byFile].reverse() : byFile).filter((r) => r.date === d));
        w = walk(
          blocks,
          (last, next) => g.loose.filter((s) => s.date >= (last?.date ?? "") && s.date <= next.date),
          (last, next) => own.filter((s) => s.date >= (last?.date ?? "") && s.date <= next.date)
        );
      }
      total.errors.push(...w.errors);
      total.unexplained.push(...w.unexplained);
      if (total.firstUnchecked === void 0 && w.firstUnchecked !== void 0) total.firstUnchecked = w.firstUnchecked;
    }
    walks.push(total);
  }
  const score = (w) => w.errors.length * 2 + w.unexplained.length;
  const best = walks.reduce((a, b) => score(b) < score(a) ? b : a);
  const covered = openingBalance === void 0 && best.firstUnchecked !== void 0 ? ` Row ${best.firstUnchecked}, the first, is checked only against the opening balance, which was not typed.` : "";
  const label = "Each row's balance is the balance before it plus the row's net (the file's own balance column)";
  if (best.errors.length > 0) {
    const more = best.unexplained.length ? ` Also not explained: ${best.unexplained.slice(0, 3).join("; ")}.` : "";
    return { id: "balance-chain", label, passed: false, severity: "error", detail: `${plural(best.errors.length, "break")}: ${best.errors.slice(0, 3).join("; ")}${best.errors.length > 3 ? "; …" : ""}.${more}${covered}` };
  }
  if (best.unexplained.length > 0) {
    return { id: "balance-chain", label, passed: false, severity: "warning", detail: `${plural(best.unexplained.length, "break")} with set-aside rows between that do not make up the difference: ${best.unexplained.slice(0, 3).join("; ")}${best.unexplained.length > 3 ? "; …" : ""}. Whether the balance moves on such rows is not known, so this is a warning; check those rows.${covered}` };
  }
  return { id: "balance-chain", label: `${label}${covered ? `.${covered}` : ""}`, passed: true, severity: "error" };
}
function ecLaterStatusCheck(lines) {
  const found = lines.filter((l) => l.laterStatus);
  if (found.length === 0) return void 0;
  const statuses = [...new Set(found.map((l) => l.laterStatus))].join(", ");
  const rows = found.slice(0, 5).map((l) => l.rowNumber).join(", ");
  return {
    id: "status-changed-rows",
    label: "Every row read has the status Completed",
    passed: false,
    severity: "warning",
    detail: `${plural(found.length, "row")} read with the status ${statuses} (row${found.length === 1 ? "" : "s"} ${rows}${found.length > 5 ? ", …" : ""}): each is read as money that moved, and what was given back or reversed is read from its own row. The download does not say whether such a row's gross is before or after that, so compare the month's sales with the account's own summary.`
  };
}
function ecSetAsideCounts(rows) {
  const counts = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const c = counts.get(r.reason) ?? { reason: r.reason, rows: 0 };
    c.rows += 1;
    counts.set(r.reason, c);
  }
  return [...counts.values()];
}
function ecSetAsideCheck(counts) {
  if (counts.length === 0) return void 0;
  const total = counts.reduce((a, c) => a + c.rows, 0);
  const list = counts.map((c) => `${c.reason}: ${plural(c.rows, "row")}`).join("; ");
  return { id: "rows-set-aside", label: "Every row with data is in the totals", passed: false, severity: "warning", detail: `${plural(total, "row")} left out on purpose and in no total, each listed with its reason: ${list}.` };
}
function ecConversionCheck(conversions) {
  if (!conversions || conversions.rows === 0) return void 0;
  return {
    id: "conversion-rows",
    label: "No row is a currency conversion",
    passed: false,
    severity: "warning",
    detail: `${plural(conversions.rows, "row")} ${conversions.rows === 1 ? "is a currency conversion" : "are currency conversions"} ("${conversions.typeText}"), counted under its row type, which starts as an adjustment: the file does not say what was converted (a sale received in another currency, or money moved between balances). Change what the type counts as if it is something else.`
  };
}
function ecConversionRows(lines) {
  const found = lines.filter((l) => ecNormalizeType(l.typeText).includes("currency conversion"));
  return { rows: found.length, typeText: found[0] ? found[0].typeText.replace(/\s*\(money (?:in|out)\)$/, "") : "" };
}
var plural = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
function ecCurrencyCode(raw) {
  const s = raw.trim().toUpperCase();
  return s === "$" || s === "US$" ? "USD" : s;
}
function ecFileCurrencies(rows, mapping) {
  const col = mapping.currency;
  if (col === void 0 || col < 0) return [];
  const counts = /* @__PURE__ */ new Map();
  for (const row of rows.slice(mapping.headerRow + 1)) {
    if (row.every((cell) => cell.trim() === "")) continue;
    const code = ecCurrencyCode(row[col] ?? "");
    if (ecIsCurrencyCode(code)) counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  return [...counts.entries()].map(([currency, n]) => ({ currency, rows: n })).sort((a, b) => a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : 0);
}
function ecIsCurrencyCode(code) {
  return /^[A-Z]{3}$/.test(code);
}
function ecCurrencyProblem(row, mapping) {
  if (mapping.currency === void 0 || mapping.currency < 0) return "";
  const text = (row[mapping.currency] ?? "").trim();
  return text === "" || ecIsCurrencyCode(ecCurrencyCode(text)) ? "" : `the currency "${text}" is not a three-letter currency code`;
}
function ecSettlementCurrenciesRefusal(codes) {
  return `This settlement report holds settlements in more than one currency (${codes.join(", ")}). Each settlement writes its currency only on its total row, so one currency's rows cannot be picked out: download one settlement at a time.`;
}
var EC_NO_CURRENCY_PROBLEM = "no currency written, and this download writes one on every row";
function ecCurrencySetAside(row, mapping, codesWritten = 0) {
  if (mapping.currency === void 0 || mapping.currency < 0) return "";
  const chosen = ecCurrencyCode(mapping.chosenCurrency ?? "");
  const code = ecCurrencyCode(row[mapping.currency] ?? "");
  if (code !== "" && !ecIsCurrencyCode(code)) return "";
  if (code !== "") return chosen !== "" && code !== chosen ? `in ${code}, not the currency chosen (${chosen})` : "";
  if (mapping.layout === "activity-download" || mapping.layout === "settlement-report" || codesWritten === 0) return "";
  if (chosen !== "") return `no currency written, so not known to be in ${chosen}, the currency chosen`;
  return codesWritten > 1 ? `no currency written, in a file of ${codesWritten} currencies` : "";
}
function ecCurrencyMissing(row, mapping) {
  return mapping.layout === "activity-download" && mapping.currency !== void 0 && mapping.currency >= 0 && (row[mapping.currency] ?? "").trim() === "";
}
function ecCurrencyCounts(lines) {
  const counts = /* @__PURE__ */ new Map();
  for (const line of lines) {
    if (!line.currency) continue;
    const c = counts.get(line.currency) ?? { currency: line.currency, rows: 0, net: 0 };
    c.rows += 1;
    c.net += line.amount + line.fees;
    counts.set(line.currency, c);
  }
  return [...counts.values()].sort((a, b) => a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : 0);
}
function ecOneCurrencyCheck(counts, conversions = { rows: 0, typeText: "" }, chosen = "", settlementReport = false) {
  if (counts.length === 0) return void 0;
  const list = counts.map((c) => `${c.currency} (${plural(c.rows, "row")})`).join(", ");
  const pick = ecCurrencyCode(chosen);
  if (pick !== "") {
    if (counts.every((c) => c.currency === pick)) return { id: "one-currency", label: `Every row read that writes a currency is in the currency chosen: ${pick}`, passed: true, severity: "error" };
    return { id: "one-currency", label: "Every row read that writes a currency is in the currency chosen", passed: false, severity: "error", detail: `The currency chosen is ${pick}, but the rows read are in ${list}. Only the chosen currency's rows can be added together.` };
  }
  if (counts.length === 1) return { id: "one-currency", label: `Every row with a currency is in one currency: ${counts[0].currency}`, passed: true, severity: "error" };
  const how = "Read one currency's rows at a time: where the tool offers a choice of currency, choose one (the rows in every other currency are then listed and left out of every total); otherwise open a copy that holds only one currency's rows";
  const why = settlementReport ? " Each settlement writes its currency only on its total row, so the rows cannot be split by currency: download one settlement at a time." : conversions.rows > 0 ? ` ${plural(conversions.rows, "row")} ${conversions.rows === 1 ? "is a currency conversion" : "are currency conversions"} ("${conversions.typeText}"): each conversion is written as one row in each currency, so a file with conversions holds both. ${how}; the conversion rows in that currency are still read under their type and named in a warning.` : ` ${how}.`;
  return { id: "one-currency", label: "Every row with a currency is in one currency", passed: false, severity: "error", detail: `The rows are in ${counts.length} currencies, so their amounts cannot be added together: ${list}.${why}` };
}
function ecCurrencyShownCheck(counts) {
  if (counts.length !== 1 || counts[0].currency === "USD") return void 0;
  const code = counts[0].currency;
  return { id: "currency-shown", label: "The figures are in US dollars", passed: false, severity: "warning", detail: `Every amount in this file is in ${code}. The figures are ${code} amounts, although they are shown with a $ sign.` };
}
function ecUnlistedTypeCounts(lines) {
  const counts = /* @__PURE__ */ new Map();
  for (const line of lines) {
    if (!line.unlistedType) continue;
    const key = `${ecNormalizeType(line.typeText)}\0${line.category}`;
    const c = counts.get(key) ?? { typeText: line.typeText, rows: 0, category: line.category };
    c.rows += 1;
    counts.set(key, c);
  }
  return [...counts.values()];
}
function ecUnlistedTypesCheck(counts) {
  if (counts.length === 0) return void 0;
  const list = counts.map((c) => `${c.typeText} (${plural(c.rows, "row")}, counted as ${EC_CATEGORY_LABELS[c.category].toLowerCase()})`).join(", ");
  return { id: "unlisted-types", label: "Every row type is one the tool knows", passed: false, severity: "warning", detail: `Row types this report has that the tool does not list, counted as shown and never guessed from their words: ${list}. Change what each counts as if it is something else.` };
}
function ecFileChecks(facts) {
  const currencies = facts.currencies ?? [];
  return [ecOneCurrencyCheck(currencies, facts.conversions, facts.chosenCurrency, facts.settlementReport === true), ecCurrencyShownCheck(currencies), ecUnlistedTypesCheck(facts.unlistedTypes ?? []), ecConversionCheck(facts.conversions), ecSetAsideCheck(facts.setAside ?? [])].filter((c) => c !== void 0);
}
function ecLineParts(line) {
  const parts = [];
  if (line.parts) {
    for (const p of line.parts) if (p.amount !== 0) parts.push({ ...p });
  } else if (line.amount !== 0) parts.push(line.category === "fee" ? { category: "fee", feeType: line.feeType, amount: line.amount } : { category: line.category, amount: line.amount });
  if (line.fees !== 0) parts.push(line.category === "tax" ? { category: "tax", amount: line.fees } : { category: "fee", feeType: line.feeType, amount: line.fees });
  return parts;
}
function ecJournalLine(account, amount, normal) {
  if (amount === 0) return [];
  const onDebit = normal === "debit" === amount > 0;
  return [{ account, debit: onDebit ? Math.abs(amount) : 0, credit: onDebit ? 0 : Math.abs(amount) }];
}
var EC_DEFAULT_ACCOUNTS = {
  sale: "Sales",
  shipping: "Shipping income",
  tax: "Sales tax collected",
  fee: "Marketplace fees",
  refund: "Refunds",
  adjustment: "Marketplace adjustments",
  payout: "Bank account",
  balance: "Marketplace balance"
};
function matchHeaders(header, order, synonyms, moneyRoles, refuse = {}) {
  const NOT_MONEY = /\b(date|id|code|reference|number|status|type|currency|name|state|province|region)\b/;
  const NOT_LABEL = /\b(amount|total|subtotal|tax|taxes|fee|fees|price)\b/;
  const names = header.map(pmNormalizeHeader);
  const found = Object.fromEntries(order.map((r) => [r, -1]));
  const taken = /* @__PURE__ */ new Set();
  for (const exact of [true, false]) {
    for (const role of order) {
      if (found[role] >= 0) continue;
      search: for (const syn of synonyms[role]) {
        for (let i = 0; i < names.length; i++) {
          const name = names[i];
          if (taken.has(i) || name === "" || refuse[role]?.test(name)) continue;
          const allowed = role === "date" || !(moneyRoles.has(role) ? NOT_MONEY : NOT_LABEL).test(name);
          if (exact ? name === syn : ` ${name} `.includes(` ${syn} `) && allowed) {
            found[role] = i;
            taken.add(i);
            break search;
          }
        }
      }
    }
  }
  return found;
}
function bestHeaderRow(rows, order, synonyms, moneyRoles, atHeaderRow, refuse = {}) {
  if (atHeaderRow !== void 0) return { headerRow: atHeaderRow, columns: matchHeaders(rows[atHeaderRow] ?? [], order, synonyms, moneyRoles, refuse) };
  const score = (columns) => Object.values(columns).filter((c) => c >= 0).length;
  const firstFilled = Math.max(0, rows.findIndex((r) => r.some((c) => c.trim() !== "")));
  let best = { headerRow: firstFilled, columns: matchHeaders(rows[firstFilled] ?? [], order, synonyms, moneyRoles, refuse) };
  rows.slice(0, 25).forEach((row, i) => {
    const columns = matchHeaders(row, order, synonyms, moneyRoles, refuse);
    if (score(columns) > score(best.columns)) best = { headerRow: i, columns };
  });
  return best;
}
function ecSplitTextRows(text) {
  const src = text.charCodeAt(0) === 65279 ? text.slice(1) : text;
  const lines = src.split(/\r?\n/);
  const first = lines.find((l) => l.trim() !== "") ?? "";
  const tabbed = first.split("	").length > (parseCsv(first)[0]?.length ?? 1);
  if (!tabbed) return parseCsv(src);
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  const unquote = (cell) => /^"[\s\S]*"$/.test(cell) && cell.length >= 2 ? cell.slice(1, -1).replace(/""/g, '"') : cell;
  return lines.map((l) => l.split("	").map(unquote));
}
function ecHeaderList(rows, headerRow) {
  const names = (rows[headerRow] ?? []).map((c) => c.trim()).filter(Boolean);
  if (names.length === 0) return "the header row is empty";
  return `headers found: ${names.slice(0, 12).join(", ")}${names.length > 12 ? ", …" : ""}`;
}
var EC_LEDGER_ROLES = ["date", "type", "description", "amount", "fees", "net"];
var EC_LEDGER_LABELS = {
  date: "Date",
  type: "Row type",
  description: "Title or description",
  amount: "Amount",
  fees: "Fees (and taxes) column",
  net: "Net"
};
var EC_PAYOUT_ID_HEADERS = ["automatic payout id", "payout id"];
var EC_PAYOUT_DATE_HEADERS = ["automatic payout effective at", "automatic payout effective at utc", "payout date"];
function exactColumn(header, names) {
  const found = header.map(pmNormalizeHeader);
  for (const name of names) {
    const i = found.indexOf(name);
    if (i >= 0) return i;
  }
  return -1;
}
function ecPayoutIdColumn(header) {
  return exactColumn(header, EC_PAYOUT_ID_HEADERS);
}
function ecPayoutDateColumn(header) {
  return exactColumn(header, EC_PAYOUT_DATE_HEADERS);
}
var EC_SQUARE_TRANSACTIONS_REFUSAL = "This is a point-of-sale transactions export (Gross Sales, Total Collected, Net Total). Its totals mix cash and gift card tenders that never reach a payout (a gift card sale and the payment made with that card are both in it), so it is not read here. Its item detail export, one row per item sold, is read on the sales by product page.";
function ecIsSquareTransactions(header) {
  const names = new Set(header.map(pmNormalizeHeader));
  return ["gross sales", "total collected", "net total"].every((n) => names.has(n));
}
var EC_CURRENCY_HEADERS = ["currency", "currency code", "currency iso code", "iso currency code"];
function ecCurrencyColumn(header) {
  const names = header.map(pmNormalizeHeader);
  for (const name of EC_CURRENCY_HEADERS) {
    const i = names.indexOf(name);
    if (i >= 0) return i;
  }
  return -1;
}
var LEDGER_SYNONYMS = {
  date: ["date", "transaction date", "posted date", "created", "created at", "transaction creation date", "payout date"],
  type: ["reporting category", "type", "transaction type", "entry type", "activity type", "event type", "category"],
  fees: ["fees taxes", "fees and taxes", "fees", "fee", "total fees", "fee amount"],
  net: ["net", "net amount", "net total"],
  amount: ["amount", "gross", "gross amount", "transaction amount", "total"],
  description: ["title", "description", "details", "info", "item title", "memo", "name"]
};
var LEDGER_ORDER = ["date", "type", "fees", "net", "amount", "description"];
var LEDGER_MONEY = /* @__PURE__ */ new Set(["amount", "fees", "net"]);
var LEDGER_REFUSE = { type: /\b(tender|tenders|card|cards|brand|brands|method|methods)\b/ };
var STRIPE_CATEGORIES = new Map([
  ["charge", "sale"],
  ["charge failure", "sale"],
  ["partial capture reversal", "sale"],
  ["refund", "refund"],
  ["refund failure", "refund"],
  ["dispute", "adjustment"],
  ["dispute reversal", "adjustment"],
  ["fee", "fee"],
  ["tax", "fee"],
  ["network cost", "fee"],
  ["payout", "payout"],
  ["payout reversal", "payout"],
  ["topup", "payout"],
  ["topup reversal", "payout"],
  ...[
    "payout minimum balance hold",
    "payout minimum balance release",
    "transfer",
    "transfer reversal",
    "connect collection transfer",
    "platform earning",
    "platform earning refund",
    "risk reserved funds",
    "connect reserved funds",
    "financing payout",
    "financing payout reversal",
    "financing paydown",
    "financing paydown reversal",
    "advance",
    "advance funding",
    "anticipation repayment",
    "issuing authorization hold",
    "issuing authorization release",
    "issuing transaction",
    "issuing dispute",
    "climate order purchase",
    "climate order refund",
    "contribution",
    "unreconciled customer funds",
    "other adjustment"
  ].map((key) => [key, "adjustment"])
]);
function isStripeItemized(header, typeColumn) {
  const names = header.map(pmNormalizeHeader);
  if (typeColumn < 0 || names[typeColumn] !== "reporting category") return false;
  return names.includes("gross") && names.includes("net") || names.includes("created") || names.includes("created utc");
}
var PAYMENT = { in: "sale", out: "adjustment" };
var BOTH = (category) => ({ in: category, out: category });
var PAYPAL_TYPES = new Map([
  ...["express check out payment", "website payment", "mobile payment", "donation payment", "subscription payment", "preapproved payment bill user payment", "direct credit card payment", "virtual terminal payment"].map((k) => [k, PAYMENT]),
  ["general payment", PAYMENT],
  // not yet seen in an unfitted file (see above)
  ["pay in 4 payment", { out: "adjustment" }],
  ["pay in 4 purchase", { out: "adjustment" }],
  ["payment refund", { in: "adjustment", out: "refund" }],
  ["payment reversal", BOTH("adjustment")],
  ["chargeback", BOTH("adjustment")],
  ["chargeback reversal", BOTH("adjustment")],
  ["chargeback fee", BOTH("fee")],
  ["fee reversal", BOTH("fee")],
  ["general withdrawal", BOTH("payout")],
  ["general withdrawal bank account", BOTH("payout")],
  // not yet seen in an unfitted file (see above)
  ["user initiated withdrawal", BOTH("payout")],
  ["bank deposit to pp account", BOTH("payout")],
  ...["general card withdrawal", "direct deposit", "general currency conversion", "user initiated currency conversion", "hold on balance for dispute investigation", "cancellation of hold for dispute resolution", "general authorization", "void of authorization"].map((k) => [k, BOTH("adjustment")])
]);
var AMAZON_TAX_LINES = /* @__PURE__ */ new Set(["tax", "shippingtax", "giftwraptax"]);
var AMAZON_FEE_LINES = /* @__PURE__ */ new Set(["storage fee", "subscription fee", "lowinventorylevelfee"]);
var AMAZON_ADJUSTMENT_LINES = /* @__PURE__ */ new Set(["previous reserve amount balance", "current reserve amount", "refund reimbursal"]);
var listedLine = (set, ad) => set.has(ad) || [...set].some((d) => ad.startsWith(`${d} `));
function amazonSettlementCategory(transactionType, amountType, amountDescription) {
  const tt = ecNormalizeType(transactionType);
  const at = ecNormalizeType(amountType);
  const ad = ecNormalizeType(amountDescription);
  if ((at === "itemfees" || at === "itemwithheldtax") && ad.startsWith("marketplacefacilitator")) return "tax";
  if (at === "itemfees" || at === "shipment fees" || at === "cost of advertising") return "fee";
  if (at === "promotion") return "adjustment";
  if (at === "itemwithheldtax") return "tax";
  if (at === "fba inventory reimbursement") return "adjustment";
  if (at === "itemprice") {
    if (AMAZON_TAX_LINES.has(ad)) return "tax";
    const onRefund = tt === "refund";
    if (tt !== "order" && !onRefund) return void 0;
    if (ad === "principal" || ad === "giftwrap") return onRefund ? "refund" : "sale";
    if (ad === "shipping") return onRefund ? "refund" : "shipping";
    return void 0;
  }
  if (at === "other transaction") {
    if (listedLine(AMAZON_FEE_LINES, ad)) return "fee";
    if (listedLine(AMAZON_ADJUSTMENT_LINES, ad)) return "adjustment";
  }
  return void 0;
}
var AMAZON_DATE_RANGE_PARTS = /* @__PURE__ */ new Map([
  ["product sales", "principal"],
  ["product sales tax", "tax"],
  ["shipping credits", "shipping"],
  ["shipping credits tax", "tax"],
  ["gift wrap credits", "principal"],
  ["giftwrap credits tax", "tax"],
  ["gift wrap credits tax", "tax"],
  ["regulatory fee", "fee"],
  ["tax on regulatory fee", "fee"],
  ["promotional rebates", "promotion"],
  ["promotional rebates tax", "tax"],
  ["marketplace withheld tax", "tax"],
  ["selling fees", "fee"],
  ["fba fees", "fee"],
  ["other transaction fees", "fee"],
  ["other", "principal"]
]);
var AMAZON_DATE_RANGE_TYPES = /* @__PURE__ */ new Map([
  ["order", "sale"],
  ["refund", "refund"],
  ["transfer", "payout"],
  ["service fee", "fee"],
  ["fba inventory fee", "fee"],
  ["adjustment", "adjustment"]
]);
function recognizeLayout(header) {
  const names = header.map(pmNormalizeHeader);
  const at = (...candidates) => {
    for (const c of candidates) {
      const i = names.indexOf(c);
      if (i >= 0) return i;
    }
    return -1;
  };
  const has = (...wanted) => wanted.every((n) => names.includes(n));
  const timeZone = has("timezone") || has("time zone");
  if (timeZone && has("date", "time", "name", "type", "status", "currency") && (has("gross", "fee", "net") || has("amount", "fees", "total"))) {
    const business = has("gross", "fee", "net");
    return {
      layout: "activity-download",
      columns: { date: at("date"), type: at("type"), amount: at(business ? "gross" : "amount"), fees: at(business ? "fee" : "fees"), net: at(business ? "net" : "total") },
      statusColumn: at("status"),
      directionColumn: at("balance impact"),
      balanceColumn: at("balance"),
      typeByDirection: true,
      feesAreSubtracted: false,
      payoutsArePositive: false
    };
  }
  if (has("settlement id", "deposit date", "total amount", "transaction type", "amount type", "amount description", "amount") && at("posted date", "posted date time") >= 0) {
    return {
      layout: "settlement-report",
      columns: { date: at("posted date", "posted date time"), type: at("transaction type"), amount: at("amount"), fees: -1, net: -1, description: at("amount description") },
      typeColumns: [at("amount type"), at("amount description")],
      totalColumn: at("total amount"),
      depositDateColumn: at("deposit date"),
      feesAreSubtracted: false,
      payoutsArePositive: false
    };
  }
  if (has("date time", "settlement id", "type", "total", "product sales", "selling fees")) {
    const partColumns = [];
    header.forEach((h, column) => {
      const kind = AMAZON_DATE_RANGE_PARTS.get(names[column]);
      if (kind) partColumns.push({ column, kind, label: h.trim() });
    });
    return {
      layout: "date-range-report",
      columns: { date: at("date time"), type: at("type"), amount: at("total"), fees: -1, net: -1, description: at("description") },
      partColumns,
      feesAreSubtracted: false,
      payoutsArePositive: false
    };
  }
  return void 0;
}
var EC_READ_STATUSES = /* @__PURE__ */ new Set(["completed", "refunded", "partially refunded", "reversed"]);
function ecRowType(row, mapping) {
  const cell = (index) => index === void 0 || index < 0 ? "" : (row[index] ?? "").trim();
  const baseType = cell(mapping.columns.type);
  const out = { typeText: baseType, baseType };
  const otherCurrency = ecCurrencySetAside(row, mapping);
  if (otherCurrency !== "") {
    out.setAside = otherCurrency;
    return out;
  }
  if (mapping.statusColumn !== void 0 && mapping.statusColumn >= 0) {
    const status = cell(mapping.statusColumn);
    if (!EC_READ_STATUSES.has(ecNormalizeType(status))) {
      out.setAside = `status "${status}" (not money that moved)`;
      return out;
    }
    if (ecNormalizeType(status) !== "completed") out.laterStatus = status;
  }
  let direction;
  const word = cell(mapping.directionColumn);
  if (word !== "") {
    const w = ecNormalizeType(word);
    if (w === "memo") {
      out.setAside = "marked Memo (not a money movement)";
      return out;
    }
    if (w === "credit") direction = "in";
    else if (w === "debit") direction = "out";
    else out.problem = `the direction "${word}" is not Credit, Debit or Memo`;
  }
  if (baseType === "") return out;
  const extra = (mapping.typeColumns ?? []).map(cell).filter((c) => c !== "");
  if (extra.length > 0) out.typeText = [baseType, ...extra].join(" / ");
  if (mapping.typeByDirection) {
    const money = (index) => {
      try {
        return ecMoneyCell(cell(index), mapping.decimalComma) ?? 0;
      } catch {
        return 0;
      }
    };
    const amount = money(mapping.columns.amount);
    const sign = amount !== 0 ? amount : money(mapping.columns.fees);
    if (direction === "in" && amount < 0) out.problem = "it is marked Credit but its amount is negative";
    else if (direction === "out" && amount > 0) out.problem = "it is marked Debit but its amount is positive";
    if (direction === void 0 && !out.problem) direction = sign < 0 ? "out" : "in";
    if (direction) {
      out.direction = direction;
      out.typeText = `${out.typeText} (money ${direction})`;
    }
  }
  return out;
}
function ecIsSettlementSummary(row, mapping) {
  const cell = (index) => index === void 0 || index < 0 ? "" : (row[index] ?? "").trim();
  return mapping.totalColumn !== void 0 && mapping.totalColumn >= 0 && cell(mapping.totalColumn) !== "" && cell(mapping.columns.type) === "" && cell(mapping.columns.amount) === "";
}
function ecDefaultCategory(row, mapping, rowType = ecRowType(row, mapping)) {
  const listed = (category) => category === void 0 ? { category: "adjustment", unlisted: true } : { category, unlisted: false };
  const cell = (index) => index === void 0 || index < 0 ? "" : (row[index] ?? "").trim();
  switch (mapping.layout) {
    case "itemized-report":
      return listed(STRIPE_CATEGORIES.get(ecNormalizeType(rowType.baseType)));
    case "activity-download": {
      const entry = PAYPAL_TYPES.get(ecNormalizeType(rowType.baseType).replace(/\bcheck(?=out\b)/g, "check "));
      return listed(entry && rowType.direction ? entry[rowType.direction] : void 0);
    }
    case "settlement-report": {
      const [typeColumn, descriptionColumn] = mapping.typeColumns ?? [];
      return listed(amazonSettlementCategory(rowType.baseType, cell(typeColumn), cell(descriptionColumn)));
    }
    case "date-range-report":
      return listed(AMAZON_DATE_RANGE_TYPES.get(ecNormalizeType(rowType.baseType)));
    default:
      return { category: ecGuessCategory(rowType.typeText), unlisted: false };
  }
}
function ecLedgerRowTypes(rows, mapping) {
  const seen = /* @__PURE__ */ new Map();
  const codesWritten = ecFileCurrencies(rows, mapping).length;
  for (const row of rows.slice(mapping.headerRow + 1)) {
    if (row.every((c) => c.trim() === "") || ecIsSettlementSummary(row, mapping) || ecCurrencySetAside(row, mapping, codesWritten) !== "") continue;
    const t = ecRowType(row, mapping);
    if (t.setAside || t.typeText === "") continue;
    const key = ecNormalizeType(t.typeText);
    if (seen.has(key)) continue;
    const chosen = mapping.categories[key];
    seen.set(key, { key, text: t.typeText, category: chosen === void 0 ? ecDefaultCategory(row, mapping, t).category : chosen });
  }
  return [...seen.values()];
}
function guessDateOrder(rows, columns) {
  let dayFirst = false;
  let monthFirstOnly = false;
  for (const row of rows) {
    for (const index of columns) {
      if (index < 0) continue;
      const m = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})(?:\s|$)/.exec((row[index] ?? "").trim());
      if (!m) continue;
      if (m[2] === "." || Number(m[1]) > 12) dayFirst = true;
      if (Number(m[3]) > 12) monthFirstOnly = true;
    }
  }
  return dayFirst && !monthFirstOnly ? "dmy" : "mdy";
}
function guessDecimalComma(rows, columns) {
  let comma = 0;
  let point = 0;
  for (const row of rows) {
    for (const index of columns) {
      if (index < 0) continue;
      const body = /\d[\d.,]*/.exec((row[index] ?? "").trim())?.[0] ?? "";
      if (/^(?:\d{1,3}(?:\.\d{3})+|\d+),\d{1,2}$/.test(body)) comma++;
      else if (/^\d+\.\d{1,2}$/.test(body) || /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(body)) point++;
    }
  }
  return comma > 0 && point === 0;
}
function ecGuessLedgerColumns(rows, atHeaderRow) {
  const found = bestHeaderRow(rows, LEDGER_ORDER, LEDGER_SYNONYMS, LEDGER_MONEY, atHeaderRow, LEDGER_REFUSE);
  const { headerRow } = found;
  const header = rows[headerRow] ?? [];
  const known = recognizeLayout(header);
  const columns = { ...found.columns, ...known?.columns ?? {} };
  const stripe = !known && isStripeItemized(header, columns.type);
  const data = rows.slice(headerRow + 1);
  const moneyColumns = [columns.amount, columns.fees, columns.net, ...known?.totalColumn !== void 0 ? [known.totalColumn] : [], ...(known?.partColumns ?? []).map((p) => p.column)];
  const decimalComma = guessDecimalComma(data, moneyColumns);
  const mapping = {
    headerRow,
    columns,
    dateOrder: guessDateOrder(data, [columns.date, ...known?.depositDateColumn !== void 0 ? [known.depositDateColumn] : []]),
    feesAreSubtracted: false,
    payoutsArePositive: false,
    categories: {},
    currency: ecCurrencyColumn(header),
    payoutId: ecPayoutIdColumn(header),
    payoutDate: ecPayoutDateColumn(header),
    unlisted: []
  };
  if (known) {
    Object.assign(mapping, { ...known, columns });
  } else if (stripe) mapping.layout = "itemized-report";
  if (decimalComma) mapping.decimalComma = true;
  const categories = {};
  const unlisted = /* @__PURE__ */ new Set();
  let feeNegative = 0;
  let feePositive = 0;
  let feeAddedTies = 0;
  let feeSubtractedTies = 0;
  let payoutNegative = 0;
  let payoutPositive = 0;
  const cellAt = (row, col) => {
    try {
      return col >= 0 ? ecMoneyCell(row[col], decimalComma) : void 0;
    } catch {
      return void 0;
    }
  };
  const read = (row, col) => cellAt(row, col) ?? 0;
  for (const row of data) {
    if (ecIsSettlementSummary(row, mapping)) continue;
    const rowType = ecRowType(row, mapping);
    if (rowType.setAside) continue;
    const typeText = rowType.typeText;
    const key = ecNormalizeType(typeText);
    if (typeText && !Object.hasOwn(categories, key)) {
      const guess = ecDefaultCategory(row, mapping, rowType);
      categories[key] = guess.category;
      if (guess.unlisted) unlisted.add(key);
    }
    const fee = read(row, columns.fees);
    if (fee < 0) feeNegative++;
    else if (fee > 0) feePositive++;
    const net = cellAt(row, columns.net);
    if (fee !== 0 && net !== void 0) {
      const amount = read(row, columns.amount);
      if (amount + fee === net) feeAddedTies++;
      else if (amount - fee === net) feeSubtractedTies++;
    }
    if (typeText && ecGuessCategory(typeText) === "payout") {
      const amount = read(row, columns.amount);
      if (amount < 0) payoutNegative++;
      else if (amount > 0) payoutPositive++;
    }
  }
  mapping.categories = categories;
  mapping.unlisted = [...unlisted];
  if (!known) {
    const feesBySign = feePositive > 0 && feeNegative === 0;
    mapping.feesAreSubtracted = stripe || (feeAddedTies === feeSubtractedTies ? feesBySign : feeSubtractedTies > feeAddedTies);
    mapping.payoutsArePositive = !stripe && payoutPositive > 0 && payoutNegative === 0;
  }
  return mapping;
}
var EC_ORDER_ROLES = ["orderId", "state", "taxable", "tax"];
var EC_ORDER_LABELS = {
  orderId: "Order id or number",
  state: "Ship-to state",
  taxable: "Taxable amount",
  tax: "Tax collected"
};
var ORDER_SYNONYMS = {
  orderId: ["order id", "order number", "order name", "order", "sale id", "receipt id", "transaction id", "name", "id"],
  state: ["ship state", "ship to state", "shipping state", "shipping province", "ship to province", "shipping province code", "ship province", "delivery state", "shipping region", "state", "province", "region"],
  tax: ["tax collected", "sales tax collected", "sales tax", "total tax", "tax amount", "taxes", "tax"],
  taxable: ["taxable amount", "taxable sales", "taxable", "subtotal", "item total", "order value", "order total", "sales", "amount", "total"]
};
var ORDER_ORDER = ["orderId", "state", "tax", "taxable"];
var ORDER_MONEY = /* @__PURE__ */ new Set(["tax", "taxable"]);
function ecGuessOrderColumns(rows, atHeaderRow) {
  return bestHeaderRow(rows, ORDER_ORDER, ORDER_SYNONYMS, ORDER_MONEY, atHeaderRow);
}
var TERRITORIES = [["PR", "Puerto Rico"], ["GU", "Guam"], ["VI", "U.S. Virgin Islands"], ["AS", "American Samoa"], ["MP", "Northern Mariana Islands"]];
var STATE_NAMES = new Map([...US_STATES, ...TERRITORIES].map(([code, name]) => [code, name]));
var STATE_BY_NAME = new Map([...US_STATES, ...TERRITORIES].map(([code, name]) => [pmNormalizeHeader(name), code]));
function ecStateCode(raw) {
  const s = raw.trim().replace(/^US[-\s]/i, "");
  const upper = s.toUpperCase();
  if (STATE_NAMES.has(upper)) return upper;
  return STATE_BY_NAME.get(pmNormalizeHeader(s)) ?? "";
}
function ecStateName(code) {
  return STATE_NAMES.get(code) ?? code;
}

export {
  assertCents,
  parseAmount,
  toDecimal,
  formatUSD,
  percentToBasisPoints,
  toCsv,
  CheckList,
  passedAll,
  failures,
  warnings,
  certify,
  certificateText,
  isIsoDate,
  pmCellToCents,
  pmCellToIsoDate,
  pmDaysBetween,
  pmAddDays,
  pmNormalizeHeader,
  ecCellToIsoDate,
  ecMoneyCell,
  ecDescriptionAmount,
  EC_CATEGORIES,
  EC_CATEGORY_LABELS,
  ecNormalizeType,
  ecGuessCategory,
  ecFeeLabel,
  ecBalanceChainCheck,
  ecLaterStatusCheck,
  ecSetAsideCounts,
  ecSetAsideCheck,
  ecConversionCheck,
  ecConversionRows,
  ecCurrencyCode,
  ecFileCurrencies,
  ecIsCurrencyCode,
  ecCurrencyProblem,
  ecSettlementCurrenciesRefusal,
  EC_NO_CURRENCY_PROBLEM,
  ecCurrencySetAside,
  ecCurrencyMissing,
  ecCurrencyCounts,
  ecOneCurrencyCheck,
  ecCurrencyShownCheck,
  ecUnlistedTypeCounts,
  ecUnlistedTypesCheck,
  ecFileChecks,
  ecLineParts,
  ecJournalLine,
  EC_DEFAULT_ACCOUNTS,
  ecSplitTextRows,
  ecHeaderList,
  EC_LEDGER_ROLES,
  EC_LEDGER_LABELS,
  EC_PAYOUT_ID_HEADERS,
  EC_PAYOUT_DATE_HEADERS,
  ecPayoutIdColumn,
  ecPayoutDateColumn,
  EC_SQUARE_TRANSACTIONS_REFUSAL,
  ecIsSquareTransactions,
  EC_CURRENCY_HEADERS,
  ecCurrencyColumn,
  EC_READ_STATUSES,
  ecRowType,
  ecIsSettlementSummary,
  ecDefaultCategory,
  ecLedgerRowTypes,
  ecGuessLedgerColumns,
  EC_ORDER_ROLES,
  EC_ORDER_LABELS,
  ecGuessOrderColumns,
  ecStateCode,
  ecStateName
};
