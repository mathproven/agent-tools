// Mathproven agent tools 0.1.10. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  BK_GROUP_TOTALS_MONEY,
  bkGroupTotals,
  bkGroupTotalsTable
} from "./groupTotals.mjs";
import {
  bkBalancesSheet,
  bkExportBase,
  bkExportFiles,
  bkExportSheet,
  bkOfxClean,
  bkPlainColumns,
  bkReadOfx,
  bkWorkbookReadBack
} from "./bankExport.mjs";
import {
  bkCellToIsoDate
} from "./cells-2.mjs";
import {
  parseCsv,
  unguardCell
} from "./csv.mjs";
import {
  CheckList,
  decimalToCents,
  toDecimal
} from "./money.mjs";

// packages/core/src/bookkeeping/cardExportChecks.ts
var BK_CATEGORY_TURNED = /\b(reversal|reversed|reverse|returned|returns?|refunds?|refunded|adjustments?|waived?)\b/i;
function bkDateCell(raw, order) {
  const s = (raw ?? "").trim();
  try {
    return s === "" ? "" : bkCellToIsoDate(s, order);
  } catch {
    return s;
  }
}
var SCIENTIFIC = /^[+-]?\d+(\.\d+)?[eE][+-]?\d+$/;
function bkCardNumberLost(raw) {
  return SCIENTIFIC.test((raw ?? "").trim());
}
function bkLastFour(raw) {
  const s = (raw ?? "").trim();
  if (SCIENTIFIC.test(s)) return "";
  const digits = s.replace(/\D/g, "");
  return digits.length > 4 ? digits.slice(-4) : s;
}
function bkDateColumnUsed(base, rows, ownAt, ownName) {
  const at = base.mapping.columns.date;
  if (at === ownAt) return { name: ownName, own: true };
  const header = base.mapping.headerRow >= 0 ? (rows[base.mapping.headerRow]?.[at] ?? "").replace(/^﻿/, "").trim() : "";
  return { name: header || `column ${at + 1}`, own: false };
}
function bkDatedByNote(used, ownName, ownWhy, otherName) {
  return used.own ? `Each row is dated by its ${ownName}${ownWhy}; its ${otherName} is kept beside it with the days between.` : `Each row is dated by its ${used.name}, the date column chosen in place of the ${ownName}; the ${ownName} and the ${otherName} are both kept as the file writes them, with the days between.`;
}
function bkRowDirection(amount, kind) {
  const a = BigInt(amount);
  if (a === 0n) return null;
  if (kind === "bank") return a > 0n ? "in" : "out";
  return a > 0n ? "out" : "in";
}
var plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
function bkWordSignCheck(base, id, label, judge, severity = "error") {
  let judged = 0;
  const wrong = [];
  for (const r of base.rows) {
    const w = judge(r);
    const dir = bkRowDirection(r.amount, base.kind);
    if (!w || !dir) continue;
    judged++;
    if (w.expect !== dir) wrong.push(`row ${r.rowNumber} (${w.word})`);
  }
  const say = (d) => base.kind === "card" ? d === "in" ? "less owed" : "more owed" : d === "in" ? "money in" : "money out";
  const checks = new CheckList();
  checks.that(
    id,
    `${label} (${plural(judged, "row")} judged)`,
    wrong.length === 0,
    `${wrong.length} of ${judged} read the other way round; first: ${wrong[0] ?? ""}. On this reading ${say("out")} is ${base.kind === "card" ? "positive" : "negative"}; a row read the other way may mean a column or the sign choice is wrong.`,
    severity
  );
  return checks.all;
}
var isoDay = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 864e5;
};
function bkDatePairs(base, cells, words, dateOrder, datedBy) {
  const read = (raw) => {
    const s = raw.trim();
    if (s === "") return null;
    try {
      return bkCellToIsoDate(s, dateOrder);
    } catch {
      return null;
    }
  };
  const off = [];
  const pairs = base.rows.map((r) => {
    const c = cells(r);
    const a = read(c.first);
    const b = read(c.second);
    const days = a !== null && b !== null ? isoDay(b) - isoDay(a) : null;
    if (a === null) off.push(`row ${r.rowNumber} (${c.first.trim() === "" ? `no ${words.first}` : `${words.first} not a date`})`);
    else if (b === null) off.push(`row ${r.rowNumber} (${c.second.trim() === "" ? `no ${words.second}` : `${words.second} not a date`})`);
    else if (days !== null && days < 0) off.push(`row ${r.rowNumber} (${words.first} after ${words.second})`);
    return { rowNumber: r.rowNumber, first: a ?? c.first.trim(), second: b ?? c.second.trim(), days };
  });
  const checks = new CheckList();
  checks.that(
    "posting-dates",
    `Each ${words.first} is a date on or before its ${words.second} (${plural(pairs.length, "row")})`,
    off.length === 0,
    `${off.length} row(s) do not; first: ${off[0] ?? ""}. The rows are still dated by their ${datedBy}; both dates are kept as the file writes them.`,
    "warning"
  );
  return { pairs, checks: checks.all };
}
var BODY = /^(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d{1,2})?$/;
var STORED = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
function readCell(raw) {
  const s = (raw ?? "").trim().replace(/−/g, "-").replace(/^USD\s*/i, "").replace(/\s*USD$/i, "");
  if (s === "" || /^[-–—]+$/.test(s)) return null;
  let t = s.replace(/^\$\s*(?=\()/, "");
  let negative = false;
  let marked = false;
  let signs = 0;
  if (t.startsWith("(") && t.endsWith(")")) {
    negative = !negative;
    signs++;
    t = t.slice(1, -1).trim();
  }
  const mark = /\s*(CR|DR)$/i.exec(t);
  if (mark) {
    marked = true;
    signs++;
    t = t.slice(0, mark.index).trim();
  }
  if (t.endsWith("-")) {
    negative = !negative;
    signs++;
    t = t.slice(0, -1).trim();
  }
  for (const where of ["before", "after"]) {
    if (t.startsWith("-") || t.startsWith("+")) {
      if (t.startsWith("-")) negative = !negative;
      signs++;
      t = t.slice(1).trim();
    }
    if (where === "before" && t.startsWith("$")) t = t.slice(1).trim();
  }
  if (signs <= 1 && t !== "" && t !== "." && BODY.test(t)) {
    const [whole = "", frac = ""] = t.replace(/,/g, "").split(".");
    const size = BigInt(whole || "0") * 100n + BigInt((frac + "00").slice(0, 2));
    return { size, writing: marked ? "marked" : negative ? "negative" : "plain" };
  }
  if (STORED.test(s)) {
    const { cents, clean } = decimalToCents(s);
    if (!clean) return void 0;
    return { size: BigInt(cents < 0 ? -cents : cents), writing: s.startsWith("-") ? "negative" : "plain" };
  }
  return void 0;
}
function bkCellWriting(raw) {
  const r = readCell(raw);
  return r === null ? "blank" : r === void 0 ? "other" : r.writing;
}
function bkCellSize(raw) {
  const r = readCell(raw);
  return r === null || r === void 0 ? r : r.size;
}
function bkDebitCreditCheck(base, rows, cols, id, label) {
  const wrong = [];
  for (const r of base.rows) {
    const line = rows[r.rowNumber - 1] ?? [];
    const d = bkCellSize(line[cols.debit]);
    const c = bkCellSize(line[cols.credit]);
    if (d === void 0 || c === void 0) {
      wrong.push(r.rowNumber);
      continue;
    }
    const want = base.kind === "card" ? (d ?? 0n) - (c ?? 0n) : (c ?? 0n) - (d ?? 0n);
    if (BigInt(r.amount) !== want) wrong.push(r.rowNumber);
  }
  const checks = new CheckList();
  checks.that(id, `${label} (${plural(base.rows.length, "row")}, read again from the file's own cells)`, wrong.length === 0, `${wrong.length} row(s) are read otherwise; first: row ${wrong[0] ?? ""}. The Debit and Credit columns may be chosen the wrong way round.`);
  return checks.all;
}
function bkSignedCells(base, rows, col) {
  return base.rows.filter((r) => {
    const w = bkCellWriting(rows[r.rowNumber - 1]?.[col]);
    return w === "negative" || w === "marked";
  }).map((r) => r.rowNumber);
}
function bkDebitCreditCells(r, kind) {
  const a = r.amount;
  if (a === 0) return ["", "0.00"];
  const out = kind === "card" ? a > 0 : a < 0;
  const size = a < 0 ? -a : a;
  return out ? [toDecimal(size), ""] : ["", toDecimal(size)];
}

// packages/core/src/bookkeeping/appleCardExport.ts
var BK_APPLE_CARD_LAYOUTS = ["apple-card"];
var BK_APPLE_CARD_PAGE = { bank: "Apple Card", own: BK_APPLE_CARD_LAYOUTS, kind: "card" };
var BK_APPLE_CARD_TYPES = {
  purchase: "more owed",
  installment: "more owed",
  interest: "more owed",
  debit: "more owed",
  fee: "more owed",
  sale: "more owed",
  payment: "less owed",
  credit: "less owed",
  refund: "less owed",
  return: "less owed"
};
function ofxNameOf(text) {
  const clean = bkOfxClean(text);
  return { name: clean.slice(0, 32).trim() || "No description", memo: clean.length > 32 ? clean.slice(0, 255).trim() : "" };
}
function bkAppleCardExport(rows, options = {}) {
  const { payee: payeeOption, ...exportOptions } = options;
  const base = bkExportBase(rows, BK_APPLE_CARD_PAGE, exportOptions);
  const checks = new CheckList();
  checks.addAll(base.checks);
  const notes = [...base.notes];
  const extras = [];
  let members = null;
  let categories = null;
  let types = null;
  const unknownTypes = [];
  let payee = null;
  let noMerchant = 0;
  let dates = [];
  let columns;
  let filesBase = base;
  let nameCells = null;
  if (base.layout) {
    const own = base.layout.mapping.columns;
    const extra = base.layout.extra ?? {};
    const descCell = (r) => (own.description < 0 ? "" : rows[r.rowNumber - 1]?.[own.description] ?? "").trim();
    const typeOf = (r) => (r.extra.type ?? "").trim();
    let unknownRows = 0;
    let firstUnknown = 0;
    for (const r of base.rows) {
      const t = typeOf(r);
      if (BK_APPLE_CARD_TYPES[t.toLowerCase()] !== void 0) continue;
      unknownRows++;
      if (!firstUnknown) firstUnknown = r.rowNumber;
      if (!unknownTypes.includes(t)) unknownTypes.push(t);
    }
    checks.that(
      "apple-type-known",
      `Every row's Type is one the page knows (Purchase, Installment, Interest, Debit, Fee, Payment, Credit, Refund, Return), so the Type check judges it (${base.rows.length} row${base.rows.length === 1 ? "" : "s"})`,
      unknownRows === 0,
      `${unknownRows} row(s) have a Type the page does not know (${unknownTypes.map((t) => t === "" ? "(blank)" : t).join(", ")}), so their sign is not judged; first: row ${firstUnknown}. Those rows are worth a look.`,
      "warning"
    );
    const statementTotals = { count: base.result.totals.count, net: base.result.totals.net };
    if (extra.member !== void 0) {
      members = bkGroupTotals(base.rows.map((r) => ({ amount: r.amount, key: r.extra.member ?? "" })), "Purchased By", "member-totals", "(no name)", statementTotals);
      checks.addAll(members.checks);
      extras.push({ title: "Totals per Purchased By", name: "Purchased By totals", rows: bkGroupTotalsTable(members), money: [...BK_GROUP_TOTALS_MONEY] });
    }
    if (extra.type !== void 0) {
      types = bkGroupTotals(base.rows.map((r) => ({ amount: r.amount, key: r.extra.type ?? "" })), "Type", "type-totals", "(no type)", statementTotals);
      checks.addAll(types.checks);
      extras.push({ title: "Totals by Type", name: "Type totals", rows: bkGroupTotalsTable(types), money: [...BK_GROUP_TOTALS_MONEY] });
    }
    if (extra.category !== void 0) {
      categories = bkGroupTotals(base.rows.map((r) => ({ amount: r.amount, key: r.extra.category ?? "" })), "Category", "category-totals", "(no category)", statementTotals);
      checks.addAll(categories.checks);
      extras.push({ title: "Totals by category", name: "Category totals", rows: bkGroupTotalsTable(categories), money: [...BK_GROUP_TOTALS_MONEY] });
    }
    const datedBy = bkDateColumnUsed(base, rows, own.date, "Transaction Date");
    const pairs = bkDatePairs(base, (r) => ({ first: rows[r.rowNumber - 1]?.[own.date] ?? "", second: r.extra.otherDate ?? "" }), { first: "Transaction Date", second: "Clearing Date" }, base.mapping.dateOrder, datedBy.name);
    dates = pairs.pairs;
    checks.addAll(pairs.checks);
    payee = payeeOption === "description" ? "description" : "merchant";
    const merchantAt = extra.merchant;
    nameCells = base.rows.map((r) => {
      const merchant = merchantAt === void 0 ? "" : (rows[r.rowNumber - 1]?.[merchantAt] ?? "").trim();
      if (payee === "merchant" && merchant !== "") return merchant;
      if (payee === "merchant") noMerchant++;
      return descCell(r);
    });
    const names = nameCells;
    filesBase = {
      ...base,
      result: { ...base.result, statement: { ...base.result.statement, transactions: base.result.statement.transactions.map((t, i) => ({ ...t, description: names[i] ?? t.description })) } }
    };
    notes.push(
      "Apple Card writes a purchase as a positive number and a payment or credit as a negative one, so the file is read as a card account: a positive amount is more owed, and each row’s Type is checked against its sign. In the OFX file and the CSV a purchase is money out (negative) and a payment or credit money in (positive)."
    );
    notes.push(
      payee === "merchant" ? `Each transaction is named by its Merchant in the OFX file and the CSV${noMerchant > 0 ? ` (${noMerchant} row${noMerchant === 1 ? " has" : "s have"} no Merchant and ${noMerchant === 1 ? "carries its" : "carry their"} Description)` : ""}; the full Description is kept in the workbook.` : "Each transaction is named by its Description in the OFX file and the CSV; the Merchant is kept in the workbook."
    );
    notes.push(bkDatedByNote(datedBy, "Transaction Date", "", "Clearing Date"));
    const dayOf = new Map(dates.map((p) => [p.rowNumber, p]));
    const nameOf = new Map(base.rows.map((r, i) => [r.rowNumber, names[i] ?? ""]));
    columns = [
      { header: "Row in file", cell: (r) => r.rowNumber },
      // Each labelled date from its own cell, so a date column changed by hand never puts one date under the other's name.
      { header: "Transaction Date", cell: (r) => bkDateCell(rows[r.rowNumber - 1]?.[own.date], base.mapping.dateOrder) },
      { header: "Clearing Date", cell: (r) => bkDateCell(r.extra.otherDate, base.mapping.dateOrder) },
      { header: "Days to clear", cell: (r) => dayOf.get(r.rowNumber)?.days ?? "" },
      { header: "Description", cell: (r) => r.description },
      { header: "Merchant", cell: (r) => (r.extra.merchant ?? "").trim() },
      { header: "Name in the OFX file", cell: (r) => nameOf.get(r.rowNumber) ?? "" },
      { header: "Category", cell: (r) => (r.extra.category ?? "").trim() },
      { header: "Type", cell: (r) => typeOf(r) },
      { header: "Purchased By", cell: (r) => (r.extra.member ?? "").trim() },
      { header: "Amount (purchases positive)", money: true, cell: (r) => toDecimal(r.amount) },
      { header: "Amount in the OFX file", money: true, cell: (r) => toDecimal(r.amount === 0 ? 0 : -r.amount) },
      { header: "Balance owed", money: true, cell: (r) => toDecimal(r.balance) }
    ];
  } else {
    columns = bkPlainColumns(base);
  }
  const files = bkExportFiles(filesBase, rows, options.ofx ? { ofx: options.ofx } : {});
  checks.addAll(files.checks);
  if (nameCells) {
    const what = payee === "merchant" ? "Merchant (its Description where the Merchant is blank)" : "Description";
    checks.addAll(bkPayeeNamesCheck(files.ofx, files.csv.files[0]?.csv ?? "", base.rows.map((r) => r.rowNumber), nameCells, what));
  }
  const sheets = [bkExportSheet("Transactions", base, columns), ...extras.map(({ title: _title, ...sheet }) => sheet), bkBalancesSheet(base)];
  checks.addAll(bkWorkbookReadBack(sheets).checks);
  return { base, files, sheets, extras, notes, checks: checks.all, members, categories, types, unknownTypes, payee, noMerchant, dates };
}
function bkPayeeNamesCheck(ofxText, csvText, rowNumbers, cells, what) {
  let ofx = null;
  try {
    ofx = bkReadOfx(ofxText);
  } catch {
    ofx = null;
  }
  const csv = parseCsv(csvText);
  const descAt = (csv[0] ?? []).indexOf("Description");
  const wrong = [];
  cells.forEach((cell, i) => {
    const want = ofxNameOf(cell);
    const got = ofx?.transactions[i];
    const written = descAt < 0 ? void 0 : csv[i + 1]?.[descAt];
    const csvName = written === void 0 ? void 0 : unguardCell(written);
    if (!got || got.name !== want.name || got.memo !== want.memo || csvName !== cell) wrong.push(rowNumbers[i] ?? i + 1);
  });
  const n = cells.length;
  const counts = ofx !== null && ofx.transactions.length === n && csv.length - 1 === n;
  const checks = new CheckList();
  checks.that(
    "apple-payee-names",
    `Each transaction in the OFX file and the CSV, read back, carries its row's own ${what} (${n} row${n === 1 ? "" : "s"})`,
    wrong.length === 0 && counts,
    wrong.length ? `${wrong.length} differ; first: row ${wrong[0]}` : "the OFX file or the CSV does not hold one transaction per row"
  );
  return checks.all;
}

export {
  BK_CATEGORY_TURNED,
  bkDateCell,
  bkCardNumberLost,
  bkLastFour,
  bkDateColumnUsed,
  bkDatedByNote,
  bkWordSignCheck,
  bkDatePairs,
  bkDebitCreditCheck,
  bkSignedCells,
  bkDebitCreditCells,
  BK_APPLE_CARD_LAYOUTS,
  BK_APPLE_CARD_PAGE,
  BK_APPLE_CARD_TYPES,
  bkAppleCardExport,
  bkPayeeNamesCheck
};
