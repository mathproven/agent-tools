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
  bkAccountView,
  bkBalancesSheet,
  bkExportBase,
  bkExportFiles,
  bkExportSheet,
  bkFitIds,
  bkPlainColumns,
  bkWorkbookReadBack
} from "./bankExport.mjs";
import {
  BK_LAYOUTS
} from "./layouts.mjs";
import {
  CheckList,
  toDecimal
} from "./money.mjs";

// packages/core/src/bookkeeping/referenceIds.ts
var ID_OK = /^[A-Za-z0-9._-]{1,255}$/;
function bkCleanReference(cell) {
  const s = cell.trim();
  const quoted = /^'(.*)'$/.exec(s) ?? /^'(.*)$/.exec(s);
  return (quoted ? quoted[1] : s).trim();
}
function bkReferenceIds(references, built) {
  if (references.length !== built.length) throw new Error("One reference is needed for each transaction.");
  const cleaned = references.map(bkCleanReference);
  const counts = /* @__PURE__ */ new Map();
  for (const r of cleaned) if (r !== "") counts.set(r, (counts.get(r) ?? 0) + 1);
  const repeated = [...counts].filter(([, n]) => n > 1).map(([r]) => r);
  let blank = 0;
  let unusable = 0;
  const fromReference = [];
  const ids = cleaned.map((r, i) => {
    const ok = r !== "" && ID_OK.test(r) && counts.get(r) === 1;
    if (r === "") blank++;
    else if (!ID_OK.test(r)) unusable++;
    fromReference.push(ok);
    return ok ? r : built[i];
  });
  const checks = new CheckList();
  if (counts.size > 0) {
    checks.that(
      "reference-unique",
      `No Reference in the file is on two rows (${references.length - blank} with a Reference)`,
      repeated.length === 0,
      `${repeated.length} Reference(s) are on more than one row, which can mean a transaction is in the file twice; those rows keep the built id. First: ${repeated[0] ?? ""}`,
      "warning"
    );
  }
  const distinct = new Set(ids).size;
  checks.that("ids-unique", `Every transaction id is different (${fromReference.filter(Boolean).length} from the file's Reference, ${ids.length - fromReference.filter(Boolean).length} built)`, distinct === ids.length, `${ids.length - distinct} id(s) repeat`);
  return { ids, fromReference, blank, unusable, repeated, checks: checks.all };
}

// packages/core/src/bookkeeping/amexExport.ts
var BK_AMEX_LAYOUTS = ["amex-card"];
var CARD_PAYMENT = /\bthank you\b|\bpayment received\b|\binternet payment\b|^\s*payments?\b/i;
var AUTOPAY = /\bauto[ -]?pay\b/i;
var PAYMENT_WORD = /\b(payments?|pymt|pmt)\b/i;
var NOT_PAYMENT = /\b(fees?|charges?|interest|late|returned|reversal|reversed|reverse|protection|insurance|plan)\b/i;
function bkCardPaymentWording(description) {
  const d = description;
  if (d.trim() === "" || NOT_PAYMENT.test(d)) return false;
  return CARD_PAYMENT.test(d) || AUTOPAY.test(d) && PAYMENT_WORD.test(d);
}
var WORDING = "thank you, payment received, an internet payment, autopay with payment, or a description starting with payment";
var norm = (cell) => (cell ?? "").replace(/^﻿/, "").trim().replace(/\s+/g, " ").toLowerCase();
var ISSUER_WORDS = /\bthank you\b|\bpayment received\b/i;
function bkIssuerPaymentWording(description) {
  return bkCardPaymentWording(description) && ISSUER_WORDS.test(description);
}
function bkAmexThreeColumns(rows) {
  const first = rows.findIndex((r) => r.some((c) => c.trim() !== ""));
  if (first < 0) return null;
  const head = (rows[first] ?? []).map(norm);
  while (head.length > 0 && head[head.length - 1] === "") head.pop();
  if (head.join("|") !== "date|description|amount") return null;
  const layout = BK_LAYOUTS.find((l) => l.id === "amex-card");
  const match = { layout, mapping: { headerRow: first, columns: { date: 0, description: 1, amount: 2, debit: -1, credit: -1, balance: -1 }, dateOrder: "mdy", flipSigns: false }, extra: {} };
  const payments = rows.slice(first + 1).filter((r) => bkIssuerPaymentWording(r[1] ?? "")).length;
  const evidence = payments > 0 ? `${payments === 1 ? "1 row is" : `${payments} rows are`} worded as the card issuer words a payment it received (thank you or payment received), and each must read as less owed.` : "No row is worded as the card issuer words a payment it received (thank you or payment received), so nothing in the file shows which way its signs run, and the result is not verified.";
  return {
    match,
    line: `Read as the American Express card export with three columns (Date, Description, Amount), since this is the American Express page: other files use the same three headers, so the issuer's own payment rows are the evidence for its signs. ${evidence} Charges are read as positive.`
  };
}
var BK_AMEX_PAGE = { bank: "American Express", own: BK_AMEX_LAYOUTS, kind: "card", context: bkAmexThreeColumns };
var EXTRA_BEFORE = [
  ["member", "Card Member"],
  ["account", "Account #"]
];
var EXTRA_AFTER = [
  ["memo", "Extended Details"],
  ["merchant", "Appears On Your Statement As"]
];
var EXTRA_LAST = [
  ["reference", "Reference"],
  ["category", "Category"]
];
function bkAmexExport(rows, options = {}) {
  const base = bkExportBase(rows, BK_AMEX_PAGE, options);
  const checks = new CheckList();
  checks.addAll(base.checks);
  if (base.layout) {
    const descCol = base.mapping.columns.description;
    const textOf = (r) => descCol < 0 ? "" : rows[r.rowNumber - 1]?.[descCol] ?? "";
    let judged = 0;
    const wrong = [];
    for (const r of base.rows) {
      if (!bkCardPaymentWording(textOf(r)) || r.amount === 0) continue;
      judged++;
      if (r.amount > 0) wrong.push(r.rowNumber);
    }
    checks.that(
      "amex-payment-sign",
      `Every row worded as a card payment (${WORDING}) reads as less owed (${judged} row${judged === 1 ? "" : "s"} judged)`,
      wrong.length === 0,
      `${wrong.length} of ${judged} read as more owed, which means the signs may be read the wrong way round; first: row ${wrong[0] ?? ""}`,
      base.context ? "error" : "warning"
    );
    if (base.context) {
      let found = 0;
      const against = [];
      for (const r of base.rows) {
        if (!bkIssuerPaymentWording(textOf(r)) || r.amount === 0) continue;
        found++;
        if (r.amount > 0) against.push(r.rowNumber);
      }
      checks.that(
        "amex-sign-evidence",
        `Read through the three-column rule, the file shows which way its signs run: at least one row is worded as the card issuer words a payment it received (thank you or payment received) and reads as less owed (${found} row${found === 1 ? "" : "s"})`,
        found > 0 && against.length === 0,
        found === 0 ? "no row is worded as the card issuer words a payment it received (thank you or payment received), so nothing in the file shows which way its signs run; the three plain headers are used by other files too" : `${against.length} of ${found} such rows read as more owed, so the signs run the other way; first: row ${against[0]}`
      );
    }
  }
  const notes = [...base.notes];
  const extras = [];
  const fileOptions = { ...options.ofx ? { ofx: options.ofx } : {} };
  let members = null;
  let categories = null;
  let references = null;
  let columns;
  const statementTotals = { count: base.result.totals.count, net: base.result.totals.net };
  if (base.layout) {
    const extra = base.layout.extra ?? {};
    notes.push(
      "American Express writes a charge as a positive number and a payment or credit as a negative one, so the file is read as a card account: a positive amount is more owed. A program that takes a positive amount as money in would read each charge as a deposit; in the OFX file and the CSV written here a charge is money out (negative) and a payment or credit money in (positive)."
    );
    if (extra.member !== void 0) {
      members = bkGroupTotals(base.rows.map((r) => ({ amount: r.amount, key: r.extra.member ?? "" })), "Card Member", "member-totals", "(no Card Member)", statementTotals);
      checks.addAll(members.checks);
      extras.push({ title: "Totals per Card Member", name: "Card Member totals", rows: bkGroupTotalsTable(members), money: [...BK_GROUP_TOTALS_MONEY] });
    }
    if (extra.category !== void 0) {
      categories = bkGroupTotals(base.rows.map((r) => ({ amount: r.amount, key: r.extra.category ?? "" })), "Category", "category-totals", "(no category)", statementTotals);
      checks.addAll(categories.checks);
      extras.push({ title: "Totals by category", name: "Category totals", rows: bkGroupTotalsTable(categories), money: [...BK_GROUP_TOTALS_MONEY] });
    }
    if (extra.reference !== void 0) {
      const built = bkFitIds(bkAccountView(base.result).transactions);
      references = bkReferenceIds(base.rows.map((r) => r.extra.reference ?? ""), built);
      checks.addAll(references.checks);
      fileOptions.fitIds = references.ids;
      const used2 = references.fromReference.filter(Boolean).length;
      notes.push(`${used2} of ${base.rows.length} transaction ids in the OFX file are the row's own Reference${used2 < base.rows.length ? "; the rest are built from the date, the place within the day and the amount" : ""}.`);
    }
    const of = (list) => list.filter(([key]) => extra[key] !== void 0).map(([key, header2]) => ({ header: header2, cell: (r) => r.extra[key] ?? "" }));
    const used = /* @__PURE__ */ new Set([...Object.values(base.mapping.columns).filter((c) => c >= 0), ...Object.values(extra).filter((c) => typeof c === "number")]);
    const header = rows[base.layout.mapping.headerRow] ?? [];
    const rest = header.map((name, at) => ({ name: name.replace(/^﻿/, "").trim(), at })).filter(({ name, at }) => name !== "" && !used.has(at)).map(({ name, at }) => ({ header: name, cell: (r) => rows[r.rowNumber - 1]?.[at] ?? "" }));
    const idOf = new Map(base.rows.map((r, i) => [r.rowNumber, references ? references.ids[i] : ""]));
    columns = [
      { header: "Row in file", cell: (r) => r.rowNumber },
      { header: "Date", cell: (r) => r.date },
      { header: "Description", cell: (r) => r.description },
      ...of(EXTRA_BEFORE),
      { header: "Amount (charges positive)", money: true, cell: (r) => toDecimal(r.amount) },
      { header: "Amount in the OFX file", money: true, cell: (r) => toDecimal(r.amount === 0 ? 0 : -r.amount) },
      ...of(EXTRA_AFTER),
      ...rest,
      ...of(EXTRA_LAST),
      { header: "Balance owed", money: true, cell: (r) => toDecimal(r.balance) },
      ...references ? [{ header: "OFX transaction id", cell: (r) => idOf.get(r.rowNumber) ?? "" }] : []
    ];
  } else {
    columns = bkPlainColumns(base);
  }
  const files = bkExportFiles(base, rows, fileOptions);
  checks.addAll(files.checks);
  const sheets = [bkExportSheet("Transactions", base, columns), ...extras.map(({ title: _title, ...sheet }) => sheet), bkBalancesSheet(base)];
  const readBack = bkWorkbookReadBack(sheets);
  checks.addAll(readBack.checks);
  const detailsAt = sheets[0].rows[0].indexOf("Extended Details");
  const fileAt = base.layout?.extra?.memo;
  if (base.layout && detailsAt >= 0 && fileAt !== void 0) {
    const back = readBack.sheets[0] ?? [];
    let filled = 0;
    let multi = 0;
    const wrong = [];
    base.rows.forEach((r, i) => {
      const cell = rows[r.rowNumber - 1]?.[fileAt] ?? "";
      if (cell === "") return;
      filled++;
      if (/\r?\n/.test(cell)) multi++;
      if ((back[i + 1]?.[detailsAt] ?? "") !== cell) wrong.push(r.rowNumber);
    });
    checks.that(
      "details-intact",
      `Every Extended Details cell is in the workbook exactly as in the file (${filled} cell${filled === 1 ? "" : "s"}, ${multi} with more than one line)`,
      wrong.length === 0,
      `${wrong.length} cell(s) differ; first: row ${wrong[0] ?? ""}`
    );
  }
  return { base, files, sheets, extras, notes, checks: checks.all, members, categories, references };
}
function bkGroupLines(t) {
  return t.groups.map((g) => `${g.name}: ${g.count} transaction${g.count === 1 ? "" : "s"}, charges ${toDecimal(g.charges)}, payments and credits ${toDecimal(g.credits)}, net ${toDecimal(g.net)}`);
}

export {
  BK_AMEX_LAYOUTS,
  bkCardPaymentWording,
  bkIssuerPaymentWording,
  bkAmexThreeColumns,
  BK_AMEX_PAGE,
  bkAmexExport,
  bkGroupLines
};
