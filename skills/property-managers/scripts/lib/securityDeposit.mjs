// Mathproven agent tools 0.1.10. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  CheckList,
  assertCents,
  formatUSD,
  sum
} from "./money.mjs";

// packages/core/src/property/calendarDays.ts
var ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
function isLeapYear(year) {
  return year % 4 === 0 && year % 100 !== 0 || year % 400 === 0;
}
function daysInMonth(year, month) {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}
function parseCivilDate(iso, label = "date") {
  const m = ISO.exec(typeof iso === "string" ? iso.trim() : "");
  if (!m) throw new Error(`The ${label} must be a date written as YYYY-MM-DD.`);
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2200) throw new Error(`The ${label} has a year outside 1900 to 2200.`);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new Error(`The ${label} "${iso}" is not a real calendar date.`);
  }
  return { year, month, day };
}
function formatCivilDate(d) {
  return `${String(d.year).padStart(4, "0")}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
}
function civilDayNumber(d) {
  const y = d.month <= 2 ? d.year - 1 : d.year;
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const dayOfYear = Math.floor((153 * (d.month + (d.month > 2 ? -3 : 9)) + 2) / 5) + d.day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}
function calendarDaysBetween(fromIso, toIso) {
  return civilDayNumber(parseCivilDate(toIso, "end date")) - civilDayNumber(parseCivilDate(fromIso, "start date"));
}
function anniversary(iso, years) {
  if (!Number.isSafeInteger(years) || years < 0) throw new Error("Years must be a whole number, zero or more.");
  const d = parseCivilDate(iso);
  const year = d.year + years;
  return formatCivilDate({ year, month: d.month, day: Math.min(d.day, daysInMonth(year, d.month)) });
}

// packages/core/src/property/securityDeposit.ts
var DEPOSIT_DAY_COUNT = "actual days / 365";
var YEAR_DAYS = 365n;
var BP = 10000n;
var MAX_DEPOSIT_RATE_BP = 1e4;
function roundDiv(numerator, denominator) {
  const q = numerator / denominator;
  return 2n * (numerator % denominator) >= denominator ? q + 1n : q;
}
function toCents(value, label) {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < -BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(`The ${label} is too large to calculate.`);
  return assertCents(Number(value), label);
}
function simpleInterestCents(principal, rateBp, days) {
  return toCents(roundDiv(BigInt(principal) * BigInt(rateBp) * BigInt(days), YEAR_DAYS * BP), "interest");
}
function simpleInterestCentsSecondPath(principal, rateBp, days, yearDays = 365) {
  const year = BigInt(yearDays);
  const yearProduct = BigInt(principal) * BigInt(rateBp);
  const yearWholeCents = yearProduct / BP;
  const yearRemainder = yearProduct % BP;
  const d = BigInt(days);
  const spread = yearWholeCents * d;
  const wholeCents = spread / year;
  const carried = spread % year * BP + yearRemainder * d;
  return toCents(wholeCents + roundDiv(carried, year * BP), "interest");
}
function daysByCalendarWalk(fromIso, toIso) {
  const a = parseCivilDate(fromIso);
  const b = parseCivilDate(toIso);
  const dayOfYear = (y, m, d) => {
    let n = d;
    for (let month = 1; month < m; month++) n += daysInMonth(y, month);
    return n;
  };
  let total = dayOfYear(b.year, b.month, b.day) - dayOfYear(a.year, a.month, a.day);
  for (let y = a.year; y < b.year; y++) total += isLeapYear(y) ? 366 : 365;
  for (let y = b.year; y < a.year; y++) total -= isLeapYear(y) ? 366 : 365;
  return total;
}
function accrueSimple(principal, rateBp, from, to, days) {
  const interest = simpleInterestCents(principal, rateBp, days);
  const wholeBlocks = Math.floor(days / 365);
  return {
    interest,
    fullYears: wholeBlocks,
    remainingDays: days - wholeBlocks * 365,
    periods: days > 0 ? [{ label: `Simple interest, ${days} days`, from, to, days, base: principal, interest }] : []
  };
}
var OVERPAID = "An interest payment is larger than the deposit balance on its date. Check the payment amounts and dates.";
function accrueCompound(principal, rateBp, from, to, paid) {
  const rate = BigInt(rateBp);
  const dated = paid.filter((p) => p.date !== "" && p.date >= from && p.date < to).sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : 0);
  let balance = BigInt(principal);
  let nextPayment = 0;
  let total = 0n;
  const periods = [];
  const span = (label, start2, end, yearDays) => {
    let cursor = start2;
    let earned = 0n;
    const parts = [];
    for (; ; ) {
      while (nextPayment < dated.length && dated[nextPayment].date <= cursor) {
        balance -= BigInt(dated[nextPayment].amount);
        nextPayment++;
        if (balance < 0n) throw new Error(OVERPAID);
      }
      const cut = nextPayment < dated.length && dated[nextPayment].date < end ? dated[nextPayment].date : end;
      const days = calendarDaysBetween(cursor, cut);
      const interest = roundDiv(balance * rate * BigInt(days), yearDays * BP);
      if (days > 0) parts.push({ label, from: cursor, to: cut, days, base: toCents(balance, "balance"), interest: toCents(interest, "interest") });
      earned += interest;
      cursor = cut;
      if (cursor >= end) break;
    }
    parts.forEach((part, i) => periods.push(parts.length > 1 ? { ...part, label: `${label}, part ${i + 1}` } : part));
    return earned;
  };
  let years = 0;
  let start = from;
  for (; ; ) {
    const next = anniversary(from, years + 1);
    if (next > to) break;
    const interest = span(`Year ${years + 1}`, start, next, BigInt(calendarDaysBetween(start, next)));
    balance += interest;
    total += interest;
    start = next;
    years++;
  }
  const remainingDays = calendarDaysBetween(start, to);
  total += span(`Final ${remainingDays} days`, start, to, YEAR_DAYS);
  return { interest: toCents(total, "interest"), fullYears: years, remainingDays, periods };
}
function compoundSecondPath(principal, rateBp, from, to, paid) {
  const a = parseCivilDate(from);
  const b = parseCivilDate(to);
  let years = b.year - a.year;
  const anniversaryDay = Math.min(a.day, daysInMonth(b.year, a.month));
  if (b.month < a.month || b.month === a.month && b.day < anniversaryDay) years--;
  if (years < 0) years = 0;
  const firstDay = civilDayNumber(a);
  const lastDay = civilDayNumber(b);
  const bounds = [firstDay];
  for (let i = 1; i <= years; i++) bounds.push(civilDayNumber({ year: a.year + i, month: a.month, day: Math.min(a.day, daysInMonth(a.year + i, a.month)) }));
  bounds.push(lastDay);
  const events = paid.filter((x) => x.date !== "").map((x) => ({ day: civilDayNumber(parseCivilDate(x.date)), amount: x.amount })).filter((e2) => e2.day >= firstDay && e2.day < lastDay).sort((x, y) => x.day - y.day);
  let balance = principal;
  let total = 0;
  let e = 0;
  for (let k = 0; k <= years; k++) {
    const spanStart = bounds[k];
    const spanEnd = bounds[k + 1];
    const yearDays = k < years ? spanEnd - spanStart : 365;
    let cursor = spanStart;
    let earned = 0;
    for (; ; ) {
      while (e < events.length && events[e].day <= cursor) {
        balance = assertCents(balance - events[e].amount, "balance");
        e++;
        if (balance < 0) throw new Error(OVERPAID);
      }
      const cut = e < events.length && events[e].day < spanEnd ? events[e].day : spanEnd;
      earned = assertCents(earned + simpleInterestCentsSecondPath(balance, rateBp, cut - cursor, yearDays), "interest");
      cursor = cut;
      if (cursor >= spanEnd) break;
    }
    total = assertCents(total + earned, "interest");
    if (k < years) balance = assertCents(balance + earned, "balance");
  }
  return { interest: total, fullYears: years };
}
function validateDepositInput(input) {
  assertCents(input.deposit, "deposit");
  if (input.deposit <= 0) throw new Error("Enter the deposit amount as a number above zero.");
  if (!Number.isSafeInteger(input.rateBp) || input.rateBp < 0 || input.rateBp > MAX_DEPOSIT_RATE_BP) {
    throw new Error("The annual interest rate must be between 0% and 100%, with at most two decimal places.");
  }
  if (input.method !== "simple" && input.method !== "compound-annual") throw new Error("Choose simple interest or interest compounded annually.");
  parseCivilDate(input.receivedOn, "date received");
  parseCivilDate(input.moveOutOn, "move-out date");
  for (const p of input.interestPaid ?? []) {
    assertCents(p.amount, "interest already paid");
    if (p.date) parseCivilDate(p.date, "interest payment date");
  }
  for (const d of input.deductions) assertCents(d.amount, `deduction "${d.description}"`);
  if (input.statedInterest !== void 0) assertCents(input.statedInterest, "stated interest");
  if (input.statedBalance !== void 0) assertCents(input.statedBalance, "stated balance");
}
function computeSecurityDeposit(input) {
  validateDepositInput(input);
  const paid = input.interestPaid ?? [];
  const rawDays = calendarDaysBetween(input.receivedOn, input.moveOutOn);
  const ordered = rawDays > 0;
  const days = ordered ? rawDays : 0;
  const to = ordered ? input.moveOutOn : input.receivedOn;
  const accrual = input.method === "simple" ? accrueSimple(input.deposit, input.rateBp, input.receivedOn, to, days) : accrueCompound(input.deposit, input.rateBp, input.receivedOn, to, paid);
  const interestEarned = accrual.interest;
  const interestPaid = sum(paid.map((p) => p.amount));
  const deductionsTotal = sum(input.deductions.map((d) => d.amount));
  const balance = assertCents(input.deposit + interestEarned - interestPaid - deductionsTotal, "balance");
  const refund = balance > 0 ? balance : 0;
  const tenantOwes = balance < 0 ? -balance : 0;
  const result = { input, days, fullYears: accrual.fullYears, remainingDays: accrual.remainingDays, periods: accrual.periods, interestEarned, interestPaid, deductionsTotal, balance, refund, tenantOwes };
  return { ...result, checks: verifySecurityDeposit(result) };
}
function verifySecurityDeposit(r) {
  const input = r.input;
  validateDepositInput(input);
  const paid = input.interestPaid ?? [];
  const walked = daysByCalendarWalk(input.receivedOn, input.moveOutOn);
  const ordered = walked > 0;
  const days = ordered ? walked : 0;
  const to = ordered ? input.moveOutOn : input.receivedOn;
  const second = input.method === "simple" ? { interest: simpleInterestCentsSecondPath(input.deposit, input.rateBp, days), fullYears: null } : compoundSecondPath(input.deposit, input.rateBp, input.receivedOn, to, paid);
  const checks = new CheckList();
  checks.that("dates-order", "Move-out date is after the date the deposit was received", ordered, `Received ${input.receivedOn}, move-out ${input.moveOutOn}; no interest is figured until the dates are in order`);
  checks.equal("days-recounted", `Days held, counted two ways (${DEPOSIT_DAY_COUNT})`, r.days, days);
  checks.equal("periods-cover-days", "Interest periods cover every day held, with no gap or overlap", r.days, r.periods.reduce((a, p) => a + p.days, 0));
  const interestOk = checks.cents(
    "interest-recomputed",
    input.method === "simple" ? "Interest recomputed in a different order of operations matches" : "Compound interest recomputed by a second, independent pass matches",
    r.interestEarned,
    second.interest
  );
  if (!interestOk) {
    checks.that("interest-difference", "The two interest calculations agree", false, "The first figure (the single-division or year-by-year pass) is the one shown; a difference means the result cannot be relied on");
  }
  if (second.fullYears !== null) checks.equal("years-recounted", "Anniversaries counted two ways", r.fullYears, second.fullYears);
  checks.cents("periods-total", "Interest by period adds up to interest earned", r.interestEarned, sum(r.periods.map((p) => p.interest)));
  const negativeDeductions = input.deductions.filter((d) => d.amount < 0);
  checks.that("no-negative-deductions", "No deduction is negative", negativeDeductions.length === 0, `${negativeDeductions.length} deduction(s) below zero: ${negativeDeductions.map((d) => d.description || "unnamed").join(", ")}`);
  const negativePaid = paid.filter((p) => p.amount < 0);
  checks.that("no-negative-interest-paid", "No interest payment is negative", negativePaid.length === 0, `${negativePaid.length} interest payment(s) below zero`);
  let pass = BigInt(input.deposit) + BigInt(second.interest);
  let deductions = 0n;
  let paidOut = 0n;
  for (let i = input.deductions.length - 1; i >= 0; i--) deductions += BigInt(input.deductions[i].amount);
  for (let i = paid.length - 1; i >= 0; i--) paidOut += BigInt(paid[i].amount);
  pass -= deductions + paidOut;
  const balanceLabel = "Deposit + interest earned - interest already paid - deductions = balance (second pass)";
  if (BigInt(r.deductionsTotal) !== deductions || BigInt(r.interestPaid) !== paidOut) {
    checks.that("balance", balanceLabel, false, `The totals shown (interest already paid ${formatUSD(r.interestPaid)}, deductions ${formatUSD(r.deductionsTotal)}) do not match their lines`);
  } else {
    checks.cents("balance", balanceLabel, r.balance, toCents(pass, "balance"));
  }
  const split = r.refund >= 0 && r.tenantOwes >= 0 && (r.refund === 0 || r.tenantOwes === 0);
  if (split) checks.cents("refund-or-owed", "Amount to return minus balance the tenant owes equals the balance", r.balance, r.refund - r.tenantOwes);
  else checks.that("refund-or-owed", "Amount to return minus balance the tenant owes equals the balance", false, "Only one of the two can be above zero, and neither can be negative");
  if (input.statedInterest !== void 0) checks.cents("stated-interest", "Interest on the existing statement matches the calculated interest", r.interestEarned, input.statedInterest);
  if (input.statedBalance !== void 0) checks.cents("stated-balance", "Balance on the existing statement matches the calculated balance", r.balance, input.statedBalance);
  const compound = input.method === "compound-annual";
  const outside = paid.filter((p) => p.date && (p.date < input.receivedOn || p.date > input.moveOutOn));
  checks.that(
    "interest-paid-dates",
    "Interest payments are dated within the tenancy",
    outside.length === 0,
    `${outside.length} payment(s) dated outside ${input.receivedOn} to ${input.moveOutOn}${compound ? "; they were not taken out of the compounding balance" : ""}`,
    "warning"
  );
  if (compound) {
    const undated = paid.filter((p) => !p.date && p.amount !== 0);
    checks.that(
      "interest-paid-undated",
      "Every interest payment has a date, so it can be taken out of the compounding balance from that date",
      undated.length === 0,
      `${undated.length} payment(s) have no date and were not taken out of the compounding balance, so the interest shown is higher than it would be with the dates entered`,
      "warning"
    );
  }
  checks.that("interest-paid-within-earned", "Interest already paid does not exceed interest earned", r.interestPaid <= r.interestEarned, `Paid ${formatUSD(r.interestPaid)} against ${formatUSD(r.interestEarned)} earned`, "warning");
  checks.that("refund-not-negative", "Deductions do not exceed the deposit plus unpaid interest", r.balance >= 0, `The tenant owes ${formatUSD(r.tenantOwes)}`, "warning");
  return checks.all;
}

export {
  parseCivilDate,
  DEPOSIT_DAY_COUNT,
  MAX_DEPOSIT_RATE_BP,
  simpleInterestCents,
  simpleInterestCentsSecondPath,
  computeSecurityDeposit,
  verifySecurityDeposit
};
