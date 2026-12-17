// Mathproven agent tools 0.1.12. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  bkLayoutChecks,
  bkLayoutMappingFor,
  bkLayoutSignRule,
  bkRecognizeLayout
} from "./layouts.mjs";
import {
  BK_STATEMENT_ROLES,
  bkCellToIsoDate,
  bkDirectionHeader,
  bkDirectionWord,
  bkFormatDate,
  bkGuessStatementColumns,
  bkHeaderList,
  bkMoneyCell
} from "./cells.mjs";
import {
  readXlsx,
  writeXlsx
} from "./fflate.mjs";
import {
  isIsoDate,
  statementRows,
  verifyBankStatement,
  verifyCardStatement
} from "./reconcile.mjs";
import {
  CheckList,
  assertCents,
  formatUSD,
  parseAmount,
  sum,
  toDecimal
} from "./money.mjs";

// packages/core/src/bookkeeping/balanceSteps.ts
function bkFileOrderWords(order) {
  return order === "newest-first" ? "newest first" : "oldest first";
}
function bkBalanceSteps(transactions, prefer) {
  const withBalance = transactions.map((t, i) => ({ t, i })).filter((x) => x.t.balance !== void 0);
  const fits = { "oldest-first": 0, "newest-first": 0 };
  const pairs = [];
  for (let k = 0; k + 1 < withBalance.length; k++) {
    const a = withBalance[k];
    const b = withBalance[k + 1];
    let after = 0n;
    for (let j = a.i + 1; j <= b.i; j++) after += BigInt(transactions[j].amount);
    let from = 0n;
    for (let j = a.i; j < b.i; j++) from += BigInt(transactions[j].amount);
    const oldest = BigInt(a.t.balance) + after;
    const newest = BigInt(b.t.balance) + from;
    if (oldest === BigInt(b.t.balance)) fits["oldest-first"] += 1;
    if (newest === BigInt(a.t.balance)) fits["newest-first"] += 1;
    pairs.push({ above: a.i, below: b.i, oldest, newest });
  }
  const checks = new CheckList();
  const steps = pairs.length;
  if (steps === 0) return { order: null, printed: withBalance.length, steps, fits, misses: [], checks: [] };
  let order;
  if (fits["newest-first"] !== fits["oldest-first"]) order = fits["newest-first"] > fits["oldest-first"] ? "newest-first" : "oldest-first";
  else {
    const first2 = transactions[0].date;
    const last = transactions[transactions.length - 1].date;
    order = first2 !== last ? first2 > last ? "newest-first" : "oldest-first" : prefer ?? "oldest-first";
  }
  const misses = [];
  for (const p of pairs) {
    if (order === "oldest-first") {
      const b = transactions[p.below];
      if (BigInt(b.balance) !== p.oldest) misses.push({ rowNumber: b.rowNumber, printed: b.balance, expected: Number(p.oldest) });
    } else {
      const a = transactions[p.above];
      if (BigInt(a.balance) !== p.newest) misses.push({ rowNumber: a.rowNumber, printed: a.balance, expected: Number(p.newest) });
    }
  }
  const first = misses[0];
  checks.that(
    "balance-steps",
    `Each running balance in the file follows from the one next to it, in the file's own order (${bkFileOrderWords(order)}, ${steps} step${steps === 1 ? "" : "s"})`,
    misses.length === 0,
    first === void 0 ? void 0 : `${misses.length} of ${steps} steps do not follow; first: row ${first.rowNumber} prints ${formatUSD(first.printed)}, the row next to it and the amounts give ${formatUSD(first.expected)}`
  );
  return { order, printed: withBalance.length, steps, fits, misses, checks: checks.all };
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
function unguardCell(value) {
  return value.startsWith("'") && FORMULA_START.test(value.slice(1)) ? value.slice(1) : value;
}
function sumCsvColumn(csv, header) {
  const rows = parseCsv(csv);
  const head = rows[0];
  if (!head) throw new Error("CSV is empty");
  const col = head.indexOf(header);
  if (col < 0) throw new Error(`CSV has no column "${header}"`);
  let total = 0;
  for (const row of rows.slice(1)) {
    const cell = row[col];
    if (cell === void 0 || cell === "") continue;
    total += parseAmount(unguardCell(cell));
  }
  return total;
}

// packages/core/src/bookkeeping/importCsv.ts
function bkSplitImportCsv(statement, options = {}) {
  const maxRows = options.maxRows ?? 1e3;
  const dateFormat = options.dateFormat ?? "mdy";
  const columns = options.columns ?? "signed";
  if (statement.transactions.length === 0) {
    throw new Error("The statement has no transactions to write.");
  }
  if (!Number.isSafeInteger(maxRows) || maxRows < 1 || maxRows > 1e5) {
    throw new Error("Rows per file must be a whole number from 1 to 100,000.");
  }
  const files = [];
  const checks = new CheckList();
  let totalAmount = 0;
  for (let i = 0; i < statement.transactions.length; i += maxRows) {
    const chunk = statement.transactions.slice(i, i + maxRows);
    const rows = [];
    if (columns === "signed") {
      rows.push(["Date", "Description", "Amount"]);
      for (const t of chunk) {
        bkFormatDate(t.date, dateFormat);
        rows.push([bkFormatDate(t.date, dateFormat), t.description, toDecimal(t.amount)]);
      }
    } else {
      rows.push(["Date", "Description", "Debit", "Credit"]);
      for (const t of chunk) {
        bkFormatDate(t.date, dateFormat);
        if (t.amount > 0) {
          rows.push([bkFormatDate(t.date, dateFormat), t.description, "", toDecimal(t.amount)]);
        } else if (t.amount < 0) {
          rows.push([bkFormatDate(t.date, dateFormat), t.description, toDecimal(-t.amount), ""]);
        } else {
          rows.push([bkFormatDate(t.date, dateFormat), t.description, "", "0.00"]);
        }
      }
    }
    const csv = toCsv(rows);
    const count = chunk.length;
    let sum3;
    if (columns === "signed") {
      sum3 = sumCsvColumn(csv, "Amount");
    } else {
      const creditSum = sumCsvColumn(csv, "Credit");
      const debitSum = sumCsvColumn(csv, "Debit");
      sum3 = creditSum - debitSum;
    }
    files.push({
      index: files.length + 1,
      rows,
      csv,
      count,
      sum: sum3
    });
    totalAmount += chunk.reduce((a, t) => a + t.amount, 0);
  }
  checks.equal("split-files", "The number of files is what the row limit calls for", Math.ceil(statement.transactions.length / maxRows), files.length);
  const rowsReadBack = files.map((f) => parseCsv(f.csv).length - 1);
  checks.that("split-max", `No file has more than ${maxRows} transaction rows`, rowsReadBack.every((n) => n <= maxRows));
  checks.equal("split-count", "Rows in the files add up to the transaction count", statement.transactions.length, rowsReadBack.reduce((a, n) => a + n, 0));
  checks.cents("split-sum", "Amounts in the files add up to the statement total", totalAmount, files.reduce((a, f) => a + f.sum, 0));
  return {
    maxRows,
    dateFormat,
    columns,
    files,
    checks: checks.all
  };
}

// packages/core/src/bookkeeping/ofxRead.ts
function bkReadOfx(text) {
  const at = text.search(/<OFX>/i);
  if (at < 0) throw new Error("This is not an OFX file: it has no <OFX> section.");
  const header = {};
  for (const line of text.slice(0, at).split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (line.trim() === "" || colon < 0) continue;
    header[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  const unescape = (value) => value.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const readDate = (tag, value) => {
    const m = /^(\d{4})(\d{2})(\d{2})/.exec(value);
    const iso = m ? `${m[1]}-${m[2]}-${m[3]}` : "";
    if (!isIsoDate(iso)) throw new Error(`The file has a date that cannot be read in ${tag}: "${value}".`);
    return iso;
  };
  const readAmount = (tag, value) => {
    try {
      return parseAmount(value);
    } catch {
      throw new Error(`The file has an amount that cannot be read in ${tag}: "${value}".`);
    }
  };
  const file = { header, currency: "", bankId: "", accountId: "", accountType: "", start: "", end: "", transactions: [], ledgerBalance: 0, ledgerDate: "" };
  let hasLedgerBalance = false;
  let txn = null;
  let txnCount = 0;
  const open = [];
  let lastElement = "";
  const body = text.slice(at);
  const tags = /<(\/?)([^<>\s]+)>([^<]*)/g;
  for (let m = tags.exec(body); m !== null; m = tags.exec(body)) {
    const closing = m[1] === "/";
    const tag = m[2].toUpperCase();
    const raw = m[3].trim();
    const inside = open[open.length - 1] ?? "";
    if (closing) {
      if (tag === lastElement) {
        lastElement = "";
        continue;
      }
      lastElement = "";
      if (tag !== inside) throw new Error(`The file closes ${tag} where ${inside || "nothing"} is open.`);
      open.pop();
      if (tag === "STMTTRN" && txn !== null) {
        if (txn.date === null || txn.amount === null || txn.fitId === null) throw new Error(`Transaction ${txnCount} in the file has no date, amount, or id.`);
        file.transactions.push({ type: txn.type, date: txn.date, amount: txn.amount, fitId: txn.fitId, name: txn.name, memo: txn.memo });
        txn = null;
      }
      continue;
    }
    if (raw === "") {
      lastElement = "";
      open.push(tag);
      if (tag === "STMTTRN") {
        txnCount += 1;
        txn = { type: "", date: null, amount: null, fitId: null, name: "", memo: "" };
      }
      continue;
    }
    lastElement = tag;
    const value = unescape(raw);
    if (tag === "CURDEF" && file.currency === "") file.currency = value;
    else if (tag === "BANKID" && file.bankId === "") file.bankId = value;
    else if (tag === "ACCTID" && file.accountId === "") file.accountId = value;
    else if (tag === "ACCTTYPE" && file.accountType === "") file.accountType = value;
    else if (tag === "DTSTART" && open.includes("BANKTRANLIST")) file.start = readDate(tag, raw);
    else if (tag === "DTEND" && open.includes("BANKTRANLIST")) file.end = readDate(tag, raw);
    else if (inside === "STMTTRN" && txn !== null) {
      if (tag === "TRNTYPE") txn.type = value;
      else if (tag === "DTPOSTED") txn.date = readDate(tag, raw);
      else if (tag === "TRNAMT") txn.amount = readAmount(tag, raw);
      else if (tag === "FITID") txn.fitId = value;
      else if (tag === "NAME") txn.name = value;
      else if (tag === "MEMO") txn.memo = value;
    } else if (inside === "LEDGERBAL") {
      if (tag === "BALAMT") {
        file.ledgerBalance = readAmount(tag, raw);
        hasLedgerBalance = true;
      } else if (tag === "DTASOF") file.ledgerDate = readDate(tag, raw);
    }
  }
  const stillOpen = open[open.length - 1];
  if (stillOpen !== void 0) throw new Error(`The file ends while ${stillOpen} is still open.`);
  if (!hasLedgerBalance) throw new Error("The file has no ledger balance.");
  return file;
}

// packages/core/src/bookkeeping/ofxWrite.ts
var BK_OFX_ACCOUNT_TYPES = ["CHECKING", "SAVINGS", "MONEYMRKT", "CREDITLINE"];
function bkOfxClean(text) {
  return text.replace(/\s+/g, " ").trim().replace(/[^\x20-\x7e]/g, "?");
}
function bkOfxEscape(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function bkOfxDate(iso) {
  if (!isIsoDate(iso)) throw new Error(`"${iso}" is not a valid date, so it cannot be written to the file.`);
  return iso.replace(/-/g, "");
}
function bkFitIds(transactions) {
  const perDay = /* @__PURE__ */ new Map();
  return transactions.map((t) => {
    const day = bkOfxDate(t.date);
    const seq = (perDay.get(day) ?? 0) + 1;
    perDay.set(day, seq);
    return `${day}.${String(seq).padStart(3, "0")}.${t.amount < 0 ? "N" : ""}${Math.abs(t.amount)}`;
  });
}
function bkStatementPeriod(s) {
  const dates = s.transactions.map((t) => t.date).filter(isIsoDate).sort();
  const start = s.periodStart ?? dates[0];
  const end = s.periodEnd ?? dates[dates.length - 1];
  if (!start || !end) throw new Error("The statement has no dates to work out its period from.");
  return { start, end };
}
function bkWriteOfx(statement, options = {}) {
  if (statement.transactions.length === 0) throw new Error("The statement has no transactions to write.");
  const bankId = options.bankId ?? "000000000";
  if (!/^[A-Za-z0-9]{1,9}$/.test(bankId)) throw new Error("The bank id must be 1 to 9 letters or digits.");
  const accountId = options.accountId ?? "0000";
  if (!/^[A-Za-z0-9-]{1,22}$/.test(accountId)) throw new Error("The account id must be 1 to 22 letters, digits, or hyphens.");
  const accountType = options.accountType ?? "CHECKING";
  if (!BK_OFX_ACCOUNT_TYPES.includes(accountType)) throw new Error(`"${accountType}" is not an account type this file format has.`);
  const currency = options.currency ?? "USD";
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("The currency must be three capital letters, such as USD.");
  const intuBid = options.intuBid;
  if (intuBid !== void 0 && !/^\d{1,10}$/.test(intuBid)) throw new Error("The institution id must be 1 to 10 digits.");
  const period = bkStatementPeriod(statement);
  const serverDate = options.generatedOn ?? period.end;
  const fitIds = bkFitIds(statement.transactions);
  const lines = [];
  lines.push("OFXHEADER:100");
  lines.push("DATA:OFXSGML");
  lines.push("VERSION:102");
  lines.push("SECURITY:NONE");
  lines.push("ENCODING:USASCII");
  lines.push("CHARSET:1252");
  lines.push("COMPRESSION:NONE");
  lines.push("OLDFILEUID:NONE");
  lines.push("NEWFILEUID:NONE");
  lines.push("");
  lines.push("<OFX>");
  lines.push("<SIGNONMSGSRSV1>");
  lines.push("<SONRS>");
  lines.push("<STATUS>");
  lines.push("<CODE>0");
  lines.push("<SEVERITY>INFO");
  lines.push("</STATUS>");
  lines.push(`<DTSERVER>${bkOfxDate(serverDate)}120000`);
  lines.push("<LANGUAGE>ENG");
  if (intuBid !== void 0) {
    lines.push(`<INTU.BID>${intuBid}`);
  }
  lines.push("</SONRS>");
  lines.push("</SIGNONMSGSRSV1>");
  lines.push("<BANKMSGSRSV1>");
  lines.push("<STMTTRNRS>");
  lines.push("<TRNUID>1");
  lines.push("<STATUS>");
  lines.push("<CODE>0");
  lines.push("<SEVERITY>INFO");
  lines.push("</STATUS>");
  lines.push("<STMTRS>");
  lines.push(`<CURDEF>${currency}`);
  lines.push("<BANKACCTFROM>");
  lines.push(`<BANKID>${bankId}`);
  lines.push(`<ACCTID>${accountId}`);
  lines.push(`<ACCTTYPE>${accountType}`);
  lines.push("</BANKACCTFROM>");
  lines.push("<BANKTRANLIST>");
  lines.push(`<DTSTART>${bkOfxDate(period.start)}`);
  lines.push(`<DTEND>${bkOfxDate(period.end)}`);
  for (let i = 0; i < statement.transactions.length; i++) {
    const t = statement.transactions[i];
    const fitId = fitIds[i];
    const cleanDesc = bkOfxClean(t.description);
    const name = cleanDesc.substring(0, 32).trim() || "No description";
    const memo = cleanDesc.length > 32 ? cleanDesc.substring(0, 255).trim() : void 0;
    lines.push("<STMTTRN>");
    lines.push(`<TRNTYPE>${t.amount > 0 ? "CREDIT" : "DEBIT"}`);
    lines.push(`<DTPOSTED>${bkOfxDate(t.date)}`);
    lines.push(`<TRNAMT>${toDecimal(t.amount)}`);
    lines.push(`<FITID>${fitId}`);
    lines.push(`<NAME>${bkOfxEscape(name)}`);
    if (memo !== void 0) {
      lines.push(`<MEMO>${bkOfxEscape(memo)}`);
    }
    lines.push("</STMTTRN>");
  }
  lines.push("</BANKTRANLIST>");
  lines.push("<LEDGERBAL>");
  lines.push(`<BALAMT>${toDecimal(statement.closingBalance)}`);
  lines.push(`<DTASOF>${bkOfxDate(period.end)}`);
  lines.push("</LEDGERBAL>");
  lines.push("</STMTRS>");
  lines.push("</STMTTRNRS>");
  lines.push("</BANKMSGSRSV1>");
  lines.push("</OFX>");
  return lines.join("\r\n") + "\r\n";
}

// packages/core/src/bookkeeping/ofxExport.ts
function bkVerifyOfx(statement, ofxText) {
  const checks = new CheckList();
  let file;
  try {
    file = bkReadOfx(ofxText);
  } catch (err) {
    checks.that("ofx-readable", "The OFX file can be read back", false, err instanceof Error ? err.message : "The file could not be read back.");
    return checks.all;
  }
  checks.that("ofx-readable", "The OFX file can be read back", true);
  const txns = statement.transactions;
  checks.equal("ofx-count", "The OFX file has the same number of transactions as the statement", txns.length, file.transactions.length);
  let different = 0;
  let firstDifferent = "";
  txns.forEach((t, i) => {
    const got = file.transactions[i];
    const text = bkOfxClean(t.description);
    const name = text.slice(0, 32).trim() || "No description";
    const memo = text.length > 32 ? text.slice(0, 255).trim() : "";
    const same = got !== void 0 && got.date === t.date && got.amount === t.amount && got.name === name && got.memo === memo && got.type === (t.amount > 0 ? "CREDIT" : "DEBIT");
    if (!same) {
      different++;
      if (!firstDifferent) firstDifferent = `transaction ${i + 1} (${t.date})`;
    }
  });
  checks.that("ofx-transactions", "Every transaction in the OFX file has the statement’s date, amount, and description, in the same order", different === 0, `${different} differ; first: ${firstDifferent}`);
  checks.cents("ofx-total", "Transactions in the OFX file add up to the statement total", sum(txns.map((t) => t.amount)), Number(file.transactions.reduce((a, t) => a + BigInt(t.amount), 0n)));
  const ids = file.transactions.map((t) => t.fitId);
  checks.that("ofx-fitid-unique", "Every transaction id (FITID) in the OFX file is different", new Set(ids).size === ids.length && ids.every((id) => id !== ""), `${ids.length - new Set(ids).size} id(s) are repeated`);
  checks.cents("ofx-ledger-balance", "Ledger balance in the OFX file = closing balance", statement.closingBalance, file.ledgerBalance);
  return checks.all;
}
function bkExportStatement(statement, ofxOptions = {}, csvOptions = {}) {
  const ofx = bkWriteOfx(statement, ofxOptions);
  const csv = bkSplitImportCsv(statement, csvOptions);
  return { ofx, csv, checks: [...bkVerifyOfx(statement, ofx), ...csv.checks] };
}

// packages/core/src/bookkeeping/ofxPlus.ts
var FITID_OK = /^[A-Za-z0-9._-]{1,255}$/;
var CHECKNUM_OK = /^[A-Za-z0-9]{1,12}$/;
function bkWriteOfxPlus(statement, options = {}) {
  const { form = "bank", fitIds, checkNumbers, ...rest } = options;
  const n = statement.transactions.length;
  if (fitIds !== void 0 && fitIds.length !== n) throw new Error("One transaction id is needed for each transaction.");
  if (checkNumbers !== void 0 && checkNumbers.length !== n) throw new Error("One check number (or a blank) is needed for each transaction.");
  fitIds?.forEach((id, i) => {
    if (!FITID_OK.test(id)) throw new Error(`Transaction ${i + 1}'s id "${id}" cannot be written: it must be 1 to 255 letters, digits, dots, dashes or underscores.`);
  });
  checkNumbers?.forEach((c, i) => {
    if (c !== "" && !CHECKNUM_OK.test(c)) throw new Error(`Transaction ${i + 1}'s check number "${c}" cannot be written: it must be 1 to 12 letters or digits.`);
  });
  const { bankId: _bankId, accountType: _accountType, ...cardRest } = rest;
  const base = bkWriteOfx(statement, form === "card" ? cardRest : rest);
  const lines = base.split("\r\n");
  if (lines[lines.length - 1] === "") lines.pop();
  const RENAME = {
    "<BANKMSGSRSV1>": "<CREDITCARDMSGSRSV1>",
    "</BANKMSGSRSV1>": "</CREDITCARDMSGSRSV1>",
    "<STMTTRNRS>": "<CCSTMTTRNRS>",
    "</STMTTRNRS>": "</CCSTMTTRNRS>",
    "<STMTRS>": "<CCSTMTRS>",
    "</STMTRS>": "</CCSTMTRS>"
  };
  const out = [];
  let txn = -1;
  let fitLines = 0;
  for (let k = 0; k < lines.length; k++) {
    const line = lines[k];
    if (line === "<STMTTRN>") txn++;
    if (line.startsWith("<FITID>") && txn >= 0) {
      fitLines++;
      out.push(fitIds ? `<FITID>${fitIds[txn]}` : line);
      const check = checkNumbers?.[txn] ?? "";
      if (check !== "") out.push(`<CHECKNUM>${check}`);
      continue;
    }
    if (form === "card") {
      const renamed = RENAME[line];
      if (renamed !== void 0) {
        out.push(renamed);
        continue;
      }
      if (line === "<BANKACCTFROM>") {
        const account = lines[k + 2] ?? "";
        if (!account.startsWith("<ACCTID>") || lines[k + 4] !== "</BANKACCTFROM>") throw new Error("The OFX text could not be written in its card form.");
        out.push("<CCACCTFROM>", account, "</CCACCTFROM>");
        k += 4;
        continue;
      }
    }
    out.push(line);
  }
  if (fitLines !== n) throw new Error("The OFX text could not be written with its transaction ids.");
  return out.join("\r\n") + "\r\n";
}
function bkReadOfxExtras(text) {
  const has = (tag) => new RegExp(`<${tag}>`, "i").test(text);
  const form = has("CCSTMTRS") && has("CCACCTFROM") && !has("BANKACCTFROM") && !has("STMTRS") ? "card" : has("STMTRS") && has("BANKACCTFROM") && !has("CCSTMTRS") && !has("CCACCTFROM") ? "bank" : null;
  const checkNumbers = [...text.matchAll(/<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi)].map((m) => {
    const c = /<CHECKNUM>([^<\r\n]*)/i.exec(m[1]);
    return c ? c[1].trim() : "";
  });
  return { form, checkNumbers };
}
function bkVerifyOfxPlus(statement, text, options = {}) {
  const checks = new CheckList();
  const base = bkVerifyOfx(statement, text);
  checks.addAll(base);
  if (!base.find((c) => c.id === "ofx-readable")?.passed) return checks.all;
  const file = bkReadOfx(text);
  const extras = bkReadOfxExtras(text);
  const form = options.form ?? "bank";
  checks.that(
    "ofx-form",
    form === "card" ? "The OFX file is a credit card statement (a card account, charges as money out)" : "The OFX file is a bank account statement",
    extras.form === form,
    `the file reads as ${extras.form === null ? "neither form" : `a ${extras.form} statement`}`
  );
  if (options.fitIds !== void 0) {
    const ids = options.fitIds;
    const wrong = ids.map((id, i) => file.transactions[i]?.fitId === id ? -1 : i).filter((i) => i >= 0);
    checks.that("ofx-ids", "Every transaction id in the OFX file is the one chosen for it", wrong.length === 0 && file.transactions.length === ids.length, `${wrong.length} differ; first: transaction ${(wrong[0] ?? 0) + 1}`);
  }
  const numbers = options.checkNumbers;
  if (numbers !== void 0 && numbers.some((c) => c !== "")) {
    const given = numbers.filter((c) => c !== "").length;
    const wrong = numbers.map((c, i) => (extras.checkNumbers[i] ?? "") === c ? -1 : i).filter((i) => i >= 0);
    const extra = extras.checkNumbers.length - numbers.length;
    checks.that(
      "ofx-check-numbers",
      `Every check number is in the OFX file on its own transaction (${given} check number${given === 1 ? "" : "s"})`,
      wrong.length === 0 && extra === 0,
      wrong.length ? `${wrong.length} transaction(s) differ; first: transaction ${wrong[0] + 1}, expected "${numbers[wrong[0]]}", read "${extras.checkNumbers[wrong[0]] ?? ""}"` : `the file has ${extras.checkNumbers.length} transactions, the statement ${numbers.length}`
    );
  }
  return checks.all;
}

// packages/core/src/bookkeeping/statementBuild.ts
function bkBuildStatement(input) {
  if (input.transactions.length === 0) throw new Error("No transactions were read. Check the header row and the column mapping.");
  if (input.openingBalance !== void 0) assertCents(input.openingBalance, "The opening balance");
  if (input.closingBalance !== void 0) assertCents(input.closingBalance, "The closing balance");
  for (const t of input.transactions) assertCents(t.amount, `The amount on row ${t.rowNumber}`);
  const kind = input.kind === "card" ? "card" : "bank";
  const problems = input.problems === void 0 ? [] : input.problems;
  const given = input.transactions;
  const firstDate = given[0].date;
  const lastDate = given[given.length - 1].date;
  const newestFirst = isIsoDate(firstDate) && isIsoDate(lastDate) && firstDate > lastDate;
  const reversed = input.order === "reverse" || (input.order === void 0 || input.order === "auto") && newestFirst;
  const ordered = reversed ? [...given].reverse() : [...given];
  const first = ordered[0];
  const last = ordered[ordered.length - 1];
  let openingBalance;
  let openingSource;
  if (input.openingBalance !== void 0) {
    openingBalance = input.openingBalance;
    openingSource = "typed";
  } else {
    if (first.balance === void 0) throw new Error("Enter the opening balance. The file has no running balance on the first transaction to work it out from.");
    openingBalance = first.balance - first.amount;
    openingSource = "balance-column";
  }
  let closingBalance;
  let closingSource;
  if (input.closingBalance !== void 0) {
    closingBalance = input.closingBalance;
    closingSource = "typed";
  } else {
    if (last.balance === void 0) throw new Error("Enter the closing balance. The file has no running balance on the last transaction to take it from.");
    closingBalance = last.balance;
    closingSource = "balance-column";
  }
  const statement = {
    openingBalance,
    closingBalance,
    transactions: ordered.map((t) => t.balance === void 0 ? { date: t.date, description: t.description, amount: t.amount } : { date: t.date, description: t.description, amount: t.amount, balance: t.balance })
  };
  if (input.periodStart !== void 0) statement.periodStart = input.periodStart;
  if (input.periodEnd !== void 0) statement.periodEnd = input.periodEnd;
  if (kind === "bank" && input.summary !== void 0) statement.summary = input.summary;
  const amounts = statement.transactions.map((t) => t.amount);
  const moneyIn = sum(amounts.filter((a) => a > 0));
  const paidOut = sum(amounts.filter((a) => a < 0));
  const moneyOut = paidOut === 0 ? 0 : -paidOut;
  const totals = { count: amounts.length, moneyIn, moneyOut, net: moneyIn - moneyOut };
  const table = statementRows(statement);
  const checks = new CheckList();
  const firstProblem = problems[0];
  checks.that(
    "rows-read",
    "Every row with data in the file was read",
    problems.length === 0,
    firstProblem === void 0 ? void 0 : `${problems.length} row(s) could not be read and are not in the result; first: row ${firstProblem.rowNumber}: ${firstProblem.reason}`
  );
  if (kind === "bank") checks.addAll(verifyBankStatement(statement));
  else {
    const card = { previousBalance: openingBalance, newBalance: closingBalance, transactions: statement.transactions };
    const typed = input.cardSummary;
    if (typed === void 0) checks.addAll(verifyCardStatement(card));
    else {
      const summary = {};
      if (typed.paymentsAndCredits !== void 0) summary.payments = typed.paymentsAndCredits;
      if (typed.charges !== void 0) summary.purchases = typed.charges;
      checks.addAll(verifyCardStatement({ ...card, summary }));
    }
    checks.addAll(verifyBankStatement(statement).filter((c) => c.id !== "balance"));
  }
  let inBig = 0n;
  let outBig = 0n;
  for (const a of amounts) {
    if (a > 0) inBig += BigInt(a);
    else outBig += BigInt(-a);
  }
  checks.cents("second-pass", "Money in − money out = closing − opening balance, added a second way", closingBalance - openingBalance, Number(inBig - outBig));
  checks.cents("export-total", "The export table, read back, has the same total as the transactions", sum(amounts), sumCsvColumn(toCsv(table), "Amount"));
  checks.cents("export-closing", "The last balance in the export table = closing balance", closingBalance, parseAmount(String(table[table.length - 1][3])));
  let outOfOrder = 0;
  let before = "";
  for (const t of statement.transactions) {
    if (!isIsoDate(t.date)) continue;
    if (before !== "" && t.date < before) outOfOrder += 1;
    before = t.date;
  }
  checks.that("date-order", "Transactions are in date order", outOfOrder === 0, `${outOfOrder} transaction(s) are dated earlier than the one before`, "warning");
  const stated = input.balanceLines ?? [];
  if (stated.length > 0) {
    const wrong = stated.filter((b) => b.balance !== (b.side === "opening" ? openingBalance : closingBalance));
    const first2 = wrong[0];
    checks.that(
      "balance-lines",
      "The file's own beginning and ending balance lines agree with its transactions",
      wrong.length === 0,
      first2 === void 0 ? void 0 : `${wrong.length} balance line(s) disagree; first: row ${first2.rowNumber} says ${formatUSD(first2.balance)}, the transactions give ${formatUSD(first2.side === "opening" ? openingBalance : closingBalance)}`
    );
  }
  return { kind, statement, openingSource, closingSource, reversed, totals, table, checks: checks.all };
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

// packages/core/src/bookkeeping/bankExport.ts
var plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
function bkExportBase(rows, page, options = {}) {
  const chosenKind = options.kind === "card" ? "card" : options.kind === "bank" ? "bank" : void 0;
  const status = bkExportLayoutStatus(rows, page, chosenKind, options.mapping?.flipSigns);
  const recognised = status.recognised;
  const layout = options.readAs === "guess" ? null : status.layout;
  const kind = layout ? page.chooseKind && chosenKind ? chosenKind : layout.layout.kind : chosenKind ?? page.kind ?? "bank";
  const defaultMapping = layout ? bkLayoutMappingFor(layout, kind) : bkGuessStatementColumns(rows);
  const mapping = options.mapping ?? (options.dateOrder ? { ...defaultMapping, dateOrder: options.dateOrder } : defaultMapping);
  const extract = bkReadStatementRows(rows, mapping, kind);
  const prefer = layout && page.listOrder ? page.listOrder : void 0;
  const steps = extract.transactions.filter((t) => t.balance !== void 0).length >= 2 ? bkBalanceSteps(extract.transactions, prefer) : null;
  let order = options.order ?? "auto";
  let orderFrom = "dates";
  let undecided = false;
  if (order === "auto" && steps && steps.steps > 0 && steps.order) {
    const fitOld = steps.fits["oldest-first"];
    const fitNew = steps.fits["newest-first"];
    const txns = extract.transactions;
    const sameDate = (txns[0]?.date ?? "") === (txns[txns.length - 1]?.date ?? "");
    if (fitOld !== fitNew && steps.fits[steps.order] > 0) {
      order = steps.order === "newest-first" ? "reverse" : "asWritten";
      orderFrom = "balances";
    } else if (fitOld === fitNew && fitOld > 0) {
      undecided = true;
      order = steps.order === "newest-first" ? "reverse" : "asWritten";
      orderFrom = !sameDate ? "dates" : prefer ? "layout" : "written";
    }
  }
  const result = bkBuildStatement({
    kind,
    transactions: extract.transactions,
    problems: extract.problems,
    ...extract.balanceLines ? { balanceLines: extract.balanceLines } : {},
    order,
    ...options.openingBalance !== void 0 ? { openingBalance: options.openingBalance } : {},
    ...options.closingBalance !== void 0 ? { closingBalance: options.closingBalance } : {}
  });
  const ordered = result.reversed ? [...extract.transactions].reverse() : extract.transactions;
  const extraCols = Object.entries(layout?.extra ?? {});
  const out = ordered.map((t, i) => {
    const line = rows[t.rowNumber - 1] ?? [];
    const extra = {};
    for (const [key, col] of extraCols) extra[key] = line[col] ?? "";
    const row = { rowNumber: t.rowNumber, date: t.date, description: t.description, amount: t.amount, balance: parseAmount(String(result.table[i + 1][3])), extra };
    if (t.balance !== void 0) row.fileBalance = t.balance;
    return row;
  });
  const checks = new CheckList();
  checks.addAll(result.checks);
  if (layout) checks.addAll(bkLayoutChecks(layout, rows, extract, kind));
  if (steps) checks.addAll(steps.checks);
  if (undecided && steps?.order) {
    const used = orderFrom === "layout" ? `the layout's own order was used: ${bkFileOrderWords(steps.order)}, as ${page.bank} lists its rows` : orderFrom === "dates" ? `the dates were used: ${bkFileOrderWords(steps.order)}` : "the rows were kept oldest first, as written";
    const n = steps.fits["oldest-first"];
    const fitsAll = n === steps.steps;
    checks.that(
      "row-order",
      "The order of the rows can be told from the running balances",
      false,
      `${fitsAll ? "both orders fit the balances" : `the balances fit both orders on the same number of steps (${n} of ${steps.steps})`} (amounts that cancel), so ${used}; check the order against the statement`,
      "warning"
    );
  }
  if (recognised && !status.own) {
    checks.that(
      "page-layout",
      `The file is in ${/^[AEIOU]/i.test(page.bank) ? "an" : "a"} ${page.bank} export layout this page reads`,
      false,
      `this file is in another export layout, which this page does not read; the statement converter (/bookkeeping/statement-to-excel/) recognises it and reads it with its own columns and checks`
    );
  }
  const wrong = [];
  out.forEach((r, i) => {
    const line = rows[r.rowNumber - 1];
    const s = result.statement.transactions[i];
    let date = "";
    try {
      date = bkCellToIsoDate((line?.[mapping.columns.date] ?? "").trim(), mapping.dateOrder);
    } catch {
      date = "";
    }
    const description = mapping.columns.description < 0 ? "" : (line?.[mapping.columns.description] ?? "").trim();
    if (date !== r.date || date !== s.date || description !== s.description || r.amount !== s.amount) wrong.push(r.rowNumber);
  });
  const distinct = new Set(out.map((r) => r.rowNumber)).size === out.length;
  checks.that(
    "row-numbers",
    `Each transaction keeps the row number of its own line in the file (${plural(out.length, "row")}, date and description read again from that line)`,
    wrong.length === 0 && distinct,
    wrong.length ? `${wrong.length} row number(s) point at another line; first: row ${wrong[0]}` : "a row number is used twice"
  );
  const notes = [];
  if (result.reversed) {
    const why = orderFrom === "balances" ? "its running balances run that way" : orderFrom === "layout" ? `as ${page.bank} lists its rows; the balances cannot tell` : "by its dates";
    notes.push(`The file lists the newest transaction first (${why}); the rows were put oldest first.`);
  }
  const balanceLines = extract.balanceLines?.length ?? 0;
  if (extract.ignoredRows - balanceLines > 0) notes.push(`${plural(extract.ignoredRows - balanceLines, "row")} with no date and no amount (titles or notes) left out.`);
  if (balanceLines > 0) notes.push(`${plural(balanceLines, "dated balance line (the file's own beginning or ending balance) was", "dated balance lines (the file's own beginning and ending balances) were")} checked against the transactions and not counted as transactions.`);
  return { recognised, layout, context: layout !== null && status.context, kind, mapping, extract, steps, result, rows: out, notes, checks: checks.all };
}
function bkExportLayoutStatus(rows, page, kind, flipSigns) {
  const recognised = bkRecognizeLayout(rows);
  const a = /^[AEIOU]/i.test(page.bank) ? "an" : "a";
  if (recognised && page.own.includes(recognised.layout.id)) {
    const rule = bkLayoutSignRule(recognised, page.chooseKind ? kind ?? recognised.layout.kind : recognised.layout.kind, flipSigns);
    return { recognised, layout: recognised, own: true, context: false, line: `Recognised: ${recognised.layout.name}. ${rule}` };
  }
  const context = recognised ? null : page.context?.(rows) ?? null;
  if (context) return { recognised, layout: context.match, own: true, context: true, line: context.line };
  const found = recognised ? "" : ` (${bkHeaderList(rows, bkGuessStatementColumns(rows).headerRow)})`;
  return {
    recognised,
    layout: null,
    own: false,
    context: false,
    line: `This file is not in ${a} ${page.bank} export layout this page reads${found}, so its columns were matched from its header words and the checks only ${a} ${page.bank} export has are not run.`
  };
}
function bkAccountView(result) {
  const s = result.statement;
  if (result.kind === "bank") return s;
  const neg = (c) => c === 0 ? 0 : -c;
  return {
    openingBalance: neg(s.openingBalance),
    closingBalance: neg(s.closingBalance),
    transactions: s.transactions.map((t) => ({ date: t.date, description: t.description, amount: neg(t.amount) })),
    ...s.periodStart !== void 0 ? { periodStart: s.periodStart } : {},
    ...s.periodEnd !== void 0 ? { periodEnd: s.periodEnd } : {}
  };
}
function bkExportFiles(base, rows, options = {}) {
  const statement = bkAccountView(base.result);
  const form = base.kind === "card" ? "card" : "bank";
  const fitIds = options.fitIds ? [...options.fitIds] : bkFitIds(statement.transactions);
  const ofxOptions = { ...options.ofx ?? {}, form, ...options.fitIds ? { fitIds: options.fitIds } : {}, ...options.checkNumbers ? { checkNumbers: options.checkNumbers } : {} };
  if (form === "card") {
    delete ofxOptions.accountType;
    delete ofxOptions.bankId;
  }
  const ofx = bkWriteOfxPlus(statement, ofxOptions);
  const checks = new CheckList();
  checks.addAll(bkVerifyOfxPlus(statement, ofx, { form, ...options.fitIds ? { fitIds: options.fitIds } : {}, ...options.checkNumbers ? { checkNumbers: options.checkNumbers } : {} }));
  const layout = base.layout;
  const amountCol = layout?.mapping.columns.amount ?? -1;
  if (layout && amountCol >= 0) {
    const asWritten = !bkLayoutMappingFor(layout, "bank").flipSigns;
    let file = null;
    try {
      file = bkReadOfx(ofx);
    } catch {
      file = null;
    }
    const wrong = [];
    base.rows.forEach((r, i) => {
      let cell;
      try {
        cell = bkMoneyCell(rows[r.rowNumber - 1]?.[amountCol]);
      } catch {
        cell = void 0;
      }
      const want = cell === void 0 ? void 0 : asWritten ? cell : cell === 0 ? 0 : -cell;
      if (file === null || want === void 0 || file.transactions[i]?.amount !== want) wrong.push(r.rowNumber);
    });
    checks.that(
      "ofx-signs-as-written",
      asWritten ? `Each amount in the OFX file is the export's own amount, with its sign as written (${plural(base.rows.length, "row")})` : `Each amount in the OFX file is the export's own amount with its sign turned round, so a charge is money out (${plural(base.rows.length, "row")})`,
      wrong.length === 0,
      `${wrong.length} differ; first: row ${wrong[0] ?? ""}`
    );
  }
  const csv = bkSplitImportCsv(statement, { maxRows: 1e5, dateFormat: "mdy", columns: "signed" });
  const CSV_LABELS = { "split-count": "The CSV file, read back, has one row per transaction", "split-sum": "The amounts in the CSV file, read back, add up to the statement total" };
  for (const c of csv.checks) if (CSV_LABELS[c.id] !== void 0) checks.add({ ...c, label: CSV_LABELS[c.id] });
  return { statement, form, ofx, fitIds, csv, checks: checks.all };
}
function bkExportSheet(name, base, columns) {
  return {
    name,
    rows: [columns.map((c) => c.header), ...base.rows.map((r) => columns.map((c) => c.cell(r)))],
    money: columns.filter((c) => c.money).map((c) => c.header)
  };
}
function bkPlainColumns(base) {
  const cols = [
    { header: "Row in file", cell: (r) => r.rowNumber },
    { header: "Date", cell: (r) => r.date },
    { header: "Description", cell: (r) => r.description },
    { header: "Amount", money: true, cell: (r) => toDecimal(r.amount) }
  ];
  if (base.rows.some((r) => r.fileBalance !== void 0)) cols.push({ header: "Balance in the file", money: true, cell: (r) => r.fileBalance === void 0 ? "" : toDecimal(r.fileBalance) });
  cols.push({ header: base.kind === "card" ? "Balance owed" : "Balance", money: true, cell: (r) => toDecimal(r.balance) });
  return cols;
}
function bkBalancesSheet(base) {
  const s = base.result.statement;
  const t = base.result.totals;
  const card = base.kind === "card";
  return {
    name: "Balances",
    rows: [
      ["Item", "Amount"],
      [card ? "Previous balance" : "Opening balance", toDecimal(s.openingBalance)],
      [card ? "Charges" : "Money in", toDecimal(t.moneyIn)],
      [card ? "Payments and credits" : "Money out", toDecimal(t.moneyOut)],
      [card ? "New balance" : "Closing balance", toDecimal(s.closingBalance)]
    ],
    money: ["Amount"]
  };
}
var DECIMAL_2 = /^-?\d+\.\d{2}$/;
function bkWorkbookReadBack(sheets) {
  const read = readXlsx(writeXlsx(sheets.map((s) => ({ name: s.name, rows: s.rows, money: s.money }))));
  let cells = 0;
  const wrong = [];
  sheets.forEach((s, k) => {
    const back = read[k]?.rows ?? [];
    const money = new Set(s.money.map((h) => (s.rows[0] ?? []).indexOf(h)).filter((i) => i >= 0));
    s.rows.forEach((row, r) => {
      row.forEach((cell, c) => {
        if (cell === null || cell === void 0 || cell === "") return;
        cells++;
        const got = back[r]?.[c] ?? "";
        const text = String(cell);
        const same = r > 0 && money.has(c) && DECIMAL_2.test(text) ? /^-?\d+(\.\d{1,2})?$/.test(got) && parseAmount(got) === parseAmount(text) : got === text;
        if (!same) wrong.push(`${s.name} row ${r + 1} column ${c + 1}`);
      });
    });
  });
  const checks = new CheckList();
  checks.that("workbook-read-back", `The Excel workbook, read back, holds every cell as written (${plural(sheets.length, "sheet")}, ${plural(cells, "cell")}, line breaks inside a cell included)`, wrong.length === 0 && read.length >= sheets.length, `${wrong.length} cell(s) differ; first: ${wrong[0] ?? "a sheet is missing"}`);
  return { sheets: read.map((s) => s.rows), checks: checks.all };
}

export {
  toCsv,
  parseCsv,
  unguardCell,
  bkReadOfx,
  bkOfxClean,
  bkFitIds,
  bkExportStatement,
  bkBuildStatement,
  bkReadStatementRows,
  bkExportBase,
  bkExportLayoutStatus,
  bkAccountView,
  bkExportFiles,
  bkExportSheet,
  bkPlainColumns,
  bkBalancesSheet,
  bkWorkbookReadBack
};
