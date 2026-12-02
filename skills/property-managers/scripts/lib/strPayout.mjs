// Mathproven agent tools 0.1.8. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  AmountError,
  CheckList,
  assertCents,
  decimalToCents,
  formatUSD,
  parseAmount,
  sum,
  toDecimal
} from "./money.mjs";

// packages/core/src/statements/reconcile.ts
var ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
function isIsoDate(value) {
  if (!ISO_DATE.test(value)) return false;
  const d = /* @__PURE__ */ new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// packages/core/src/property/sheetCells.ts
function pmCellToCents(raw, options = {}) {
  const s = raw.trim().replace(/−/g, "-").replace(/^USD\s*/i, "").replace(/\s*USD$/i, "");
  try {
    return parseAmount(s, { crIsNegative: options.crIsNegative ?? true });
  } catch {
  }
  if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) {
    const { cents, clean } = decimalToCents(s);
    if (clean) return cents;
  }
  throw new AmountError(`not a valid amount: "${raw}"`);
}
var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
var DAY_MS = 864e5;
function iso(year, month, day, raw) {
  const value = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (!isIsoDate(value)) throw new Error(`not a real date: "${raw}"`);
  return value;
}
function pmCellToIsoDate(raw, order = "mdy") {
  const s = raw.trim();
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (m) return iso(Number(m[1]), Number(m[2]), Number(m[3]), raw);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:\s.*)?$/.exec(s);
  if (m) {
    const yy = Number(m[3]);
    const year = m[3].length === 2 ? yy < 30 ? 2e3 + yy : 1900 + yy : yy;
    return order === "dmy" ? iso(year, Number(m[2]), Number(m[1]), raw) : iso(year, Number(m[1]), Number(m[2]), raw);
  }
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(s);
  if (m) {
    const month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    if (month >= 0) return iso(Number(m[3]), month + 1, Number(m[2]), raw);
  }
  m = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{4})$/.exec(s);
  if (m) {
    const month = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    if (month >= 0) return iso(Number(m[3]), month + 1, Number(m[1]), raw);
  }
  m = /^(\d{5})(?:\.\d+)?$/.exec(s);
  if (m) {
    const serial = Number(m[1]);
    if (serial >= 2e4 && serial <= 8e4) return new Date(Date.UTC(1899, 11, 30) + serial * DAY_MS).toISOString().slice(0, 10);
  }
  throw new Error(`not a recognizable date: "${raw}"`);
}
function pmDaysBetween(from, to) {
  if (!isIsoDate(from) || !isIsoDate(to)) throw new Error(`not a valid date: "${isIsoDate(from) ? to : from}"`);
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}
function pmNormalizeHeader(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// packages/core/src/property/strPayout.ts
var STR_COMPONENT_ROLES = ["gross", "hostFee", "processingFee", "cleaningFee", "taxes", "adjustments"];
var STR_PAYOUT_ROLES = ["code", "payoutId", "payoutDate", "arrivalDate", "currency", "gross", "hostFee", "processingFee", "cleaningFee", "taxes", "adjustments", "payoutAmount", "payoutTotal"];
var STR_BANK_ROLES = ["date", "description", "amount"];
var STR_ROLE_LABELS = {
  code: "Reservation or confirmation code",
  payoutId: "Payout id or reference",
  payoutDate: "Payout date",
  arrivalDate: "Arriving-by date (the day a payout is to reach the bank)",
  currency: "Currency",
  gross: "Gross earnings",
  hostFee: "Host or service fees",
  processingFee: "Payment processing or payout fees",
  cleaningFee: "Cleaning fees",
  taxes: "Taxes withheld or remitted",
  adjustments: "Adjustments or resolutions",
  payoutAmount: "Payout amount",
  payoutTotal: "Paid out, on payout rows"
};
var STR_BANK_LABELS = { date: "Date", description: "Description", amount: "Amount" };
var STR_DEFAULT_EFFECTS = { gross: "add", hostFee: "subtract", processingFee: "subtract", cleaningFee: "add", taxes: "subtract", adjustments: "add" };
var STR_DEFAULT_WINDOW_DAYS = 5;
var PAYOUT_SYNONYMS = {
  payoutDate: ["payout date", "paid out date", "payment date", "disbursement date", "date paid", "paid date", "deposit date", "date"],
  payoutId: ["payout id", "payout reference", "payout number", "transfer id", "disbursement id", "payment id", "reference code", "reference"],
  code: ["confirmation code", "reservation code", "reservation id", "booking id", "reservation number", "booking number", "confirmation", "reservation", "booking", "code"],
  currency: ["currency", "currency code", "payout currency"],
  cleaningFee: ["cleaning fee", "cleaning fees", "cleaning"],
  taxes: ["occupancy taxes", "occupancy tax", "taxes withheld", "tax withheld", "taxes remitted", "taxes", "tax"],
  adjustments: ["adjustments", "adjustment", "resolutions", "resolution"],
  hostFee: ["host fee", "host service fee", "service fee", "service fees", "platform fee", "commission", "booking fee", "fees", "fee"],
  gross: ["gross earnings", "gross amount", "gross booking amount", "gross rent", "gross", "booking amount", "rental amount", "accommodation fare"],
  payoutAmount: ["payout amount", "net payout", "paid out", "amount paid", "payout", "net amount", "total payout", "disbursement amount", "net", "amount", "total"],
  // Never guessed from words alone, so a file that is not a recognised layout reads as it did before these roles existed
  // ("Paid out" is the payout amount of most reports; a "Processing fee" beside a service fee may be for information
  // only): set by a recognised layout, or chosen by the user.
  arrivalDate: [],
  processingFee: [],
  payoutTotal: []
};
var PAYOUT_ORDER = ["payoutDate", "payoutId", "code", "currency", "cleaningFee", "taxes", "adjustments", "hostFee", "gross", "payoutAmount", "arrivalDate", "processingFee", "payoutTotal"];
var BANK_SYNONYMS = {
  date: ["date", "posting date", "posted date", "post date", "transaction date", "effective date"],
  description: ["description", "transaction description", "memo", "details", "narrative", "payee", "name"],
  amount: ["amount", "transaction amount", "deposit amount", "credit", "credits", "deposits", "deposit"]
};
var BANK_ORDER = ["date", "description", "amount"];
var NOT_MONEY = /\b(date|id|code|reference|number|method|status|type|currency|name|guest|listing)\b/;
var NOT_LABEL = /\b(date|amount|fee|fees|tax|taxes)\b/;
var MONEY_ROLES = /* @__PURE__ */ new Set([...STR_COMPONENT_ROLES, "payoutAmount", "amount"]);
var WHOLE_CELL_ROLES = /* @__PURE__ */ new Set(["currency"]);
var DATE_ROLES = /* @__PURE__ */ new Set(["payoutDate", "date"]);
function foldHeader(text) {
  return pmNormalizeHeader(text.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
}
function matchHeaders(header, order, synonyms) {
  const names = header.map(pmNormalizeHeader);
  const found = Object.fromEntries(order.map((r) => [r, -1]));
  const taken = /* @__PURE__ */ new Set();
  const allowed = (role, name) => {
    if (DATE_ROLES.has(role)) return true;
    return MONEY_ROLES.has(role) ? !NOT_MONEY.test(name) : !NOT_LABEL.test(name);
  };
  for (const exact of [true, false]) {
    for (const role of order) {
      if (found[role] >= 0) continue;
      search: for (const syn of synonyms[role]) {
        for (let i = 0; i < names.length; i++) {
          const name = names[i];
          if (taken.has(i) || name === "") continue;
          const hit = exact ? name === syn : !WHOLE_CELL_ROLES.has(role) && ` ${name} `.includes(` ${syn} `) && allowed(role, name);
          if (hit) {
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
function bestHeaderRow(rows, order, synonyms) {
  const firstFilled = Math.max(0, rows.findIndex((r) => r.some((c) => c.trim() !== "")));
  let best = { headerRow: firstFilled, columns: matchHeaders(rows[firstFilled] ?? [], order, synonyms) };
  let bestScore = Object.values(best.columns).filter((c) => c >= 0).length;
  rows.slice(0, 25).forEach((row, i) => {
    const columns = matchHeaders(row, order, synonyms);
    const score = Object.values(columns).filter((c) => c >= 0).length;
    if (score > bestScore) {
      bestScore = score;
      best = { headerRow: i, columns };
    }
  });
  return best;
}
function columnSigns(rows, headerRow, col) {
  let negative = 0;
  let positive = 0;
  if (col < 0) return { negative, positive };
  for (const row of rows.slice(headerRow + 1)) {
    const raw = (row[col] ?? "").trim();
    if (!raw) continue;
    try {
      const c = pmCellToCents(raw);
      if (c < 0) negative++;
      else if (c > 0) positive++;
    } catch {
    }
  }
  return { negative, positive };
}
var HISTORY_WORDS = [
  {
    language: "",
    required: { date: "date", arrival: "arriving by date", type: "type", code: "confirmation code", reference: "reference code", currency: "currency", amount: "amount", paidOut: "paid out" },
    gross: ["gross earnings"],
    serviceFee: ["service fee", "host fee", "host service fee"],
    payoutFee: ["fast pay fee"],
    cleaning: ["cleaning fee"],
    fee: /(^| )fees?$/,
    taxes: ["occupancy taxes"],
    renamedTaxes: /(^| )remitted tax(es)?$/
  },
  {
    language: ", with French headers",
    required: { date: "date", arrival: "arrivee au plus tard le", type: "type", code: "code de confirmation", reference: "code de reference", currency: "devise", amount: "montant", paidOut: "verse" },
    gross: ["revenus bruts"],
    serviceFee: ["frais de service"],
    payoutFee: ["frais de versement sur carte bancaire"],
    cleaning: ["frais de menage", "frais pour le linge de maison"],
    fee: /^frais( |$)/,
    taxes: ["taxes de sejour"],
    renamedTaxes: null
  }
];
var DISBURSEMENT_REQUIRED = ["payout id", "reservation id", "payment date", "disbursement date", "your revenue", "payable to you", "commission", "payment processing fee", "payout"];
var DISBURSEMENT_UNTESTED = ["commission", "vat on commission", "payment processing fee", "stay tax you remit", "stay tax we remit", "tax"];
function listOf(items) {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0] ?? "";
}
function strRecognizePayoutLayout(rows, headerRow) {
  const header = rows[headerRow] ?? [];
  const names = header.map(foldHeader);
  const at = (words) => {
    for (const w of words) {
      const i = names.indexOf(w);
      if (i >= 0) return i;
    }
    return -1;
  };
  const text = (i) => `"${(header[i] ?? "").trim()}"`;
  const columns = Object.fromEntries(STR_PAYOUT_ROLES.map((r) => [r, -1]));
  const untestedNote = (untested, shownBy) => untested.length ? `How ${listOf(untested.map(text))} ${untested.length > 1 ? "enter" : "enters"} a payout is ${shownBy}, so a row where ${untested.length > 1 ? "one is" : "it is"} not zero is named in a warning, and its row check decides whether it was read right.` : "";
  for (const w of HISTORY_WORDS) {
    const req = w.required;
    if (!Object.values(req).every((word) => names.includes(word))) continue;
    columns.payoutDate = at([req.date]);
    columns.arrivalDate = at([req.arrival]);
    columns.code = at([req.code]);
    columns.payoutAmount = at([req.amount]);
    columns.payoutTotal = at([req.paidOut]);
    columns.payoutId = at([req.reference]);
    columns.currency = at([req.currency]);
    const notes = [
      `Each row with an amount under ${text(columns.payoutTotal)} is a payout. Its bank deposit is looked for from its ${text(columns.payoutDate)}, the day it went out, to its ${text(columns.arrivalDate)}, the day it is to reach the bank, plus the days allowed. The rows under it, up to the next payout row, are what it is made of: their ${text(columns.payoutAmount)} must add up to it, and they take its dates and its ${text(columns.payoutId)}.`
    ];
    const untested = [];
    const gross = at(w.gross);
    if (gross >= 0) {
      columns.gross = gross;
      columns.hostFee = at(w.serviceFee);
      columns.processingFee = at(w.payoutFee);
      const fees = [columns.hostFee, columns.processingFee].filter((c) => c >= 0).map((c) => ` − ${text(c)}`).join("");
      const taken = new Set(Object.values(columns).filter((c) => c >= 0));
      const cleaning = names.flatMap((n, i) => !taken.has(i) && w.cleaning.includes(n) ? [i] : []);
      const tax = at(w.taxes);
      const otherFees = names.flatMap((n, i) => n && !taken.has(i) && !cleaning.includes(i) && w.fee.test(n) ? [i] : []);
      const renamed = w.renamedTaxes ? names.flatMap((n, i) => i !== tax && !taken.has(i) && w.renamedTaxes.test(n) ? [i] : []) : [];
      const shown = [...cleaning, ...tax >= 0 ? [tax] : []];
      notes.push(`Each of those rows is tied as ${text(gross)}${fees} = ${text(columns.payoutAmount)}${shown.length ? `, with ${listOf(shown.map(text))} left out` : ""}: that is how the public sample files this layout was tested on add up.`);
      const tested = [columns.processingFee, ...cleaning].filter((c) => c >= 0);
      const note = untestedNote(tested, "shown by one of those files at most");
      if (note) notes.push(note);
      const extra = [...otherFees, ...renamed];
      if (extra.length) {
        const many = extra.length > 1;
        notes.push(`${listOf(extra.map(text))} ${many ? "are" : "is"} left out too, as untested: none of those files had ${many ? "such columns" : "such a column"}, so a row where ${many ? "one is" : "it is"} not zero is named in a warning, and its row check decides whether it was read right.`);
      }
      untested.push(...tested, ...extra);
    } else {
      notes.push(`The file has no gross earnings column, so each row is checked only through its payout row's total.`);
    }
    const layout = { id: "payout-rows", name: `a transaction history with payout rows (${text(columns.payoutTotal)}) and the rows each payout is made of (${text(columns.payoutAmount)})${w.language}`, notes, untested, undatedRowsPending: false };
    return { layout, columns, effects: {} };
  }
  if (DISBURSEMENT_REQUIRED.every((word) => names.includes(word))) {
    columns.payoutDate = at(["disbursement date"]);
    columns.payoutId = at(["payout id"]);
    columns.code = at(["reservation id"]);
    columns.currency = at(["currency"]);
    columns.gross = at(["your revenue"]);
    columns.hostFee = at(["commission"]);
    columns.processingFee = at(["payment processing fee"]);
    columns.taxes = at(["stay tax you remit"]);
    columns.payoutAmount = at(["payout"]);
    const untested = DISBURSEMENT_UNTESTED.map((word) => at([word])).filter((c) => c >= 0);
    const notes = [
      `Payouts are dated by ${text(columns.payoutDate)}, the day each payout went out; ${text(at(["payment date"]))} is the day the guest paid. A row with no ${text(columns.payoutDate)} and no ${text(columns.payoutId)} is not yet paid out: it is counted and named, and not added to any payout.`,
      `Each row is tied as ${text(columns.gross)} − ${text(columns.hostFee)} − ${text(columns.processingFee)}${columns.taxes >= 0 ? ` + ${text(columns.taxes)}` : ""} = ${text(columns.payoutAmount)}, the way the report's own columns add up.`,
      untestedNote(untested, "not shown by the public sample file this layout was tested on, where each was zero on every row")
    ].filter(Boolean);
    const layout = { id: "disbursement-report", name: "a payout report that dates each row by when the guest paid and when the payout went out", notes, untested, undatedRowsPending: true };
    return { layout, columns, effects: { taxes: "add" } };
  }
  return null;
}
function strGuessPayoutColumns(rows, atHeaderRow) {
  let recognised = null;
  for (const i of atHeaderRow === void 0 ? rows.slice(0, 25).map((_, i2) => i2) : [atHeaderRow]) {
    const found = strRecognizePayoutLayout(rows, i);
    if (found) {
      recognised = { ...found, headerRow: i };
      break;
    }
  }
  const { headerRow, columns } = recognised ?? (atHeaderRow === void 0 ? bestHeaderRow(rows, PAYOUT_ORDER, PAYOUT_SYNONYMS) : { headerRow: atHeaderRow, columns: matchHeaders(rows[atHeaderRow] ?? [], PAYOUT_ORDER, PAYOUT_SYNONYMS) });
  const effects = { ...STR_DEFAULT_EFFECTS, ...recognised?.effects };
  for (const role of ["hostFee", "processingFee", "taxes"]) {
    if (recognised?.effects[role]) continue;
    const signs = columnSigns(rows, headerRow, columns[role]);
    if (signs.negative > 0 && signs.positive === 0) effects[role] = "add";
  }
  return { headerRow, columns, effects, ...recognised ? { layout: recognised.layout } : {} };
}
function strGuessBankColumns(rows, atHeaderRow) {
  const { headerRow, columns } = atHeaderRow === void 0 ? bestHeaderRow(rows, BANK_ORDER, BANK_SYNONYMS) : { headerRow: atHeaderRow, columns: matchHeaders(rows[atHeaderRow] ?? [], BANK_ORDER, BANK_SYNONYMS) };
  return { headerRow, columns, depositsAreNegative: false };
}
function headerList(rows, headerRow) {
  const names = (rows[headerRow] ?? []).map((c) => c.trim()).filter(Boolean);
  if (names.length === 0) return "the header row is empty";
  return `headers found: ${names.slice(0, 12).join(", ")}${names.length > 12 ? ", …" : ""}`;
}
function requireColumn(col, label, rows, headerRow) {
  if (col === void 0 || !Number.isSafeInteger(col) || col < 0) {
    throw new Error(`No "${label}" column could be identified (${headerList(rows, headerRow)}). Choose it in the column mapping.`);
  }
  return col;
}
function strExtractPayoutLines(rows, mapping, options = {}) {
  if (rows.length <= mapping.headerRow + 1) throw new Error("The payout report has no rows under its header row.");
  const dateCol = requireColumn(mapping.columns.payoutDate, STR_ROLE_LABELS.payoutDate, rows, mapping.headerRow);
  const amountCol = requireColumn(mapping.columns.payoutAmount, STR_ROLE_LABELS.payoutAmount, rows, mapping.headerRow);
  const used = STR_PAYOUT_ROLES.map((r) => mapping.columns[r] ?? -1).filter((c) => c >= 0);
  if (new Set(used).size !== used.length) throw new Error("The same report column is chosen for two different parts. Each column can be used once.");
  const totalCol = mapping.columns.payoutTotal ?? -1;
  const currencyCol = mapping.columns.currency ?? -1;
  const arrivalCol = mapping.columns.arrivalDate ?? -1;
  const dateOrder = mapping.dateOrder ?? "mdy";
  const cell = (row, col) => col >= 0 ? (row[col] ?? "").trim() : "";
  const currencyOf = (row) => {
    const c = cell(row, currencyCol).toUpperCase();
    return c ? { currency: c } : {};
  };
  const arrivalOf = (row, reasons, payoutDate) => {
    const raw = cell(row, arrivalCol);
    if (!raw) return {};
    let arrivalDate;
    try {
      arrivalDate = pmCellToIsoDate(raw, dateOrder);
    } catch {
      reasons.push(`the arriving-by date "${raw}" could not be read`);
      return {};
    }
    if (payoutDate && arrivalDate < payoutDate) {
      reasons.push(`the arriving-by date ${arrivalDate} is before its payout date ${payoutDate}`);
      return {};
    }
    return { arrivalDate };
  };
  const lines = [];
  const payoutRows = [];
  const problems = [];
  const assumptions = [];
  const pendingRows = [];
  let ignoredRows = 0;
  const undatedRows = options.undatedRows ?? "report";
  const amountRoles = [...STR_COMPONENT_ROLES, "payoutAmount"];
  let sectionStart = 0;
  let current = null;
  let statedStart = 0;
  const readComponents = (row, reasons) => {
    const components = {};
    for (const role of STR_COMPONENT_ROLES) {
      const raw = cell(row, mapping.columns[role] ?? -1);
      if (!raw) continue;
      try {
        components[role] = pmCellToCents(raw);
      } catch {
        reasons.push(`${STR_ROLE_LABELS[role].toLowerCase()} "${raw}" could not be read`);
      }
    }
    return components;
  };
  const payoutRowsLayout = (row, rowNumber) => {
    const rawTotal = cell(row, totalCol);
    const rawAmount = cell(row, amountCol);
    if (!rawTotal && !rawAmount) return false;
    const reasons = [];
    if (rawTotal && rawAmount) {
      problems.push({ rowNumber, reason: "has both a payout amount and a paid-out amount, so it is neither a payout row nor a row of one" });
      current = { broken: rowNumber };
      return true;
    }
    if (rawTotal) {
      let amount;
      try {
        amount = pmCellToCents(rawTotal);
      } catch {
        reasons.push(`the paid-out amount "${rawTotal}" could not be read`);
      }
      const rawDate = cell(row, dateCol);
      const payoutId = cell(row, mapping.columns.payoutId ?? -1);
      const above = payoutRows.slice(statedStart);
      const allAbove = payoutRows;
      const totalOf = (list) => list.length >= 2 && amount !== void 0 && list.reduce((a, p2) => a + BigInt(p2.amount), 0n) === BigInt(amount);
      if (!rawDate && !payoutId && !cell(row, mapping.columns.code ?? -1) && (totalOf(above) || totalOf(allAbove))) {
        ignoredRows++;
        statedStart = payoutRows.length;
        current = null;
        return true;
      }
      let payoutDate = "";
      if (!rawDate) reasons.push("is a payout row with no payout date");
      else {
        try {
          payoutDate = pmCellToIsoDate(rawDate, dateOrder);
        } catch {
          reasons.push(`the payout date "${rawDate}" could not be read`);
        }
      }
      const arrival = arrivalOf(row, reasons, payoutDate);
      if (reasons.length || amount === void 0) {
        problems.push({ rowNumber, reason: reasons.join("; ") });
        current = { broken: rowNumber };
        return true;
      }
      const noArrival = arrivalCol >= 0 && !cell(row, arrivalCol) ? { arrivalMissing: true } : {};
      const stated = { rowNumber, payoutId, payoutDate, ...arrival, ...noArrival, amount, ...currencyOf(row) };
      payoutRows.push(stated);
      current = { stated };
      return true;
    }
    const under = current;
    if (!under) {
      problems.push({ rowNumber, reason: "has an amount but no payout row above it" });
      return true;
    }
    if ("broken" in under) {
      problems.push({ rowNumber, reason: `the payout row above it (row ${under.broken}) could not be read` });
      return true;
    }
    const p = under.stated;
    const ownId = cell(row, mapping.columns.payoutId ?? -1);
    if (ownId && ownId !== p.payoutId) reasons.push(`names payout "${ownId}" but sits under payout row ${p.rowNumber}${p.payoutId ? ` ("${p.payoutId}")` : ""}`);
    const ownDate = cell(row, dateCol);
    if (ownDate) {
      try {
        pmCellToIsoDate(ownDate, dateOrder);
      } catch {
        reasons.push(`the date "${ownDate}" could not be read`);
      }
    }
    let payoutAmount = 0;
    try {
      payoutAmount = pmCellToCents(rawAmount);
    } catch {
      reasons.push(`the payout amount "${rawAmount}" could not be read`);
    }
    const components = readComponents(row, reasons);
    if (reasons.length) problems.push({ rowNumber, reason: reasons.join("; ") });
    else lines.push({ rowNumber, code: cell(row, mapping.columns.code ?? -1), payoutId: p.payoutId, payoutDate: p.payoutDate, ...p.arrivalDate ? { arrivalDate: p.arrivalDate } : {}, components, payoutAmount, payoutRow: p.rowNumber, ...currencyOf(row) });
    return true;
  };
  const readableAmounts = (row) => {
    const found = /* @__PURE__ */ new Map();
    for (const role of amountRoles) {
      const raw = cell(row, role === "payoutAmount" ? amountCol : mapping.columns[role]);
      if (!raw) continue;
      try {
        found.set(role, pmCellToCents(raw));
      } catch {
      }
    }
    return found;
  };
  const isTotalOf = (amounts, scope) => {
    if (scope.length < 2) return false;
    for (const [role, value] of amounts) {
      let total = 0n;
      for (const l of scope) total += BigInt(role === "payoutAmount" ? l.payoutAmount : l.components[role] ?? 0);
      if (total !== BigInt(value)) return false;
    }
    return true;
  };
  rows.forEach((row, index) => {
    if (index <= mapping.headerRow || row.every((c) => c.trim() === "")) return;
    const rowNumber = index + 1;
    if (totalCol >= 0 && payoutRowsLayout(row, rowNumber)) return;
    const rawDate = cell(row, dateCol);
    const code = cell(row, mapping.columns.code);
    let payoutId = cell(row, mapping.columns.payoutId);
    const reasons = [];
    let payoutDate = "";
    if (!rawDate) {
      const amounts = readableAmounts(row);
      const unlabelled = !code && !payoutId;
      if (amounts.size === 0 && unlabelled) {
        ignoredRows++;
        return;
      }
      if (unlabelled && amounts.size > 0 && (isTotalOf(amounts, lines.slice(sectionStart)) || isTotalOf(amounts, lines))) {
        ignoredRows++;
        sectionStart = lines.length;
        return;
      }
      if (mapping.layout?.undatedRowsPending && code && !payoutId && cell(row, amountCol)) {
        const pendingReasons = [];
        let amount;
        try {
          amount = pmCellToCents(cell(row, amountCol));
        } catch {
          pendingReasons.push(`the payout amount "${cell(row, amountCol)}" could not be read`);
        }
        readComponents(row, pendingReasons);
        if (pendingReasons.length || amount === void 0) problems.push({ rowNumber, reason: pendingReasons.join("; ") });
        else pendingRows.push({ rowNumber, code, amount });
        return;
      }
      if (undatedRows === "leave-out" && unlabelled) {
        assumptions.push({ rowNumber, reason: "has an amount but no payout date; left out as a total or note, as chosen" });
        return;
      }
      const above = lines[lines.length - 1];
      if (undatedRows === "inherit" && above) {
        payoutDate = above.payoutDate;
        if (!payoutId) payoutId = above.payoutId;
        assumptions.push({ rowNumber, reason: `has no payout date; given ${above.payoutDate} from row ${above.rowNumber} above it, as chosen` });
      } else {
        reasons.push(amounts.size > 0 ? "has an amount but no payout date" : "no payout date");
      }
    } else {
      try {
        payoutDate = pmCellToIsoDate(rawDate, dateOrder);
      } catch {
        reasons.push(`the payout date "${rawDate}" could not be read`);
      }
    }
    let payoutAmount = 0;
    const rawAmount = cell(row, amountCol);
    if (!rawAmount) reasons.push("no payout amount");
    else {
      try {
        payoutAmount = pmCellToCents(rawAmount);
      } catch {
        reasons.push(`the payout amount "${rawAmount}" could not be read`);
      }
    }
    const components = readComponents(row, reasons);
    const arrival = arrivalOf(row, reasons, payoutDate);
    if (reasons.length) problems.push({ rowNumber, reason: reasons.join("; ") });
    else lines.push({ rowNumber, code, payoutId, payoutDate, ...arrival, components, payoutAmount, ...currencyOf(row) });
  });
  if (lines.length === 0 && problems.length === 0 && payoutRows.length === 0 && pendingRows.length === 0) throw new Error("No payout rows were found under the header row. Check the header row and the column mapping.");
  const untested = [];
  for (const col of mapping.layout?.untested ?? []) {
    const notZero = lines.filter((l) => {
      try {
        return pmCellToCents(cell(rows[l.rowNumber - 1] ?? [], col) || "0") !== 0;
      } catch {
        return true;
      }
    });
    if (notZero.length) untested.push({ header: (rows[mapping.headerRow]?.[col] ?? "").trim(), rows: notZero.map((l) => l.rowNumber) });
  }
  return { lines, payoutRows, problems, ignoredRows, assumptions, pendingRows, untested };
}
function strExtractBankDeposits(rows, mapping, onlyContaining = "") {
  if (rows.length <= mapping.headerRow + 1) throw new Error("The bank file has no rows under its header row.");
  const dateCol = requireColumn(mapping.columns.date, "Bank date", rows, mapping.headerRow);
  const amountCol = requireColumn(mapping.columns.amount, "Bank amount", rows, mapping.headerRow);
  const descCol = mapping.columns.description;
  if (dateCol === amountCol || descCol === dateCol || descCol === amountCol) throw new Error("The same bank column is chosen for two different parts. Each column can be used once.");
  const filter = onlyContaining.trim().toLowerCase();
  const deposits = [];
  const problems = [];
  let otherRows = 0;
  let filteredOut = 0;
  rows.forEach((row, index) => {
    if (index <= mapping.headerRow || row.every((c) => c.trim() === "")) return;
    const rowNumber = index + 1;
    const rawDate = (row[dateCol] ?? "").trim();
    const rawAmount = (row[amountCol] ?? "").trim();
    if (!rawDate && !rawAmount) return;
    if (!rawAmount) {
      otherRows++;
      return;
    }
    let date;
    let amount;
    try {
      date = pmCellToIsoDate(rawDate, mapping.dateOrder ?? "mdy");
    } catch {
      problems.push({ rowNumber, reason: rawDate ? `the date "${rawDate}" could not be read` : "no date" });
      return;
    }
    try {
      amount = pmCellToCents(rawAmount, { crIsNegative: false });
    } catch {
      problems.push({ rowNumber, reason: `the amount "${rawAmount}" could not be read` });
      return;
    }
    if (mapping.depositsAreNegative) amount = -amount;
    if (amount <= 0) {
      otherRows++;
      return;
    }
    const description = descCol >= 0 ? (row[descCol] ?? "").trim() : "";
    if (filter && !description.toLowerCase().includes(filter)) {
      filteredOut++;
      return;
    }
    deposits.push({ id: `D${deposits.length + 1}`, rowNumber, date, description, amount });
  });
  return { deposits, problems, otherRows, filteredOut };
}
function bucket(amounts) {
  return { count: amounts.length, sum: sum(amounts) };
}
function reconcileStrPayouts(input) {
  const windowDays = input.windowDays ?? STR_DEFAULT_WINDOW_DAYS;
  if (!Number.isSafeInteger(windowDays) || windowDays < 0 || windowDays > 60) throw new Error("The date window must be a whole number of days from 0 to 60.");
  const rowSeen = /* @__PURE__ */ new Set();
  for (const l of input.lines) {
    assertCents(l.payoutAmount, `payout amount on row ${l.rowNumber}`);
    for (const role of STR_COMPONENT_ROLES) if (l.components[role] !== void 0) assertCents(l.components[role], `${role} on row ${l.rowNumber}`);
    if (!isIsoDate(l.payoutDate)) throw new Error(`Row ${l.rowNumber} has no valid payout date.`);
    if (l.arrivalDate !== void 0 && !isIsoDate(l.arrivalDate)) throw new Error(`Row ${l.rowNumber} has an arriving-by date that is not a valid date.`);
    if (rowSeen.has(l.rowNumber)) throw new Error(`Row ${l.rowNumber} appears twice in the report rows.`);
    rowSeen.add(l.rowNumber);
  }
  const statedRows = [...input.payoutRows ?? []];
  const statedByRow = /* @__PURE__ */ new Map();
  for (const s of statedRows) {
    assertCents(s.amount, `paid-out amount on row ${s.rowNumber}`);
    if (!isIsoDate(s.payoutDate)) throw new Error(`Payout row ${s.rowNumber} has no valid payout date.`);
    if (s.arrivalDate !== void 0 && !isIsoDate(s.arrivalDate)) throw new Error(`Payout row ${s.rowNumber} has an arriving-by date that is not a valid date.`);
    if (statedByRow.has(s.rowNumber) || rowSeen.has(s.rowNumber)) throw new Error(`Row ${s.rowNumber} appears twice in the report rows.`);
    statedByRow.set(s.rowNumber, s);
  }
  for (const l of input.lines) {
    if (l.payoutRow !== void 0 && !statedByRow.has(l.payoutRow)) throw new Error(`Row ${l.rowNumber} sits under payout row ${l.payoutRow}, which is not among the payout rows given.`);
  }
  const depositSeen = /* @__PURE__ */ new Set();
  for (const d of input.deposits) {
    assertCents(d.amount, `bank amount on row ${d.rowNumber}`);
    if (d.amount <= 0) throw new Error(`Bank row ${d.rowNumber} is not a deposit.`);
    if (!isIsoDate(d.date)) throw new Error(`Bank row ${d.rowNumber} has no valid date.`);
    if (depositSeen.has(d.id)) throw new Error(`Deposit ${d.id} appears twice in the bank rows.`);
    depositSeen.add(d.id);
  }
  const componentsMapped = input.lines.some((l) => STR_COMPONENT_ROLES.some((r) => l.components[r] !== void 0));
  const lines = input.lines.map((l) => {
    let computedPayout = 0;
    for (const role of STR_COMPONENT_ROLES) {
      const amount = l.components[role] ?? 0;
      computedPayout += input.effects[role] === "subtract" ? -amount : amount;
    }
    assertCents(computedPayout, `computed payout on row ${l.rowNumber}`);
    const copy = { ...l, components: { ...l.components } };
    if (!componentsMapped) return { ...copy, computedPayout: l.payoutAmount, difference: 0, ties: true };
    const noParts = STR_COMPONENT_ROLES.every((r) => l.components[r] === void 0);
    if (noParts && l.payoutRow !== void 0) return { ...copy, computedPayout: l.payoutAmount, difference: 0, ties: true, amountOnly: true };
    return { ...copy, computedPayout, difference: l.payoutAmount - computedPayout, ties: computedPayout === l.payoutAmount };
  });
  const everyRowHasId = lines.length > 0 && lines.every((l) => l.payoutId !== "");
  const everyRowUnderPayoutRow = lines.length > 0 && lines.every((l) => l.payoutRow !== void 0);
  const asked = input.groupBy ?? "auto";
  const groupedBy = asked !== "auto" ? asked : everyRowUnderPayoutRow ? "payoutRow" : everyRowHasId ? "payoutId" : "date";
  if (groupedBy === "payoutId" && !everyRowHasId) throw new Error("Grouping by payout id needs a payout id on every row. Group by payout date instead, or fix the payout id column.");
  if (groupedBy === "payoutRow" && !everyRowUnderPayoutRow) throw new Error("Grouping by payout row needs every row to sit under a payout row. Group by payout date instead, or map the paid-out column.");
  const groups = /* @__PURE__ */ new Map();
  const keyOf = /* @__PURE__ */ new Map();
  for (const l of lines) {
    const group = groupedBy === "payoutRow" ? `row ${l.payoutRow}` : groupedBy === "payoutId" ? l.payoutId : l.payoutDate;
    const g = groups.get(group);
    if (g) g.push(l);
    else {
      groups.set(group, [l]);
      const stated = groupedBy === "payoutRow" ? statedByRow.get(l.payoutRow) : null;
      keyOf.set(group, stated ? stated.payoutId || `payout row ${stated.rowNumber}` : group);
    }
  }
  const payouts = [...groups.entries()].map(([group, g]) => ({
    key: keyOf.get(group),
    date: g.reduce((latest, l) => l.payoutDate > latest ? l.payoutDate : latest, g[0].payoutDate),
    ...g.every((l) => l.arrivalDate !== void 0) ? { arrivalDate: g.reduce((latest, l) => l.arrivalDate > latest ? l.arrivalDate : latest, g[0].arrivalDate) } : {},
    amount: sum(g.map((l) => l.payoutAmount)),
    lineRows: g.map((l) => l.rowNumber),
    codes: [...new Set(g.map((l) => l.code).filter(Boolean))]
  })).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0).map((p, i) => ({ id: `P${i + 1}`, ...p }));
  const deposits = input.deposits.map((d) => ({ ...d }));
  const payoutLinks = new Map(payouts.map((p) => [p.id, []]));
  const depositLinks = new Map(deposits.map((d) => [d.id, []]));
  const depositsByAmount = /* @__PURE__ */ new Map();
  for (const d of deposits) {
    const list = depositsByAmount.get(d.amount);
    if (list) list.push(d);
    else depositsByAmount.set(d.amount, [d]);
  }
  const inWindow = (p, depositDate) => p.arrivalDate !== void 0 ? depositDate >= p.date && pmDaysBetween(p.arrivalDate, depositDate) <= windowDays : Math.abs(pmDaysBetween(p.date, depositDate)) <= windowDays;
  for (const p of payouts) {
    if (p.amount <= 0) continue;
    for (const d of depositsByAmount.get(p.amount) ?? []) {
      if (inWindow(p, d.date)) {
        payoutLinks.get(p.id).push(d.id);
        depositLinks.get(d.id).push(p.id);
      }
    }
  }
  const payoutById = new Map(payouts.map((p) => [p.id, p]));
  const depositById = new Map(deposits.map((d) => [d.id, d]));
  const matches = [];
  const ambiguous = [];
  const unmatchedPayoutIds = [];
  const visitedPayouts = /* @__PURE__ */ new Set();
  const visitedDeposits = /* @__PURE__ */ new Set();
  for (const start of payouts) {
    if (visitedPayouts.has(start.id)) continue;
    const groupPayouts = [];
    const groupDeposits = [];
    const queue = [{ side: "p", id: start.id }];
    visitedPayouts.add(start.id);
    while (queue.length) {
      const node = queue.shift();
      if (node.side === "p") {
        groupPayouts.push(node.id);
        for (const dId of payoutLinks.get(node.id)) {
          if (!visitedDeposits.has(dId)) {
            visitedDeposits.add(dId);
            queue.push({ side: "d", id: dId });
          }
        }
      } else {
        groupDeposits.push(node.id);
        for (const pId of depositLinks.get(node.id)) {
          if (!visitedPayouts.has(pId)) {
            visitedPayouts.add(pId);
            queue.push({ side: "p", id: pId });
          }
        }
      }
    }
    if (groupDeposits.length === 0) unmatchedPayoutIds.push(start.id);
    else if (groupPayouts.length === 1 && groupDeposits.length === 1) {
      const d = depositById.get(groupDeposits[0]);
      matches.push({ payoutId: start.id, depositId: d.id, amount: start.amount, daysApart: pmDaysBetween(start.date, d.date) });
    } else {
      ambiguous.push({ amount: start.amount, payoutIds: groupPayouts.sort(byIdNumber), depositIds: groupDeposits.sort(byIdNumber) });
    }
  }
  const unmatchedDepositIds = deposits.filter((d) => !visitedDeposits.has(d.id)).map((d) => d.id);
  const amountsOf = (ids, byId) => ids.map((id) => byId.get(id).amount);
  const totals = {
    payouts: {
      all: bucket(payouts.map((p) => p.amount)),
      matched: bucket(amountsOf(matches.map((m) => m.payoutId), payoutById)),
      ambiguous: bucket(amountsOf(ambiguous.flatMap((a) => a.payoutIds), payoutById)),
      unmatched: bucket(amountsOf(unmatchedPayoutIds, payoutById))
    },
    deposits: {
      all: bucket(deposits.map((d) => d.amount)),
      matched: bucket(amountsOf(matches.map((m) => m.depositId), depositById)),
      ambiguous: bucket(amountsOf(ambiguous.flatMap((a) => a.depositIds), depositById)),
      unmatched: bucket(amountsOf(unmatchedDepositIds, depositById))
    }
  };
  const result = {
    windowDays,
    groupedBy,
    effects: { ...input.effects },
    componentsMapped,
    lines,
    payoutRows: statedRows.map((s) => ({ ...s })),
    payouts,
    deposits,
    matches,
    ambiguous,
    unmatchedPayoutIds,
    unmatchedDepositIds,
    totals,
    lineProblems: [...input.lineProblems ?? []],
    bankProblems: [...input.bankProblems ?? []],
    lineAssumptions: [...input.lineAssumptions ?? []],
    pendingRows: (input.pendingRows ?? []).map((x) => ({ ...x })),
    untested: (input.untested ?? []).map((u) => ({ header: u.header, rows: [...u.rows] }))
  };
  return { ...result, checks: verifyStrReconciliation(result) };
}
function byIdNumber(a, b) {
  return Number(a.slice(1)) - Number(b.slice(1));
}
function currencyCode(raw) {
  const c = raw.trim().toUpperCase();
  return c === "$" || c === "US$" || /^US DOLLARS?$/.test(c) ? "USD" : c;
}
function dayNumber(date) {
  const [y, m, d] = date.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 864e5);
}
function verifyStrReconciliation(r) {
  const checks = new CheckList();
  const B = BigInt;
  const rowList = (rows) => `${rows.slice(0, 8).join(", ")}${rows.length > 8 ? `, and ${rows.length - 8} more` : ""}`;
  const unread = r.lineProblems.length + r.bankProblems.length;
  const firstProblem = r.lineProblems[0] ? `report row ${r.lineProblems[0].rowNumber}: ${r.lineProblems[0].reason}` : r.bankProblems[0] ? `bank row ${r.bankProblems[0].rowNumber}: ${r.bankProblems[0].reason}` : "";
  checks.that("rows-read", "Every row with data in both files was read", unread === 0, `${unread} row(s) could not be read and are not in the result; first: ${firstProblem}`);
  const assumed = r.lineAssumptions ?? [];
  if (assumed.length) {
    checks.that(
      "rows-assumed",
      "Every report row carries its own payout date",
      false,
      `${assumed.slice(0, 8).map((a) => `row ${a.rowNumber} ${a.reason}`).join("; ")}${assumed.length > 8 ? `; and ${assumed.length - 8} more` : ""}`,
      "warning"
    );
  }
  const pending = r.pendingRows ?? [];
  if (pending.length) {
    checks.that(
      "rows-not-paid-out",
      "Every report row has been paid out",
      false,
      `${pending.length} row(s) have no payout date, so they are not paid out yet: they are counted here, not added to any payout and not matched to the bank: row(s) ${rowList(pending.map((p) => p.rowNumber))}`,
      "warning"
    );
  }
  for (const u of r.untested ?? []) {
    checks.that(
      "layout-untested",
      `"${u.header}" is blank or zero on every row (at most one public sample file showed how it enters a payout)`,
      false,
      `"${u.header}" is not zero on ${u.rows.length} row(s): ${rowList(u.rows)}. At most one public sample file showed how it enters a payout, so whether these rows were read right is decided by the row check, not by a tested reading`,
      "warning"
    );
  }
  const stated = r.payoutRows ?? [];
  const statedRowNumbers = new Set(stated.map((s) => s.rowNumber));
  const anyComponent = r.lines.some((l) => STR_COMPONENT_ROLES.some((role) => l.components[role] !== void 0));
  let notTying = 0;
  let firstOff = "";
  const amountOnly = [];
  let rowsConsistent = anyComponent === r.componentsMapped;
  for (const l of r.lines) {
    if (anyComponent && l.payoutRow !== void 0 && statedRowNumbers.has(l.payoutRow) && STR_COMPONENT_ROLES.every((role) => l.components[role] === void 0)) {
      amountOnly.push(l.rowNumber);
      if (l.amountOnly !== true || !l.ties || B(l.computedPayout) !== B(l.payoutAmount) || B(l.difference) !== 0n) rowsConsistent = false;
      continue;
    }
    if (l.amountOnly) rowsConsistent = false;
    let net = 0n;
    for (const role of STR_COMPONENT_ROLES) {
      const amount = B(l.components[role] ?? 0);
      net += r.effects[role] === "subtract" ? -amount : amount;
    }
    const ties = !anyComponent || net === B(l.payoutAmount);
    if (!ties) {
      notTying++;
      if (!firstOff) firstOff = `row ${l.rowNumber} is off by ${formatUSD(Number(B(l.payoutAmount) - net))}`;
    }
    if (ties !== l.ties) rowsConsistent = false;
    if (anyComponent && (B(l.computedPayout) !== net || B(l.difference) !== B(l.payoutAmount) - net)) rowsConsistent = false;
  }
  if (anyComponent) {
    checks.that("rows-tie", "Every report row ties: gross − fees ± other mapped amounts = payout", notTying === 0, `${notTying} row(s) do not tie; first: ${firstOff}`);
  } else {
    checks.that("components-mapped", "Gross, fee, or adjustment columns are mapped, so each row can be tied to its payout", false, "Only the payout amount is mapped; rows were not checked", "warning");
  }
  if (amountOnly.length) {
    checks.that(
      "rows-amount-only",
      "Every report row has its parts filled in",
      false,
      `${amountOnly.length} row(s) carry only an amount, so each is checked through its payout row's total, not by its parts: row(s) ${amountOnly.slice(0, 8).join(", ")}${amountOnly.length > 8 ? `, and ${amountOnly.length - 8} more` : ""}`,
      "warning"
    );
  }
  checks.that("rows-consistent", "The row results shown match a second calculation of each row", rowsConsistent);
  if (stated.length) {
    const under = new Map(stated.map((s) => [s.rowNumber, 0n]));
    let outside = 0;
    for (const l of r.lines) {
      const total = l.payoutRow === void 0 ? void 0 : under.get(l.payoutRow);
      if (total === void 0) outside++;
      else under.set(l.payoutRow, total + B(l.payoutAmount));
    }
    const off = stated.filter((s) => under.get(s.rowNumber) !== B(s.amount));
    const first = off[0];
    checks.that(
      "payout-rows-tie",
      "Each payout row equals the rows under it, added a second way",
      off.length === 0 && outside === 0 && statedRowNumbers.size === stated.length,
      [
        off.length ? `${off.length} payout row(s) differ from the rows under them; first: row ${first.rowNumber} says ${formatUSD(first.amount)}, the rows under it add up to ${formatUSD(Number(under.get(first.rowNumber)))}` : "",
        outside ? `${outside} row(s) sit under no payout row` : "",
        statedRowNumbers.size !== stated.length ? "a payout row is listed twice" : ""
      ].filter(Boolean).join("; ")
    );
  }
  const currencies = [...new Set([...r.lines.map((l) => l.currency), ...stated.map((s) => s.currency)].filter((c) => !!c).map(currencyCode))].sort();
  if (currencies.length) {
    checks.that("one-currency", "Every report row is in one currency", currencies.length === 1, `The report rows are in ${currencies.join(", ")}; amounts in different currencies cannot be added up or matched together`);
    if (currencies.length === 1 && currencies[0] !== "USD") {
      checks.that("currency-usd", "The report is in US dollars", false, `The report is in ${currencies[0]}. Its amounts are added and matched as written; the $ sign they are shown with is not their currency`, "warning");
    }
  }
  const lineByRow = new Map(r.lines.map((l) => [l.rowNumber, l]));
  const rowUse = /* @__PURE__ */ new Map();
  let groupsOk = true;
  const statedByRow = new Map(stated.map((s) => [s.rowNumber, s]));
  const windowOf = /* @__PURE__ */ new Map();
  let arrivalsOk = true;
  for (const p of r.payouts) {
    let total = 0n;
    const arrivals = [];
    for (const row of p.lineRows) {
      rowUse.set(row, (rowUse.get(row) ?? 0) + 1);
      const l = lineByRow.get(row);
      if (!l) groupsOk = false;
      else {
        total += B(l.payoutAmount);
        const own = l.payoutRow !== void 0 ? statedByRow.get(l.payoutRow)?.arrivalDate : l.arrivalDate;
        if (l.arrivalDate !== own) arrivalsOk = false;
        if (own !== void 0) arrivals.push(own);
      }
    }
    if (total !== B(p.amount)) groupsOk = false;
    const arrival = arrivals.length > 0 && arrivals.length === p.lineRows.length ? arrivals.sort()[arrivals.length - 1] : void 0;
    if (arrival !== p.arrivalDate) arrivalsOk = false;
    const day = dayNumber(p.date);
    windowOf.set(p.id, arrival !== void 0 ? { from: day, to: dayNumber(arrival) + r.windowDays } : { from: day - r.windowDays, to: day + r.windowDays });
  }
  if (r.lines.some((l) => rowUse.get(l.rowNumber) !== 1) || rowUse.size !== r.lines.length) groupsOk = false;
  checks.that("rows-grouped", "Every report row is in exactly one payout, and each payout is the sum of its rows", groupsOk);
  if (r.lines.some((l) => l.arrivalDate !== void 0) || stated.some((s) => s.arrivalDate !== void 0) || r.payouts.some((p) => p.arrivalDate !== void 0)) {
    checks.that("arrival-dates", "Each row's arriving-by date matches its payout row's", arrivalsOk);
  }
  const noArrival = stated.filter((s) => s.arrivalMissing);
  if (noArrival.length) {
    checks.that(
      "arrival-missing",
      "Every payout row has an arriving-by date",
      false,
      `${noArrival.length} payout row(s) have a blank arriving-by date, so their deposit was looked for within ${r.windowDays} day(s) of the payout date: row(s) ${rowList(noArrival.map((s) => s.rowNumber))}`,
      "warning"
    );
  }
  const lineTotal = r.lines.reduce((a, l) => a + B(l.payoutAmount), 0n);
  const payoutTotal = r.payouts.reduce((a, p) => a + B(p.amount), 0n);
  checks.cents("rows-total", "Report rows add up to the payouts", Number(lineTotal), Number(payoutTotal));
  const candidates = (p, d) => {
    const w = windowOf.get(p.id);
    const day = dayNumber(d.date);
    return p.amount > 0 && p.amount === d.amount && day >= w.from && day <= w.to;
  };
  const depositsFor = new Map(r.payouts.map((p) => [p.id, r.deposits.filter((d) => candidates(p, d)).length]));
  const payoutsFor = new Map(r.deposits.map((d) => [d.id, r.payouts.filter((p) => candidates(p, d)).length]));
  const payoutById = new Map(r.payouts.map((p) => [p.id, p]));
  const depositById = new Map(r.deposits.map((d) => [d.id, d]));
  const matchedP = r.matches.map((m) => m.payoutId);
  const matchedD = r.matches.map((m) => m.depositId);
  checks.that("match-unique-payout", "No payout is matched twice", new Set(matchedP).size === matchedP.length);
  checks.that("match-unique-deposit", "No bank deposit is matched twice", new Set(matchedD).size === matchedD.length);
  let exact = true;
  let unambiguous = true;
  for (const m of r.matches) {
    const p = payoutById.get(m.payoutId);
    const d = depositById.get(m.depositId);
    if (!p || !d || !candidates(p, d) || m.amount !== p.amount || m.daysApart !== dayNumber(d.date) - dayNumber(p.date)) {
      exact = false;
      continue;
    }
    if (depositsFor.get(p.id) !== 1 || payoutsFor.get(d.id) !== 1) unambiguous = false;
  }
  checks.that("match-exact", `Every match is the same amount to the cent, within ${r.windowDays} day(s)`, exact);
  checks.that("match-unambiguous", "No match was made where more than one pairing was possible", unambiguous);
  const ambiguousP = r.ambiguous.flatMap((a) => a.payoutIds);
  const ambiguousD = r.ambiguous.flatMap((a) => a.depositIds);
  const ambiguousReal = r.ambiguous.every((a) => a.payoutIds.length + a.depositIds.length > 2 && a.payoutIds.length > 0 && a.depositIds.length > 0) && ambiguousP.every((id) => (depositsFor.get(id) ?? 0) > 0) && ambiguousD.every((id) => (payoutsFor.get(id) ?? 0) > 0);
  checks.that("ambiguous-real", "Everything reported as ambiguous has more than one possible pairing", ambiguousReal);
  const shared = r.deposits.filter((d) => r.payouts.filter((p) => candidates(p, d)).length > 1 && r.payouts.some((p) => p.arrivalDate !== void 0 && candidates(p, d)));
  if (r.payouts.some((p) => p.arrivalDate !== void 0)) {
    const first = shared[0];
    checks.that(
      "deposit-one-payout",
      "No bank deposit could be taken by more than one payout of its amount",
      shared.length === 0,
      first ? `${shared.length} deposit(s) could each be taken by more than one payout of the same amount; these are listed as ambiguous, not matched. First: ${formatUSD(first.amount)} on ${first.date}, which ${r.payouts.filter((p) => candidates(p, first)).map((p) => p.key).join(", ")} could each take` : "",
      "warning"
    );
  }
  const noneMissed = r.unmatchedPayoutIds.every((id) => depositsFor.get(id) === 0) && r.unmatchedDepositIds.every((id) => payoutsFor.get(id) === 0);
  checks.that("unmatched-have-none", "Nothing reported as unmatched has a same-amount partner inside the date window", noneMissed);
  const side = (name, label, all, byId, matched, amb, unmatched, reported) => {
    const placed = [...matched, ...amb, ...unmatched];
    const once = new Set(placed).size === placed.length && placed.every((id) => byId.has(id));
    checks.that(`${name}-once`, `Every ${label} is in exactly one of matched, ambiguous, or unmatched`, once && placed.length === all.length, `${all.length} ${label}(s), ${placed.length} placed`);
    checks.equal(`${name}-count`, `Matched + ambiguous + unmatched = all ${label}s (count)`, all.length, matched.length + amb.length + unmatched.length);
    const add = (ids) => ids.reduce((a, id) => a + B(byId.get(id)?.amount ?? 0), 0n);
    const total = all.reduce((a, x) => a + B(x.amount), 0n);
    const parts = { matched: add(matched), ambiguous: add(amb), unmatched: add(unmatched) };
    checks.cents(`${name}-sum`, `Matched + ambiguous + unmatched = all ${label}s (amount, added a second way)`, Number(total), Number(parts.matched + parts.ambiguous + parts.unmatched));
    const same = reported.all.count === all.length && B(reported.all.sum) === total && reported.matched.count === matched.length && B(reported.matched.sum) === parts.matched && reported.ambiguous.count === amb.length && B(reported.ambiguous.sum) === parts.ambiguous && reported.unmatched.count === unmatched.length && B(reported.unmatched.sum) === parts.unmatched;
    checks.that(`${name}-totals`, `The ${label} totals shown match the second pass`, same);
    return parts;
  };
  const pParts = side("payouts", "payout", r.payouts, payoutById, matchedP, ambiguousP, r.unmatchedPayoutIds, r.totals.payouts);
  const dParts = side("deposits", "bank deposit", r.deposits, depositById, matchedD, ambiguousD, r.unmatchedDepositIds, r.totals.deposits);
  checks.cents("matched-equal", "Matched payouts = matched bank deposits", Number(pParts.matched), Number(dParts.matched));
  const open = r.unmatchedPayoutIds.length + ambiguousP.length;
  checks.that("all-payouts-matched", "Every payout was matched to one bank deposit", open === 0, `${r.unmatchedPayoutIds.length} unmatched, ${ambiguousP.length} ambiguous`, "warning");
  const mixedDates = r.payouts.filter((p) => new Set(p.lineRows.map((row) => lineByRow.get(row)?.payoutDate)).size > 1).length;
  checks.that("payout-dates", "Rows grouped into one payout share one payout date", mixedDates === 0, `${mixedDates} payout(s) have rows with different dates; the latest date was used`, "warning");
  const notPositive = r.payouts.filter((p) => p.amount <= 0).length;
  checks.that("payouts-positive", "Every payout is a positive amount", notPositive === 0, `${notPositive} payout(s) are zero or negative and cannot match a deposit`, "warning");
  return checks.all;
}
function strReconcileTables(r) {
  const d = toDecimal;
  const payoutById = new Map(r.payouts.map((p) => [p.id, p]));
  const depositById = new Map(r.deposits.map((x) => [x.id, x]));
  const t = r.totals;
  const summary = [
    ["Reconciliation", "Count", "Amount"],
    ["Payouts in the report", t.payouts.all.count, d(t.payouts.all.sum)],
    ["Payouts matched to one deposit", t.payouts.matched.count, d(t.payouts.matched.sum)],
    ["Payouts with more than one possible deposit (ambiguous)", t.payouts.ambiguous.count, d(t.payouts.ambiguous.sum)],
    ["Payouts with no deposit found", t.payouts.unmatched.count, d(t.payouts.unmatched.sum)],
    ["Bank deposits considered", t.deposits.all.count, d(t.deposits.all.sum)],
    ["Deposits matched to one payout", t.deposits.matched.count, d(t.deposits.matched.sum)],
    ["Deposits with more than one possible payout (ambiguous)", t.deposits.ambiguous.count, d(t.deposits.ambiguous.sum)],
    ["Deposits with no payout found", t.deposits.unmatched.count, d(t.deposits.unmatched.sum)]
  ];
  const arrives = r.payouts.some((p) => p.arrivalDate !== void 0);
  const arrival = (p) => arrives ? [p.arrivalDate ?? ""] : [];
  const matched = [
    ["Payout", "Payout date", ...arrives ? ["Arriving by"] : [], "Reservation codes", "Amount", "Deposit date", "Bank description", arrives ? "Days after payout date" : "Days apart"],
    ...r.matches.map((m) => {
      const p = payoutById.get(m.payoutId);
      const x = depositById.get(m.depositId);
      return [p.key, p.date, ...arrival(p), p.codes.join(" "), d(p.amount), x.date, x.description, m.daysApart];
    })
  ];
  const ambiguous = [["Group", "Kind", "Date", "Reference", "Amount"]];
  r.ambiguous.forEach((a, i) => {
    for (const id of a.payoutIds) {
      const p = payoutById.get(id);
      ambiguous.push([i + 1, "Payout", p.date, [p.key, ...p.codes].join(" "), d(p.amount)]);
    }
    for (const id of a.depositIds) {
      const x = depositById.get(id);
      ambiguous.push([i + 1, "Bank deposit", x.date, x.description, d(x.amount)]);
    }
  });
  const unmatchedPayouts = [
    ["Payout", "Payout date", ...arrives ? ["Arriving by"] : [], "Reservation codes", "Amount"],
    ...r.unmatchedPayoutIds.map((id) => {
      const p = payoutById.get(id);
      return [p.key, p.date, ...arrival(p), p.codes.join(" "), d(p.amount)];
    })
  ];
  const unmatchedDeposits = [
    ["Bank row", "Date", "Description", "Amount"],
    ...r.unmatchedDepositIds.map((id) => {
      const x = depositById.get(id);
      return [x.rowNumber, x.date, x.description, d(x.amount)];
    })
  ];
  const part = (l, role) => l.components[role] === void 0 ? "" : d(l.components[role]);
  const tied = (l) => !r.componentsMapped ? "Not checked" : l.amountOnly ? "Through its payout row" : l.ties ? "Yes" : "No";
  const rows = [
    ["Row", "Reservation code", "Payout date", "Gross earnings", "Host or service fees", "Processing fees", "Cleaning fees", "Taxes", "Adjustments", "Computed payout", "Reported payout", "Difference", "Ties"],
    ...r.lines.map((l) => [l.rowNumber, l.code, l.payoutDate, part(l, "gross"), part(l, "hostFee"), part(l, "processingFee"), part(l, "cleaningFee"), part(l, "taxes"), part(l, "adjustments"), d(l.computedPayout), d(l.payoutAmount), d(l.difference), tied(l)])
  ];
  const payoutRows = [
    ["Payout row", "Payout id", "Payout date", "Paid out", "Rows under it add up to", "Difference", "Rows under it"],
    ...(r.payoutRows ?? []).map((s) => {
      const under = r.lines.filter((l) => l.payoutRow === s.rowNumber);
      const total = sum(under.map((l) => l.payoutAmount));
      return [s.rowNumber, s.payoutId, s.payoutDate, d(s.amount), d(total), d(s.amount - total), under.map((l) => l.rowNumber).join(" ")];
    })
  ];
  const pendingRows = [["Row", "Reservation code", "Payout amount"], ...(r.pendingRows ?? []).map((x) => [x.rowNumber, x.code, d(x.amount)])];
  return { summary, matched, ambiguous, unmatchedPayouts, unmatchedDeposits, rows, payoutRows, pendingRows };
}

export {
  isIsoDate,
  pmCellToCents,
  pmCellToIsoDate,
  pmNormalizeHeader,
  STR_COMPONENT_ROLES,
  STR_PAYOUT_ROLES,
  STR_BANK_ROLES,
  STR_ROLE_LABELS,
  STR_BANK_LABELS,
  STR_DEFAULT_EFFECTS,
  STR_DEFAULT_WINDOW_DAYS,
  strRecognizePayoutLayout,
  strGuessPayoutColumns,
  strGuessBankColumns,
  strExtractPayoutLines,
  strExtractBankDeposits,
  reconcileStrPayouts,
  verifyStrReconciliation,
  strReconcileTables
};
