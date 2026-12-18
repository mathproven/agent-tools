// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  bkDateCell,
  bkDateColumnUsed,
  bkDatePairs,
  bkDatedByNote
} from "./cardExportChecks.mjs";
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
  parseCsv,
  unguardCell
} from "./csv.mjs";
import {
  CheckList,
  toDecimal
} from "./money.mjs";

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
  BK_APPLE_CARD_LAYOUTS,
  BK_APPLE_CARD_PAGE,
  BK_APPLE_CARD_TYPES,
  bkAppleCardExport,
  bkPayeeNamesCheck
};
