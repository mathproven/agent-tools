// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  CheckList,
  EC_LEDGER_ROLES,
  EC_NO_CURRENCY_PROBLEM,
  EC_SQUARE_TRANSACTIONS_REFUSAL,
  ecCellToIsoDate,
  ecCurrencyCode,
  ecCurrencyCounts,
  ecCurrencyMissing,
  ecCurrencyProblem,
  ecCurrencySetAside,
  ecDefaultCategory,
  ecDescriptionAmount,
  ecFeeLabel,
  ecFileChecks,
  ecFileCurrencies,
  ecGuessLedgerColumns,
  ecHeaderList,
  ecIsSettlementSummary,
  ecIsSquareTransactions,
  ecLineParts,
  ecMoneyCell,
  ecNormalizeType,
  ecRowType,
  ecSettlementCurrenciesRefusal,
  ecUnlistedTypeCounts,
  formatUSD,
  isIsoDate,
  pmAddDays,
  pmCellToCents,
  pmCellToIsoDate,
  pmDaysBetween,
  pmNormalizeHeader,
  toDecimal
} from "./cells.mjs";

// packages/core/src/bookkeeping/cells.ts
function bkCellToIsoDate(raw, order = "mdy") {
  const s = raw.trim();
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(\s.*)?$/.exec(s);
  if (m) return pmCellToIsoDate(order === "dmy" ? `${m[2]}/${m[1]}/${m[3]}` : `${m[1]}/${m[2]}/${m[3]}`);
  return pmCellToIsoDate(s);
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
  const direction2 = bkGuessDirectionColumn(rows, headerRow, columns);
  return { headerRow, columns, dateOrder: "mdy", flipSigns: false, ...direction2 >= 0 ? { direction: direction2 } : {} };
}
function bkHeaderList(rows, headerRow) {
  if (headerRow < 0) return "the file has no header row";
  const names = (rows[headerRow] ?? []).map((c) => c.trim()).filter(Boolean);
  if (names.length === 0) return "the header row is empty";
  return `headers found: ${names.slice(0, 12).join(", ")}${names.length > 12 ? ", …" : ""}`;
}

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

// packages/core/src/ecommerce/ledgerRead.ts
function ecReadLedgerRows(rows, mapping) {
  if (rows.length <= mapping.headerRow + 1) throw new Error("The file has no rows under its header row.");
  const header = rows[mapping.headerRow] ?? [];
  if (ecIsSquareTransactions(header)) throw new Error(EC_SQUARE_TRANSACTIONS_REFUSAL);
  const col = mapping.columns;
  const unlisted = new Set(mapping.unlisted ?? []);
  const needed = [
    [col.date, "Date"],
    [col.type, "Row type"],
    [col.amount, "Amount"]
  ];
  for (const [index, label] of needed) {
    if (index < 0) throw new Error(`No "${label}" column could be identified (${ecHeaderList(rows, mapping.headerRow)}). Choose it in the column mapping.`);
  }
  const used = EC_LEDGER_ROLES.map((role) => col[role]).filter((index) => index >= 0);
  if (new Set(used).size !== used.length) throw new Error("The same column is chosen for two different parts. Each column can be used once.");
  const partColumns = mapping.partColumns ?? [];
  const chosen = ecCurrencyCode(mapping.chosenCurrency ?? "");
  const found = ecFileCurrencies(rows, mapping);
  if (chosen !== "") {
    if (mapping.currency === void 0 || mapping.currency < 0) throw new Error(`A currency was chosen (${chosen}), but the file has no currency column to read it from.`);
    if (!found.some((c) => c.currency === chosen)) throw new Error(`No row is in ${chosen}, the currency chosen. ${found.length ? `The rows are in ${found.map((c) => `${c.currency} (${c.rows} row${c.rows === 1 ? "" : "s"})`).join(", ")}.` : "No row has a currency."}`);
    if (mapping.layout === "settlement-report" && found.length > 1) throw new Error(ecSettlementCurrenciesRefusal(found.map((c) => c.currency)));
  }
  const negate = (cents) => cents === 0 ? 0 : -cents;
  const out = { lines: [], problems: [], ignoredRows: 0, setAside: [] };
  for (let i = mapping.headerRow + 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.every((cell2) => cell2.trim() === "")) continue;
    const cell = (index) => index === void 0 || index < 0 ? "" : (row[index] ?? "").trim();
    const walkFacts = (into) => {
      const quiet = (text) => {
        try {
          return ecMoneyCell(text, mapping.decimalComma);
        } catch {
          return void 0;
        }
      };
      const dateText2 = cell(col.date);
      try {
        if (dateText2 !== "") into.date = ecCellToIsoDate(dateText2, mapping.dateOrder);
      } catch {
      }
      const netValue = quiet(cell(col.net));
      const amountValue = quiet(cell(col.amount));
      const feesValue = quiet(cell(col.fees));
      const fees2 = mapping.feesAreSubtracted ? -(feesValue ?? 0) : feesValue ?? 0;
      const net2 = netValue !== void 0 ? netValue : amountValue !== void 0 ? amountValue + fees2 : void 0;
      if (net2 !== void 0) into.net = net2;
      const balance = quiet(cell(mapping.balanceColumn));
      if (balance !== void 0) into.balance = balance;
      const code = ecCurrencyCode(cell(mapping.currency));
      if (code !== "") into.currency = code;
    };
    const setAside = (typeText2, reason) => {
      const aside = { rowNumber: i + 1, typeText: typeText2, reason };
      walkFacts(aside);
      out.setAside.push(aside);
    };
    const otherCurrency = ecCurrencySetAside(row, mapping, found.length);
    if (otherCurrency !== "") {
      setAside(cell(col.type), otherCurrency);
      continue;
    }
    const reasons = [];
    const money = (text, what) => {
      try {
        return ecMoneyCell(text, mapping.decimalComma);
      } catch {
        reasons.push(`the ${what} "${text}" could not be read`);
        return void 0;
      }
    };
    const readDate = (text) => {
      if (text === "") {
        reasons.push("no date");
        return "";
      }
      try {
        return ecCellToIsoDate(text, mapping.dateOrder);
      } catch {
        reasons.push(`the date "${text}" could not be read`);
        return "";
      }
    };
    const currency = ecCurrencyCode(cell(mapping.currency));
    const currencyProblem = ecCurrencyProblem(row, mapping);
    if (ecIsSettlementSummary(row, mapping)) {
      const depositDate = cell(mapping.depositDateColumn);
      const date2 = readDate(depositDate !== "" ? depositDate : cell(col.date));
      const total = money(cell(mapping.totalColumn), "settlement total");
      if (currencyProblem !== "") reasons.push(currencyProblem);
      if (reasons.length > 0 || total === void 0) {
        out.problems.push({ rowNumber: i + 1, reason: reasons.join("; ") });
        continue;
      }
      const line2 = { rowNumber: i + 1, date: date2, typeText: "Deposit (settlement total)", description: cell(col.description), category: "payout", feeType: "Fees on Deposit (settlement total) rows", amount: negate(total), fees: 0, settlementTotal: true };
      if (currency !== "") line2.currency = currency;
      out.lines.push(line2);
      continue;
    }
    const dateText = cell(col.date);
    const amountText = cell(col.amount);
    const feesText = cell(col.fees);
    const netText = cell(col.net);
    const rowType = ecRowType(row, mapping);
    const typeText = rowType.typeText;
    if (dateText === "" && rowType.baseType === "" && amountText === "" && feesText === "" && netText === "") {
      out.ignoredRows += 1;
      continue;
    }
    if (ecCurrencyMissing(row, mapping) || currencyProblem !== "") {
      const problem = { rowNumber: i + 1, reason: currencyProblem !== "" ? currencyProblem : EC_NO_CURRENCY_PROBLEM };
      const facts = {};
      walkFacts(facts);
      if (facts.date !== void 0) problem.date = facts.date;
      if (facts.net !== void 0) problem.net = facts.net;
      if (facts.balance !== void 0) problem.balance = facts.balance;
      out.problems.push(problem);
      continue;
    }
    if (rowType.setAside) {
      setAside(rowType.baseType, rowType.setAside);
      continue;
    }
    const date = readDate(dateText);
    if (rowType.baseType === "") reasons.push("no row type");
    if (rowType.problem) reasons.push(rowType.problem);
    const amountCell = money(amountText, "amount");
    const feesCell = money(feesText, "fees amount");
    const netCell = money(netText, "net amount");
    const partCells = partColumns.map((p) => money(cell(p.column), `"${p.label}" amount`));
    if (reasons.length > 0) {
      out.problems.push({ rowNumber: i + 1, reason: reasons.join("; ") });
      continue;
    }
    const description = cell(col.description);
    const key = ecNormalizeType(typeText);
    const chosen2 = mapping.categories[key];
    const fallback = chosen2 === void 0 ? ecDefaultCategory(row, mapping, rowType) : void 0;
    const category = chosen2 !== void 0 ? chosen2 : fallback.category;
    const feeType = ecFeeLabel(category, rowType.baseType, description);
    let amount = amountCell === void 0 ? 0 : amountCell;
    let fees = feesCell === void 0 ? 0 : feesCell;
    let net = netCell;
    let parts;
    if (partColumns.length > 0) {
      const split = [];
      partColumns.forEach((p, k) => {
        const value = partCells[k];
        if (value === void 0 || value === 0) return;
        if (p.kind === "tax") split.push({ category: "tax", amount: value });
        else if (p.kind === "fee") split.push({ category: "fee", feeType: p.label, amount: value });
        else if (p.kind === "promotion") split.push({ category: "adjustment", amount: value });
        else {
          const as = p.kind === "shipping" && category === "sale" ? "shipping" : category;
          split.push(as === "fee" ? { category: "fee", feeType, amount: value } : { category: as, amount: value });
        }
      });
      parts = split;
      net = amountCell;
      amount = split.reduce((a, p) => a + p.amount, 0);
    } else {
      if (mapping.feesAreSubtracted) fees = negate(fees);
      if (category === "payout") {
        const written = amountCell === void 0 && feesCell === void 0 && netCell === void 0 ? ecDescriptionAmount(description) : void 0;
        if (written !== void 0) amount = negate(written);
        else if (mapping.payoutsArePositive) {
          amount = negate(amount);
          if (net !== void 0) net = negate(net);
        }
      }
    }
    const line = { rowNumber: i + 1, date, typeText, description, category, feeType, amount: amount === 0 ? 0 : amount, fees: fees === 0 ? 0 : fees };
    if (net !== void 0) line.net = net;
    if (parts) line.parts = parts;
    if (currency !== "") line.currency = currency;
    const payoutId = cell(mapping.payoutId);
    if (payoutId !== "") line.payoutId = payoutId;
    const payoutDateText = cell(mapping.payoutDate);
    if (payoutDateText !== "") {
      try {
        line.payoutDate = ecCellToIsoDate(payoutDateText, mapping.dateOrder);
      } catch {
      }
    }
    const balanceText = cell(mapping.balanceColumn);
    if (balanceText !== "") {
      try {
        const balance = ecMoneyCell(balanceText, mapping.decimalComma);
        if (balance !== void 0) line.balance = balance;
      } catch {
      }
    }
    if (rowType.laterStatus) line.laterStatus = rowType.laterStatus;
    if (unlisted.has(key) || fallback?.unlisted) line.unlistedType = true;
    out.lines.push(line);
  }
  return out;
}

// packages/core/src/ecommerce/stripePayouts.ts
var EC_PAYOUT_BANK_DEFAULT_DAYS = 3;
var EC_PAYOUT_BANK_MAX_DAYS = 31;
var EC_PAYOUT_CARD_FILE_REFUSAL = "A payout is paid into a bank account, so a credit card export is not read here: open the export of the bank account the payouts go to.";
var plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
var CHOSEN_CHECKING = ", read as a checking account at the visitor's choice";
var usd = formatUSD;
var REPORT_COLUMNS = ["reporting category", "automatic payout id", "gross", "fee", "net"];
var REPORT_DATE_COLUMNS = ["automatic payout effective at", "automatic payout effective at utc"];
function ecIsStripePayoutReport(header) {
  const names = new Set(header.map((h) => ecNormalizeType(h)));
  return REPORT_COLUMNS.every((n) => names.has(n)) && REPORT_DATE_COLUMNS.some((n) => names.has(n));
}
var EC_DISPUTE_TYPES = ["dispute", "dispute reversal"];
var isDispute = (line) => line.category === "adjustment" && EC_DISPUTE_TYPES.includes(ecNormalizeType(line.typeText));
function ecPayoutSummaries(lines) {
  const map = /* @__PURE__ */ new Map();
  for (const line of lines) {
    const id = line.payoutId ?? "";
    if (id === "") continue;
    let acc = map.get(id);
    if (!acc) {
      acc = { s: { payoutId: id, payoutDates: [], rows: 0, rowNumbers: [], charges: 0, refunds: 0, disputes: 0, fees: 0, other: 0 }, netCells: 0, netMissing: 0 };
      map.set(id, acc);
    }
    const s = acc.s;
    s.rows += 1;
    s.rowNumbers.push(line.rowNumber);
    if (line.payoutDate && !s.payoutDates.includes(line.payoutDate)) s.payoutDates.push(line.payoutDate);
    const dispute = isDispute(line);
    for (const part of ecLineParts(line)) {
      if (part.category === "payout") s.payoutRow = (s.payoutRow ?? 0) - part.amount;
      else if (part.category === "sale") s.charges += part.amount;
      else if (part.category === "refund") s.refunds += part.amount;
      else if (part.category === "fee") s.fees += part.amount;
      else if (part.category === "adjustment" && dispute) s.disputes += part.amount;
      else s.other += part.amount;
    }
    if (line.category === "payout") acc.netCells += line.fees;
    else if (line.net === void 0) acc.netMissing += 1;
    else acc.netCells += line.net;
  }
  const out = [...map.values()].map(({ s, netCells, netMissing }) => {
    const net = s.charges + s.refunds + s.disputes + s.fees + s.other;
    const summary = { ...s, payoutDate: s.payoutDates.length === 1 ? s.payoutDates[0] : "", net: net === 0 ? 0 : net, amount: s.payoutRow ?? (net === 0 ? 0 : net) };
    if (netMissing === 0) summary.netCells = netCells === 0 ? 0 : netCells;
    return summary;
  });
  return out.sort((a, b) => {
    if (a.payoutDate !== b.payoutDate) return a.payoutDate === "" ? 1 : b.payoutDate === "" ? -1 : a.payoutDate < b.payoutDate ? -1 : 1;
    return a.payoutId < b.payoutId ? -1 : a.payoutId > b.payoutId ? 1 : 0;
  });
}
function cardPaymentRows(layout, rows, extract) {
  const kinds = layout.layout.kinds;
  if (!kinds.includes("card") || !kinds.includes("bank")) return void 0;
  const c = bkLayoutChecks(layout, rows, extract, "card").find((x) => x.id === "layout-payment-sign");
  if (!c) return void 0;
  const worded = /\((\d+) rows? judged\)/.exec(c.label)?.[1] ?? "0";
  const listed = [...(c.detail ?? "").matchAll(/\brow (\d+)/g)].map((m) => `row ${m[1]}`);
  const count = /^(\d+) of /.exec(c.detail ?? "")?.[1] ?? String(listed.length);
  return {
    id: "card-payment-rows",
    label: `No row worded as a card payment (thank you, payment received) reads as money in: the ${layout.layout.name}${ecPayoutSharedCardLayout(layout) ? `${CHOSEN_CHECKING},` : ""} is also a card account's layout (${plural(Number(worded), "row")} worded as one)`,
    passed: c.passed,
    severity: "warning",
    ...c.passed ? {} : { detail: `${count} row(s) worded as a card payment read as money in: ${listed.join(", ")}${Number(count) > listed.length ? ", ..." : ""}. In a card account's export such a row is a payment to the card, never a deposit, and a payout is paid into a bank account.` }
  };
}
var EC_PAYOUT_SAID_CHECKING = ["citi-card", "us-bank"];
function ecPayoutSaidCheckingLayout(layout) {
  return EC_PAYOUT_SAID_CHECKING.includes(layout.id);
}
function ecPayoutSharedCardLayout(match) {
  return ecPayoutSaidCheckingLayout(match.layout);
}
function ecPayoutCheckingChoice(match) {
  return `This ${match.layout.issuer} file is a checking account`;
}
var fileIs = (match) => match.layout.sharedHeader ? `in ${bkLayoutOf(match.layout)}` : `the ${match.layout.name}`;
function ecReadPayoutBankFile(rows, mapping, options = {}) {
  const layout = bkRecognizeLayout(rows);
  if (layout && !layout.layout.kinds.includes("bank")) throw new Error(`This file is the ${layout.layout.name}. ${EC_PAYOUT_CARD_FILE_REFUSAL}`);
  if (layout && ecPayoutSharedCardLayout(layout) && !options.bankIsChecking) {
    throw new Error(`This file is ${fileIs(layout)}, which ${layout.layout.issuer}'s card accounts use too, so it is read only when it is said to be from a checking account ("${ecPayoutCheckingChoice(layout)}"). ${EC_PAYOUT_CARD_FILE_REFUSAL}`);
  }
  const own = layout ? bkLayoutPageMapping(layout, "bank") : null;
  const statusColumn = own?.status ?? -1;
  const given = mapping && own && statusColumn >= 0 && ((mapping.status ?? -1) < 0 || mapping.statusWord === void 0) ? { ...mapping, status: (mapping.status ?? -1) >= 0 ? mapping.status : statusColumn, statusWord: own.statusWord, ...own.statusListed ? { statusListed: own.statusListed } : {} } : mapping;
  const m = given ?? own ?? bkGuessStatementColumns(rows);
  const extract = bkReadStatementRows(rows, m, "bank");
  const checks = layout ? bkLayoutChecks(layout, rows, extract, "bank") : [];
  const card = layout ? cardPaymentRows(layout, rows, extract) : void 0;
  if (card) checks.push(card);
  if (layout && ecPayoutSharedCardLayout(layout)) {
    checks.push({ id: "bank-read-as-checking", label: `The bank file, ${fileIs(layout)}, which card accounts use too, was read as a checking account at the visitor's choice`, passed: true, severity: "warning" });
  }
  const status = layout && (m.status ?? -1) >= 0 ? bkLayoutStatusRule(layout) : null;
  const said = layout && ecPayoutSharedCardLayout(layout) ? ", and it is read as checking because it was said to be one" : "";
  const shared = layout && (card || said) ? ` Card accounts use this layout too${said}${card ? ", so a row worded as a card payment that reads as money in is a warning" : ""}.` : "";
  const line = layout ? `Recognised: ${bkLayoutSaid(layout)}. ${bkLayoutSignRule(layout, "bank", mapping?.flipSigns)}${status ? ` ${status}` : ""}${shared}${mapping ? " The columns were chosen by hand; the layout’s own checks still compare its words and cells with what is read." : ""}` : `Not one of the recognised bank export layouts: the columns were matched from the header words (${bkHeaderList(rows, m.headerRow)}). Check them, and that money in reads as positive.`;
  const readAs = layout ? `${layout.layout.sharedHeader ? bkLayoutOf(layout.layout) : layout.layout.name}${ecPayoutSharedCardLayout(layout) ? CHOSEN_CHECKING : ""}` : "columns matched from the header words";
  return { layout, mapping: m, byHand: mapping !== void 0, extract, line, readAs, pendingNote: bkPendingNote(extract.pending), checks };
}
function ecCheckWindowDays(days) {
  if (!Number.isSafeInteger(days) || days < 0 || days > EC_PAYOUT_BANK_MAX_DAYS) throw new Error(`The number of days a deposit may post after its payout date must be a whole number from 0 to ${EC_PAYOUT_BANK_MAX_DAYS}.`);
  return days;
}
var byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.rowNumber - b.rowNumber;
var inWindow = (payoutDate, bankDate, days) => {
  const d = pmDaysBetween(payoutDate, bankDate);
  return d >= 0 && d <= days;
};
function ecMatchPayoutsToBank(payouts, bankRows, windowDays) {
  ecCheckWindowDays(windowDays);
  const bank = bankRows.filter((b) => b.amount !== 0).sort(byDate);
  const used = /* @__PURE__ */ new Set();
  const matches = [];
  const unmatchedPayouts = [];
  const dated = payouts.filter((p) => p.payoutDate !== "");
  for (const p of payouts) {
    if (p.payoutDate === "") {
      unmatchedPayouts.push({ payout: p, reason: p.payoutDates.length > 1 ? `its rows give ${p.payoutDates.length} payout dates (${p.payoutDates.join(", ")})` : "its rows give no payout date" });
      continue;
    }
    if (p.amount === 0) {
      unmatchedPayouts.push({ payout: p, reason: "it adds up to $0.00, so nothing reaches the bank" });
      continue;
    }
    const candidates = bank.filter((b) => b.amount === p.amount && inWindow(p.payoutDate, b.date, windowDays));
    const free = candidates.find((b) => !used.has(b.rowNumber));
    if (free) {
      used.add(free.rowNumber);
      const rivals = dated.filter((q) => q !== p && q.amount === p.amount && inWindow(q.payoutDate, free.date, windowDays)).length;
      matches.push({ payoutId: p.payoutId, payoutDate: p.payoutDate, amount: p.amount, bank: { ...free }, daysAfter: pmDaysBetween(p.payoutDate, free.date), ambiguous: candidates.length > 1 || rivals > 0 });
      continue;
    }
    const word = p.amount > 0 ? "deposit" : "withdrawal";
    const size = usd(p.amount < 0 ? -p.amount : p.amount);
    if (candidates.length > 0) {
      const which = candidates.length === 1 ? `the bank ${word} of ${size} inside its window was` : `the ${candidates.length} bank ${word}s of ${size} inside its window were`;
      unmatchedPayouts.push({ payout: p, reason: `${which} matched to another payout of the same amount`, taken: true });
      continue;
    }
    const same = bank.filter((b) => b.amount === p.amount);
    let reason = `no bank ${word} of ${size} from ${p.payoutDate} to ${pmAddDays(p.payoutDate, windowDays)}`;
    if (same.length > 0) {
      const nearest = same.reduce((best, b) => Math.abs(pmDaysBetween(p.payoutDate, b.date)) < Math.abs(pmDaysBetween(p.payoutDate, best.date)) ? b : best);
      const days = pmDaysBetween(p.payoutDate, nearest.date);
      reason += `; the nearest of that amount is bank row ${nearest.rowNumber} on ${nearest.date}, ${plural(Math.abs(days), "day")} ${days < 0 ? "before" : "after"} the payout date`;
    }
    unmatchedPayouts.push({ payout: p, reason });
  }
  const unmatchedDeposits = bank.filter((b) => b.amount > 0 && !used.has(b.rowNumber)).map((b) => ({ ...b }));
  return { windowDays, matches, unmatchedPayouts, unmatchedDeposits };
}
function textCents(raw, decimalComma) {
  let s = raw.replace(/\s+/g, "").replace(/−/g, "-");
  if (s === "" || /^[-–—]+$/.test(s)) return 0n;
  let mark = "";
  const tail = /^(.*?)(CR|DR)$/i.exec(s);
  if (tail) {
    mark = tail[2].toUpperCase();
    s = tail[1];
  }
  s = s.replace(/^[A-Za-z]{3}(?=[-+($€£\d.,])/, "").replace(/(?<=[\d.,)])[A-Za-z]{3}$/, "").replace(/[$€£]/g, "");
  let negative = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.endsWith("-")) {
    negative = !negative;
    s = s.slice(0, -1);
  } else if (s.startsWith("+")) s = s.slice(1);
  s = decimalComma ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  const exp = /^(\d*)(?:\.(\d*))?[eE]([+-]?\d{1,2})$/.exec(s);
  if (exp) {
    if (exp[1] === "" && !exp[2]) return null;
    const digits = BigInt(`${exp[1]}${exp[2] ?? ""}` || "0");
    const shift = (exp[2] ?? "").length - Number(exp[3]) - 2;
    let cents2;
    if (shift <= 0) cents2 = digits * 10n ** BigInt(-shift);
    else if (digits % 10n ** BigInt(shift) === 0n) cents2 = digits / 10n ** BigInt(shift);
    else return null;
    if (mark === "CR") negative = false;
    if (mark === "DR") negative = true;
    return negative ? -cents2 : cents2;
  }
  const m = /^(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || m[1] === "" && !m[2]) return null;
  const frac = m[2] ?? "";
  const past = frac.slice(2);
  let up = 0n;
  if (past !== "" && !/^0+$/.test(past)) {
    if (/^0{6,}/.test(past)) up = 0n;
    else if (/^9{6,}/.test(past)) up = 1n;
    else return null;
  }
  const cents = BigInt(m[1] || "0") * 100n + BigInt(frac.slice(0, 2).padEnd(2, "0")) + up;
  if (mark === "CR") negative = false;
  if (mark === "DR") negative = true;
  return negative ? -cents : cents;
}
var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
var isLeap = (y) => y % 4 === 0 && y % 100 !== 0 || y % 400 === 0;
var MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function serialDay(serial) {
  let left = serial - 2;
  let y = 1900;
  while (left >= (isLeap(y) ? 366 : 365)) left -= isLeap(y++) ? 366 : 365;
  let mo = 1;
  const length = (month) => MONTH_DAYS[month - 1] + (month === 2 && isLeap(y) ? 1 : 0);
  while (left >= length(mo)) {
    left -= length(mo);
    mo += 1;
  }
  return [y, mo, left + 1];
}
function textDate(raw, order) {
  const s = raw.trim();
  let y;
  let mo;
  let d;
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/.exec(s);
  const serial = /^(\d{5})(?:\.\d+)?$/.exec(s);
  if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  else if (serial && Number(serial[1]) >= 2e4 && Number(serial[1]) <= 8e4) [y, mo, d] = serialDay(Number(serial[1]));
  else if (m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:\s.*)?$/.exec(s)) {
    const yy = Number(m[3]);
    y = m[3].length === 2 ? yy < 30 ? 2e3 + yy : 1900 + yy : yy;
    [mo, d] = order === "dmy" ? [Number(m[2]), Number(m[1])] : [Number(m[1]), Number(m[2])];
  } else if (m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i.exec(s)) [y, mo, d] = [Number(m[3]), MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, Number(m[2])];
  else if (m = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{4})$/i.exec(s)) [y, mo, d] = [Number(m[3]), MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, Number(m[1])];
  else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > MONTH_DAYS[mo - 1] + (mo === 2 && isLeap(y) ? 1 : 0)) return null;
  return `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function daysApart(from, to) {
  const parts = (date) => [Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10))];
  const dayOfYear = (y, m, d) => {
    let n = d;
    for (let mm = 1; mm < m; mm++) n += MONTH_DAYS[mm - 1] + (mm === 2 && isLeap(y) ? 1 : 0);
    return n;
  };
  const [y1, m1, d1] = parts(from);
  const [y2, m2, d2] = parts(to);
  let years = 0;
  for (let yy = Math.min(y1, y2); yy < Math.max(y1, y2); yy++) years += isLeap(yy) ? 366 : 365;
  return (y2 >= y1 ? years : -years) + dayOfYear(y2, m2, d2) - dayOfYear(y1, m1, d1);
}
function bankLineCents(line, m) {
  const cell = (col) => col === void 0 || col < 0 ? "" : (line[col] ?? "").trim();
  if (m.columns.amount >= 0) {
    const text = cell(m.columns.amount);
    const v = textCents(text, false);
    if (v === null) return null;
    const word = cell(m.direction).toLowerCase();
    if ((m.direction ?? -1) >= 0) {
      const size = v < 0n ? -v : v;
      if (word === "debit" || word === "dr") return -size;
      if (word === "credit" || word === "cr") return size;
      return null;
    }
    return m.flipSigns && !/(CR|DR)$/i.test(text) ? -v : v;
  }
  const out = textCents(cell(m.columns.debit), false);
  const inn = textCents(cell(m.columns.credit), false);
  if (out === null || inn === null) return null;
  return (inn < 0n ? -inn : inn) - (out < 0n ? -out : out);
}
var bucket = (amounts) => ({ count: amounts.length, total: amounts.reduce((a, b) => a + b, 0) });
function ecPayoutsToBank(input) {
  const windowDays = ecCheckWindowDays(input.windowDays ?? EC_PAYOUT_BANK_DEFAULT_DAYS);
  const reportRows = input.reportRows;
  const mapping = input.reportMapping ?? ecGuessLedgerColumns(reportRows);
  if ((mapping.payoutId ?? -1) < 0) {
    throw new Error(`No payout id column (automatic_payout_id, or Payout ID) was found (${ecHeaderList(reportRows, mapping.headerRow)}), so the rows cannot be grouped into payouts. This page reads the itemized payout reconciliation report, whose every row names the payout it was paid out in.`);
  }
  const read = ecReadLedgerRows(reportRows, mapping);
  const recognised = ecIsStripePayoutReport(reportRows[mapping.headerRow] ?? []);
  const withId = read.lines.filter((l) => l.payoutId !== void 0);
  if (withId.length === 0 && read.lines.length > 0) throw new Error("No row carries a payout id, so the rows cannot be grouped into payouts.");
  const noId = read.lines.filter((l) => l.payoutId === void 0);
  let noIdNet = 0;
  for (const l of noId) for (const part of ecLineParts(l)) if (part.category !== "payout") noIdNet += part.amount;
  const bankRead = ecReadPayoutBankFile(input.bankRows, input.bankMapping, { bankIsChecking: input.bankIsChecking === true });
  const bankRows = bankRead.extract.transactions.map((t) => ({ rowNumber: t.rowNumber, date: t.date, description: t.description, amount: t.amount }));
  const payouts = ecPayoutSummaries(read.lines);
  const matching = ecMatchPayoutsToBank(payouts, bankRows, windowDays);
  const { matches, unmatchedPayouts, unmatchedDeposits } = matching;
  const moneyIn = bankRows.filter((b) => b.amount > 0).map((b) => b.amount);
  const moneyOut = bankRows.filter((b) => b.amount < 0).map((b) => b.amount);
  const pending = bankRead.extract.pending?.length ?? 0;
  const notes = [];
  if (read.ignoredRows > 0) notes.push(`${plural(read.ignoredRows, "report row")} with no date, no type and no amount (titles, totals or notes) left out.`);
  const bankIgnored = bankRead.extract.ignoredRows - pending;
  if (bankIgnored > 0) notes.push(`${plural(bankIgnored, "bank row")} with no date and no amount, or a balance line, left out.`);
  if (bankRead.pendingNote) notes.push(`${bankRead.pendingNote} None is matched to a payout.`);
  if (moneyOut.length > 0) notes.push(`${plural(moneyOut.length, "bank row")} of money out (${usd(moneyOut.reduce((a, b) => a + b, 0))}) ${moneyOut.length === 1 ? "is" : "are"} compared only with payouts that take money from the bank.`);
  const result = {
    ...matching,
    report: { recognised, mapping, lines: read.lines.length, read: read.lines, problems: read.problems, ignoredRows: read.ignoredRows, withoutPayout: { rows: noId.length, net: noIdNet } },
    bank: { ...bankRead, moneyIn: bucket(moneyIn), moneyOut: bucket(moneyOut), pending },
    payouts,
    totals: {
      payouts: bucket(payouts.map((p) => p.amount)),
      matched: bucket(matches.map((m) => m.amount)),
      unmatched: bucket(unmatchedPayouts.map((u) => u.payout.amount)),
      unmatchedDeposits: bucket(unmatchedDeposits.map((d) => d.amount))
    },
    notes
  };
  const checks = [...ecVerifyPayoutsToBank(result, input), ...bankRead.checks, ...ecFileChecks({ currencies: ecCurrencyCounts(read.lines), unlistedTypes: ecUnlistedTypeCounts(read.lines) })];
  return { ...result, checks };
}
function ecVerifyPayoutsToBank(r, input) {
  const checks = new CheckList();
  const B = BigInt;
  const { payouts, matches, unmatchedPayouts, windowDays } = r;
  const mapping = r.report.mapping;
  const problems = [...r.report.problems.map((p) => `report row ${p.rowNumber}: ${p.reason}`), ...r.bank.extract.problems.map((p) => `bank row ${p.rowNumber}: ${p.reason}`)];
  checks.that("rows-read", "Every row with data in both files was read", problems.length === 0, `${plural(problems.length, "row")} could not be read and ${problems.length === 1 ? "is" : "are"} not in the result; first: ${problems[0] ?? ""}`);
  const lineAt = new Map(r.report.read.map((l) => [l.rowNumber, l]));
  const withId = r.report.read.filter((l) => l.payoutId !== void 0);
  const placedRows = payouts.flatMap((p) => p.rowNumbers.map((n) => [n, p.payoutId]));
  const rowsOff = placedRows.length !== withId.length || new Set(placedRows.map(([n]) => n)).size !== placedRows.length || placedRows.some(([n, id]) => lineAt.get(n)?.payoutId !== id);
  const partsOff = [];
  const textNet = /* @__PURE__ */ new Map();
  const unreadCells = [];
  for (const p of payouts) {
    let text = 0n;
    for (const n of p.rowNumbers) {
      const row = input.reportRows[n - 1] ?? [];
      const line = lineAt.get(n);
      const cellText = (col) => col < 0 ? "" : row[col] ?? "";
      const amount = textCents(cellText(mapping.columns.amount), mapping.decimalComma === true);
      const fee = textCents(cellText(mapping.columns.fees), mapping.decimalComma === true);
      if (amount === null || fee === null) {
        unreadCells.push(`report row ${n}`);
        continue;
      }
      if (line?.category !== "payout") text += amount;
      text += mapping.feesAreSubtracted ? -fee : fee;
    }
    const parts = B(p.charges) + B(p.refunds) + B(p.disputes) + B(p.fees) + B(p.other);
    textNet.set(p.payoutId, text);
    if (parts !== text || parts !== B(p.net)) partsOff.push(`${p.payoutId}: its parts add up to ${usd(Number(parts))}, its amount and fee cells to ${usd(Number(text))}`);
  }
  checks.that(
    "payout-parts",
    "Each payout's charges, refunds, disputes, fees and other rows add up to its net, worked out again from the text of its rows' amount and fee cells",
    !rowsOff && partsOff.length === 0 && unreadCells.length === 0,
    rowsOff ? "a report row with a payout id is in no payout, in two, or in another payout than its own" : unreadCells.length ? `${plural(unreadCells.length, "cell")} could not be read a second way; first: ${unreadCells[0]}` : `${plural(partsOff.length, "payout")} do not add up; first: ${partsOff[0]}`
  );
  const judged = payouts.filter((p) => p.netCells !== void 0);
  if (mapping.columns.net < 0 || judged.length === 0) {
    checks.that("payout-net-cells", "Each payout's rows' own net cells add up to its net", false, mapping.columns.net < 0 ? "The report has no net column, so no payout was compared with the file’s own net figures: this judged nothing." : "Every payout has a row with a blank net cell, so no payout was compared with the file’s own net figures: this judged nothing.", "warning");
  } else {
    const off = judged.filter((p) => B(p.netCells) !== B(p.net));
    const notJudged = payouts.length - judged.length;
    checks.that(
      "payout-net-cells",
      `Each payout's rows' own net cells add up to its net (${plural(judged.length, "payout")} judged${notJudged ? `; ${notJudged} with a blank net cell not judged` : ""})`,
      off.length === 0,
      `${plural(off.length, "payout")} whose net cells add up to another figure; first: ${off[0]?.payoutId ?? ""}, net cells ${usd(off[0]?.netCells ?? 0)}, rows ${usd(off[0]?.net ?? 0)}`
    );
  }
  const withRow = payouts.filter((p) => p.payoutRow !== void 0);
  if (withRow.length > 0) {
    const off = withRow.filter((p) => B(p.payoutRow) !== B(p.net));
    checks.that("payout-row", "Each payout row equals the net of its payout's other rows", off.length === 0, `${plural(off.length, "payout")} whose payout row differs from the net of its rows; first: ${off[0]?.payoutId ?? ""}, payout row ${usd(off[0]?.payoutRow ?? 0)}, rows ${usd(off[0]?.net ?? 0)}`);
  }
  const undated = payouts.filter((p) => p.payoutDate === "");
  checks.that("payout-dates", "Each payout's rows give one payout date", undated.length === 0, `${plural(undated.length, "payout")} with no single payout date, which cannot be matched by date; first: ${undated[0]?.payoutId ?? ""} (${undated[0] && undated[0].payoutDates.length > 1 ? undated[0].payoutDates.join(", ") : "none"})`);
  const bm = r.bank.mapping;
  const payoutById = new Map(payouts.map((p) => [p.payoutId, p]));
  const rereadOff = [];
  for (const m of matches) {
    const line = input.bankRows[m.bank.rowNumber - 1] ?? [];
    const date = textDate(bm.columns.date < 0 ? "" : line[bm.columns.date] ?? "", bm.dateOrder);
    const cents = bankLineCents(line, bm);
    const p = payoutById.get(m.payoutId);
    const due = p ? p.payoutRow !== void 0 ? B(p.payoutRow) : textNet.get(p.payoutId) : void 0;
    if (!p || due === void 0 || B(p.amount) !== due || cents === null || cents !== B(p.amount) || B(m.amount) !== B(p.amount) || B(m.bank.amount) !== B(p.amount) || date !== m.bank.date) rereadOff.push(`payout ${m.payoutId} and bank row ${m.bank.rowNumber}`);
  }
  checks.that("match-amounts", `Each matched bank row equals its payout to the cent, read again from the text of its own line in the bank file (${plural(matches.length, "match", "matches")})`, rereadOff.length === 0, `${plural(rereadOff.length, "match", "matches")} where the bank line does not hold the payout's amount and date; first: ${rereadOff[0] ?? ""}`);
  const late = matches.filter((m) => {
    const date = payoutById.get(m.payoutId)?.payoutDate ?? "";
    if (!isIsoDate(date) || !isIsoDate(m.bank.date)) return true;
    const days = daysApart(date, m.bank.date);
    return days < 0 || days > windowDays || days !== m.daysAfter;
  });
  checks.that("match-window", `Each matched bank row is dated on its payout date or up to ${plural(windowDays, "day")} after it`, late.length === 0, `${plural(late.length, "match", "matches")} outside the window; first: payout ${late[0]?.payoutId ?? ""}, bank row ${late[0]?.bank.rowNumber ?? ""}`);
  const bankUsed = matches.map((m) => m.bank.rowNumber);
  const payoutUsed = matches.map((m) => m.payoutId);
  const bankRowNumbers = new Set(r.bank.extract.transactions.map((t) => t.rowNumber));
  const strangers = matches.filter((m) => !payoutById.has(m.payoutId) || !bankRowNumbers.has(m.bank.rowNumber));
  checks.that(
    "match-once",
    "No bank row is matched to two payouts, and no payout to two bank rows",
    new Set(bankUsed).size === bankUsed.length && new Set(payoutUsed).size === payoutUsed.length && strangers.length === 0,
    strangers.length ? `a match names a payout or a bank row the files do not have: payout ${strangers[0].payoutId}, bank row ${strangers[0].bank.rowNumber}` : "a bank row or a payout is used twice"
  );
  const placed = [...payoutUsed, ...unmatchedPayouts.map((u) => u.payout.payoutId)];
  const everyOnce = placed.length === payouts.length && new Set(placed).size === placed.length && payouts.every((p) => placed.includes(p.payoutId));
  let allCents = 0n;
  for (const p of payouts) allCents += B(p.amount);
  let matchedCents = 0n;
  for (const m of matches) matchedCents += B(m.bank.amount);
  let notFoundCents = 0n;
  for (const u of unmatchedPayouts) notFoundCents += B(payoutById.get(u.payout.payoutId)?.amount ?? u.payout.amount);
  checks.that(
    "payout-totals",
    "Every payout is either matched or listed as not found, once, and the two add up to all payouts by count and amount",
    everyOnce && matchedCents + notFoundCents === allCents,
    everyOnce ? `matched ${usd(Number(matchedCents))} + not found ${usd(Number(notFoundCents))} is not all payouts, ${usd(Number(allCents))}` : `${placed.length} placed for ${plural(payouts.length, "payout")}`
  );
  const freeRows = r.bank.extract.transactions.filter((t) => t.amount !== 0 && !bankUsed.includes(t.rowNumber));
  const missed = unmatchedPayouts.filter((u) => {
    const p = payoutById.get(u.payout.payoutId) ?? u.payout;
    if (!isIsoDate(p.payoutDate) || p.amount === 0) return false;
    return freeRows.some((b) => {
      if (B(b.amount) !== B(p.amount) || !isIsoDate(b.date)) return false;
      const days = daysApart(p.payoutDate, b.date);
      return days >= 0 && days <= windowDays;
    });
  });
  checks.that("unmatched-have-none", "No payout listed as not found has a free bank row of its amount inside its window", missed.length === 0, `${plural(missed.length, "payout")} could have been matched; first: ${missed[0]?.payout.payoutId ?? ""}`);
  checks.that(
    "payouts-matched",
    "Every payout was matched to a bank row",
    unmatchedPayouts.length === 0,
    `${plural(unmatchedPayouts.length, "payout")} (${usd(Number(notFoundCents))}) with no bank row matched: ${unmatchedPayouts.slice(0, 3).map((u) => `${u.payout.payoutId}: ${u.reason}`).join("; ")}${unmatchedPayouts.length > 3 ? "; ..." : ""}`,
    "warning"
  );
  const ambiguous = matches.filter((m) => m.ambiguous);
  const otherPairs = unmatchedPayouts.filter((u) => u.taken === true);
  checks.that(
    "match-unambiguous",
    "No match was made where another pairing was possible",
    ambiguous.length === 0 && otherPairs.length === 0,
    `${plural(ambiguous.length + otherPairs.length, "payout")} of the same amount ${ambiguous.length + otherPairs.length === 1 ? "shares" : "share"} a window with another payout or bank row, so the pairing is by date order and is worth a look: ${[...ambiguous.map((m) => m.payoutId), ...otherPairs.map((u) => u.payout.payoutId)].slice(0, 5).join(", ")}`,
    "warning"
  );
  const noId = r.report.withoutPayout;
  if (noId.rows > 0) checks.that("rows-without-payout", "Every report row belongs to a payout", false, `${plural(noId.rows, "row")} (${usd(noId.net)}) carry no payout id: they are in no payout here and are not matched to the bank`, "warning");
  return checks.all;
}
function ecPayoutStatus(r, payoutId) {
  const m = r.matches.find((x) => x.payoutId === payoutId);
  if (m) return m.ambiguous ? "Matched (another pairing was possible)" : "Matched";
  const u = r.unmatchedPayouts.find((x) => x.payout.payoutId === payoutId);
  return u ? `Not found: ${u.reason}` : "";
}
function ecPayoutsToBankTables(r) {
  const dec = (c) => toDecimal(c);
  const sum = (pick) => r.payouts.reduce((a, p) => a + pick(p), 0);
  const payouts = [
    ["Payout id", "Payout date", "Rows", "Charges", "Refunds", "Disputes", "Fees", "Other", "Net", "Bank row", "Bank date", "Bank description", "Bank amount", "Days after", "Status"],
    ...r.payouts.map((p) => {
      const m = r.matches.find((x) => x.payoutId === p.payoutId);
      return [p.payoutId, p.payoutDate, p.rows, dec(p.charges), dec(p.refunds), dec(p.disputes), dec(p.fees), dec(p.other), dec(p.net), m ? m.bank.rowNumber : "", m ? m.bank.date : "", m ? m.bank.description : "", m ? dec(m.bank.amount) : "", m ? m.daysAfter : "", ecPayoutStatus(r, p.payoutId)];
    }),
    ["Total", "", sum((p) => p.rows), dec(sum((p) => p.charges)), dec(sum((p) => p.refunds)), dec(sum((p) => p.disputes)), dec(sum((p) => p.fees)), dec(sum((p) => p.other)), dec(sum((p) => p.net)), "", "", "", dec(r.matches.reduce((a, m) => a + m.bank.amount, 0)), "", `${r.matches.length} of ${plural(r.payouts.length, "payout")} matched`]
  ];
  const unmatchedDeposits = [
    ["Row in file", "Date", "Description", "Amount"],
    ...r.unmatchedDeposits.map((d) => [d.rowNumber, d.date, d.description, dec(d.amount)]),
    ...r.unmatchedDeposits.length ? [["Total", "", "", dec(r.totals.unmatchedDeposits.total)]] : []
  ];
  const t = r.totals;
  const summary = [
    ["What", "Count", "Amount"],
    ["Payouts in the report", t.payouts.count, dec(t.payouts.total)],
    ["Matched to a bank row", t.matched.count, dec(t.matched.total)],
    ["Not found in the bank file", t.unmatched.count, dec(t.unmatched.total)],
    ["Money in on the bank file", r.bank.moneyIn.count, dec(r.bank.moneyIn.total)],
    ["Money in not matched to a payout", t.unmatchedDeposits.count, dec(t.unmatchedDeposits.total)],
    ...r.bank.pending ? [["Bank rows set aside by their Status (Pending, Failed or Cancelled), never matched", r.bank.pending, ""]] : [],
    ...r.report.withoutPayout.rows ? [["Report rows in no payout", r.report.withoutPayout.rows, dec(r.report.withoutPayout.net)]] : [],
    [`Bank file read as: ${r.bank.readAs}`, "", ""]
  ];
  return { payouts, unmatchedDeposits, summary };
}

export {
  ecReadLedgerRows,
  BK_STATEMENT_ROLES,
  BK_ROLE_LABELS,
  bkGuessStatementColumns,
  BK_LAYOUTS,
  bkLayoutOf,
  bkRecognizeLayout,
  EC_PAYOUT_BANK_DEFAULT_DAYS,
  EC_PAYOUT_BANK_MAX_DAYS,
  EC_PAYOUT_CARD_FILE_REFUSAL,
  ecIsStripePayoutReport,
  EC_DISPUTE_TYPES,
  ecPayoutSummaries,
  EC_PAYOUT_SAID_CHECKING,
  ecPayoutSaidCheckingLayout,
  ecPayoutSharedCardLayout,
  ecPayoutCheckingChoice,
  ecReadPayoutBankFile,
  ecCheckWindowDays,
  ecMatchPayoutsToBank,
  ecPayoutsToBank,
  ecVerifyPayoutsToBank,
  ecPayoutStatus,
  ecPayoutsToBankTables
};
