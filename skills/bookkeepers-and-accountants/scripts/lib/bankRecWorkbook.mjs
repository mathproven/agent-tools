// Mathproven agent tools 0.1.10. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  readXlsx
} from "./fflate.mjs";
import {
  BK_BANK_REC_LINE_KEYS,
  BK_BANK_REC_LINE_LABELS
} from "./bankRec.mjs";
import {
  pmCellToCents,
  pmCellToIsoDate,
  pmNormalizeHeader
} from "./sheetCells.mjs";
import {
  isIsoDate
} from "./reconcile.mjs";
import {
  CheckList
} from "./money.mjs";

// packages/core/src/property/templates.ts
function verifyTemplateWorkbook(sheets, bytes) {
  const checks = new CheckList();
  const read = readXlsx(bytes);
  checks.equal("sheets", "The workbook has the expected sheets, in order", sheets.map((s) => s.name).join(", "), read.map((s) => s.name).join(", "));
  sheets.forEach((s, i) => {
    const got = read[i];
    const header = (s.rows[0] ?? []).map((c) => String(c ?? "")).join(" | ");
    checks.equal(`header-${i}`, `${s.name}: header row reads back as written`, header, (got?.rows[0] ?? []).slice(0, (s.rows[0] ?? []).length).join(" | "));
    checks.equal(`rows-${i}`, `${s.name}: row count reads back as written`, s.rows.length, got?.rows.length ?? 0);
  });
  let formulas = false;
  for (const s of sheets) for (const row of s.rows) for (const c of row) if (typeof c === "string" && /^=/.test(c)) formulas = true;
  checks.that("values-only", "The workbook holds values only, no formulas", !formulas);
  return checks.all;
}

// packages/core/src/bookkeeping/bankRecWorkbook.ts
var BK_BANK_REC_SHEETS = ["Reconciliation", "Outstanding checks", "Deposits in transit", "Adjustments", "Instructions"];
var BK_BANK_REC_CHECK_HEADERS = ["Line", "Check number", "Date", "Payee", "Amount"];
var BK_BANK_REC_DEPOSIT_HEADERS = ["Line", "Date", "Description", "Amount"];
var BK_BANK_REC_ADJUSTMENT_HEADERS = ["Line", "Side", "Add or subtract", "Description", "Amount"];
var LINE_NOTES = {
  depositsTotal: "total of the Deposits in transit sheet",
  checksTotal: "total of the Outstanding checks sheet",
  bankAdded: "Adjustments sheet: Bank rows marked Add",
  bankSubtracted: "Adjustments sheet: Bank rows marked Subtract",
  bookBalance: "the cash account in the ledger",
  bookAdded: "Adjustments sheet: Book rows marked Add",
  bookSubtracted: "Adjustments sheet: Book rows marked Subtract"
};
var BK_BANK_REC_SUMMARY_LINES = [
  ["account", "Account or business name"],
  ["statementDate", "Statement date"],
  ...BK_BANK_REC_LINE_KEYS.map((key) => [key, LINE_NOTES[key] ? `${BK_BANK_REC_LINE_LABELS[key]} (${LINE_NOTES[key]})` : BK_BANK_REC_LINE_LABELS[key]])
];
var WRITTEN_LABELS = {
  depositsTotal: "deposits in transit total",
  checksTotal: "outstanding checks total",
  bankAdded: "total of bank corrections added",
  bankSubtracted: "total of bank corrections subtracted",
  adjustedBank: "adjusted bank balance",
  bookAdded: "total of book adjustments added",
  bookSubtracted: "total of book adjustments subtracted",
  adjustedBook: "adjusted book balance",
  difference: "difference between the adjusted bank and adjusted book balances"
};
var WRITTEN_KEYS = BK_BANK_REC_LINE_KEYS.filter((key) => key !== "statementBalance" && key !== "bookBalance");
var LESS_KEYS = /* @__PURE__ */ new Set(["checksTotal", "bankSubtracted", "bookSubtracted"]);
var MAX_ROWS = 200;
var tidy = (text) => text.trim().replace(/\s+/g, " ");
function count(value, label) {
  if (!Number.isSafeInteger(value) || value < 1 || value > MAX_ROWS) throw new Error(`${label} must be a whole number from 1 to ${MAX_ROWS}.`);
  return value;
}
function bkBankRecTemplateRowCounts(o) {
  return {
    checkRows: count(o.checkRows, "The number of outstanding check rows"),
    depositRows: count(o.depositRows, "The number of deposit in transit rows"),
    bankCorrectionRows: count(o.bankCorrectionRows, "The number of bank correction rows"),
    bookAdjustmentRows: count(o.bookAdjustmentRows, "The number of book adjustment rows")
  };
}
function bkBankRecTemplateSheets(o) {
  if (o.statementDate !== "" && !isIsoDate(o.statementDate)) throw new Error("The statement date is not a valid date.");
  const rows = bkBankRecTemplateRowCounts(o);
  const filled = { account: tidy(o.account), statementDate: o.statementDate };
  return [
    { name: BK_BANK_REC_SHEETS[0], rows: [["Item", "Value"], ...BK_BANK_REC_SUMMARY_LINES.map(([key, label]) => [label, filled[key] ?? ""])], money: [], widths: [78, 24] },
    { name: BK_BANK_REC_SHEETS[1], rows: [[...BK_BANK_REC_CHECK_HEADERS], ...Array.from({ length: rows.checkRows }, (_, i) => [i + 1, "", "", "", ""])], money: [], widths: [8, 16, 14, 36, 16] },
    { name: BK_BANK_REC_SHEETS[2], rows: [[...BK_BANK_REC_DEPOSIT_HEADERS], ...Array.from({ length: rows.depositRows }, (_, i) => [i + 1, "", "", ""])], money: [], widths: [8, 14, 40, 16] },
    {
      name: BK_BANK_REC_SHEETS[3],
      rows: [
        [...BK_BANK_REC_ADJUSTMENT_HEADERS],
        ...Array.from({ length: rows.bankCorrectionRows }, (_, i) => [i + 1, "Bank", "", "", ""]),
        ...Array.from({ length: rows.bookAdjustmentRows }, (_, i) => [rows.bankCorrectionRows + i + 1, "Book", "", "", ""])
      ],
      money: [],
      widths: [8, 10, 18, 44, 16]
    },
    {
      name: BK_BANK_REC_SHEETS[4],
      rows: [
        ["How this workbook is laid out"],
        ["Reconciliation: the account or business name, the statement date, the statement ending balance, and the book balance. The lines for totals, the two adjusted balances, and the difference are there to be written in by hand."],
        ["Outstanding checks: one row per check recorded in the books that is not on the bank statement yet. Amounts are positive numbers."],
        ["Deposits in transit: one row per deposit recorded in the books that is not on the bank statement yet. Amounts are positive numbers."],
        ["Adjustments: one row per item that changes one of the two balances. Side says which one: Bank for a correction to the statement balance; Book for an item not yet in the books (interest, a bank fee, a returned item) or a correction to the books."],
        ["Add or subtract says which way a row on the Adjustments sheet moves its balance: type Add or Subtract. Amounts are positive numbers; a reversal is a row of its own with the other word."],
        ["Adjusted bank balance = statement ending balance + deposits in transit − outstanding checks + bank corrections added − bank corrections subtracted."],
        ["Adjusted book balance = book balance + book adjustments added − book adjustments subtracted."],
        ["Amounts are plain numbers. This workbook holds values only and contains no formulas, so nothing in it calculates."],
        [`The bank reconciliation tool ${o.toolUrl ? `at ${o.toolUrl}` : "on the same site"} opens this workbook, works out both adjusted balances and the difference to the cent, and shows the checks it ran.`],
        ["A numbered row with nothing typed in it is skipped. Add more rows under the last one on any list sheet."]
      ],
      money: [],
      widths: [120]
    }
  ];
}
function sideRuns(sides) {
  const runs = [];
  for (const side of sides) {
    const last = runs[runs.length - 1];
    if (last && last.side === side) last.count++;
    else runs.push({ side, count: 1 });
  }
  return runs.map((r) => `${r.count} ${r.side === "" ? "blank" : r.side}`).join(", ");
}
function bkVerifyBankRecTemplate(o, bytes) {
  const want = bkBankRecTemplateRowCounts(o);
  const checks = new CheckList();
  checks.addAll(verifyTemplateWorkbook(bkBankRecTemplateSheets(o), bytes));
  const read = readXlsx(bytes);
  const [summary, outstanding, deposits, adjustments, instructions] = [read[0], read[1], read[2], read[3], read[4]];
  const cell = (sheet, row, col) => sheet?.rows[row]?.[col] ?? "";
  checks.equal("summary-lines", "The Reconciliation sheet has every line, in order", BK_BANK_REC_SUMMARY_LINES.map(([, label]) => label).join(" | "), (summary?.rows ?? []).slice(1).map((r) => r[0] ?? "").join(" | "));
  checks.equal("account", "The account or business name reads back as typed", tidy(o.account), cell(summary, 1, 1));
  checks.equal("statement-date", "The statement date reads back as typed", o.statementDate, cell(summary, 2, 1));
  const amountsBlank = (summary?.rows ?? []).slice(3).every((r) => (r[1] ?? "") === "");
  checks.that("summary-blank", "Every amount on the Reconciliation sheet is left blank to fill in", amountsBlank);
  const lists = [
    ["checks", outstanding, BK_BANK_REC_SHEETS[1]],
    ["deposits", deposits, BK_BANK_REC_SHEETS[2]],
    ["adjustments", adjustments, BK_BANK_REC_SHEETS[3]]
  ];
  for (const [id, sheet, title] of lists) {
    const body = (sheet?.rows ?? []).slice(1);
    checks.that(`${id}-numbered`, `${title}: the rows are numbered from 1`, body.length > 0 && body.every((r, i) => r[0] === String(i + 1)));
  }
  checks.equal(
    "adjustments-sides",
    "Adjustments: the rows arrive marked Bank, then Book, as many of each as asked for",
    `${want.bankCorrectionRows} Bank, ${want.bookAdjustmentRows} Book`,
    sideRuns((adjustments?.rows ?? []).slice(1).map((r) => r[1] ?? ""))
  );
  let typed = 0;
  for (const [id, sheet] of lists) {
    const skip = id === "adjustments" ? 2 : 1;
    for (const row of (sheet?.rows ?? []).slice(1)) typed += row.slice(skip).filter((c) => c !== "").length;
  }
  checks.that("lists-blank", "Every list row is blank apart from its number and, on the Adjustments sheet, its side", typed === 0, `${typed} cell(s) on the list sheets are already filled in`);
  checks.that("instructions", "The Instructions sheet is there", (instructions?.rows.length ?? 0) >= 6);
  let formulas = 0;
  for (const s of read) for (const row of s.rows) for (const c of row) if (/^=/.test(c)) formulas++;
  checks.that("read-back-values-only", "Read back from the file, no cell holds a formula", formulas === 0, `${formulas} cell(s) start with an equals sign`);
  return checks.all;
}
function stem(label) {
  return pmNormalizeHeader(label.replace(/\([^)]*\)/g, " "));
}
function findSheet(sheets, name) {
  const want = pmNormalizeHeader(name);
  const found = sheets.filter((s) => pmNormalizeHeader(s.name) === want);
  if (found.length === 0) throw new Error(`This workbook has no sheet named "${name}". It needs these four: ${BK_BANK_REC_SHEETS.slice(0, 4).join(", ")}.`);
  if (found.length > 1) throw new Error(`This workbook has more than one sheet named "${name}".`);
  return found[0];
}
var TOTAL_WORD = /^(grand |sub ?)?totals?:?$/i;
var CHECK_COLUMNS = {
  amount: ["amount", "check amount"],
  date: ["date", "check date"],
  number: ["check number", "check no", "check num", "check", "number", "reference", "ref"],
  payee: ["payee", "paid to", "pay to", "description", "memo", "name", "note"]
};
var DEPOSIT_COLUMNS = {
  amount: ["amount", "deposit amount"],
  date: ["date", "deposit date"],
  description: ["description", "memo", "note", "details", "reference", "source"]
};
var ADJUSTMENT_COLUMNS = {
  amount: ["amount"],
  side: ["side", "bank or book"],
  direction: ["add or subtract", "add subtract", "direction", "plus or minus"],
  description: ["description", "memo", "note", "details", "reason"]
};
var SIDES = /* @__PURE__ */ new Map([["bank", "bank"], ["book", "book"], ["books", "book"]]);
var DIRECTIONS = /* @__PURE__ */ new Map([["add", "add"], ["plus", "add"], ["+", "add"], ["subtract", "subtract"], ["less", "subtract"], ["minus", "subtract"], ["-", "subtract"], ["−", "subtract"]]);
function matchColumns(header, synonyms) {
  const roles = Object.keys(synonyms);
  const names = header.map((c) => pmNormalizeHeader(c));
  const found = Object.fromEntries(roles.map((r) => [r, -1]));
  const taken = /* @__PURE__ */ new Set();
  for (const exact of [true, false]) {
    for (const role of roles) {
      if (found[role] >= 0) continue;
      search: for (const syn of synonyms[role]) {
        for (let i = 0; i < names.length; i++) {
          const name = names[i];
          if (taken.has(i) || name === "") continue;
          if (exact ? name === syn : ` ${name} `.includes(` ${syn} `)) {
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
var matched = (columns) => Object.values(columns).filter((c) => c >= 0).length;
function readList(sheet, spec, outcome, item) {
  const rows = sheet.rows.map((row) => row.map((c) => String(c ?? "").trim()));
  let headerRow = Math.max(0, rows.findIndex((r) => r.some((c) => c !== "")));
  let columns = matchColumns(rows[headerRow] ?? [], spec.synonyms);
  rows.slice(0, 25).forEach((row, i) => {
    const candidate = matchColumns(row, spec.synonyms);
    if (matched(candidate) > matched(columns)) {
      columns = candidate;
      headerRow = i;
    }
  });
  const header = rows[headerRow] ?? [];
  const quiet = /* @__PURE__ */ new Set([header.findIndex((c) => pmNormalizeHeader(c) === "line"), spec.prefilled ? columns[spec.prefilled] : -1]);
  const body = rows.map((row, i) => ({ row, rowNumber: i + 1 })).filter(({ row }, i) => i > headerRow && row.some((c, j) => c !== "" && !quiet.has(j)));
  if (body.length === 0) return [];
  for (const role of spec.required) {
    if (columns[role] >= 0) continue;
    const names = header.filter(Boolean);
    const foundText = names.length ? `headers found: ${names.slice(0, 12).join(", ")}` : "the header row is empty";
    const wanted = role === "direction" ? "Add or subtract" : `${role.charAt(0).toUpperCase()}${role.slice(1)}`;
    throw new Error(`Sheet "${sheet.name}": no "${wanted}" column could be identified (${foundText}). Its header row needs these columns: ${spec.headers.filter((h) => h !== "Line").join(", ")}.`);
  }
  const dateCol = columns.date ?? -1;
  const items = [];
  for (const { row, rowNumber } of body) {
    const cell = (role) => columns[role] >= 0 ? row[columns[role]] ?? "" : "";
    const hasDate = dateCol >= 0 && (row[dateCol] ?? "") !== "";
    if (!hasDate && row.some((c) => TOTAL_WORD.test(c))) {
      outcome.totalRows++;
      continue;
    }
    const reasons = [];
    const made = item(cell, (reason) => void reasons.push(reason));
    if (reasons.length) outcome.problems.push({ sheet: sheet.name, rowNumber, reason: reasons.join("; ") });
    else items.push(made);
  }
  return items;
}
function amountCell(raw, fail) {
  if (raw === "") {
    fail("no amount");
    return 0;
  }
  try {
    return pmCellToCents(raw);
  } catch {
    fail(`the amount "${raw}" could not be read`);
    return 0;
  }
}
function dateCell(raw, fail) {
  if (raw === "") return "";
  try {
    return pmCellToIsoDate(raw);
  } catch {
    fail(`the date "${raw}" could not be read`);
    return "";
  }
}
function bkReadBankRecWorkbook(sheets) {
  const summary = findSheet(sheets, BK_BANK_REC_SHEETS[0]);
  const outstanding = findSheet(sheets, BK_BANK_REC_SHEETS[1]);
  const deposits = findSheet(sheets, BK_BANK_REC_SHEETS[2]);
  const adjustments = findSheet(sheets, BK_BANK_REC_SHEETS[3]);
  const byStem = new Map(BK_BANK_REC_SUMMARY_LINES.map(([key, label]) => [stem(label), key]));
  const raw = /* @__PURE__ */ new Map();
  summary.rows.forEach((row, i) => {
    const key = byStem.get(stem(String(row[0] ?? "")));
    if (!key) return;
    if (raw.has(key)) throw new Error(`The ${BK_BANK_REC_SHEETS[0]} sheet has two rows labelled "${String(row[0]).trim()}" (the second is row ${i + 1}).`);
    raw.set(key, String(row[1] ?? "").trim());
  });
  const amount = (key) => {
    const text = raw.get(key) ?? "";
    if (text === "") return void 0;
    try {
      return pmCellToCents(text);
    } catch {
      throw new Error(`"${BK_BANK_REC_LINE_LABELS[key]}" on the ${BK_BANK_REC_SHEETS[0]} sheet is not an amount: "${text}".`);
    }
  };
  const statementBalance = amount("statementBalance");
  if (statementBalance === void 0) throw new Error(`Type the statement ending balance on the ${BK_BANK_REC_SHEETS[0]} sheet.`);
  const bookBalance = amount("bookBalance");
  if (bookBalance === void 0) throw new Error(`Type the book balance on the ${BK_BANK_REC_SHEETS[0]} sheet.`);
  let statementDate = "";
  const rawDate = raw.get("statementDate") ?? "";
  if (rawDate !== "") {
    try {
      statementDate = pmCellToIsoDate(rawDate);
    } catch {
      throw new Error(`The statement date on the ${BK_BANK_REC_SHEETS[0]} sheet could not be read: "${rawDate}".`);
    }
  }
  const written = {};
  for (const key of WRITTEN_KEYS) {
    const value = amount(key);
    if (value !== void 0) written[key] = value;
  }
  const outcome = { problems: [], totalRows: 0 };
  const outstandingChecks = readList(outstanding, { synonyms: CHECK_COLUMNS, required: ["amount"], headers: BK_BANK_REC_CHECK_HEADERS }, outcome, (cell, fail) => {
    const value = amountCell(cell("amount"), fail);
    return { number: cell("number"), date: dateCell(cell("date"), fail), payee: cell("payee"), amount: value };
  });
  const depositsInTransit = readList(deposits, { synonyms: DEPOSIT_COLUMNS, required: ["amount"], headers: BK_BANK_REC_DEPOSIT_HEADERS }, outcome, (cell, fail) => {
    const value = amountCell(cell("amount"), fail);
    return { date: dateCell(cell("date"), fail), description: cell("description"), amount: value };
  });
  const sided = readList(
    adjustments,
    { synonyms: ADJUSTMENT_COLUMNS, required: ["amount", "side", "direction"], headers: BK_BANK_REC_ADJUSTMENT_HEADERS, prefilled: "side" },
    outcome,
    (cell, fail) => {
      const rawSide = cell("side");
      const side = SIDES.get(rawSide.toLowerCase());
      if (rawSide === "") fail("no side (Bank or Book)");
      else if (!side) fail(`the side "${rawSide}" is not Bank or Book`);
      const rawDirection = cell("direction");
      const direction = DIRECTIONS.get(rawDirection.toLowerCase());
      if (rawDirection === "") fail("no Add or Subtract");
      else if (!direction) fail(`"${rawDirection}" is not Add or Subtract`);
      const value = amountCell(cell("amount"), fail);
      return { side: side ?? "bank", adjustment: { description: cell("description"), direction: direction ?? "add", amount: value } };
    }
  );
  const input = {
    statementDate,
    statementBalance,
    bookBalance,
    outstandingChecks,
    depositsInTransit,
    bankCorrections: sided.filter((s) => s.side === "bank").map((s) => s.adjustment),
    bookAdjustments: sided.filter((s) => s.side === "book").map((s) => s.adjustment)
  };
  return { account: tidy(raw.get("account") ?? ""), input, written, problems: outcome.problems, totalRows: outcome.totalRows };
}
function bkBankRecWorkbookChecks(read, r) {
  const checks = new CheckList();
  const first = read.problems[0];
  checks.that("workbook-rows-read", "Every filled row on the list sheets was read", read.problems.length === 0, first ? `${read.problems.length} row(s) could not be read and are left out; first: sheet "${first.sheet}" row ${first.rowNumber} (${first.reason})` : void 0);
  const calculated = {
    depositsTotal: r.depositsInTransitTotal,
    checksTotal: r.outstandingChecksTotal,
    bankAdded: r.bankCorrectionsAdded,
    bankSubtracted: r.bankCorrectionsSubtracted,
    adjustedBank: r.adjustedBankBalance,
    bookAdded: r.bookAdjustmentsAdded,
    bookSubtracted: r.bookAdjustmentsSubtracted,
    adjustedBook: r.adjustedBookBalance,
    difference: r.difference
  };
  for (const key of WRITTEN_KEYS) {
    const value = read.written[key];
    if (value === void 0) continue;
    checks.cents(`written-${key}`, `The ${WRITTEN_LABELS[key]} written on the Reconciliation sheet = the calculated figure`, calculated[key], LESS_KEYS.has(key) ? Math.abs(value) : value);
  }
  return checks.all;
}

export {
  BK_BANK_REC_SHEETS,
  BK_BANK_REC_CHECK_HEADERS,
  BK_BANK_REC_DEPOSIT_HEADERS,
  BK_BANK_REC_ADJUSTMENT_HEADERS,
  BK_BANK_REC_SUMMARY_LINES,
  bkBankRecTemplateRowCounts,
  bkBankRecTemplateSheets,
  bkVerifyBankRecTemplate,
  bkReadBankRecWorkbook,
  bkBankRecWorkbookChecks
};
