// Mathproven agent tools 0.1.10. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  pmAddDays,
  pmCellToCents,
  pmCellToIsoDate,
  pmNormalizeHeader
} from "./sheetCells.mjs";
import {
  CheckList,
  toDecimal
} from "./money.mjs";

// packages/core/src/property/ownerLedger.ts
function ownerFeePattern(text) {
  const t = text.trim();
  if (!t) return void 0;
  return new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
}
var LEDGER_SYNONYMS = {
  date: ["date", "transaction date", "posted date", "post date", "paid date", "entry date"],
  description: ["description", "memo", "details", "detail", "payee", "name", "notes", "note", "item"],
  amount: ["amount", "total", "net amount", "value"],
  type: ["type", "category", "kind", "account type", "transaction type", "class"]
};
function guessLedgerRow(header) {
  const names = header.map(pmNormalizeHeader);
  const taken = /* @__PURE__ */ new Set();
  const find = (role) => {
    for (const exact of [true, false]) {
      for (const syn of LEDGER_SYNONYMS[role]) {
        const i = names.findIndex((n, idx) => !taken.has(idx) && n !== "" && (exact ? n === syn : ` ${n} `.includes(` ${syn} `)));
        if (i >= 0) {
          taken.add(i);
          return i;
        }
      }
    }
    return -1;
  };
  const date = find("date");
  const amount = find("amount");
  const type = find("type");
  const description = find("description");
  return { date, description, amount, type };
}
function guessOwnerLedgerColumns(rows) {
  let best = { headerRow: Math.max(0, rows.findIndex((r) => r.some((c) => c.trim() !== ""))), date: -1, description: -1, amount: -1, type: -1 };
  let bestScore = 1;
  rows.slice(0, 25).forEach((row, i) => {
    const g = guessLedgerRow(row);
    const score = [g.date, g.description, g.amount, g.type].filter((c) => c >= 0).length;
    if (score > bestScore) {
      bestScore = score;
      best = { headerRow: i, ...g };
    }
  });
  return best;
}
var AMBIGUOUS_TYPE_WORDS = /\b(payments?|charges?|credits?|debits?|deposits?|checks?|cheques?|refunds?)\b/;
function ownerLedgerKind(typeText) {
  const t = pmNormalizeHeader(typeText);
  if (!t || AMBIGUOUS_TYPE_WORDS.test(t)) return void 0;
  if (/\b(distribution|distributions|draw|draws|owner payout|owner disbursement)\b/.test(t)) return "distribution";
  if (/\b(expense|expenses|bill|bills|repair|repairs|cost|costs)\b/.test(t)) return "expense";
  if (/\b(income|rent|revenue|receipt|receipts|collected)\b/.test(t)) return "income";
  return void 0;
}
var DISTRIBUTION_WORDS = /\b(owner (draw|distribution|payout|payment|disbursement)|distribution)\b/i;
function ownerLedgerSkipChecks(skipped, dismissed = []) {
  if (skipped.length === 0) return [{ id: "ledger-skipped", label: "Every row in the ledger file was imported", passed: true, severity: "error" }];
  const out = new Set(dismissed);
  return skipped.map((s) => {
    if (s.kind === "zero") return { id: `ledger-row-${s.rowNumber}`, label: `Row ${s.rowNumber} of the ledger file has an amount`, passed: false, severity: "warning", detail: "zero amount; not imported" };
    if (s.kind === "type-skip" || out.has(s.rowNumber)) return { id: `ledger-row-${s.rowNumber}`, label: `Row ${s.rowNumber} of the ledger file was left out by your choice`, passed: false, severity: "warning", detail: s.reason };
    return { id: `ledger-row-${s.rowNumber}`, label: `Row ${s.rowNumber} of the ledger file was imported`, passed: false, severity: "error", detail: `not imported: ${s.reason}` };
  });
}
function isUnusedLedgerRow(row, mapping) {
  const cell = (col) => col >= 0 ? (row[col] ?? "").trim() : "";
  if (row.every((c) => c.trim() === "")) return true;
  return !cell(mapping.date) && !cell(mapping.description) && /^0*(\.0*)?$/.test(cell(mapping.amount));
}
var rowList = (rows) => `${rows.length === 1 ? "row" : "rows"} ${rows.slice(0, 8).join(", ")}${rows.length > 8 ? ", …" : ""}`;
function extractOwnerLedger(rows, mapping, options = {}) {
  if (mapping.date < 0) throw new Error("Choose which column holds the date.");
  if (mapping.amount < 0) throw new Error("Choose which column holds the amount.");
  const cell = (row, col) => col >= 0 ? (row[col] ?? "").trim() : "";
  const typeMap = options.typeMap ?? {};
  const parsed = [];
  const skipped = [];
  const unknown = /* @__PURE__ */ new Map();
  rows.forEach((row, index) => {
    if (index <= mapping.headerRow || isUnusedLedgerRow(row, mapping)) return;
    const rawDate = cell(row, mapping.date);
    const rawAmount = cell(row, mapping.amount);
    const rowNumber = index + 1;
    if (!rawDate) return void skipped.push({ rowNumber, kind: "date", reason: "no date" });
    if (!rawAmount) return void skipped.push({ rowNumber, kind: "amount", reason: "no amount" });
    let date;
    let amount;
    try {
      date = pmCellToIsoDate(rawDate, options.dateOrder ?? "mdy");
    } catch {
      return void skipped.push({ rowNumber, kind: "date", reason: `the date "${rawDate}" could not be read` });
    }
    try {
      amount = pmCellToCents(rawAmount, { crIsNegative: false });
    } catch {
      return void skipped.push({ rowNumber, kind: "amount", reason: `the amount "${rawAmount}" could not be read` });
    }
    if (amount === 0) return void skipped.push({ rowNumber, kind: "zero", reason: "zero amount" });
    const description = cell(row, mapping.description);
    if (mapping.type >= 0) {
      const typeText = cell(row, mapping.type);
      const key = pmNormalizeHeader(typeText);
      const chosen = Object.prototype.hasOwnProperty.call(typeMap, key) ? typeMap[key] : void 0;
      const kind = chosen ?? ownerLedgerKind(typeText);
      if (kind === "skip") return void skipped.push({ rowNumber, kind: "type-skip", reason: typeText ? `rows of type "${typeText}" are left out` : "rows with no type are left out" });
      if (!kind) {
        const seen = unknown.get(key);
        if (seen) seen.rows += 1;
        else unknown.set(key, { key, text: typeText, rows: 1 });
        return void skipped.push({ rowNumber, kind: "type", reason: typeText ? `the type "${typeText}" is not recognized as income, expense, or distribution` : "no type" });
      }
      parsed.push({ rowNumber, date, description, amount, kind, hasType: true });
    } else {
      const kind = amount > 0 ? "income" : DISTRIBUTION_WORDS.test(description) ? "distribution" : "expense";
      parsed.push({ rowNumber, date, description, amount, kind, hasType: false });
    }
  });
  const typedOut = parsed.filter((p) => p.hasType && p.kind !== "income");
  const negativeRows = typedOut.filter((p) => p.amount < 0).map((p) => p.rowNumber);
  const positiveRows = typedOut.filter((p) => p.amount > 0).map((p) => p.rowNumber);
  const fixed = options.outflowSign === "negative" || options.outflowSign === "positive" ? options.outflowSign : null;
  const outflowSign = fixed ?? (typedOut.length === 0 ? "none" : negativeRows.length && positiveRows.length ? "mixed" : negativeRows.length ? "negative" : "positive");
  const outflowSignFrom = fixed ? "option" : "file";
  const unknownTypes = [...unknown.values()];
  const dismissed = options.dismissedRows ?? [];
  const checks = new CheckList();
  checks.addAll(ownerLedgerSkipChecks(skipped, dismissed));
  if (outflowSign === "mixed") {
    checks.that(
      "ledger-signs",
      "Expense and distribution rows are all written with the same sign",
      false,
      `${rowList(negativeRows)} ${negativeRows.length === 1 ? "is" : "are"} negative and ${rowList(positiveRows)} ${positiveRows.length === 1 ? "is" : "are"} positive, so the file does not show which is the normal way and which is a refund or reversal. Nothing was imported. Choose how this file writes expenses.`
    );
    return { income: [], expenses: [], distributions: [], skipped, placed: [], outflowSign, outflowSignFrom, reversals: [], unknownTypes, checks: checks.all };
  }
  const income = [];
  const expenses = [];
  const distributions = [];
  const placed = [];
  const reversals = [];
  for (const p of parsed) {
    let amount = p.amount;
    if (p.kind !== "income" && (!p.hasType || outflowSign === "negative")) amount = -amount;
    const entry = { date: p.date, description: p.description, amount };
    if (p.kind === "income") income.push(entry);
    else if (p.kind === "expense") expenses.push(entry);
    else distributions.push(entry);
    const place = { rowNumber: p.rowNumber, kind: p.kind, amount };
    placed.push(place);
    if (p.kind !== "income" && p.hasType && amount < 0) reversals.push(place);
  }
  const extract = { income, expenses, distributions, skipped, placed, outflowSign, outflowSignFrom, reversals, unknownTypes, checks: [] };
  if (reversals.length) {
    checks.that(
      "ledger-reversals",
      `Every expense and distribution row is written as a ${outflowSign} number`,
      false,
      `${rowList(reversals.map((r) => r.rowNumber))} ${reversals.length === 1 ? "is" : "are"} written the other way and ${reversals.length === 1 ? "was" : "were"} imported as a reversal (a negative line that reduces its total)`,
      "warning"
    );
  }
  checks.addAll(verifyOwnerLedger(rows, mapping, extract));
  extract.checks = checks.all;
  return extract;
}
function verifyOwnerLedger(rows, mapping, x) {
  const checks = new CheckList();
  const seen = /* @__PURE__ */ new Map();
  for (const n of [...x.placed.map((p) => p.rowNumber), ...x.skipped.map((s) => s.rowNumber)]) seen.set(n, (seen.get(n) ?? 0) + 1);
  const bad = [];
  const dataRows = /* @__PURE__ */ new Set();
  rows.forEach((row, index) => {
    if (index <= mapping.headerRow || isUnusedLedgerRow(row, mapping)) return;
    dataRows.add(index + 1);
    const times = seen.get(index + 1) ?? 0;
    if (times !== 1) bad.push(`row ${index + 1} is accounted for ${times} time(s)`);
  });
  for (const n of seen.keys()) if (!dataRows.has(n)) bad.push(`row ${n} is not a data row of the file`);
  checks.that("ledger-rows", "Every data row of the ledger file is either imported once or listed as left out once", bad.length === 0, bad.slice(0, 5).join("; "));
  const wrong = [];
  const typed = mapping.type >= 0;
  for (const p of x.placed) {
    let raw;
    try {
      raw = pmCellToCents((rows[p.rowNumber - 1]?.[mapping.amount] ?? "").trim(), { crIsNegative: false });
    } catch {
      wrong.push(`row ${p.rowNumber}: the cell is not an amount`);
      continue;
    }
    const expected = p.kind === "income" ? raw : !typed || x.outflowSign === "negative" ? -raw : raw;
    if (BigInt(expected) !== BigInt(p.amount)) wrong.push(`row ${p.rowNumber}: the cell gives ${toDecimal(expected)}, the import holds ${toDecimal(p.amount)}`);
    else if (!typed && raw > 0 !== (p.kind === "income")) wrong.push(`row ${p.rowNumber}: placed against its sign`);
    else if (typed && p.kind !== "income" && x.outflowSignFrom === "file" && p.amount < 0) wrong.push(`row ${p.rowNumber}: stored as a reversal although no sign convention was chosen`);
  }
  checks.that("ledger-amounts", "Every imported amount agrees with its cell in the file, read a second time", wrong.length === 0, wrong.slice(0, 5).join("; "));
  const lists = [["income", x.income], ["expense", x.expenses], ["distribution", x.distributions]];
  const off = [];
  for (const [kind, list] of lists) {
    const want = x.placed.filter((p) => p.kind === kind).map((p) => p.amount);
    const have = list.map((e) => e.amount);
    const total = (values) => values.reduce((a, v) => a + BigInt(v), 0n);
    if (want.length !== have.length || total(want) !== total(have) || want.some((v, i) => v !== have[i])) off.push(`${kind}: ${want.length} row(s) placed totaling ${total(want)} cents, list holds ${have.length} totaling ${total(have)} cents`);
  }
  checks.that("ledger-lists", "The income, expense, and distribution lists hold exactly the imported rows", off.length === 0, off.join("; "));
  return checks.all;
}
function bpText(feeBp) {
  const whole = Math.floor(feeBp / 100);
  const frac = feeBp % 100;
  return frac === 0 ? `${whole}%` : `${whole}.${String(frac).padStart(2, "0").replace(/0$/, "")}%`;
}
function ownerFeeRateText(managementFeeBp) {
  return bpText(managementFeeBp);
}
function ownerStatementTables(r) {
  const d = toDecimal;
  const i = r.input;
  const lines = (entries, total) => [
    ["Date", "Description", "Amount"],
    ...entries.map((e) => [e.date, e.description, d(e.amount)]),
    ["", "Total", d(total)]
  ];
  const summary = [
    ["Owner statement", "Amount"],
    ["Opening balance", d(i.openingBalance)],
    ["Income collected", d(r.totalIncome)],
    ["Expenses paid", d(-r.totalExpenses)],
    [`Management fee (${bpText(i.managementFeeBp)} of ${d(r.feeBase)})`, d(-r.managementFee)],
    ["Paid to owner", d(-r.totalDistributions)],
    ["Closing balance", d(r.closingBalance)]
  ];
  if (i.reserve !== void 0) summary.push(["Reserve held (included in closing balance)", d(i.reserve)]);
  return { summary, income: lines(i.income, r.totalIncome), expenses: lines(i.expenses, r.totalExpenses), distributions: lines(i.distributions, r.totalDistributions) };
}
function nextOwnerStatement(prior) {
  const p = prior.input;
  const periodStart = pmAddDays(p.periodEnd, 1);
  const [year, month] = periodStart.split("-").map(Number);
  const periodEnd = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  return {
    owner: p.owner,
    property: p.property,
    periodStart,
    periodEnd,
    openingBalance: prior.closingBalance,
    income: [],
    expenses: [],
    managementFeeBp: p.managementFeeBp,
    ...p.feeOnIncomeMatching ? { feeOnIncomeMatching: p.feeOnIncomeMatching } : {},
    distributions: [],
    ...p.reserve !== void 0 ? { reserve: p.reserve } : {}
  };
}

export {
  ownerFeePattern,
  guessOwnerLedgerColumns,
  ownerLedgerKind,
  ownerLedgerSkipChecks,
  extractOwnerLedger,
  verifyOwnerLedger,
  ownerFeeRateText,
  ownerStatementTables,
  nextOwnerStatement
};
