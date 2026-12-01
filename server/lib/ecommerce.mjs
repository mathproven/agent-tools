// Mathproven agent tools 0.1.7. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  EC_CATEGORIES,
  EC_CATEGORY_LABELS,
  EC_DEFAULT_ACCOUNTS,
  EC_LEDGER_LABELS,
  EC_LEDGER_ROLES,
  EC_ORDER_LABELS,
  EC_ORDER_ROLES,
  EC_SQUARE_TRANSACTIONS_REFUSAL,
  ecBalanceChainCheck,
  ecCellToIsoDate,
  ecConversionRows,
  ecCurrencyCode,
  ecCurrencyCounts,
  ecDefaultCategory,
  ecDescriptionAmount,
  ecFeeLabel,
  ecFileChecks,
  ecGuessCategory,
  ecGuessLedgerColumns,
  ecGuessOrderColumns,
  ecHeaderList,
  ecIsSettlementSummary,
  ecIsSquareTransactions,
  ecJournalLine,
  ecLaterStatusCheck,
  ecLedgerRowTypes,
  ecLineParts,
  ecMoneyCell,
  ecNormalizeType,
  ecRowType,
  ecSetAsideCounts,
  ecStateCode,
  ecStateName,
  ecUnlistedTypeCounts
} from "./cells.mjs";
import {
  BK_LAYOUTS,
  bkLayoutChecks,
  bkLayoutPageMapping,
  bkLayoutSignRule,
  bkLayoutStatusRule,
  bkPendingNote,
  bkReadStatementRows,
  bkRecognizeLayout
} from "./layouts.mjs";
import {
  BK_ROLE_LABELS,
  BK_STATEMENT_ROLES,
  bkGuessStatementColumns,
  bkHeaderList
} from "./cells-2.mjs";
import {
  verifyTemplateWorkbook
} from "./templates.mjs";
import {
  SITE_URL
} from "./present.mjs";
import {
  readXlsx,
  writeXlsx
} from "./fflate.mjs";
import {
  AgentInputError,
  columnsInput,
  mapColumns,
  oneFile,
  preferSheet
} from "./sheets.mjs";
import {
  scaledFormat,
  scaledParseNumber,
  sheetCell,
  sheetDataRows,
  sheetIsTotalWord,
  sheetNormalizeHeader,
  sheetRowChecks
} from "./sheetInput.mjs";
import {
  pmAddDays,
  pmDaysBetween
} from "./sheetCells.mjs";
import {
  isIsoDate
} from "./reconcile.mjs";
import {
  CheckList,
  assertCents,
  formatUSD,
  parseAmount,
  percentToBasisPoints,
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
  const negate = (cents) => cents === 0 ? 0 : -cents;
  const out = { lines: [], problems: [], ignoredRows: 0, setAside: [] };
  for (let i = mapping.headerRow + 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.every((cell2) => cell2.trim() === "")) continue;
    const cell = (index) => index === void 0 || index < 0 ? "" : (row[index] ?? "").trim();
    const reasons = [];
    const money = (text2, what) => {
      try {
        return ecMoneyCell(text2, mapping.decimalComma);
      } catch {
        reasons.push(`the ${what} "${text2}" could not be read`);
        return void 0;
      }
    };
    const readDate = (text2) => {
      if (text2 === "") {
        reasons.push("no date");
        return "";
      }
      try {
        return ecCellToIsoDate(text2, mapping.dateOrder);
      } catch {
        reasons.push(`the date "${text2}" could not be read`);
        return "";
      }
    };
    const currency = ecCurrencyCode(cell(mapping.currency));
    if (ecIsSettlementSummary(row, mapping)) {
      const depositDate = cell(mapping.depositDateColumn);
      const date2 = readDate(depositDate !== "" ? depositDate : cell(col.date));
      const total = money(cell(mapping.totalColumn), "settlement total");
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
    if (rowType.setAside) {
      const aside = { rowNumber: i + 1, typeText: rowType.baseType, reason: rowType.setAside };
      const quiet = (text2) => {
        try {
          return ecMoneyCell(text2, mapping.decimalComma);
        } catch {
          return void 0;
        }
      };
      try {
        if (dateText !== "") aside.date = ecCellToIsoDate(dateText, mapping.dateOrder);
      } catch {
      }
      const netValue = quiet(netText);
      const amountValue = quiet(amountText);
      const feesValue = quiet(feesText);
      const fees2 = mapping.feesAreSubtracted ? -(feesValue ?? 0) : feesValue ?? 0;
      const net2 = netValue !== void 0 ? netValue : amountValue !== void 0 ? amountValue + fees2 : void 0;
      if (net2 !== void 0) aside.net = net2;
      const balance = quiet(cell(mapping.balanceColumn));
      if (balance !== void 0) aside.balance = balance;
      if (currency !== "") aside.currency = currency;
      out.setAside.push(aside);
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
    const chosen = mapping.categories[key];
    const fallback = chosen === void 0 ? ecDefaultCategory(row, mapping, rowType) : void 0;
    const category = chosen !== void 0 ? chosen : fallback.category;
    const feeType = ecFeeLabel(category, rowType.baseType, description);
    let amount2 = amountCell === void 0 ? 0 : amountCell;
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
      amount2 = split.reduce((a, p) => a + p.amount, 0);
    } else {
      if (mapping.feesAreSubtracted) fees = negate(fees);
      if (category === "payout") {
        const written = amountCell === void 0 && feesCell === void 0 && netCell === void 0 ? ecDescriptionAmount(description) : void 0;
        if (written !== void 0) amount2 = negate(written);
        else if (mapping.payoutsArePositive) {
          amount2 = negate(amount2);
          if (net !== void 0) net = negate(net);
        }
      }
    }
    const line = { rowNumber: i + 1, date, typeText, description, category, feeType, amount: amount2 === 0 ? 0 : amount2, fees: fees === 0 ? 0 : fees };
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

// packages/core/src/ecommerce/monthlyBooks.ts
function ecMonthJournal(m) {
  const a = EC_DEFAULT_ACCOUNTS;
  return [
    ...ecJournalLine(a.payout, m.payouts, "debit"),
    ...ecJournalLine(a.balance, m.balanceChange, "debit"),
    ...m.feeTypes.flatMap((f) => ecJournalLine(`${a.fee}: ${f.feeType}`, f.amount, "debit")),
    ...ecJournalLine(a.refund, m.refunds, "debit"),
    ...ecJournalLine(a.sale, m.sales, "credit"),
    ...ecJournalLine(a.shipping, m.shipping, "credit"),
    ...ecJournalLine(a.tax, m.tax, "credit"),
    ...ecJournalLine(a.adjustment, m.adjustments, "credit")
  ];
}
function ecVerifyMonthlyBooks(input, result) {
  const checks = new CheckList();
  const B = BigInt;
  const problems = input.problems ?? [];
  checks.that("rows-read", "Every row with data in the file was read", problems.length === 0, `${problems.length} row(s) could not be read and are not in the result; first: row ${problems[0]?.rowNumber}: ${problems[0]?.reason}`);
  const withNet = input.lines.filter((l) => l.net !== void 0);
  if (withNet.length > 0) {
    const off = withNet.filter((l) => l.amount + l.fees !== l.net);
    checks.that("rows-net", "Every row ties: amount + fees = net", off.length === 0, off[0] ? `${off.length} row(s) do not tie; first: row ${off[0].rowNumber} is off by ${formatUSD(off[0].net - off[0].amount - off[0].fees)}` : void 0);
  }
  const chain = ecBalanceChainCheck(input.lines, input.setAside ?? [], input.openingBalance);
  if (chain) checks.add(chain);
  const later = ecLaterStatusCheck(input.lines);
  if (later) checks.add(later);
  const activity = /* @__PURE__ */ new Map();
  const everything = /* @__PURE__ */ new Map();
  let fileTotal = 0n;
  for (const l of input.lines) {
    const month = l.date.slice(0, 7);
    const value = B(l.amount) + B(l.fees);
    fileTotal += value;
    everything.set(month, (everything.get(month) ?? 0n) + value);
    const notPayout = l.parts ? l.parts.reduce((a, p) => p.category === "payout" ? a : a + B(p.amount), 0n) + B(l.fees) : l.category === "payout" ? B(l.fees) : value;
    activity.set(month, (activity.get(month) ?? 0n) + notPayout);
  }
  const monthsMatch = result.months.length === everything.size && result.months.every((m) => everything.has(m.month)) && result.months.every((m, i) => i === 0 || m.month > result.months[i - 1].month);
  checks.that("months-listed", "Every month in the file has one row in the summary, in order", monthsMatch);
  for (const m of result.months) {
    const formula = m.sales + m.shipping + m.tax - m.fees - m.refunds + m.adjustments;
    checks.cents(`activity-${m.month}`, `${m.month}: sales + shipping + tax − fees − refunds ± adjustments = net activity`, Number(activity.get(m.month) ?? 0n), formula);
    checks.cents(`balance-${m.month}`, `${m.month}: net activity − payouts = change in balance`, Number(everything.get(m.month) ?? 0n), m.netActivity - m.payouts);
  }
  const shownOk = [...result.months, result.totals].every((m) => m.netActivity === m.sales + m.shipping + m.tax - m.fees - m.refunds + m.adjustments && m.balanceChange === m.netActivity - m.payouts);
  checks.that("figures-consistent", "Net activity and change in balance shown for each month match their parts", shownOk);
  checks.cents("types-total", "Type totals for all months re-add to the file total (second pass)", Number(fileTotal), Number(result.months.reduce((a, m) => a + B(m.balanceChange), 0n)));
  const keys = ["rows", "sales", "shipping", "tax", "fees", "refunds", "adjustments", "netActivity", "payouts", "balanceChange"];
  checks.that("totals-row", "The Total row is the months added up", keys.every((k) => B(result.totals[k]) === result.months.reduce((a, m) => a + B(m[k]), 0n)) && result.totals.rows === input.lines.length);
  const feeTypesOk = [...result.months, result.totals].every((m) => m.feeTypes.reduce((a, f) => a + B(f.amount), 0n) === B(m.fees));
  checks.that("fee-types", "Fees by type add up to total fees, for each month and in total", feeTypesOk);
  let debits = 0n;
  let credits = 0n;
  let unbalanced = "";
  for (const m of result.months) {
    const d = m.journal.reduce((a, j) => a + B(j.debit), 0n);
    const c = m.journal.reduce((a, j) => a + B(j.credit), 0n);
    if (d !== c && !unbalanced) unbalanced = m.month;
    debits += d;
    credits += c;
  }
  checks.that("journal-months", "Each month’s journal entry balances", unbalanced === "", `${unbalanced} does not balance`);
  checks.cents("journal-balanced", "Journal entries: debits = credits", Number(debits), Number(credits));
  if (input.openingBalance !== void 0 && input.closingBalance !== void 0) {
    checks.cents("balance", "Opening balance + every row = closing balance", input.closingBalance, Number(B(input.openingBalance) + fileTotal));
  }
  const deposits = input.lines.filter((l) => l.settlementTotal);
  if (deposits.length > 0) {
    const deposited = -deposits.reduce((a, l) => a + B(l.amount), 0n);
    const rowsNet = input.lines.reduce((a, l) => l.settlementTotal ? a : a + B(l.amount) + B(l.fees), 0n);
    checks.cents("settlement-total", "The rows add up to the settlement total, the deposit to the bank", Number(deposited), Number(rowsNet));
  }
  const emptyPayouts = input.lines.filter((l) => l.category === "payout" && l.amount === 0).length;
  checks.that("payout-amounts", "Every deposit or payout row has an amount", emptyPayouts === 0, `${emptyPayouts} payout row(s) have no amount, so payouts may be understated`, "warning");
  return [...checks.all, ...ecFileChecks({ currencies: ecCurrencyCounts(input.lines), unlistedTypes: ecUnlistedTypeCounts(input.lines), conversions: ecConversionRows(input.lines), setAside: ecSetAsideCounts(input.setAside ?? []) })];
}
function ecMonthlyBooks(input) {
  if (input.lines.length === 0) throw new Error("No rows were read. Check the header row and the column mapping.");
  for (const line of input.lines) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(line.date)) throw new Error(`Row ${line.rowNumber} has no valid date.`);
  }
  const negate = (cents) => cents === 0 ? 0 : -cents;
  const totalsOf = (month, lines) => {
    const byCategory = /* @__PURE__ */ new Map();
    const byFeeType = /* @__PURE__ */ new Map();
    for (const line of lines) {
      for (const part of ecLineParts(line)) {
        byCategory.set(part.category, (byCategory.get(part.category) ?? 0) + part.amount);
        if (part.category === "fee") {
          const feeType = part.feeType === void 0 ? "" : part.feeType;
          byFeeType.set(feeType, (byFeeType.get(feeType) ?? 0) + part.amount);
        }
      }
    }
    const of = (category) => byCategory.get(category) ?? 0;
    const sales = of("sale");
    const shipping = of("shipping");
    const tax = of("tax");
    const fees = negate(of("fee"));
    const refunds = negate(of("refund"));
    const adjustments = of("adjustment");
    const payouts = negate(of("payout"));
    const netActivity = sales + shipping + tax - fees - refunds + adjustments;
    return {
      month,
      rows: lines.length,
      sales,
      shipping,
      tax,
      fees,
      feeTypes: [...byFeeType.entries()].map(([feeType, amount2]) => ({ feeType, amount: negate(amount2) })).sort((a, b) => a.feeType < b.feeType ? -1 : a.feeType > b.feeType ? 1 : 0),
      refunds,
      adjustments,
      netActivity,
      payouts,
      balanceChange: netActivity - payouts
    };
  };
  const monthNames = [...new Set(input.lines.map((line) => line.date.slice(0, 7)))].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const months = monthNames.map((month) => {
    const figures = totalsOf(month, input.lines.filter((line) => line.date.slice(0, 7) === month));
    return { ...figures, journal: ecMonthJournal(figures) };
  });
  const totals = totalsOf("Total", input.lines);
  return { months, totals, checks: ecVerifyMonthlyBooks(input, { months, totals }) };
}
function ecBooksTables(r) {
  const d = toDecimal;
  const row = (m) => [m.month, m.rows, d(m.sales), d(m.shipping), d(m.tax), d(m.fees), d(m.refunds), d(m.adjustments), d(m.netActivity), d(m.payouts), d(m.balanceChange)];
  const summary = [["Month", "Rows", "Sales", "Shipping", "Tax collected", "Fees", "Refunds", "Adjustments", "Net activity", "Payouts", "Change in balance"], ...r.months.map(row), row(r.totals)];
  const fees = [["Month", "Fee type", "Amount"], ...r.months.flatMap((m) => m.feeTypes.map((f) => [m.month, f.feeType, d(f.amount)])), ...r.totals.feeTypes.map((f) => ["Total", f.feeType, d(f.amount)])];
  const journal = [["Month", "Account", "Debit", "Credit"], ...r.months.flatMap((m) => m.journal.map((j) => [m.month, j.account, j.debit ? d(j.debit) : "", j.credit ? d(j.credit) : ""]))];
  return { summary, fees, journal };
}

// packages/core/src/ecommerce/payoutJournal.ts
function ecPayoutComponents(lines) {
  const order = ["sale", "shipping", "tax", "refund", "adjustment"];
  const byCategory = /* @__PURE__ */ new Map();
  const byFeeType = /* @__PURE__ */ new Map();
  let payout;
  for (const line of lines) {
    for (const part of ecLineParts(line)) {
      if (part.category === "payout") payout = (payout ?? 0) - part.amount;
      else if (part.category === "fee") byFeeType.set(part.feeType ?? "Fees", (byFeeType.get(part.feeType ?? "Fees") ?? 0) + part.amount);
      else byCategory.set(part.category, (byCategory.get(part.category) ?? 0) + part.amount);
    }
  }
  const components = [];
  for (const category of order.slice(0, 3)) if (byCategory.has(category)) components.push({ label: EC_CATEGORY_LABELS[category], account: EC_DEFAULT_ACCOUNTS[category], amount: byCategory.get(category) });
  for (const feeType of [...byFeeType.keys()].sort()) components.push({ label: feeType, account: EC_DEFAULT_ACCOUNTS.fee, amount: byFeeType.get(feeType) });
  for (const category of order.slice(3)) if (byCategory.has(category)) components.push({ label: EC_CATEGORY_LABELS[category], account: EC_DEFAULT_ACCOUNTS[category], amount: byCategory.get(category) });
  const conversions = ecConversionRows(lines);
  return { components, payoutAmount: payout, net: components.reduce((a, c) => a + c.amount, 0), currencies: ecCurrencyCounts(lines), unlistedTypes: ecUnlistedTypeCounts(lines), ...conversions.rows > 0 ? { conversions } : {} };
}
function ecPayoutGroups(lines) {
  if (!lines.some((l) => l.payoutId !== void 0)) return [];
  const groups = /* @__PURE__ */ new Map();
  const dates = /* @__PURE__ */ new Map();
  for (const line of lines) {
    const id = line.payoutId ?? "";
    const g = groups.get(id) ?? { payoutId: id, rows: 0, net: 0 };
    g.rows += 1;
    for (const part of ecLineParts(line)) if (part.category !== "payout") g.net += part.amount;
    groups.set(id, g);
    if (line.payoutDate) dates.set(id, (dates.get(id) ?? /* @__PURE__ */ new Set()).add(line.payoutDate));
  }
  for (const [id, set] of dates) if (set.size === 1) groups.get(id).payoutDate = [...set][0];
  return [...groups.values()];
}
function ecPayoutLines(lines, payoutId) {
  return lines.filter((l) => (l.payoutId ?? "") === payoutId);
}
function ecPayoutJournal(input) {
  const { components, payoutAmount, bankDeposit } = input;
  if (components.length === 0) throw new Error("Add at least one component of the payout.");
  assertCents(payoutAmount, "The payout amount");
  if (bankDeposit !== void 0) assertCents(bankDeposit, "The bank deposit");
  for (const c of components) assertCents(c.amount, `The amount for "${c.label}"`);
  const bankAccount = input.bankAccount.trim();
  if (bankAccount === "") throw new Error("Name the account the bank deposit is posted to.");
  const payoutDate = input.payoutDate === void 0 ? "" : input.payoutDate;
  if (payoutDate !== "" && !isIsoDate(payoutDate)) throw new Error(`"${payoutDate}" is not a valid payout date.`);
  for (const c of components) {
    if (c.amount !== 0 && c.account.trim() === "") throw new Error(`Name the account for "${c.label}".`);
  }
  const componentsTotal = components.reduce((total, c) => total + c.amount, 0);
  const lines = [{ label: "Payout", account: bankAccount, debit: payoutAmount > 0 ? payoutAmount : 0, credit: payoutAmount < 0 ? -payoutAmount : 0 }];
  for (const c of components) {
    if (c.amount === 0) continue;
    lines.push({ label: c.label, account: c.account.trim(), debit: c.amount < 0 ? -c.amount : 0, credit: c.amount > 0 ? c.amount : 0 });
  }
  const debits = lines.reduce((total, line) => total + line.debit, 0);
  const credits = lines.reduce((total, line) => total + line.credit, 0);
  const checks = new CheckList();
  checks.cents("components-sum", "Components add up to the payout", payoutAmount, componentsTotal);
  if (bankDeposit !== void 0) checks.cents("deposit-match", "Payout = bank deposit", bankDeposit, payoutAmount);
  else checks.that("deposit-entered", "A bank deposit amount was entered to match the payout against", false, "No bank deposit amount was entered, so the payout was not matched to the bank", "warning");
  checks.cents("journal-balanced", "Journal entry balances: debits = credits", debits, credits);
  let fromComponents = 0n;
  for (const c of components) fromComponents += BigInt(c.amount);
  let fromLines = 0n;
  for (const line of lines.slice(1)) fromLines += BigInt(line.credit) - BigInt(line.debit);
  checks.cents("second-pass", "Journal lines re-add to the components (second pass)", Number(fromComponents), Number(fromLines));
  if (input.payoutFromRows) {
    checks.that("deposit-required", "A bank deposit was entered to check a payout amount taken from the rows", bankDeposit !== void 0, "The payout amount was filled from the net of the payout's own rows, so the components add up to it by construction. Only the bank deposit checks them: enter it.");
  }
  const fileChecks = ecFileChecks({ currencies: input.currencies ?? [], unlistedTypes: input.unlistedTypes ?? [], ...input.conversions ? { conversions: input.conversions } : {}, setAside: input.setAside ?? [] });
  return { payoutDate, payoutAmount, bankDeposit, componentsTotal, difference: payoutAmount - componentsTotal, lines, debits, credits, checks: [...checks.all, ...fileChecks] };
}
function ecPayoutTable(r) {
  return [
    ["Component", "Account", "Debit", "Credit"],
    ...r.lines.map((l) => [l.label, l.account, l.debit ? toDecimal(l.debit) : "", l.credit ? toDecimal(l.credit) : ""]),
    ["Total", "", toDecimal(r.debits), toDecimal(r.credits)]
  ];
}

// packages/core/src/ecommerce/productSales.ts
var EC_NO_PRODUCT_NAMED = "No product named";
var EC_PRODUCT_SALES_ROLES = ["amount", "name", "sku", "quantity", "orderId", "date"];
var EC_PRODUCT_SALES_LABELS = {
  amount: "Item total",
  name: "Item name",
  sku: "SKU",
  quantity: "Quantity",
  orderId: "Order id or number",
  date: "Order date"
};
var UNIT_PRICE_PHRASES = ["unit price", "line item price", "item price", "price each", "price per unit", "sale price", "price"];
var UNIT_PRICE_NEVER_BESIDE = /(?:compare|original|list|regular|cost|total|subtotal|tax|shipping|discount|fee|fees|refund|refunded)/;
var SYNONYMS = {
  amount: [
    "item total",
    "line total",
    "line item total",
    "item subtotal",
    "line subtotal",
    "line item subtotal",
    "item amount",
    "line amount",
    "line item amount",
    "extended price",
    "extended amount",
    "total price",
    "item sales",
    "product sales",
    "net sales",
    "gross sales",
    "sales amount",
    "sale amount",
    "amount",
    "subtotal",
    "total",
    "sales"
  ],
  name: ["item name", "item title", "product name", "product title", "line item name", "line item title", "listing title", "item description", "product description", "line item description", "item", "product", "title", "description"],
  sku: ["sku", "item sku", "product sku", "variant sku", "line item sku", "seller sku", "stock keeping unit", "item code", "product code", "part number"],
  quantity: ["quantity", "qty", "item quantity", "line item quantity", "quantity sold", "quantity purchased", "quantity ordered", "units sold", "units", "number of items"],
  orderId: ["order id", "order number", "order no", "order name", "order reference", "order ref", "sale id", "sale number", "receipt id", "receipt number", "transaction id", "order"],
  date: ["order date", "sale date", "date of sale", "purchase date", "date ordered", "date sold", "sold on", "ordered on", "transaction date", "date paid", "paid at", "created at", "date", "created"]
};
var NEVER_BESIDE = {
  amount: /\b(?:tax|taxes|taxable|vat|gst|shipping|postage|discount|discounts|coupon|fee|fees|refund|refunds|refunded|order|unit|each|quantity|qty|count|weight|rate|percent)\b/,
  name: /\b(?:total|subtotal|amount|price|cost|tax|fee|quantity|qty|count|id|number|code|sku|date|status|type|url|link|image|weight|category)\b/,
  sku: /\b(?:total|amount|price|quantity|qty|count|date|name|title)\b/,
  quantity: /\b(?:refunded|returned|shipped|fulfilled|available|stock|inventory|remaining|cancelled|canceled|price|amount|cost|total|tax|weight)\b/,
  orderId: /\b(?:date|total|subtotal|amount|status|type|note|notes|tax|shipping|discount|quantity|qty|count|value|currency|item|line)\b/,
  date: /\b(?:ship|shipped|shipping|delivery|delivered|refund|refunded|cancelled|canceled|updated|due|payout|deposit)\b/
};
var MATCH_ORDER = ["orderId", "date", "sku", "quantity", "amount", "name"];
var CURRENCY_WORDS = /\b(?:usd|cad|aud|eur|gbp)\b/g;
function headerWords(text2) {
  return sheetNormalizeHeader(text2).replace(/\blineitem\b/g, "line item").replace(CURRENCY_WORDS, " ").replace(/\s+/g, " ").trim();
}
function matchRow(header) {
  const names = header.map(headerWords);
  const columns = { amount: -1, name: -1, sku: -1, quantity: -1, orderId: -1, date: -1 };
  const taken = /* @__PURE__ */ new Set();
  let hits = 0;
  for (const exact of [true, false]) {
    for (const role of MATCH_ORDER) {
      if (columns[role] >= 0) continue;
      search: for (const phrase of SYNONYMS[role]) {
        if (!exact && !phrase.includes(" ")) continue;
        for (let i = 0; i < names.length; i++) {
          const name = names[i];
          if (taken.has(i) || name === "") continue;
          let found = name === phrase;
          if (!exact && !found) {
            const padded = ` ${name} `;
            const at = padded.indexOf(` ${phrase} `);
            found = at >= 0 && !NEVER_BESIDE[role].test(`${padded.slice(0, at)} ${padded.slice(at + phrase.length + 2)}`);
          }
          if (found) {
            columns[role] = i;
            taken.add(i);
            hits++;
            break search;
          }
        }
      }
    }
  }
  return { columns, hits };
}
function unitPriceColumn(header, columns) {
  const taken = new Set(Object.values(columns).filter((c) => c >= 0));
  const names = header.map(headerWords);
  for (const exact of [true, false]) {
    for (const phrase of UNIT_PRICE_PHRASES) {
      if (!exact && !phrase.includes(" ")) continue;
      for (let i = 0; i < names.length; i++) {
        const name = names[i];
        if (taken.has(i) || name === "") continue;
        if (exact ? name === phrase : ` ${name} `.includes(` ${phrase} `) && !UNIT_PRICE_NEVER_BESIDE.test(name)) return i;
      }
    }
  }
  return -1;
}
function mappingAt(rows, headerRow, columns) {
  const mapping = { headerRow, columns, dateOrder: "mdy" };
  const price = unitPriceColumn(rows[headerRow] ?? [], columns);
  if (price < 0) return mapping;
  mapping.unitPrice = price;
  if (columns.amount >= 0 && columns.quantity >= 0 && writtenOncePerOrder(rows.slice(headerRow + 1), columns.amount, price, columns.quantity)) mapping.columns = { ...columns, amount: -1 };
  return mapping;
}
function writtenOncePerOrder(data, totalCol, priceCol, qtyCol) {
  let groups = 0;
  let group = null;
  const close = () => {
    if (group && group.followers > 0) {
      groups++;
      if (group.total !== group.items) return false;
    }
    return true;
  };
  try {
    for (const row of data) {
      if (row.every((c) => c.trim() === "")) continue;
      const p = ecMoneyCell(row[priceCol]);
      if (p === void 0) continue;
      const item = BigInt(p) * BigInt(scaledParseNumber((row[qtyCol] ?? "").trim(), 0, "quantity"));
      const t = ecMoneyCell(row[totalCol]);
      if (t !== void 0) {
        if (!close()) return false;
        group = { total: BigInt(t), items: item, followers: 0 };
      } else {
        if (!group) return false;
        group.items += item;
        group.followers++;
      }
    }
  } catch {
    return false;
  }
  return close() && groups > 0;
}
function ecGuessProductSalesColumns(rows, atHeaderRow) {
  if (atHeaderRow !== void 0) return mappingAt(rows, atHeaderRow, matchRow(rows[atHeaderRow] ?? []).columns);
  const firstFilled = Math.max(0, rows.findIndex((r) => r.some((c) => c.trim() !== "")));
  let best = { headerRow: firstFilled, ...matchRow(rows[firstFilled] ?? []) };
  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    const m = matchRow(rows[i] ?? []);
    if (m.hits > best.hits) best = { headerRow: i, ...m };
  }
  return mappingAt(rows, best.headerRow, best.columns);
}
function isTotalLabel(cell) {
  return /^(?:grand|statement|report|page|sub)?[\s-]*totals?[\s:.]*$/i.test(cell);
}
function ecReadProductSalesRows(rows, mapping, options = {}) {
  if (rows.length <= mapping.headerRow + 1) throw new Error("The file has no rows under its header row.");
  const col = mapping.columns;
  const headers = ecHeaderList(rows, mapping.headerRow);
  const price = col.amount < 0 && mapping.unitPrice !== void 0 && mapping.unitPrice >= 0 ? mapping.unitPrice : -1;
  if (col.amount < 0 && price < 0) throw new Error(`No "Item total" column could be identified (${headers}). Choose it in the column mapping.`);
  if (price >= 0 && col.quantity < 0) throw new Error(`A unit price needs the "Quantity" column to give an item total (${headers}). Choose it in the column mapping, or choose the item total column.`);
  if (col.name < 0 && col.sku < 0) throw new Error(`No "Item name" or "SKU" column could be identified (${headers}). Choose at least one of them in the column mapping.`);
  if (options.datesNeeded && col.date < 0) throw new Error(`No "Order date" column could be identified (${headers}). Choose it in the column mapping, or clear the date range.`);
  const chosen = [...EC_PRODUCT_SALES_ROLES.map((role) => col[role]), price].filter((index) => index >= 0);
  if (new Set(chosen).size !== chosen.length) throw new Error("The same column is chosen for two different parts. Each column can be used once.");
  const out = { rows: [], problems: [], skipped: [], hasQuantity: col.quantity >= 0, hasOrderIds: col.orderId >= 0, hasDates: col.date >= 0, fromUnitPrice: price >= 0 };
  for (const { rowNumber, cells } of sheetDataRows(rows, mapping.headerRow)) {
    const sku = sheetCell(cells, col.sku);
    const name = sheetCell(cells, col.name);
    const orderId = sheetCell(cells, col.orderId);
    const amountText = sheetCell(cells, price >= 0 ? price : col.amount);
    const quantityText = sheetCell(cells, col.quantity);
    const dateText = sheetCell(cells, col.date);
    if (sku === "" && (sheetIsTotalWord(orderId) || isTotalLabel(name) || orderId === "" && (sheetIsTotalWord(name) || name === "" && cells.some(sheetIsTotalWord)))) {
      out.skipped.push({ rowNumber, reason: "total line" });
      continue;
    }
    const reasons = [];
    let amount2;
    try {
      amount2 = ecMoneyCell(amountText);
      if (amount2 === void 0) {
        out.skipped.push({ rowNumber, reason: "no item total" });
        continue;
      }
    } catch {
      reasons.push(`the ${price >= 0 ? "unit price" : "item total"} "${amountText}" could not be read`);
    }
    let quantity = 1;
    if (col.quantity >= 0) {
      if (quantityText === "") reasons.push("no quantity");
      else {
        try {
          quantity = scaledParseNumber(quantityText, 0, "quantity");
        } catch {
          reasons.push(`the quantity "${quantityText}" is not a whole number`);
        }
      }
    }
    if (price >= 0 && amount2 !== void 0 && reasons.length === 0) {
      const total = BigInt(amount2) * BigInt(quantity);
      if (total > BigInt(Number.MAX_SAFE_INTEGER) || total < -BigInt(Number.MAX_SAFE_INTEGER)) reasons.push(`the unit price "${amountText}" times the quantity is out of range`);
      else amount2 = Number(total) === 0 ? 0 : Number(total);
    }
    let date = "";
    if (dateText !== "") {
      try {
        date = ecCellToIsoDate(dateText, mapping.dateOrder);
      } catch {
        if (options.datesNeeded) reasons.push(`the order date "${dateText}" could not be read`);
      }
    } else if (options.datesNeeded) reasons.push("no order date, so it cannot be placed in the date range");
    if (reasons.length > 0 || amount2 === void 0) {
      out.problems.push({ rowNumber, reason: reasons.join("; ") });
      continue;
    }
    out.rows.push({ rowNumber, sku, name, quantity, orderId, date, amount: amount2 });
  }
  return out;
}
function spelled(raw) {
  return raw.trim().replace(/\s+/g, " ").toLowerCase();
}
function ecProductSalesKey(sku, name) {
  const bySku = spelled(sku);
  if (bySku !== "") return `sku ${bySku}`;
  const byName = spelled(name);
  return byName === "" ? "" : `name ${byName}`;
}
function plus(a, b, what) {
  const total = a + b;
  if (!Number.isSafeInteger(total)) throw new Error(`The ${what} is too large.`);
  return total;
}
function roundedShare(n, d) {
  const size = n < 0n ? -n : n;
  const quotient = (2n * size + d) / (2n * d);
  if (quotient > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("A share of net is too large.");
  return Number(n < 0n ? -quotient : quotient);
}
function repeatedRows(rows) {
  const seen = /* @__PURE__ */ new Set();
  const again = /* @__PURE__ */ new Set();
  for (const r of rows) {
    if (seen.has(r.rowNumber)) again.add(r.rowNumber);
    seen.add(r.rowNumber);
  }
  return [...again].sort((x, y) => x - y);
}
function ecProductSales(input) {
  if (input.rows.length === 0) throw new Error("No item rows were read. Check the header row and the column mapping.");
  for (const r of input.rows) {
    if (!Number.isSafeInteger(r.amount)) throw new Error(`The item total on row ${r.rowNumber} must be a whole number of cents.`);
    if (!Number.isSafeInteger(r.quantity)) throw new Error(`The quantity on row ${r.rowNumber} must be a whole number.`);
    if (r.date !== "" && !isIsoDate(r.date)) throw new Error(`The order date on row ${r.rowNumber} must be written YYYY-MM-DD.`);
  }
  const { from, to } = input;
  if (from !== void 0 && !isIsoDate(from)) throw new Error("The first date of the range must be written YYYY-MM-DD.");
  if (to !== void 0 && !isIsoDate(to)) throw new Error("The last date of the range must be written YYYY-MM-DD.");
  if (from !== void 0 && to !== void 0 && from > to) throw new Error("Set the first date of the range on or before the last date.");
  const ranged = from !== void 0 || to !== void 0;
  if (ranged) {
    const undated = input.rows.find((r) => r.date === "");
    if (undated) throw new Error(`Row ${undated.rowNumber} has no order date, so it cannot be placed in the date range.`);
  }
  const inside = (r) => (from === void 0 || r.date >= from) && (to === void 0 || r.date <= to);
  const used = ranged ? input.rows.filter(inside) : [...input.rows];
  const outsideRange = ranged ? input.rows.filter((r) => !inside(r)).map((r) => r.rowNumber) : [];
  if (used.length === 0) throw new Error("Set a date range that holds at least one row. No row is dated inside this one.");
  if (input.typedTotalNet !== void 0 && !Number.isSafeInteger(input.typedTotalNet)) throw new Error("The total net sales you typed must be a whole number of cents.");
  const groups = /* @__PURE__ */ new Map();
  const everyOrder = /* @__PURE__ */ new Set();
  const all = { units: 0, sales: 0, reversals: 0, net: 0 };
  for (const r of used) {
    const key = ecProductSalesKey(r.sku, r.name);
    let g = groups.get(key);
    if (!g) {
      g = { sku: spelled(r.sku) === "" ? "" : r.sku.trim(), name: "", rowNumbers: [], orderIds: /* @__PURE__ */ new Set(), units: 0, sales: 0, reversals: 0, net: 0 };
      groups.set(key, g);
    }
    if (g.name === "" && key !== "") g.name = r.name.trim();
    const label = key === "" ? "the rows with no product named" : `product ${g.sku || g.name}`;
    g.rowNumbers.push(r.rowNumber);
    const orderId = r.orderId.trim();
    if (orderId !== "") {
      g.orderIds.add(orderId);
      everyOrder.add(orderId);
    }
    g.units = plus(g.units, r.quantity, `number of units for ${label}`);
    if (r.amount > 0) g.sales = plus(g.sales, r.amount, `sales figure for ${label}`);
    if (r.amount < 0) g.reversals = plus(g.reversals, r.amount, `reversals figure for ${label}`);
    g.net = plus(g.net, r.amount, `net figure for ${label}`);
    all.units = plus(all.units, r.quantity, "total number of units");
    if (r.amount > 0) all.sales = plus(all.sales, r.amount, "total sales figure");
    if (r.amount < 0) all.reversals = plus(all.reversals, r.amount, "total reversals figure");
    all.net = plus(all.net, r.amount, "total net figure");
  }
  const lineOf = (g) => ({
    sku: g.sku,
    name: g.name,
    rowNumbers: g.rowNumbers,
    rows: g.rowNumbers.length,
    orders: input.hasOrderIds ? g.orderIds.size : null,
    units: g.units,
    sales: g.sales,
    reversals: g.reversals,
    net: g.net,
    shareBp: all.net > 0 ? roundedShare(BigInt(g.net) * 10000n, BigInt(all.net)) : null
  });
  const products = [...groups.entries()].filter(([key]) => key !== "").map(([, g]) => lineOf(g)).sort((a, b) => {
    if (a.net !== b.net) return a.net > b.net ? -1 : 1;
    const [nameA, nameB] = [spelled(a.name), spelled(b.name)];
    if (nameA !== nameB) return nameA < nameB ? -1 : 1;
    const [skuA, skuB] = [spelled(a.sku), spelled(b.sku)];
    return skuA < skuB ? -1 : skuA > skuB ? 1 : 0;
  });
  const noProduct = lineOf(groups.get("") ?? { sku: "", name: "", rowNumbers: [], orderIds: /* @__PURE__ */ new Set(), units: 0, sales: 0, reversals: 0, net: 0 });
  const total = { rows: used.length, orders: input.hasOrderIds ? everyOrder.size : null, ...all };
  const report = { products, noProduct, total, outsideRange };
  const checks = new CheckList();
  const again = repeatedRows(input.rows);
  const placed = products.reduce((n, p) => n + p.rows, 0) + noProduct.rows;
  checks.that(
    "ec-ps-rows-once",
    "Every row used is counted exactly once",
    again.length === 0 && placed === used.length && used.length + outsideRange.length === input.rows.length,
    again.length ? `row(s) ${again.join(", ")} appear more than once` : "the row counts do not add up"
  );
  const second = { units: 0n, sales: 0n, reversals: 0n, net: 0n };
  for (const r of used) {
    const amount2 = BigInt(r.amount);
    second.units += BigInt(r.quantity);
    if (amount2 > 0n) second.sales += amount2;
    if (amount2 < 0n) second.reversals += amount2;
    second.net += amount2;
  }
  const lines = { units: 0n, sales: 0n, reversals: 0n, net: 0n };
  for (const line of [...products, noProduct]) {
    lines.units += BigInt(line.units);
    lines.sales += BigInt(line.sales);
    lines.reversals += BigInt(line.reversals);
    lines.net += BigInt(line.net);
  }
  const agree = (key) => second[key] === lines[key] && second[key] === BigInt(total[key]);
  checks.that(
    "ec-ps-readd",
    "A second pass straight over the rows equals the products added up: units, sales, reversals and net",
    agree("units") && agree("sales") && agree("reversals") && agree("net") && second.sales + second.reversals === second.net,
    `units ${second.units} vs ${lines.units}, sales ${scaledFormat(second.sales, 2)} vs ${scaledFormat(lines.sales, 2)}, reversals ${scaledFormat(second.reversals, 2)} vs ${scaledFormat(lines.reversals, 2)}, net ${scaledFormat(second.net, 2)} vs ${scaledFormat(lines.net, 2)}`
  );
  return { ...report, checks: checks.all };
}
function ecProductSalesTables(rows, r) {
  const d = toDecimal;
  const share = (bp) => bp === null ? "" : scaledFormat(bp, 2);
  const figures = (t) => [t.rows, t.orders ?? "", t.units, d(t.sales), d(t.reversals), d(t.net)];
  const products = [
    ["SKU", "Item", "Rows", "Orders", "Units", "Sales", "Reversals", "Net", "Share of net (%)"],
    ...r.products.map((p) => [p.sku, p.name, ...figures(p), share(p.shareBp)]),
    ...r.noProduct.rows > 0 ? [["", EC_NO_PRODUCT_NAMED, ...figures(r.noProduct), share(r.noProduct.shareBp)]] : [],
    ["", "Total", ...figures(r.total), ""]
  ];
  const unnamed = new Set(r.noProduct.rowNumbers);
  const noProduct = [["Row", "Order", "Order date", "Quantity", "Item total"], ...rows.filter((row) => unnamed.has(row.rowNumber)).map((row) => [row.rowNumber, row.orderId, row.date, row.quantity, d(row.amount)])];
  return { products, noProduct };
}

// packages/core/src/ecommerce/productSalesCheck.ts
var SPACES = new RegExp("\\s+");
var SAFE = BigInt(Number.MAX_SAFE_INTEGER);
var text = (raw) => typeof raw === "string" ? raw.trim() : "";
function words(raw) {
  return text(raw).toLowerCase().split(SPACES).filter((word) => word !== "").join(" ");
}
function keyOf(sku, name) {
  const bySku = words(sku);
  if (bySku !== "") return `S ${bySku}`;
  const byName = words(name);
  return byName === "" ? "" : `N ${byName}`;
}
function labelOf(sku, name) {
  if (sku !== "" && name !== "") return `${sku} (${name})`;
  if (sku !== "") return sku;
  return name !== "" ? name : "a line with no SKU and no item name";
}
function usd(cents) {
  return cents >= -SAFE && cents <= SAFE ? formatUSD(Number(cents)) : scaledFormat(cents, 2);
}
function listed(items, most = 10, between = ", ") {
  const unique = [...new Set(items)];
  return unique.length > most ? `${unique.slice(0, most).join(between)} and ${unique.length - most} more` : unique.join(between);
}
var ascending = (numbers) => [...new Set(numbers)].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
function isRounded(share, n, d) {
  const gap = share * d - n;
  const twice = (gap < 0n ? -gap : gap) * 2n;
  if (twice < d) return true;
  if (twice > d) return false;
  return n > 0n ? gap > 0n : gap < 0n;
}
function ecVerifyProductSales(input, report) {
  const checks = new CheckList();
  let notWhole = 0;
  const B = (n) => {
    if (typeof n === "number" && Number.isSafeInteger(n)) return BigInt(n);
    notWhole++;
    return 0n;
  };
  const from = input.from;
  const to = input.to;
  const ranged = from !== void 0 || to !== void 0;
  const used = [];
  const byNumber = /* @__PURE__ */ new Map();
  const outside = [];
  const twice = [];
  let undated = 0;
  for (const r of input.rows) {
    const date = text(r.date);
    const row = { rowNumber: r.rowNumber, key: keyOf(r.sku, r.name), sku: text(r.sku), name: text(r.name), order: text(r.orderId), units: B(r.quantity), amount: B(r.amount) };
    if (ranged && date === "") undated++;
    if (ranged && (date === "" || from !== void 0 && date < from || to !== void 0 && date > to)) {
      outside.push(row.rowNumber);
      continue;
    }
    if (byNumber.has(row.rowNumber)) twice.push(row.rowNumber);
    else byNumber.set(row.rowNumber, row);
    used.push(row);
  }
  const readLine = (line) => {
    const sku = typeof line.sku === "string" ? line.sku : "";
    const name = typeof line.name === "string" ? line.name : "";
    const rowNumbers = Array.isArray(line.rowNumbers) ? line.rowNumbers : [];
    const own = { orders: /* @__PURE__ */ new Set(), units: 0n, sales: 0n, reversals: 0n, net: 0n };
    for (const n of rowNumbers) {
      const row = byNumber.get(n);
      if (!row) continue;
      if (row.order !== "") own.orders.add(row.order);
      own.units += row.units;
      if (row.amount > 0n) own.sales += row.amount;
      if (row.amount < 0n) own.reversals += row.amount;
      own.net += row.amount;
    }
    return {
      sku,
      name,
      key: keyOf(sku, name),
      label: labelOf(sku, name),
      rowNumbers,
      rows: B(line.rows),
      orders: line.orders === null ? null : B(line.orders),
      units: B(line.units),
      sales: B(line.sales),
      reversals: B(line.reversals),
      net: B(line.net),
      share: line.shareBp === null ? null : B(line.shareBp),
      own
    };
  };
  const products = report.products.map(readLine);
  const unnamed = readLine(report.noProduct);
  unnamed.label = "the rows with no product named";
  const lines = [...products, unnamed];
  const shown = {
    rows: B(report.total.rows),
    orders: report.total.orders === null ? null : B(report.total.orders),
    units: B(report.total.units),
    sales: B(report.total.sales),
    reversals: B(report.total.reversals),
    net: B(report.total.net)
  };
  const typed = input.typedTotalNet === void 0 ? void 0 : B(input.typedTotalNet);
  const all = { orders: /* @__PURE__ */ new Set(), units: 0n, sales: 0n, reversals: 0n, net: 0n };
  let unnamedRows = 0;
  let unnamedNet = 0n;
  let noOrderId = 0;
  for (const row of used) {
    if (row.order !== "") all.orders.add(row.order);
    else noOrderId++;
    all.units += row.units;
    if (row.amount > 0n) all.sales += row.amount;
    if (row.amount < 0n) all.reversals += row.amount;
    all.net += row.amount;
    if (row.key === "") {
      unnamedRows++;
      unnamedNet += row.amount;
    }
  }
  checks.that("ec-ps-whole-numbers", "Every figure in the rows and in the result is a whole number", notWhole === 0, `${notWhole} figure(s) are not whole numbers`);
  const leftOut = Array.isArray(report.outsideRange) ? report.outsideRange : [];
  const sameLeftOut = ascending(leftOut).join(" ") === ascending(outside).join(" ") && leftOut.length === outside.length;
  if (ranged) {
    const rowList = (numbers) => numbers.length === 0 ? "none" : `row(s) ${listed(numbers.map(String), 20)}`;
    checks.that(
      "ec-ps-range",
      "Every row dated inside the date range is used, and every row outside it is listed as left out",
      undated === 0 && sameLeftOut,
      undated > 0 ? `${undated} row(s) have no order date and cannot be placed in the range` : `dated outside the range: ${rowList(ascending(outside))}; listed as left out: ${rowList(leftOut)}`
    );
  }
  const timesListed = /* @__PURE__ */ new Map();
  const misplaced = [...twice];
  if (!ranged) misplaced.push(...leftOut);
  lines.forEach((line, at) => {
    const isProduct = at < products.length;
    for (const n of line.rowNumbers) {
      timesListed.set(n, (timesListed.get(n) ?? 0) + 1);
      const row = byNumber.get(n);
      if (!row || row.key !== line.key || isProduct && line.key === "") misplaced.push(n);
    }
  });
  for (const [n, times] of timesListed) if (times > 1) misplaced.push(n);
  for (const row of used) if (!timesListed.has(row.rowNumber)) misplaced.push(row.rowNumber);
  checks.that(
    "ec-ps-rows-placed",
    "Every row is under exactly one product, or in the list of rows with no product named",
    misplaced.length === 0,
    `row(s) ${listed(ascending(misplaced).map(String), 20)} are missing, listed twice, or under a product their SKU or item name does not say`
  );
  const first = /* @__PURE__ */ new Map();
  for (const row of used) {
    if (row.key === "") continue;
    let spelling = first.get(row.key);
    if (!spelling) {
      spelling = { sku: words(row.sku) === "" ? "" : row.sku, name: "" };
      first.set(row.key, spelling);
    }
    if (spelling.name === "") spelling.name = row.name;
  }
  const seen = /* @__PURE__ */ new Set();
  const wrongLines = [];
  for (const line of products) {
    const spelling = first.get(line.key);
    if (line.key === "" || seen.has(line.key) || !spelling || spelling.sku !== line.sku || spelling.name !== line.name) wrongLines.push(line.label);
    seen.add(line.key);
  }
  for (const [key, spelling] of first) if (!seen.has(key)) wrongLines.push(labelOf(spelling.sku, spelling.name));
  checks.that("ec-ps-products-once", "Every product in the rows is in the table exactly once, under the SKU and item name first written for it", wrongLines.length === 0, `not so for: ${listed(wrongLines)}`);
  const wrongFigures = [];
  for (const line of lines) {
    const off = [];
    if (line.rows !== BigInt(line.rowNumbers.length)) off.push("rows");
    if (input.hasOrderIds ? line.orders === null || line.orders !== BigInt(line.own.orders.size) : line.orders !== null) off.push("orders");
    if (line.units !== line.own.units) off.push("units");
    if (line.sales !== line.own.sales) off.push("sales");
    if (line.reversals !== line.own.reversals) off.push("reversals");
    if (line.net !== line.own.net) off.push("net");
    if (off.length > 0) wrongFigures.push(`${line.label}: ${off.join(", ")}`);
  }
  checks.that("ec-ps-figures", "Each product’s rows, orders, units, sales, reversals and net are its own rows re-added", wrongFigures.length === 0, `not so for ${listed(wrongFigures, 10, "; ")}`);
  const added = { rows: 0n, units: 0n, sales: 0n, reversals: 0n, net: 0n };
  for (const line of lines) {
    added.rows += line.rows;
    added.units += line.units;
    added.sales += line.sales;
    added.reversals += line.reversals;
    added.net += line.net;
  }
  const second = { rows: BigInt(used.length), units: all.units, sales: all.sales, reversals: all.reversals, net: all.net };
  const wrongTotals = [];
  for (const figure of ["rows", "units", "sales", "reversals", "net"]) {
    if (second[figure] === added[figure] && second[figure] === shown[figure]) continue;
    const show = (v) => figure === "rows" || figure === "units" ? String(v) : usd(v);
    wrongTotals.push(`${figure}: the rows add up to ${show(second[figure])}, the lines to ${show(added[figure])}, the total shown is ${show(shown[figure])}`);
  }
  if (input.hasOrderIds ? shown.orders === null || shown.orders !== BigInt(all.orders.size) : shown.orders !== null) {
    wrongTotals.push(`orders: the rows hold ${input.hasOrderIds ? all.orders.size : "no"} order id(s), the total shown is ${shown.orders === null ? "blank" : String(shown.orders)}`);
  }
  checks.that(
    "ec-ps-totals",
    "Products plus the rows with no product named add up to the totals of all rows used: rows, units, sales, reversals and net (second pass)",
    wrongTotals.length === 0,
    wrongTotals.join("; ")
  );
  const wrongShares = lines.filter((line) => all.net > 0n ? line.share === null || !isRounded(line.share, line.own.net * 10000n, all.net) : line.share !== null).map((line) => line.label);
  checks.that(
    "ec-ps-shares",
    "Each share of net is the product’s net against total net in hundredths of a percent, rounded half away from zero, and is blank when total net is zero or less",
    wrongShares.length === 0,
    `not so for: ${listed(wrongShares)}`
  );
  const outOfOrder = [];
  for (let i = 1; i < products.length; i++) {
    const above = products[i - 1];
    const below2 = products[i];
    const aboveName = words(above.name);
    const belowName = words(below2.name);
    const inOrder = above.own.net > below2.own.net || above.own.net === below2.own.net && (aboveName < belowName || aboveName === belowName && words(above.sku) <= words(below2.sku));
    if (!inOrder) outOfOrder.push(`${below2.label} is listed after ${above.label}`);
  }
  checks.that("ec-ps-order", "The table runs from the largest net down, and products with equal net are in order of item name, then SKU", outOfOrder.length === 0, listed(outOfOrder, 5));
  if (typed !== void 0) {
    const agrees = typed === shown.net;
    checks.add({ id: "ec-ps-typed-total", label: "Total net sales equal the total you typed", passed: agrees, severity: "error", expected: usd(typed), actual: usd(shown.net), ...agrees ? {} : { detail: `off by ${usd(shown.net - typed)}` } });
  }
  checks.that(
    "ec-ps-no-product",
    "Every row names a product",
    unnamedRows === 0,
    `${unnamedRows} row(s) adding up to ${usd(unnamedNet)} have no SKU and no item name; they are listed as rows with no product named and stay in the totals`,
    "warning"
  );
  const below = products.filter((line) => line.own.net < 0n).map((line) => `${line.label} (${usd(line.own.net)})`);
  checks.that("ec-ps-negative-net", "No product has a net below zero", below.length === 0, `net below zero: ${listed(below)}`, "warning");
  if (input.hasOrderIds) {
    checks.that("ec-ps-order-ids", "Every row has an order id", noOrderId === 0, `${noOrderId} row(s) have no order id and are not counted in the orders column`, "warning");
  }
  return checks.all;
}

// packages/core/src/ecommerce/profitCalcCheck.ts
var TEN_THOUSAND = 10000n;
var magnitude = (n) => n < 0n ? -n : n;
function ecProfitIsRounded(value, n, d) {
  if (d <= 0n) return false;
  const scaled = value * d;
  const gap = magnitude(scaled - n);
  if (2n * gap !== d) return 2n * gap < d;
  return magnitude(scaled) > magnitude(n);
}
function nearestTenThousandth(n) {
  if (n < 0n) return -nearestTenThousandth(-n);
  const digits = n.toString();
  const below = digits.length > 4 ? BigInt(digits.slice(0, -4)) : 0n;
  return ecProfitIsRounded(below + 1n, n, TEN_THOUSAND) ? below + 1n : below;
}
function usd2(cents) {
  const text2 = scaledFormat(magnitude(cents), 2);
  let rest = text2.slice(0, -3);
  const groups = [];
  while (rest.length > 3) {
    groups.unshift(rest.slice(-3));
    rest = rest.slice(0, -3);
  }
  groups.unshift(rest);
  return `${cents < 0n ? "-" : ""}$${groups.join(",")}${text2.slice(-3)}`;
}
var percent = (bp) => `${scaledFormat(bp, 2)}%`;
function ecVerifyProfitCalc(input, result) {
  const checks = new CheckList();
  let notWhole = 0;
  const B = (n) => {
    if (typeof n === "number" && Number.isSafeInteger(n)) return BigInt(n);
    notWhole++;
    return 0n;
  };
  const optional = (n) => n === null || n === void 0 ? null : B(n);
  const typed = {
    price: B(input.price),
    shippingCharged: B(input.shippingCharged),
    itemCost: B(input.itemCost),
    shippingCost: B(input.shippingCost),
    otherCost: B(input.otherCost),
    advertising: input.advertising === void 0 ? 0n : B(input.advertising),
    units: input.units === void 0 ? null : B(input.units)
  };
  const typedLines = (Array.isArray(input.fees) ? input.fees : []).map((f) => ({ name: typeof f?.name === "string" ? f.name.trim() : "", rate: B(f?.rateBp), fixed: B(f?.fixed) }));
  const shown = {
    price: B(result.price),
    shippingCharged: B(result.shippingCharged),
    itemCost: B(result.itemCost),
    shippingCost: B(result.shippingCost),
    otherCost: B(result.otherCost),
    advertising: B(result.advertising),
    saleAmount: B(result.saleAmount),
    totalFees: B(result.totalFees),
    totalCosts: B(result.totalCosts),
    profit: B(result.profit),
    marginOnSale: optional(result.marginOnSaleBp),
    marginOnCosts: optional(result.marginOnCostsBp),
    breakEvenPrice: optional(result.breakEvenPrice),
    breakEvenProfit: optional(result.breakEvenProfit),
    units: optional(result.units)
  };
  const shownLines = (Array.isArray(result.fees) ? result.fees : []).map((f) => ({
    name: typeof f?.name === "string" ? f.name : "",
    rate: B(f?.rateBp),
    fixed: B(f?.fixed),
    percentFee: B(f?.percentFee),
    fee: B(f?.fee)
  }));
  const u = result.unitTotals;
  const shownTotals = u === null || u === void 0 ? null : { saleAmount: B(u.saleAmount), totalFees: B(u.totalFees), totalCosts: B(u.totalCosts), profit: B(u.profit) };
  const sale = typed.price + typed.shippingCharged;
  let ownFees = 0n;
  let fixedFees = 0n;
  let totalRate = 0n;
  for (const l of typedLines) {
    ownFees += nearestTenThousandth(sale * l.rate) + l.fixed;
    fixedFees += l.fixed;
    totalRate += l.rate;
  }
  const costsBeforeFees = typed.itemCost + typed.shippingCost + typed.otherCost + typed.advertising;
  const ownCosts = costsBeforeFees + ownFees;
  const ownProfit = sale - ownCosts;
  const cents = (id, label, expected, actual) => {
    const passed = expected === actual;
    checks.add({ id, label, passed, severity: "error", expected: usd2(expected), actual: usd2(actual), ...passed ? {} : { detail: `off by ${usd2(actual - expected)}` } });
  };
  checks.that("whole-numbers", "Every figure typed and every figure shown is a whole number in its unit: cents, hundredths of a percent, or units sold", notWhole === 0, `${notWhole} figure(s) are not whole numbers`);
  const echoed = [
    ["selling price", typed.price, shown.price],
    ["shipping charged", typed.shippingCharged, shown.shippingCharged],
    ["cost of the item", typed.itemCost, shown.itemCost],
    ["cost to ship it", typed.shippingCost, shown.shippingCost],
    ["other cost", typed.otherCost, shown.otherCost],
    ["advertising", typed.advertising, shown.advertising],
    ["units", typed.units, shown.units]
  ];
  const wrongEcho = echoed.filter(([, was, is]) => was !== is).map(([name]) => name);
  if (typed.units === null && shownTotals !== null) wrongEcho.push("totals for units that were not typed");
  checks.that("typed-figures", "The selling price, shipping charged, costs, advertising, and units shown are the figures typed", wrongEcho.length === 0, wrongEcho.join(", "));
  const wrongLines = [];
  if (shownLines.length !== typedLines.length) wrongLines.push(`${typedLines.length} typed, ${shownLines.length} shown`);
  else {
    typedLines.forEach((t, i) => {
      const s = shownLines[i];
      if (!s || s.name !== t.name || s.rate !== t.rate || s.fixed !== t.fixed) wrongLines.push(`line ${i + 1} (${t.name})`);
    });
  }
  checks.that("fee-lines", "Every fee line typed is in the result once, in the order typed, with its name, its rate, and its fixed amount", wrongLines.length === 0, wrongLines.join(", "));
  cents("sale-amount", "Sale amount equals the selling price plus the shipping charged", sale, shown.saleAmount);
  const wrongFees = shownLines.filter((s) => !ecProfitIsRounded(s.percentFee, sale * s.rate, TEN_THOUSAND) || s.fee !== s.percentFee + s.fixed).map((s) => s.name);
  checks.that("fee-amounts", "Each fee is its rate times the sale amount, rounded to the cent with exactly half a cent away from zero, plus its fixed amount", wrongFees.length === 0, wrongFees.join(", "));
  cents("fees-total", "Total fees equal every fee line worked out a second way and added up", ownFees, shown.totalFees);
  cents("costs-total", "Total costs equal the cost of the item, the cost to ship it, the other cost, and advertising, plus total fees", ownCosts, shown.totalCosts);
  cents("profit", "Profit per sale equals the sale amount minus total costs", ownProfit, shown.profit);
  const margin = (id, label, base, baseName, value) => {
    let passed;
    let detail;
    if (base === 0n) {
      passed = value === null;
      detail = `${baseName} is zero, so nothing belongs here`;
    } else if (value === null) {
      passed = false;
      detail = "nothing is shown";
    } else {
      passed = ecProfitIsRounded(value, ownProfit * TEN_THOUSAND, base);
      detail = `${percent(value)} is not ${usd2(ownProfit)} ÷ ${usd2(base)} to the nearest 0.01%`;
    }
    checks.that(id, label, passed, detail);
  };
  margin("margin-on-sale", "Profit as a percent of the sale amount is profit divided by the sale amount, to the nearest 0.01%, and is blank when the sale amount is zero", sale, "the sale amount", shown.marginOnSale);
  margin("margin-on-costs", "Profit as a percent of total costs is profit divided by total costs, to the nearest 0.01%, and is blank when total costs are zero", ownCosts, "total costs", shown.marginOnCosts);
  const fixedCosts = costsBeforeFees + fixedFees;
  const profitAt = (saleAmount) => {
    let fees = 0n;
    for (const l of typedLines) fees += nearestTenThousandth(saleAmount * l.rate);
    return saleAmount - fixedCosts - fees;
  };
  if (totalRate >= TEN_THOUSAND) {
    checks.that(
      "break-even",
      "No break-even price is shown, because the percentage fees add up to 100% or more of the sale amount",
      shown.breakEvenPrice === null && shown.breakEvenProfit === null,
      `the percentage fees add up to ${percent(totalRate)}, yet a break-even price is shown`
    );
  } else {
    let reason = "";
    const claimed = shown.breakEvenPrice;
    if (claimed === null) reason = "no break-even price is shown, although the percentage fees add up to less than 100%";
    else if (claimed < 0n) reason = "the break-even price shown is below zero";
    else {
      const least = typed.shippingCharged;
      const at = claimed + least;
      const there = profitAt(at);
      if (there < 0n) reason = `at ${usd2(claimed)} the profit per sale is ${usd2(there)}, which is below zero`;
      else {
        const lineCount = BigInt(typedLines.length);
        const surelyBelowZero = (y) => 2n * y * (TEN_THOUSAND - totalRate) + TEN_THOUSAND * lineCount < 20000n * fixedCosts;
        const strides = [];
        for (let s = 1n; s <= claimed; s *= 2n) strides.push(s);
        let from = least;
        for (let i = strides.length - 1; i >= 0; i--) {
          const y = from + (strides[i] ?? 0n);
          if (y <= at && surelyBelowZero(y - 1n)) from = y;
        }
        let x = from;
        while (x < at) {
          const p = profitAt(x);
          if (p >= 0n) {
            reason = `a lower selling price, ${usd2(x - least)}, already gives a profit of ${usd2(p)}`;
            break;
          }
          x += -p;
        }
        if (reason === "" && shown.breakEvenProfit !== there) reason = `the profit per sale at ${usd2(claimed)} is ${usd2(there)}, not ${shown.breakEvenProfit === null ? "blank" : usd2(shown.breakEvenProfit)}`;
      }
    }
    checks.that("break-even", "At the break-even price the profit per sale is zero or more, and at every lower selling price it is below zero", reason === "", reason);
  }
  if (typed.units !== null) {
    const units = typed.units;
    const wrongTotals = shownTotals === null ? ["no totals are shown"] : [
      ["sale amount", sale, shownTotals.saleAmount],
      ["total fees", ownFees, shownTotals.totalFees],
      ["total costs", ownCosts, shownTotals.totalCosts],
      ["profit", ownProfit, shownTotals.profit]
    ].filter(([, perSale, total]) => perSale * units !== total).map(([name]) => name);
    checks.that("unit-totals", "For the units typed, the sale amount, total fees, total costs, and profit are each the per-sale figure times the units", wrongTotals.length === 0, wrongTotals.join(", "));
  }
  checks.that("costs-covered", "Total costs are not more than the sale amount", ownProfit >= 0n, `costs are more than the sale brings in at these figures: ${usd2(ownCosts)} of costs against ${usd2(sale)}`, "warning");
  const empty = typedLines.filter((l) => l.rate === 0n && l.fixed === 0n).map((l) => l.name);
  checks.that("fee-lines-filled", "Every fee line has a rate or a fixed amount", empty.length === 0, `no rate and no fixed amount on: ${empty.join(", ")}`, "warning");
  return checks.all;
}

// packages/core/src/ecommerce/profitCalc.ts
var EC_PROFIT_MAX_AMOUNT = 1e9;
var EC_PROFIT_MAX_FEE_LINES = 30;
var EC_PROFIT_MAX_UNITS = 1e6;
var EC_PROFIT_NO_BREAK_EVEN = "No break-even price is shown, because the percentage fees add up to 100% or more of the selling price plus shipping charged.";
var TEN_THOUSAND2 = 10000n;
function roundDiv(n, d) {
  const abs = n < 0n ? -n : n;
  const q = (2n * abs + d) / (2n * d);
  return n < 0n ? -q : q;
}
function ceilDiv(n, d) {
  return (n + d - 1n) / d;
}
function safe(n, what) {
  if (n > BigInt(Number.MAX_SAFE_INTEGER) || n < -BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(`${what} is too large for this calculator.`);
  return Number(n);
}
function amount(value, label) {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) throw new Error(`${label} must be an amount in dollars and whole cents.`);
  if (value < 0) throw new Error(`${label} cannot be negative.`);
  if (value > EC_PROFIT_MAX_AMOUNT) throw new Error(`${label} is more than ${formatUSD(EC_PROFIT_MAX_AMOUNT)}, the most this calculator takes.`);
  return BigInt(value);
}
function readLines(fees) {
  if (fees.length > EC_PROFIT_MAX_FEE_LINES) throw new Error(`There are more than ${EC_PROFIT_MAX_FEE_LINES} fee lines, the most this calculator takes.`);
  return fees.map((f, i) => {
    const name = typeof f.name === "string" ? f.name.trim() : "";
    if (name === "") {
      const hasFigures = f.rateBp !== 0 || f.fixed !== 0;
      throw new Error(hasFigures ? `Fee line ${i + 1} has a rate or an amount but no name. Type a name for it.` : `Fee line ${i + 1} has no name.`);
    }
    if (typeof f.rateBp !== "number" || !Number.isSafeInteger(f.rateBp)) throw new Error(`The rate on "${name}" must be a percent with no more than two decimal places.`);
    if (f.rateBp < 0 || f.rateBp > 1e4) throw new Error(`The rate on "${name}" must be between 0% and 100%.`);
    return { name, rate: BigInt(f.rateBp), fixed: amount(f.fixed, `The fixed amount on "${name}"`) };
  });
}
function percentFeesAt(lines, sale) {
  let total = 0n;
  for (const l of lines) total += roundDiv(sale * l.rate, TEN_THOUSAND2);
  return total;
}
function lowestSaleAtZero(lines, fixedCosts, least) {
  const totalRate = lines.reduce((sum, l) => sum + l.rate, 0n);
  if (totalRate >= TEN_THOUSAND2) return null;
  const rounded = BigInt(lines.filter((l) => l.rate > 0n).length);
  const reach = TEN_THOUSAND2 * fixedCosts - 5000n * rounded;
  let sale = reach > 0n ? ceilDiv(reach, TEN_THOUSAND2 - totalRate) : 0n;
  if (sale < least) sale = least;
  for (; ; ) {
    const profit = sale - fixedCosts - percentFeesAt(lines, sale);
    if (profit >= 0n) return { sale, profit };
    sale += -profit;
  }
}
function ecProfitFigures(input) {
  if (input.price === null || input.price === void 0) throw new Error("Type the selling price.");
  const price = amount(input.price, "The selling price");
  const shippingCharged = amount(input.shippingCharged, "The shipping charged to the buyer");
  const itemCost = amount(input.itemCost, "The cost of the item");
  const shippingCost = amount(input.shippingCost, "The cost to ship it");
  const otherCost = amount(input.otherCost, "The other cost per sale");
  const advertising = input.advertising === void 0 ? 0n : amount(input.advertising, "The advertising cost per sale");
  const lines = readLines(input.fees);
  let units = null;
  if (input.units !== void 0) {
    if (typeof input.units !== "number" || !Number.isSafeInteger(input.units) || input.units < 1) throw new Error("Units sold must be a whole number, 1 or more.");
    if (input.units > EC_PROFIT_MAX_UNITS) throw new Error(`Units sold are more than ${EC_PROFIT_MAX_UNITS.toLocaleString("en-US")}, the most this calculator takes.`);
    units = BigInt(input.units);
  }
  const sale = price + shippingCharged;
  let totalFees = 0n;
  let fixedFees = 0n;
  const fees = lines.map((l) => {
    const percentFee = roundDiv(sale * l.rate, TEN_THOUSAND2);
    totalFees += percentFee + l.fixed;
    fixedFees += l.fixed;
    return { name: l.name, rateBp: Number(l.rate), fixed: Number(l.fixed), percentFee: safe(percentFee, `The fee "${l.name}"`), fee: safe(percentFee + l.fixed, `The fee "${l.name}"`) };
  });
  const ownCosts = itemCost + shippingCost + otherCost + advertising;
  const totalCosts = ownCosts + totalFees;
  const profit = sale - totalCosts;
  const found = lowestSaleAtZero(lines, ownCosts + fixedFees, shippingCharged);
  const total = (perSale, what) => safe(perSale * (units ?? 1n), `${what} for the units typed`);
  return {
    price: Number(price),
    shippingCharged: Number(shippingCharged),
    itemCost: Number(itemCost),
    shippingCost: Number(shippingCost),
    otherCost: Number(otherCost),
    advertising: Number(advertising),
    saleAmount: safe(sale, "The sale amount"),
    fees,
    totalFees: safe(totalFees, "Total fees"),
    totalCosts: safe(totalCosts, "Total costs"),
    profit: safe(profit, "The profit"),
    marginOnSaleBp: sale === 0n ? null : safe(roundDiv(profit * TEN_THOUSAND2, sale), "Profit as a percent of the sale amount"),
    marginOnCostsBp: totalCosts === 0n ? null : safe(roundDiv(profit * TEN_THOUSAND2, totalCosts), "Profit as a percent of total costs"),
    breakEvenPrice: found === null ? null : safe(found.sale - shippingCharged, "The break-even price"),
    breakEvenProfit: found === null ? null : safe(found.profit, "The profit at the break-even price"),
    units: units === null ? null : Number(units),
    unitTotals: units === null ? null : { saleAmount: total(sale, "The sale amount"), totalFees: total(totalFees, "Total fees"), totalCosts: total(totalCosts, "Total costs"), profit: total(profit, "The profit") }
  };
}
function ecProfitCalc(input) {
  const figures = ecProfitFigures(input);
  return { ...figures, checks: ecVerifyProfitCalc(input, figures) };
}
function ecProfitPercentText(bp) {
  return bp === null ? "" : `${scaledFormat(bp, 2)}%`;
}
function ecProfitUnitsHeader(units) {
  return units === 1 ? "For 1 unit" : `For ${units.toLocaleString("en-US")} units`;
}
function ecProfitCalcTables(r) {
  const d = toDecimal;
  const usd5 = formatUSD;
  const written = (f) => {
    if (f.rateBp === 0) return f.fixed === 0 ? "No rate and no fixed amount" : `${usd5(f.fixed)} per sale`;
    const percentPart = `${usd5(r.saleAmount)} × ${ecProfitPercentText(f.rateBp)} = ${usd5(f.percentFee)}`;
    return f.fixed === 0 ? percentPart : `${percentPart}, plus ${usd5(f.fixed)}`;
  };
  const u = r.unitTotals;
  const withUnits = r.units !== null && u !== null;
  const row = (label, perSale, forUnits = "") => withUnits ? [label, perSale, forUnits] : [label, perSale];
  const summary = [
    withUnits ? ["Figure", "Per sale", ecProfitUnitsHeader(r.units ?? 1)] : ["Figure", "Per sale"],
    row("Selling price", d(r.price)),
    row("Shipping charged to the buyer", d(r.shippingCharged)),
    row("Sale amount (selling price plus shipping charged)", d(r.saleAmount), u ? d(u.saleAmount) : ""),
    row("Cost of the item", d(r.itemCost)),
    row("Cost to ship it", d(r.shippingCost)),
    row("Other cost per sale", d(r.otherCost)),
    row("Advertising cost per sale", d(r.advertising)),
    row("Total fees", d(r.totalFees), u ? d(u.totalFees) : ""),
    row("Total costs", d(r.totalCosts), u ? d(u.totalCosts) : ""),
    row("Profit", d(r.profit), u ? d(u.profit) : ""),
    row("Profit as a percent of the sale amount (margin)", ecProfitPercentText(r.marginOnSaleBp)),
    row("Profit as a percent of total costs", ecProfitPercentText(r.marginOnCostsBp))
  ];
  if (r.breakEvenPrice !== null && r.breakEvenProfit !== null) {
    summary.push(row("Break-even price (lowest selling price with profit of zero or more)", d(r.breakEvenPrice)), row("Profit per sale at the break-even price", d(r.breakEvenProfit)));
  } else {
    summary.push(row("Break-even price", "Not shown: percentage fees are 100% or more"));
  }
  return {
    summary,
    fees: [
      ["Fee", "Rate", "Percentage part", "Fixed amount", "Fee per sale"],
      ...r.fees.map((f) => [f.name, ecProfitPercentText(f.rateBp), d(f.percentFee), d(f.fixed), d(f.fee)]),
      ["Total fees", "", "", "", d(r.totalFees)]
    ],
    feeSteps: [["Fee", "With your numbers", "Fee per sale"], ...r.fees.map((f) => [f.name, written(f), d(f.fee)]), ["Total fees", "", d(r.totalFees)]]
  };
}
function ecProfitCalcNotes(r) {
  const usd5 = formatUSD;
  return [
    "Every rate was typed in. This calculator holds no fee rates of any marketplace or payment company.",
    `Each percentage fee is its own rate times the selling price plus shipping charged (${usd5(r.saleAmount)}), rounded to the cent on its own line. Exactly half a cent rounds away from zero.`,
    "Each percent of profit is rounded to two decimals of a percent, with an exact half rounding away from zero. It is left blank when what it is a percent of is zero.",
    r.breakEvenPrice !== null && r.breakEvenProfit !== null ? `The break-even price is the lowest selling price, in whole cents, at which profit per sale is zero or more, with every other figure as typed. At ${usd5(r.breakEvenPrice)} the profit per sale is ${usd5(r.breakEvenProfit)}.` : EC_PROFIT_NO_BREAK_EVEN
  ];
}

// packages/core/src/ecommerce/salesTax.ts
function ecReadOrderRows(rows, mapping) {
  if (rows.length <= mapping.headerRow + 1) throw new Error("The file has no rows under its header row.");
  const col = mapping.columns;
  const needed = [
    [col.orderId, "Order id"],
    [col.state, "Ship-to state"],
    [col.tax, "Tax collected"]
  ];
  for (const [index, label] of needed) {
    if (index < 0) throw new Error(`No "${label}" column could be identified (${ecHeaderList(rows, mapping.headerRow)}). Choose it in the column mapping.`);
  }
  const used = EC_ORDER_ROLES.map((role) => col[role]).filter((index) => index >= 0);
  if (new Set(used).size !== used.length) throw new Error("The same column is chosen for two different parts. Each column can be used once.");
  const out = { rows: [], problems: [], ignoredRows: 0 };
  for (let i = mapping.headerRow + 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.every((cell2) => cell2.trim() === "")) continue;
    const cell = (index) => index < 0 ? "" : (row[index] ?? "").trim();
    const orderId = cell(col.orderId);
    const taxableText = cell(col.taxable);
    const taxText = cell(col.tax);
    if (orderId === "" && taxableText === "" && taxText === "") {
      out.ignoredRows += 1;
      continue;
    }
    const reasons = [];
    let taxable = 0;
    let tax = 0;
    try {
      const read = ecMoneyCell(taxableText);
      if (read !== void 0) taxable = read;
    } catch {
      reasons.push(`the taxable amount "${taxableText}" could not be read`);
    }
    try {
      const read = ecMoneyCell(taxText);
      if (read !== void 0) tax = read;
    } catch {
      reasons.push(`the tax collected "${taxText}" could not be read`);
    }
    if (orderId === "") reasons.push("no order id");
    if (reasons.length > 0) {
      out.problems.push({ rowNumber: i + 1, reason: reasons.join("; ") });
      continue;
    }
    out.rows.push({ rowNumber: i + 1, orderId, stateRaw: cell(col.state), taxable, tax });
  }
  return out;
}
function ecVerifySalesTax(input, r) {
  const checks = new CheckList();
  const B = BigInt;
  const problems = input.problems ?? [];
  checks.that("rows-read", "Every row with data in the file was read", problems.length === 0, `${problems.length} row(s) could not be read and are not in the result; first: row ${problems[0]?.rowNumber}: ${problems[0]?.reason}`);
  const ids = new Set(input.rows.map((x) => x.orderId));
  const listed2 = r.orders.map((o) => o.orderId);
  const usedRows = r.orders.flatMap((o) => o.rowNumbers);
  const once = new Set(listed2).size === listed2.length && listed2.length === ids.size && listed2.every((id) => ids.has(id)) && usedRows.length === input.rows.length && new Set(usedRows).size === usedRows.length;
  checks.that("orders-once", "Every order is counted exactly once, and every row belongs to one order", once, `${ids.size} order id(s) in the file, ${listed2.length} in the summary`);
  const unknownIds = new Set(r.unknown.map((o) => o.orderId));
  const inState = (s) => r.orders.filter((o) => o.state === s.state);
  const placed = unknownIds.size === r.unknown.length && r.unknown.every((o) => o.state === "") && r.orders.every((o) => o.state === "" === unknownIds.has(o.orderId)) && r.orders.every((o) => o.state === "" || r.states.filter((s) => s.state === o.state).length === 1) && r.states.every((s) => s.orders > 0 && s.orders === inState(s).length && B(s.taxable) === inState(s).reduce((a, o) => a + B(o.taxable), 0n) && B(s.tax) === inState(s).reduce((a, o) => a + B(o.tax), 0n));
  checks.that("orders-placed", "Each order is under exactly one state, or in the separate list when its state is missing or unknown", placed);
  const rowTaxable = input.rows.reduce((a, x) => a + B(x.taxable), 0n);
  const rowTax = input.rows.reduce((a, x) => a + B(x.tax), 0n);
  const add = (list, key) => list.reduce((a, x) => a + B(x[key]), 0n);
  checks.equal("states-count", "State rows + separately listed orders = all orders (count)", ids.size, r.states.reduce((a, s) => a + s.orders, 0) + r.unknown.length);
  checks.cents("states-taxable", "State rows + separately listed orders = total taxable amount (second pass)", Number(rowTaxable), Number(add(r.states, "taxable") + add(r.unknown, "taxable")));
  checks.cents("states-tax", "State rows + separately listed orders = total tax collected (second pass)", Number(rowTax), Number(add(r.states, "tax") + add(r.unknown, "tax")));
  const bucketOk = (b, orders, taxable, tax) => b.orders === orders && B(b.taxable) === taxable && B(b.tax) === tax;
  const totalsOk = bucketOk(r.statesTotal, r.states.reduce((a, s) => a + s.orders, 0), add(r.states, "taxable"), add(r.states, "tax")) && bucketOk(r.unknownTotal, r.unknown.length, add(r.unknown, "taxable"), add(r.unknown, "tax")) && bucketOk(r.grandTotal, ids.size, rowTaxable, rowTax);
  checks.that("totals-shown", "The totals shown match the second pass", totalsOk);
  checks.that("state-known", "Every order has a recognizable ship-to state", r.unknown.length === 0, `${r.unknown.length} order(s) have a missing, unrecognized, or conflicting state and are listed separately`, "warning");
  checks.that("order-rows", "Each order id appears on one row", r.repeatedOrderIds.length === 0, `${r.repeatedOrderIds.length} order id(s) appear on more than one row; their rows were added together`, "warning");
  return checks.all;
}
function ecSalesTaxSummary(input) {
  if (input.rows.length === 0) throw new Error("No order rows were read. Check the header row and the column mapping.");
  const rowsOf = /* @__PURE__ */ new Map();
  for (const row of input.rows) {
    const mine = rowsOf.get(row.orderId);
    if (mine === void 0) rowsOf.set(row.orderId, [row]);
    else mine.push(row);
  }
  const orders = [...rowsOf.entries()].map(([orderId, mine]) => {
    const texts = [...new Set(mine.map((r) => r.stateRaw).filter((text2) => text2.trim() !== ""))];
    const codes2 = texts.map((text2) => ecStateCode(text2));
    const distinct = new Set(codes2);
    const reason = texts.length === 0 ? "missing" : codes2.includes("") ? "unrecognized" : distinct.size > 1 ? "conflicting" : void 0;
    const order = {
      orderId,
      rowNumbers: mine.map((r) => r.rowNumber),
      state: reason === void 0 ? codes2[0] : "",
      stateRaw: texts.join(" / "),
      taxable: mine.reduce((total, r) => total + r.taxable, 0),
      tax: mine.reduce((total, r) => total + r.tax, 0)
    };
    if (reason !== void 0) order.reason = reason;
    return order;
  });
  const unknown = orders.filter((o) => o.state === "");
  const known = orders.filter((o) => o.state !== "");
  const bucketOf = (list, count) => ({
    orders: count,
    taxable: list.reduce((total, o) => total + o.taxable, 0),
    tax: list.reduce((total, o) => total + o.tax, 0)
  });
  const codes = [...new Set(known.map((o) => o.state))].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const states = codes.map((state) => {
    const mine = known.filter((o) => o.state === state);
    return { state, name: ecStateName(state), ...bucketOf(mine, mine.length) };
  });
  const statesTotal = bucketOf(known, known.length);
  const unknownTotal = bucketOf(unknown, unknown.length);
  const grandTotal = { orders: statesTotal.orders + unknownTotal.orders, taxable: statesTotal.taxable + unknownTotal.taxable, tax: statesTotal.tax + unknownTotal.tax };
  const repeatedOrderIds = orders.filter((o) => o.rowNumbers.length > 1).map((o) => o.orderId);
  const summary = { orders, states, unknown, statesTotal, unknownTotal, grandTotal, repeatedOrderIds };
  return { ...summary, checks: ecVerifySalesTax(input, summary) };
}
function ecSalesTaxTables(r) {
  const d = toDecimal;
  const why = { missing: "No state on the order", unrecognized: "Not a state or territory", conflicting: "Rows name different states" };
  const states = [
    ["State", "Name", "Orders", "Taxable amount", "Tax collected"],
    ...r.states.map((s) => [s.state, s.name, s.orders, d(s.taxable), d(s.tax)]),
    ["", "All states listed", r.statesTotal.orders, d(r.statesTotal.taxable), d(r.statesTotal.tax)],
    ["", "Missing or unknown state", r.unknownTotal.orders, d(r.unknownTotal.taxable), d(r.unknownTotal.tax)],
    ["", "Grand total", r.grandTotal.orders, d(r.grandTotal.taxable), d(r.grandTotal.tax)]
  ];
  const unknown = [["Order", "Rows", "State as written", "Reason", "Taxable amount", "Tax collected"], ...r.unknown.map((o) => [o.orderId, o.rowNumbers.join(" "), o.stateRaw, why[o.reason ?? "missing"], d(o.taxable), d(o.tax)])];
  return { states, unknown };
}

// packages/core/src/ecommerce/sellerTemplate.ts
var EC_TEMPLATE_SHEETS = ["Ledger", "Orders", "Log", "Instructions"];
var EC_TEMPLATE_LEDGER_HEADERS = ["Date", "Type", "Description", "Amount", "Fees", "Net"];
var EC_TEMPLATE_ORDER_HEADERS = ["Order ID", "Order date", "Item", "SKU", "Quantity", "Item total", "Ship-to state", "Taxable amount", "Tax collected", "Notes"];
var EC_TEMPLATE_LEDGER_COLUMNS = { date: 0, type: 1, description: 2, amount: 3, fees: 4, net: 5 };
var EC_TEMPLATE_ORDER_COLUMNS = { orderId: 0, state: 6, taxable: 7, tax: 8 };
var EC_TEMPLATE_ORDERS_SHEET = /^orders$/i;
var EC_TEMPLATE_TYPES = [
  { word: "Sale", category: "sale", also: ["order", "payment", "charge"] },
  { word: "Shipping", category: "shipping", also: ["delivery"] },
  { word: "Tax", category: "tax", also: ["VAT", "GST"] },
  { word: "Fee", category: "fee", also: ["commission", "subscription", "listing", "advertising", "ads", "marketing", "label", "postage"] },
  { word: "Refund", category: "refund", also: ["return", "chargeback"] },
  { word: "Payout", category: "payout", also: ["deposit", "transfer", "disbursement", "withdrawal"] },
  { word: "Adjustment", category: "adjustment", also: [] }
];
var EC_TEMPLATE_TYPE_ORDER = ["refund", "payout", "fee", "tax", "shipping", "sale"];
function cleanShop(value) {
  const s = value.replace(/[\u0000-\u001f￾￿]/g, " ").replace(/\s+/g, " ").trim();
  if (s.length > 120) throw new Error("The shop name is longer than 120 characters.");
  return s;
}
function cleanYear(value) {
  const s = value.trim();
  if (s !== "" && !/^20\d{2}$/.test(s)) throw new Error("The year must be four digits, from 2000 to 2099.");
  return s;
}
function orList(words2) {
  if (words2.length < 3) return words2.join(" or ");
  return `${words2.slice(0, -1).join(", ")}, or ${words2[words2.length - 1]}`;
}
function typeWord(category) {
  return EC_TEMPLATE_TYPES.find((t) => t.category === category)?.word ?? category;
}
function ecSellerTemplateSheets(o) {
  const shop = cleanShop(o.shop);
  const year = cleanYear(o.year);
  const site = (o.siteUrl ?? "").trim().replace(/\/+$/, "");
  const page = (slug) => `${site}/ecommerce/${slug}/${site ? "?src=template" : ""}`;
  const [ledger, orders, log] = EC_TEMPLATE_SHEETS;
  const typeRows = EC_TEMPLATE_TYPES.map((t) => {
    const others = t.also.length > 0 ? `So is a type with the word ${orList(t.also)} in it.` : "So is every type with none of the words above in it, so no row is left out.";
    return [ledger, `Type: ${t.word}`, `Counted under ${EC_CATEGORY_LABELS[t.category]}. ${others}`];
  });
  return [
    {
      name: ledger,
      rows: [[...EC_TEMPLATE_LEDGER_HEADERS]],
      money: ["Amount", "Fees", "Net"],
      widths: [14, 16, 44, 14, 14, 14]
    },
    {
      name: orders,
      rows: [[...EC_TEMPLATE_ORDER_HEADERS]],
      money: ["Item total", "Taxable amount", "Tax collected"],
      widths: [14, 14, 32, 14, 10, 14, 14, 16, 14, 40]
    },
    {
      name: log,
      rows: [
        ["Item", "Value"],
        ["Kept for", shop],
        ["Year", year],
        ["Date last updated", ""]
      ],
      money: [],
      widths: [24, 36]
    },
    {
      name: EC_TEMPLATE_SHEETS[3],
      rows: [
        ["Sheet", "Column", "What it holds"],
        ["This workbook", "", "A layout to fill in with the money rows of an online shop and the items it sold. It holds values only, with no formulas, so nothing in it adds up; the tools listed at the foot of this sheet do the adding."],
        [ledger, "", "The money rows of the shop's payment account: one row per sale, fee, shipping charge, tax line, refund, adjustment, or payout. Rows go under the header row, with no blank row between two entries and no total row."],
        [ledger, "Date", "The date of the row, written like 2026-03-15. The monthly books page lists a row that has an amount and no date as a row it could not read."],
        [
          ledger,
          "Type",
          `What the row is, in a word: ${orList(EC_TEMPLATE_TYPES.map((t) => t.word))}. The monthly books page counts a row by the words in this cell, shows what it took each type for, and lets each one be changed there. The rows below say how it counts each word.`
        ],
        ...typeRows,
        [
          ledger,
          "Type: two kinds of word",
          `A type that holds words from two of the rows above is counted by the first of these that it holds: ${EC_TEMPLATE_TYPE_ORDER.map((c) => `a ${typeWord(c)} word`).join(", ")}. So Shipping label is counted under ${EC_CATEGORY_LABELS.fee} and Sales tax under ${EC_CATEGORY_LABELS.tax}.`
        ],
        [ledger, "Description", `What the row is for, such as the order number or the name of a fee. On a row counted under ${EC_CATEGORY_LABELS.fee}, the text before the first colon is the fee type the monthly books page lists the fee under: Transaction fee: Blue mug is listed under Transaction fee.`],
        [
          ledger,
          "Amount",
          "The amount of the row in dollars. Money that comes into the payment account is a positive number; money that goes out of it, such as a fee or a refund, is a negative number. A payout is written the same way on every Payout row, all negative or all positive: the monthly books page shows which way it took them, and that can be changed there."
        ],
        [
          ledger,
          "Fees",
          `A fee taken out of the same row, such as a processing fee held back from a sale, as a negative number. Blank when there is none. When this column holds positive numbers and no negative one, the monthly books page takes them as amounts to subtract; it shows that choice, and it can be changed there. On a row counted under ${EC_CATEGORY_LABELS.tax}, a number in this column is counted as tax.`
        ],
        [ledger, "Net", "What the row comes to with its fees: Amount plus Fees when fees are negative numbers. It can be left blank. Where it is filled in, the monthly books page checks that the amount and the fees add up to it on that row."],
        [orders, "", "One row per item sold, under the header row, with no blank row between two items and no total row. An order of three different items takes three rows with the same Order ID."],
        [orders, "Order ID", "The id or number of the order. The sales tax by state page adds rows with the same Order ID together and counts the order once. It lists a row that has a taxable amount or tax and no Order ID as a row it could not read."],
        [orders, "Order date", "The date of the order, written like 2026-03-15."],
        [orders, "Item", "The name of the item sold."],
        [orders, "SKU", "The code your own records use for the item. It can be left blank."],
        [orders, "Quantity", "How many of the item were sold on this row."],
        [orders, "Item total", "The amount charged for the items on this row, in dollars: the quantity times the price of one. Tax goes in the Tax collected column, not here."],
        [
          orders,
          "Ship-to state",
          "The state the order was shipped to, as a two-letter code such as TX or the full name; the sales tax by state page reads both. An order with no state on any of its rows, with text that is not a state or territory, or with rows that name different states is listed separately there and still counted."
        ],
        [orders, "Taxable amount", "The part of the Item total that tax was worked out on, in dollars, as your own records have it. It can be left blank; the sales tax by state page then counts it as zero."],
        [orders, "Tax collected", "The tax collected on this row, in dollars. Blank counts as zero. The sales tax by state page adds the tax on every row of an order, so an order's whole tax written again on each of its rows would be counted more than once."],
        [orders, "Notes", "Anything else about the row."],
        [log, "", "The shop, the year the workbook covers, and the date it was last updated."],
        ["Tools on the site", "Payment CSV to monthly books", `${page("payment-csv-to-monthly-books")} opens this workbook, reads the Ledger sheet, and totals each month by type, with fees by fee type and a journal entry for each month.`],
        ["Tools on the site", "Sales tax collected by state", `${page("sales-tax-by-state")} opens this workbook, reads the Orders sheet, and totals orders, taxable amount, and tax collected for each ship-to state. It holds no tax rates.`],
        ["Tools on the site", "Sales by product", `${page("sales-by-product")} opens this workbook, reads the Orders sheet, and adds up what was sold by product.`],
        [
          "Tools on the site",
          "Payout to journal entry",
          `${page("payout-journal-entry")} opens this workbook, reads the Ledger sheet, and fills in the parts of one journal entry from every row on it. It is made for the rows of one payout: where the sheet holds more than one, they all go into the one entry.`
        ]
      ],
      money: [],
      widths: [20, 30, 130]
    }
  ];
}
function withBlankRow(rows) {
  return [...rows.map((r) => [...r]), (rows[0] ?? []).map(() => "")];
}
function ecVerifySellerTemplate(o, bytes) {
  const sheets = ecSellerTemplateSheets(o);
  const checks = new CheckList();
  checks.addAll(verifyTemplateWorkbook(sheets, bytes));
  const read = readXlsx(bytes);
  const rowsOf = (name) => read.find((s) => s.name === name)?.rows ?? [];
  const log = rowsOf(EC_TEMPLATE_SHEETS[2]);
  const cell = (label) => {
    const row = log.find((r) => r[0] === label);
    return row ? row[1] ?? "" : "(no such row)";
  };
  checks.equal("shop", "The Log sheet carries the shop name as typed", cleanShop(o.shop), cell("Kept for"));
  checks.equal("year", "The Log sheet carries the year as typed", cleanYear(o.year), cell("Year"));
  const filled = read.filter((s) => s.rows.some((r) => r.some((c) => c.trim() !== "")));
  checks.equal("ledger-first", "The Ledger sheet is the first sheet in the file, the one opened when no sheet is asked for by name", EC_TEMPLATE_SHEETS[0], filled[0]?.name ?? "");
  const ledger = rowsOf(EC_TEMPLATE_SHEETS[0]);
  const ledgerMapping2 = ecGuessLedgerColumns(ledger);
  const ledgerFound = ledgerMapping2.headerRow === 0 && EC_LEDGER_ROLES.every((role) => ledgerMapping2.columns[role] === EC_TEMPLATE_LEDGER_COLUMNS[role]);
  checks.that("ledger-readable", "The date, row type, description, amount, fees, and net are found in the Ledger header row the way the monthly books page finds them, each in the column written for it", ledgerFound);
  let ledgerEmpty = false;
  if (ledgerFound) {
    const x = ecReadLedgerRows(withBlankRow(ledger), ledgerMapping2);
    ledgerEmpty = x.lines.length === 0 && x.problems.length === 0 && x.ignoredRows === 0;
  }
  checks.that("ledger-empty", "The Ledger sheet reads as a ledger with nothing entered yet", ledgerEmpty);
  const named = filled.find((s) => EC_TEMPLATE_ORDERS_SHEET.test(s.name));
  checks.equal("orders-named", "The Orders sheet is found under its own name, the way the pages that read order rows ask for it", EC_TEMPLATE_SHEETS[1], named?.name ?? "");
  const orders = named?.rows ?? [];
  const orderMapping = ecGuessOrderColumns(orders);
  const ordersFound = orderMapping.headerRow === 0 && EC_ORDER_ROLES.every((role) => orderMapping.columns[role] === EC_TEMPLATE_ORDER_COLUMNS[role]);
  checks.that("orders-readable", "The order id, ship-to state, taxable amount, and tax collected are found in the Orders header row the way the sales tax by state page finds them, each in the column written for it", ordersFound);
  let ordersEmpty = false;
  if (ordersFound) {
    const x = ecReadOrderRows(withBlankRow(orders), orderMapping);
    ordersEmpty = x.rows.length === 0 && x.problems.length === 0 && x.ignoredRows === 0;
  }
  checks.that("orders-empty", "The Orders sheet reads as a list of orders with nothing entered yet", ordersEmpty);
  const notes = rowsOf(EC_TEMPLATE_SHEETS[3]);
  const wordsCounted = EC_TEMPLATE_TYPES.every((t) => {
    const row = notes.find((r) => r[0] === EC_TEMPLATE_SHEETS[0] && r[1] === `Type: ${t.word}`);
    return row !== void 0 && (row[2] ?? "").startsWith(`Counted under ${EC_CATEGORY_LABELS[t.category]}. `) && [t.word, ...t.also].every((w) => ecGuessCategory(w) === t.category);
  });
  const orderHolds = EC_TEMPLATE_TYPE_ORDER.every(
    (first, i) => EC_TEMPLATE_TYPE_ORDER.slice(i + 1).every((second) => ecGuessCategory(`${typeWord(second)} ${typeWord(first)}`) === first && ecGuessCategory(`${typeWord(first)} ${typeWord(second)}`) === first)
  );
  checks.that("type-words", "Each word the Instructions sheet gives for the Type column is counted by the monthly books page the way the sheet says", wordsCounted && orderHolds);
  return checks.all;
}

// packages/core/src/ecommerce/stripePayouts.ts
var EC_PAYOUT_BANK_DEFAULT_DAYS = 3;
var EC_PAYOUT_BANK_MAX_DAYS = 31;
var EC_PAYOUT_CARD_FILE_REFUSAL = "A payout is paid into a bank account, so a credit card export is not read here: open the export of the bank account the payouts go to.";
var plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
var CHOSEN_CHECKING = ", read as a checking account at the visitor's choice";
var usd3 = formatUSD;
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
  const listed2 = [...(c.detail ?? "").matchAll(/\brow (\d+)/g)].map((m) => `row ${m[1]}`);
  const count = /^(\d+) of /.exec(c.detail ?? "")?.[1] ?? String(listed2.length);
  return {
    id: "card-payment-rows",
    label: `No row worded as a card payment (thank you, payment received) reads as money in: the ${layout.layout.name}${ecPayoutSharedCardLayout(layout) ? `${CHOSEN_CHECKING},` : ""} is also a card account's layout (${plural(Number(worded), "row")} worded as one)`,
    passed: c.passed,
    severity: "warning",
    ...c.passed ? {} : { detail: `${count} row(s) worded as a card payment read as money in: ${listed2.join(", ")}${Number(count) > listed2.length ? ", ..." : ""}. In a card account's export such a row is a payment to the card, never a deposit, and a payout is paid into a bank account.` }
  };
}
function ecPayoutSharedCardLayout(match) {
  return match.layout.kind === "card" && match.layout.kinds.includes("bank");
}
function ecPayoutCheckingChoice(match) {
  return `This ${match.layout.issuer} file is a checking account`;
}
function ecReadPayoutBankFile(rows, mapping, options = {}) {
  const layout = bkRecognizeLayout(rows);
  if (layout && !layout.layout.kinds.includes("bank")) throw new Error(`This file is the ${layout.layout.name}. ${EC_PAYOUT_CARD_FILE_REFUSAL}`);
  if (layout && ecPayoutSharedCardLayout(layout) && !options.bankIsChecking) {
    throw new Error(`This file is the ${layout.layout.name}, which ${layout.layout.issuer}'s card accounts use too, so it is read only when it is said to be from a checking account ("${ecPayoutCheckingChoice(layout)}"). ${EC_PAYOUT_CARD_FILE_REFUSAL}`);
  }
  const own = layout ? bkLayoutPageMapping(layout, "bank") : null;
  const statusColumn = own?.status ?? -1;
  const given = mapping && own && statusColumn >= 0 && ((mapping.status ?? -1) < 0 || mapping.statusWord === void 0) ? { ...mapping, status: (mapping.status ?? -1) >= 0 ? mapping.status : statusColumn, statusWord: own.statusWord } : mapping;
  const m = given ?? own ?? bkGuessStatementColumns(rows);
  const extract = bkReadStatementRows(rows, m, "bank");
  const checks = layout ? bkLayoutChecks(layout, rows, extract, "bank") : [];
  const card = layout ? cardPaymentRows(layout, rows, extract) : void 0;
  if (card) checks.push(card);
  const status = layout && (m.status ?? -1) >= 0 ? bkLayoutStatusRule(layout) : null;
  const shared = layout && layout.layout.kinds.includes("card") ? ` Card accounts use this layout too${ecPayoutSharedCardLayout(layout) ? ", and it is read as checking because it was said to be one" : ""}, so a row worded as a card payment that reads as money in is a warning.` : "";
  const line = layout ? `Recognised: ${layout.layout.name}. ${bkLayoutSignRule(layout, "bank", mapping?.flipSigns)}${status ? ` ${status}` : ""}${shared}${mapping ? " The columns were chosen by hand; the layout’s own checks still compare its words and cells with what is read." : ""}` : `Not one of the recognised bank export layouts: the columns were matched from the header words (${bkHeaderList(rows, m.headerRow)}). Check them, and that money in reads as positive.`;
  const readAs = layout ? `${layout.layout.name}${ecPayoutSharedCardLayout(layout) ? CHOSEN_CHECKING : ""}` : "columns matched from the header words";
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
    const size = usd3(p.amount < 0 ? -p.amount : p.amount);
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
    const text2 = cell(m.columns.amount);
    const v = textCents(text2, false);
    if (v === null) return null;
    const word = cell(m.direction).toLowerCase();
    if ((m.direction ?? -1) >= 0) {
      const size = v < 0n ? -v : v;
      if (word === "debit" || word === "dr") return -size;
      if (word === "credit" || word === "cr") return size;
      return null;
    }
    return m.flipSigns && !/(CR|DR)$/i.test(text2) ? -v : v;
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
  if (moneyOut.length > 0) notes.push(`${plural(moneyOut.length, "bank row")} of money out (${usd3(moneyOut.reduce((a, b) => a + b, 0))}) ${moneyOut.length === 1 ? "is" : "are"} compared only with payouts that take money from the bank.`);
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
    let text2 = 0n;
    for (const n of p.rowNumbers) {
      const row = input.reportRows[n - 1] ?? [];
      const line = lineAt.get(n);
      const cellText = (col) => col < 0 ? "" : row[col] ?? "";
      const amount2 = textCents(cellText(mapping.columns.amount), mapping.decimalComma === true);
      const fee = textCents(cellText(mapping.columns.fees), mapping.decimalComma === true);
      if (amount2 === null || fee === null) {
        unreadCells.push(`report row ${n}`);
        continue;
      }
      if (line?.category !== "payout") text2 += amount2;
      text2 += mapping.feesAreSubtracted ? -fee : fee;
    }
    const parts = B(p.charges) + B(p.refunds) + B(p.disputes) + B(p.fees) + B(p.other);
    textNet.set(p.payoutId, text2);
    if (parts !== text2 || parts !== B(p.net)) partsOff.push(`${p.payoutId}: its parts add up to ${usd3(Number(parts))}, its amount and fee cells to ${usd3(Number(text2))}`);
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
      `${plural(off.length, "payout")} whose net cells add up to another figure; first: ${off[0]?.payoutId ?? ""}, net cells ${usd3(off[0]?.netCells ?? 0)}, rows ${usd3(off[0]?.net ?? 0)}`
    );
  }
  const withRow = payouts.filter((p) => p.payoutRow !== void 0);
  if (withRow.length > 0) {
    const off = withRow.filter((p) => B(p.payoutRow) !== B(p.net));
    checks.that("payout-row", "Each payout row equals the net of its payout's other rows", off.length === 0, `${plural(off.length, "payout")} whose payout row differs from the net of its rows; first: ${off[0]?.payoutId ?? ""}, payout row ${usd3(off[0]?.payoutRow ?? 0)}, rows ${usd3(off[0]?.net ?? 0)}`);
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
    everyOnce ? `matched ${usd3(Number(matchedCents))} + not found ${usd3(Number(notFoundCents))} is not all payouts, ${usd3(Number(allCents))}` : `${placed.length} placed for ${plural(payouts.length, "payout")}`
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
    `${plural(unmatchedPayouts.length, "payout")} (${usd3(Number(notFoundCents))}) with no bank row matched: ${unmatchedPayouts.slice(0, 3).map((u) => `${u.payout.payoutId}: ${u.reason}`).join("; ")}${unmatchedPayouts.length > 3 ? "; ..." : ""}`,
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
  if (noId.rows > 0) checks.that("rows-without-payout", "Every report row belongs to a payout", false, `${plural(noId.rows, "row")} (${usd3(noId.net)}) carry no payout id: they are in no payout here and are not matched to the bank`, "warning");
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
    ...r.bank.pending ? [["Pending bank rows, never matched", r.bank.pending, ""]] : [],
    ...r.report.withoutPayout.rows ? [["Report rows in no payout", r.report.withoutPayout.rows, dec(r.report.withoutPayout.net)]] : [],
    [`Bank file read as: ${r.bank.readAs}`, "", ""]
  ];
  return { payouts, unmatchedDeposits, summary };
}

// packages/agents/src/registry/ecommerce.ts
var usd4 = formatUSD;
var LEDGER_SHEET = /^ledger$/i;
var LEDGER_COLUMNS = { roles: EC_LEDGER_ROLES, labels: EC_LEDGER_LABELS, required: ["date", "type", "amount"], guess: (rows, at) => ecGuessLedgerColumns(rows, at) };
var CATEGORY_WORDS = {
  sale: ["sale", "sales"],
  shipping: ["shipping"],
  tax: ["tax", "taxes"],
  fee: ["fee", "fees"],
  refund: ["refund", "refunds"],
  adjustment: ["adjustment", "adjustments"],
  payout: ["payout", "payouts", "deposit", "deposits"]
};
var CATEGORY_CHOICES = "sales, shipping, tax, fees, refunds, adjustments, payouts";
function categoryOf(text2) {
  const t = sheetNormalizeHeader(text2);
  return EC_CATEGORIES.find((c) => CATEGORY_WORDS[c].includes(t) || sheetNormalizeHeader(EC_CATEGORY_LABELS[c]) === t);
}
function rowTypesIn(rows, mapping) {
  if (mapping.columns.type < 0) return /* @__PURE__ */ new Map();
  return new Map(ecLedgerRowTypes(rows, mapping).map((t) => [t.key, t.text]));
}
function setAsideText(setAside) {
  return setAside.length ? ` ${setAside.length} row(s) were left out of every total: ${ecSetAsideCounts(setAside).map((c) => `${c.rows} ${c.reason}`).join(", ")}.` : "";
}
function ledgerInputs(fileLabel) {
  return [
    columnsInput(fileLabel, LEDGER_COLUMNS),
    {
      name: "rowTypes",
      kind: "text",
      label: "What each row type counts as",
      description: `Optional. Each row type in the file starts with a guess from its words, and a type with none of the words it knows is counted as an adjustment, so no row is left out; a layout recognised by its exact header (an itemized payout report, a settlement report, an activity download with a Status column) uses its own table instead, where a type the table does not list starts as an adjustment and is named in a warning. The result lists what each type was taken for. To change one, write "<row type> = <what it counts as>", separated by commas, for example "Marketing = fees, Credit = adjustments". What it counts as is one of: ${CATEGORY_CHOICES}.`,
      required: false
    },
    { name: "dateOrder", kind: "choice", label: "Dates like 03/04/2026", choices: ["month first", "day first"], description: `Optional. How a date written with numbers only, such as 03/04/2026, is read: "month first" (March 4) or "day first" (3 April). Without it, day first when the file's own dates say so (written with dots, as 02.03.2026, or with a first number above 12), month first otherwise.`, required: false },
    {
      name: "feesArePositive",
      kind: "boolean",
      label: "Fees written as positive numbers",
      description: "Optional. true when the fees column writes fees as positive numbers to subtract; false when they are negative numbers, added as written. Without it: when the file has a net column, the way more of its rows with a fee tie (amount minus fee equals net, or amount plus fee equals net); with no net column, or a tie, positive numbers to subtract only when the column holds no negative number. Stripe's itemized report always subtracts its fee, as Stripe documents.",
      required: false
    },
    {
      name: "payoutsArePositive",
      kind: "boolean",
      label: "Payouts written as positive numbers",
      description: 'Optional. true when payout rows write the money sent to the bank as a positive number; false when it is a negative number, or only in the description ("$84.07 sent to your bank account"). Without it, positive only when no payout row holds a negative amount.',
      required: false
    }
  ];
}
function ledgerMapping(file, values, fileLabel) {
  const mapped = mapColumns(file, LEDGER_COLUMNS, values.columns, fileLabel);
  const guess = ecGuessLedgerColumns(file.rows, mapped.headerRow);
  const mapping = { ...guess, headerRow: mapped.headerRow, columns: mapped.columns, categories: { ...guess.categories } };
  if (values.dateOrder !== void 0) mapping.dateOrder = values.dateOrder === "day first" ? "dmy" : "mdy";
  if (typeof values.feesArePositive === "boolean") mapping.feesAreSubtracted = values.feesArePositive;
  if (typeof values.payoutsArePositive === "boolean") mapping.payoutsArePositive = values.payoutsArePositive;
  const typed = values.rowTypes;
  if (typed !== void 0 && typed.trim() !== "") {
    const found = rowTypesIn(file.rows, mapping);
    for (const part of typed.split(/[,;\n]/)) {
      if (part.trim() === "") continue;
      const eq = part.lastIndexOf("=");
      if (eq < 0) throw new AgentInputError(`"rowTypes" must be written as "<row type> = <what it counts as>": "${part.trim()}".`);
      const typeText = part.slice(0, eq).trim();
      const category = categoryOf(part.slice(eq + 1));
      if (category === void 0) throw new AgentInputError(`"${part.slice(eq + 1).trim()}" is not something a row type can count as. It is one of: ${CATEGORY_CHOICES}.`);
      const key = ecNormalizeType(typeText);
      if (!found.has(key)) throw new AgentInputError(`The ${fileLabel.toLowerCase()} has no row type "${typeText}". Its row types are: ${[...found.values()].join(", ") || "(none found)"}.`);
      mapping.categories[key] = category;
    }
  }
  return mapping;
}
function ledgerChoices(rows, mapping) {
  const types = (mapping.columns.type < 0 ? [] : ecLedgerRowTypes(rows, mapping)).slice(0, 60).map((t) => `"${t.text}" as ${EC_CATEGORY_LABELS[t.category].toLowerCase()}`);
  const fees = mapping.columns.fees < 0 ? "No fees column was found." : mapping.feesAreSubtracted ? "The fees column was read as positive numbers to subtract." : "The fees column was read as written (fees are negative numbers).";
  const payouts = mapping.payoutsArePositive ? "Payout rows were read with the money sent to the bank as a positive number." : "Payout rows were read with the money sent to the bank as a negative number, or from the amount in the description.";
  return `Row types counted: ${types.join(", ") || "none"}. ${fees} ${payouts}`;
}
var monthlyBooks = {
  name: "marketplace_payments_to_monthly_books",
  page: "ecommerce/payment-csv-to-monthly-books",
  section: "ecommerce",
  kind: "tool",
  title: "Monthly books from a marketplace payment or ledger export",
  description: "Summarizes a seller's payment or ledger export (.csv, .txt or .xlsx, one row per sale, fee, refund or " +
    "payout) by month: sales, shipping, tax collected, fees, refunds, adjustments, net activity, payouts " +
    "and the change in the balance the marketplace holds, with fees by fee type and a journal entry per month. " +
    "Checks that each month's parts re-add to its net activity, that the type totals re-add to every row, " +
    "that each journal entry balances, that amount plus fees equals net on every row with a net, and, with " +
    "both balances given, that opening balance plus every row equals the closing balance. An activity download " +
    "with a Status column: rows whose money did not move (Pending, Denied, Memo) are listed and left out, " +
    "each type read by direction. Amazon's settlement report: its summary row is the deposit the rows must " +
    "add up to. Not for matching one payout to a bank deposit. Mathproven is not affiliated with Etsy, Shopify, " +
    "Stripe, Amazon or any other marketplace or payment company.",
  question: "Here is my shop's payment account export for March and April. Can you total it by month and give me a journal entry for each month?",
  inputs: [
    {
      name: "ledger",
      kind: "file",
      label: "Payment or ledger export",
      description: "A .csv or .xlsx file (a path, or the CSV text) with one row per sale, shipping charge, tax line, fee, refund, adjustment or payout: date, row type and amount are needed; a title or description, a fees column and a net column are used when present. In a workbook with a sheet named Ledger, that sheet is read.",
      required: true
    },
    { name: "openingBalance", kind: "amount", label: "Opening balance", description: "Optional. The balance held by the marketplace before the first row. With the closing balance too, opening balance plus every row is checked against it.", required: false },
    { name: "closingBalance", kind: "amount", label: "Closing balance", description: "Optional. The balance held by the marketplace after the last row. With the opening balance too, opening balance plus every row is checked against it.", required: false },
    ...ledgerInputs("Payment or ledger export")
  ],
  limits: "site",
  // The typed closing balance against opening balance plus every row: the page still shows the months beside it.
  comparisonChecks: ["balance"],
  notAdvice: "Mathproven totals the export's rows by month and type and shows how each month's figures balance; the account names are starting labels, and it does not say how anything belongs in anyone's books.",
  run({ files, values }) {
    const file = preferSheet(oneFile(files, "ledger"), LEDGER_SHEET);
    const mapping = ledgerMapping(file, values, "Payment or ledger export");
    const read = ecReadLedgerRows(file.rows, mapping);
    const opening = values.openingBalance;
    const closing = values.closingBalance;
    const books = ecMonthlyBooks({ lines: read.lines, problems: read.problems, setAside: read.setAside, ...opening !== void 0 ? { openingBalance: opening } : {}, ...closing !== void 0 ? { closingBalance: closing } : {} });
    const t = ecBooksTables(books);
    const months = books.months.map((m) => {
      const debits = m.journal.reduce((a, j) => a + j.debit, 0);
      const credits = m.journal.reduce((a, j) => a + j.credit, 0);
      return `${m.month}: sales ${usd4(m.sales)}, shipping ${usd4(m.shipping)}, tax collected ${usd4(m.tax)}, fees ${usd4(m.fees)}, refunds ${usd4(m.refunds)}, adjustments ${usd4(m.adjustments)}, net activity ${usd4(m.netActivity)}; payouts ${usd4(m.payouts)}; change in balance ${usd4(m.balanceChange)}; journal entry debits ${usd4(debits)} and credits ${usd4(credits)}.`;
    });
    const ignored = `${read.ignoredRows ? ` ${read.ignoredRows} row(s) with no date, no type and no amounts were left out (titles or notes).` : ""}${setAsideText(read.setAside)}`;
    return {
      summary: `${read.lines.length} row(s) read across ${books.months.length} month(s). ${months.join(" ")} All months: net activity ${usd4(books.totals.netActivity)}, payouts ${usd4(books.totals.payouts)}, change in balance ${usd4(books.totals.balanceChange)}. ${ledgerChoices(file.rows, mapping)}${ignored}`,
      tables: [
        { name: "By month", rows: t.summary },
        { name: "Fees by type", rows: t.fees },
        { name: "Journal", rows: t.journal }
      ],
      checks: books.checks
    };
  },
  examples: [
    {
      label: "The page's worked example: 14 rows for March and April 2026, fees as negative numbers, deposits in the title",
      args: { ledger: "fixture:ecommerce/seller-ledger.csv" },
      verified: true,
      contains: [
        "2026-03: sales $100.00, shipping $5.00, tax collected $3.20, fees $11.78, refunds $10.00, adjustments $0.65, net activity $87.07; payouts $84.07; change in balance $3.00; journal entry debits $108.85 and credits $108.85.",
        "2026-04: sales $25.00, shipping $0.00, tax collected $0.00, fees $2.63, refunds $0.00, adjustments $0.00, net activity $22.37; payouts $25.37; change in balance -$3.00; journal entry debits $28.00 and credits $28.00.",
        "All months: net activity $109.44, payouts $109.44, change in balance $0.00.",
        "| 2026-03 | Fees on Sale rows | 3.00 |",
        "| 2026-03 | Listing ads | 4.10 |",
        "| 2026-03 | Processing fee | 1.75 |",
        "| 2026-03 | Transaction fee | 2.93 |",
        "| 2026-04 | Processing fee | 1.00 |",
        "| 2026-04 | Transaction fee | 1.63 |"
      ]
    },
    {
      label: "A row whose amount cannot be read is not verified",
      args: { ledger: "Date,Type,Title,Amount,Fees,Net\n2026-03-02,Sale,Order 1,40.00,,40.00\n2026-03-03,Sale,Order 2,4O.00,,40.00\n" },
      verified: false,
      failedCheck: "rows-read"
    }
  ]
};
function typedComponents(text2) {
  const items = [];
  const t = text2.trim();
  if (t.startsWith("[")) {
    let parsed;
    try {
      parsed = JSON.parse(t);
    } catch {
      throw new AgentInputError('"components" starts with "[" but is not a JSON list.');
    }
    if (!Array.isArray(parsed)) throw new AgentInputError('"components" must be a JSON list of {"label", "account", "amount"}.');
    parsed.forEach((x, i) => {
      if (typeof x !== "object" || x === null) throw new AgentInputError(`Component ${i + 1} of "components" must be {"label", "account", "amount"}.`);
      const o = x;
      const text3 = (v) => typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
      items.push({ label: text3(o.label), account: text3(o.account), amount: text3(o.amount) });
    });
  } else {
    for (const line of t.split(/\r?\n/)) {
      if (line.trim() === "") continue;
      const parts = line.split(/[|\t;]/).map((p) => p.trim());
      if (parts.length === 3) items.push({ label: parts[0], account: parts[1], amount: parts[2] });
      else throw new AgentInputError(`Each line of "components" is "<component> | <account> | <amount>": "${line.trim()}".`);
    }
  }
  if (items.length === 0) throw new AgentInputError('"components" has no components in it.');
  return items.map((x, i) => {
    const label = x.label.trim() || "Component";
    let amount2;
    try {
      amount2 = parseAmount(x.amount);
    } catch {
      throw new AgentInputError(`The amount for "${x.label.trim() || `component ${i + 1}`}" is not a valid amount.`);
    }
    return { label, account: x.account, amount: amount2 };
  });
}
function withAccounts(components, text2) {
  const out = components.map((c) => ({ ...c }));
  if (text2 === void 0 || text2.trim() === "") return out;
  for (const part of text2.split(/[,;\n]/)) {
    if (part.trim() === "") continue;
    const eq = part.indexOf("=");
    if (eq < 0) throw new AgentInputError(`"accounts" must be written as "<component> = <account>": "${part.trim()}".`);
    const want = sheetNormalizeHeader(part.slice(0, eq));
    const account = part.slice(eq + 1).trim();
    if (account === "") throw new AgentInputError(`"accounts" names no account for "${part.slice(0, eq).trim()}".`);
    const hits = out.filter((c) => sheetNormalizeHeader(c.label) === want);
    if (hits.length === 0) throw new AgentInputError(`The payout has no component "${part.slice(0, eq).trim()}". Its components are: ${out.map((c) => c.label).join(", ")}.`);
    for (const c of hits) c.account = account;
  }
  return out;
}
var payoutJournal = {
  name: "marketplace_payout_journal_entry",
  page: "ecommerce/payout-journal-entry",
  section: "ecommerce",
  kind: "tool",
  title: "Journal entry for one marketplace payout, matched to the bank deposit",
  description: "Builds one balanced journal entry for a single marketplace payout, from the rows that make up the payout " +
    "(a .csv, .txt or .xlsx export from a marketplace such as Shopify or Etsy) or from components typed by " +
    "hand: sales, shipping, tax collected, each fee type, refunds and adjustments, each posted to an account " +
    "name. Checks that the components add up to the payout the marketplace reports, that the payout equals " +
    "the bank deposit to the cent (a warning when no deposit is given), that debits equal credits, and that " +
    "the journal lines re-add to the components a second way. An Amazon settlement report's summary row fills " +
    "the payout amount, so its rows are checked against the deposit it states. Use it to record a payout " +
    "in the books, or to see why a payout differs from what reached the bank. Not for a month or a year of " +
    "activity, and not for deciding which accounts to use. Mathproven is not affiliated with Shopify, Etsy, " +
    "Stripe, Amazon or any other marketplace or payment company.",
  question: "Can you turn this payout's rows into a journal entry and check it against the deposit in my bank?",
  inputs: [
    {
      name: "payoutRows",
      kind: "file",
      label: "Payout rows",
      description: 'Optional when the components are typed. A .csv or .xlsx file (a path, or the CSV text) with the rows of one payout, or a report of several payouts whose rows carry a payout id ("payoutId" picks one): date, row type and amount are needed; a description, a fees column and a net column are used when present. The rows become one component per kind (and per fee type), and the payout row itself gives the payout amount and date. In a workbook with a sheet named Ledger, that sheet is read.',
      required: false
    },
    {
      name: "components",
      kind: "text",
      label: "Components typed by hand",
      description: 'Optional, instead of the payout rows. One component per line as "<component> | <account> | <amount>", every component with an amount naming its account: positive for what adds to the payout, negative for what takes away from it, for example "Sales | Sales | 165.50". A JSON list of {"label", "account", "amount"} also works.',
      required: false
    },
    {
      name: "accounts",
      kind: "text",
      label: "Account for each component",
      description: 'Optional. The account name used in your own books for a component, as "<component> = <account>", separated by commas, for example "Sales = Product sales, Fees on Sale rows = Selling fees". Components from the rows start with plain starting account names (Sales, Shipping income, Sales tax collected, Marketplace fees, Refunds, Marketplace adjustments), which the result lists.',
      required: false
    },
    {
      name: "payoutId",
      kind: "text",
      label: "Payout id",
      description: "Optional. When the rows carry a payout id (Stripe's automatic_payout_id, a Payout ID column) and hold more than one payout, the id of the payout to build; the result lists each payout's id, rows and net when it is needed and not given. Only that payout's rows become the components.",
      required: false
    },
    { name: "payoutAmount", kind: "amount", label: "Payout amount", description: `The payout amount the marketplace reports (money sent to the bank, positive). Without it, the payout rows in the file give it; when the rows carry a payout id and have no payout row, the net of the payout's rows gives it, and then the entry is verified only with a matching "bankDeposit"; needed otherwise.`, required: false },
    { name: "bankDeposit", kind: "amount", label: "Bank deposit", description: "Optional. The deposit as the bank statement shows it. Without it the entry is still built, with a warning that the payout was not matched to the bank.", required: false },
    { name: "bankAccount", kind: "text", label: "Bank account name", description: 'Optional. The account the deposit is posted to, as your own books name it. Without it, "Bank account".', required: false },
    { name: "payoutDate", kind: "date", label: "Payout date", description: "Optional. The payout date, YYYY-MM-DD. Without it, the date of the payout row when the file has exactly one.", required: false },
    ...ledgerInputs("Payout rows")
  ],
  limits: "site",
  // The typed bank deposit against the payout: the page still shows the entry beside it.
  comparisonChecks: ["deposit-match"],
  notAdvice: "Mathproven adds up the payout's components, posts each to the account named for it and checks the arithmetic; it does not say which account is right for sales tax, fees or refunds.",
  run({ files, values }) {
    const opened = files.payoutRows?.[0];
    const typed = values.components;
    if (opened && typed !== void 0) throw new AgentInputError('Give the rows of the payout ("payoutRows") or its components typed by hand ("components"), not both.');
    if (!opened && typed === void 0) throw new AgentInputError('Give the rows that make up the payout ("payoutRows"), or its components typed one per line ("components").');
    let components;
    let filePayout;
    let fileDate;
    let currencies = [];
    let unlistedTypes = [];
    let conversions;
    let setAside = [];
    let from = "";
    let netOfRows;
    const wanted = values.payoutId?.trim();
    if (!opened && wanted) throw new AgentInputError('"payoutId" picks a payout from the payout rows ("payoutRows"), which were not given.');
    if (opened) {
      const file = preferSheet(opened, LEDGER_SHEET);
      const mapping = ledgerMapping(file, values, "Payout rows");
      const read = ecReadLedgerRows(file.rows, mapping);
      if (read.problems.length > 0) {
        const first = read.problems[0];
        throw new Error(`${read.problems.length} row(s) could not be read, so the components were not filled in. First: row ${first.rowNumber}: ${first.reason}.`);
      }
      const groups = ecPayoutGroups(read.lines);
      const listed2 = () => groups.map((g) => `${g.payoutId || "(no payout id)"}: ${g.rows} row(s), net ${usd4(g.net)}`).join("; ");
      let lines = read.lines;
      let group;
      if (groups.length === 0 && wanted) throw new AgentInputError('"payoutId" picks a payout, but the payout rows have no payout id column.');
      if (groups.length > 1 && !wanted) throw new AgentInputError(`The payout rows hold ${groups.length} payouts; name the one to build with "payoutId". They are: ${listed2()}.`);
      if (groups.length > 0) {
        group = wanted ? groups.find((g) => g.payoutId === wanted) : groups[0];
        if (!group) throw new AgentInputError(`The payout rows have no payout "${wanted}". They hold: ${listed2()}.`);
        lines = ecPayoutLines(read.lines, group.payoutId);
      }
      const found = ecPayoutComponents(lines);
      if (found.components.length === 0) throw new Error('No rows other than payout rows were found. Check what each row type counts as ("rowTypes").');
      components = found.components;
      filePayout = found.payoutAmount ?? group?.net;
      if (found.payoutAmount === void 0 && group) netOfRows = group.net;
      currencies = found.currencies;
      unlistedTypes = found.unlistedTypes;
      conversions = found.conversions;
      setAside = ecSetAsideCounts(read.setAside);
      const dates = lines.filter((l) => l.category === "payout").map((l) => l.date);
      fileDate = dates.length === 1 ? dates[0] : group?.payoutDate;
      const ignored = `${read.ignoredRows ? ` ${read.ignoredRows} row(s) with no date, no type and no amounts were left out.` : ""}${setAsideText(read.setAside)}`;
      const which = group ? ` (payout ${group.payoutId || "(no payout id)"}${groups.length > 1 ? `, one of ${groups.length} in the file` : ", the only one in the file"})` : "";
      const payoutText = found.payoutAmount !== void 0 ? `, whose payout row(s) total ${usd4(found.payoutAmount)}` : group ? `, which has no payout row: the payout amount is the net of its rows, ${usd4(group.net)}, so only a matching bank deposit verifies the entry` : ", which has no payout row";
      from = ` Components from ${lines.length} row(s) of ${file.name}${which}${payoutText}. ${ledgerChoices(file.rows, mapping)}${ignored}`;
    } else {
      components = typedComponents(typed);
    }
    components = withAccounts(components, values.accounts);
    const typedPayout = values.payoutAmount;
    const payoutAmount = typedPayout ?? filePayout;
    if (payoutAmount === void 0) throw new AgentInputError('Enter the payout amount the marketplace reports ("payoutAmount").');
    const bankDeposit = values.bankDeposit;
    const r = ecPayoutJournal({
      components,
      payoutAmount,
      ...bankDeposit !== void 0 ? { bankDeposit } : {},
      bankAccount: values.bankAccount || "Bank account",
      payoutDate: values.payoutDate ?? fileDate ?? "",
      ...currencies.length > 0 ? { currencies } : {},
      ...unlistedTypes.length > 0 ? { unlistedTypes } : {},
      ...conversions ? { conversions } : {},
      ...setAside.length > 0 ? { setAside } : {},
      // the rows' own net as the payout amount (none typed): the components equal it by construction, so a deposit is required
      ...typedPayout === void 0 && netOfRows !== void 0 ? { payoutFromRows: true } : {}
    });
    const parts = components.map((c) => `${c.label} (${c.account}) ${usd4(c.amount)}`).join(", ");
    return {
      summary: `Payout of ${usd4(r.payoutAmount)}${r.payoutDate ? ` on ${r.payoutDate}` : ""}${typedPayout !== void 0 && filePayout !== void 0 ? " (as typed)" : ""}. ${components.length} component(s): ${parts}; they add up to ${usd4(r.componentsTotal)}, and the payout not explained by the components is ${usd4(r.difference)}. Bank deposit: ${r.bankDeposit === void 0 ? "not given, so the payout was not matched to the bank" : usd4(r.bankDeposit)}. Journal entry: debits ${usd4(r.debits)}, credits ${usd4(r.credits)}.${from}`,
      tables: [{ name: "Journal entry", rows: ecPayoutTable(r) }],
      checks: r.checks
    };
  },
  examples: [
    {
      label: "The page's worked example: a $136.00 payout of June 5, 2026 from six rows, matched to a $136.00 deposit",
      args: { payoutRows: "fixture:ecommerce/payout-rows.csv", bankDeposit: "136.00", bankAccount: "Checking" },
      verified: true,
      contains: ["$136.00", "2026-06-05", "| Payout | Checking | 136.00 |", "165.50", "6.00", "3.61", "| Fees on Refund rows | Marketplace fees |  | 1.95 |", "| Fees on Sale rows | Marketplace fees | 11.06 |  |", "| Refunds | Refunds | 30.00 |  |", "| Total |  | 177.06 | 177.06 |"]
    },
    {
      label: "A bank deposit that differs from the payout is not verified",
      args: { payoutRows: "fixture:ecommerce/payout-rows.csv", bankDeposit: "130.00", bankAccount: "Checking" },
      verified: false,
      failedCheck: "deposit-match"
    }
  ]
};
var ORDER_COLUMNS = { roles: EC_ORDER_ROLES, labels: EC_ORDER_LABELS, required: ["orderId", "state", "tax"], guess: (rows, at) => ecGuessOrderColumns(rows, at) };
var salesTaxByState = {
  name: "sales_tax_collected_by_state",
  page: "ecommerce/sales-tax-by-state",
  section: "ecommerce",
  kind: "tool",
  title: "Sales tax collected by ship-to state from an order export",
  description: "Totals an order export (.csv or .xlsx, from a store or marketplace such as Shopify) by ship-to state: orders, taxable amount and tax collected for each state, with the rows of one order added together so each order is counted once. Orders with no state, with text that is not a US state or territory, or with rows naming different states are listed separately, never dropped. Checks that every order is counted exactly once, that each order sits under exactly one state or in the separate list, and that the states plus the separate list equal the file's totals, by count and to the cent, added a second way; a row that cannot be read is listed. Use it when someone wants the sales tax collected in each state, or orders per state, from their store's order download. Not for tax rates, economic nexus thresholds, filing rules or what is owed anywhere: it reports only what the export says was collected. Mathproven is not affiliated with Shopify or any other marketplace.",
  question: "How much sales tax did my shop collect in each state? Here is my order export.",
  inputs: [
    {
      name: "orders",
      kind: "file",
      label: "Order export",
      description: "A .csv or .xlsx file (a path, or the CSV text) with one row per order or per item: order id, ship-to state (two-letter code or full name) and tax collected are needed; a taxable amount column is used when present. Rows with the same order id are one order. In a workbook with a sheet named Orders, that sheet is read.",
      required: true
    },
    columnsInput("Order export", ORDER_COLUMNS)
  ],
  limits: "site",
  notAdvice: "Mathproven shows what the export says was collected; it holds no tax rates, thresholds or filing rules, and it does not say what is owed or due anywhere.",
  run({ files, values }) {
    const file = preferSheet(oneFile(files, "orders"), EC_TEMPLATE_ORDERS_SHEET);
    const mapping = mapColumns(file, ORDER_COLUMNS, values.columns, "Order export");
    const read = ecReadOrderRows(file.rows, mapping);
    const s = ecSalesTaxSummary({ rows: read.rows, problems: read.problems });
    const t = ecSalesTaxTables(s);
    const states = s.states.map((x) => `${x.name}: ${x.orders} order(s), ${usd4(x.taxable)} taxable, ${usd4(x.tax)} tax collected`).join("; ");
    const notes = [
      mapping.columns.taxable < 0 ? "No taxable amount column was found, so taxable amounts show as zero." : "",
      read.ignoredRows ? `${read.ignoredRows} row(s) with no order id and no amounts were left out (titles or notes).` : "",
      s.repeatedOrderIds.length ? `${s.repeatedOrderIds.length} order id(s) appear on more than one row; their rows were added together and each order is counted once.` : ""
    ].filter(Boolean);
    return {
      summary: `${s.orders.length} order(s) on ${read.rows.length} row(s). ${states || "No order has a recognizable state"}. The ${s.states.length} state(s) total ${s.statesTotal.orders} order(s), ${usd4(s.statesTotal.taxable)} taxable and ${usd4(s.statesTotal.tax)} tax collected. Listed separately (missing or unknown state): ${s.unknown.length} order(s)${s.unknown.length ? ` (${s.unknown.map((o) => o.orderId).join(", ")})` : ""}, ${usd4(s.unknownTotal.taxable)} taxable, ${usd4(s.unknownTotal.tax)} tax collected. Grand total: ${s.grandTotal.orders} order(s), ${usd4(s.grandTotal.taxable)} taxable, ${usd4(s.grandTotal.tax)} tax collected.${notes.length ? ` ${notes.join(" ")}` : ""}`,
      tables: [
        { name: "By state", rows: t.states },
        { name: "Missing or unknown state", rows: t.unknown }
      ],
      checks: s.checks
    };
  },
  examples: [
    {
      label: "The page's worked example: eight rows, seven orders, one with no state and one shipped to ON",
      args: { orders: "fixture:ecommerce/orders.csv" },
      verified: true,
      contains: ["California: 2 order(s), $80.00 taxable, $6.61 tax collected", "New York: 1 order(s), $25.00 taxable, $2.22", "Texas: 2 order(s), $35.00 taxable, $2.89", "$140.00", "$11.72", "A-1004, A-1005", "$55.00", "Grand total: 7 order(s), $195.00 taxable, $11.72 tax collected"]
    },
    {
      label: "A row whose tax cannot be read is not verified",
      args: { orders: "Order ID,Ship State,Subtotal,Tax Collected\nA-1,CA,10.00,0.83\nA-2,TX,20.00,1.6S\n" },
      verified: false,
      failedCheck: "rows-read"
    }
  ]
};
var PRODUCT_ROLES = [...EC_PRODUCT_SALES_ROLES, "unitPrice"];
var PRODUCT_COLUMNS = {
  roles: PRODUCT_ROLES,
  labels: { ...EC_PRODUCT_SALES_LABELS, unitPrice: "Unit price" },
  required: [],
  guess: (rows, at) => {
    const m = ecGuessProductSalesColumns(rows, at);
    return { headerRow: m.headerRow, columns: { ...m.columns, unitPrice: m.unitPrice ?? -1 } };
  }
};
var salesByProduct = {
  name: "sales_by_product_from_orders_export",
  page: "ecommerce/sales-by-product",
  section: "ecommerce",
  kind: "tool",
  title: "Sales by product from an orders export",
  description: "Groups an orders export with one row per item sold (.csv or .xlsx, from a store or marketplace such " +
    "as Shopify) by product, by SKU or else by item name: rows, orders, units, sales, reversals (negative " +
    "item totals), net and each product's share of net. Rows that name no product get their own line, and " +
    "the file's own total line is left out and counted. A date range and a total from the seller's own records " +
    "can be given. Checks that every row is under exactly one product, that each product's figures re-add " +
    "from its rows, that the products add up to the totals a second way, that each share multiplies back, " +
    "and that a typed total matches; a row that cannot be read is listed. Use it when someone asks how much " +
    "each product or SKU sold, in units or dollars, from their store's order download. Not for an export " +
    "with one row per order and no item columns, and not for saying which products to keep or what to charge. " +
    "Mathproven is not affiliated with Shopify or any other marketplace.",
  question: "Which products sold the most last month, in units and dollars? Here is my orders export.",
  inputs: [
    {
      name: "orders",
      kind: "file",
      label: "Orders export",
      description: "A .csv or .xlsx file (a path, or the CSV text) with one row per item sold: the item total and at least one of item name and SKU are needed; quantity, order id and order date are used when present (with no quantity every row is 1 unit). A unit price with a quantity stands in when there is no item total. In a workbook with a sheet named Orders, that sheet is read.",
      required: true
    },
    { name: "from", kind: "date", label: "First day", description: "Optional. Only rows with an order date on or after this day (YYYY-MM-DD) are used; the rest are listed as left out. Every row then needs an order date that can be read.", required: false },
    { name: "to", kind: "date", label: "Last day", description: "Optional. Only rows with an order date on or before this day (YYYY-MM-DD) are used; the rest are listed as left out. Every row then needs an order date that can be read.", required: false },
    { name: "typedTotal", kind: "amount", label: "Total net sales from your own records", description: "Optional. A total net sales figure from the seller's own records, compared with the total of the rows used.", required: false },
    { name: "dateOrder", kind: "choice", label: "Dates like 03/04/2026", choices: ["month first", "day first"], description: 'Optional, used only with a date range. How a date written with numbers only, such as 03/04/2026, is read: "month first" (March 4, the default) or "day first" (3 April).', required: false },
    {
      ...columnsInput("Orders export", PRODUCT_COLUMNS),
      description: 'Optional. Only when a column is not found from the header words: name it as "<column> = <header in the file>", separated by commas, for example "Item total = Line total". Needed: Item total (or Unit price with Quantity, when the file writes no total for each item), and at least one of Item name and SKU. Used when present: Quantity, Order id or number, Order date.'
    }
  ],
  limits: "site",
  // The total typed from the seller's own records against total net sales: the page still shows the products beside it.
  comparisonChecks: ["ec-ps-typed-total"],
  notAdvice: "Mathproven groups the rows of the export, adds them up and checks the arithmetic; it does not say what any figure means for a business.",
  run({ files, values }) {
    const file = preferSheet(oneFile(files, "orders"), EC_TEMPLATE_ORDERS_SHEET);
    const mapped = mapColumns(file, PRODUCT_COLUMNS, values.columns, "Orders export");
    const { unitPrice, ...columns } = mapped.columns;
    const mapping = { headerRow: mapped.headerRow, columns, dateOrder: values.dateOrder === "day first" ? "dmy" : "mdy", ...unitPrice >= 0 ? { unitPrice } : {} };
    const from = values.from;
    const to = values.to;
    const typed = values.typedTotal;
    const ranged = from !== void 0 || to !== void 0;
    const read = ecReadProductSalesRows(file.rows, mapping, { datesNeeded: ranged });
    const input = { rows: read.rows, hasOrderIds: read.hasOrderIds, ...from !== void 0 ? { from } : {}, ...to !== void 0 ? { to } : {}, ...typed !== void 0 ? { typedTotalNet: typed } : {} };
    const result = ecProductSales(input);
    const skipped = [...read.skipped, ...result.outsideRange.map((rowNumber) => ({ rowNumber, reason: "dated outside the date range" }))].sort((a, b) => a.rowNumber - b.rowNumber);
    const checks = [...result.checks, ...ecVerifyProductSales(input, result), ...sheetRowChecks(read.problems, skipped)];
    const tables = ecProductSalesTables(read.rows, result);
    const t = result.total;
    const notes = [
      read.hasQuantity ? "" : "No quantity column was found, so every row counts as 1 unit.",
      read.fromUnitPrice ? "No item total column was found, so each item total is its unit price times its quantity, before anything taken off a whole order." : "",
      read.hasOrderIds ? "An order with items from two products is counted under each of them and once in the total, so the orders column does not add up to the total." : "No order id column was found, so orders are not counted and the orders column is blank.",
      ranged ? `Only rows dated ${from !== void 0 ? `from ${from}` : "up"} ${to !== void 0 ? `to ${to}` : "onward"} are used; ${result.outsideRange.length} row(s) dated outside the range were left out.` : "",
      t.net > 0 ? "Each share is rounded to a hundredth of a percent on its own, half away from zero, so the shares can add up to a little more or less than 100.00." : "Total net is zero or less, so no share of net is shown."
    ].filter(Boolean);
    return {
      summary: `${result.products.length} product(s) from ${t.rows} row(s) used: ${t.orders === null ? "orders not counted" : `${t.orders} order(s)`}, ${t.units} unit(s), sales ${usd4(t.sales)}, reversals ${usd4(t.reversals)}, net sales ${usd4(t.net)}. ${result.noProduct.rows} row(s) name no product (net ${usd4(result.noProduct.net)}). ${skipped.length} row(s) left out on purpose (the file's own total line, rows with nothing in the item total column, rows outside the date range). ${notes.join(" ")}`,
      tables: [
        { name: "By product", rows: tables.products },
        { name: "No product named", rows: tables.noProduct }
      ],
      checks
    };
  },
  examples: [
    {
      label: "The page's worked example: nine item rows and the file's own total line, September 2026",
      args: { orders: "fixture:ecommerce/product-sales-items.csv" },
      verified: true,
      contains: ["| BM-01 | Blue mug | 4 | 3 | 6 | 168.00 | -24.00 | 144.00 | 51.15 |", "| RB-02 | Red bowl | 2 | 2 | 3 | 97.50 | 0.00 | 97.50 | 34.64 |", "|  | Tea towel | 2 | 2 | 4 | 36.00 | 0.00 | 36.00 | 12.79 |", "|  | No product named | 1 | 1 | 1 | 4.00 | 0.00 | 4.00 | 1.42 |", "|  | Total | 9 | 7 | 14 | 305.50 | -24.00 | 281.50 |  |", "net sales $281.50"]
    },
    {
      label: "A row whose quantity is not a whole number is not verified",
      args: { orders: "Order,Item,SKU,Qty,Line total\nA-1,Blue mug,BM-01,2,48.00\nA-2,Red bowl,RB-02,two,32.50\n" },
      verified: false,
      failedCheck: "rows-read"
    }
  ]
};
var TEMPLATE_ROWS = {
  Ledger: "One per money row of the payment account, under the header row",
  Orders: "One per item sold, under the header row",
  Log: "Shop name and year filled in",
  Instructions: "What each sheet and column holds"
};
var sellerTemplate = {
  name: "online_seller_bookkeeping_template",
  page: "ecommerce/seller-bookkeeping-template",
  section: "ecommerce",
  kind: "template",
  title: "Online seller bookkeeping workbook (Excel template)",
  description: "Builds a blank Excel bookkeeping workbook for an online shop: a Ledger sheet (Date, Type, Description, Amount, Fees, Net) for the payment account's money rows, an Orders sheet with one row per item sold (order id, date, item, SKU, quantity, item total, ship-to state, taxable amount, tax collected), a Log sheet with the shop name and year, and an Instructions sheet saying what each column holds. Values only, no formulas. Before it is saved, the workbook is read back and checked: its sheet names, header rows and row counts, the shop name and year, and that both sheets are found and read the way the section's monthly books and sales tax by state tools read them. Use it when someone asks for a spreadsheet template to keep their shop's sales, fees, payouts and orders in. Not for adding anything up: the workbook holds no formulas, tax rates or thresholds. Mathproven is not affiliated with any marketplace.",
  question: "Can you make me a bookkeeping spreadsheet for my online shop?",
  inputs: [
    { name: "shop", kind: "text", label: "Shop name", description: "Optional. The shop the workbook is kept for, written on its Log sheet and in the file name (120 characters or fewer).", required: false },
    { name: "year", kind: "year", label: "Year", description: "Optional. The calendar year the workbook covers, four digits from 2000 to 2099, written on its Log sheet and in the file name.", required: false }
  ],
  limits: "free",
  notAdvice: "Mathproven builds a layout to fill in, with values only and no formulas; it holds no tax rates, thresholds or filing dates, and it does not say what a seller has to record or keep.",
  run({ values }) {
    const options = { shop: values.shop ?? "", year: values.year === void 0 ? "" : String(values.year), siteUrl: SITE_URL };
    const sheets = ecSellerTemplateSheets(options);
    const bytes = writeXlsx(sheets);
    const checks = ecVerifySellerTemplate(options, bytes);
    const slug = options.shop.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
    const suggestedName = `${["seller-books", slug, options.year.trim()].filter(Boolean).join("-")}.xlsx`;
    const rows = sheets.map((s) => [s.name, (s.rows[0] ?? []).map((c) => String(c ?? "")).join(", "), TEMPLATE_ROWS[s.name] ?? String(s.rows.length - 1)]);
    const logged = (label) => String(sheets.find((s) => s.name === "Log")?.rows.find((r) => r[0] === label)?.[1] ?? "");
    const shop = logged("Kept for");
    const year = logged("Year");
    return {
      summary: `A seller bookkeeping workbook, ${suggestedName}, with ${sheets.length} sheets: ${sheets.map((s) => s.name).join(", ")}. The Log sheet carries ${shop ? shop : "no shop name"} and ${year ? year : "no year"}. The Ledger and Orders sheets each have a header row and nothing under it.`,
      tables: [{ name: "Sheets", rows: [["Sheet", "Columns", "Rows to fill in"], ...rows] }],
      checks,
      file: { suggestedName, bytes }
    };
  },
  examples: [
    {
      label: "The page's worked example: Larkspur Paper Goods, 2026",
      args: { shop: "Larkspur Paper Goods", year: "2026" },
      verified: true,
      contains: ["seller-books-larkspur-paper-goods-2026.xlsx", "| Ledger | Date, Type, Description, Amount, Fees, Net |", "| Orders | Order ID, Order date, Item, SKU, Quantity, Item total, Ship-to state, Taxable amount, Tax collected, Notes |", "| Log | Item, Value |", "| Instructions | Sheet, Column, What it holds |", "Larkspur Paper Goods and 2026"]
    }
  ]
};
function feeLines(text2) {
  if (text2 === void 0 || text2.trim() === "") return [];
  const items = [];
  const t = text2.trim();
  const asText = (v) => typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
  if (t.startsWith("[")) {
    let parsed;
    try {
      parsed = JSON.parse(t);
    } catch {
      throw new AgentInputError('"fees" starts with "[" but is not a JSON list.');
    }
    if (!Array.isArray(parsed)) throw new AgentInputError('"fees" must be a JSON list of {"name", "percent", "fixed"}.');
    parsed.forEach((x, i) => {
      if (typeof x !== "object" || x === null) throw new AgentInputError(`Fee line ${i + 1} of "fees" must be {"name", "percent", "fixed"}.`);
      const o = x;
      items.push({ name: asText(o.name), percent: asText(o.percent), fixed: asText(o.fixed) });
    });
  } else {
    for (const line of t.split(/\r?\n/)) {
      if (line.trim() === "") continue;
      const parts = line.split(/[|\t;]/).map((p) => p.trim());
      if (parts.length > 3) throw new AgentInputError(`Each line of "fees" is "<name> | <percent> | <fixed amount>", with either figure left blank: "${line.trim()}".`);
      items.push({ name: parts[0] ?? "", percent: parts[1] ?? "", fixed: parts[2] ?? "" });
    }
  }
  const out = [];
  for (const x of items) {
    const name = x.name.trim();
    const percent2 = x.percent.trim().replace(/%$/, "").trim();
    const fixed = x.fixed.trim();
    if (name === "" && percent2 === "" && fixed === "") continue;
    const what = name || "a fee line";
    let rateBp = 0;
    if (percent2 !== "") {
      try {
        rateBp = percentToBasisPoints(percent2);
      } catch {
        throw new AgentInputError(`The percent for "${what}" must be a number from 0 to 100 with up to two decimal places: "${x.percent.trim()}".`);
      }
      if (rateBp > 1e4) throw new AgentInputError(`The percent for "${what}" must be from 0 to 100: "${x.percent.trim()}".`);
    }
    let fixedCents = 0;
    if (fixed !== "") {
      try {
        fixedCents = parseAmount(fixed);
      } catch {
        throw new AgentInputError(`The fixed amount for "${what}" is not an amount in dollars and cents: "${fixed}".`);
      }
    }
    out.push({ name, rateBp, fixed: fixedCents });
  }
  return out;
}
var profitCalc = {
  name: "online_seller_profit_calculator",
  page: "ecommerce/seller-profit-calculator",
  section: "ecommerce",
  kind: "tool",
  title: "Profit, margin and break-even price on one item sold online",
  description: "Works out the profit on one item sold online at fee rates the person gives: each fee in dollars (a percent of the selling price plus shipping charged, a fixed amount per sale, or both), total fees, total costs, profit per sale, profit as a percent of the sale amount (margin) and of total costs, the break-even selling price, and totals for a number of units. It holds no fee rates of any marketplace or payment company. Checks each fee's rounding to the cent by multiplying back, re-adds every total a second way, and proves the break-even price by trying every lower price; costs above the sale amount are a warning. Use it when someone asks what they make on a sale after fees and costs, their margin on an item, or the lowest price that covers their costs. Not for looking up a marketplace's current fees, not for sales tax or income tax, and not for saying what price to charge. Mathproven is not affiliated with any marketplace or payment company.",
  question: "If I sell a candle for $28 plus $6.50 shipping, what is my profit after fees and costs, and what is my break-even price?",
  inputs: [
    { name: "price", kind: "amount", label: "Selling price", description: "The selling price of one item, in dollars.", required: true },
    { name: "shippingCharged", kind: "amount", label: "Shipping charged to the buyer", description: "Optional. Shipping charged to the buyer for the item. Blank counts as zero.", required: false },
    { name: "itemCost", kind: "amount", label: "Cost of the item", description: "Optional. What the item costs to buy or make. Blank counts as zero.", required: false },
    { name: "shippingCost", kind: "amount", label: "Cost to ship it", description: "Optional. What it costs the seller to ship the item. Blank counts as zero.", required: false },
    { name: "otherCost", kind: "amount", label: "Other cost per sale", description: "Optional. Any other cost per sale, such as packaging. Blank counts as zero.", required: false },
    { name: "advertising", kind: "amount", label: "Advertising cost per sale", description: "Optional. Advertising cost per sale, added to total costs.", required: false },
    {
      name: "fees",
      kind: "text",
      label: "Fee lines",
      description: 'Optional. One fee per line as "<name> | <percent> | <fixed amount per sale>", either figure left blank, at the rates the seller gives (none are built in), for example "Selling fee | 7.45 |" and "Listing fee | | 0.12". The percent is taken of the selling price plus shipping charged. A JSON list of {"name", "percent", "fixed"} also works. Up to 30 lines.',
      required: false
    },
    { name: "units", kind: "number", label: "Units sold", description: "Optional. A number of units sold, a whole number of 1 or more: the sale amount, fees, costs and profit for that many sales are added.", required: false }
  ],
  limits: "site",
  notAdvice: "Mathproven multiplies, adds, subtracts and checks at the rates given; it holds no fee rates and does not say what price to charge.",
  run({ values }) {
    const amount2 = (name) => values[name] ?? 0;
    let units;
    const unitsText = values.units;
    if (unitsText !== void 0) {
      if (!/^\d{1,9}$/.test(unitsText) || Number(unitsText) < 1) throw new AgentInputError('"units" (Units sold) must be a whole number, 1 or more.');
      units = Number(unitsText);
    }
    const advertising = values.advertising;
    const input = {
      price: values.price,
      shippingCharged: amount2("shippingCharged"),
      itemCost: amount2("itemCost"),
      shippingCost: amount2("shippingCost"),
      otherCost: amount2("otherCost"),
      fees: feeLines(values.fees),
      ...advertising !== void 0 ? { advertising } : {},
      ...units !== void 0 ? { units } : {}
    };
    const r = ecProfitCalc(input);
    const t = ecProfitCalcTables(r);
    const u = r.unitTotals;
    const forUnits = r.units !== null && u !== null ? ` ${ecProfitUnitsHeader(r.units)}: sale amount ${usd4(u.saleAmount)}, total fees ${usd4(u.totalFees)}, total costs ${usd4(u.totalCosts)}, profit ${usd4(u.profit)}.` : "";
    const fees = r.fees.map((f) => `${f.name} ${usd4(f.fee)}`).join(", ");
    return {
      summary: `Sale amount ${usd4(r.saleAmount)} (selling price ${usd4(r.price)} plus shipping charged ${usd4(r.shippingCharged)}). Fees: ${fees || "none"}; total fees ${usd4(r.totalFees)}. Total costs ${usd4(r.totalCosts)}. Profit per sale ${usd4(r.profit)}, ${ecProfitPercentText(r.marginOnSaleBp) || "blank (the sale amount is zero)"} of the sale amount (margin) and ${ecProfitPercentText(r.marginOnCostsBp) || "blank (total costs are zero)"} of total costs. Break-even price: ${r.breakEvenPrice === null ? "not shown" : usd4(r.breakEvenPrice)}.${forUnits} ${ecProfitCalcNotes(r).join(" ")}`,
      tables: [
        { name: "Profit", rows: t.summary },
        { name: "Fees", rows: t.fees }
      ],
      checks: r.checks
    };
  },
  examples: [
    {
      label: "The page's worked example: a $28.00 candle with $6.50 shipping, three made-up fee lines, 40 units",
      args: {
        price: "28.00",
        shippingCharged: "6.50",
        itemCost: "9.40",
        shippingCost: "7.85",
        otherCost: "1.10",
        advertising: "1.25",
        fees: "Selling fee | 7.45 |\nPayment processing fee | 1.85 | 0.17\nListing fee | | 0.12",
        units: "40"
      },
      verified: true,
      contains: ["Sale amount $34.50", "Selling fee $2.57", "Payment processing fee $0.81", "Listing fee $0.12", "total fees $3.50", "Total costs $23.10", "Profit per sale $11.40", "33.04%", "49.35%", "Break-even price: $15.43", "sale amount $1,380.00, total fees $140.00, total costs $924.00, profit $456.00", "At $15.43 the profit per sale is $0.00"]
    }
  ]
};
var PAYOUT_BANK_COLUMNS = { roles: BK_STATEMENT_ROLES, labels: BK_ROLE_LABELS, required: ["date"], guess: (rows, at) => bkGuessStatementColumns(rows, at) };
function payoutBankMapping(file, values) {
  const named = values.bankColumns;
  const negative = values.bankMoneyIn === "negative";
  const dayFirst = values.dateOrder === "day first";
  const recognised = bkRecognizeLayout(file.rows) !== null;
  if ((named === void 0 || named.trim() === "") && !negative && !(dayFirst && !recognised)) return void 0;
  const mapped = mapColumns(file, PAYOUT_BANK_COLUMNS, named, "Bank export");
  const guess = bkGuessStatementColumns(file.rows, mapped.headerRow);
  return { ...guess, headerRow: mapped.headerRow, columns: mapped.columns, dateOrder: values.dateOrder === void 0 ? guess.dateOrder : dayFirst ? "dmy" : "mdy", flipSigns: negative };
}
var PAYOUT_BANK_ISSUERS = [...new Set(BK_LAYOUTS.map((l) => l.issuer))];
var PAYOUT_NOT_AFFILIATED = `Mathproven is not affiliated with Stripe, ${PAYOUT_BANK_ISSUERS.join(", ")} or any other bank.`;
var PAYOUT_CARD_ONLY = BK_LAYOUTS.filter((l) => !l.kinds.includes("bank")).map((l) => l.name);
var PAYOUT_SHARED_CARD = BK_LAYOUTS.filter((l) => l.kind === "card" && l.kinds.includes("bank")).map((l) => l.name);
var stripePayoutsToBank = {
  name: "stripe_payouts_matched_to_bank_deposits",
  page: "ecommerce/stripe-payouts-to-bank",
  section: "ecommerce",
  kind: "tool",
  title: "Stripe payouts matched to bank deposits",
  description: `Reads Stripe's itemized payout reconciliation report (.csv or .xlsx) and the export of the bank account the payouts go into. Groups the report by automatic_payout_id, adds each payout's charges, refunds, disputes, fees and other rows to its net, checked against its gross, fee and net cells, then matches each payout to one bank row of that amount dated on its payout date (automatic_payout_effective_at) or up to 3 days after (or as many as given). Lists matched payouts, payouts not found with the reason, and money in that is not a payout; nothing is matched twice, and each match is read again from its bank line. Use it when someone asks whether their Stripe payouts reached the bank, or which bank deposit has the amount and date of each payout (descriptions are not compared). Not for card statements or a month's books. ${PAYOUT_NOT_AFFILIATED}`,
  question: "Did every payout in my Stripe payout reconciliation report reach my bank account?",
  inputs: [
    {
      name: "payoutReport",
      kind: "file",
      label: "Payout reconciliation report",
      description: "Stripe's itemized payout reconciliation report: a .csv or .xlsx file (a path, or the CSV text itself) with its header row. Each row needs a date, a reporting category (the row type), an amount, and the payout it was paid out in (automatic_payout_id, or a Payout ID column); automatic_payout_effective_at (or a Payout Date column) is each payout's date, and fee and net are used when present. A report with no payout id column is refused.",
      required: true
    },
    {
      name: "bankStatement",
      kind: "file",
      label: "Bank export",
      description: `The export of the bank account the payouts are paid into: a .csv or .xlsx file (a path, or the CSV text itself). A recognised bank layout is read with its own columns and sign rule; any other needs a header row with Date and Amount (or money out and money in columns), and Description when present. Money in is read as positive. Refused: a file in a layout used only for card accounts (${PAYOUT_CARD_ONLY.join(", ")}); a file in ${PAYOUT_SHARED_CARD.join(", ")}, which card and checking downloads share, unless "bankFileIsChecking" is true. A layout card accounts use too is read as checking with a warning when a row worded as a card payment reads as money in.`,
      required: true
    },
    { name: "windowDays", kind: "number", label: "Days a deposit may post after the payout date", description: `Optional. How many days after its payout date a bank row may be dated and still be its match, a whole number from 0 to ${EC_PAYOUT_BANK_MAX_DAYS}. Without it, 3.`, required: false },
    ...ledgerInputs("Payout report"),
    { ...columnsInput("Bank export", PAYOUT_BANK_COLUMNS, "bankColumns"), description: `${columnsInput("Bank export", PAYOUT_BANK_COLUMNS, "bankColumns").description} Without it, a recognised bank layout's own columns, or the guess from the header words.` },
    { name: "bankFileIsChecking", kind: "boolean", label: "The bank export is from a checking account", description: `Optional. true when the bank export is in ${PAYOUT_SHARED_CARD.join(", ")}, which card and checking downloads share, and is from a checking account: it is then read as checking. Without it such a file is refused as a card export.`, required: false },
    { name: "bankMoneyIn", kind: "choice", label: "Money in on the bank export is written as", description: 'Optional. "positive" (the default) or "negative" amounts, for a bank file with one amount column.', required: false, choices: ["positive", "negative"] }
  ],
  limits: "site",
  notAdvice: `Mathproven reads the two files given, adds up each payout and pairs amounts that match exactly within the days allowed; when more than one pairing is possible it says so and does not decide which is right. ${PAYOUT_NOT_AFFILIATED}`,
  run({ files, values }) {
    const report = oneFile(files, "payoutReport");
    const bank = oneFile(files, "bankStatement");
    let windowDays;
    if (values.windowDays !== void 0) {
      const s = String(values.windowDays);
      if (!/^\d+$/.test(s) || Number(s) > EC_PAYOUT_BANK_MAX_DAYS) throw new AgentInputError(`"windowDays" must be a whole number of days from 0 to ${EC_PAYOUT_BANK_MAX_DAYS}: "${s}".`);
      windowDays = Number(s);
    }
    const reportMapping = ledgerMapping(report, values, "Payout report");
    const bankMapping = payoutBankMapping(bank, values);
    const layout = bkRecognizeLayout(bank.rows);
    if (layout && ecPayoutSharedCardLayout(layout) && values.bankFileIsChecking !== true) {
      throw new AgentInputError(`The bank export is the ${layout.layout.name}, which ${layout.layout.issuer}'s card accounts use too, so it is read only when it is said to be from a checking account ("${ecPayoutCheckingChoice(layout)}"): give "bankFileIsChecking": true if it is. ${EC_PAYOUT_CARD_FILE_REFUSAL}`);
    }
    const r = ecPayoutsToBank({ reportRows: report.rows, reportMapping, bankRows: bank.rows, ...bankMapping ? { bankMapping } : {}, ...windowDays !== void 0 ? { windowDays } : {}, bankIsChecking: values.bankFileIsChecking === true });
    const t = ecPayoutsToBankTables(r);
    const tt = r.totals;
    const pair = (b) => `${b.count} (${usd4(b.total)})`;
    const notFound = r.unmatchedPayouts.slice(0, 5).map((u) => `${u.payout.payoutId}: ${u.reason}`).join("; ");
    return {
      summary: [
        `${r.report.recognised ? "Read as Stripe's itemized payout reconciliation report" : "Report columns matched from the header words"}: ${r.report.lines} row(s) in ${pair(tt.payouts)} payout(s).`,
        `Bank export: ${r.bank.line}`,
        `Matched within ${r.windowDays} day(s) after the payout date: ${pair(tt.matched)}; not found in the bank: ${pair(tt.unmatched)}${notFound ? ` (${notFound}${r.unmatchedPayouts.length > 5 ? "; ..." : ""})` : ""}.`,
        `Money in on the bank export: ${pair(r.bank.moneyIn)}, of which not matched to a payout: ${pair(tt.unmatchedDeposits)}.`,
        r.report.withoutPayout.rows ? `${r.report.withoutPayout.rows} report row(s) (${usd4(r.report.withoutPayout.net)}) carry no payout id and are in no payout.` : "",
        ...r.notes,
        ledgerChoices(report.rows, reportMapping)
      ].filter(Boolean).join(" "),
      tables: [
        { name: "Payouts", rows: t.payouts },
        { name: "Money in not matched to a payout", rows: t.unmatchedDeposits },
        { name: "Summary", rows: t.summary }
      ],
      checks: r.checks
    };
  },
  examples: [
    {
      label: "The page's worked example: three made-up payouts of June 2026 matched to a made-up checking export",
      args: { payoutReport: "fixture:ecommerce/stripe-payouts-report.csv", bankStatement: "fixture:ecommerce/stripe-payouts-bank.csv" },
      verified: true,
      contains: [
        "Read as Stripe's itemized payout reconciliation report: 8 row(s) in 3 ($451.76) payout(s).",
        "Matched within 3 day(s) after the payout date: 3 ($451.76); not found in the bank: 0 ($0.00).",
        "of which not matched to a payout: 1 ($500.00)",
        "| po_EX1001 | 2026-06-02 | 3 | 165.00 | -20.00 | 0.00 | -5.39 | 0.00 | 139.61 | 2 | 2026-06-02 | STRIPE TRANSFER | 139.61 | 0 | Matched |",
        "| po_EX1002 | 2026-06-03 | 3 | 290.00 | 0.00 | -45.00 | -24.01 | 0.00 | 220.99 | 4 | 2026-06-04 | STRIPE TRANSFER | 220.99 | 1 | Matched |",
        "| po_EX1003 | 2026-06-05 | 2 | 94.50 | 0.00 | 0.00 | -3.34 | 0.00 | 91.16 | 6 | 2026-06-08 | STRIPE TRANSFER | 91.16 | 3 | Matched |",
        "| Total |  | 8 | 549.50 | -20.00 | -45.00 | -32.74 | 0.00 | 451.76 |  |  |  | 451.76 |  | 3 of 3 payouts matched |"
      ]
    },
    {
      label: "A report row that cannot be read is not verified",
      args: {
        payoutReport: "automatic_payout_id,automatic_payout_effective_at,created,currency,gross,fee,net,reporting_category\npo_EX9,2026-06-02 00:00:00,2026-05-30 10:00:00,usd,12O.00,3.78,116.22,charge\npo_EX9,2026-06-02 00:00:00,2026-05-30 11:00:00,usd,45.00,1.61,43.39,charge\n",
        bankStatement: "fixture:ecommerce/stripe-payouts-bank.csv"
      },
      verified: false,
      failedCheck: "rows-read"
    }
  ]
};
var ECOMMERCE = [monthlyBooks, payoutJournal, salesTaxByState, salesByProduct, sellerTemplate, profitCalc, stripePayoutsToBank];
var ECOMMERCE_NOT_FOR_AGENTS = [];

export {
  ECOMMERCE,
  ECOMMERCE_NOT_FOR_AGENTS
};
