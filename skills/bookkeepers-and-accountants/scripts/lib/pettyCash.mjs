// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  isIsoDate
} from "./reconcile.mjs";
import {
  CheckList,
  assertCents,
  formatUSD,
  sum,
  toDecimal
} from "./money.mjs";

// packages/core/src/bookkeeping/pettyCash.ts
var BK_PETTY_CASH_DENOMINATIONS = [
  { label: "$100 bills", kind: "bill", value: 1e4 },
  { label: "$50 bills", kind: "bill", value: 5e3 },
  { label: "$20 bills", kind: "bill", value: 2e3 },
  { label: "$10 bills", kind: "bill", value: 1e3 },
  { label: "$5 bills", kind: "bill", value: 500 },
  { label: "$2 bills", kind: "bill", value: 200 },
  { label: "$1 bills", kind: "bill", value: 100 },
  { label: "$1 coins", kind: "coin", value: 100 },
  { label: "Half dollars (50¢)", kind: "coin", value: 50 },
  { label: "Quarters (25¢)", kind: "coin", value: 25 },
  { label: "Dimes (10¢)", kind: "coin", value: 10 },
  { label: "Nickels (5¢)", kind: "coin", value: 5 },
  { label: "Pennies (1¢)", kind: "coin", value: 1 }
];
var clean = (s) => s.trim().replace(/\s+/g, " ");
var accountKey = (s) => clean(s).toLowerCase();
function validate(input) {
  assertCents(input.fund, "fund");
  if (input.fund <= 0) throw new Error(`The fund is ${formatUSD(input.fund)}. It is the amount the box is meant to hold, so it is more than zero.`);
  if (input.countDate !== void 0 && input.countDate !== "" && !isIsoDate(input.countDate)) throw new Error(`"${input.countDate}" is not a valid date.`);
  if (clean(input.cashAccount) === "") throw new Error("Type the name of the account the replenishment is paid from.");
  if (clean(input.overShortAccount) === "") throw new Error("Type the name of the account for an overage or a shortage.");
  if (input.denominations.length === 0) throw new Error("There are no bills or coins to count.");
  input.denominations.forEach((d, i) => {
    const name = clean(d.label) || `line ${i + 1}`;
    if (d.kind !== "bill" && d.kind !== "coin") throw new Error(`${name} is neither a bill nor a coin.`);
    assertCents(d.value, `value of ${name}`);
    if (d.value <= 0) throw new Error(`${name} has a value of ${formatUSD(d.value)}; a bill or coin is worth more than zero.`);
    if (!Number.isSafeInteger(d.count) || d.count < 0) throw new Error(`The count of ${name} is ${d.count}. A count is a whole number, zero or more.`);
  });
  input.receipts.forEach((r, i) => {
    assertCents(r.amount, `receipt ${i + 1}`);
    if (r.amount < 0) throw new Error(`Receipt ${i + 1} has a negative amount (${formatUSD(r.amount)}). Receipts are typed as positive numbers.`);
    if (clean(r.account) === "") throw new Error(`Receipt ${i + 1} needs an expense account.`);
    if (r.date !== "" && !isIsoDate(r.date)) throw new Error(`The date "${r.date}" on receipt ${i + 1} is not valid.`);
  });
}
var SAFE = BigInt(Number.MAX_SAFE_INTEGER);
function shown(value, label) {
  if (value > SAFE || value < -SAFE) throw new Error(`The ${label} is too large to work out exactly.`);
  return Number(value);
}
function lineAmount(d) {
  return shown(BigInt(d.count) * BigInt(d.value), `amount of ${clean(d.label)}`);
}
function byAccount(receipts) {
  const map = /* @__PURE__ */ new Map();
  for (const r of receipts) {
    const key = accountKey(r.account);
    const entry = map.get(key);
    if (entry) entry.amounts.push(r.amount);
    else map.set(key, { account: clean(r.account), amounts: [r.amount] });
  }
  return [...map.values()].map((e) => ({ account: e.account, receipts: e.amounts.length, total: sum(e.amounts) }));
}
function journalLines(input, accounts, overShort, replenishment) {
  const out = accounts.filter((a) => a.total !== 0).map((a) => ({ account: a.account, role: "expense", debit: a.total, credit: 0 }));
  if (overShort < 0) out.push({ account: clean(input.overShortAccount), role: "over-short", debit: -overShort, credit: 0 });
  if (overShort > 0) out.push({ account: clean(input.overShortAccount), role: "over-short", debit: 0, credit: overShort });
  if (replenishment > 0) out.push({ account: clean(input.cashAccount), role: "cash", debit: 0, credit: replenishment });
  if (replenishment < 0) out.push({ account: clean(input.cashAccount), role: "cash", debit: -replenishment, credit: 0 });
  return out;
}
var FIGURE_KEYS = ["billsTotal", "coinsTotal", "cashCounted", "receiptsTotal", "accountedFor", "overShort", "replenishment", "debitsTotal", "creditsTotal"];
function bkVerifyPettyCash(input, r) {
  validate(input);
  for (const key of FIGURE_KEYS) assertCents(r[key], key);
  const checks = new CheckList();
  const usd = (v, label) => formatUSD(shown(v, label));
  let bills = 0n;
  let coins = 0n;
  for (let i = input.denominations.length - 1; i >= 0; i--) {
    const d = input.denominations[i];
    const amount = BigInt(d.value) * BigInt(d.count);
    if (d.kind === "bill") bills += amount;
    else coins += amount;
  }
  const cash = bills + coins;
  const badLine = r.lines.findIndex((l, i) => {
    const d = input.denominations[i];
    return !d || l.count !== d.count || l.value !== d.value || BigInt(l.amount) !== BigInt(d.value) * BigInt(d.count);
  });
  const linesOk = r.lines.length === input.denominations.length && badLine === -1;
  checks.that(
    "denomination-lines",
    "Each denomination line = count × value of one bill or coin",
    linesOk,
    linesOk ? void 0 : badLine === -1 ? `${r.lines.length} line(s) shown for ${input.denominations.length} denomination(s)` : `${clean(input.denominations[badLine]?.label ?? `line ${badLine + 1}`)}: shown ${formatUSD(r.lines[badLine].amount)}`
  );
  const shownLines = r.lines.reduce((t, l) => t + BigInt(l.amount), 0n);
  checks.that(
    "cash-count",
    "Cash counted = the sum of the denomination lines, bills and coins added again apart",
    BigInt(r.cashCounted) === cash && BigInt(r.cashCounted) === shownLines && BigInt(r.billsTotal) === bills && BigInt(r.coinsTotal) === coins,
    `second pass: bills ${usd(bills, "bills total")}, coins ${usd(coins, "coins total")}, cash ${usd(cash, "cash counted")}; shown ${formatUSD(r.cashCounted)}`
  );
  let receipts = 0n;
  for (let i = input.receipts.length - 1; i >= 0; i--) receipts += BigInt(input.receipts[i].amount);
  const perAccount = /* @__PURE__ */ new Map();
  for (const rc of input.receipts) perAccount.set(accountKey(rc.account), (perAccount.get(accountKey(rc.account)) ?? 0n) + BigInt(rc.amount));
  const accountSum = r.accounts.reduce((t, a) => t + BigInt(a.total), 0n);
  const accountsOk = r.accounts.length === perAccount.size && r.accounts.every((a) => perAccount.get(accountKey(a.account)) === BigInt(a.total));
  checks.cents("receipts-total", "Receipts re-add to the receipts total shown", shown(receipts, "receipts total"), r.receiptsTotal);
  checks.that(
    "receipts-by-account",
    "The totals by expense account add up to the receipts total, and each equals its own receipts re-added",
    accountsOk && accountSum === receipts && accountSum === BigInt(r.receiptsTotal),
    `the account totals add to ${usd(accountSum, "account totals")}; the receipts add to ${usd(receipts, "receipts total")}; the total shown is ${formatUSD(r.receiptsTotal)}`
  );
  const fund = BigInt(input.fund);
  const overShort = cash + receipts - fund;
  checks.that(
    "fund-proof",
    "Cash counted + receipts − over (or + short) = the fund",
    BigInt(r.cashCounted) + BigInt(r.receiptsTotal) - BigInt(r.overShort) === fund && BigInt(r.overShort) === overShort && BigInt(r.accountedFor) === cash + receipts,
    `second pass: ${usd(cash, "cash")} + ${usd(receipts, "receipts")} = ${usd(cash + receipts, "accounted for")}, ${overShort >= 0n ? "over" : "short"} ${usd(overShort >= 0n ? overShort : -overShort, "over or short")} against a fund of ${formatUSD(input.fund)}`
  );
  checks.that(
    "replenishment",
    "Replenishment = fund − cash counted = receipts − over (or + short)",
    BigInt(r.replenishment) === fund - cash && BigInt(r.replenishment) === receipts - overShort,
    `second pass: ${usd(fund - cash, "replenishment")}`
  );
  const expected = journalLines(
    input,
    [...perAccount.entries()].map(([key, total]) => ({ account: r.accounts.find((a) => accountKey(a.account) === key)?.account ?? key, receipts: 0, total: shown(total, "account total") })),
    shown(overShort, "over or short"),
    shown(fund - cash, "replenishment")
  );
  const debits = r.journal.reduce((t, l) => t + BigInt(l.debit), 0n);
  const credits = r.journal.reduce((t, l) => t + BigInt(l.credit), 0n);
  const sameLines = expected.length === r.journal.length && expected.every((e) => r.journal.some((l) => l.role === e.role && accountKey(l.account) === accountKey(e.account) && l.debit === e.debit && l.credit === e.credit));
  checks.that(
    "journal-balances",
    "The journal entry balances: debits = credits",
    debits === credits && BigInt(r.debitsTotal) === debits && BigInt(r.creditsTotal) === credits,
    `debits ${usd(debits, "debits")}, credits ${usd(credits, "credits")}`
  );
  checks.that("journal-lines", "Each journal line equals its account total, the over or short, or the replenishment, worked out a second time", sameLines, sameLines ? void 0 : "a journal line does not match the second calculation");
  checks.that(
    "over-short",
    "Cash counted + receipts = the fund exactly (no over or short)",
    overShort === 0n,
    overShort === 0n ? void 0 : `${overShort > 0n ? "over" : "short"} by ${usd(overShort > 0n ? overShort : -overShort, "over or short")}`,
    "warning"
  );
  checks.that("cash-within-fund", "The cash counted is not more than the fund", cash <= fund, `the cash counted is ${usd(cash - fund, "excess")} more than the fund`, "warning");
  const zero = input.receipts.findIndex((rc) => rc.amount === 0);
  checks.that("zero-receipts", "No receipt has an amount of zero", zero === -1, zero === -1 ? void 0 : `receipt ${zero + 1} has an amount of zero`, "warning");
  const named = /* @__PURE__ */ new Set([accountKey(input.cashAccount), accountKey(input.overShortAccount)]);
  const clash = input.receipts.findIndex((rc) => named.has(accountKey(rc.account)));
  checks.that(
    "account-names",
    "No receipt uses the cash account or the over-and-short account, and those two are different",
    clash === -1 && named.size === 2,
    named.size < 2 ? "the cash account and the over-and-short account have the same name" : `receipt ${clash + 1} uses the account "${clean(input.receipts[clash]?.account ?? "")}"`,
    "warning"
  );
  return checks.all;
}
function bkPettyCash(input) {
  validate(input);
  const lines = input.denominations.map((d) => ({ label: clean(d.label), kind: d.kind, value: d.value, count: d.count, amount: lineAmount(d) }));
  const billsTotal = sum(lines.filter((l) => l.kind === "bill").map((l) => l.amount));
  const coinsTotal = sum(lines.filter((l) => l.kind === "coin").map((l) => l.amount));
  const cashCounted = sum([billsTotal, coinsTotal]);
  const accounts = byAccount(input.receipts);
  const receiptsTotal = sum(accounts.map((a) => a.total));
  const accountedFor = sum([cashCounted, receiptsTotal]);
  const overShort = sum([accountedFor, 0 - input.fund]);
  const replenishment = sum([input.fund, 0 - cashCounted]);
  const journal = journalLines(input, accounts, overShort, replenishment);
  const figures = {
    lines,
    billsTotal,
    coinsTotal,
    cashCounted,
    accounts,
    receiptsTotal,
    accountedFor,
    overShort,
    replenishment,
    journal,
    debitsTotal: sum(journal.map((l) => l.debit)),
    creditsTotal: sum(journal.map((l) => l.credit))
  };
  return { ...figures, checks: bkVerifyPettyCash(input, figures) };
}
var BK_PETTY_CASH_LINE_KEYS = ["fund", "cashCounted", "receiptsTotal", "accountedFor", "overShort", "replenishment"];
function bkOverShortLabel(overShort) {
  return overShort > 0 ? "Over" : overShort < 0 ? "Short" : "Over or short";
}
function bkPettyCashLines(input, r) {
  return [
    { key: "fund", label: "Petty cash fund", amount: input.fund },
    { key: "cashCounted", label: "Cash counted", amount: r.cashCounted },
    { key: "receiptsTotal", label: "Receipts", amount: r.receiptsTotal },
    { key: "accountedFor", label: "Cash plus receipts", amount: r.accountedFor },
    { key: "overShort", label: bkOverShortLabel(r.overShort), amount: r.overShort },
    { key: "replenishment", label: "Replenishment: fund − cash counted", amount: r.replenishment }
  ];
}
function bkPettyCashTables(input, r, name = "") {
  const blankZero = (c) => c === 0 ? "" : toDecimal(c);
  return {
    summary: [["Item", "Value"], ["Fund or business name", clean(name)], ["Count date", input.countDate ?? ""], ...bkPettyCashLines(input, r).map((l) => [l.label, toDecimal(l.amount)])],
    count: [["Denomination", "Bill or coin", "Count", "Value", "Amount"], ...r.lines.map((l) => [l.label, l.kind === "bill" ? "Bill" : "Coin", String(l.count), toDecimal(l.value), toDecimal(l.amount)]), ["Bills", "", "", "", toDecimal(r.billsTotal)], ["Coins", "", "", "", toDecimal(r.coinsTotal)], ["Cash counted", "", "", "", toDecimal(r.cashCounted)]],
    receipts: [["Date", "Description", "Account", "Amount"], ...input.receipts.map((rc) => [rc.date, clean(rc.description), clean(rc.account), toDecimal(rc.amount)]), ["", "", "Total", toDecimal(r.receiptsTotal)]],
    accounts: [["Account", "Receipts", "Amount"], ...r.accounts.map((a) => [a.account, String(a.receipts), toDecimal(a.total)]), ["Total", String(input.receipts.length), toDecimal(r.receiptsTotal)]],
    journal: [["Account", "Debit", "Credit"], ...r.journal.map((l) => [l.account, blankZero(l.debit), blankZero(l.credit)]), ["Total", toDecimal(r.debitsTotal), toDecimal(r.creditsTotal)]]
  };
}

export {
  BK_PETTY_CASH_DENOMINATIONS,
  bkVerifyPettyCash,
  bkPettyCash,
  BK_PETTY_CASH_LINE_KEYS,
  bkOverShortLabel,
  bkPettyCashLines,
  bkPettyCashTables
};
