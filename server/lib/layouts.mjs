// Mathproven agent tools 0.1.12. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  BK_STATEMENT_ROLES,
  bkCellToIsoDate,
  bkDirectionHeader,
  bkDirectionWord,
  bkHeaderList,
  bkMoneyCell
} from "./cells-2.mjs";
import {
  CheckList
} from "./money.mjs";

// packages/core/src/bookkeeping/layouts.ts
var L = (id, name, issuer, kind, signRule, either = false) => ({ id, name, issuer, kind, kinds: either ? [kind, kind === "bank" ? "card" : "bank"] : [kind], signRule });
var BK_LAYOUTS = [
  L("chase-checking", "Chase checking export", "Chase", "bank", "Deposits are written as positive numbers and withdrawals as negative ones, so the signs are read as written."),
  L("chase-card", "Chase credit card export", "Chase", "card", "Charges are written as negative numbers, so the signs are flipped."),
  L("bofa-checking", "Bank of America checking export", "Bank of America", "bank", "Deposits are written as positive numbers and withdrawals as negative ones, so the signs are read as written; its beginning and ending balance lines are checked against the rows."),
  // The id keeps its name (other modules build on it); the same headerless file comes from checking, savings and card accounts.
  L("wells-fargo-checking", "Wells Fargo export with no header row", "Wells Fargo", "bank", "The file has no header row, so its first line is read as a transaction. Read as a bank account: deposits are positive and withdrawals negative, as written.", true),
  L("capital-one-card", "Capital One credit card export", "Capital One", "card", "Charges are in the Debit column and payments and credits in the Credit column."),
  L("amex-card", "American Express card export", "American Express", "card", "Charges are written as positive numbers and payments and credits as negative ones, so the signs are read as written."),
  L("discover-card", "Discover card export", "Discover", "card", "Charges are written as positive numbers and payments and credits as negative ones, so the signs are read as written."),
  // The same header may come from a Citi checking download, so the account chosen decides (kinds: card and bank).
  L("citi-card", "Citi export", "Citi", "card", "Read as a card account: the Debit column is charges and the Credit column payments and credits; a credit written as a negative number is taken by its size.", true),
  L("apple-card", "Apple Card export", "Apple Card", "card", "Purchases are written as positive numbers and payments and credits as negative ones, so the signs are read as written."),
  // 1 Dec 2026 (job J4b): public samples ally-a and ally-b, two owners; one header with or without spaces after the commas.
  L("ally-checking", "Ally Bank checking export", "Ally Bank", "bank", "Deposits are written as positive numbers and withdrawals as negative ones, so the signs are read as written."),
  // 1 Dec 2026: public samples usaa-a and usaa-c, two owners, one exact header.
  L("usaa-checking", "USAA checking export", "USAA", "bank", "Deposits are written as positive numbers and withdrawals as negative ones, so the signs are read as written."),
  // 1 Dec 2026, job 111 (the deeper search's samples; data/real-exports/public-samples/deep-sweep-2026-12-01-banks.md).
  // U.S. Bank writes the same header for checking and card downloads (a 2018 card download read for the header only),
  // so, as Wells Fargo's, the account chosen decides; its samples are checking files. Written "US Bank": the full stop
  // in "U.S." ends a sentence for the rules check's not-affiliated reading (scripts/check-rules.mjs saysNotAffiliated).
  // Both headers are written by other files too (sharedHeader): a file in them is not said to be the bank's.
  { ...L("us-bank", "US Bank export", "US Bank", "bank", "Money in is written as a positive number and money out as a negative one, and each row says DEBIT or CREDIT in its Transaction column. Read as a bank account, the signs are read as written.", true), sharedHeader: true },
  { ...L("pnc-checking", "PNC checking export", "PNC", "bank", "Withdrawals and deposits are in their own columns, both written without a sign."), sharedHeader: true },
  // Capital One's 360 checking and savings download; its credit card download is 'capital-one-card'.
  L("capital-one-checking", "Capital One 360 checking export", "Capital One", "bank", "Each amount is written without a sign, and its Transaction Type (Debit or Credit) says which way the money went: Debit is money out, Credit money in."),
  L("mercury-checking", "Mercury account export", "Mercury", "bank", "Money in is written as a positive number and money out as a negative one, so the signs are read as written."),
  L("schwab-checking", "Charles Schwab Bank checking export", "Charles Schwab Bank", "bank", "Withdrawals and deposits are in their own columns, both written without a sign.")
];
var layoutOf = (id) => BK_LAYOUTS.find((l) => l.id === id);
function bkLayoutOf(layout) {
  const rest = layout.name.startsWith(`${layout.issuer} `) ? layout.name.slice(layout.issuer.length + 1) : layout.name;
  return `the layout of ${layout.issuer}'s ${rest}`;
}
function bkLayoutSaid(match) {
  return match.layout.sharedHeader ? `read by its columns, ${bkLayoutOf(match.layout)}` : match.layout.name;
}
var norm = (cell) => (cell ?? "").replace(/^\uFEFF/, "").trim().replace(/\s+/g, " ").toLowerCase();
function normRow(row) {
  const out = (row ?? []).map(norm);
  while (out.length > 0 && out[out.length - 1] === "") out.pop();
  return out;
}
var blank = (row) => (row ?? []).every((c) => c.trim() === "");
var AMEX_LONG = ["extended details", "appears on your statement as", "address", "city/state", "zip code", "country", "reference", "category"];
var SPECS = [
  {
    id: "chase-checking",
    variants: [["details", "posting date", "description", "amount", "type", "balance", "check or slip #"]],
    roles: { date: "posting date", description: "description", amount: "amount", balance: "balance" },
    extra: { details: "details", type: "type", checkNumber: "check or slip #" }
  },
  {
    id: "chase-card",
    variants: [["transaction date", "post date", "description", "category", "type", "amount", "memo"]],
    roles: { date: "post date", description: "description", amount: "amount" },
    extra: { otherDate: "transaction date", category: "category", type: "type", memo: "memo" }
  },
  {
    id: "bofa-checking",
    variants: [["date", "description", "amount", "running bal."]],
    roles: { date: "date", description: "description", amount: "amount", balance: "running bal." },
    extra: {},
    summary: true
  },
  {
    id: "capital-one-card",
    variants: [["transaction date", "posted date", "card no.", "description", "category", "debit", "credit"]],
    roles: { date: "posted date", description: "description", debit: "debit", credit: "credit" },
    extra: { otherDate: "transaction date", account: "card no.", category: "category" }
  },
  {
    id: "amex-card",
    variants: [
      // (Not ['date', 'description', 'amount']: any plain file's header; review of 30 Nov 2026.)
      ["date", "description", "card member", "account #", "amount"],
      ["date", "description", "amount", ...AMEX_LONG],
      ["date", "description", "card member", "account #", "amount", ...AMEX_LONG]
    ],
    roles: { date: "date", description: "description", amount: "amount" },
    extra: { member: "card member", account: "account #", memo: "extended details", merchant: "appears on your statement as", reference: "reference", category: "category" }
  },
  {
    id: "discover-card",
    variants: [["trans. date", "post date", "description", "amount", "category"]],
    roles: { date: "post date", description: "description", amount: "amount" },
    extra: { otherDate: "trans. date", category: "category" }
  },
  {
    id: "citi-card",
    variants: [
      ["status", "date", "description", "debit", "credit"],
      ["status", "date", "description", "debit", "credit", "member name"]
    ],
    roles: { date: "date", description: "description", debit: "debit", credit: "credit" },
    extra: { status: "status", member: "member name" }
  },
  {
    id: "apple-card",
    variants: [["transaction date", "clearing date", "description", "merchant", "category", "type", "amount (usd)", "purchased by"]],
    roles: { date: "transaction date", description: "description", amount: "amount (usd)" },
    extra: { otherDate: "clearing date", merchant: "merchant", category: "category", type: "type", member: "purchased by" }
  },
  {
    // Ally writes "Date, Time, Amount, Type, Description" (a space after each comma; trimmed here like every cell) or
    // the same without the spaces. Dates are written YYYY-MM-DD.
    id: "ally-checking",
    variants: [["date", "time", "amount", "type", "description"]],
    roles: { date: "date", description: "description", amount: "amount" },
    extra: { time: "time", type: "type" }
  },
  {
    // USAA: Status is Posted or Pending (read through bkLayoutPageMapping, as Citi's Cleared or Pending).
    id: "usaa-checking",
    variants: [["date", "description", "original description", "category", "amount", "status"]],
    roles: { date: "date", description: "description", amount: "amount" },
    extra: { memo: "original description", category: "category", status: "status" }
  },
  // Job 111 (1 Dec 2026). Each header word for word as the bank writes it (deep-sweep-2026-12-01-banks.md compares them
  // with real downloads and third-party column guides).
  {
    // U.S. Bank: the merchant is in Name; Memo holds the bank's own note ("Download from usbank.com." and reference
    // codes) and is empty in some files, so it is never the description. Transaction is DEBIT or CREDIT.
    id: "us-bank",
    variants: [["date", "transaction", "name", "memo", "amount"]],
    roles: { date: "date", description: "name", amount: "amount" },
    extra: { type: "transaction", memo: "memo" }
  },
  {
    // PNC: unsigned Withdrawals and Deposits (a dollar sign and thousands commas allowed), and a running Balance.
    id: "pnc-checking",
    variants: [["date", "description", "withdrawals", "deposits", "balance"]],
    roles: { date: "date", description: "description", debit: "withdrawals", credit: "deposits", balance: "balance" },
    extra: {}
  },
  {
    // Capital One 360: an unsigned Transaction Amount beside Transaction Type (Debit or Credit, read as job 103's word
    // column), dates with two-digit years, and a running Balance.
    id: "capital-one-checking",
    variants: [["account number", "transaction description", "transaction date", "transaction type", "transaction amount", "balance"]],
    roles: { date: "transaction date", description: "transaction description", amount: "transaction amount", balance: "balance" },
    extra: { account: "account number" },
    direction: "transaction type"
  },
  {
    // Mercury: 14 columns, and since 2026 two more (Check Number, Tags). Status is Sent, Pending, Failed or Cancelled
    // (and, by Mercury's API, Reversed or Blocked, which are not read): see STATUS_WORDS.
    id: "mercury-checking",
    variants: [
      ["date (utc)", "description", "amount", "status", "source account", "bank description", "reference", "note", "last four digits", "name on card", "category", "gl code", "timestamp", "original currency"],
      ["date (utc)", "description", "amount", "status", "source account", "bank description", "reference", "note", "last four digits", "name on card", "category", "gl code", "timestamp", "original currency", "check number", "tags"]
    ],
    roles: { date: "date (utc)", description: "description", amount: "amount" },
    extra: { status: "status", account: "source account", memo: "bank description", reference: "reference", member: "name on card", category: "category", checkNumber: "check number" }
  },
  {
    // Charles Schwab Bank: unsigned Withdrawal and Deposit, RunningBalance (one word) as the balance, Status Posted or
    // Pending (a Pending row has no RunningBalance).
    id: "schwab-checking",
    variants: [["date", "status", "type", "checknumber", "description", "withdrawal", "deposit", "runningbalance"]],
    roles: { date: "date", description: "description", debit: "withdrawal", credit: "deposit", balance: "runningbalance" },
    extra: { status: "status", type: "type", checkNumber: "checknumber" }
  }
];
var ROLES = ["date", "description", "amount", "debit", "credit", "balance"];
function matchFor(spec, header, headerRow) {
  const columns = Object.fromEntries(ROLES.map((role) => [role, spec.roles[role] === void 0 ? -1 : header.indexOf(spec.roles[role])]));
  const extra = {};
  for (const [key, name] of Object.entries(spec.extra)) {
    const at = header.indexOf(name);
    if (at >= 0) extra[key] = at;
  }
  const mapping = { headerRow, columns, dateOrder: "mdy", flipSigns: spec.id === "chase-card" };
  if (spec.direction !== void 0) mapping.direction = header.indexOf(spec.direction);
  return { layout: layoutOf(spec.id), mapping, extra };
}
var SUMMARY_HEAD = ["description", "", "summary amt."];
var SUMMARY_LINE = /^(beginning balance|total credits|total debits|ending balance)\b/;
function underSummary(rows, first) {
  if (normRow(rows[first]).join("") !== SUMMARY_HEAD.join("")) return -1;
  for (let i = first + 1; i < Math.min(rows.length, first + 25); i++) {
    if (blank(rows[i])) continue;
    if (SUMMARY_LINE.test(norm(rows[i][0]))) continue;
    return i;
  }
  return -1;
}
var WF_DATE = /^\d{1,2}\/\d{1,2}\/\d{4}$/;
var WF_AMOUNT = /^-?(\d{1,3}(,\d{3})+|\d+)(\.\d{1,2})?$/;
function wellsFargoRow(row) {
  if (row.length < 5 || row.slice(5).some((c) => c.trim() !== "")) return false;
  const [date, amount, star, check] = row.map((c) => c.trim());
  if (!WF_DATE.test(date) || !WF_AMOUNT.test(amount) || star !== "*" || !/^\d*$/.test(check)) return false;
  try {
    bkCellToIsoDate(date, "mdy");
    return bkMoneyCell(amount) !== void 0;
  } catch {
    return false;
  }
}
function bkRecognizeLayout(rows) {
  const first = rows.findIndex((r) => !blank(r));
  if (first < 0) return null;
  const at = (index) => {
    const header = normRow(rows[index]);
    const key = header.join("");
    for (const spec of SPECS) {
      if (index !== first && !spec.summary) continue;
      if (!spec.variants.some((v) => v.join("") === key)) continue;
      return matchFor(spec, header, index);
    }
    return null;
  };
  const byHeader = at(first);
  if (byHeader) return byHeader;
  const below = underSummary(rows, first);
  if (below >= 0) {
    const bofa = at(below);
    if (bofa) return bofa;
  }
  const filled = rows.filter((r) => !blank(r)).slice(0, 5);
  if (filled.every(wellsFargoRow)) {
    return {
      layout: layoutOf("wells-fargo-checking"),
      mapping: { headerRow: -1, columns: { date: 0, description: 4, amount: 1, debit: -1, credit: -1, balance: -1 }, dateOrder: "mdy", flipSigns: false },
      extra: { checkNumber: 3 }
    };
  }
  return null;
}
function bkLayoutMappingFor(match, kind) {
  const m = match.mapping;
  const turn = kind !== match.layout.kind && m.columns.amount >= 0;
  return { ...m, columns: { ...m.columns }, flipSigns: turn ? !m.flipSigns : m.flipSigns };
}
var STATUS_WORDS = {
  "citi-card": { read: "Cleared" },
  "usaa-checking": { read: "Posted" },
  "schwab-checking": { read: "Posted" },
  "mercury-checking": { read: "Sent", listed: ["Failed", "Cancelled"] }
};
var statusWordOf = (match) => STATUS_WORDS[match.layout.id]?.read ?? "Cleared";
var statusListedOf = (match) => STATUS_WORDS[match.layout.id]?.listed ?? [];
var orList = (words) => words.length < 2 ? words[0] ?? "" : `${words.slice(0, -1).join(", ")} or ${words[words.length - 1]}`;
function bkLayoutPageMapping(match, kind) {
  return bkLayoutWithStatus(match, bkLayoutMappingFor(match, kind));
}
function bkLayoutWithStatus(match, mapping) {
  const status = match.extra?.status;
  if (status === void 0 || (mapping.status ?? -1) >= 0 || mapping.headerRow !== match.mapping.headerRow) return mapping;
  if (Object.values(mapping.columns).includes(status) || mapping.direction === status) return mapping;
  const listed = statusListedOf(match);
  return { ...mapping, status, statusWord: statusWordOf(match), ...listed.length > 0 ? { statusListed: listed } : {} };
}
function bkLayoutStatusRule(match) {
  if (match.extra?.status === void 0) return null;
  const listed = statusListedOf(match);
  if (listed.length === 0) return `Rows whose Status is Pending are on no statement yet, so they are left out and not summed; a Status other than ${statusWordOf(match)} or Pending is a row that cannot be read.`;
  return `Rows whose Status is Pending are on no statement yet, and rows whose Status is ${orList(listed)} moved no money, so they are left out and not summed; a Status other than ${orList([statusWordOf(match), "Pending", ...listed])} is a row that cannot be read.`;
}
function bkPendingNote(pending) {
  const all = pending ?? [];
  if (all.length === 0) return null;
  const list = (rows) => rows.slice(0, 10).map((p) => `row ${p.rowNumber}${p.status === void 0 ? "" : ` (${p.status})`}`).join(", ") + (rows.length > 10 ? `, and ${rows.length - 10} more` : "");
  const waiting = all.filter((p) => p.status === void 0);
  const moved = all.filter((p) => p.status !== void 0);
  const out = [];
  if (waiting.length > 0) out.push(`${waiting.length === 1 ? "1 Pending row" : `${waiting.length} Pending rows`} listed and not summed (on no statement yet): ${list(waiting)}.`);
  if (moved.length > 0) {
    const words = orList([...new Set(moved.map((p) => p.status))]);
    out.push(`${moved.length} ${words} ${moved.length === 1 ? "row" : "rows"} listed and not summed (no money moved): ${list(moved)}.`);
  }
  return out.join(" ");
}
function amountsRead(kind, flip) {
  if (kind === "card") return flip ? "a negative amount is read as a charge and a positive one as a payment or credit" : "a positive amount is read as a charge and a negative one as a payment or credit";
  return flip ? "a positive amount is read as money out and a negative one as money in" : "a positive amount is read as money in and a negative one as money out";
}
function bkLayoutSignRule(match, kind = match.layout.kind, flipSigns) {
  const single = match.mapping.columns.amount >= 0;
  if (single && flipSigns !== void 0 && flipSigns !== bkLayoutMappingFor(match, kind).flipSigns) {
    return `The sign choice below differs from this layout's own: ${amountsRead(kind, flipSigns)}.`;
  }
  if (kind === match.layout.kind) return match.layout.signRule;
  if (match.layout.id === "citi-card") return "Read as a bank account: the Debit column is money out and the Credit column money in.";
  if (match.layout.id === "wells-fargo-checking") return "The file has no header row, so its first line is read as a transaction. Read as a card account, the signs are turned round: money out as written is a charge.";
  if (match.layout.kind === "card") {
    if (!single) return "On this page the Debit column (charges) is read as money out and the Credit column (payments and credits) as money in.";
    return match.mapping.flipSigns ? "Charges are written as negative numbers, so on this page a charge is read as money out as written." : "Charges are written as positive numbers, so on this page the signs are flipped and a charge is read as money out.";
  }
  return single ? "Read here as a card account, so the signs are flipped: money out is read as more owed." : "Read here as a card account: the money out column is read as more owed.";
}
function direction(amount, kind) {
  const a = BigInt(amount);
  if (a === 0n) return null;
  if (kind === "bank") return a > 0n ? "in" : "out";
  return a > 0n ? "out" : "in";
}
var DETAILS = { debit: "out", check: "out", credit: "in", dslip: "in" };
var ALLY_TYPES = /* @__PURE__ */ new Map([["withdrawal", "out"], ["deposit", "in"]]);
var US_BANK_WORDS = /* @__PURE__ */ new Map([["debit", "out"], ["credit", "in"]]);
var CARD_TYPES = { sale: "out", purchase: "out", fee: "out", interest: "out", debit: "out", installment: "out", payment: "in", return: "in", refund: "in", credit: "in" };
var CARD_PAYMENT = /\bthank you\b|\bpayment received\b|\binternet payment\b|^\s*payments?\b/i;
var AUTOPAY = /\bauto[ -]?pay\b/i;
var PAYMENT_WORD = /\b(payments?|pymt|pmt)\b/i;
var cardPayment = (text) => CARD_PAYMENT.test(text) || AUTOPAY.test(text) && PAYMENT_WORD.test(text);
var NOT_A_PAYMENT = /\b(fees?|charges?|interest|late|returned|reversal|reversed|reverse|protection|insurance|plan)\b/i;
var TURNED_ROUND = /\b(reversal|reversed|reverse|returned|waived?)\b/i;
function signCheck(checks, id, label, what, rows, extract, kind, word, warning) {
  let judged = 0;
  const wrong = [];
  for (const t of extract.transactions) {
    const row = rows[t.rowNumber - 1];
    if (!row) continue;
    const w = word(row);
    const dir = direction(t.amount, kind);
    if (!w || !dir) continue;
    judged++;
    if (w.expect !== dir) wrong.push(`row ${t.rowNumber} (${w.text})`);
  }
  const say = (d) => kind === "card" ? d === "out" ? "more owed" : "less owed" : d === "out" ? "money out" : "money in";
  const counted = `${label} (${judged} row${judged === 1 ? "" : "s"} judged)`;
  if (warning) {
    checks.that(id, counted, wrong.length === 0, warning(wrong, judged), "warning");
    return;
  }
  checks.that(
    id,
    counted,
    wrong.length === 0,
    `${wrong.length} of ${judged} ${what} disagree with the sign as read; first: ${wrong[0] ?? ""}. Rows read the other way round may mean the amount column or the sign choice is wrong (on this reading ${say("out")} is ${kind === "card" ? "positive" : "negative"}).`
  );
}
function summaryBlock(rows, headerRow) {
  const out = /* @__PURE__ */ new Map();
  const first = rows.findIndex((r) => !blank(r));
  if (first < 0 || first >= headerRow || normRow(rows[first]).join("") !== SUMMARY_HEAD.join("")) return out;
  const amountAt = normRow(rows[first]).indexOf("summary amt.");
  for (let i = first + 1; i < headerRow; i++) {
    const m = SUMMARY_LINE.exec(norm(rows[i]?.[0]));
    if (!m) continue;
    try {
      const v = bkMoneyCell(rows[i][amountAt]);
      if (v !== void 0) out.set(m[1], BigInt(v));
    } catch {
    }
  }
  return out;
}
function bkLayoutChecks(match, rows, extract, kind = match.layout.kind) {
  const checks = new CheckList();
  const id = match.layout.id;
  const extra = match.extra ?? {};
  const cellAt = (row, col) => col === void 0 || col < 0 ? "" : (row[col] ?? "").trim();
  const descCol = match.mapping.columns.description;
  if (id === "chase-checking" && extra.details !== void 0) {
    signCheck(checks, "layout-details-sign", "Each row's Details (DEBIT or CHECK: money out; CREDIT or DSLIP: money in) agrees with its sign as read", "Details", rows, extract, kind, (row) => {
      const text = cellAt(row, extra.details);
      const expect = DETAILS[text.toLowerCase()];
      return expect ? { expect, text } : null;
    });
  }
  if (id === "ally-checking" && extra.type !== void 0) {
    signCheck(checks, "layout-deposit-sign", "Each row's Type (Withdrawal: money out; Deposit: money in) agrees with its sign as read", "Types", rows, extract, kind, (row) => {
      const text = cellAt(row, extra.type);
      const expect = ALLY_TYPES.get(text.toLowerCase());
      return expect ? { expect, text } : null;
    });
  }
  if (id === "us-bank" && extra.type !== void 0) {
    signCheck(checks, "layout-transaction-sign", "Each row's Transaction (DEBIT: money out; CREDIT: money in) agrees with its sign as read", "Transaction words", rows, extract, kind, (row) => {
      const text = cellAt(row, extra.type);
      const expect = US_BANK_WORDS.get(text.toLowerCase());
      return expect ? { expect, text } : null;
    });
  }
  if (id === "mercury-checking" && extra.account !== void 0) {
    const accounts = /* @__PURE__ */ new Map();
    for (const t of extract.transactions) {
      const name = cellAt(rows[t.rowNumber - 1] ?? [], extra.account);
      if (name !== "") accounts.set(name, (accounts.get(name) ?? 0) + 1);
    }
    const each = [...accounts].map(([name, n]) => `${name}: ${n} row${n === 1 ? "" : "s"}`).join("; ");
    checks.that(
      "layout-one-account",
      `The rows read are from one account (Source Account; ${accounts.size} account${accounts.size === 1 ? "" : "s"} found)`,
      accounts.size <= 1,
      `The rows read come from ${accounts.size} accounts (${each}). A statement is one account's: export one account at a time for its balances to be checked.`,
      "warning"
    );
  }
  if ((id === "chase-card" || id === "apple-card") && extra.type !== void 0) {
    signCheck(checks, "layout-type-sign", "Each row's Type agrees with its sign as read (Sale, Purchase, Fee, Interest: more owed; Payment, Return, Credit: less owed)", "Types", rows, extract, kind, (row) => {
      const text = cellAt(row, extra.type);
      const expect = CARD_TYPES[text.toLowerCase()];
      return expect && !TURNED_ROUND.test(cellAt(row, descCol)) ? { expect, text } : null;
    });
  }
  const card = match.layout.kinds.includes("card") && (match.layout.kinds.length === 1 || kind === "card");
  if (card && extra.type === void 0) {
    signCheck(
      checks,
      "layout-payment-sign",
      "Rows whose description reads as a card payment (thank you, autopay, payment received) read as less owed",
      "payment rows",
      rows,
      extract,
      kind,
      (row) => {
        const text = cellAt(row, descCol);
        return cardPayment(text) && !NOT_A_PAYMENT.test(text) ? { expect: "in", text: "a payment" } : null;
      },
      (wrong, judged) => {
        const list = wrong.slice(0, 5).map((w) => w.replace(/ \(a payment\)$/, "")).join(", ");
        return `${wrong.length} of ${judged} rows whose description reads as a card payment are read as charges (more owed): ${list}${wrong.length > 5 ? ", ..." : ""}. A card payment lowers what is owed; those rows are worth a look.`;
      }
    );
  }
  if (id === "bofa-checking") {
    const s = summaryBlock(rows, match.mapping.headerRow);
    if (s.size > 0) {
      let moneyIn = 0n;
      let moneyOut = 0n;
      for (const t of extract.transactions) {
        const a = BigInt(t.amount);
        const d = direction(t.amount, kind);
        if (d === "in") moneyIn += a < 0n ? -a : a;
        else if (d === "out") moneyOut += a < 0n ? -a : a;
      }
      const abs = (v) => v === void 0 ? void 0 : v < 0n ? -v : v;
      const credits = abs(s.get("total credits"));
      const debits = abs(s.get("total debits"));
      const cents = (v) => v === void 0 ? "missing" : v.toString();
      checks.that("layout-summary-credits", "The file's own Total credits line equals the money in read", credits === moneyIn, `Total credits ${cents(credits)} cents; money in read ${moneyIn.toString()} cents`);
      checks.that("layout-summary-debits", "The file's own Total debits line equals the money out read", debits === moneyOut, `Total debits ${cents(debits)} cents; money out read ${moneyOut.toString()} cents`);
      const b = s.get("beginning balance");
      const e = s.get("ending balance");
      const c = s.get("total credits");
      const dbt = s.get("total debits");
      const rolls = b !== void 0 && e !== void 0 && c !== void 0 && dbt !== void 0 && b + (c < 0n ? -c : c) - (dbt < 0n ? -dbt : dbt) === e;
      checks.that("layout-summary-roll", "The file's own summary rolls: Beginning balance + Total credits - Total debits = Ending balance", rolls, b === void 0 || e === void 0 ? "the summary has no Beginning or Ending balance line" : `the summary is off by ${(e - (b + (abs(c) ?? 0n) - (abs(dbt) ?? 0n))).toString()} cents`);
    }
  }
  return checks.all;
}

// packages/core/src/bookkeeping/statementRead.ts
var BALANCE_LINE = /^(beginning|opening|starting|ending|closing) balance\b/i;
function bkReadStatementRows(rows, mapping, kind = "bank") {
  if (!Number.isInteger(mapping.headerRow) || mapping.headerRow < -1) throw new Error("The header row is not a row of the file.");
  if (rows.length <= mapping.headerRow + 1) throw new Error(mapping.headerRow < 0 ? "The file has no rows." : "The file has no rows under its header row.");
  const col = mapping.columns;
  const headers = bkHeaderList(rows, mapping.headerRow);
  if (col.date < 0) throw new Error(`No "Date" column could be identified (${headers}). Choose it in the column mapping.`);
  const single = col.amount >= 0;
  const split = col.debit >= 0 || col.credit >= 0;
  if (!single && !split) throw new Error(`No amount column could be identified (${headers}). Choose one amount column, or the money out and money in columns, in the column mapping.`);
  if (single && split) throw new Error("Choose either one amount column or the money out and money in columns, not both.");
  const wordCol = mapping.direction ?? -1;
  const letters = wordCol >= 0 && mapping.headerRow >= 0 && bkDirectionHeader(rows[mapping.headerRow]?.[wordCol]);
  if (wordCol >= 0 && !single) throw new Error("A Debit or Credit word column is read with one amount column, not with money out and money in columns. Choose one amount column, or no word column.");
  const statusCol = mapping.status ?? -1;
  const readWords = mapping.statusWord ? [mapping.statusWord.toLowerCase()] : ["cleared", "posted"];
  const readSaid = mapping.statusWord ?? "Cleared, Posted";
  const listed = statusCol >= 0 ? mapping.statusListed ?? [] : [];
  const listedLower = listed.map((w) => w.toLowerCase());
  const knownSaid = listed.length === 0 ? `${readSaid} or Pending` : `${readSaid}, Pending, ${listed.slice(0, -1).join(", ")}${listed.length > 1 ? " or " : ""}${listed[listed.length - 1]}`;
  const used = [...BK_STATEMENT_ROLES.map((role) => col[role]), wordCol, statusCol].filter((index) => index >= 0);
  if (new Set(used).size !== used.length) throw new Error("The same column is chosen for two different parts. Each column can be used once.");
  const out = { transactions: [], problems: [], ignoredRows: 0 };
  for (let i = mapping.headerRow + 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.every((cell2) => cell2.trim() === "")) continue;
    const cell = (index) => index < 0 ? "" : (row[index] ?? "").trim();
    const reasons = [];
    const unread = [];
    const money = (text, what) => {
      try {
        return bkMoneyCell(text, kind);
      } catch {
        unread.push(`the ${what} "${text}" could not be read`);
        return void 0;
      }
    };
    const dateText = cell(col.date);
    const amountCell = money(cell(col.amount), "amount");
    const debitCell = money(cell(col.debit), "money out amount");
    const creditCell = money(cell(col.credit), "money in amount");
    const noAmount = amountCell === void 0 && debitCell === void 0 && creditCell === void 0 && unread.length === 0;
    if (dateText === "" && noAmount) {
      out.ignoredRows += 1;
      continue;
    }
    const balanceWords = noAmount && cell(col.balance) !== "" ? BALANCE_LINE.exec(cell(col.description)) : null;
    if (balanceWords) {
      let stated;
      try {
        stated = bkMoneyCell(cell(col.balance), kind);
      } catch {
        stated = void 0;
      }
      if (stated !== void 0) {
        out.ignoredRows += 1;
        const side = /^(ending|closing)/i.test(balanceWords[1] ?? "") ? "closing" : "opening";
        (out.balanceLines ??= []).push({ rowNumber: i + 1, side, balance: stated });
        continue;
      }
    }
    const statusText = statusCol >= 0 ? cell(statusCol) : "";
    if (statusCol >= 0 && statusText.toLowerCase() === "pending") {
      out.ignoredRows += 1;
      (out.pending ??= []).push({ rowNumber: i + 1, description: cell(col.description) });
      continue;
    }
    const listedAt = listedLower.indexOf(statusText.toLowerCase());
    if (statusCol >= 0 && statusText !== "" && listedAt >= 0) {
      out.ignoredRows += 1;
      (out.pending ??= []).push({ rowNumber: i + 1, description: cell(col.description), status: listed[listedAt] });
      continue;
    }
    if (statusCol >= 0 && !readWords.includes(statusText.toLowerCase())) reasons.push(statusText === "" ? "no Status" : `the Status "${statusText}" is not ${knownSaid}`);
    const balanceCell = money(cell(col.balance), "balance");
    let date = "";
    if (dateText === "") reasons.push("no date");
    else {
      try {
        date = bkCellToIsoDate(dateText, mapping.dateOrder);
      } catch {
        reasons.push(`the date "${dateText}" could not be read`);
      }
    }
    if (noAmount) reasons.push("no amount");
    reasons.push(...unread);
    const debit = debitCell === void 0 ? 0 : debitCell < 0 ? -debitCell : debitCell;
    const credit = creditCell === void 0 ? 0 : creditCell < 0 ? -creditCell : creditCell;
    if (debit !== 0 && credit !== 0) reasons.push("both a money out and a money in amount on one row");
    const amountText = cell(col.amount);
    const written = amountCell === void 0 ? 0 : amountCell;
    const marked = /(CR|DR)$/i.test(amountText);
    const asRead = mapping.flipSigns && !marked && written !== 0 ? -written : written;
    let way;
    if (wordCol >= 0) {
      const wordText = cell(wordCol);
      way = bkDirectionWord(wordText, letters);
      if (!way) reasons.push(wordText === "" ? "no Debit or Credit word" : `the word "${wordText}" is neither Debit nor Credit`);
      else if (amountCell !== void 0 && asRead !== 0 && (marked || written < 0 || amountText.startsWith("+"))) {
        const readWay = kind === "card" === asRead > 0 ? "out" : "in";
        const say = (w) => kind === "card" ? w === "out" ? "a charge" : "a payment or credit" : w === "out" ? "money out" : "money in";
        if (readWay !== way) reasons.push(`the amount "${amountText}" reads as ${say(readWay)} but the row says "${wordText}"`);
      }
    }
    if (reasons.length > 0) {
      out.problems.push({ rowNumber: i + 1, reason: reasons.join("; ") });
      continue;
    }
    let amount;
    if (single && way) {
      const size = written < 0 ? -written : written;
      amount = size === 0 ? 0 : kind === "card" === (way === "out") ? size : -size;
    } else if (single) amount = asRead;
    else amount = kind === "card" ? debit - credit : credit - debit;
    const txn = { rowNumber: i + 1, date, description: cell(col.description), amount };
    if (balanceCell !== void 0) txn.balance = balanceCell;
    out.transactions.push(txn);
  }
  return out;
}

export {
  BK_LAYOUTS,
  bkLayoutOf,
  bkLayoutSaid,
  bkRecognizeLayout,
  bkLayoutMappingFor,
  bkLayoutPageMapping,
  bkLayoutWithStatus,
  bkLayoutStatusRule,
  bkPendingNote,
  bkLayoutSignRule,
  bkLayoutChecks,
  bkReadStatementRows
};
