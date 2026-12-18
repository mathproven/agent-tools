// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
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
  ecUnlistedTypeCounts
} from "./cells.mjs";
import {
  bkLayoutChecks,
  bkLayoutOf,
  bkLayoutPageMapping,
  bkLayoutSaid,
  bkLayoutSignRule,
  bkLayoutStatusRule,
  bkPendingNote,
  bkReadStatementRows,
  bkRecognizeLayout
} from "./layouts.mjs";
import {
  bkGuessStatementColumns,
  bkHeaderList
} from "./cells-2.mjs";
import {
  pmAddDays,
  pmDaysBetween
} from "./sheetCells.mjs";
import {
  isIsoDate
} from "./reconcile.mjs";
import {
  CheckList,
  formatUSD,
  toDecimal
} from "./money.mjs";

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
