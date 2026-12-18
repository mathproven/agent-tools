// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  BK_ESCHEAT_LABELS,
  BK_ESCHEAT_REQUIRED,
  BK_ESCHEAT_ROLES,
  bkEscheatGroupsTable,
  bkEscheatGuessColumns,
  bkEscheatLinesTable,
  bkEscheatList,
  bkReadOutstandingChecks
} from "./escheatList.mjs";
import {
  bkVerifyDuplicates
} from "./duplicatesCheck.mjs";
import {
  BK_PETTY_CASH_DENOMINATIONS,
  bkOverShortLabel,
  bkPettyCash,
  bkPettyCashTables
} from "./pettyCash.mjs";
import {
  BK_AMEX_PAGE,
  bkAmexExport,
  bkCardPaymentWording
} from "./amexExport.mjs";
import {
  BK_APPLE_CARD_PAGE,
  bkAppleCardExport
} from "./appleCardExport.mjs";
import {
  BK_CHASE_PAGE,
  BK_CITI_PAGE,
  bkChaseExport,
  bkCheckNumbers,
  bkCitiExport,
  bkNotCarriedNote
} from "./citiExport.mjs";
import {
  BK_CATEGORY_TURNED,
  bkCardNumberLost,
  bkDateCell,
  bkDateColumnUsed,
  bkDatePairs,
  bkDatedByNote,
  bkDebitCreditCells,
  bkDebitCreditCheck,
  bkLastFour,
  bkSignedCells,
  bkWordSignCheck
} from "./cardExportChecks.mjs";
import {
  BK_GROUP_TOTALS_MONEY,
  bkGroupTotals,
  bkGroupTotalsTable
} from "./groupTotals.mjs";
import {
  bkBalancesSheet,
  bkBuildStatement,
  bkExportBase,
  bkExportFiles,
  bkExportLayoutStatus,
  bkExportSheet,
  bkExportStatement,
  bkFitIds,
  bkPlainColumns,
  bkReadStatementRows,
  bkWorkbookReadBack
} from "./bankExport.mjs";
import {
  bkCheckSheetTotals,
  bkSheetTotalsSummary,
  bkSheetTotalsTables,
  bkTotalsBookFromCsv,
  bkTotalsBookFromXlsx
} from "./sheetTotals.mjs";
import {
  DORMANCY_TABLE,
  parseCivilDate
} from "./dormancyPeriods.mjs";
import {
  BK_REC_DIFF_BOOK_LABELS,
  BK_REC_DIFF_OLD_DAYS,
  bkFindRecDifference,
  bkRecDiffFileChecks,
  bkRecDiffGuessColumns,
  bkRecDiffTables
} from "./recDifference.mjs";
import {
  bkLayoutChecks,
  bkLayoutPageMapping,
  bkLayoutSaid,
  bkLayoutWithStatus,
  bkPendingNote,
  bkRecognizeLayout
} from "./layouts.mjs";
import {
  BK_CARD_REC_DEFAULT_WINDOW,
  BK_CARD_REC_LEDGER_LABELS,
  BK_CARD_REC_MAX_WINDOW,
  BK_CARD_REC_STATEMENT_LABELS,
  bkCardRec,
  bkCardRecGuessColumns,
  bkCardRecItemLabel,
  bkCardRecTables
} from "./cardRec.mjs";
import {
  BK_DUP_MAX_DAYS,
  bkDuplicateGroupsTable,
  bkDuplicateRowsTable,
  bkDuplicateTotalsTable,
  bkFindDuplicates,
  bkLeftOutRows,
  bkMergeStatements
} from "./duplicates.mjs";
import {
  sheetCell,
  sheetDataRows,
  sheetGuessColumns,
  sheetNormalizeHeader,
  sheetRowChecks
} from "./sheetInput.mjs";
import {
  BK_DIRECTION_LABEL,
  BK_ROLE_LABELS,
  BK_STATEMENT_ROLES,
  bkCellToIsoDate,
  bkGuessStatementColumns,
  bkMoneyCell
} from "./cells.mjs";
import {
  bkBankRecTemplateSheets,
  bkBankRecWorkbookChecks,
  bkReadBankRecWorkbook,
  bkVerifyBankRecTemplate
} from "./bankRecWorkbook.mjs";
import {
  writeXlsx
} from "./fflate.mjs";
import {
  bkBankRec,
  bkBankRecTables
} from "./bankRec.mjs";
import {
  CheckList,
  failures,
  formatUSD,
  parseAmount,
  passedAll,
  sum,
  toDecimal,
  warnings
} from "./money.mjs";

// packages/core/src/bookkeeping/wellsFargoExport.ts
var BK_WELLS_FARGO_LAYOUTS = ["wells-fargo-checking"];
var BK_WELLS_FARGO_PAGE = { bank: "Wells Fargo", own: BK_WELLS_FARGO_LAYOUTS, chooseKind: true };
var BK_WELLS_FARGO_COLUMNS = [
  { letter: "A", name: "Date", holds: "The date, written MM/DD/YYYY.", kept: true },
  { letter: "B", name: "Amount", holds: "The amount: money in positive, money out negative.", kept: true },
  { letter: "C", name: "*", holds: "An asterisk on every row; it carries no figure, so it is not kept.", kept: false },
  { letter: "D", name: "Check number", holds: "The check number on a check, blank on other rows.", kept: true },
  { letter: "E", name: "Description", holds: "What the bank wrote about the transaction.", kept: true }
];
var BK_WELLS_FARGO_CARD_COLUMNS = BK_WELLS_FARGO_COLUMNS.map(
  (c) => c.letter === "B" ? { ...c, name: "Amount (charges positive)", holds: "The amount, written money in positive and money out negative; read as a card account its sign is turned round, so a charge is positive (more owed). The OFX file keeps the sign as written." } : c
);
function bkWellsFargoLine(row) {
  return bkRecognizeLayout([row])?.layout.id === "wells-fargo-checking";
}
function bkWellsFargoExport(rows, options = {}) {
  const base = bkExportBase(rows, BK_WELLS_FARGO_PAGE, options);
  const checks = new CheckList();
  checks.addAll(base.checks);
  const notes = [...base.notes];
  const extras = [];
  const fileOptions = { ...options.ofx ? { ofx: options.ofx } : {} };
  let checkNumbers = null;
  const offShape = [];
  let columns;
  if (base.layout) {
    let lines = 0;
    rows.forEach((row, i) => {
      if (row.every((c) => c.trim() === "")) return;
      lines++;
      if (!bkWellsFargoLine(row)) offShape.push(i + 1);
    });
    checks.that(
      "wf-row-shape",
      `Every line of the file has the export's five cells: a date, a signed amount, *, a check number or blank, and a description (${lines} line${lines === 1 ? "" : "s"})`,
      offShape.length === 0,
      `${offShape.length} line(s) have another shape and may be read from the wrong cells; first: row ${offShape[0] ?? ""}`
    );
    checkNumbers = bkCheckNumbers(base.rows.map((r) => ({ rowNumber: r.rowNumber, description: r.description, checkNumber: r.extra.checkNumber ?? "" })));
    checks.addAll(checkNumbers.checks);
    fileOptions.checkNumbers = checkNumbers.carried;
    const numberOf = new Map(base.rows.map((r, i) => [r.rowNumber, checkNumbers.numbers[i]]));
    const card = base.kind === "card";
    columns = [
      { header: "Row in file", cell: (r) => r.rowNumber },
      { header: "Date", cell: (r) => r.date },
      card ? { header: "Amount (charges positive)", money: true, cell: (r) => toDecimal(r.amount) } : { header: "Amount", money: true, cell: (r) => toDecimal(r.amount) },
      ...card ? [{ header: "Amount in the OFX file", money: true, cell: (r) => toDecimal(r.amount === 0 ? 0 : -r.amount) }] : [],
      { header: "Check number", cell: (r) => numberOf.get(r.rowNumber) ?? "" },
      { header: "Description", cell: (r) => r.description },
      { header: card ? "Balance owed" : "Balance", money: true, cell: (r) => toDecimal(r.balance) }
    ];
    extras.push({
      title: "The columns of the file, named",
      name: "Columns",
      rows: [["Column", "Name in the workbook", "What it holds", "Kept"], ...(card ? BK_WELLS_FARGO_CARD_COLUMNS : BK_WELLS_FARGO_COLUMNS).map((c) => [c.letter, c.kept ? c.name : "(not kept)", c.holds, c.kept ? "Yes" : "No"])],
      money: []
    });
    const withNumber = base.rows.filter((r) => (numberOf.get(r.rowNumber) ?? "") !== "");
    if (withNumber.length > 0) {
      extras.push({
        title: "Checks",
        name: "Checks",
        rows: [["Row in file", "Date", "Check number", "Description", "Amount"], ...withNumber.map((r) => [r.rowNumber, r.date, numberOf.get(r.rowNumber), r.description, toDecimal(r.amount)])],
        money: ["Amount"]
      });
    }
    notes.push(
      `The file has no header row, so its first line is row 1 and is read as a transaction. Its third column holds only * and is not kept; the workbook names the other four: Date, ${card ? "Amount (charges positive)" : "Amount"}, Check number, Description.`
    );
    if (card) notes.push("Read as a credit card account: the file writes money out as a negative amount, so a charge is read as more owed, and the OFX file is a credit card statement with the amounts as the file writes them.");
    const carriedCount = checkNumbers.count - checkNumbers.notCarried.length;
    if (carriedCount > 0) notes.push(`${carriedCount === 1 ? "1 row has a check number the OFX file can carry; it is" : `${carriedCount} rows have a check number the OFX file can carry; each is`} written into the OFX file as that transaction's check number.`);
    if (checkNumbers.notCarried.length > 0) notes.push(bkNotCarriedNote(checkNumbers.notCarried));
  } else {
    columns = bkPlainColumns(base);
  }
  const files = bkExportFiles(base, rows, fileOptions);
  checks.addAll(files.checks);
  const sheets = [bkExportSheet("Transactions", base, columns), ...extras.map(({ title: _title, ...sheet }) => sheet), bkBalancesSheet(base)];
  checks.addAll(bkWorkbookReadBack(sheets).checks);
  return { base, files, sheets, extras, notes, checks: checks.all, checkNumbers, offShape };
}

// packages/core/src/bookkeeping/bofaExport.ts
var BK_BOFA_LAYOUTS = ["bofa-checking"];
var BK_BOFA_PAGE = { bank: "Bank of America", own: BK_BOFA_LAYOUTS, listOrder: "oldest-first" };
var norm = (cell) => (cell ?? "").replace(/^﻿/, "").trim().replace(/\s+/g, " ").toLowerCase();
var LINE = /^(beginning balance|total credits|total debits|ending balance)\b/;
function bkBofaSummary(rows, headerRow) {
  const out = { lines: {} };
  const first = rows.findIndex((r) => r.some((c) => c.trim() !== ""));
  if (first < 0 || first >= headerRow) return out;
  const head = (rows[first] ?? []).map(norm);
  while (head.length > 0 && head[head.length - 1] === "") head.pop();
  if (head.join("|") !== "description||summary amt.") return out;
  const at = head.indexOf("summary amt.");
  for (let i = first + 1; i < headerRow; i++) {
    const m = LINE.exec(norm(rows[i]?.[0]));
    if (!m) continue;
    try {
      const value = bkMoneyCell(rows[i]?.[at]);
      if (value !== void 0) out.lines[m[1]] = { value, rowNumber: i + 1 };
    } catch {
    }
  }
  return out;
}
function bkBofaExport(rows, options = {}) {
  const base = bkExportBase(rows, BK_BOFA_PAGE, options);
  const checks = new CheckList();
  checks.addAll(base.checks);
  const notes = [...base.notes];
  const extras = [];
  let summary = { lines: {} };
  let columns;
  if (base.layout) {
    summary = bkBofaSummary(rows, base.layout.mapping.headerRow);
    const s = base.result.statement;
    const t = base.result.totals;
    const begin = summary.lines["beginning balance"];
    const end = summary.lines["ending balance"];
    if (begin) checks.cents("summary-opening", "The summary's Beginning balance = the opening balance the rows give", s.openingBalance, begin.value);
    if (end) checks.cents("summary-closing", "The summary's Ending balance = the closing balance the rows give", s.closingBalance, end.value);
    if (Object.keys(summary.lines).length > 0) {
      const line = (name, label, fromRows) => {
        const got = summary.lines[name];
        const same = got === void 0 ? false : name.endsWith("balance") ? got.value === fromRows : Math.abs(got.value) === Math.abs(fromRows);
        return [label, got === void 0 ? "" : toDecimal(got.value), toDecimal(fromRows), got === void 0 ? "Not in the file" : same ? "Yes" : "No"];
      };
      extras.push({
        title: "The file's summary lines against its rows",
        name: "Summary lines",
        rows: [
          ["Summary line", "In the file", "From the rows", "Same"],
          line("beginning balance", "Beginning balance", s.openingBalance),
          line("total credits", "Total credits", t.moneyIn),
          line("total debits", "Total debits", t.moneyOut === 0 ? 0 : -t.moneyOut),
          line("ending balance", "Ending balance", s.closingBalance)
        ],
        money: ["In the file", "From the rows"]
      });
      notes.push("The summary block at the top of the file was read and checked against the rows: Total credits and Total debits against the money in and out, and the Beginning and Ending balances against the running balance.");
    }
    columns = [
      { header: "Row in file", cell: (r) => r.rowNumber },
      { header: "Date", cell: (r) => r.date },
      { header: "Description", cell: (r) => r.description },
      { header: "Amount", money: true, cell: (r) => toDecimal(r.amount) },
      { header: "Running Bal. in the file", money: true, cell: (r) => r.fileBalance === void 0 ? "" : toDecimal(r.fileBalance) },
      { header: "Balance", money: true, cell: (r) => toDecimal(r.balance) }
    ];
  } else {
    columns = bkPlainColumns(base);
  }
  const files = bkExportFiles(base, rows, options.ofx ? { ofx: options.ofx } : {});
  checks.addAll(files.checks);
  const sheets = [bkExportSheet("Transactions", base, columns), ...extras.map(({ title: _title, ...sheet }) => sheet), bkBalancesSheet(base)];
  checks.addAll(bkWorkbookReadBack(sheets).checks);
  return { base, files, sheets, extras, notes, checks: checks.all, summary };
}

// packages/core/src/bookkeeping/capitalOneExport.ts
var BK_CAPITAL_ONE_LAYOUTS = ["capital-one-card"];
var BK_CAPITAL_ONE_PAGE = { bank: "Capital One", own: BK_CAPITAL_ONE_LAYOUTS, kind: "card" };
var BK_CAPITAL_ONE_PAYMENT_CATEGORY = "Payment/Credit";
var ACCOUNT_OK = /^[A-Za-z0-9-]{1,22}$/;
function bkCapitalOneExport(rows, options = {}) {
  const base = bkExportBase(rows, BK_CAPITAL_ONE_PAGE, options);
  const checks = new CheckList();
  checks.addAll(base.checks);
  const notes = [...base.notes];
  const extras = [];
  const fileOptions = options.ofx ? { ofx: { ...options.ofx } } : {};
  let categories = null;
  let cards = null;
  let cardNumber = null;
  let cardNumberInOfx = false;
  let dates = [];
  let columns;
  if (base.layout) {
    const own = base.layout.mapping.columns;
    const extra = base.layout.extra ?? {};
    const order = base.mapping.dateOrder;
    const cellOf = (r, at) => at < 0 ? "" : rows[r.rowNumber - 1]?.[at] ?? "";
    const cardOf = (r) => bkLastFour(r.extra.account);
    const signed = [.../* @__PURE__ */ new Set([...bkSignedCells(base, rows, own.debit), ...bkSignedCells(base, rows, own.credit)])].sort((a, b) => a - b);
    checks.that(
      "capone-unsigned",
      `Every Debit and Credit cell is a plain positive number, as Capital One writes both columns (${base.rows.length} row${base.rows.length === 1 ? "" : "s"})`,
      signed.length === 0,
      `${signed.length} row(s) have a cell written with a minus sign, brackets, CR or DR; first: row ${signed[0] ?? ""}. The reader takes each cell by its size, so that sign is not used, and the row may be read the wrong way round.`
    );
    checks.addAll(bkDebitCreditCheck(base, rows, { debit: own.debit, credit: own.credit }, "capone-debit-credit", "Each charge is its row’s Debit cell and each payment or credit its Credit cell"));
    checks.addAll(
      bkWordSignCheck(
        base,
        "capone-payment-category",
        `Rows in Capital One's ${BK_CAPITAL_ONE_PAYMENT_CATEGORY} category read as less owed (one that says refund, return, reversal or adjustment is not judged)`,
        (r) => {
          const word = (r.extra.category ?? "").trim();
          return word.toLowerCase() === BK_CAPITAL_ONE_PAYMENT_CATEGORY.toLowerCase() && !BK_CATEGORY_TURNED.test(cellOf(r, own.description)) ? { expect: "in", word } : null;
        },
        "warning"
      )
    );
    const datedBy = bkDateColumnUsed(base, rows, own.date, "Posted Date");
    const pairs = bkDatePairs(base, (r) => ({ first: r.extra.otherDate ?? "", second: cellOf(r, own.date) }), { first: "Transaction Date", second: "Posted Date" }, order, datedBy.name);
    dates = pairs.pairs;
    checks.addAll(pairs.checks);
    const statementTotals = { count: base.result.totals.count, net: base.result.totals.net };
    if (extra.category !== void 0) {
      categories = bkGroupTotals(base.rows.map((r) => ({ amount: r.amount, key: r.extra.category ?? "" })), "Category", "category-totals", "(no category)", statementTotals);
      checks.addAll(categories.checks);
      extras.push({ title: "Totals by category", name: "Category totals", rows: bkGroupTotalsTable(categories), money: [...BK_GROUP_TOTALS_MONEY] });
    }
    if (extra.account !== void 0) {
      cards = bkGroupTotals(base.rows.map((r) => ({ amount: r.amount, key: cardOf(r) })), "Card No.", "card-totals", "(no card number)", statementTotals);
      checks.addAll(cards.checks);
      extras.push({ title: "Totals per card", name: "Card totals", rows: bkGroupTotalsTable(cards), money: [...BK_GROUP_TOTALS_MONEY] });
      const lost = base.rows.filter((r) => bkCardNumberLost(r.extra.account)).map((r) => r.rowNumber);
      if (lost.length > 0) {
        notes.push(
          `The Card No. on ${lost.length === 1 ? `row ${lost[0]} is` : `${lost.length} rows (first: row ${lost[0]}) is`} stored in scientific notation, as a spreadsheet keeps a long number, so its last digits are lost: it is left blank here, ${lost.length === 1 ? "that row is" : "those rows are"} totalled as (no card number), and no account id is taken from the file.`
        );
      }
      const only = lost.length === 0 && cards.groups.length === 1 && !cards.groups[0].blank ? cards.groups[0].name : null;
      cardNumber = only;
      const typed = (options.ofx?.accountId ?? "").trim();
      if (typed === "" && only !== null && ACCOUNT_OK.test(only)) {
        fileOptions.ofx = { ...fileOptions.ofx ?? {}, accountId: only };
        cardNumberInOfx = true;
        notes.push(
          `The file holds one card (${only}) and no account id was typed, so the OFX file's account id is ${only}. A month in which another card on the same account also has rows gives no one card number, and the OFX file then keeps its default account id; a typed account id is used as typed in every month.`
        );
      } else if (cards.groups.length > 1) {
        notes.push(
          `The file holds ${cards.groups.length} cards (${cards.groups.map((g) => g.name).join(", ")}); each card's total is below, and together they add up to the statement.${typed === "" ? " No account id was typed, and with more than one card no one card's number is the account's, so the OFX file keeps its default account id." : ""}`
        );
      }
    }
    notes.push(
      "Capital One writes each charge in its Debit column and each payment or credit in its Credit column, both as positive numbers. Read as a card account, a Debit is more owed and a Credit less owed; in the OFX file and the CSV a charge is money out (negative) and a payment or credit money in (positive)."
    );
    notes.push(bkDatedByNote(datedBy, "Posted Date", ", the date the statement lists it under", "Transaction Date"));
    const dayOf = new Map(dates.map((p) => [p.rowNumber, p]));
    columns = [
      { header: "Row in file", cell: (r) => r.rowNumber },
      { header: "Transaction Date", cell: (r) => bkDateCell(r.extra.otherDate, order) },
      { header: "Posted Date", cell: (r) => bkDateCell(cellOf(r, own.date), order) },
      { header: "Days to post", cell: (r) => dayOf.get(r.rowNumber)?.days ?? "" },
      { header: "Card No.", cell: (r) => cardOf(r) },
      { header: "Description", cell: (r) => r.description },
      { header: "Category", cell: (r) => (r.extra.category ?? "").trim() },
      { header: "Debit", money: true, cell: (r) => bkDebitCreditCells(r, "card")[0] },
      { header: "Credit", money: true, cell: (r) => bkDebitCreditCells(r, "card")[1] },
      { header: "Amount in the OFX file", money: true, cell: (r) => toDecimal(r.amount === 0 ? 0 : -r.amount) },
      { header: "Balance owed", money: true, cell: (r) => toDecimal(r.balance) }
    ];
  } else {
    columns = bkPlainColumns(base);
  }
  const files = bkExportFiles(base, rows, fileOptions);
  checks.addAll(files.checks);
  const sheets = [bkExportSheet("Transactions", base, columns), ...extras.map(({ title: _title, ...sheet }) => sheet), bkBalancesSheet(base)];
  checks.addAll(bkWorkbookReadBack(sheets).checks);
  return { base, files, sheets, extras, notes, checks: checks.all, categories, cards, cardNumber, cardNumberInOfx, dates };
}

// packages/core/src/bookkeeping/discoverExport.ts
var BK_DISCOVER_LAYOUTS = ["discover-card"];
var BK_DISCOVER_PAGE = { bank: "Discover", own: BK_DISCOVER_LAYOUTS, kind: "card" };
var BK_DISCOVER_CASHBACK_CATEGORY = "Awards and Rebate Credits";
var PAYMENT_CATEGORY = /^payments?( and credits)?$/i;
var isCashback = (category) => category.trim().toLowerCase() === BK_DISCOVER_CASHBACK_CATEGORY.toLowerCase();
var BK_DISCOVER_KIND_NAMES = {
  charge: "Purchases, fees and interest",
  payment: "Payments",
  cashback: "Cashback and rebate credits",
  credit: "Refunds and other credits"
};
function bkDiscoverKind(amount, category, description) {
  if (amount >= 0) return "charge";
  if (isCashback(category)) return "cashback";
  if (PAYMENT_CATEGORY.test(category.trim()) || bkCardPaymentWording(description)) return "payment";
  return "credit";
}
function bkDiscoverActivity(rows) {
  const order = ["charge", "payment", "cashback", "credit"];
  return order.map((kind) => {
    const of = rows.filter((r) => r.kind === kind);
    return { kind, count: of.length, total: of.reduce((s, r) => s + r.amount, 0) };
  });
}
function bkDiscoverActivityTable(kinds) {
  return [
    ["Kind", "Transactions", "Amount"],
    ...kinds.map((k) => [BK_DISCOVER_KIND_NAMES[k.kind], k.count, toDecimal(k.total)]),
    ["Total", kinds.reduce((s, k) => s + k.count, 0), toDecimal(kinds.reduce((s, k) => s + k.total, 0))]
  ];
}
function bkDiscoverExport(rows, options = {}) {
  const base = bkExportBase(rows, BK_DISCOVER_PAGE, options);
  const checks = new CheckList();
  checks.addAll(base.checks);
  const notes = [...base.notes];
  const extras = [];
  let categories = null;
  let kinds = null;
  let cashback = null;
  let dates = [];
  let columns;
  if (base.layout) {
    const own = base.layout.mapping.columns;
    const order = base.mapping.dateOrder;
    const cellOf = (r, at) => at < 0 ? "" : rows[r.rowNumber - 1]?.[at] ?? "";
    const descOf = (r) => cellOf(r, own.description);
    const postDateOf = (r) => bkDateCell(cellOf(r, own.date), order);
    const categoryOf = (r) => (r.extra.category ?? "").trim();
    checks.addAll(
      bkWordSignCheck(
        base,
        "discover-credit-category",
        `Rows in Discover's own payment and credit categories (Payments and Credits, ${BK_DISCOVER_CASHBACK_CATEGORY}) read as less owed (one that says refund, return, reversal or adjustment is not judged)`,
        (r) => {
          const word = categoryOf(r);
          if (!(isCashback(word) || PAYMENT_CATEGORY.test(word)) || BK_CATEGORY_TURNED.test(descOf(r))) return null;
          return { expect: "in", word };
        },
        "warning"
      )
    );
    const kindOf = new Map(base.rows.map((r) => [r.rowNumber, bkDiscoverKind(r.amount, categoryOf(r), descOf(r))]));
    kinds = bkDiscoverActivity(base.rows.map((r) => ({ amount: r.amount, kind: kindOf.get(r.rowNumber) })));
    extras.push({ title: "The activity by kind", name: "Activity by kind", rows: bkDiscoverActivityTable(kinds), money: ["Amount"] });
    notes.push(`The activity by kind: ${kinds.map((k) => `${BK_DISCOVER_KIND_NAMES[k.kind].toLowerCase()} ${k.count} (${toDecimal(k.total)})`).join(", ")}.`);
    const cash = base.rows.filter((r) => isCashback(categoryOf(r)));
    if (cash.length > 0) {
      const total = cash.reduce((s, r) => s - r.amount, 0);
      cashback = { rows: cash, total };
      extras.push({
        title: `Cashback and rebate credits (Discover's ${BK_DISCOVER_CASHBACK_CATEGORY})`,
        name: "Cashback credits",
        rows: [["Row in file", "Post Date", "Description", "Amount"], ...cash.map((r) => [r.rowNumber, postDateOf(r), r.description, toDecimal(r.amount)])],
        money: ["Amount"]
      });
      notes.push(
        `${cash.length === 1 ? "1 row is" : `${cash.length} rows are`} in Discover's ${BK_DISCOVER_CASHBACK_CATEGORY} category (cashback redeemed as a statement credit), ${toDecimal(total)} in all. ${cash.length === 1 ? "It is a credit" : "They are credits"} to the account but not ${cash.length === 1 ? "a payment" : "payments"}: listed on ${cash.length === 1 ? "its" : "their"} own here, and in the OFX file and the CSV money in like a payment, under ${cash.length === 1 ? "its" : "their"} own description.`
      );
    }
    const datedBy = bkDateColumnUsed(base, rows, own.date, "Post Date");
    const pairs = bkDatePairs(base, (r) => ({ first: r.extra.otherDate ?? "", second: cellOf(r, own.date) }), { first: "Trans. Date", second: "Post Date" }, order, datedBy.name);
    dates = pairs.pairs;
    checks.addAll(pairs.checks);
    if ((base.layout.extra ?? {}).category !== void 0) {
      categories = bkGroupTotals(base.rows.map((r) => ({ amount: r.amount, key: r.extra.category ?? "" })), "Category", "category-totals", "(no category)", { count: base.result.totals.count, net: base.result.totals.net });
      checks.addAll(categories.checks);
      extras.push({ title: "Totals by category", name: "Category totals", rows: bkGroupTotalsTable(categories), money: [...BK_GROUP_TOTALS_MONEY] });
    }
    notes.push(
      "Discover writes a charge as a positive number and a payment or credit as a negative one, so the file is read as a card account: a positive amount is more owed. In the OFX file and the CSV a charge is money out (negative) and a payment or credit money in (positive)."
    );
    notes.push(bkDatedByNote(datedBy, "Post Date", ", the date the statement lists it under", "Trans. Date"));
    const dayOf = new Map(dates.map((p) => [p.rowNumber, p]));
    columns = [
      { header: "Row in file", cell: (r) => r.rowNumber },
      { header: "Trans. Date", cell: (r) => bkDateCell(r.extra.otherDate, order) },
      { header: "Post Date", cell: (r) => postDateOf(r) },
      { header: "Days to post", cell: (r) => dayOf.get(r.rowNumber)?.days ?? "" },
      { header: "Description", cell: (r) => r.description },
      { header: "Category", cell: (r) => categoryOf(r) },
      { header: "Kind", cell: (r) => BK_DISCOVER_KIND_NAMES[kindOf.get(r.rowNumber) ?? "charge"] },
      { header: "Amount (charges positive)", money: true, cell: (r) => toDecimal(r.amount) },
      { header: "Amount in the OFX file", money: true, cell: (r) => toDecimal(r.amount === 0 ? 0 : -r.amount) },
      { header: "Balance owed", money: true, cell: (r) => toDecimal(r.balance) }
    ];
  } else {
    columns = bkPlainColumns(base);
  }
  const files = bkExportFiles(base, rows, options.ofx ? { ofx: options.ofx } : {});
  checks.addAll(files.checks);
  const sheets = [bkExportSheet("Transactions", base, columns), ...extras.map(({ title: _title, ...sheet }) => sheet), bkBalancesSheet(base)];
  checks.addAll(bkWorkbookReadBack(sheets).checks);
  return { base, files, sheets, extras, notes, checks: checks.all, categories, kinds, cashback, dates };
}

// packages/agents/src/present.ts
function isVerified(checks) {
  return checks.some((c) => c.severity === "error") && passedAll(checks);
}
var TEXT_ROWS_PER_TABLE = 40;
var SITE_URL = "https://mathproven.com";
function cellText(c) {
  if (c === null || c === void 0) return "";
  return String(c).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}
function markdownTable(t, limit = TEXT_ROWS_PER_TABLE) {
  const [header, ...body] = t.rows;
  if (!header) return `${t.name}: (empty)`;
  const width = header.length;
  const line = (r) => `| ${Array.from({ length: width }, (_, i) => cellText(r[i] ?? "")).join(" | ")} |`;
  const out = [`### ${t.name}`, "", line(header), `| ${header.map(() => "---").join(" | ")} |`];
  for (const r of body.slice(0, limit)) out.push(line(r));
  if (body.length > limit) out.push("", `(${body.length - limit} more row(s) not shown here. Give "saveTo" a path ending .xlsx or .csv to get every row.)`);
  if (body.length === 0) out.push("", "(no rows)");
  return out.join("\n");
}
function checkLine(c) {
  let s = `- ${c.label}`;
  if (c.expected !== void 0 || c.actual !== void 0) s += ` (expected ${c.expected ?? ""}, found ${c.actual ?? ""})`;
  if (c.detail) s += `: ${c.detail}`;
  return s;
}
function pageUrl(entry, ref) {
  const path = entry.page === "" ? "" : `${entry.page.replace(/^\/+|\/+$/g, "")}/`;
  return `${SITE_URL}/${path}?ref=${encodeURIComponent(ref)}`;
}
function present(entry, result, ref, certificate, savedTo, columnsRead = []) {
  const checks = result.checks;
  const verified = isVerified(checks);
  const comparison = new Set(entry.comparisonChecks ?? []);
  const comparisonOnly = !verified && comparison.size > 0 && failures(checks).length > 0 && failures(checks).every((c) => comparison.has(c.id)) && checks.some((c) => c.severity === "error" && c.passed);
  const failed = failures(checks);
  const warned = warnings(checks);
  const link = pageUrl(entry, ref);
  const footer = `${entry.notAdvice} This ran where your assistant runs; nothing was sent to Mathproven. The same tool on the web: ${link}`;
  const tables = verified || comparisonOnly ? result.tables.map((t) => ({ name: t.name, rows: t.rows.slice(0, TEXT_ROWS_PER_TABLE + 1).map((r) => [...r]), moreRows: Math.max(0, t.rows.length - 1 - TEXT_ROWS_PER_TABLE) })) : [];
  const structured = {
    tool: entry.name,
    verified,
    summary: verified || comparisonOnly ? result.summary : "",
    checksRun: checks.length,
    failedChecks: failed.map((c) => ({ id: c.id, label: c.label, ...c.expected !== void 0 ? { expected: c.expected } : {}, ...c.actual !== void 0 ? { actual: c.actual } : {}, ...c.detail ? { detail: c.detail } : {} })),
    warnings: warned.map((c) => ({ id: c.id, label: c.label, ...c.detail ? { detail: c.detail } : {} })),
    tables,
    page: link,
    columnsRead: [...columnsRead]
  };
  const parts = [];
  if (verified) {
    parts.push(`Mathproven, ${entry.title}: VERIFIED. Every error-level check passed (${checks.length} checks run, ${warned.length} warning(s)).`);
    parts.push(result.summary);
    if (warned.length > 0) parts.push(["Warnings (they do not stop the result; read each):", ...warned.map(checkLine)].join("\n"));
    for (const t of result.tables) parts.push(markdownTable(t));
    if (savedTo) parts.push(`Saved: ${savedTo}`);
    parts.push(["Reconciliation certificate", "```", certificate, "```"].join("\n"));
  } else {
    if (comparisonOnly) {
      parts.push(`Mathproven, ${entry.title}: NOT VERIFIED. ${failed.length} of ${checks.length} checks failed: the input does not agree with the figure(s) given. A result whose checks fail is never presented as correct; the input's own figures follow the failed checks, to find the difference.`);
    } else if (failed.length > 0) {
      parts.push(`Mathproven, ${entry.title}: NOT VERIFIED. ${failed.length} of ${checks.length} checks failed, so no figures are given: a result whose checks fail is never presented as correct.`);
    } else {
      parts.push(`Mathproven, ${entry.title}: NOT VERIFIED. No error-level check was run on this result, so no figures are given: nothing unchecked is presented as correct.`);
    }
    parts.push(["Failed checks:", ...failed.map(checkLine)].join("\n"));
    if (warned.length > 0) parts.push(["Warnings:", ...warned.map(checkLine)].join("\n"));
    if (comparisonOnly) {
      parts.push("Every check of the arithmetic itself passed; only the comparison with the figures given failed. The figures below are what the input itself holds, to find the difference. They are NOT a verified result.");
      parts.push(result.summary);
      for (const t of result.tables) parts.push(markdownTable(t));
    } else {
      parts.push("Fix what the failed checks name in the input (a row that could not be read, a total that does not add up) and run it again.");
    }
  }
  if (columnsRead.length > 0) parts.push(['Columns read (name a column with "columns" if one is wrong):', ...columnsRead.map((l) => `- ${l}`)].join("\n"));
  parts.push(footer);
  return { verified, text: parts.join("\n\n"), structured };
}

// packages/agents/src/values.ts
var AgentInputError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "AgentInputError";
  }
};
function asText(value, input) {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  throw new AgentInputError(`"${input.name}" (${input.label}) must be given as text.`);
}
function amountCents(raw, what) {
  try {
    return parseAmount(raw);
  } catch (err) {
    const why = err instanceof Error ? err.message : "not an amount";
    throw new AgentInputError(`${what} "${raw}" is not an amount in dollars and cents (${why}).`);
  }
}
function amountList(value, input) {
  if (Array.isArray(value)) return value.map((v) => asText(v, input));
  const text = asText(value, input);
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parsed.map((v) => asText(v, input));
    } catch {
    }
  }
  return text.split(/\r?\n/).map((s) => s.trim()).filter((s) => s !== "");
}
function checkValue(input, value) {
  const what = `"${input.name}" (${input.label})`;
  switch (input.kind) {
    case "text": {
      const t = asText(value, input);
      if (t.length > 2e4) throw new AgentInputError(`${what} is longer than 20,000 characters.`);
      return t;
    }
    case "amount":
      return amountCents(asText(value, input), what);
    case "amounts": {
      const items = amountList(value, input);
      if (items.length === 0) throw new AgentInputError(`${what} has no amounts in it.`);
      if (items.length > 1e5) throw new AgentInputError(`${what} has more than 100,000 amounts.`);
      return items.map((raw, i) => amountCents(raw, `Item ${i + 1} of ${what}`));
    }
    case "date": {
      const t = asText(value, input);
      try {
        parseCivilDate(t, input.label.toLowerCase());
      } catch (err) {
        throw new AgentInputError(`${what} must be a real day written YYYY-MM-DD (${err instanceof Error ? err.message : "not a date"}).`);
      }
      return t;
    }
    case "year": {
      const t = asText(value, input);
      if (!/^\d{4}$/.test(t)) throw new AgentInputError(`${what} must be a year written as four digits.`);
      const y = Number(t);
      if (y < 1900 || y > 2200) throw new AgentInputError(`${what} must be a year from 1900 to 2200.`);
      return y;
    }
    case "number": {
      const t = asText(value, input);
      if (!/^-?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?%?$/.test(t) || !/\d/.test(t)) throw new AgentInputError(`${what} must be a number, such as 1250 or 12.5.`);
      return t.replace(/,/g, "");
    }
    case "choice": {
      const t = asText(value, input);
      const choices = input.choices ?? [];
      const hit = choices.find((c) => c.toLowerCase() === t.toLowerCase());
      if (hit === void 0) throw new AgentInputError(`${what} must be one of: ${choices.join(", ")}.`);
      return hit;
    }
    case "boolean": {
      if (typeof value === "boolean") return value;
      const t = asText(value, input).toLowerCase();
      if (t === "true" || t === "yes") return true;
      if (t === "false" || t === "no") return false;
      throw new AgentInputError(`${what} must be true or false.`);
    }
    case "file":
    case "files":
      throw new AgentInputError(`${what} is a file and is read by the runner.`);
  }
}

// packages/agents/src/sheets.ts
function columnsInput(fileLabel, c, name = "columns") {
  const needed = c.required.map((r) => c.labels[r]);
  const optional = c.roles.filter((r) => !c.required.includes(r)).map((r) => c.labels[r]);
  return {
    name,
    kind: "text",
    label: `Columns of the ${fileLabel.toLowerCase()}`,
    description: `Optional. Only when a column is guessed wrongly from the header words: name it as "<column> = <header in the file>", separated by commas, for example "${needed[0] ?? "Amount"} = ${needed[0] ?? "Amount"} received"; "<column> = none" leaves an optional column out. The answer lists the columns it read.${needed.length ? ` Needed: ${needed.join(", ")}.` : ""}${optional.length ? ` Used when present: ${optional.join(", ")}.` : ""}`,
    required: false
  };
}
var columnLog = null;
function beginColumnLog() {
  columnLog = [];
}
function takeColumnLog() {
  const out = columnLog ?? [];
  columnLog = null;
  return out;
}
function logColumns(fileLabel, file, c, mapping) {
  if (!columnLog) return;
  const header = file.rows[mapping.headerRow] ?? [];
  const used = c.roles.filter((r) => mapping.columns[r] >= 0).map((r) => `${c.labels[r]} = "${(header[mapping.columns[r]] ?? "").trim() || `column ${mapping.columns[r] + 1}`}"`);
  const unused = c.roles.filter((r) => mapping.columns[r] < 0).map((r) => c.labels[r]);
  columnLog.push(`${fileLabel} (${file.name}, header on row ${mapping.headerRow + 1}): ${used.join("; ") || "none"}${unused.length ? `. Not in the file: ${unused.join(", ")}` : ""}.`);
}
function labelKey(text) {
  return sheetNormalizeHeader(text.replace(/\([^)]*\)/g, " "));
}
function headerIndex(header, text) {
  const want = sheetNormalizeHeader(text);
  const exact = header.findIndex((h) => sheetNormalizeHeader(h) === want);
  if (exact >= 0) return exact;
  const letter = /^[A-Za-z]{1,2}$/.test(text.trim()) ? text.trim().toUpperCase() : "";
  if (letter) {
    let n = 0;
    for (const ch of letter) n = n * 26 + (ch.charCodeAt(0) - 64);
    if (n - 1 < header.length) return n - 1;
  }
  return -1;
}
var NONE = /* @__PURE__ */ new Set(["none", "not in this file", "not in the file", "no column", "-"]);
function parseOverride(override, c) {
  const out = [];
  for (const part of override.split(/[,;\n]/)) {
    if (part.trim() === "") continue;
    const eq = part.indexOf("=");
    if (eq < 0) throw new AgentInputError(`"columns" must be written as "<column> = <header in the file>": "${part.trim()}".`);
    const roleText = labelKey(part.slice(0, eq));
    const headerText2 = part.slice(eq + 1).trim();
    const exact = c.roles.find((r) => labelKey(c.labels[r]) === roleText || sheetNormalizeHeader(r) === roleText || sheetNormalizeHeader(c.labels[r]) === roleText);
    const starts = roleText === "" ? [] : c.roles.filter((r) => `${labelKey(c.labels[r])} `.startsWith(`${roleText} `));
    const role = exact ?? (starts.length === 1 ? starts[0] : void 0);
    if (role === void 0) throw new AgentInputError(`"${part.slice(0, eq).trim()}" is not one of this file's columns. They are: ${c.roles.map((r) => c.labels[r]).join(", ")}.`);
    const none = headerText2 === "" || NONE.has(headerText2.toLowerCase());
    if (none && c.required.includes(role)) throw new AgentInputError(`${c.labels[role]} is needed, so it cannot be left out; name its header.`);
    out.push({ role, header: none ? null : headerText2, text: part.trim() });
  }
  return out;
}
function rowHolding(rows, headers) {
  for (let i = 0; i < Math.min(rows.length, 20); i++) if (headers.every((h) => headerIndex(rows[i] ?? [], h) >= 0)) return i;
  return -1;
}
function mapColumns(file, c, override, fileLabel) {
  let mapping = c.guess(file.rows);
  const named = override && override.trim() !== "" ? parseOverride(override, c) : [];
  const headersNamed = named.filter((n) => n.header !== null && !/^[A-Za-z]{1,2}$/.test(n.header)).map((n) => n.header);
  if (headersNamed.length > 0 && !headersNamed.every((h) => headerIndex(file.rows[mapping.headerRow] ?? [], h) >= 0)) {
    const row = rowHolding(file.rows, headersNamed);
    if (row >= 0 && row !== mapping.headerRow) {
      const again = c.guess(file.rows, row);
      mapping = again.headerRow === row ? again : { headerRow: row, columns: Object.fromEntries(c.roles.map((r) => [r, -1])) };
    }
  }
  const header = file.rows[mapping.headerRow] ?? [];
  const columns = { ...mapping.columns };
  for (const n of named) {
    if (n.header === null) {
      columns[n.role] = -1;
      continue;
    }
    const col = headerIndex(header, n.header);
    if (col < 0) throw new AgentInputError(`The ${fileLabel.toLowerCase()} has no header "${n.header}". Its headers are: ${header.filter((h) => h.trim() !== "").join(", ") || "(none found)"}.`);
    columns[n.role] = col;
  }
  const missing = c.required.filter((r) => columns[r] < 0);
  if (missing.length > 0) {
    throw new AgentInputError(
      `The ${fileLabel.toLowerCase()} (${file.name}) has no column for: ${missing.map((r) => c.labels[r]).join(", ")}. Its headers are: ${header.filter((h) => h.trim() !== "").join(", ") || "(none found)"}. Name the column with "columns", for example "${c.labels[missing[0]]} = <header>".`
    );
  }
  const result = { ...mapping, headerRow: mapping.headerRow, columns };
  logColumns(fileLabel, file, c, result);
  return result;
}
function oneFile(files, name) {
  const f = files[name]?.[0];
  if (!f) throw new AgentInputError(`"${name}" is needed.`);
  return f;
}

// packages/agents/src/registry/bookkeeping.ts
var plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function headerText(file, headerRow) {
  return (file.rows[headerRow] ?? []).filter((h) => h.trim() !== "").join(", ") || "(none found)";
}
function fileBase(name, fallback) {
  const base = name.replace(/\.[^.]+$/, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase();
  return base || fallback;
}
function wholeNumber(raw, name, what, fallback) {
  if (raw === void 0) return fallback;
  const text = String(raw).trim();
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) throw new AgentInputError(`"${name}" (${what}) must be a whole number, such as ${fallback}.`);
  return Number(text);
}
function localDay(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function assertDistinct(file, c, mapping, label, inputName) {
  const header = file.rows[mapping.headerRow] ?? [];
  for (let i = 0; i < c.roles.length; i++) {
    for (let j = i + 1; j < c.roles.length; j++) {
      const a = c.roles[i];
      const b = c.roles[j];
      const col = mapping.columns[a];
      if (col < 0 || col !== mapping.columns[b]) continue;
      throw new AgentInputError(
        `In the ${label.toLowerCase()} (${file.name}), "${(header[col] ?? "").trim() || `column ${col + 1}`}" is named for both ${c.labels[a]} and ${c.labels[b]}. Each column is used once: name another header for one of them in "${inputName}", or leave one out with "<column> = none".`
      );
    }
  }
}
var BANK_PARTS = [...BK_STATEMENT_ROLES, "direction"];
var SAME_PART = Object.fromEntries(BANK_PARTS.map((r) => [r, r]));
var withWords = (g) => ({ headerRow: g.headerRow, columns: { ...g.columns, direction: g.direction ?? -1 } });
var bankFile = (guess) => ({
  columns: { roles: BANK_PARTS, labels: { ...BK_ROLE_LABELS, direction: BK_DIRECTION_LABEL }, required: ["date"], guess: (rows, at) => withWords(guess(rows, at)) },
  toStatement: SAME_PART
});
var BANK_FILE = bankFile((rows, at) => bkGuessStatementColumns(rows, at));
var STATEMENT_ROWS_FILE = bankFile((rows, at) => bkRecDiffGuessColumns("statement", rows, at));
var LEDGER_ROLES = ["date", "description", "amount", "moneyOut", "moneyIn", "balance"];
var LEDGER_PART = { date: "date", description: "description", amount: "amount", moneyOut: "debit", moneyIn: "credit", balance: "balance" };
var BOOK_ROWS_FILE = {
  columns: {
    roles: LEDGER_ROLES,
    labels: Object.fromEntries(LEDGER_ROLES.map((r) => [r, BK_REC_DIFF_BOOK_LABELS[LEDGER_PART[r]]])),
    required: ["date"],
    guess: (rows, at) => {
      const g = bkRecDiffGuessColumns("book", rows, at);
      return { headerRow: g.headerRow, columns: Object.fromEntries(LEDGER_ROLES.map((r) => [r, g.columns[LEDGER_PART[r]]])) };
    }
  },
  toStatement: LEDGER_PART
};
var shortLabel = (label) => label.replace(/\s*\([^)]*\)/g, "").trim();
function rowColumnsInput(fileLabel, kind, name = "columns", ledger = false) {
  const base = columnsInput(fileLabel, kind.columns, name);
  return {
    ...base,
    description: `${base.description} Use one signed Amount column or the Money out and Money in pair, not both; leave the other out with "= none".${ledger ? ' In a ledger export of the cash account a column headed Debit is money in and one headed Credit is money out: "Money in = Debit, Money out = Credit".' : ""}`
  };
}
var dateOrderInput = (name = "dateOrder", what = "a date") => ({
  name,
  kind: "choice",
  label: "Date order",
  description: `Optional. How ${what} written like 03/04/2026 is read: "month first" (March 4, the default) or "day first" (3 April). A date written 2026-03-04 reads the same either way.`,
  required: false,
  choices: ["month first", "day first"]
});
var DATE_ORDER_INPUT = dateOrderInput();
var flipSignsInput = (name = "flipSigns", what = "the single amount column") => ({
  name,
  kind: "boolean",
  label: "Money out written as positive",
  description: `Optional. true when ${what} shows money out as positive numbers (common on card exports): its signs are turned round. A cell ending CR or DR keeps its own meaning. Default false.`,
  required: false
});
var FLIP_SIGNS_INPUT = flipSignsInput();
var dateOrderOf = (value) => value === "day first" ? "dmy" : "mdy";
function rowFileMapping(file, kind, override, label, inputName, dateOrder, flipSigns) {
  const c = kind.columns;
  const m = mapColumns(file, c, override, label);
  assertDistinct(file, c, m, label, inputName);
  const columns = Object.fromEntries(BK_STATEMENT_ROLES.map((r) => [r, -1]));
  let direction = -1;
  for (const r of c.roles) {
    const part = kind.toStatement[r];
    if (part === "direction") direction = m.columns[r];
    else columns[part] = m.columns[r];
  }
  const name = (part) => shortLabel(c.labels[c.roles.find((r) => kind.toStatement[r] === part)]);
  const header = file.rows[m.headerRow] ?? [];
  const at = (part) => `"${(header[columns[part]] ?? "").trim()}"`;
  if (columns.amount >= 0 && (columns.debit >= 0 || columns.credit >= 0)) {
    throw new AgentInputError(
      `The ${label.toLowerCase()} (${file.name}) is read with both one signed amount column (${at("amount")}) and a money out or money in column (${[columns.debit >= 0 ? at("debit") : "", columns.credit >= 0 ? at("credit") : ""].filter(Boolean).join(", ")}). Use one or the other: add "${name("debit")} = none, ${name("credit")} = none" to "${inputName}" to read the signed column, or "${name("amount")} = none" to read the two columns.`
    );
  }
  if (columns.amount < 0 && columns.debit < 0 && columns.credit < 0) {
    throw new AgentInputError(
      `The ${label.toLowerCase()} (${file.name}) has no amount column that could be identified. Its headers are: ${headerText(file, m.headerRow)}. Name one signed amount column with "${inputName}", for example "${name("amount")} = <header>", or the two columns, "${name("debit")} = <header>, ${name("credit")} = <header>".`
    );
  }
  if (direction >= 0 && columns.amount < 0) {
    throw new AgentInputError(
      `The ${label.toLowerCase()} (${file.name}) is read with a Debit or Credit word column ("${(header[direction] ?? "").trim()}") and money out and money in columns; the word column goes with one amount column. Add "${name("direction")} = none" to "${inputName}" to read the two columns, or name one amount column.`
    );
  }
  return { headerRow: m.headerRow, columns, dateOrder, flipSigns, ...direction >= 0 ? { direction } : {} };
}
var STATEMENT_FILE_DESCRIPTION = "A .csv or .xlsx file (a path, or the CSV text itself) with a header row, then one row per transaction: a date, and either one signed amount column (money in positive) or money out and money in columns; a description and a running balance are read when present. Rows already in a file, not a PDF or a scan.";
var TOTAL_WORD = /^(grand |sub ?)?totals?:?$/i;
function listAmount(raw, fail) {
  try {
    return bkMoneyCell(raw) ?? 0;
  } catch {
    fail(`the amount "${raw}" could not be read`);
    return 0;
  }
}
function listDate(raw, order, fail) {
  if (raw === "") return "";
  try {
    return bkCellToIsoDate(raw, order);
  } catch {
    fail(`the date "${raw}" could not be read`);
    return "";
  }
}
function readList(file, mapping, spec, make) {
  const out = { items: [], problems: [], leftOut: [], checks: [] };
  const header = file.rows[mapping.headerRow] ?? [];
  const quiet = /* @__PURE__ */ new Set([header.findIndex((h) => sheetNormalizeHeader(h) === "line"), spec.prefilled !== void 0 ? mapping.columns[spec.prefilled] : -1]);
  const say = (reason) => spec.prefix ? `${spec.what}: ${reason}` : reason;
  const totals = new CheckList();
  let lines = 0;
  for (const { rowNumber, cells } of sheetDataRows(file.rows, mapping.headerRow)) {
    if (cells.every((c, i) => c.trim() === "" || quiet.has(i))) continue;
    const cell = (role) => sheetCell(cells, mapping.columns[role]);
    if ((spec.date === void 0 || cell(spec.date) === "") && cells.some((c) => TOTAL_WORD.test(c.trim()))) {
      let stated;
      try {
        stated = bkMoneyCell(cell(spec.amount));
      } catch {
        out.problems.push({ rowNumber, reason: say(`a total line whose amount "${cell(spec.amount)}" could not be read`) });
        continue;
      }
      out.leftOut.push({ rowNumber, reason: say("the file’s own total line") });
      if (stated !== void 0) {
        lines += 1;
        totals.cents(`${spec.id}-total-line${lines > 1 ? `-${lines}` : ""}`, `The ${spec.what} file’s own total line (row ${rowNumber}) = the rows above it`, sum(out.items.map((i) => i.amount)), stated);
      }
      continue;
    }
    const reasons = [];
    const item = make(cell, (reason) => void reasons.push(reason));
    if (reasons.length > 0) out.problems.push({ rowNumber, reason: say(reasons.join("; ")) });
    else out.items.push(item);
  }
  out.checks = totals.all;
  return out;
}
function listMapping(file, label, roles, synonyms, required, headers) {
  const m = sheetGuessColumns(file.rows, roles, synonyms);
  const missing = required.filter((r) => m.columns[r] < 0);
  if (missing.length > 0) throw new AgentInputError(`The ${label} (${file.name}) has no ${missing.join(" or ")} column. Its headers are: ${headerText(file, m.headerRow)}. Its header row needs these columns: ${headers}.`);
  return m;
}
var CHECK_SYNONYMS = {
  amount: ["amount", "check amount"],
  date: ["date", "check date"],
  number: ["check number", "check no", "check num", "check", "number", "reference", "ref"],
  payee: ["payee", "paid to", "pay to", "description", "memo", "name", "note"]
};
var DEPOSIT_SYNONYMS = {
  amount: ["amount", "deposit amount"],
  date: ["date", "deposit date"],
  description: ["description", "memo", "note", "details", "reference", "source"]
};
var ADJUSTMENT_SYNONYMS = {
  amount: ["amount"],
  side: ["side", "bank or book"],
  direction: ["add or subtract", "add subtract", "direction", "plus or minus"],
  description: ["description", "memo", "note", "details", "reason"]
};
var SIDES = /* @__PURE__ */ new Map([["bank", "bank"], ["book", "book"], ["books", "book"]]);
var DIRECTIONS = /* @__PURE__ */ new Map([["add", "add"], ["plus", "add"], ["+", "add"], ["subtract", "subtract"], ["less", "subtract"], ["minus", "subtract"], ["-", "subtract"], ["−", "subtract"]]);
var WORKBOOK_INPUT = {
  name: "workbook",
  kind: "file",
  label: "Filled-in bank reconciliation workbook",
  description: "Optional, in place of the balances and lists below: an .xlsx workbook made with the bank reconciliation template on mathproven.com (or downloaded from its bank reconciliation statement page) with its Reconciliation, Outstanding checks, Deposits in transit and Adjustments sheets filled in. Totals written by hand on its Reconciliation sheet are compared with the calculated ones.",
  required: false
};
function reconciliationInputs(withAccount) {
  return [
    WORKBOOK_INPUT,
    { name: "statementBalance", kind: "amount", label: "Statement ending balance", description: "The last balance on the bank statement. Needed unless the workbook is given.", required: false },
    { name: "bookBalance", kind: "amount", label: "Book balance", description: "The balance of the cash account in the ledger on the same date. Needed unless the workbook is given.", required: false },
    {
      name: "statementDate",
      kind: "date",
      label: "Statement date",
      description: withAccount ? "Optional. The date the two balances are as of." : `Optional. The date the two balances are as of; outstanding items dated more than ${BK_REC_DIFF_OLD_DAYS} days before it are listed.`,
      required: false
    },
    ...withAccount ? [{ name: "account", kind: "text", label: "Account or business name", description: "Optional. Printed at the top of the statement.", required: false }] : [],
    {
      name: "outstandingChecks",
      kind: "file",
      label: "Outstanding checks",
      description: "Optional. Checks recorded in the books that are not on the bank statement yet: a .csv or .xlsx file (a path, or the CSV text) with a header row and an Amount column; Check number, Date and Payee are read when present. Amounts are positive numbers; a blank amount is zero. A row reading Total with no date is the file’s own total line, checked against the rows above it.",
      required: false
    },
    {
      name: "depositsInTransit",
      kind: "file",
      label: "Deposits in transit",
      description: "Optional. Deposits recorded in the books that are not on the bank statement yet: a file or CSV text with a header row and an Amount column; Date and Description are read when present. Amounts are positive numbers.",
      required: false
    },
    {
      name: "adjustments",
      kind: "file",
      label: "Bank corrections and book adjustments",
      description: "Optional. One row per item that moves one of the two balances, with the columns Side, Add or subtract, Amount, and Description when wanted. Side is Bank for a correction to the bank side (a deposit the bank entered at the wrong amount), Book for an item the bank has and the books do not yet (interest with Add; a bank fee or a returned item with Subtract) or a correction to the books. Amounts are positive numbers; Add or Subtract says which way a row goes.",
      required: false
    }
  ];
}
var TYPED_REC = ["statementBalance", "bookBalance", "statementDate", "account"];
var LIST_FILES = ["outstandingChecks", "depositsInTransit", "adjustments"];
function readTypedLists(files, order) {
  const lists = { problems: [], leftOut: [], checks: [] };
  const take = (read) => {
    lists.problems.push(...read.problems);
    lists.leftOut.push(...read.leftOut);
    lists.checks.push(...read.checks);
    return read.items;
  };
  const checksFile = files.outstandingChecks?.[0];
  const outstandingChecks = checksFile ? take(
    readList(checksFile, listMapping(checksFile, "outstanding checks", ["amount", "date", "number", "payee"], CHECK_SYNONYMS, ["amount"], "Check number, Date, Payee, Amount"), { what: "outstanding checks", id: "outstanding-checks", prefix: true, amount: "amount", date: "date" }, (cell, fail) => ({
      number: cell("number"),
      date: listDate(cell("date"), order, fail),
      payee: cell("payee"),
      amount: listAmount(cell("amount"), fail)
    }))
  ) : [];
  const depositsFile = files.depositsInTransit?.[0];
  const depositsInTransit = depositsFile ? take(
    readList(depositsFile, listMapping(depositsFile, "deposits in transit", ["amount", "date", "description"], DEPOSIT_SYNONYMS, ["amount"], "Date, Description, Amount"), { what: "deposits in transit", id: "deposits-in-transit", prefix: true, amount: "amount", date: "date" }, (cell, fail) => ({
      date: listDate(cell("date"), order, fail),
      description: cell("description"),
      amount: listAmount(cell("amount"), fail)
    }))
  ) : [];
  const adjustmentsFile = files.adjustments?.[0];
  const sided = adjustmentsFile ? take(
    readList(
      adjustmentsFile,
      listMapping(adjustmentsFile, "adjustments", ["amount", "side", "direction", "description"], ADJUSTMENT_SYNONYMS, ["amount", "side", "direction"], "Side, Add or subtract, Description, Amount"),
      { what: "adjustments", id: "adjustments", prefix: true, amount: "amount", prefilled: "side" },
      (cell, fail) => {
        const side = SIDES.get(cell("side").toLowerCase());
        if (cell("side") === "") fail("no side (Bank or Book)");
        else if (!side) fail(`the side "${cell("side")}" is not Bank or Book`);
        const direction = DIRECTIONS.get(cell("direction").toLowerCase());
        if (cell("direction") === "") fail("no Add or Subtract");
        else if (!direction) fail(`"${cell("direction")}" is not Add or Subtract`);
        const adjustment = { description: cell("description"), direction: direction ?? "add", amount: listAmount(cell("amount"), fail) };
        return { side: side ?? "bank", adjustment, amount: adjustment.amount };
      }
    )
  ) : [];
  return {
    outstandingChecks,
    depositsInTransit,
    bankCorrections: sided.filter((s) => s.side === "bank").map((s) => s.adjustment),
    bookAdjustments: sided.filter((s) => s.side === "book").map((s) => s.adjustment),
    ...lists
  };
}
function readReconciliation({ files, values }) {
  const workbook = files.workbook?.[0];
  if (workbook) {
    const extra = [...TYPED_REC.filter((n) => values[n] !== void 0), ...LIST_FILES.filter((n) => (files[n]?.length ?? 0) > 0)];
    if (extra.length > 0) throw new AgentInputError(`Give either the filled-in workbook or the typed balances and lists, not both: ${extra.map((n) => `"${n}"`).join(", ")} came with the workbook.`);
    const read = bkReadBankRecWorkbook(workbook.sheets);
    return { input: read.input, account: read.account, workbook: read, lists: { problems: [], leftOut: [], checks: [] } };
  }
  const statementBalance = values.statementBalance;
  const bookBalance = values.bookBalance;
  if (statementBalance === void 0 || bookBalance === void 0) {
    throw new AgentInputError('Give the statement ending balance and the book balance ("statementBalance" and "bookBalance"), with the lists that explain the gap, or the filled-in bank reconciliation workbook ("workbook").');
  }
  const { problems, leftOut, checks, ...lists } = readTypedLists(files, dateOrderOf(values.dateOrder));
  const account = (values.account ?? "").trim().replace(/\s+/g, " ");
  return { input: { statementDate: values.statementDate ?? "", statementBalance, bookBalance, ...lists }, account, workbook: null, lists: { problems, leftOut, checks } };
}
function recSourceChecks(src, figures) {
  if (src.workbook) {
    const out = bkBankRecWorkbookChecks(src.workbook, figures);
    const n = src.workbook.totalRows;
    if (n > 0) out.push({ id: "workbook-total-rows", label: "No row on the list sheets was left out as a total", passed: false, severity: "warning", detail: `${plural(n, "row labelled as a total was", "rows labelled as a total were")} left out of the lists` });
    return out;
  }
  return [...sheetRowChecks(src.lists.problems, src.lists.leftOut), ...src.lists.checks];
}
function listCounts(src) {
  const i = src.input;
  const totals = src.workbook ? src.workbook.totalRows : src.lists.leftOut.length;
  return `${plural(i.outstandingChecks.length, "outstanding check", "outstanding checks")}, ${plural(i.depositsInTransit.length, "deposit in transit", "deposits in transit")}, ${plural(i.bankCorrections.length, "bank correction", "bank corrections")} and ${plural(i.bookAdjustments.length, "book adjustment", "book adjustments")}${totals ? `; ${plural(totals, "row labelled as a total was", "rows labelled as a total were")} left out` : ""}`;
}
var WRITTEN_CHECKS = ["depositsTotal", "checksTotal", "bankAdded", "bankSubtracted", "adjustedBank", "bookAdded", "bookSubtracted", "adjustedBook", "difference"].map((k) => `written-${k}`);
var bankReconciliation = {
  name: "bank_reconciliation_statement",
  page: "bookkeeping/bank-reconciliation",
  section: "bookkeeping",
  kind: "tool",
  title: "Bank reconciliation statement: adjusted bank and book balances",
  description: "Works out a bank reconciliation for one date: the adjusted bank balance (statement ending balance plus deposits in transit, less outstanding checks, plus or minus bank corrections) and the adjusted book balance (book balance plus or minus book adjustments such as interest, bank fees and returned items), compared to the cent with the difference shown. Every list is added again last row first and both balances are rebuilt row by row; a check number listed twice and a zero amount are warnings. It takes the two balances with the lists as small tables, or a filled-in bank reconciliation workbook, whose hand-written totals are compared with the calculated ones. Use it when someone asks to reconcile a bank account, prepare a bank reconciliation statement, or check that the adjusted balances agree. Not for reading a PDF bank statement, and not a statement that the books are correct.",
  question: "Can you do our bank reconciliation for March 31? The statement shows $12,480.35 and our books show $12,201.15; here are the outstanding checks and deposits.",
  inputs: [...reconciliationInputs(true), dateOrderInput("dateOrder", "a date in the lists")],
  limits: "site",
  // The two adjusted balances agreeing compares the typed balances; so do the totals written by hand on a workbook.
  comparisonChecks: ["balances-agree", ...WRITTEN_CHECKS],
  notAdvice: "Mathproven adds, subtracts and compares the figures given: reconciled means the two adjusted balances agree to the cent, not that the books are correct, and it is not accounting advice.",
  run(args) {
    const read = readReconciliation(args);
    const r = bkBankRec(read.input);
    const t = bkBankRecTables(read.input, r, read.account);
    return {
      summary: `${r.reconciled ? `Reconciled: the adjusted bank balance and the adjusted book balance are both ${formatUSD(r.adjustedBankBalance)}.` : `Not reconciled: the adjusted bank balance is ${formatUSD(r.adjustedBankBalance)} and the adjusted book balance ${formatUSD(r.adjustedBookBalance)}; adjusted bank − adjusted book is ${formatUSD(r.difference)}.`} Statement ending balance ${formatUSD(read.input.statementBalance)}, plus deposits in transit ${formatUSD(r.depositsInTransitTotal)}, less outstanding checks ${formatUSD(r.outstandingChecksTotal)}, plus bank corrections added ${formatUSD(r.bankCorrectionsAdded)}, less bank corrections subtracted ${formatUSD(r.bankCorrectionsSubtracted)}; book balance ${formatUSD(read.input.bookBalance)}, plus book adjustments added ${formatUSD(r.bookAdjustmentsAdded)}, less book adjustments subtracted ${formatUSD(r.bookAdjustmentsSubtracted)}. Read ${listCounts(read)}.`,
      tables: [
        { name: "Reconciliation", rows: t.reconciliation },
        { name: "Outstanding checks", rows: t.outstandingChecks },
        { name: "Deposits in transit", rows: t.depositsInTransit },
        { name: "Adjustments", rows: t.adjustments }
      ],
      checks: [...recSourceChecks(read, r), ...r.checks]
    };
  },
  examples: [
    {
      label: "The page's worked example: Example Supply Co., March 31, 2026, three outstanding checks, two deposits in transit, one bank correction, four book adjustments",
      args: {
        statementBalance: "12,480.35",
        bookBalance: "12,201.15",
        statementDate: "2026-03-31",
        account: "Example Supply Co.",
        outstandingChecks: "agents-fixture:bookkeeping/bank-rec-outstanding-checks.csv",
        depositsInTransit: "agents-fixture:bookkeeping/bank-rec-deposits-in-transit.csv",
        adjustments: "agents-fixture:bookkeeping/bank-rec-adjustments.csv"
      },
      verified: true,
      contains: ["both $12,171.90", "$1,890.50", "$2,207.95", "$9.00", "$30.75", "$60.00", "| Difference: adjusted bank − adjusted book | 0.00 |"]
    },
    {
      label: "The same reconciliation from the filled-in template workbook, with the adjusted balances written in by hand",
      args: { workbook: "agents-fixture:bookkeeping/bank-reconciliation-filled.xlsx" },
      verified: true,
      contains: ["both $12,171.90", "| Adjusted book balance | 12171.90 |"]
    },
    {
      label: "The page's what-if: the $15.00 service fee left off the book adjustments, so the statement does not reconcile",
      args: {
        statementBalance: "12480.35",
        bookBalance: "12201.15",
        outstandingChecks: "Check number,Amount\n2041,315.20\n2044,1800.00\n2046,92.75",
        depositsInTransit: "Amount\n640.50\n1250.00",
        adjustments: "Side,Add or subtract,Description,Amount\nBank,Add,Deposit entered by the bank as 245.00,9.00\nBook,Add,Interest earned,3.75\nBook,Add,Check 2038 entered as 152.00,27.00\nBook,Subtract,Returned customer check,45.00"
      },
      verified: false,
      failedCheck: "balances-agree"
    },
    {
      label: "An outstanding check whose amount cannot be read is not verified",
      args: { statementBalance: "1000.00", bookBalance: "900.00", outstandingChecks: "Check number,Amount\n101,100.00\n102,1OO.00" },
      verified: false,
      failedCheck: "rows-read"
    }
  ]
};
var TEMPLATE_COUNTS = [
  ["checkRows", "Outstanding check rows", 15],
  ["depositRows", "Deposit in transit rows", 5],
  ["bankCorrectionRows", "Bank correction rows", 3],
  ["bookAdjustmentRows", "Book adjustment rows", 6]
];
var bankReconciliationTemplate = {
  name: "bank_reconciliation_template",
  page: "bookkeeping/bank-reconciliation-template",
  section: "bookkeeping",
  kind: "template",
  title: "Blank bank reconciliation workbook (Excel) to fill in",
  description: "Builds a blank Excel workbook laid out for a bank reconciliation: a Reconciliation sheet with every line of the bank side and the book side, sheets for outstanding checks, deposits in transit and adjustments (rows arrive marked Bank or Book), and an Instructions sheet, with as many rows as asked for (1 to 200 on each list). The finished file is read back and checked before it is saved: five sheet names, header rows and row counts, the lines in order, the name and date as typed, every amount blank, rows numbered, and no formulas. Values only; nothing in it calculates. Use it when someone wants a bank reconciliation template, form or worksheet to fill in by hand. Not for working out a reconciliation from figures, and not a workbook with formulas.",
  question: "Can you make me a blank bank reconciliation template in Excel for Example Supply Co., March 31?",
  inputs: [
    { name: "account", kind: "text", label: "Account or business name", description: "Optional. Written on the Reconciliation sheet; it goes only into the workbook.", required: false },
    { name: "statementDate", kind: "date", label: "Statement date", description: "Optional. Written on the Reconciliation sheet.", required: false },
    ...TEMPLATE_COUNTS.map(([name, label, fallback]) => ({ name, kind: "number", label, description: `Optional. How many rows, a whole number from 1 to 200. Default ${fallback}.`, required: false }))
  ],
  limits: "free",
  notAdvice: "Mathproven builds a layout to fill in: it holds values only and no formulas, so it does not calculate, and it says nothing about what any line should hold.",
  run({ values }) {
    const [checkRows, depositRows, bankCorrectionRows, bookAdjustmentRows] = TEMPLATE_COUNTS.map(([name, label, fallback]) => wholeNumber(values[name], name, label, fallback));
    const options = {
      account: values.account ?? "",
      statementDate: values.statementDate ?? "",
      checkRows,
      depositRows,
      bankCorrectionRows,
      bookAdjustmentRows,
      // The Instructions sheet names the page that opens the filled-in workbook, as the page writes it.
      toolUrl: `${SITE_URL}/bookkeeping/bank-reconciliation/?src=template`
    };
    const sheets = bkBankRecTemplateSheets(options);
    const bytes = writeXlsx(sheets);
    const checks = bkVerifyBankRecTemplate(options, bytes);
    const slug = options.account.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
    const layout = [["Sheet", "Columns", "Rows to fill in"], ...sheets.map((s) => [s.name, (s.rows[0] ?? []).map((c) => String(c ?? "")).join(", "), s.rows.length - 1])];
    return {
      summary: `A bank reconciliation workbook to fill in, ${plural(sheets.length, "sheet", "sheets")}: ${checkRows} outstanding check rows, ${depositRows} deposit in transit rows, and an Adjustments sheet of ${bankCorrectionRows} rows marked Bank and ${bookAdjustmentRows} marked Book${options.account.trim() ? `, for ${options.account.trim()}` : ""}${options.statementDate ? ` as of ${options.statementDate}` : ""}. Read back from the file before saving.`,
      tables: [{ name: "Sheets", rows: layout }],
      checks,
      file: { suggestedName: `${["bank-reconciliation-template", slug].filter(Boolean).join("-")}.xlsx`, bytes }
    };
  },
  examples: [
    {
      label: "The page's worked example: Example Supply Co., 2026-03-31, 10 check rows, 5 deposit rows, 3 bank correction rows, 5 book adjustment rows",
      args: { account: "Example Supply Co.", statementDate: "2026-03-31", checkRows: "10", depositRows: "5", bankCorrectionRows: "3", bookAdjustmentRows: "5" },
      verified: true,
      contains: ["| Reconciliation | Item, Value | 13 |", "| Outstanding checks | Line, Check number, Date, Payee, Amount | 10 |", "| Deposits in transit | Line, Date, Description, Amount | 5 |", "| Adjustments | Line, Side, Add or subtract, Description, Amount | 8 |", "| Instructions | How this workbook is laid out | 10 |", "23 checks run"]
    }
  ]
};
var duplicateTransactions = {
  name: "duplicate_transactions_finder",
  page: "bookkeeping/duplicate-transactions",
  section: "bookkeeping",
  kind: "tool",
  title: "Duplicate transactions in a bank, card or ledger export",
  description: `Lists the transactions in one bank or card export, or rows from a ledger, that repeat: exact repeats (same date, same amount with the same sign, same description once capitals and spacing are ignored) and, when a number of days is given, near repeats (same amount and description, each within that many days of the row before). Every row lands in exactly one list, the lists add up to the file's row count and dollar total, a separate routine rebuilds the groups and checks they are complete, and a row that cannot be read fails the result. Nothing is removed. Use it when someone asks to find duplicate charges, double-posted transactions or repeated entries in a statement or ledger export. Not for saying which repeats are mistakes (two identical payments on one day can both be real), and not for PDF statements.`,
  question: "Are there any duplicate transactions in this bank export? Look for repeats within 3 days too.",
  inputs: [
    { name: "transactions", kind: "file", label: "Transaction rows", description: STATEMENT_FILE_DESCRIPTION, required: true },
    { name: "nearDays", kind: "number", label: "Days for near repeats", description: `Optional. A whole number of days from 0 to ${BK_DUP_MAX_DAYS}: rows with the same amount and description this many calendar days apart or fewer are near repeats. Blank or 0 looks for exact repeats only.`, required: false },
    rowColumnsInput("Transaction rows", BANK_FILE),
    DATE_ORDER_INPUT,
    FLIP_SIGNS_INPUT
  ],
  limits: "site",
  notAdvice: "Mathproven compares rows and counts them; it does not say which rows are mistakes, and nothing is removed from the file.",
  run({ files, values }) {
    const file = oneFile(files, "transactions");
    const { match, mapping, line } = layoutRead(
      file,
      "bank",
      values.columns !== void 0 || values.flipSigns === true,
      () => rowFileMapping(file, BANK_FILE, values.columns, "Transaction rows", "columns", dateOrderOf(values.dateOrder), values.flipSigns === true),
      BK_AGENT_LAYOUTS["duplicate-transactions"],
      values.dateOrder,
      values.flipSigns === void 0 ? void 0 : values.flipSigns === true
    );
    const nearText = values.nearDays === void 0 ? "" : String(values.nearDays).trim();
    if (nearText !== "" && !/^\d{1,4}$/.test(nearText)) throw new AgentInputError(`"nearDays" must be a whole number of days from 0 to ${BK_DUP_MAX_DAYS}, or left out.`);
    const read = bkReadStatementRows(file.rows, mapping);
    const leftOut = bkLeftOutRows(file.rows, mapping.headerRow, read);
    const input = { rows: read.transactions, nearDays: nearText === "" ? 0 : Number(nearText) };
    const r = bkFindDuplicates(input);
    const t = r.totals;
    const near = r.nearDays > 0;
    return {
      summary: `${plural(t.file.rows, "row", "rows")} compared, ${formatUSD(t.file.amount)} in all. Exact repeats: ${plural(r.exactGroups.length, "group", "groups")}, ${plural(t.exact.rows, "row", "rows")}, ${formatUSD(t.exact.amount)}; their second and later rows are ${plural(t.exactLater.rows, "row", "rows")}, ${formatUSD(t.exactLater.amount)}. ` + (near ? `Near repeats within ${plural(r.nearDays, "day", "days")}: ${plural(r.nearGroups.length, "group", "groups")}, ${plural(t.near.rows, "row", "rows")}, ${formatUSD(t.near.amount)}; their second and later rows are ${plural(t.nearLater.rows, "row", "rows")}, ${formatUSD(t.nearLater.amount)}. ` : "No number of days was given, so near repeats were not looked for. ") + `No repeat found: ${plural(t.none.rows, "row", "rows")}, ${formatUSD(t.none.amount)}. Amounts keep their signs (money out is negative). Nothing was removed from the file.${line ? ` ${line}` : ""}`,
      tables: [
        { name: "Totals", rows: bkDuplicateTotalsTable(r) },
        { name: "Groups", rows: bkDuplicateGroupsTable(r) },
        { name: "Every row", rows: bkDuplicateRowsTable(r) }
      ],
      // The builder's own checks, then the separate routine's, then the two lines that account for every row, then a
      // recognised layout's own sign checks.
      checks: [...r.checks, ...bkVerifyDuplicates(input, r), ...sheetRowChecks(read.problems, leftOut), ...match ? bkLayoutChecks(match, file.rows, read, "bank") : []]
    };
  },
  examples: [
    {
      label: "The page's worked example: ten March transactions, days set to 3",
      args: { transactions: "fixture:bookkeeping/duplicates-example.csv", nearDays: "3" },
      verified: true,
      contains: ["1 row, -$18.40", "2 rows, -$90.00", "2 rows, -$36.80", "3 rows, -$135.00", "5 rows, $1,193.00", "10 rows compared, $1,021.20", "| Exact 1 | 2 | 2, 3 |", "| Near 1 | 3 | 5, 6, 7 |", "14 checks run"]
    },
    {
      label: "A row whose amount cannot be read is not verified",
      args: { transactions: "Date,Description,Amount\n03/02/2026,CORNER CAFE,-18.40\n03/02/2026,CORNER CAFE,-18.4O\n" },
      verified: false,
      failedCheck: "rows-read"
    }
  ]
};
var spreadsheetTotals = {
  name: "spreadsheet_total_checker",
  page: "bookkeeping/spreadsheet-total-checker",
  section: "bookkeeping",
  kind: "tool",
  title: "Totals in a spreadsheet that do not match their parts",
  description: "Reads one .xlsx workbook (every sheet, with saved values, formulas and number formats) or one .csv file and compares every total with its parts. Errors are only what the file itself shows: a SUM-style formula (SUM, SUBTOTAL 9 or 109, cells added with + and -, ROUND) whose saved result differs from its cells, a SUM in a total row that stops short of the numbers between its range and its cell, a number stored as text in a summed range. A typed number in a row or column labelled as a total that differs from the numbers beside it, a SUM that skips or double-counts cells, and rounding are warnings, since those parts come from the layout. What it cannot judge (an error value, Table references, a file saved to recalculate on opening, Total due, a total beside a quantity) is listed with the reason. Exact decimals; a second pass re-adds every comparison. Use it when someone asks whether a spreadsheet's totals add up. Not for other formulas, or for saying which amount is right.",
  question: "Do all the totals in this spreadsheet actually add up? Check every SUM and subtotal.",
  inputs: [
    {
      name: "workbook",
      kind: "file",
      label: "Workbook or CSV",
      description: "A path to an .xlsx workbook or a .csv file, or the CSV text itself. Every sheet of a workbook is read, with its formulas and number formats; a .csv keeps values only, so its totals are found by their labels.",
      required: true
    }
  ],
  limits: "free",
  notAdvice: "Mathproven compares each total with its parts and lists the differences; it does not change the file or say which amount is the right one.",
  // Each of these compares a total the file states with its own parts, as the general check compares a stated total:
  // when only these fail, the findings are shown beneath them, marked not verified, because they are the answer.
  comparisonChecks: ["formula-totals", "total-ranges", "text-numbers"],
  run({ files }) {
    const file = oneFile(files, "workbook");
    const book = file.workbook ? bkTotalsBookFromXlsx(file.workbook) : bkTotalsBookFromCsv(file.name, file.sheets[0]?.rows ?? file.rows);
    const r = bkCheckSheetTotals(book);
    const t = bkSheetTotalsTables(r);
    return {
      summary: `${bkSheetTotalsSummary(r)} Amounts are as the file holds them, added in exact decimals. The file was not changed.`,
      tables: [
        { name: "Totals that do not match their parts, and totals to check", rows: t.findings },
        { name: "Every total compared", rows: t.comparisons },
        { name: "Totals found but not compared", rows: t.notChecked }
      ],
      checks: r.checks
    };
  },
  examples: [
    {
      label: "The page's worked example: a made-up workbook of two sheets with four totals that do not match, one to check and one off by rounding",
      args: { workbook: "fixture:bookkeeping/spreadsheet-totals-sample.xlsx" },
      verified: false,
      failedCheck: "formula-totals",
      contains: ["4 totals do not match their parts", "1 total is worth a check", "1 total is off by rounding", "| Q1 expenses | B6 |", "2915.65", "2925.65", "2827.10", "2939.85", "2787.10", "2916.10", "236.25", "263.25", "145.86", "145.85"]
    },
    {
      label: "A CSV whose total row and total column add up",
      args: { workbook: 'Category,Jan,Feb,Total\nRent,"1,000.00","1,000.00","2,000.00"\nPower,120.50,99.25,219.75\nTotal,"1,120.50","1,099.25","2,219.75"\n' },
      verified: true,
      contains: ["Every total compared matches its parts", "6 numbers in rows or columns labelled as totals were found", "2219.75"]
    },
    {
      label: "A typed total that is off by 90.00: a warning to check, since its parts are read from the layout",
      args: { workbook: 'Expense,Amount\nRent,"$1,200.00"\nPower,$310.45\nPhone,$89.99\nTotal,"$1,690.44"\n' },
      verified: true,
      contains: ["The file itself shows no total that is wrong", "1 total is worth a check", "1690.44", "1600.44", "90.00"]
    }
  ]
};
var STATEMENT_BALANCE_INPUTS = [
  {
    name: "order",
    kind: "choice",
    label: "Row order in the file",
    description: 'Optional. "auto" (the default) works it out from the dates; "oldest first" keeps the rows as written; "newest first" reverses them.',
    required: false,
    choices: ["auto", "oldest first", "newest first"]
  },
  { name: "openingBalance", kind: "amount", label: "Opening balance", description: "Optional. The opening (card: previous) balance from the statement. Without it, it is worked out from the running balance on the first transaction.", required: false },
  { name: "closingBalance", kind: "amount", label: "Closing balance", description: "Optional. The closing (card: new) balance from the statement. Without it, the running balance on the last transaction.", required: false }
];
var ORDERS = { auto: "auto", "oldest first": "asWritten", "newest first": "reverse" };
var STATEMENT_COMPARISONS = ["balance", "second-pass", "export-closing", "deposits-total", "deposits-count", "withdrawals-total", "withdrawals-count", "summary-formula"];
var CHECKING_LAYOUTS = ["chase-checking", "bofa-checking", "wells-fargo-checking", "ally-checking", "usaa-checking", "us-bank", "pnc-checking", "capital-one-checking", "mercury-checking", "schwab-checking"];
var CARD_LAYOUTS = ["chase-card", "capital-one-card", "amex-card", "discover-card", "citi-card", "apple-card"];
var BK_AGENT_LAYOUTS = {
  "statement-to-excel": [...CHECKING_LAYOUTS, ...CARD_LAYOUTS],
  "statement-to-ofx": CHECKING_LAYOUTS,
  "duplicate-transactions": [...CHECKING_LAYOUTS, ...CARD_LAYOUTS],
  "statement-batch-merge": CHECKING_LAYOUTS,
  "credit-card-reconciliation": CARD_LAYOUTS
};
function layoutRead(file, kind, chosen, hand, allowed, dateOrder, flipSigns) {
  const found = bkRecognizeLayout(file.rows);
  const match = found && allowed.includes(found.layout.id) ? found : null;
  if (!match) return { match, mapping: hand(), line: "" };
  const said = bkLayoutSaid(match);
  const notAffiliated = ` Mathproven is not affiliated with ${match.layout.issuer}.`;
  if (chosen) {
    const given = hand();
    const status = match.extra?.status;
    if (status !== void 0 && given.headerRow === match.mapping.headerRow && (Object.values(given.columns).includes(status) || given.direction === status)) {
      const header = (file.rows[given.headerRow]?.[status] ?? "").trim();
      throw new AgentInputError(`The same column is chosen for two different parts. Each column can be used once: "${header}" is this export's Status column, which says which rows are read, so it cannot be chosen for another part.`);
    }
    return { match, mapping: bkLayoutWithStatus(match, given), line: `Recognised: ${said}, read with the columns given.${notAffiliated}` };
  }
  const own = bkLayoutPageMapping(match, kind);
  const signed = flipSigns === void 0 || own.columns.amount < 0 ? own : { ...own, flipSigns };
  const turned = signed.flipSigns !== own.flipSigns;
  return {
    match,
    mapping: dateOrder === void 0 ? signed : { ...signed, dateOrder: dateOrderOf(dateOrder) },
    line: `Recognised: ${said}, read with its own columns and ${turned ? "the sign choice given" : "sign rule"}.${notAffiliated}`
  };
}
function buildStatement(file, values, label, options, allowed) {
  const kind = options.kind === "card" ? "card" : "bank";
  const chosen = values.columns !== void 0 || values.flipSigns === true;
  const { match, mapping, line } = layoutRead(file, kind, chosen, () => rowFileMapping(file, BANK_FILE, values.columns, label, "columns", dateOrderOf(values.dateOrder), values.flipSigns === true), allowed, values.dateOrder, values.flipSigns === void 0 ? void 0 : values.flipSigns === true);
  const read = bkReadStatementRows(file.rows, mapping, options.kind);
  const built = bkBuildStatement({ ...options, transactions: read.transactions, problems: read.problems, ...read.balanceLines ? { balanceLines: read.balanceLines } : {} });
  const result = match ? { ...built, checks: [...built.checks, ...bkLayoutChecks(match, file.rows, read, kind)] } : built;
  const pending = read.pending ?? [];
  return { result, ignoredRows: read.ignoredRows - pending.length, balanceLines: read.balanceLines?.length ?? 0, recognised: [line, bkPendingNote(pending) ?? ""].filter(Boolean).join(" ") };
}
function balanceOptions(values) {
  const out = { order: ORDERS[values.order ?? "auto"] };
  if (values.openingBalance !== void 0) out.openingBalance = values.openingBalance;
  if (values.closingBalance !== void 0) out.closingBalance = values.closingBalance;
  return out;
}
var statementToExcel = {
  name: "bank_statement_to_excel",
  page: "bookkeeping/statement-to-excel",
  section: "bookkeeping",
  kind: "tool",
  title: "Bank or card statement rows to a checked table",
  description: "Turns the rows of a bank or card export (.csv or .xlsx, or pasted rows with a header row) into one clean table in date order (Date, Description, Amount, Balance) and proves it against the statement: opening balance plus every transaction equals the closing balance (on a card, previous balance plus activity equals the new balance), every running balance in the file matches, dates are valid and inside the period when one is given, typed summary totals match by amount and count, money in minus money out is added a second way, and the table is read back. Balances are typed or taken from the running balance column. A row that cannot be read fails the result. Use it when someone wants a statement export cleaned up into Excel or CSV, or checked against the statement balances. Not for PDF statements or scans.",
  question: "Can you turn this bank CSV export into a clean Excel table and check it against the March statement balances?",
  inputs: [
    { name: "statementRows", kind: "file", label: "Statement rows", description: STATEMENT_FILE_DESCRIPTION, required: true },
    { name: "kind", kind: "choice", label: "Account", description: 'Optional. "bank" (the default): positive amounts are money in. "card": positive amounts are charges and increase what is owed.', required: false, choices: ["bank", "card"] },
    ...STATEMENT_BALANCE_INPUTS,
    { name: "periodStart", kind: "date", label: "Period start", description: "Optional. The first day of the statement period; a transaction dated outside the period is flagged.", required: false },
    { name: "periodEnd", kind: "date", label: "Period end", description: "Optional. The last day of the statement period.", required: false },
    { name: "depositsTotal", kind: "amount", label: "Total deposits", description: "Optional, from the statement's summary box: total deposits (card: payments and credits). Checked against the rows.", required: false },
    { name: "depositsCount", kind: "number", label: "Number of deposits", description: "Optional, bank only: the number of deposits in the summary box.", required: false },
    { name: "withdrawalsTotal", kind: "amount", label: "Total withdrawals", description: "Optional: total withdrawals (card: purchases, fees and interest). Checked against the rows.", required: false },
    { name: "withdrawalsCount", kind: "number", label: "Number of withdrawals", description: "Optional, bank only: the number of withdrawals in the summary box.", required: false },
    rowColumnsInput("Statement rows", BANK_FILE),
    DATE_ORDER_INPUT,
    FLIP_SIGNS_INPUT
  ],
  limits: "site",
  // The typed balances and the typed summary box. A typed closing balance the rows do not reach fails three checks
  // at once, each comparing the rows with it ("balance", "second-pass", "export-closing"); with balances from the
  // running balance column those cannot fail without "running-balance" failing too, and then nothing is shown.
  comparisonChecks: STATEMENT_COMPARISONS,
  notAdvice: "Mathproven reads the rows given and checks their arithmetic against the balances; it does not read PDF statements and says nothing about how any transaction should be recorded.",
  run({ files, values }) {
    const file = oneFile(files, "statementRows");
    const kind = values.kind === "card" ? "card" : "bank";
    const options = { kind, ...balanceOptions(values) };
    if (values.periodStart !== void 0) options.periodStart = values.periodStart;
    if (values.periodEnd !== void 0) options.periodEnd = values.periodEnd;
    const sumIn = values.depositsTotal;
    const sumOut = values.withdrawalsTotal;
    const count = (name, what) => values[name] === void 0 ? void 0 : wholeNumber(values[name], name, what, 0);
    const inCount = count("depositsCount", "Number of deposits");
    const outCount = count("withdrawalsCount", "Number of withdrawals");
    if (kind === "card") {
      if (sumIn !== void 0 || sumOut !== void 0) options.cardSummary = { ...sumIn !== void 0 ? { paymentsAndCredits: sumIn } : {}, ...sumOut !== void 0 ? { charges: sumOut } : {} };
    } else if (sumIn !== void 0 || sumOut !== void 0 || inCount !== void 0 || outCount !== void 0) {
      options.summary = {
        ...sumIn !== void 0 ? { depositsTotal: sumIn } : {},
        ...inCount !== void 0 ? { depositsCount: inCount } : {},
        ...sumOut !== void 0 ? { withdrawalsTotal: sumOut } : {},
        ...outCount !== void 0 ? { withdrawalsCount: outCount } : {}
      };
    }
    const { result, ignoredRows, balanceLines, recognised } = buildStatement(file, values, "Statement rows", options, BK_AGENT_LAYOUTS["statement-to-excel"]);
    const s = result.statement;
    const from = (src) => src === "typed" ? "typed" : "from the running balance column";
    const card = kind === "card";
    const notes = [
      recognised,
      result.reversed ? "The file listed the newest transaction first; the rows were put in date order." : "",
      ignoredRows - balanceLines > 0 ? `${plural(ignoredRows - balanceLines, "row", "rows")} with no date and no amount (titles or notes) left out.` : "",
      balanceLines ? `${plural(balanceLines, "balance line (the file's own beginning or ending balance) was", "balance lines (the file's own beginning or ending balances) were")} checked against the transactions and not counted as transactions.` : ""
    ].filter(Boolean);
    return {
      summary: `${plural(result.totals.count, "transaction", "transactions")} from ${file.name}. ${card ? "Previous" : "Opening"} balance ${formatUSD(s.openingBalance)} (${from(result.openingSource)}); ${card ? "charges" : "money in"} ${formatUSD(result.totals.moneyIn)}; ${card ? "payments and credits" : "money out"} ${formatUSD(result.totals.moneyOut)}; net ${formatUSD(result.totals.net)}; ${card ? "new" : "closing"} balance ${formatUSD(s.closingBalance)} (${from(result.closingSource)}).` + (notes.length ? ` ${notes.join(" ")}` : ""),
      tables: [
        { name: "Transactions", rows: result.table },
        { name: "Balances", rows: [["Item", "Amount"], ["Opening balance", toDecimal(s.openingBalance)], ["Closing balance", toDecimal(s.closingBalance)]] }
      ],
      checks: result.checks
    };
  },
  examples: [
    {
      label: "The page's worked example: the March export, opening $1,200.00, closing $3,953.33, 2 deposits of $3,750.00 and 4 withdrawals of $996.67",
      args: { statementRows: "fixture:bookkeeping/bank-march.csv", openingBalance: "1,200.00", closingBalance: "3,953.33", depositsTotal: "3,750.00", depositsCount: "2", withdrawalsTotal: "996.67", withdrawalsCount: "4" },
      verified: true,
      contains: ["money in $3,750.00", "money out $996.67", "net $2,753.33", "closing balance $3,953.33", "| 2026-03-31 | MONTHLY SERVICE FEE | -12.00 | 3953.33 |", "12 checks run"]
    },
    {
      label: "A Chase credit card export (charges written negative) is recognised by its header and read with its own sign rule",
      args: { statementRows: "fixture:bookkeeping/chase-card-march.csv", kind: "card", openingBalance: "512.40", closingBalance: "152.05" },
      verified: true,
      contains: ["Recognised: Chase credit card export, read with its own columns and sign rule.", "charges $172.04", "payments and credits $532.39", "new balance $152.05"]
    },
    {
      label: "A recognised export written day first is read with the date order given",
      args: { statementRows: "Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #\nDEBIT,31/03/2026,MONTHLY SERVICE FEE,-15.00,FEE_TRANSACTION,985.00,,\nCREDIT,13/03/2026,PAYROLL EXAMPLE LLC,100.00,ACH_CREDIT,1000.00,,\n", dateOrder: "day first" },
      verified: true,
      contains: ["Recognised: Chase checking export, read with its own columns and sign rule.", "| 2026-03-13 | PAYROLL EXAMPLE LLC | 100.00 | 1000.00 |", "| 2026-03-31 | MONTHLY SERVICE FEE | -15.00 | 985.00 |"]
    },
    {
      label: "A closing balance that the rows do not reach is not verified",
      args: { statementRows: "fixture:bookkeeping/bank-march.csv", openingBalance: "1,200.00", closingBalance: "3,935.33" },
      verified: false,
      failedCheck: "balance"
    },
    {
      label: "A row whose amount cannot be read is not verified",
      args: { statementRows: "Date,Description,Amount,Balance\n03/02/2026,PAYROLL DEPOSIT,2500.00,3700.00\n03/03/2026,HARDWARE STORE,-48.2.7,3651.73\n" },
      verified: false,
      failedCheck: "rows-read"
    }
  ]
};
var ACCOUNT_TYPES = { checking: "CHECKING", savings: "SAVINGS", "money market": "MONEYMRKT", "line of credit": "CREDITLINE" };
var CSV_DATE_FORMATS = { "month first": "mdy", "day first": "dmy", iso: "iso" };
var CSV_COLUMNS = { signed: "signed", "debit and credit": "debitCredit" };
var statementToOfx = {
  name: "bank_statement_to_ofx",
  page: "bookkeeping/statement-to-ofx",
  section: "bookkeeping",
  kind: "tool",
  title: "Bank statement rows to an OFX file and row-limited import CSVs",
  description: "Writes the rows of a bank export (.csv or .xlsx, or pasted rows with a header row) as an OFX 1.x bank statement, with a unique transaction id (FITID) on every row, plus CSV files split so none holds more rows than a set limit. The statement is checked first (opening balance plus transactions equals closing balance, running balances match); the OFX text is then read back by a separate reader and compared transaction by transaction (date, amount, description, order, total, distinct ids, ledger balance), and the CSV parts are read back and re-added. The OFX text comes back as a table, one line of the file per row, beside each CSV part. Use it when someone needs an OFX, QFX or QBO import file, or import CSVs of a limited size, made from a bank export. Not for PDF statements, and not a promise that a given program accepts the file.",
  question: "Can you turn this bank CSV into an OFX file for import, and split it into CSV files of 500 rows?",
  inputs: [
    { name: "statementRows", kind: "file", label: "Statement rows", description: STATEMENT_FILE_DESCRIPTION, required: true },
    ...STATEMENT_BALANCE_INPUTS,
    { name: "accountType", kind: "choice", label: "Account type", description: "Optional. Written in the OFX file. Default checking.", required: false, choices: Object.keys(ACCOUNT_TYPES) },
    { name: "bankId", kind: "text", label: "Bank routing number", description: "Optional. 1 to 9 letters or digits, written in the OFX file. Default 000000000.", required: false },
    { name: "accountId", kind: "text", label: "Account id", description: "Optional. 1 to 22 letters, digits or hyphens; the last four digits are enough. Default 0000.", required: false },
    { name: "currency", kind: "text", label: "Currency", description: "Optional. Three capital letters. Default USD.", required: false },
    { name: "institutionId", kind: "text", label: "Institution id", description: "Optional. 1 to 10 digits some programs look for in the file; written only when given, and not supplied by Mathproven.", required: false },
    { name: "fileEnding", kind: "choice", label: "File name ending", description: 'Optional. ofx (the default), qfx or qbo: the ending of the OFX file’s name; the text is the same. A "saveTo" path ending the same way saves the OFX file itself.', required: false, choices: ["ofx", "qfx", "qbo"] },
    { name: "maxRows", kind: "number", label: "Most rows in one CSV file", description: "Optional. A whole number from 1 to 100,000: no CSV file holds more transaction rows than this. Default 1000.", required: false },
    { name: "csvDateFormat", kind: "choice", label: "CSV date format", description: 'Optional. "month first" (03/31/2026, the default), "day first" (31/03/2026) or "iso" (2026-03-31).', required: false, choices: Object.keys(CSV_DATE_FORMATS) },
    { name: "csvColumns", kind: "choice", label: "CSV amount columns", description: 'Optional. "signed" (Date, Description, Amount; the default) or "debit and credit" (Date, Description, Debit, Credit, both positive).', required: false, choices: Object.keys(CSV_COLUMNS) },
    rowColumnsInput("Statement rows", BANK_FILE),
    DATE_ORDER_INPUT,
    FLIP_SIGNS_INPUT
  ],
  limits: "site",
  comparisonChecks: ["balance", "second-pass", "export-closing"],
  // The OFX file itself is saved when "saveTo" ends with its ending; the text is the same for all three.
  fileExtensions: [".ofx", ".qfx", ".qbo"],
  notAdvice: "Mathproven writes the file from the rows given and reads it back; whether a particular program accepts it is up to that program, and Mathproven is not affiliated with any bank or accounting software maker.",
  run({ files, values }) {
    const file = oneFile(files, "statementRows");
    const { result, recognised } = buildStatement(file, values, "Statement rows", balanceOptions(values), BK_AGENT_LAYOUTS["statement-to-ofx"]);
    const text = (name) => {
      const v = values[name];
      return v === void 0 || v === "" ? void 0 : v;
    };
    const intuBid = text("institutionId");
    const out = bkExportStatement(
      result.statement,
      { bankId: text("bankId"), accountId: text("accountId"), accountType: ACCOUNT_TYPES[values.accountType ?? "checking"], currency: text("currency"), ...intuBid ? { intuBid } : {} },
      { maxRows: wholeNumber(values.maxRows, "maxRows", "Most rows in one CSV file", 1e3), dateFormat: CSV_DATE_FORMATS[values.csvDateFormat ?? "month first"], columns: CSV_COLUMNS[values.csvColumns ?? "signed"] }
    );
    const s = result.statement;
    const base = `statement-${fileBase(file.name, "rows")}`;
    const parts = out.csv.files.length;
    const csvName = (index) => parts === 1 ? `${base}.csv` : `${base}-part-${index}-of-${parts}.csv`;
    const ofxName = `${base}.${values.fileEnding ?? "ofx"}`;
    const ids = bkFitIds(s.transactions);
    const partOf = [];
    for (const f of out.csv.files) for (let i = 0; i < f.count; i++) partOf.push(f.index);
    const ofxLines = out.ofx.split(/\r?\n/);
    if (ofxLines[ofxLines.length - 1] === "") ofxLines.pop();
    return {
      summary: `${recognised ? `${recognised} ` : ""}${plural(s.transactions.length, "transaction", "transactions")} from ${file.name}: opening balance ${formatUSD(s.openingBalance)}, total ${formatUSD(result.totals.net)}, closing balance ${formatUSD(s.closingBalance)} (the ledger balance in the OFX file). ${ofxName} holds ${plural(s.transactions.length, "transaction", "transactions")} with ${plural(new Set(ids).size, "different id", "different ids")}. The CSV splits into ${plural(parts, "file", "files")} of at most ${out.csv.maxRows} rows: ${out.csv.files.map((f) => `${plural(f.count, "row", "rows")} totaling ${formatUSD(f.sum)}`).join("; ")}. The OFX file's text is the "OFX file" table, one line per row; a "saveTo" path ending ${ofxName.slice(ofxName.lastIndexOf("."))} saves the file itself.`,
      tables: [
        { name: "Files", rows: [["File", "Transactions", "Total"], [ofxName, s.transactions.length, toDecimal(result.totals.net)], ...out.csv.files.map((f) => [csvName(f.index), f.count, toDecimal(f.sum)])] },
        { name: "Transactions", rows: [["Date", "Description", "Amount", "Transaction id (FITID)", "CSV file"], ...s.transactions.map((t, i) => [t.date, t.description, toDecimal(t.amount), ids[i] ?? "", partOf[i] ?? ""])] },
        { name: "OFX file", rows: [[ofxName], ...ofxLines.map((line) => [line])] },
        ...out.csv.files.map((f) => ({ name: parts === 1 ? "CSV file" : `CSV file ${f.index} of ${parts}`, rows: f.rows }))
      ],
      checks: [...result.checks, ...out.checks],
      file: { suggestedName: ofxName, bytes: new TextEncoder().encode(out.ofx) }
    };
  },
  examples: [
    {
      label: "The page's worked example: the March statement, opening $1,200.00, closing $3,953.33, row limit 4",
      args: { statementRows: "fixture:bookkeeping/bank-march.csv", openingBalance: "1200.00", closingBalance: "3953.33", maxRows: "4" },
      verified: true,
      contains: ["total $2,753.33", "closing balance $3,953.33", "6 different ids", "4 rows totaling $2,901.73", "2 rows totaling -$148.40", "20260302.001.250000", "20260303.001.N4827", "20260331.001.N1200", "| OFXHEADER:100 |"]
    },
    {
      label: "A row whose date cannot be read is not verified",
      args: { statementRows: "Date,Description,Amount\n03/02/2026,PAYROLL DEPOSIT,2500.00\n03/33/2026,HARDWARE STORE,-48.27\n", openingBalance: "1200.00", closingBalance: "3700.00" },
      verified: false,
      failedCheck: "rows-read"
    }
  ]
};
function balanceList(raw, name, count) {
  if (raw === void 0) return [];
  const items = String(raw).split(/[;\n]/).map((s) => s.trim());
  while (items.length > count && items[items.length - 1] === "") items.pop();
  if (items.length > count) throw new AgentInputError(`"${name}" has ${items.length} balances for ${plural(count, "statement", "statements")}. Give one per statement, in the order of the files, separated by semicolons.`);
  return items.map((s, i) => {
    if (s === "" || /^[-–—]$/.test(s)) return void 0;
    try {
      return parseAmount(s);
    } catch {
      throw new AgentInputError(`Balance ${i + 1} of "${name}" ("${s}") is not an amount in dollars and cents.`);
    }
  });
}
var statementMerge = {
  name: "bank_statement_merge",
  page: "bookkeeping/statement-batch-merge",
  section: "bookkeeping",
  kind: "tool",
  title: "Merge monthly bank statement exports into one ledger",
  description: "Merges two or more statement exports of one account (.csv or .xlsx, in any order) into one ledger in date order with a running balance and the statement each row came from. Each statement is read and balanced on its own; then each closing balance is checked against the next opening balance, overlapping periods are flagged, the first opening balance plus every transaction is checked against the last closing balance, and the merged count and total are re-added from the statements. A transaction with the same date, amount and description in two different statements is listed as a duplicate and kept. Balances come from each file's running balance column or are typed. Use it when someone wants several months of bank exports combined into one continuous ledger, or checked for a gap between months. Not for PDF statements, and not for combining different accounts.",
  question: "Can you merge my March, April and May bank exports into one ledger and check that the months connect?",
  inputs: [
    { name: "statements", kind: "files", label: "Statement files", description: `Two or more files of one account, in any order. Each: ${STATEMENT_FILE_DESCRIPTION}`, required: true },
    {
      name: "openingBalances",
      kind: "text",
      label: "Opening balances",
      description: `Optional. One per statement, in the order the files are given, separated by semicolons; leave a place blank (or write -) to take that opening balance from the file's running balance column. Example: "1,200.00; ; -".`,
      required: false
    },
    { name: "closingBalances", kind: "text", label: "Closing balances", description: "Optional. As the opening balances: one per statement in file order, separated by semicolons, blank or - for the running balance column.", required: false },
    { ...rowColumnsInput("Statement files", BANK_FILE), description: `${rowColumnsInput("Statement files", BANK_FILE).description} Applied to every file; each header named must be in every file.` },
    DATE_ORDER_INPUT,
    FLIP_SIGNS_INPUT
  ],
  limits: "site",
  // A merge needs two files, so a run with no key reads two, as the page does (Math.max(2, maxBatchFiles())).
  freeFilesPerRun: 2,
  notAdvice: "Mathproven joins and re-adds the rows given; duplicates are listed and kept, and nothing is removed or recorded for you.",
  run({ files, values }) {
    const list = files.statements ?? [];
    if (list.length < 2) throw new AgentInputError("Give at least two statement files to merge.");
    const openings = balanceList(values.openingBalances, "openingBalances", list.length);
    const closings = balanceList(values.closingBalances, "closingBalances", list.length);
    const used = /* @__PURE__ */ new Map();
    const names = list.map((f) => {
      const n = (used.get(f.name) ?? 0) + 1;
      used.set(f.name, n);
      return n === 1 ? f.name : `${f.name} (${n})`;
    });
    const recognised = [];
    const built = list.map((file, i) => {
      const opening = openings[i];
      const closing = closings[i];
      try {
        const b = buildStatement(file, values, `Statement file ${names[i]}`, { ...opening !== void 0 ? { openingBalance: opening } : {}, ...closing !== void 0 ? { closingBalance: closing } : {} }, BK_AGENT_LAYOUTS["statement-batch-merge"]);
        if (b.recognised) recognised.push(`${names[i]}: ${b.recognised}`);
        return b.result;
      } catch (err) {
        throw new AgentInputError(`${names[i]}: ${err instanceof Error ? err.message : "this file could not be read."}`);
      }
    });
    const r = bkMergeStatements(built.map((b, i) => ({ name: names[i] ?? `Statement ${i + 1}`, statement: b.statement })));
    const own = built.flatMap((b, i) => b.checks.filter((c) => !c.passed).map((c) => ({ ...c, id: `part-${i + 1}-${c.id}`, label: `${names[i]}: ${c.label}` })));
    const total = sum(r.merged.transactions.map((t) => t.amount));
    return {
      summary: `${plural(r.parts.length, "statement", "statements")} from ${r.merged.periodStart ?? ""} to ${r.merged.periodEnd ?? ""}, in this order: ${r.parts.map((p) => `${p.name} (${formatUSD(p.openingBalance)} to ${formatUSD(p.closingBalance)}, ${plural(p.count, "transaction", "transactions")})`).join("; ")}. The merged ledger opens at ${formatUSD(r.merged.openingBalance)}, has ${plural(r.merged.transactions.length, "transaction", "transactions")} totaling ${formatUSD(total)}, and closes at ${formatUSD(r.merged.closingBalance)}. ${r.duplicates.length === 0 ? "No transaction appears in more than one statement." : `${plural(r.duplicates.length, "transaction appears", "transactions appear")} in more than one statement; they are listed and kept.`}${recognised.length ? ` ${recognised.join(" ")}` : ""}`,
      tables: [
        { name: "Statements", rows: [["Statement", "From", "To", "Opening balance", "Transactions", "Total", "Closing balance"], ...r.parts.map((p) => [p.name, p.start, p.end, toDecimal(p.openingBalance), p.count, toDecimal(p.sum), toDecimal(p.closingBalance)])] },
        { name: "Duplicates", rows: [["Date", "Description", "Amount", "Appears in"], ...r.duplicates.map((d) => [d.date, d.description, toDecimal(d.amount), d.occurrences.map((o) => `${o.part} (transaction ${o.position})`).join("; ")])] },
        { name: "Ledger", rows: r.table }
      ],
      checks: [...own, ...r.checks]
    };
  },
  examples: [
    {
      label: "The page's worked example: March, April and May statements of one account, given out of order",
      args: { statements: ["fixture:bookkeeping/bank-may.csv", "fixture:bookkeeping/bank-march.csv", "fixture:bookkeeping/bank-april-layout-b.csv"] },
      verified: true,
      contains: ["opens at $1,200.00, has 14 transactions totaling $4,089.95, and closes at $5,289.95", "bank-march.csv ($1,200.00 to $3,953.33, 6 transactions)", "bank-april-layout-b.csv ($3,953.33 to $4,463.03, 5 transactions)", "bank-may.csv ($4,463.03 to $5,289.95, 3 transactions)", "9 checks run"]
    },
    {
      label: "March and May with April missing: the closing balance does not meet the next opening balance",
      args: { statements: ["fixture:bookkeeping/bank-march.csv", "fixture:bookkeeping/bank-may.csv"] },
      verified: false,
      failedCheck: "continuity-1"
    },
    {
      label: "A statement with a row that cannot be read makes the merge not verified",
      args: { statements: ["Date,Description,Amount,Balance\n03/02/2026,DEPOSIT,2500.00,3700.00\n03/05/2026,CHECK 1042,-8OO.00,2900.00\n", "fixture:bookkeeping/bank-may.csv"] },
      verified: false,
      failedCheck: "part-1-rows-read"
    }
  ]
};
var RECEIPT_ROLES = ["date", "description", "account", "amount"];
var RECEIPT_LABELS = { date: "Date", description: "Description", account: "Expense account", amount: "Amount" };
var RECEIPT_SYNONYMS = {
  account: ["expense account", "account", "gl account", "expense category", "category"],
  amount: ["amount", "receipt amount", "amt", "paid"],
  date: ["date", "receipt date", "paid on"],
  description: ["description", "memo", "details", "item", "note", "paid to", "payee", "vendor"]
};
var RECEIPT_COLUMNS = { roles: RECEIPT_ROLES, labels: RECEIPT_LABELS, required: ["account", "amount"], guess: (rows, at) => sheetGuessColumns(rows, RECEIPT_ROLES, RECEIPT_SYNONYMS, at) };
var DENOMINATION_NAMES = BK_PETTY_CASH_DENOMINATIONS.map((d) => {
  const label = sheetNormalizeHeader(d.label);
  const names = [label, sheetNormalizeHeader(d.label.replace(/\([^)]*\)/g, ""))];
  const dollars = /^\$(\d+) bills$/.exec(d.label)?.[1];
  const words = { "100": ["hundreds", "hundred dollar bills"], "50": ["fifties", "fifty dollar bills"], "20": ["twenties", "twenty dollar bills"], "10": ["tens", "ten dollar bills"], "5": ["fives", "five dollar bills"], "2": ["twos", "two dollar bills"], "1": ["ones", "one dollar bills"] };
  if (d.kind === "bill" && dollars) names.push(dollars, `${dollars} bill`, `${dollars} dollar bill`, `${dollars} dollar bills`, ...words[dollars] ?? []);
  const coins = {
    100: ["1 coin", "dollar coin", "dollar coins", "one dollar coins"],
    50: ["half dollar", "halves", "50c", "50 cents", "50 cent coins"],
    25: ["quarter", "25c", "25 cents", "25 cent coins"],
    10: ["dime", "10c", "10 cents", "10 cent coins"],
    5: ["nickel", "5c", "5 cents", "5 cent coins"],
    1: ["penny", "1c", "1 cent", "1 cent coins", "cents"]
  };
  if (d.kind === "coin") names.push(...coins[d.value] ?? []);
  return [...new Set(names.map(sheetNormalizeHeader))];
});
function cashCounts(raw) {
  const counts = BK_PETTY_CASH_DENOMINATIONS.map(() => 0);
  if (raw === void 0) return counts;
  const seen = /* @__PURE__ */ new Set();
  for (const part of String(raw).split(/[;\n]|,(?!\d{3}(?!\d))/)) {
    if (part.trim() === "") continue;
    const m = /^(.*?)[=:]\s*([\d,]+)\s*$/.exec(part.trim());
    if (!m) throw new AgentInputError(`"cashCount" is written as "<bill or coin> = <count>", separated by commas, for example "$20 bills = 7, quarters = 13": "${part.trim()}".`);
    const name = sheetNormalizeHeader(m[1] ?? "");
    const index = DENOMINATION_NAMES.findIndex((names) => names.includes(name));
    if (index < 0) throw new AgentInputError(`"${(m[1] ?? "").trim()}" in "cashCount" is not one of the bills or coins counted: ${BK_PETTY_CASH_DENOMINATIONS.map((d) => d.label).join(", ")}.`);
    if (seen.has(index)) throw new AgentInputError(`${BK_PETTY_CASH_DENOMINATIONS[index].label} is counted twice in "cashCount".`);
    seen.add(index);
    const digits = (m[2] ?? "").replace(/,/g, "");
    if (!/^\d{1,12}$/.test(digits)) throw new AgentInputError(`The count of ${BK_PETTY_CASH_DENOMINATIONS[index].label} in "cashCount" must be a whole number.`);
    counts[index] = Number(digits);
  }
  return counts;
}
function readReceipts(file, override, dateOrder) {
  if (!file) return { items: [], problems: [], leftOut: [], checks: [] };
  const mapping = mapColumns(file, RECEIPT_COLUMNS, override, "Receipts");
  assertDistinct(file, RECEIPT_COLUMNS, mapping, "Receipts", "columns");
  return readList(file, mapping, { what: "receipts", id: "receipts", prefix: false, amount: "amount", date: "date" }, (cell, fail) => {
    const amount = listAmount(cell("amount"), fail);
    if (amount < 0) fail(`the amount "${cell("amount")}" is negative; receipts are positive amounts`);
    if (cell("account") === "") fail("no expense account");
    return { date: listDate(cell("date"), dateOrder, fail), description: cell("description"), account: cell("account"), amount };
  });
}
var pettyCash = {
  name: "petty_cash_reconciliation",
  page: "bookkeeping/petty-cash-reconciliation",
  section: "bookkeeping",
  kind: "tool",
  title: "Petty cash reconciliation: count, receipts, over or short",
  description: "Proves a petty cash box against its fund: the bills and coins counted by denomination are multiplied out, the receipts paid out since the last replenishment are totalled by expense account, and cash plus receipts is compared with the fund to the cent, giving the amount over or short, the replenishment that brings the cash back up to the fund, and the journal entry lines (expense accounts and a shortage debited, the cash account credited) with debits equal to credits. Every figure is worked out a second time. Warnings: an over or short of any size, more cash than the fund, a receipt of zero, a receipt on the cash or over-and-short account. Use it when someone asks to reconcile, count or replenish a petty cash fund, or to write the replenishment entry. Not for choosing which expense account a receipt belongs in.",
  question: "Our $300 petty cash box was counted today and there are four receipts. Is it over or short, and what is the replenishment entry?",
  inputs: [
    { name: "fund", kind: "amount", label: "Petty cash fund", description: "The fixed amount the box holds in cash and receipts together.", required: true },
    {
      name: "cashCount",
      kind: "text",
      label: "Cash count",
      description: `How many of each bill and coin are in the box, as "<bill or coin> = <count>" separated by commas, for example "$20 bills = 7, $1 bills = 22, quarters = 13, pennies = 7". The bills and coins: ${BK_PETTY_CASH_DENOMINATIONS.map((d) => d.label).join(", ")}. One not named is zero; a roll of coins is counted as the coins inside it.`,
      required: false
    },
    {
      name: "receipts",
      kind: "file",
      label: "Receipts",
      description: "Optional. The receipts or vouchers paid out of the box since the last replenishment: a .csv or .xlsx file (a path, or the CSV text) with a header row and the columns Expense account and Amount (a positive number); Date and Description are read when present.",
      required: false
    },
    { name: "countDate", kind: "date", label: "Count date", description: "Optional. The day the box was counted.", required: false },
    { name: "name", kind: "text", label: "Fund or business name", description: "Optional. Printed on the summary.", required: false },
    { name: "cashAccount", kind: "text", label: "Replenishment paid from (account)", description: 'Optional. The account the replenishment is paid from, as named in the chart of accounts. Default "Cash".', required: false },
    { name: "overShortAccount", kind: "text", label: "Over or short account", description: 'Optional. The account an overage or a shortage goes to. Default "Cash over and short".', required: false },
    columnsInput("Receipts", RECEIPT_COLUMNS),
    DATE_ORDER_INPUT
  ],
  limits: "site",
  notAdvice: "Mathproven multiplies, adds and compares the counts, receipts and account names given; it says nothing about which account an expense belongs in.",
  run({ files, values }) {
    const counts = cashCounts(values.cashCount);
    const read = readReceipts(files.receipts?.[0], values.columns, dateOrderOf(values.dateOrder));
    const input = {
      countDate: values.countDate ?? "",
      fund: values.fund,
      denominations: BK_PETTY_CASH_DENOMINATIONS.map((d, i) => ({ ...d, count: counts[i] ?? 0 })),
      receipts: read.items,
      cashAccount: values.cashAccount || "Cash",
      overShortAccount: values.overShortAccount || "Cash over and short"
    };
    const r = bkPettyCash(input);
    const t = bkPettyCashTables(input, r, values.name ?? "");
    const os = r.overShort;
    return {
      summary: `${os === 0 ? "Exact: cash plus receipts equals the fund." : `${bkOverShortLabel(os)} ${formatUSD(Math.abs(os))}: cash plus receipts is ${formatUSD(r.accountedFor)} against a fund of ${formatUSD(input.fund)}.`} Cash counted ${formatUSD(r.cashCounted)} (bills ${formatUSD(r.billsTotal)}, coins ${formatUSD(r.coinsTotal)}); receipts ${formatUSD(r.receiptsTotal)} on ${plural(input.receipts.length, "receipt", "receipts")} in ${plural(r.accounts.length, "account", "accounts")}. Replenishment (fund − cash counted) ${formatUSD(r.replenishment)}. The journal entry has ${plural(r.journal.length, "line", "lines")}, debits ${formatUSD(r.debitsTotal)} and credits ${formatUSD(r.creditsTotal)}.`,
      tables: [
        { name: "Summary", rows: t.summary },
        { name: "Journal entry", rows: t.journal },
        { name: "By account", rows: t.accounts },
        { name: "Cash count", rows: t.count },
        { name: "Receipts", rows: t.receipts }
      ],
      checks: [...r.checks, ...files.receipts?.[0] ? [...sheetRowChecks(read.problems, read.leftOut), ...read.checks] : []]
    };
  },
  examples: [
    {
      label: "The page's worked example: a $300.00 fund at Example Print Shop, counted April 30, 2026, with four receipts",
      args: {
        fund: "300.00",
        cashCount: "$20 bills = 7, $10 bills = 4, $5 bills = 3, $1 bills = 22, quarters = 13, dimes = 6, nickels = 4, pennies = 7",
        receipts: "agents-fixture:bookkeeping/petty-cash-receipts.csv",
        countDate: "2026-04-30",
        name: "Example Print Shop"
      },
      verified: true,
      contains: ["Short $0.85: cash plus receipts is $299.15 against a fund of $300.00", "Cash counted $221.12 (bills $217.00, coins $4.12)", "receipts $78.03", "Replenishment (fund − cash counted) $78.88", "| Office supplies | 53.63 |", "| Cash over and short | 0.85 |", "| Cash |  | 78.88 |", "| Total | 78.88 | 78.88 |"]
    },
    {
      label: "The page's what-if: one more $1 bill, so the box is over $0.15",
      args: { fund: "300.00", cashCount: "$20 = 7; $10 = 4; $5 = 3; ones = 23; quarters = 13; dimes = 6; nickels = 4; pennies = 7", receipts: "agents-fixture:bookkeeping/petty-cash-receipts.csv" },
      verified: true,
      contains: ["Over $0.15", "Cash counted $222.12", "Replenishment (fund − cash counted) $77.88", "| Cash over and short |  | 0.15 |"]
    },
    {
      label: "A receipt whose amount cannot be read is not verified",
      args: { fund: "100.00", cashCount: "$20 bills = 4", receipts: "Expense account,Amount\nPostage,12.00\nOffice supplies,8.OO\n" },
      verified: false,
      failedCheck: "rows-read"
    }
  ]
};
function readRowsFile(file, which, values) {
  if (!file) return null;
  const dateOrder = dateOrderOf(values[`${which}DateOrder`] ?? values.dateOrder);
  const flip = values[`${which}FlipSigns`] === true;
  const override = values[`${which}Columns`];
  const mapping = which === "book" ? rowFileMapping(file, BOOK_ROWS_FILE, override, "Book rows", "bookColumns", dateOrder, flip) : rowFileMapping(file, STATEMENT_ROWS_FILE, override, "Statement rows", "statementColumns", dateOrder, flip);
  const read = bkReadStatementRows(file.rows, mapping);
  return { rows: read.transactions.map((t) => ({ rowNumber: t.rowNumber, date: t.date, description: t.description, amount: t.amount })), problems: read.problems, leftOut: bkLeftOutRows(file.rows, mapping.headerRow, read) };
}
var reconciliationDifference = {
  name: "reconciliation_difference_finder",
  page: "bookkeeping/reconciliation-difference-finder",
  section: "bookkeeping",
  kind: "tool",
  title: "Find the rows that make a bank reconciliation not balance",
  description: `For a bank reconciliation that does not balance, works out the difference (adjusted bank minus adjusted book balance) and lists every row that, corrected one way, makes it $0.00: two neighbouring digits swapped, an entry equal to the difference, a doubled entry, or a sign or side reversed (half the difference). It searches the two balances, the four lists and, when given, the cash account's book rows and the bank statement rows for the period; a row matched on the other side is never named. Each candidate is applied and recomputed to $0.00, a second search made another way must find the same ones, and outstanding items more than ${BK_REC_DIFF_OLD_DAYS} days old are listed with a warning. Use it when someone says a bank reconciliation is off by an amount and asks where the difference comes from. Not for deciding which entry belongs in the books.`,
  question: "My bank reconciliation is off by $27.00. Here is the reconciliation with the ledger rows and the bank rows: which entry could cause it?",
  inputs: [
    ...reconciliationInputs(false),
    { name: "bookRows", kind: "file", label: "Book rows for the period", description: `Optional. The cash account's rows from the books (a ledger or check register export) for the period. ${STATEMENT_FILE_DESCRIPTION} In a ledger export a Debit column is money in and a Credit column money out.`, required: false },
    { name: "statementRows", kind: "file", label: "Bank statement rows for the period", description: `Optional. The bank's export for the same period. ${STATEMENT_FILE_DESCRIPTION}`, required: false },
    rowColumnsInput("Book rows", BOOK_ROWS_FILE, "bookColumns", true),
    rowColumnsInput("Statement rows", STATEMENT_ROWS_FILE, "statementColumns"),
    dateOrderInput("dateOrder", "a date in the lists (and in the two files, unless each is given its own)"),
    dateOrderInput("bookDateOrder", "a date in the book rows"),
    flipSignsInput("bookFlipSigns", "the single amount column of the book rows"),
    dateOrderInput("statementDateOrder", "a date in the statement rows"),
    flipSignsInput("statementFlipSigns", "the single amount column of the statement rows")
  ],
  limits: "site",
  // Totals written by hand on a filled-in workbook, compared with the calculation.
  comparisonChecks: WRITTEN_CHECKS,
  notAdvice: "Mathproven says what the numbers show: a candidate is a row that, corrected one way, makes the arithmetic balance, and it makes no statement about which entry belongs in the books.",
  run(args) {
    const { files, values } = args;
    const read = readReconciliation(args);
    const book = readRowsFile(files.bookRows?.[0], "book", values);
    const stmt = readRowsFile(files.statementRows?.[0], "statement", values);
    const input = { ...read.input, ...book ? { bookRows: book.rows } : {}, ...stmt ? { statementRows: stmt.rows } : {} };
    const r = bkFindRecDifference(input);
    const t = bkRecDiffTables(input, r);
    const d = formatUSD(r.difference);
    const facts = r.difference === 0 ? `The two adjusted balances are equal: the difference is ${d}, so there is nothing to find.` : `${r.ninth !== null ? `${d} is 9 × ${formatUSD(r.ninth)}: two swapped digits can make a difference like this.` : `${d} does not divide by 9, so no pair of swapped digits makes it.`} ${r.half !== null ? `Half the difference is ${formatUSD(r.half)}: a row of that size with its sign reversed would make it.` : `${d} is an odd number of cents, so no single row with its sign reversed makes it.`} ${r.candidates.length === 0 ? `No single row, corrected in one of the four ways, makes the difference $0.00; it may come from more than one row, or from a row not in the lists or files given.` : r.candidates.length === 1 ? "1 candidate, recomputed to a difference of $0.00." : `${r.candidates.length} candidates, each recomputed to a difference of $0.00; more than one can fit the arithmetic.`}`;
    const listRows = input.outstandingChecks.length + input.depositsInTransit.length + input.bankCorrections.length + input.bookAdjustments.length;
    const old = (input.statementDate ?? "") === "" ? `No statement date was given, so outstanding items more than ${BK_REC_DIFF_OLD_DAYS} days old were not looked for.` : r.old.length === 0 ? `No outstanding check or deposit in transit is dated more than ${BK_REC_DIFF_OLD_DAYS} days before the statement date.` : `${plural(r.old.length, "outstanding item is", "outstanding items are")} dated more than ${BK_REC_DIFF_OLD_DAYS} days before the statement date, listed as items to look at, not as candidates.`;
    return {
      summary: `Adjusted bank balance ${formatUSD(r.adjustedBankBalance)}, adjusted book balance ${formatUSD(r.adjustedBookBalance)}: adjusted bank − adjusted book is ${d}. ${facts} ${old} Searched: the two balances, ${plural(listRows, "list row", "list rows")}, ${book ? plural(book.rows.length, "book row", "book rows") : "no book rows"} and ${stmt ? plural(stmt.rows.length, "statement row", "statement rows") : "no statement rows"}.`,
      tables: [
        { name: "Reconciliation", rows: t.reconciliation },
        { name: "Candidates", rows: t.candidates },
        { name: `Outstanding for more than ${BK_REC_DIFF_OLD_DAYS} days`, rows: t.old }
      ],
      checks: [
        // How the reconciliation was given: the list rows read, and any totals written by hand on a workbook.
        ...recSourceChecks(read, bkBankRec(input)),
        ...r.checks,
        ...book ? bkRecDiffFileChecks("book", book.problems, book.leftOut) : [],
        ...stmt ? bkRecDiffFileChecks("statement", stmt.problems, stmt.leftOut) : []
      ]
    };
  },
  examples: [
    {
      label: "The page's worked example: Example Supply Co., April 30, 2026, off by $27.00, with the eight book rows and seven statement rows",
      args: {
        statementBalance: "9,846.20",
        bookBalance: "10,360.05",
        statementDate: "2026-04-30",
        outstandingChecks: "agents-fixture:bookkeeping/rec-difference-outstanding-checks.csv",
        depositsInTransit: "Date,Description,Amount\n2026-04-30,Counter sales deposit,1180.00",
        adjustments: "Side,Add or subtract,Description,Amount\nBook,Add,Interest earned,2.15\nBook,Subtract,Monthly service fee,12.00",
        bookRows: "agents-fixture:bookkeeping/rec-difference-book-rows.csv",
        statementRows: "agents-fixture:bookkeeping/rec-difference-statement-rows.csv"
      },
      verified: true,
      contains: ["adjusted bank − adjusted book is $27.00", "$27.00 is 9 × $3.00", "Half the difference is $13.50", "1 candidate,", "| Two digits swapped | Book row 3 | 2026-04-06 | Check 3102 Example Office Supply | -152.00 | 5 and 2 | -125.00 | Statement row 3 | 0.00 |", "| 2026-01-15 |", "| 105 |"]
    },
    {
      label: "A book row whose amount cannot be read is not verified",
      args: {
        statementBalance: "9846.20",
        bookBalance: "10360.05",
        bookRows: "Date,Description,Debit,Credit\n04/02/2026,Counter sales deposit,2450.00,\n04/06/2026,Check 3102,,15.2.00\n"
      },
      verified: false,
      failedCheck: "book-rows-read"
    }
  ]
};
var CARD_ROLES = ["date", "description", "amount", "charges", "payments", "balance"];
var CARD_PART = { date: "date", description: "description", amount: "amount", charges: "debit", payments: "credit", balance: "balance" };
function cardFile(labels, which) {
  const roles = which === "statement" ? [...CARD_ROLES, "direction"] : CARD_ROLES;
  const part = (r) => r === "direction" ? "direction" : CARD_PART[r];
  return {
    columns: {
      roles,
      labels: Object.fromEntries(roles.map((r) => [r, r === "direction" ? BK_DIRECTION_LABEL : labels[CARD_PART[r]]])),
      required: ["date"],
      guess: (rows, at) => {
        const g = bkCardRecGuessColumns(which, rows, at);
        return { headerRow: g.headerRow, columns: Object.fromEntries(roles.map((r) => [r, r === "direction" ? which === "statement" ? g.direction ?? -1 : -1 : g.columns[CARD_PART[r]]])) };
      }
    },
    toStatement: Object.fromEntries(roles.map((r) => [r, part(r)]))
  };
}
var CARD_STATEMENT_FILE = cardFile(BK_CARD_REC_STATEMENT_LABELS, "statement");
var CARD_LEDGER_FILE = cardFile(BK_CARD_REC_LEDGER_LABELS, "ledger");
var CARD_FILE_DESCRIPTION = "A .csv or .xlsx file (a path, or the CSV text itself) with a header row, then one row per transaction: a date, and either one signed amount column (charges positive) or a charges column and a payments column; a description is read when present. Rows already in a file, not a PDF or a scan.";
function readCardFile(file, which, values) {
  const dateOrder = dateOrderOf(values[`${which}DateOrder`] ?? values.dateOrder);
  const flip = values[`${which}FlipSigns`] === true;
  const override = values[`${which}Columns`];
  const hand = () => rowFileMapping(file, which === "ledger" ? CARD_LEDGER_FILE : CARD_STATEMENT_FILE, override, which === "ledger" ? "Ledger rows" : "Statement rows", `${which}Columns`, dateOrder, flip);
  const { match, mapping, line } = which === "statement" ? layoutRead(file, "card", override !== void 0 || values.statementFlipSigns === true, hand, BK_AGENT_LAYOUTS["credit-card-reconciliation"], values.statementDateOrder ?? values.dateOrder, values.statementFlipSigns === void 0 ? void 0 : values.statementFlipSigns === true) : { match: null, mapping: hand(), line: "" };
  const read = bkReadStatementRows(file.rows, mapping, "card");
  return {
    rows: read.transactions.map((t) => ({ rowNumber: t.rowNumber, date: t.date, description: t.description, amount: t.amount })),
    problems: read.problems,
    leftOut: bkLeftOutRows(file.rows, mapping.headerRow, read),
    layoutChecks: match ? bkLayoutChecks(match, file.rows, read, "card") : [],
    recognised: line ? `Statement rows: ${line}` : ""
  };
}
var CARRIED_SYNONYMS = {
  side: ["side", "where", "ledger or statement"],
  date: ["date"],
  description: ["description", "memo", "note", "details"],
  amount: ["amount"]
};
var CARRIED_SIDES = /* @__PURE__ */ new Map([["ledger", "ledger"], ["book", "ledger"], ["books", "ledger"], ["statement", "statement"], ["card", "statement"]]);
function readCarried(file, order) {
  if (!file) return { items: [], problems: [], leftOut: [], checks: [] };
  const mapping = listMapping(file, "carried items", ["side", "date", "description", "amount"], CARRIED_SYNONYMS, ["side", "date", "amount"], "Side, Date, Description, Amount");
  return readList(file, mapping, { what: "carried items", id: "carried", prefix: true, amount: "amount", date: "date" }, (cell, fail) => {
    const side = CARRIED_SIDES.get(cell("side").toLowerCase());
    if (cell("side") === "") fail("no side (Ledger or Statement)");
    else if (!side) fail(`the side "${cell("side")}" is not Ledger or Statement`);
    if (cell("date") === "") fail("no date");
    const date = listDate(cell("date"), order, fail);
    let amount = 0;
    try {
      amount = bkMoneyCell(cell("amount"), "card") ?? 0;
    } catch {
      fail(`the amount "${cell("amount")}" could not be read`);
    }
    return { side: side ?? "ledger", date, description: cell("description"), amount };
  });
}
function cardFileChecks(which, problems, leftOut) {
  return bkRecDiffFileChecks(which === "ledger" ? "book" : "statement", problems, leftOut).map((c) => ({ ...c, id: c.id.replace(/^book-/, "ledger-"), label: c.label.replace(/the (book|statement) rows file/, `the ${which} rows file`) }));
}
var cardReconciliation = {
  name: "credit_card_reconciliation",
  page: "bookkeeping/credit-card-reconciliation",
  section: "bookkeeping",
  kind: "tool",
  title: "Reconcile a credit card statement with the card account in the ledger",
  description: `Pairs each row of a business credit card statement with a row of the card account in the ledger: the same amount, dated no more than a window of days apart (${BK_CARD_REC_DEFAULT_WINDOW} unless given, up to ${BK_CARD_REC_MAX_WINDOW}), closest dates first. Charges raise the balance owed on both sides. Items unpaired at the last reconciliation can be carried in. It lists the statement items not in the ledger and the ledger items not on the statement, and ties the adjusted statement and adjusted ledger balances to the cent, the difference worked out again from the opening balances; each side must roll from its opening to its closing balance. Use it when someone asks to reconcile a business card statement with the books, or why the card account does not match the statement. Not for bank accounts, or for deciding which entry belongs in the books.`,
  question: "Can you reconcile our business credit card statement for October with the card account in our ledger? Here are both exports and the balances.",
  inputs: [
    { name: "statementOpening", kind: "amount", label: "Statement previous balance", description: "The previous (opening) balance on the card statement. A balance owed is positive, a credit balance negative.", required: true },
    { name: "statementClosing", kind: "amount", label: "Statement new balance", description: "The new (closing) balance on the card statement.", required: true },
    { name: "ledgerOpening", kind: "amount", label: "Ledger opening balance", description: "The balance of the card account in the ledger at the start of the period (a balance owed positive).", required: true },
    { name: "ledgerClosing", kind: "amount", label: "Ledger closing balance", description: "The balance of the card account in the ledger on the statement closing date.", required: true },
    { name: "statementDate", kind: "date", label: "Statement closing date", description: "Optional. Rows dated after it are pointed out with a warning.", required: false },
    { name: "windowDays", kind: "number", label: "Days allowed between the two dates", description: `Optional. A whole number from 0 to ${BK_CARD_REC_MAX_WINDOW}. Default ${BK_CARD_REC_DEFAULT_WINDOW}.`, required: false },
    { name: "statementRows", kind: "file", label: "Card statement rows", description: `The card issuer's export for the statement period. ${CARD_FILE_DESCRIPTION}`, required: true },
    { name: "ledgerRows", kind: "file", label: "Ledger rows of the card account", description: `The card account's rows from the books for the same period. ${CARD_FILE_DESCRIPTION} In a ledger export of the card account a column headed Credit is charges and one headed Debit is payments.`, required: true },
    {
      name: "carried",
      kind: "file",
      label: "Items carried from the last reconciliation",
      description: "Optional. Items unpaired at the last reconciliation: a file or CSV text with the columns Side, Date, Amount and, when wanted, Description. Side is Ledger for an item in the books not yet on a statement (a payment recorded before the last closing date), Statement for a charge on the last statement not yet in the books. Amounts are signed, charges positive.",
      required: false
    },
    rowColumnsInput("Statement rows", CARD_STATEMENT_FILE, "statementColumns"),
    rowColumnsInput("Ledger rows", CARD_LEDGER_FILE, "ledgerColumns"),
    dateOrderInput("dateOrder", "a date in the files and the carried items (unless each file is given its own)"),
    dateOrderInput("statementDateOrder", "a date in the statement rows"),
    { ...flipSignsInput("statementFlipSigns"), label: "Charges written as negative", description: "Optional. true when the single amount column of the statement rows writes charges as negative numbers: its signs are turned round. A cell ending CR or DR keeps its own meaning. Default false." },
    dateOrderInput("ledgerDateOrder", "a date in the ledger rows"),
    { ...flipSignsInput("ledgerFlipSigns"), label: "Charges written as negative", description: "Optional. true when the single amount column of the ledger rows writes charges as negative numbers: its signs are turned round. Default false." }
  ],
  limits: "site",
  notAdvice: "Mathproven says what the numbers show: a pair is two rows of the same amount dated close together, and it makes no statement about which entry belongs in the books.",
  run({ files, values }) {
    const stmt = readCardFile(oneFile(files, "statementRows"), "statement", values);
    const ledger = readCardFile(oneFile(files, "ledgerRows"), "ledger", values);
    const carried = readCarried(files.carried?.[0], dateOrderOf(values.dateOrder));
    const windowDays = wholeNumber(values.windowDays, "windowDays", "days allowed between the two dates", BK_CARD_REC_DEFAULT_WINDOW);
    if (windowDays > BK_CARD_REC_MAX_WINDOW) throw new AgentInputError(`"windowDays" must be a whole number from 0 to ${BK_CARD_REC_MAX_WINDOW}.`);
    const input = {
      statementDate: values.statementDate ?? "",
      statementOpening: values.statementOpening,
      statementClosing: values.statementClosing,
      ledgerOpening: values.ledgerOpening,
      ledgerClosing: values.ledgerClosing,
      statementRows: stmt.rows,
      ledgerRows: ledger.rows,
      carried: carried.items,
      windowDays
    };
    const r = bkCardRec(input);
    const t = bkCardRecTables(input, r);
    const verified = [...r.checks, ...stmt.layoutChecks].every((c) => c.passed || c.severity !== "error") && [stmt, ledger].every((f) => f.problems.length === 0) && carried.problems.length === 0;
    const state = !verified ? `not verified (an error-level check failed): adjusted statement ${formatUSD(r.adjustedStatement)}, adjusted ledger ${formatUSD(r.adjustedLedger)}` : r.difference === 0 ? `both are ${formatUSD(r.adjustedStatement)}: the card reconciles` : `adjusted statement ${formatUSD(r.adjustedStatement)}, adjusted ledger ${formatUSD(r.adjustedLedger)}: they differ by ${formatUSD(r.difference)}`;
    const first = r.nearMisses[0];
    const near = first ? ` ${plural(r.nearMisses.length, "unpaired row has", "unpaired rows have")} a partner of the same amount further apart than ${windowDays} days (first: statement ${bkCardRecItemLabel(input, "statement", first.statement)} and ledger ${bkCardRecItemLabel(input, "ledger", first.ledger)}).` : "";
    return {
      summary: `Adjusted statement balance and adjusted ledger balance: ${state}. ${plural(r.pairs.length, "pair", "pairs")} matched within ${plural(windowDays, "day", "days")}; ${plural(r.statementOnly.length, "statement item", "statement items")} not in the ledger (${formatUSD(r.statementOnlyTotal)}) and ${plural(r.ledgerOnly.length, "ledger item", "ledger items")} not on the statement (${formatUSD(r.ledgerOnlyTotal)}).${near} Read: ${plural(stmt.rows.length, "statement row", "statement rows")}, ${plural(ledger.rows.length, "ledger row", "ledger rows")}, ${plural(carried.items.length, "carried item", "carried items")}.${stmt.recognised ? ` ${stmt.recognised}` : ""}`,
      tables: [
        { name: "Reconciliation", rows: t.reconciliation },
        { name: "On the statement, not in the ledger", rows: t.statementOnly },
        { name: "In the ledger, not on the statement", rows: t.ledgerOnly },
        { name: "Paired", rows: t.paired }
      ],
      checks: [
        ...r.checks,
        ...stmt.layoutChecks,
        ...cardFileChecks("statement", stmt.problems, stmt.leftOut),
        ...cardFileChecks("ledger", ledger.problems, ledger.leftOut),
        ...files.carried?.[0] ? [...sheetRowChecks(carried.problems, carried.leftOut), ...carried.checks] : []
      ]
    };
  },
  examples: [
    {
      label: "The page's worked example: Example Design Studio's card, statement closing October 31, 2026, with the September payment carried",
      args: {
        statementOpening: "1,245.30",
        statementClosing: "736.74",
        ledgerOpening: "0.00",
        ledgerClosing: "491.74",
        statementDate: "2026-10-31",
        statementRows: "agents-fixture:bookkeeping/card-rec-statement-rows.csv",
        ledgerRows: "agents-fixture:bookkeeping/card-rec-ledger-rows.csv",
        carried: "Side,Date,Description,Amount\nLedger,09/29/2026,Payment to card,-1245.30"
      },
      verified: true,
      contains: ["both are $586.74: the card reconciles", "6 pairs matched within 5 days", "1 statement item not in the ledger ($95.00)", "2 ledger items not on the statement (-$150.00)", "| Annual card fee | 95.00 |", "| Payment to card | -500.00 |", "| Adjusted ledger balance | 586.74 |"]
    },
    {
      label: "A Chase credit card export (charges written negative) is recognised, read with its own sign rule, and reconciles",
      args: {
        statementOpening: "500.00",
        statementClosing: "86.40",
        ledgerOpening: "500.00",
        ledgerClosing: "86.40",
        statementRows: "Transaction Date,Post Date,Description,Category,Type,Amount,Memo\n10/09/2026,10/10/2026,Payment Thank You-Mobile,,Payment,500.00,\n10/04/2026,10/05/2026,EXAMPLE OFFICE SUPPLY,Shopping,Sale,-86.40,\n",
        ledgerRows: "Date,Description,Debit,Credit\n10/04/2026,Office supplies,,86.40\n10/09/2026,Payment to card,500.00,\n"
      },
      verified: true,
      contains: ["Statement rows: Recognised: Chase credit card export, read with its own columns and sign rule.", "both are $86.40: the card reconciles", "2 pairs matched within 5 days"]
    },
    {
      label: "A recognised card export written day first is read with the statement date order given",
      args: {
        statementOpening: "500.00",
        statementClosing: "86.40",
        ledgerOpening: "500.00",
        ledgerClosing: "86.40",
        statementDateOrder: "day first",
        statementRows: "Transaction Date,Post Date,Description,Category,Type,Amount,Memo\n19/10/2026,20/10/2026,Payment Thank You-Mobile,,Payment,500.00,\n14/10/2026,15/10/2026,EXAMPLE OFFICE SUPPLY,Shopping,Sale,-86.40,\n",
        ledgerRows: "Date,Description,Debit,Credit\n10/14/2026,Office supplies,,86.40\n10/19/2026,Payment to card,500.00,\n"
      },
      verified: true,
      contains: ["Statement rows: Recognised: Chase credit card export", "both are $86.40: the card reconciles", "2 pairs matched within 5 days"]
    },
    {
      label: "The same Chase card export with its signs turned round by the caller fails the layout’s own Type check",
      args: {
        statementOpening: "500.00",
        statementClosing: "86.40",
        ledgerOpening: "500.00",
        ledgerClosing: "86.40",
        statementFlipSigns: false,
        statementRows: "Transaction Date,Post Date,Description,Category,Type,Amount,Memo\n10/09/2026,10/10/2026,Payment Thank You-Mobile,,Payment,500.00,\n10/04/2026,10/05/2026,EXAMPLE OFFICE SUPPLY,Shopping,Sale,-86.40,\n",
        ledgerRows: "Date,Description,Debit,Credit\n10/04/2026,Office supplies,,86.40\n10/09/2026,Payment to card,500.00,\n"
      },
      verified: false,
      failedCheck: "layout-type-sign"
    },
    {
      label: "A ledger row whose amount cannot be read is not verified",
      args: {
        statementOpening: "0",
        statementClosing: "86.40",
        ledgerOpening: "0",
        ledgerClosing: "86.40",
        statementRows: "Posted Date,Description,Debit,Credit\n10/05/2026,Example Office Supply,86.40,\n",
        ledgerRows: "Date,Description,Debit,Credit\n10/04/2026,Office supplies,,86.4O\n"
      },
      verified: false,
      failedCheck: "ledger-rows-read"
    }
  ]
};
var ESCHEAT_COLUMNS = { roles: BK_ESCHEAT_ROLES, labels: BK_ESCHEAT_LABELS, required: BK_ESCHEAT_REQUIRED, guess: (rows, at) => bkEscheatGuessColumns(rows, at) };
var escheatList = {
  name: "uncashed_check_escheat_list",
  page: "bookkeeping/uncashed-check-escheat-list",
  section: "bookkeeping",
  kind: "tool",
  title: "Uncashed checks by state and dormancy end date",
  description: "Gives every check on an outstanding-check list (.csv or .xlsx with payee state, issue date, amount and a vendor or payroll type; check number and payee when present) the date its payee state's uncashed check dormancy period runs to, from the same sourced state table as the dormancy periods page, and groups the checks by state with counts and totals split into periods ended by the as-of date and still ahead. Each end date passes the table calculator's own second-way counts, the list total is added a second way and tied to the reconciliation's outstanding-check total when given and to the file's own total line, and a state with no row in the table gets no date, never a guess. A row that cannot be read fails the result. Use it when someone asks which uncashed or stale checks have passed their dormancy period, or wants outstanding checks sorted by state for unclaimed property work. Not for due diligence letters, and not for deciding what to report or remit.",
  question: "Which of these outstanding checks have passed their state dormancy period as of October 31, 2026?",
  inputs: [
    {
      name: "checkList",
      kind: "file",
      label: "Outstanding-check list",
      description: "A .csv or .xlsx file (a path, or the CSV text) with a header row, then one row per check: payee state (a two-letter code or a full name), issue date and amount are needed, and the type (Vendor or Payroll; AP, accounts payable, wages and PR are read too); check number and payee are read when present. A line reading Total with no issue date is read as the file's own total line.",
      required: true
    },
    { name: "asOf", kind: "date", label: "As-of date", description: "Optional. The day the end dates are counted from, such as the reconciliation's statement date. Without it, the day of the run.", required: false },
    { name: "statedTotal", kind: "amount", label: "Outstanding-check total on the reconciliation", description: "Optional. The list is tied to it; without it the list is tied to its own rows only, with a warning.", required: false },
    { name: "typeWhenBlank", kind: "choice", label: "Type of a check with none written", description: 'Optional. "vendor" or "payroll": the type of every check with no type written, or of the whole list when it has no type column. Without it, such a row is listed as a row that could not be read.', required: false, choices: ["vendor", "payroll"] },
    { name: "negativeAmounts", kind: "boolean", label: "Checks written as negative amounts", description: "Optional. true when the list writes each check as a negative number (money out of the account). Default false.", required: false },
    columnsInput("Outstanding-check list", ESCHEAT_COLUMNS),
    DATE_ORDER_INPUT
  ],
  limits: "site",
  // The list tied to the outstanding-check total the person typed from the reconciliation.
  comparisonChecks: ["ties-stated-total"],
  notAdvice: "Mathproven adds a state table row's years to each issue date and adds up the amounts; it does no due diligence and makes no statement about what to report, remit or send. Rules change; this is general information, not legal advice.",
  run({ files, values, now }) {
    const file = oneFile(files, "checkList");
    const mapping = mapColumns(file, ESCHEAT_COLUMNS, values.columns, "Outstanding-check list");
    assertDistinct(file, ESCHEAT_COLUMNS, mapping, "Outstanding-check list", "columns");
    const { headerRow, columns } = mapping;
    const kindWhenBlank = values.typeWhenBlank ?? null;
    if (columns.kind < 0 && kindWhenBlank === null) {
      throw new AgentInputError(`The outstanding-check list (${file.name}) has no type column. Its headers are: ${headerText(file, headerRow)}. Name it with "columns" ("Type = <header>"), or give "typeWhenBlank" (vendor or payroll) for every check in the list.`);
    }
    const read = bkReadOutstandingChecks(file.rows, { headerRow, columns }, { dateOrder: dateOrderOf(values.dateOrder), signs: values.negativeAmounts === true ? "negative" : "positive", kindWhenBlank });
    const asOf = values.asOf ?? localDay(now);
    const statedTotal = values.statedTotal;
    const r = bkEscheatList({ checks: read.checks, asOf, ...statedTotal !== void 0 ? { statedTotal } : {}, ...read.fileTotal !== void 0 ? { fileTotal: read.fileTotal } : {} });
    const dated = r.groups.filter((g) => g.status === "dated");
    const undated = r.groups.filter((g) => g.status !== "dated");
    const add = (list, pick) => list.reduce((s, g) => s + pick(g), 0);
    const checksWord = (n) => plural(n, "check", "checks");
    return {
      summary: `${checksWord(r.count)}, ${formatUSD(r.total)}, as of ${r.asOf}. ${plural(dated.length, "payee state has", "payee states have")} a row in the table: ${checksWord(add(dated, (g) => g.endedCount))}, ${formatUSD(add(dated, (g) => g.endedTotal))}, with periods ended by the as-of date, and ${checksWord(add(dated, (g) => g.aheadCount))}, ${formatUSD(add(dated, (g) => g.aheadTotal))}, still ahead. ${undated.length === 0 ? "Every payee state has a row." : `No row in the table, so no date given: ${checksWord(add(undated, (g) => g.count))}, ${formatUSD(add(undated, (g) => g.total))} (${undated.map((g) => g.name).join(", ")}).`} Each end date is the issue date plus the years in the uncashed check dormancy table's row for the payee state and type (rows read ${DORMANCY_TABLE.checkedOn} and before); a February 29 check ends on February 28 in a year without one. The law counts from when the property became payable and has its own conditions, which are not applied here.`,
      tables: [
        { name: "By payee state", rows: bkEscheatGroupsTable(r) },
        { name: "Every check", rows: bkEscheatLinesTable(r) }
      ],
      checks: [...r.checks, ...sheetRowChecks(read.problems, read.leftOut)]
    };
  },
  examples: [
    {
      label: "The page's worked example: Example Supply Co.'s seven outstanding checks as of October 31, 2026, tied to the $5,892.50 total",
      args: { checkList: "fixture:bookkeeping/outstanding-checks-escheat.csv", asOf: "2026-10-31", statedTotal: "5,892.50" },
      verified: true,
      contains: ["7 checks, $5,892.50, as of 2026-10-31", "2676.75", "1696.75", "2790.25", "2028-06-30", "2029-02-28", "2 checks, $425.50"]
    },
    {
      label: "A check whose amount cannot be read is not verified",
      args: { checkList: "Check No,Issue Date,Payee State,Type,Amount\n3021,05/12/2023,AL,Vendor,412.60\n3022,06/30/2025,AL,Payroll,1284.1S\n", asOf: "2026-10-31" },
      verified: false,
      failedCheck: "rows-read"
    }
  ]
};
var EXPORT_ORDER_INPUT = {
  name: "order",
  kind: "choice",
  label: "Row order in the file",
  description: 'Optional. "auto" (the default) works it out from the running balance when the file has one, else from the dates; "oldest first" keeps the rows as written; "newest first" reverses them.',
  required: false,
  choices: ["auto", "oldest first", "newest first"]
};
function bankExportInputs(spec, fileDescription, balances) {
  return [
    { name: "exportRows", kind: "file", label: `The ${spec.page.bank} export`, description: fileDescription, required: true },
    { name: "openingBalance", kind: "amount", label: "Opening balance", description: balances.opening, required: balances.required },
    { name: "closingBalance", kind: "amount", label: "Closing balance", description: balances.closing, required: balances.required },
    EXPORT_ORDER_INPUT,
    ...spec.kind ? [{ name: "kind", kind: "choice", label: "Account", description: spec.kind, required: false, choices: ["bank", "card"] }] : [],
    { name: "accountId", kind: "text", label: "Account id", description: "Optional. 1 to 22 letters, digits or hyphens, written in the OFX file; the last four digits are enough. Default 0000.", required: false },
    ...spec.bankForm ? [
      { name: "bankId", kind: "text", label: "Bank routing number", description: "Optional. 1 to 9 letters or digits, written in the OFX file of a bank account. Default 000000000.", required: false },
      { name: "accountType", kind: "choice", label: "Account type", description: "Optional. Written in the OFX file of a bank account. Default checking.", required: false, choices: ["checking", "savings"] }
    ] : [],
    { name: "fileEnding", kind: "choice", label: "File name ending", description: 'Optional. ofx (the default), qfx or qbo: the ending of the OFX file’s name; the text is the same. A "saveTo" path ending the same way saves the OFX file itself.', required: false, choices: ["ofx", "qfx", "qbo"] },
    { ...rowColumnsInput(`The ${spec.page.bank} export`, BANK_FILE), description: `Optional, for a file not in a ${spec.page.bank} layout: ${rowColumnsInput(`The ${spec.page.bank} export`, BANK_FILE).description} A ${spec.page.bank} export is read with its own columns unless these are given.` },
    DATE_ORDER_INPUT,
    FLIP_SIGNS_INPUT
  ];
}
function runBankExport(spec, { files, values }) {
  const file = oneFile(files, "exportRows");
  const chosenKind = spec.kind && values.kind !== void 0 ? values.kind === "card" ? "card" : "bank" : void 0;
  const status = bkExportLayoutStatus(file.rows, spec.page, chosenKind, values.flipSigns === void 0 ? void 0 : values.flipSigns === true);
  const options = { order: ORDERS[values.order ?? "auto"] };
  if (values.columns !== void 0 || values.flipSigns !== void 0 || !status.own && values.dateOrder !== void 0) {
    options.mapping = rowFileMapping(file, BANK_FILE, values.columns, `The ${spec.page.bank} export`, "columns", dateOrderOf(values.dateOrder), values.flipSigns === true);
  } else if (values.dateOrder !== void 0) {
    options.dateOrder = dateOrderOf(values.dateOrder);
  }
  if (chosenKind) options.kind = chosenKind;
  if (values.openingBalance !== void 0) options.openingBalance = values.openingBalance;
  if (values.closingBalance !== void 0) options.closingBalance = values.closingBalance;
  const ofx = {};
  const text = (name) => {
    const v = values[name];
    return v === void 0 || v === "" ? void 0 : v;
  };
  if (text("accountId")) ofx.accountId = text("accountId");
  if (spec.bankForm && text("bankId")) ofx.bankId = text("bankId");
  if (spec.bankForm && values.accountType !== void 0) ofx.accountType = ACCOUNT_TYPES[values.accountType] ?? "CHECKING";
  options.ofx = ofx;
  const r = spec.run(file.rows, options);
  const s = r.base.result.statement;
  const t = r.base.result.totals;
  const card = r.base.kind === "card";
  const base = `${spec.prefix}-${fileBase(file.name, "export")}`;
  const ofxName = `${base}.${values.fileEnding ?? "ofx"}`;
  const ofxLines = r.files.ofx.split(/\r?\n/);
  if (ofxLines[ofxLines.length - 1] === "") ofxLines.pop();
  return {
    summary: `${status.line} ${plural(t.count, "transaction", "transactions")} from ${file.name}. ${card ? "Previous" : "Opening"} balance ${formatUSD(s.openingBalance)}; ${card ? "charges" : "money in"} ${formatUSD(t.moneyIn)}; ${card ? "payments and credits" : "money out"} ${formatUSD(t.moneyOut)}; ${card ? "new" : "closing"} balance ${formatUSD(s.closingBalance)}. ${r.notes.join(" ")}${r.notes.length ? " " : ""}${ofxName} holds ${plural(r.files.statement.transactions.length, "transaction", "transactions")} with a ledger balance of ${formatUSD(r.files.statement.closingBalance)}${card ? " (what is owed, as a negative number)" : ""}; ${base}.csv holds Date, Description, Amount; ${base}.xlsx holds ${r.sheets.map((x) => x.name).join(", ")}. The OFX file's text is the "OFX file" table, one line per row; a "saveTo" path ending ${ofxName.slice(ofxName.lastIndexOf("."))} saves the file itself.`,
    tables: [...r.sheets.map((x) => ({ name: x.name, rows: x.rows })), { name: "OFX file", rows: [[ofxName], ...ofxLines.map((line) => [line])] }],
    checks: r.checks,
    file: { suggestedName: ofxName, bytes: new TextEncoder().encode(r.files.ofx) }
  };
}
var CHASE_SPEC = {
  page: BK_CHASE_PAGE,
  prefix: "chase",
  run: (rows, o) => bkChaseExport(rows, o),
  kind: 'Optional, for a file not in a Chase layout only: "bank" (the default; positive amounts are money in) or "card" (positive amounts are charges). A Chase export sets it itself.',
  bankForm: true
};
var WELLS_SPEC = {
  page: BK_WELLS_FARGO_PAGE,
  prefix: "wells-fargo",
  run: (rows, o) => bkWellsFargoExport(rows, o),
  kind: 'Optional. The file does not say which account it is from: "bank" (the default, checking or savings; money in positive, as written) or "card", which reads a file in this same five-column layout as a card account (the signs are turned round, so money out is a charge, more owed, and the OFX file is a credit card statement). The files this tool was tested on are checking downloads.',
  bankForm: true
};
var BOFA_SPEC = { page: BK_BOFA_PAGE, prefix: "bank-of-america", run: (rows, o) => bkBofaExport(rows, o), kind: null, bankForm: true };
var AMEX_SPEC = { page: BK_AMEX_PAGE, prefix: "amex", run: (rows, o) => bkAmexExport(rows, o), kind: null, bankForm: false };
var EXPORT_COMPARISONS = ["balance", "second-pass", "export-closing"];
var EXPORT_ENDINGS = [".ofx", ".qfx", ".qbo"];
var chaseExport = {
  name: "checking_and_card_export_signs_to_ofx",
  page: "bookkeeping/chase-csv-export",
  section: "bookkeeping",
  kind: "tool",
  title: "Checking or credit card export, each sign checked against its own words, to Excel and OFX",
  description: "Reads a Chase checking or Chase credit card export (.csv or .xlsx, or the CSV text), recognised from its exact header row, and writes an Excel workbook, an OFX file and an import CSV. Checking: every Details word (DEBIT, CHECK, CREDIT, DSLIP) is checked against the sign of its amount, the running balance is stepped through in the file’s own order (usually newest first), and each Check or Slip # becomes the OFX check number. Credit card: Chase writes charges as negative numbers, so the signs are flipped, and each row’s Type (Sale, Return, Payment, Fee) decides its direction and is checked against its sign; categories are totalled and the OFX file is a credit card statement. The OFX file is read back and compared, the workbook read back cell for cell. Use it when someone wants a Chase CSV download turned into Excel, OFX, QFX or QBO, or checked. Not for PDF statements. Mathproven is not affiliated with Chase.",
  question: "Can you turn my Chase checking CSV into an OFX file and check it against its running balance?",
  inputs: bankExportInputs(CHASE_SPEC, "The CSV (or .xlsx) a Chase checking or credit card account gives for download, a path or the CSV text: its header row is Details, Posting Date, Description, Amount, Type, Balance, Check or Slip # (checking) or Transaction Date, Post Date, Description, Category, Type, Amount, Memo (card). Rows already in a file, not a PDF.", {
    opening: "The opening balance (card: the previous balance owed). Optional for a checking export, which has a running balance; needed for a credit card export.",
    closing: "The closing balance (card: the new balance owed). Optional for a checking export; needed for a credit card export.",
    required: false
  }),
  limits: "site",
  comparisonChecks: EXPORT_COMPARISONS,
  fileExtensions: EXPORT_ENDINGS,
  notAdvice: "Mathproven reads the rows given, checks them against the export’s own words and balances, and writes the files; whether a program accepts the OFX file is up to that program. Mathproven is not affiliated with Chase.",
  run: (args) => runBankExport(CHASE_SPEC, args),
  examples: [
    {
      label: "The page's worked example: a March Chase checking export, newest first, with check 1187",
      args: { exportRows: "fixture:bookkeeping/chase-checking-march.csv" },
      verified: true,
      contains: ["Recognised: Chase checking export.", "Opening balance $1,842.16", "money in $2,775.00", "money out $893.83", "closing balance $3,723.33", "| 5 | 2026-03-06 | CHECK | CHECK_PAID | 1187 | CHECK 1187 | -650.00 | 3505.71 | 3505.71 |", "written into the OFX file as that transaction", "ledger balance of $3,723.33", "26 checks run"]
    },
    {
      label: "A Chase credit card export: the flip from its header, totals by category, the OFX file as a card statement",
      args: { exportRows: "fixture:bookkeeping/chase-card-march.csv", openingBalance: "512.40", closingBalance: "152.05" },
      verified: true,
      contains: ["Recognised: Chase credit card export.", "charges $172.04", "payments and credits $532.39", "| Food & Drink | 2 | 58.85 | 0.00 | 58.85 |", "ledger balance of -$152.05 (what is owed, as a negative number)"]
    },
    {
      label: "A Details word that disagrees with its sign is not verified",
      args: { exportRows: 'Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #\nCREDIT,03/06/2026,"CHECK 1187",-650.00,CHECK_PAID,3505.71,1187,\nCREDIT,03/02/2026,"PAYROLL EXAMPLE LLC DIRECT DEP",2400.00,ACH_CREDIT,4155.71,,\n' },
      verified: false,
      failedCheck: "layout-details-sign"
    },
    {
      label: "A Chase export written day first is read with the date order given",
      args: { exportRows: "Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #\nDEBIT,31/03/2026,MONTHLY SERVICE FEE,-15.00,FEE_TRANSACTION,985.00,,\nCREDIT,13/03/2026,PAYROLL EXAMPLE LLC,100.00,ACH_CREDIT,1000.00,,\n", dateOrder: "day first" },
      verified: true,
      contains: ["Recognised: Chase checking export.", "| 3 | 2026-03-13 |", "| 2 | 2026-03-31 |"]
    },
    {
      label: "A file in another export layout than this tool reads is not verified",
      args: { exportRows: "Date,Description,Card Member,Account #,Amount\n03/02/2026,LAKESIDE DINER,J SAMPLE,-11001,84.60\n", kind: "card", openingBalance: "0", closingBalance: "84.60" },
      verified: false,
      failedCheck: "page-layout"
    }
  ]
};
var wellsFargoExport = {
  name: "headerless_checking_export_to_ofx",
  page: "bookkeeping/wells-fargo-csv-export",
  section: "bookkeeping",
  kind: "tool",
  title: "Checking export with no header row: columns named, check numbers kept, to Excel and OFX",
  description: "Reads a Wells Fargo checking export (.csv or .xlsx, or the CSV text), which has no header row: each line is a date, a signed amount, an asterisk, a check number or nothing, and a description. The file is recognised from the shape of its lines, every line is checked for that shape, the first line is read as row 1, and the workbook names the columns the file lacks and leaves out the asterisk column. Each check number goes into the OFX file. With the opening and closing balances given, the lines must add up from one to the other. The OFX file is read back and compared, the workbook read back cell for cell, and the CSV re-added. Use it when someone has a Wells Fargo CSV download with no headers and wants it as Excel, OFX, QFX or QBO, or checked. Not for PDF statements. Mathproven is not affiliated with Wells Fargo.",
  question: "My Wells Fargo CSV download has no header row. Can you turn it into Excel and an OFX file with the check numbers?",
  inputs: bankExportInputs(WELLS_SPEC, "The CSV (or .xlsx) a Wells Fargo checking account gives for download, a path or the CSV text: no header row, five cells a line (date, amount, *, check number or blank, description). Rows already in a file, not a PDF.", {
    opening: "The balance before the first transaction, from the statement or the account. The export has no running balance.",
    closing: "The balance after the last transaction.",
    required: true
  }),
  limits: "site",
  comparisonChecks: EXPORT_COMPARISONS,
  fileExtensions: EXPORT_ENDINGS,
  notAdvice: "Mathproven reads the lines given, checks their shape and that they add up to the balances given, and writes the files; whether a program accepts the OFX file is up to that program. Mathproven is not affiliated with Wells Fargo.",
  run: (args) => runBankExport(WELLS_SPEC, args),
  examples: [
    {
      label: "The page's worked example: a March Wells Fargo export, six lines with no header row, opening $2,315.62, closing $2,717.94",
      args: { exportRows: "fixture:bookkeeping/wells-fargo-march.csv", openingBalance: "2315.62", closingBalance: "2717.94" },
      verified: true,
      contains: ["Recognised: Wells Fargo", "money in $2,095.50", "money out $1,693.18", "closing balance $2,717.94", "| 5 | 2026-03-05 | -420.00 | 1051 | CHECK # 1051 | 3745.62 |", "2 rows have a check number the OFX file can carry; each is written into the OFX file", "| C | (not kept) |", "24 checks run"]
    },
    {
      label: "A line without the asterisk cell is not verified",
      args: {
        exportRows: '"03/02/2026","1850.00","*","","PAYROLL EXAMPLE LLC"\n"03/05/2026","-420.00","*","1051","CHECK # 1051"\n"03/09/2026","-63.18","*","","PURCHASE HARDWARE"\n"03/10/2026","-5.00","*","","FEE"\n"03/11/2026","-5.00","*","","FEE TWO"\n"03/12/2026","-1200.00","","1052","CHECK # 1052"\n',
        openingBalance: "0",
        closingBalance: "156.82"
      },
      verified: false,
      failedCheck: "wf-row-shape"
    }
  ]
};
var bofaExport = {
  name: "checking_export_summary_lines_to_ofx",
  page: "bookkeeping/bank-of-america-csv-export",
  section: "bookkeeping",
  kind: "tool",
  title: "Checking export with a summary block: summary and running balance checked, to Excel and OFX",
  description: "Reads a Bank of America checking export (.csv or .xlsx, or the CSV text): the summary block at the top (Beginning balance, Total credits, Total debits, Ending balance), then Date, Description, Amount and Running Bal., with dated beginning and ending balance rows among the transactions. Checks the summary’s credits and debits against the rows and that the summary rolls, its beginning and ending balances against the rows’ opening and closing balances, the dated balance rows against the transactions, and every Running Bal. against the one next to it; a file whose own Ending balance disagrees with its rows fails, naming the line. Then writes an Excel workbook, an OFX file (read back and compared) and an import CSV. Use it when someone wants a Bank of America CSV download checked or turned into Excel, OFX, QFX or QBO. Not for PDF statements. Mathproven is not affiliated with Bank of America.",
  question: "Can you check my Bank of America CSV against its own summary lines and make an OFX file from it?",
  inputs: bankExportInputs(BOFA_SPEC, "The CSV (or .xlsx) a Bank of America checking account gives for download, a path or the CSV text, summary block included or not: its transactions header is Date, Description, Amount, Running Bal. Rows already in a file, not a PDF.", {
    opening: "Optional. The opening balance from a statement, to compare; without it, from the Running Bal. column.",
    closing: "Optional. The closing balance from a statement, to compare; without it, from the Running Bal. column.",
    required: false
  }),
  limits: "site",
  comparisonChecks: EXPORT_COMPARISONS,
  fileExtensions: EXPORT_ENDINGS,
  notAdvice: "Mathproven reads the rows given, checks them against the file’s own summary and balances, and writes the files; whether a program accepts the OFX file is up to that program. Mathproven is not affiliated with Bank of America.",
  run: (args) => runBankExport(BOFA_SPEC, args),
  examples: [
    {
      label: "The page's worked example: a March Bank of America export with its summary block and dated balance rows",
      args: { exportRows: "fixture:bookkeeping/bofa-march.csv" },
      verified: true,
      contains: ["Recognised: Bank of America checking export.", "Opening balance $3,210.45", "money in $2,650.00", "money out $1,187.62", "closing balance $4,672.83", "| Total credits | 2650.00 | 2650.00 | Yes |", "27 checks run"]
    },
    {
      label: "A summary whose Total credits disagrees with the rows is not verified",
      args: { exportRows: 'Description,,Summary Amt.\nBeginning balance as of 03/01/2026,,"100.00"\nTotal credits,,"60.00"\nTotal debits,,"-20.00"\nEnding balance as of 03/31/2026,,"130.00"\n\nDate,Description,Amount,Running Bal.\n03/02/2026,DEPOSIT,50.00,"150.00"\n03/03/2026,FEE,-20.00,"130.00"\n' },
      verified: false,
      failedCheck: "layout-summary-credits"
    }
  ]
};
var amexExport = {
  name: "card_export_member_totals_to_ofx",
  page: "bookkeeping/amex-csv-export",
  section: "bookkeeping",
  kind: "tool",
  title: "Card export with charges written positive: signs proved, totals per card member, to Excel and OFX",
  description: "Reads an American Express card export (.csv or .xlsx, or CSV text): the 5, 11 and 13 column layouts by their headers, and a file headed only Date, Description, Amount as the 3-column one. Charges are written positive; a payment-worded row read as more owed is flagged, and a 3-column file verifies only when a row in the issuer’s words (thank you, payment received) reads as less owed. The OFX file and import CSV carry each charge as money out, checked against the file’s own cells. With a Card Member column, each member is totalled and the totals must add up to the statement; categories too. Extended Details and the other columns are kept in the workbook, line breaks included; each row’s Reference becomes its OFX id when on no other row. The rows must add up to the balances given. Use it when someone wants an Amex CSV turned into Excel, OFX, QFX or QBO, or totals per card member. Not for PDF statements. Mathproven is not affiliated with American Express.",
  question: "Can you convert my American Express CSV to an OFX file with the charges the right way round, and total it for each card member?",
  inputs: bankExportInputs(AMEX_SPEC, "The CSV (or .xlsx) an American Express card account gives for download, a path or the CSV text: its header starts Date, Description (Card Member and Account # in the 5 and 13 column layouts), with Amount, and Extended Details, Reference and Category in the longer layouts. Rows already in a file, not a PDF.", {
    opening: "The previous balance owed, from the statement for the same dates. A card export has no running balance.",
    closing: "The new balance owed.",
    required: true
  }),
  limits: "site",
  comparisonChecks: EXPORT_COMPARISONS,
  fileExtensions: EXPORT_ENDINGS,
  notAdvice: "Mathproven reads the rows given, checks their signs against the export’s own words and the balances given, and writes the files; whether a program accepts the OFX file is up to that program. Mathproven is not affiliated with American Express.",
  run: (args) => runBankExport(AMEX_SPEC, args),
  examples: [
    {
      label: "The page's worked example: a March business card export with two Card Members, previous balance $1,204.55, new balance $698.31",
      args: { exportRows: "fixture:bookkeeping/amex-march.csv", openingBalance: "1,204.55", closingBalance: "698.31" },
      verified: true,
      contains: ["Recognised: American Express card export.", "charges $743.31", "payments and credits $1,249.55", "| J SAMPLE | 3 | 141.73 | 1204.55 | -1062.82 |", "| K EXAMPLE | 3 | 601.58 | 45.00 | 556.58 |", "6 of 6 transaction ids in the OFX file are the row's own Reference", "| 84.60 | -84.60 |", "| 698.31 | 320260820000000006 |", "ledger balance of -$698.31", "27 checks run"]
    },
    {
      label: "A 3-column file whose payment row reads as a charge is not verified",
      args: { exportRows: "Date,Description,Amount\n03/02/2026,LAKESIDE DINER,38.20\n03/03/2026,AUTOPAY PAYMENT - THANK YOU,500.00\n", openingBalance: "0", closingBalance: "538.20" },
      verified: false,
      failedCheck: "amex-payment-sign"
    },
    {
      label: "A file headed only Date, Description, Amount with no payment row is not verified: nothing shows which way its signs run",
      args: { exportRows: "Date,Description,Amount\n03/02/2026,PAYROLL EXAMPLE LLC DIRECT DEP,2400.00\n03/04/2026,MAPLE STREET HARDWARE,-86.45\n", openingBalance: "0", closingBalance: "2313.55" },
      verified: false,
      failedCheck: "amex-sign-evidence"
    }
  ]
};
var CAPITAL_ONE_SPEC = { page: BK_CAPITAL_ONE_PAGE, prefix: "capital-one", run: (rows, o) => bkCapitalOneExport(rows, o), kind: null, bankForm: false };
var DISCOVER_SPEC = { page: BK_DISCOVER_PAGE, prefix: "discover", run: (rows, o) => bkDiscoverExport(rows, o), kind: null, bankForm: false };
var CITI_SPEC = {
  page: BK_CITI_PAGE,
  prefix: "citi",
  run: (rows, o) => bkCitiExport(rows, o),
  kind: `Optional. The file does not say which account it is from: "card" (the default when the file is in Citi's layout; Debit is charges, Credit payments and credits, and the OFX file is a credit card statement) or "bank" (checking or savings; Debit is money out, Credit money in, and the OFX file is a bank statement).`,
  bankForm: true
};
var APPLE_CARD_SPEC = { page: BK_APPLE_CARD_PAGE, prefix: "apple-card", run: (rows, o) => bkAppleCardExport(rows, o), kind: null, bankForm: false };
var CARD_BALANCES = { opening: "The previous balance owed, from the statement for the same dates. A card export has no running balance.", closing: "The new balance owed.", required: true };
var capitalOneExport = {
  name: "card_export_debit_credit_columns_to_ofx",
  page: "bookkeeping/capital-one-csv-export",
  section: "bookkeeping",
  kind: "tool",
  title: "Card export with Debit and Credit columns: each amount proved from its column, totals per card, to Excel and OFX",
  description: "Reads a Capital One credit card export (.csv or .xlsx, or the CSV text), recognised from its header (Transaction Date, Posted Date, Card No., Description, Category, Debit, Credit). A charge is in Debit and a payment or credit in Credit, both unsigned: a signed cell fails, every amount is read again from the two cells so columns the wrong way round fail, and a Payment/Credit row read as more owed is flagged. Rows are dated by Posted Date with the Transaction Date and the days between kept. Totals per card (Card No., shown by its last four digits only) and by category must add up to the statement; with one card, its last four digits are the OFX account id unless one is given. The rows must add up to the balances given; the OFX file (a credit card statement, charges as money out) is read back and compared. Use it when someone wants a Capital One CSV turned into Excel, OFX, QFX or QBO, or checked. Not for PDF statements. Mathproven is not affiliated with Capital One.",
  question: "Can you convert my Capital One credit card CSV into an OFX file and check the Debit and Credit columns?",
  inputs: bankExportInputs(CAPITAL_ONE_SPEC, "The CSV (or .xlsx) a Capital One credit card account gives for download, a path or the CSV text: its header is Transaction Date, Posted Date, Card No., Description, Category, Debit, Credit. Rows already in a file, not a PDF.", CARD_BALANCES),
  limits: "site",
  comparisonChecks: EXPORT_COMPARISONS,
  fileExtensions: EXPORT_ENDINGS,
  notAdvice: "Mathproven reads the rows given, checks each amount against the export’s own Debit and Credit cells, its categories and the balances given, and writes the files; whether a program accepts the OFX file is up to that program. Mathproven is not affiliated with Capital One.",
  run: (args) => runBankExport(CAPITAL_ONE_SPEC, args),
  examples: [
    {
      label: "The page's worked example: a March export from a card account with two cards, previous balance $642.18, new balance $414.14",
      args: { exportRows: "fixture:bookkeeping/capital-one-march.csv", openingBalance: "642.18", closingBalance: "414.14" },
      verified: true,
      contains: ["Recognised: Capital One credit card export.", "charges $439.14", "payments and credits $667.18", "| 0417 | 4 | 326.99 | 667.18 | -340.19 |", "| 2290 | 2 | 112.15 | 0.00 | 112.15 |", "ledger balance of -$414.14", "25 checks run"]
    },
    {
      label: "A Credit cell written as a negative number is not Capital One’s layout and is not verified",
      args: {
        exportRows: "Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit\n2026-03-04,2026-03-05,0417,MAPLE STREET HARDWARE,Merchandise,112.39,\n2026-03-09,2026-03-10,0417,MAPLE STREET HARDWARE,Merchandise,,-25.00\n",
        openingBalance: "0",
        closingBalance: "87.39"
      },
      verified: false,
      failedCheck: "capone-unsigned"
    }
  ]
};
var discoverExport = {
  name: "card_export_cashback_credits_to_ofx",
  page: "bookkeeping/discover-csv-export",
  section: "bookkeeping",
  kind: "tool",
  title: "Card export with cashback credits: payments and cashback checked by category, activity split, to Excel and OFX",
  description: "Reads a Discover card export (.csv or .xlsx, or the CSV text), recognised from its header (Trans. Date, Post Date, Description, Amount, Category). Charges are written positive; a row in Discover’s own payment and credit categories (Payments and Credits, Awards and Rebate Credits) read as more owed is flagged. Cashback redeemed as a statement credit is listed on its own with its total, and the activity is shown split into purchases and other charges, payments, cashback and rebate credits, and refunds and other credits. Rows are dated by Post Date with the Trans. Date and the days between kept; categories are totalled. The rows must add up to the balances given; the OFX file (a credit card statement, charges as money out) is read back and compared. Use it when someone wants a Discover CSV turned into Excel, OFX, QFX or QBO, or its cashback and payments separated. Not for PDF statements. Mathproven is not affiliated with Discover.",
  question: "Can you turn my Discover card CSV into an OFX file and show the cashback credits separately from the payments?",
  inputs: bankExportInputs(DISCOVER_SPEC, "The CSV (or .xlsx) a Discover card account gives for download, a path or the CSV text: its header is Trans. Date, Post Date, Description, Amount, Category. Rows already in a file, not a PDF.", CARD_BALANCES),
  limits: "site",
  comparisonChecks: EXPORT_COMPARISONS,
  fileExtensions: EXPORT_ENDINGS,
  notAdvice: "Mathproven reads the rows given, checks their signs against the export’s own categories and the balances given, and writes the files; whether a program accepts the OFX file is up to that program. Mathproven is not affiliated with Discover.",
  run: (args) => runBankExport(DISCOVER_SPEC, args),
  examples: [
    {
      label: "The page's worked example: a March Discover export with a payment, a cashback credit and a refund, previous balance $388.20, new balance $133.80",
      args: { exportRows: "fixture:bookkeeping/discover-march.csv", openingBalance: "388.20", closingBalance: "133.80" },
      verified: true,
      contains: ["Recognised: Discover card export.", "charges $161.60", "payments and credits $416.00", "| Cashback and rebate credits | 1 | -15.30 |", "| Payments | 1 | -388.20 |", "ledger balance of -$133.80", "23 checks run"]
    },
    {
      label: "A row whose amount cannot be read is not verified",
      args: { exportRows: "Trans. Date,Post Date,Description,Amount,Category\n03/01/2026,03/01/2026,BLUE HERON MARKET,54.18,Supermarkets\n03/03/2026,03/04/2026,RIVERSIDE FUEL STOP,41.O7,Gasoline\n", openingBalance: "0", closingBalance: "54.18" },
      verified: false,
      failedCheck: "rows-read"
    }
  ]
};
var citiExport = {
  name: "card_or_checking_export_pending_rows_to_ofx",
  page: "bookkeeping/citi-csv-export",
  section: "bookkeeping",
  kind: "tool",
  title: "Card or checking export with a Status column: Pending rows set apart, Debit and Credit proved, to Excel and OFX",
  description: "Reads a Citi export (.csv or .xlsx, or the CSV text), recognised from its header (Status, Date, Description, Debit, Credit, and Member Name on an account with more members). Pending rows are listed and not summed; every row must be Cleared or Pending. A charge (card) or withdrawal (checking) is in Debit and a payment, credit or deposit in Credit, the credit often negative, so each Credit is read by its size and every amount is read again from the two cells. The same header comes from a card or a checking account, so the account is chosen (card by default) and the signs and the OFX form follow it. Totals per Member Name must add up to the statement, and the Cleared rows to the balances given; the OFX file is read back and compared. Use it when someone wants a Citi CSV turned into Excel, OFX, QFX or QBO without its pending transactions, or checked. Not for PDF statements. Mathproven is not affiliated with Citi.",
  question: "Can you convert my Citi CSV to an OFX file, leaving out the pending transactions?",
  inputs: bankExportInputs(CITI_SPEC, "The CSV (or .xlsx) a Citi card or checking account gives for download, a path or the CSV text: its header is Status, Date, Description, Debit, Credit, with Member Name on some accounts. Rows already in a file, not a PDF.", {
    opening: "The opening balance (card: the previous balance owed) for the same dates. The export has no running balance; Pending rows are not counted.",
    closing: "The closing balance (card: the new balance owed).",
    required: true
  }),
  limits: "site",
  comparisonChecks: EXPORT_COMPARISONS,
  fileExtensions: EXPORT_ENDINGS,
  notAdvice: "Mathproven reads the rows given, leaves the Pending ones out, checks each amount against the export’s own Debit and Credit cells and the balances given, and writes the files; whether a program accepts the OFX file is up to that program. Mathproven is not affiliated with Citi.",
  // Card unless the caller says otherwise, as on the page.
  run: (args) => runBankExport(CITI_SPEC, { ...args, values: { ...args.values, kind: args.values.kind ?? "card" } }),
  examples: [
    {
      label: "The page's worked example: a March Citi card export with two members and one Pending row, previous balance $1,150.00, new balance $333.13",
      args: { exportRows: "fixture:bookkeeping/citi-march.csv", openingBalance: "1150.00", closingBalance: "333.13" },
      verified: true,
      contains: ["Recognised: Citi export.", "charges $352.12", "payments and credits $1,168.99", "1 row is Pending", "| J SAMPLE | 4 | 177.37 | 1168.99 | -991.62 |", "| 2 | Pending | 2026-03-30 | RIVERSIDE FUEL STOP | J SAMPLE | 52.10 |", "ledger balance of -$333.13", "23 checks run"]
    },
    {
      label: "The same export read as a checking account: Debit is money out, Credit money in",
      args: { exportRows: "fixture:bookkeeping/citi-march.csv", kind: "bank", openingBalance: "1000.00", closingBalance: "1816.87" },
      verified: true,
      contains: ["Read as a bank account", "money in $1,168.99", "money out $352.12", "closing balance $1,816.87"]
    },
    {
      label: "A row whose Status is neither Cleared nor Pending is not verified",
      args: { exportRows: "Status,Date,Description,Debit,Credit\nCleared,03/02/2026,HILLTOP BOOKS,42.75,\nPosted,03/05/2026,BLUE HERON MARKET,96.30,\n", openingBalance: "0", closingBalance: "139.05" },
      verified: false,
      failedCheck: "citi-status"
    }
  ]
};
var PAYEE_INPUT = {
  name: "payee",
  kind: "choice",
  label: "Name in the OFX file and the CSV",
  description: 'Optional. "merchant" (the default): each transaction carries its Merchant, the short name; a row with no Merchant carries its Description. "description": the Description as the card network wrote it. The workbook keeps both.',
  required: false,
  choices: ["merchant", "description"]
};
var appleCardExport = {
  name: "card_export_type_column_merchant_names_to_ofx",
  page: "bookkeeping/apple-card-csv-export",
  section: "bookkeeping",
  kind: "tool",
  title: "Card export with a Type column: each Type checked against its sign, Merchant names, totals per person, to Excel and OFX",
  description: "Reads an Apple Card export (.csv or .xlsx, or the CSV text), recognised from its header (Transaction Date, Clearing Date, Description, Merchant, Category, Type, Amount (USD), Purchased By). Purchases are written positive; every row’s Type (Purchase, Installment, Interest, Debit: more owed; Payment, Credit: less owed) is checked against its sign, and a Type it does not know is listed. Each transaction carries its Merchant (or its Description, as chosen) into the OFX file and the CSV, and both are read back and compared name by name with the export. Totals per Purchased By, by Type and by category must add up to the statement, and the rows to the balances given. Rows are dated by Transaction Date with the Clearing Date kept. Use it when someone wants an Apple Card CSV turned into Excel, OFX, QFX or QBO, or totals for each person on a shared card. Not for PDF statements. Mathproven is not affiliated with Apple.",
  question: "Can you convert my Apple Card CSV export into an OFX file with the merchant names, and total it for each person?",
  inputs: [...bankExportInputs(APPLE_CARD_SPEC, "The CSV (or .xlsx) exported from an Apple Card, a path or the CSV text: its header is Transaction Date, Clearing Date, Description, Merchant, Category, Type, Amount (USD), Purchased By. Rows already in a file, not a PDF.", CARD_BALANCES), PAYEE_INPUT],
  limits: "site",
  comparisonChecks: EXPORT_COMPARISONS,
  fileExtensions: EXPORT_ENDINGS,
  notAdvice: "Mathproven reads the rows given, checks each Type against its sign and the rows against the balances given, and writes the files; whether a program accepts the OFX file is up to that program. Mathproven is not affiliated with Apple.",
  run: (args) => runBankExport({ ...APPLE_CARD_SPEC, run: (rows, o) => bkAppleCardExport(rows, { ...o, payee: args.values.payee === "description" ? "description" : "merchant" }) }, args),
  examples: [
    {
      label: "The page's worked example: a March export from a card shared by two people, previous balance $612.40, new balance $273.74",
      args: { exportRows: "fixture:bookkeeping/apple-card-march.csv", openingBalance: "612.40", closingBalance: "273.74" },
      verified: true,
      contains: ["Recognised: Apple Card export.", "charges $186.33", "payments and credits $524.99", "| A Example | 4 | 124.36 | 500.00 | -375.64 |", "| B Sample | 3 | 61.97 | 24.99 | 36.98 |", "Each transaction is named by its Merchant in the OFX file and the CSV", "| Lakeside Diner | Lakeside Diner | Restaurants | Purchase | A Example | 38.60 | -38.60 |", "ledger balance of -$273.74", "26 checks run"]
    },
    {
      label: "A payment row whose Type says Purchase is not verified",
      args: {
        exportRows: "Transaction Date,Clearing Date,Description,Merchant,Category,Type,Amount (USD),Purchased By\n03/06/2026,03/07/2026,LAKESIDE DINER,Lakeside Diner,Restaurants,Purchase,38.60,A Example\n03/21/2026,03/21/2026,ACH DEPOSIT INTERNET TRANSFER,Ach Deposit,Payment,Purchase,-500.00,A Example\n",
        openingBalance: "500.00",
        closingBalance: "38.60"
      },
      verified: false,
      failedCheck: "layout-type-sign"
    }
  ]
};
var BOOKKEEPING = [
  bankReconciliation,
  bankReconciliationTemplate,
  reconciliationDifference,
  cardReconciliation,
  duplicateTransactions,
  spreadsheetTotals,
  statementToExcel,
  statementToOfx,
  statementMerge,
  pettyCash,
  escheatList,
  chaseExport,
  wellsFargoExport,
  bofaExport,
  amexExport,
  capitalOneExport,
  discoverExport,
  citiExport,
  appleCardExport
];
var BOOKKEEPING_NOT_FOR_AGENTS = [
  {
    // (1 Dec 2026, job pdf-statements) The page reads a PDF's text layer with pdf.js in the browser, keeping where each
    // word sits on the page; the columns and lists a statement prints are told apart by those positions.
    page: "bookkeeping/pdf-bank-statement-to-csv",
    reason: "It reads a PDF statement: the words of its text layer with where each sits on the page, which is how its columns and lists are told apart. The agent package has no PDF reader and adds none (it runs where the assistant runs, opens only the files it is given as rows, and sends nothing anywhere), so it cannot offer the same reading. A statement already exported as rows is read by bank_statement_to_excel."
  },
  {
    // (17 Dec 2026) The year-end list: every figure in the sourced tables that changes from December 1, 2026 to
    // January 31, 2027, worked out from those tables (`dcChanges` in @toolhub/core). It holds no table of its own.
    page: "bookkeeping/what-changes-january-1-2027",
    reason: "It holds no table of its own: every row is a row of a table the agent channel already offers (capital-gains-rate-thresholds, surplus-lines-stamping-fees, surplus-lines-tax-rates and unclaimed-property-notice-windows), picked out because its figure changes on a day from December 1, 2026 to January 31, 2027. An assistant gets the same figures, with the same sources, by asking those tables for a member on the day before and on the day; for the North Carolina notice amount, whose table holds each rule as read, the figure before is in the words of that row."
  }
];

export {
  AgentInputError,
  checkValue,
  isVerified,
  present,
  beginColumnLog,
  takeColumnLog,
  BK_AGENT_LAYOUTS,
  BOOKKEEPING,
  BOOKKEEPING_NOT_FOR_AGENTS
};
