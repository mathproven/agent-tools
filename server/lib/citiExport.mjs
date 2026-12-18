// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  bkDebitCreditCells,
  bkDebitCreditCheck,
  bkSignedCells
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
  bkExportLayoutStatus,
  bkExportSheet,
  bkPlainColumns,
  bkWorkbookReadBack
} from "./bankExport.mjs";
import {
  bkCellToIsoDate
} from "./cells-2.mjs";
import {
  CheckList,
  toDecimal
} from "./money.mjs";

// packages/core/src/bookkeeping/checkNumbers.ts
var BK_CHECKNUM = /^[A-Za-z0-9]{1,12}$/;
function bkCheckNumberInDescription(description) {
  const m = /\b(?:check|chk|ck)\b\s*(?:#|no\.?|number|num)?\s*:?\s*(\d{1,12})\b/i.exec(description);
  return m ? m[1] : "";
}
var sameNumber = (a, b) => a.replace(/^0+(?=.)/, "") === b.replace(/^0+(?=.)/, "");
function bkCheckNumbers(rows) {
  const numbers = rows.map((r) => r.checkNumber.trim());
  const checks = new CheckList();
  const filled = rows.map((r, i) => ({ r, n: numbers[i] })).filter((x) => x.n !== "");
  const bad = filled.filter((x) => !BK_CHECKNUM.test(x.n));
  checks.that(
    "check-number-cells",
    `Every check number in the file can be carried into the OFX file as written (${filled.length} check number${filled.length === 1 ? "" : "s"})`,
    bad.length === 0,
    bad.length ? `${bad.length} cell(s) are not 1 to 12 letters or digits, so the OFX file is written without them; first: row ${bad[0].r.rowNumber} ("${bad[0].n}")` : void 0
  );
  const carried = numbers.map((n) => n === "" || BK_CHECKNUM.test(n) ? n : "");
  const notCarried = bad.map((x) => x.r.rowNumber);
  const seen = /* @__PURE__ */ new Map();
  for (const { n } of filled) seen.set(n, (seen.get(n) ?? 0) + 1);
  const repeated = [...seen].filter(([, c]) => c > 1).map(([n]) => n);
  checks.that("check-number-repeat", "No check number is on two rows", repeated.length === 0, `${repeated.length} check number(s) are on more than one row; first: ${repeated[0] ?? ""}`, "warning");
  let judged = 0;
  const wrong = [];
  rows.forEach((r, i) => {
    const named = bkCheckNumberInDescription(r.description);
    if (!named) return;
    judged++;
    if (!sameNumber(named, numbers[i])) wrong.push(`row ${r.rowNumber} (description ${named}, column ${numbers[i] || "blank"})`);
  });
  if (judged > 0) {
    checks.that(
      "check-number-description",
      `Where the description names a check number, the check number column holds the same number (${judged} row${judged === 1 ? "" : "s"})`,
      wrong.length === 0,
      `${wrong.length} of ${judged} differ; first: ${wrong[0] ?? ""}`,
      "warning"
    );
  }
  return { numbers, carried, notCarried, count: filled.length, repeated, checks: checks.all };
}

// packages/core/src/bookkeeping/chaseExport.ts
var BK_CHASE_LAYOUTS = ["chase-checking", "chase-card"];
var BK_CHASE_PAGE = { bank: "Chase", own: BK_CHASE_LAYOUTS, listOrder: "newest-first" };
function bkNotCarriedNote(rows) {
  return `${rows.length === 1 ? `The check number on row ${rows[0]} is` : `The check numbers on ${rows.length} rows (first: row ${rows[0]}) are`} not 1 to 12 letters or digits, so the OFX file is written without ${rows.length === 1 ? "it" : "them"}; the workbook keeps ${rows.length === 1 ? "it" : "them"} as the file writes ${rows.length === 1 ? "it" : "them"}, and the result is not verified.`;
}
function bkIsoOrAsWritten(cell) {
  const s = (cell ?? "").trim();
  try {
    return s === "" ? "" : bkCellToIsoDate(s, "mdy");
  } catch {
    return s;
  }
}
function bkChaseExport(rows, options = {}) {
  const base = bkExportBase(rows, BK_CHASE_PAGE, options);
  const id = base.layout?.layout.id;
  const checks = new CheckList();
  checks.addAll(base.checks);
  const notes = [...base.notes];
  const extras = [];
  let columns;
  let checkNumbers = null;
  let categories = null;
  const fileOptions = { ...options.ofx ? { ofx: options.ofx } : {} };
  if (id === "chase-checking") {
    checkNumbers = bkCheckNumbers(base.rows.map((r) => ({ rowNumber: r.rowNumber, description: r.description, checkNumber: r.extra.checkNumber ?? "" })));
    checks.addAll(checkNumbers.checks);
    fileOptions.checkNumbers = checkNumbers.carried;
    const numberOf = new Map(base.rows.map((r, i) => [r.rowNumber, checkNumbers.numbers[i]]));
    columns = [
      { header: "Row in file", cell: (r) => r.rowNumber },
      { header: "Posting Date", cell: (r) => r.date },
      { header: "Details", cell: (r) => (r.extra.details ?? "").trim() },
      { header: "Type", cell: (r) => (r.extra.type ?? "").trim() },
      { header: "Check or Slip #", cell: (r) => numberOf.get(r.rowNumber) ?? "" },
      { header: "Description", cell: (r) => r.description },
      { header: "Amount", money: true, cell: (r) => toDecimal(r.amount) },
      { header: "Balance in the file", money: true, cell: (r) => r.fileBalance === void 0 ? "" : toDecimal(r.fileBalance) },
      { header: "Balance", money: true, cell: (r) => toDecimal(r.balance) }
    ];
    const withNumber = base.rows.filter((r) => (numberOf.get(r.rowNumber) ?? "") !== "");
    if (withNumber.length > 0) {
      extras.push({
        title: "Checks and slips",
        name: "Checks and slips",
        rows: [["Row in file", "Posting Date", "Check or Slip #", "Description", "Amount"], ...withNumber.map((r) => [r.rowNumber, r.date, numberOf.get(r.rowNumber), r.description, toDecimal(r.amount)])],
        money: ["Amount"]
      });
    }
    const carriedCount = checkNumbers.count - checkNumbers.notCarried.length;
    if (carriedCount > 0) notes.push(`${carriedCount === 1 ? "1 row has a" : `${carriedCount} rows have a`} Check or Slip # the OFX file can carry; ${carriedCount === 1 ? "it is" : "each is"} written into the OFX file as that transaction's check number.`);
    if (checkNumbers.notCarried.length > 0) notes.push(bkNotCarriedNote(checkNumbers.notCarried));
  } else if (id === "chase-card") {
    categories = bkGroupTotals(
      base.rows.map((r) => ({ amount: r.amount, key: r.extra.category ?? "" })),
      "Category",
      "category-totals",
      "(no category)",
      { count: base.result.totals.count, net: base.result.totals.net }
    );
    checks.addAll(categories.checks);
    extras.push({ title: "Totals by category", name: "Category totals", rows: bkGroupTotalsTable(categories), money: [...BK_GROUP_TOTALS_MONEY] });
    columns = [
      { header: "Row in file", cell: (r) => r.rowNumber },
      { header: "Transaction Date", cell: (r) => bkIsoOrAsWritten(r.extra.otherDate) },
      { header: "Post Date", cell: (r) => r.date },
      { header: "Description", cell: (r) => r.description },
      { header: "Category", cell: (r) => (r.extra.category ?? "").trim() },
      { header: "Type", cell: (r) => (r.extra.type ?? "").trim() },
      { header: "Memo", cell: (r) => r.extra.memo ?? "" },
      { header: "Amount (charges positive)", money: true, cell: (r) => toDecimal(r.amount) },
      { header: "Amount in the OFX file", money: true, cell: (r) => toDecimal(r.amount === 0 ? 0 : -r.amount) },
      { header: "Balance owed", money: true, cell: (r) => toDecimal(r.balance) }
    ];
    notes.push("Chase writes a charge as a negative number and a payment or return as a positive one; read as a card account the signs are turned round, so a charge is more owed. The OFX file and the CSV are in the account’s view, as the export writes them: a charge is money out (negative), a payment money in (positive).");
  } else {
    columns = bkPlainColumns(base);
  }
  const files = bkExportFiles(base, rows, fileOptions);
  checks.addAll(files.checks);
  const sheets = [bkExportSheet("Transactions", base, columns), ...extras.map(({ title: _title, ...sheet }) => sheet), bkBalancesSheet(base)];
  checks.addAll(bkWorkbookReadBack(sheets).checks);
  return { base, files, sheets, extras, notes, checks: checks.all, checkNumbers, categories };
}

// packages/core/src/bookkeeping/citiExport.ts
var BK_CITI_LAYOUTS = ["citi-card"];
var BK_CITI_PAGE = { bank: "Citi", own: BK_CITI_LAYOUTS, kind: "card", chooseKind: true };
var plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
function bkCitiExport(rows, options = {}) {
  const chosen = options.kind === "card" || options.kind === "bank" ? options.kind : void 0;
  const found = bkExportLayoutStatus(rows, BK_CITI_PAGE, chosen);
  const layout = options.readAs === "guess" ? null : found.layout;
  const statusAt = layout?.extra?.status;
  const pending = [];
  const otherStatus = [];
  let cleared = 0;
  let readRows = rows;
  if (layout && statusAt !== void 0) {
    const own = layout.mapping.columns;
    const memberAt = layout.extra?.member;
    const cell = (row, at) => at === void 0 || at < 0 ? "" : (row[at] ?? "").trim();
    readRows = rows.map((row, i) => {
      if (i <= layout.mapping.headerRow || row.every((c) => c.trim() === "")) return row;
      const word = cell(row, statusAt).toLowerCase();
      if (word === "pending") {
        pending.push({ rowNumber: i + 1, date: bkIsoOrAsWritten(cell(row, own.date)), description: cell(row, own.description), debit: cell(row, own.debit), credit: cell(row, own.credit), member: cell(row, memberAt) });
        return [];
      }
      if (word === "cleared") cleared++;
      else otherStatus.push(i + 1);
      return row;
    });
    if (pending.length > 0 && cleared + otherStatus.length === 0) {
      throw new Error(`Every row of this file is Pending (${plural(pending.length, "row")}). Pending rows are listed but not read, since they are on no statement yet, so there are no transactions to read.`);
    }
  }
  const base = bkExportBase(readRows, BK_CITI_PAGE, options);
  const checks = new CheckList();
  checks.addAll(base.checks);
  const notes = [...base.notes];
  const extras = [];
  let members = null;
  const credits = { negative: 0, count: 0 };
  const card = base.kind === "card";
  let columns;
  if (base.layout && statusAt !== void 0) {
    const own = base.layout.mapping.columns;
    const extra = base.layout.extra ?? {};
    checks.that(
      "citi-status",
      `Every row's Status is Cleared or Pending (${cleared} cleared, read; ${pending.length} pending, listed and not summed)`,
      otherStatus.length === 0,
      `${otherStatus.length} row(s) have another Status and were read as cleared; first: row ${otherStatus[0] ?? ""}`
    );
    for (const r of base.rows) {
      const c = (readRows[r.rowNumber - 1]?.[own.credit] ?? "").trim();
      if (c === "") continue;
      credits.count++;
      if (c.startsWith("-") || c.startsWith("(")) credits.negative++;
    }
    checks.addAll(
      bkDebitCreditCheck(
        base,
        readRows,
        { debit: own.debit, credit: own.credit },
        "citi-debit-credit",
        card ? "Each charge is its row’s Debit cell and each payment or credit its Credit cell, taken by its size whatever its sign" : "Each withdrawal is its row’s Debit cell and each deposit its Credit cell, taken by its size whatever its sign"
      )
    );
    const signedDebits = bkSignedCells(base, readRows, own.debit);
    checks.that(
      "citi-debit-sign",
      `No Debit cell is written with a sign (${plural(base.rows.length, "row")})`,
      signedDebits.length === 0,
      `${signedDebits.length} Debit cell(s) are written with a minus sign, brackets, CR or DR and are read by their size as ${card ? "charges" : "money out"}; first: row ${signedDebits[0]}. Those rows are worth a look.`,
      "warning"
    );
    if (extra.member !== void 0) {
      members = bkGroupTotals(base.rows.map((r) => ({ amount: r.amount, key: r.extra.member ?? "" })), "Member Name", "member-totals", "(no member name)", { count: base.result.totals.count, net: base.result.totals.net });
      checks.addAll(members.checks);
      extras.push({ title: "Totals per Member Name", name: "Member totals", rows: bkGroupTotalsTable(members), money: [...BK_GROUP_TOTALS_MONEY] });
    }
    if (pending.length > 0) {
      const withMember = extra.member !== void 0;
      extras.push({
        title: "Pending rows (listed, not summed)",
        name: "Pending rows",
        rows: [
          ["Row in file", "Status", "Date", "Description", ...withMember ? ["Member Name"] : [], "Debit as written", "Credit as written"],
          ...pending.map((p) => [p.rowNumber, "Pending", p.date, p.description, ...withMember ? [p.member] : [], p.debit, p.credit])
        ],
        money: []
      });
      notes.push(
        `${pending.length === 1 ? "1 row is" : `${pending.length} rows are`} Pending: listed below and not summed, since a pending transaction has not cleared and is on no statement yet. The ${card ? "previous and new balances" : "opening and closing balances"} are for the ${plural(cleared + otherStatus.length, "row")} read.`
      );
    }
    if (credits.count > 0) {
      notes.push(
        `${credits.negative} of ${plural(credits.count, "Credit cell")} ${credits.negative === 1 ? "is" : "are"} written as ${credits.negative === 1 ? "a negative number" : "negative numbers"}, as Citi writes a credit; each Credit is read by its size as ${card ? "a payment or credit, less owed" : "money in"}.`
      );
    }
    notes.push(
      card ? "Read as a credit card account: the Debit column is charges (more owed) and the Credit column payments and credits (less owed). In the OFX file, a credit card statement, and the CSV a charge is money out (negative)." : "Read as a checking account: the Debit column is money out and the Credit column money in. The OFX file is a bank statement."
    );
    const memberCols = extra.member !== void 0 ? [{ header: "Member Name", cell: (r) => (r.extra.member ?? "").trim() }] : [];
    columns = [
      { header: "Row in file", cell: (r) => r.rowNumber },
      { header: "Status", cell: (r) => (r.extra.status ?? "").trim() },
      { header: "Date", cell: (r) => r.date },
      { header: "Description", cell: (r) => r.description },
      ...memberCols,
      { header: card ? "Debit (charges)" : "Debit (money out)", money: true, cell: (r) => bkDebitCreditCells(r, base.kind)[0] },
      { header: card ? "Credit (payments and credits)" : "Credit (money in)", money: true, cell: (r) => bkDebitCreditCells(r, base.kind)[1] },
      ...card ? [{ header: "Amount in the OFX file", money: true, cell: (r) => toDecimal(r.amount === 0 ? 0 : -r.amount) }] : [{ header: "Amount", money: true, cell: (r) => toDecimal(r.amount) }],
      { header: card ? "Balance owed" : "Balance", money: true, cell: (r) => toDecimal(r.balance) }
    ];
  } else {
    columns = bkPlainColumns(base);
  }
  const files = bkExportFiles(base, readRows, options.ofx ? { ofx: options.ofx } : {});
  checks.addAll(files.checks);
  const sheets = [bkExportSheet("Transactions", base, columns), ...extras.map(({ title: _title, ...sheet }) => sheet), bkBalancesSheet(base)];
  checks.addAll(bkWorkbookReadBack(sheets).checks);
  return { base, files, sheets, extras, notes, checks: checks.all, pending, cleared, otherStatus, credits, members };
}

export {
  bkCheckNumbers,
  BK_CHASE_PAGE,
  bkNotCarriedNote,
  bkChaseExport,
  BK_CITI_LAYOUTS,
  BK_CITI_PAGE,
  bkCitiExport
};
