// Mathproven agent tools 0.1.12. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  pmCellToCents,
  pmCellToIsoDate,
  pmNormalizeHeader
} from "./sheetCells.mjs";
import {
  isIsoDate
} from "./reconcile.mjs";

// packages/core/src/bookkeeping/cells.ts
function bkCellToIsoDate(raw, order = "mdy") {
  const s = raw.trim();
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(\s.*)?$/.exec(s);
  if (m) return pmCellToIsoDate(order === "dmy" ? `${m[2]}/${m[1]}/${m[3]}` : `${m[1]}/${m[2]}/${m[3]}`);
  return pmCellToIsoDate(s);
}
function bkFormatDate(iso, format) {
  if (!isIsoDate(iso)) throw new Error(`"${iso}" is not a valid date.`);
  const [y, m, d] = iso.split("-");
  return format === "iso" ? iso : format === "mdy" ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
}
function bkMoneyCell(raw, kind = "bank") {
  const s = (raw ?? "").trim();
  if (s === "" || /^[-–—]+$/.test(s)) return void 0;
  return pmCellToCents(s, { crIsNegative: kind === "card" });
}
var BK_STATEMENT_ROLES = ["date", "description", "amount", "debit", "credit", "balance"];
var BK_ROLE_LABELS = {
  date: "Date",
  description: "Description",
  amount: "Amount (one signed column)",
  debit: "Money out (debit or withdrawal column)",
  credit: "Money in (credit or deposit column)",
  balance: "Running balance"
};
var BK_DIRECTION_LABEL = "Debit or Credit word (a column saying Debit or Credit, or DR or CR, beside the one amount column)";
function bkDirectionWord(raw, letters = false) {
  const s = (raw ?? "").trim().toLowerCase();
  if (s === "debit" || s === "dr" || letters && s === "d") return "out";
  return s === "credit" || s === "cr" || letters && s === "c" ? "in" : void 0;
}
function bkDirectionHeader(header) {
  return DIRECTION_HEADERS.includes(pmNormalizeHeader(header ?? ""));
}
var SYNONYMS = {
  date: ["date", "posting date", "posted date", "post date", "transaction date", "trans date", "effective date", "value date"],
  // 'running bal': Bank of America's checking export heads its balance column "Running Bal." (14 Nov 2026)
  balance: ["balance", "running balance", "running bal", "ledger balance", "closing balance", "available balance"],
  debit: ["debit", "debits", "debit amount", "withdrawal", "withdrawals", "withdrawal amount", "money out", "paid out", "charges"],
  credit: ["credit", "credits", "credit amount", "deposit", "deposits", "deposit amount", "money in", "paid in"],
  amount: ["amount", "transaction amount", "amt", "value"],
  description: ["description", "transaction description", "memo", "details", "narrative", "payee", "name", "particulars", "reference"]
};
var ORDER = ["date", "balance", "debit", "credit", "amount", "description"];
function matchHeaders(header) {
  const names = header.map(pmNormalizeHeader);
  const found = Object.fromEntries(ORDER.map((r) => [r, -1]));
  const taken = /* @__PURE__ */ new Set();
  for (const exact of [true, false]) {
    for (const role of ORDER) {
      if (found[role] >= 0) continue;
      search: for (const syn of SYNONYMS[role]) {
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
  if (found.debit >= 0 && found.credit >= 0) found.amount = -1;
  else if (found.amount >= 0) found.debit = found.credit = -1;
  return found;
}
var score = (columns) => Object.values(columns).filter((c) => c >= 0).length;
var SIGNED_AMOUNT = /^[^0-9.]*[-+(−]|[-)−]$|(cr|dr)$/i;
var DIRECTION_HEADERS = ["credit debit indicator", "debit credit indicator", "debit credit", "credit debit", "dr cr", "cr dr", "debit or credit", "credit or debit", "transaction type"];
function bkGuessDirectionColumn(rows, headerRow, columns) {
  if (headerRow < 0 || columns.amount < 0 || columns.debit >= 0 || columns.credit >= 0) return -1;
  for (let r = headerRow + 1; r < rows.length; r++) {
    if (SIGNED_AMOUNT.test((rows[r][columns.amount] ?? "").trim())) return -1;
  }
  const names = (rows[headerRow] ?? []).map(pmNormalizeHeader);
  const used = new Set(Object.values(columns).filter((c) => c >= 0));
  for (const wanted of DIRECTION_HEADERS) {
    for (let i = 0; i < names.length; i++) {
      if (used.has(i) || names[i] !== wanted) continue;
      let words = 0;
      let other = false;
      for (let r = headerRow + 1; r < rows.length && !other; r++) {
        const text = (rows[r][i] ?? "").trim();
        if (text === "") continue;
        if (bkDirectionWord(text, true)) words++;
        else other = true;
      }
      if (words > 0 && !other) return i;
    }
  }
  return -1;
}
function bkGuessStatementColumns(rows, atHeaderRow) {
  let headerRow = atHeaderRow ?? Math.max(0, rows.findIndex((r) => r.some((c) => c.trim() !== "")));
  let columns = matchHeaders(rows[headerRow] ?? []);
  if (atHeaderRow === void 0) {
    rows.slice(0, 25).forEach((row, i) => {
      const candidate = matchHeaders(row);
      if (score(candidate) > score(columns)) {
        columns = candidate;
        headerRow = i;
      }
    });
  }
  const direction = bkGuessDirectionColumn(rows, headerRow, columns);
  return { headerRow, columns, dateOrder: "mdy", flipSigns: false, ...direction >= 0 ? { direction } : {} };
}
function bkHeaderList(rows, headerRow) {
  if (headerRow < 0) return "the file has no header row";
  const names = (rows[headerRow] ?? []).map((c) => c.trim()).filter(Boolean);
  if (names.length === 0) return "the header row is empty";
  return `headers found: ${names.slice(0, 12).join(", ")}${names.length > 12 ? ", …" : ""}`;
}

export {
  bkCellToIsoDate,
  bkFormatDate,
  bkMoneyCell,
  BK_STATEMENT_ROLES,
  BK_ROLE_LABELS,
  BK_DIRECTION_LABEL,
  bkDirectionWord,
  bkDirectionHeader,
  bkGuessStatementColumns,
  bkHeaderList
};
