// Mathproven agent tools 0.1.9. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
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

// packages/core/src/nonprofit/gifts.ts
var NP_GIFT_ROLES = ["donorId", "donorName", "lastName", "email", "address", "date", "amount", "fund", "receivedDescription", "receivedValue"];
var NP_GIFT_ROLE_LABELS = {
  donorId: "Donor id or number",
  donorName: "Donor name (or first name)",
  lastName: "Last name (when in its own column)",
  email: "Email",
  address: "Mailing address",
  date: "Gift date",
  amount: "Gift amount",
  fund: "Fund",
  receivedDescription: "Description of anything received in return",
  receivedValue: "Value of anything received in return"
};
var NP_GIFT_REQUIRED = ["donorName", "date", "amount"];
var NP_NO_FUND = "(no fund)";
var NP_NO_DONOR = "(no donor)";
var NO_ID = /^(n\/a|na|none|unknown|0|[-–—]+)$/i;
var PERSON_WORDS = ["donor", "constituent", "person", "people", "member", "envelope", "giver", "customer", "contact", "supporter", "account", "profile", "household", "family"];
var NUMBERED_PERSON_WORDS = ["donor", "constituent", "member", "envelope", "giver"];
var NUMBER_WORDS = ["number", "no", "num", "nbr"];
var NOT_DONOR_ID = [
  "gift",
  "gifts",
  "donation",
  "donations",
  "receipt",
  "receipts",
  "payment",
  "payments",
  "transaction",
  "transactions",
  "txn",
  "charge",
  "order",
  "reference",
  "ref",
  "confirmation",
  "check",
  "cheque",
  "invoice",
  "batch",
  "deposit",
  "pledge",
  "recurring",
  "subscription",
  "plan",
  "refund",
  "card",
  "bank",
  "routing",
  "gl",
  "ledger",
  "income",
  "fund",
  "campaign",
  "appeal",
  "tax",
  "ein",
  "employer",
  "company",
  "organization",
  "organisation",
  "fundraiser",
  "team",
  "tribute",
  "matching",
  "match",
  "recipient",
  "honoree",
  "spouse",
  "partner",
  "email",
  "phone"
];
var BARE_ID = ["id", "record id"];
var DATE_WORDS = ["gift date", "date received", "received date", "date", "received", "contribution date", "deposit date"];
var DATE_WORDS_ADDED = [
  "date of gift",
  "donation date",
  "date of donation",
  "date donated",
  "donated at",
  "donated on",
  "received at",
  "received on",
  "transaction date",
  "payment date",
  "date paid",
  "paid at",
  "paid on",
  "charge date",
  "charged at"
];
var NOT_GIFT_DATE = [
  "recurring",
  "recurrence",
  "start",
  "starting",
  "started",
  "next",
  "last",
  "first",
  "end",
  "ending",
  "ended",
  "stop",
  "stopped",
  "birth",
  "birthday",
  "dob",
  "born",
  "created",
  "updated",
  "modified",
  "changed",
  "expiry",
  "expiration",
  "expires",
  "exp",
  "cancel",
  "cancelled",
  "canceled",
  "refund",
  "refunded",
  "dispute",
  "payout",
  "settlement",
  "anniversary",
  "sent",
  "thank",
  "thanked",
  "letter",
  "pledge",
  "value",
  "return",
  "benefit",
  "goods",
  "deadline",
  "due",
  "scheduled",
  "schedule",
  "upcoming",
  "since",
  "joined",
  "added",
  "imported",
  "by",
  "from",
  "amount",
  "total",
  "id",
  "number"
];
var NOT_GIFT_DATE_SOFT = ["created", "end", "ending", "ended", "start", "starting", "started"];
var CREATED_DATE = ["created at", "created date", "date created", "created on", "created"];
var NOT_AMOUNT_SOFT = ["net", "tax"];
var RULES = {
  email: {
    words: ["email", "email address", "e mail"],
    added: ["e mail address", "emailaddress", "donor email"],
    never: [
      "opt",
      "optin",
      "opted",
      "consent",
      "subscribed",
      "unsubscribe",
      "unsubscribed",
      "subscription",
      "permission",
      "status",
      "verified",
      "bounced",
      "bounce",
      "preference",
      "preferences",
      "marketing",
      "list",
      "type",
      "sent",
      "honoree",
      "tribute",
      "recipient",
      "notify",
      "notification",
      "ecard",
      "fundraiser",
      "team",
      "employer",
      "company",
      "organization",
      "organisation",
      "spouse",
      "partner"
    ]
  },
  address: {
    words: ["mailing address", "address", "street address", "street"],
    added: ["address line 1", "address 1", "address1", "addr1", "addr 1", "addr"],
    never: ["email", "e mail", "ip", "web", "website", "url", "2", "line 2", "honoree", "tribute", "recipient", "employer", "company", "organization", "organisation", "type", "verified", "status", "opt"]
  },
  amount: {
    words: ["gift amount", "amount", "contribution", "contribution amount", "gift", "total"],
    added: ["donation amount", "amount donated", "amount given", "total amount"],
    never: [
      "fee",
      "fees",
      "tip",
      "tips",
      "net",
      "refund",
      "refunded",
      "payout",
      "tax",
      "value",
      "fmv",
      "pledge",
      "pledged",
      "goal",
      "raised",
      "balance",
      "recurring",
      "id",
      "date",
      "count",
      "number",
      "months",
      "frequency",
      "currency",
      "matched",
      "match",
      "matching",
      "eligible",
      "outstanding",
      "due",
      "type",
      "aid",
      "method",
      "note",
      "notes",
      "description",
      "designation",
      "category",
      "fund",
      "campaign",
      "source",
      "status"
    ]
  },
  fund: {
    words: ["fund", "fund name", "designation", "category", "account", "purpose"],
    added: ["designation name", "campaign", "campaign name", "campaign title", "form title", "form name"],
    // A card, a payment or a bank account is never the fund, and "Account Name" is the donor (a donor database's own word).
    never: [
      "card",
      "payment",
      "method",
      "updater",
      "bank",
      "routing",
      "holder",
      "processor",
      "gateway",
      "stripe",
      "paypal",
      "fee",
      "fees",
      "amount",
      "date",
      "status",
      "email",
      "refund",
      "recurring",
      "frequency",
      "goal",
      "raised",
      "url",
      "link",
      "type",
      "balance",
      "donor",
      "note",
      "notes",
      "account name"
    ]
  },
  receivedDescription: {
    words: ["received in return", "goods or services", "benefit description", "benefit", "description of benefit", "premium"],
    never: ["value", "amount", "fmv", "date"]
  },
  receivedValue: {
    words: ["value received", "value of benefit", "benefit value", "goods or services value", "fair market value", "fmv", "value"],
    never: ["id", "date", "lifetime"]
  }
};
var RULE_ORDER = ["email", "address", "amount", "fund", "receivedDescription", "receivedValue"];
var FULL_NAME = [
  "donor name",
  "full name",
  "donor full name",
  "donor s name",
  "donors name",
  "name of donor",
  "name",
  "donor",
  "account name",
  "giver name",
  "giver",
  "contributor name",
  "contributor",
  "constituent name",
  "constituent",
  "member name",
  "member",
  "supporter name"
];
var FULL_NAME_PHRASES = [
  "donor name",
  "full name",
  "donor full name",
  "donor s name",
  "donors name",
  "name of donor",
  "account name",
  "giver name",
  "contributor name",
  "constituent name",
  "member name",
  "supporter name"
];
var NAME_ORDER = ["last first", "first last"];
var NOT_FULL_NAME = [
  "first",
  "last",
  "middle",
  "given",
  "family",
  "surname",
  "maiden",
  "nick",
  "nickname",
  "firstname",
  "lastname",
  "fname",
  "lname",
  "company",
  "organization",
  "organisation",
  "business",
  "employer",
  "occupation",
  "campaign",
  "fund",
  "form",
  "event",
  "project",
  "designation",
  "tribute",
  "honor",
  "honour",
  "honoree",
  "honored",
  "memory",
  "memorial",
  "recipient",
  "payment",
  "method",
  "file",
  "user",
  "account",
  "product",
  "item",
  "page",
  "team",
  "fundraiser",
  "fundraising",
  "id",
  "number",
  "no",
  "num",
  "email",
  "e mail",
  "mail",
  "address",
  "addr",
  "street",
  "city",
  "state",
  "province",
  "zip",
  "postal",
  "country",
  "phone",
  "mobile",
  "date",
  "since",
  "amount",
  "type",
  "status",
  "code",
  "source",
  "appeal",
  "spouse",
  "partner",
  "salutation",
  "prefix",
  "suffix",
  "comment",
  "comments",
  "note",
  "notes",
  "anonymous",
  "category",
  "level",
  "segment",
  "group",
  "class",
  "gift",
  "donation",
  "receipt",
  "transaction"
];
var FIRST_NAME = ["first name", "firstname", "given name", "forename", "fname"];
var LAST_NAME = ["last name", "lastname", "surname", "family name", "lname"];
var NOT_DONOR = [
  "honoree",
  "honor",
  "honour",
  "honored",
  "honoured",
  "tribute",
  "memory",
  "memorial",
  "recipient",
  "notify",
  "notification",
  "ecard",
  "spouse",
  "partner",
  "company",
  "organization",
  "organisation",
  "business",
  "employer",
  "fundraiser",
  "fundraising",
  "team",
  "beneficiary",
  "student",
  "child",
  "emergency",
  "referrer",
  "matching",
  "captain"
];
var FLAG = /^(yes|no|true|false|y|n|x|1|0)$/i;
var holds = (header, phrase) => ` ${header} `.includes(` ${phrase} `);
var holdsAny = (header, phrases) => phrases.some((p) => holds(header, p));
var without = (header, phrase) => ` ${header} `.replace(` ${phrase} `, " ").trim();
var isFirstNameText = (n) => n === "first" || holdsAny(n, FIRST_NAME);
var isLastNameText = (n) => n === "last" || holdsAny(n, LAST_NAME);
function npIsFirstNameHeader(header) {
  return isFirstNameText(sheetNormalizeHeader(header));
}
function pairedLastName(names, first, isLastAt) {
  const strip = (n, phrases) => phrases.reduce((s, p) => without(s, p), n);
  const lasts = names.flatMap((n, i) => n !== "" && i !== first && isLastAt(i) ? [i] : []);
  const qualifier = first >= 0 ? strip(names[first], [...FIRST_NAME, "first"]) : null;
  return lasts.find((i) => strip(names[i], [...LAST_NAME, "last"]) === qualifier) ?? lasts.find((i) => holds(names[i], "donor")) ?? lasts[0] ?? -1;
}
function nameColumns(names, usable) {
  const isFirstAt = (i) => isFirstNameText(names[i]) && !holdsAny(names[i], NOT_DONOR) && usable(i);
  const isLastAt = (i) => isLastNameText(names[i]) && !holdsAny(names[i], NOT_DONOR) && usable(i);
  const firsts = names.flatMap((n, i) => n !== "" && isFirstAt(i) ? [i] : []);
  const first = firsts.find((i) => holds(names[i], "donor")) ?? firsts[0] ?? -1;
  const last = pairedLastName(names, first, isLastAt);
  const pair = first >= 0 && last >= 0;
  const fullOk = (i, word) => {
    if (names[i] === "" || i === first || i === last) return false;
    return !holdsAny(NAME_ORDER.reduce((s, p) => without(s, p), without(names[i], word)), NOT_FULL_NAME) && usable(i);
  };
  let full = -1;
  for (const word of FULL_NAME) {
    full = names.findIndex((n, i) => n === word && fullOk(i, word));
    if (full >= 0) break;
  }
  if (full < 0) {
    for (const word of pair ? FULL_NAME_PHRASES : FULL_NAME) {
      full = names.findIndex((n, i) => holds(n, word) && fullOk(i, word));
      if (full >= 0) break;
    }
  }
  const all = [full, first, last].filter((i) => i >= 0);
  if (full >= 0) return { donorName: full, lastName: first < 0 ? last : -1, all };
  if (pair) return { donorName: first, lastName: last, all };
  return { donorName: first >= 0 ? first : last, lastName: -1, all };
}
function personIdColumn(names, free) {
  const phrases = [...PERSON_WORDS.flatMap((w) => [`${w} id`, ...NUMBERED_PERSON_WORDS.includes(w) ? NUMBER_WORDS.map((s) => `${w} ${s}`) : []]), "envelope"];
  for (const exact of [true, false]) {
    for (const phrase of phrases) {
      if (!exact && phrase === "envelope") continue;
      const col = names.findIndex((n, i) => free(i) && (exact ? n === phrase : holds(n, phrase)) && !holdsAny(n, NOT_DONOR_ID));
      if (col >= 0) return col;
    }
  }
  return -1;
}
var MONTH_WORD = /\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t(ember)?)?|oct(ober)?|nov(ember)?|dec(ember)?)\b/i;
function looksLikeDate(cell) {
  try {
    pmCellToIsoDate(cell);
    return true;
  } catch {
    return /^\d{1,2}[-/.]\d{1,2}[-/.](\d{4}|\d{2})\b/.test(cell) || /^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b/.test(cell) || MONTH_WORD.test(cell) && /\b\d{4}\b/.test(cell);
  }
}
var GIFT_DATE_PHRASES = ["gift date", "date of gift", "donation date", "date of donation", "date donated", "donated at", "donated on", "date received", "received date", "received at", "received on", "contribution date", "date of contribution", "date given"];
var isGiftDateHeader = (n) => n === "date" || n === "received" || holdsAny(n, GIFT_DATE_PHRASES);
function perGiftIds(data, idCol, columns) {
  if (columns.email < 0) return false;
  const lastCol = columns.lastName === columns.donorName ? -1 : columns.lastName;
  const seen = /* @__PURE__ */ new Set();
  const byPerson = /* @__PURE__ */ new Map();
  let twoValues = false;
  for (const cells of data) {
    const raw = sheetCell(cells, idCol);
    const id = raw === "" || NO_ID.test(raw) ? "" : npNormalizeText(raw);
    if (id === "") continue;
    if (seen.has(id)) return false;
    seen.add(id);
    const email = npNormalizeEmail(sheetCell(cells, columns.email));
    const name = npNormalizeText(joinName(sheetCell(cells, columns.donorName), sheetCell(cells, lastCol)));
    if (email === "" || name === "") continue;
    const key = `${name}\0${email}`;
    const ids = byPerson.get(key) ?? /* @__PURE__ */ new Set();
    ids.add(id);
    byPerson.set(key, ids);
    if (ids.size > 1) twoValues = true;
  }
  return twoValues;
}
function matchGiftHeader(header, data) {
  const names = header.map(sheetNormalizeHeader);
  const columns = Object.fromEntries(NP_GIFT_ROLES.map((role) => [role, -1]));
  const used = /* @__PURE__ */ new Set();
  const take = (role, col) => {
    columns[role] = col;
    used.add(col);
  };
  const free = (i) => !used.has(i) && names[i] !== "";
  const cellCache = /* @__PURE__ */ new Map();
  const cellsOf = (col) => {
    let cells = cellCache.get(col);
    if (!cells) {
      cells = (data ?? []).map((r) => (r[col] ?? "").trim()).filter((c) => c !== "");
      cellCache.set(col, cells);
    }
    return cells;
  };
  const mostly = (col, test) => {
    const cells = cellsOf(col);
    return cells.length > 0 && cells.filter(test).length * 2 > cells.length;
  };
  const who = nameColumns(names, (i) => !data || !mostly(i, (c) => FLAG.test(c)));
  for (const col of who.all) used.add(col);
  columns.donorName = who.donorName;
  columns.lastName = who.lastName;
  const personId = personIdColumn(names, free);
  if (personId >= 0) take("donorId", personId);
  for (const added of [false, true]) {
    for (const exact of [true, false]) {
      for (const role of RULE_ORDER) {
        if (columns[role] >= 0) continue;
        const rule = RULES[role];
        for (const word of (added ? rule.added : rule.words) ?? []) {
          const col = names.findIndex((n, i) => free(i) && (exact ? n === word : holds(n, word)) && !holdsAny(n, rule.never ?? []));
          if (col >= 0) {
            take(role, col);
            break;
          }
        }
      }
    }
  }
  if (columns.amount < 0) {
    const hard = (RULES.amount.never ?? []).filter((w) => !NOT_AMOUNT_SOFT.includes(w));
    const col = names.findIndex((n, i) => free(i) && holds(n, "amount") && !holdsAny(n, hard));
    if (col >= 0) take("amount", col);
  }
  const dates = [];
  const addWhere = (test) => {
    names.forEach((n, i) => {
      if (free(i) && !dates.includes(i) && test(n)) dates.push(i);
    });
  };
  for (const words of [DATE_WORDS, DATE_WORDS_ADDED]) {
    for (const exact of [true, false]) {
      for (const word of words) addWhere((n) => (exact ? n === word : holds(n, word)) && !holdsAny(n, NOT_GIFT_DATE));
    }
  }
  const hardDate = NOT_GIFT_DATE.filter((w) => !NOT_GIFT_DATE_SOFT.includes(w));
  for (const word of CREATED_DATE) addWhere((n) => holds(n, word) && !holdsAny(n, hardDate));
  addWhere((n) => holds(n, "date") && !holdsAny(n, hardDate));
  const notDates = (i) => mostly(i, (c) => !looksLikeDate(c));
  const first = dates[0];
  const date = first !== void 0 && data && notDates(first) ? dates.slice(1).find((i) => isGiftDateHeader(names[i]) && !notDates(i)) ?? first : first;
  if (date !== void 0) take("date", date);
  if (columns.donorId < 0) {
    for (const word of BARE_ID) {
      const col = names.findIndex((n, i) => free(i) && n === word);
      if (col >= 0 && !(data && perGiftIds(data, col, columns))) {
        take("donorId", col);
        break;
      }
    }
  }
  return { columns, hits: NP_GIFT_ROLES.filter((role) => columns[role] >= 0).length };
}
function joinName(name, last) {
  if (name === "" || last === "") return name;
  const l = npNormalizeText(last);
  if (l !== "" && ` ${npNormalizeText(name)} `.includes(` ${l} `)) return name;
  return `${name} ${last}`;
}
function npAdjustGiftColumns(header, mapping, changed) {
  if (changed !== "donorName") return mapping;
  const col = mapping.columns.donorName;
  const guess = matchGiftHeader(header).columns;
  let lastName = -1;
  if (col >= 0 && col === guess.donorName) {
    lastName = guess.lastName;
  } else if (col >= 0 && npIsFirstNameHeader(header[col] ?? "")) {
    const names = header.map(sheetNormalizeHeader);
    const kept = mapping.columns.lastName;
    lastName = kept >= 0 && kept !== col ? kept : pairedLastName(names, col, (i) => isLastNameText(names[i]));
  }
  return { ...mapping, columns: { ...mapping.columns, lastName } };
}
var STATUS_NAMED = ["status friendly", "payment status", "donation status", "transaction status", "gift status", "charge status"];
var STATUS_BARE = "status";
var STATUS_RECEIVED = /* @__PURE__ */ new Set(["succeeded", "completed", "complete", "paid"]);
var STATUS_NOT_RECEIVED = /* @__PURE__ */ new Map([
  ["failed", "the payment failed"],
  ["declined", "the payment was declined"],
  ["canceled", "the gift was canceled"],
  ["cancelled", "the gift was canceled"],
  ["refunded", "the gift was refunded"],
  ["authorized", "the payment was authorized and never captured"],
  ["pending", "the payment had not gone through"],
  ["processing", "the payment had not gone through"],
  ["abandoned", "the gift was left before it was paid"],
  ["revoked", "the payment was revoked"],
  ["voided", "the payment was voided"],
  ["void", "the payment was voided"]
]);
var REFUND_DATE_HEADERS = ["refund date utc", "refund date", "refunded at", "refunded on", "date refunded", "refunded date"];
var DISPUTE_HEADERS = ["dispute status"];
var CURRENCY_HEADERS = ["currency", "currency code", "donation currency", "gift currency", "payment currency", "transaction currency"];
var AMOUNT_CURRENCY_WORDS = ["usd", "eur", "gbp", "cad", "aud", "nzd", "chf", "jpy", "mxn", "brl", "inr"];
var NO_DONOR_REASON = "a gift with no donor name, id or email (an offline or anonymous gift): counted under no donor";
var GIVEBUTTER_COLUMNS = [
  "Campaign Title",
  "Reference Number",
  "First Name",
  "Last Name",
  "Email",
  "Status Friendly",
  "Fund Name",
  "Method",
  "Amount",
  "Fee Covered",
  "Givebutter Fee Covered",
  "Currency",
  "Dispute Status",
  "Refund Date (UTC)",
  "Transaction Date (UTC)",
  "Payment Captured (Donor's Local Timezone)",
  "Contact ID",
  "Contact First Name",
  "Contact Last Name",
  "Contact Email"
];
var GIVEBUTTER_UTC_DATE = "Transaction Date (UTC)";
var GIVEBUTTER_LOCAL_DATE = "Payment Captured (Donor's Local Timezone)";
var NON_CASH_METHODS = /* @__PURE__ */ new Set(["in kind", "inkind", "stock", "property"]);
function paymentColumns(header, data, mapping) {
  const names = header.map(sheetNormalizeHeader);
  const mapped = new Set(NP_GIFT_ROLES.map((role) => mapping.columns[role]).filter((i) => i >= 0));
  const find = (words, ok = () => true) => {
    for (const word of words) {
      const col = names.findIndex((n, i) => n === word && !mapped.has(i) && ok(i));
      if (col >= 0) return col;
    }
    return -1;
  };
  const statusCells = (i) => {
    const cells = data.map((r) => sheetNormalizeHeader(r[i] ?? "")).filter((s) => s !== "");
    return cells.length > 0 && cells.filter((s) => STATUS_RECEIVED.has(s) || STATUS_NOT_RECEIVED.has(s)).length * 2 > cells.length;
  };
  const amountWords = mapping.columns.amount >= 0 ? (names[mapping.columns.amount] ?? "").split(" ") : [];
  const exact = header.map((h) => h.trim());
  const givebutter = GIVEBUTTER_COLUMNS.every((name) => exact.includes(name));
  const own = (name) => givebutter ? exact.findIndex((h, i) => h === name && !mapped.has(i)) : -1;
  const named = givebutter ? find(STATUS_NAMED) : -1;
  return {
    status: named >= 0 ? named : find([...STATUS_NAMED, STATUS_BARE], statusCells),
    refundDate: find(REFUND_DATE_HEADERS),
    dispute: find(DISPUTE_HEADERS),
    currency: amountWords.some((w) => AMOUNT_CURRENCY_WORDS.includes(w)) ? -1 : find(CURRENCY_HEADERS),
    givebutter,
    utcDate: givebutter ? exact.indexOf(GIVEBUTTER_UTC_DATE) : -1,
    localDate: own(GIVEBUTTER_LOCAL_DATE),
    method: own("Method"),
    offline: own("Offline"),
    feeCovered: own("Fee Covered"),
    recordFirst: own("Contact First Name"),
    recordLast: own("Contact Last Name"),
    recordEmail: own("Contact Email")
  };
}
function notReceived(cells, p) {
  const statusText = sheetCell(cells, p.status);
  const status = sheetNormalizeHeader(statusText);
  const meaning = STATUS_NOT_RECEIVED.get(status);
  if (p.status >= 0 && meaning) return `payment status "${statusText}": ${meaning}, so it is not a gift received`;
  const refund = sheetCell(cells, p.refundDate);
  if (refund !== "" && !NO_ID.test(refund)) return "a refund date is filled in: the gift went back to the donor";
  if (sheetNormalizeHeader(sheetCell(cells, p.dispute)) === "lost") return "a card dispute was lost: the payment went back to the donor";
  const method = sheetCell(cells, p.method);
  if (NON_CASH_METHODS.has(sheetNormalizeHeader(method))) return `a non-cash gift (method "${method}"): its value is not added to any money total`;
  if (p.status >= 0 && statusText === "") throw new Error("no payment status, so whether the gift was received cannot be told");
  if (p.status >= 0 && !STATUS_RECEIVED.has(status)) throw new Error(`payment status "${statusText}" is not one the tool knows; only Succeeded, Completed or Paid is read as a gift received`);
  return "";
}
var GIVER_ORGANIZATION = ["company", "company name", "organization", "organization name", "organisation", "organisation name", "business", "business name", "contact company name"];
function donorColumns(header) {
  const names = header.map(sheetNormalizeHeader);
  const email = (n) => holdsAny(n, ["email", "e mail", "email address", "emailaddress"]) && !holdsAny(n, RULES.email.never ?? []);
  return names.flatMap((n, i) => n !== "" && (GIVER_ORGANIZATION.includes(n) || !holdsAny(n, NOT_DONOR) && (isFirstNameText(n) || isLastNameText(n) || FULL_NAME.includes(n) || email(n))) ? [i] : []);
}
function currencyCode(raw) {
  const s = raw.trim().toUpperCase();
  return s === "$" || s === "US$" ? "USD" : s;
}
function npCurrencyChecks(gifts) {
  const counts = /* @__PURE__ */ new Map();
  for (const g of gifts) if (g.currency) counts.set(g.currency, (counts.get(g.currency) ?? 0) + 1);
  if (counts.size === 0) return [];
  const list = [...counts.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  if (list.length > 1) {
    const named = list.map(([code2, n]) => `${code2} (${n} gift${n === 1 ? "" : "s"})`).join(", ");
    return [{ id: "one-currency", label: "Every gift with a currency is in one currency", passed: false, severity: "error", detail: `The gifts are in ${list.length} currencies, so their amounts cannot be added together: ${named}. Open one currency's gifts at a time (a copy of the list with the other currencies' rows deleted).` }];
  }
  const code = list[0][0];
  const checks = [{ id: "one-currency", label: `Every gift with a currency is in one currency: ${code}`, passed: true, severity: "error" }];
  if (code !== "USD") checks.push({ id: "currency-shown", label: "The figures are in US dollars", passed: false, severity: "warning", detail: `Every gift in this list is in ${code}. The figures are ${code} amounts, although they are shown with a $ sign.` });
  return checks;
}
var rowsText = (rows) => `row(s) ${[...new Set(rows)].sort((a, b) => a - b).join(", ")}`;
var dayNumber = (iso2) => {
  const [y, m, d] = iso2.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 864e5;
};
function npGiftListChecks(gifts) {
  const checks = npCurrencyChecks(gifts);
  const local = gifts.filter((g) => g.utcDate !== void 0);
  if (local.length) {
    const far = local.filter((g) => g.utcDate === "" || Math.abs(dayNumber(g.date) - dayNumber(g.utcDate)) > 1).map((g) => g.rowNumber);
    checks.push({
      id: "np-gift-local-date",
      label: "Each gift's local date is within one day of its UTC date",
      passed: far.length === 0,
      severity: "error",
      ...far.length ? { detail: `${far.length} gift(s) have a local date more than one day from their UTC date, or a UTC date that cannot be read; the local date may be written in another order: ${rowsText(far)}` } : {}
    });
  }
  const unclear = gifts.filter((g) => g.offlineMethodUnclear).map((g) => g.rowNumber);
  if (unclear.length) checks.push({ id: "np-gift-offline-method", label: "Every offline gift says whether it was cash or in-kind", passed: false, severity: "warning", detail: `${unclear.length} offline gift(s) have a Method of other or none, so the export does not say whether each was cash or in-kind; each is added as cash: ${rowsText(unclear)}` });
  if (gifts.some((g) => g.dateFromUtc)) {
    const edge = gifts.filter((g) => g.dateFromUtc && (g.date.endsWith("-01-01") || g.date.endsWith("-12-31"))).map((g) => g.rowNumber);
    checks.push({
      id: "np-gift-utc-date",
      label: "No gift is dated by its UTC time on the first or last day of a year",
      passed: edge.length === 0,
      severity: "warning",
      ...edge.length ? { detail: `${edge.length} gift(s) are dated by their UTC time on 1 January or 31 December; in the donor's own time zone the date may be in the other year: ${rowsText(edge)}` } : {}
    });
  }
  const disputed = gifts.filter((g) => g.dispute).map((g) => g.rowNumber);
  if (disputed.length) checks.push({ id: "np-gift-dispute", label: "No gift added has a card dispute", passed: false, severity: "warning", detail: `${disputed.length} gift(s) have a dispute status other than lost (won, open or closed) and are added as written: ${rowsText(disputed)}` });
  const covered = gifts.filter((g) => (g.feeCovered ?? 0) !== 0);
  if (covered.length) {
    let total = 0n;
    for (const g of covered) total += BigInt(g.feeCovered);
    checks.push({ id: "np-gift-fee-covered", label: `Donors covered ${formatUSD(Number(total))} of fees on ${covered.length} gift(s); the amounts shown are each gift's Amount, which leaves those fees out`, passed: true, severity: "warning" });
  }
  return checks;
}
function npRowsLeftOut(x, countsNoDonor) {
  if (!countsNoDonor) return [...x.skipped];
  const counted = new Set(x.anonymous.map((g) => g.rowNumber));
  return x.skipped.filter((s) => !(counted.has(s.rowNumber) && s.reason === NO_DONOR_REASON));
}
function npNormalizeText(text) {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}
function npNormalizeEmail(text) {
  return text.toLowerCase().replace(/\s+/g, "");
}
function npGuessGiftColumns(rows, atHeaderRow) {
  let headerRow = atHeaderRow ?? 0;
  if (atHeaderRow === void 0) {
    let best = matchGiftHeader(rows[0] ?? []).hits;
    for (let i = 1; i < Math.min(rows.length, 20); i++) {
      const hits = matchGiftHeader(rows[i] ?? []).hits;
      if (hits > best) {
        best = hits;
        headerRow = i;
      }
    }
  }
  const data = sheetDataRows(rows, headerRow).map((r) => r.cells);
  return { headerRow, columns: matchGiftHeader(rows[headerRow] ?? [], data).columns };
}
function npExtractGifts(rows, mapping) {
  const c = mapping.columns;
  for (const role of NP_GIFT_REQUIRED) {
    if (c[role] < 0) throw new Error(`Choose the column that holds: ${NP_GIFT_ROLE_LABELS[role]}.`);
  }
  const headers = (rows[mapping.headerRow] ?? []).map((t, i) => t.trim() || `Column ${i + 1}`);
  const out = { gifts: [], anonymous: [], problems: [], skipped: [], ignoredRows: 0, headers };
  const dataRows = sheetDataRows(rows, mapping.headerRow);
  const pay = paymentColumns(rows[mapping.headerRow] ?? [], dataRows.map((r) => r.cells), mapping);
  const whoCols = donorColumns(rows[mapping.headerRow] ?? []);
  const lastCol = c.lastName === c.donorName ? -1 : c.lastName ?? -1;
  const utcHeader = holds(sheetNormalizeHeader(rows[mapping.headerRow]?.[c.date] ?? ""), "utc");
  const localForUtc = pay.localDate >= 0 && c.date === pay.utcDate;
  for (const { rowNumber, cells } of dataRows) {
    const nameCell = sheetCell(cells, c.donorName);
    const lastCell = sheetCell(cells, lastCol);
    const ownName = joinName(nameCell, lastCell);
    const recordFirst = sheetCell(cells, pay.recordFirst);
    const recordLast = sheetCell(cells, pay.recordLast);
    const fromRecord = ownName === "" && (recordFirst !== "" || recordLast !== "");
    const donorName = !fromRecord ? ownName : pay.recordFirst >= 0 ? joinName(recordFirst, recordLast) : recordLast;
    const email = sheetCell(cells, c.email) || (ownName === "" ? sheetCell(cells, pay.recordEmail) : "");
    const idText = sheetCell(cells, c.donorId);
    const donorId = NO_ID.test(idText) ? "" : idText;
    const noDonor = pay.givebutter && [nameCell, lastCell, donorId, email, recordFirst, recordLast].every((t) => t === "") && whoCols.every((i) => sheetCell(cells, i) === "");
    const localText = localForUtc ? sheetCell(cells, pay.localDate) : "";
    let localDate = "";
    try {
      localDate = localText === "" ? "" : pmCellToIsoDate(localText);
    } catch {
      localDate = "";
    }
    const utcText = sheetCell(cells, c.date);
    const dateText = localDate !== "" ? localText : utcText;
    const dateFromUtc = utcHeader && localDate === "";
    let utcDate = "";
    try {
      utcDate = localDate !== "" && utcText !== "" ? pmCellToIsoDate(utcText) : "";
    } catch {
      utcDate = "";
    }
    const offlineMethodUnclear = pay.offline >= 0 && ["true", "yes", "1"].includes(sheetNormalizeHeader(sheetCell(cells, pay.offline))) && ["", "other"].includes(sheetNormalizeHeader(sheetCell(cells, pay.method)));
    const amountText = sheetCell(cells, c.amount);
    let dated = false;
    try {
      dated = dateText !== "" && pmCellToIsoDate(dateText) !== "";
    } catch {
      dated = false;
    }
    if (!dated && (!donorName && !donorId || !amountText)) {
      out.skipped.push({ rowNumber, reason: cells.some(sheetIsTotalWord) ? "total line" : "no gift date and no donor or amount" });
      continue;
    }
    try {
      const held = notReceived(cells, pay);
      if (held) {
        out.skipped.push({ rowNumber, reason: held });
        continue;
      }
      if (!donorName && !donorId && !noDonor) throw new Error("no donor name or id");
      if (!dateText) throw new Error("no gift date");
      if (!amountText) throw new Error("no gift amount");
      const keyText = noDonor ? "" : npNormalizeText(donorId || donorName);
      if (!noDonor && !keyText) throw new Error(donorId ? "donor id has no letters or digits" : "donor name has no letters or digits");
      const valueText = sheetCell(cells, c.receivedValue);
      const record = {};
      headers.forEach((name, i) => {
        if (!(name in record)) record[name] = (cells[i] ?? "").trim();
      });
      const currency = currencyCode(sheetCell(cells, pay.currency));
      const disputeText = sheetCell(cells, pay.dispute);
      const feeText = sheetCell(cells, pay.feeCovered);
      let feeCovered = null;
      if (feeText !== "") {
        try {
          feeCovered = pmCellToCents(feeText);
        } catch {
          throw new Error(`the Fee Covered cell "${feeText}" is not an amount`);
        }
      }
      const gift = {
        rowNumber,
        donorKey: noDonor ? "" : donorId ? `id:${keyText}` : `name:${keyText}`,
        donorId,
        donorName: donorName || donorId,
        email,
        address: sheetCell(cells, c.address),
        date: pmCellToIsoDate(dateText),
        amount: pmCellToCents(amountText),
        fund: sheetCell(cells, c.fund) || NP_NO_FUND,
        receivedDescription: sheetCell(cells, c.receivedDescription),
        receivedValue: valueText ? pmCellToCents(valueText) : null,
        ...currency ? { currency } : {},
        ...dateFromUtc ? { dateFromUtc } : {},
        ...localDate !== "" ? { utcDate } : {},
        ...offlineMethodUnclear ? { offlineMethodUnclear } : {},
        ...disputeText !== "" ? { dispute: disputeText } : {},
        ...feeCovered !== null ? { feeCovered } : {},
        cells: record
      };
      if (noDonor) {
        out.anonymous.push(gift);
        out.skipped.push({ rowNumber, reason: NO_DONOR_REASON });
      } else {
        out.gifts.push(gift);
      }
    } catch (err) {
      out.problems.push({ rowNumber, reason: err instanceof Error ? err.message : "could not be read" });
    }
  }
  out.ignoredRows = out.skipped.length;
  return out;
}
function npBigTotal(amounts) {
  let total = 0n;
  for (const a of amounts) total += BigInt(a);
  return total;
}

export {
  assertCents,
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
  sheetRowChecks,
  sheetNormalizeHeader,
  NP_GIFT_ROLES,
  NP_GIFT_ROLE_LABELS,
  NP_GIFT_REQUIRED,
  NP_NO_FUND,
  NP_NO_DONOR,
  npIsFirstNameHeader,
  npAdjustGiftColumns,
  npCurrencyChecks,
  npGiftListChecks,
  npRowsLeftOut,
  npNormalizeText,
  npNormalizeEmail,
  npGuessGiftColumns,
  npExtractGifts,
  npBigTotal
};
