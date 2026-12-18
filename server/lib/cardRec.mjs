// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  bkDayNumber
} from "./duplicates.mjs";
import {
  bkGuessStatementColumns
} from "./cells-2.mjs";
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

// packages/core/src/bookkeeping/cardRec.ts
var BK_CARD_REC_DEFAULT_WINDOW = 5;
var BK_CARD_REC_MAX_WINDOW = 31;
var BK_CARD_REC_MAX_ROWS = 2e4;
var SIDE_NAME = { statement: "statement", ledger: "ledger" };
function validate(input) {
  assertCents(input.statementOpening, "statement opening balance");
  assertCents(input.statementClosing, "statement closing balance");
  assertCents(input.ledgerOpening, "ledger opening balance");
  assertCents(input.ledgerClosing, "ledger closing balance");
  if (input.statementDate !== void 0 && input.statementDate !== "" && !isIsoDate(input.statementDate)) throw new Error(`"${input.statementDate}" is not a valid statement date.`);
  if (!Number.isInteger(input.windowDays) || input.windowDays < 0 || input.windowDays > BK_CARD_REC_MAX_WINDOW) throw new Error(`The days allowed between the two dates must be a whole number from 0 to ${BK_CARD_REC_MAX_WINDOW}.`);
  for (const side of ["statement", "ledger"]) {
    const rows = side === "statement" ? input.statementRows : input.ledgerRows;
    rows.forEach((r, i) => {
      assertCents(r.amount, `${side} row ${i + 1}`);
      if (!isIsoDate(r.date)) throw new Error(`The date "${r.date}" on ${side} row ${r.rowNumber} is not valid.`);
    });
  }
  (input.carried ?? []).forEach((c, i) => {
    if (c.side !== "statement" && c.side !== "ledger") throw new Error(`Carried item ${i + 1} needs a side: ledger or statement.`);
    assertCents(c.amount, `carried item ${i + 1}`);
    if (!isIsoDate(c.date)) throw new Error(`Carried item ${i + 1} needs a date (YYYY-MM-DD); "${c.date}" is not one.`);
  });
  for (const side of ["statement", "ledger"]) {
    if (bkCardRecItems(input, side).length > BK_CARD_REC_MAX_ROWS) throw new Error(`The ${side} side holds more than ${BK_CARD_REC_MAX_ROWS} rows.`);
  }
}
function bkCardRecItems(input, side) {
  const rows = side === "statement" ? input.statementRows : input.ledgerRows;
  const out = rows.map((r, index) => ({ source: "row", index, date: r.date, description: r.description, amount: r.amount }));
  (input.carried ?? []).forEach((c, index) => {
    if (c.side === side) out.push({ source: "carried", index, date: c.date, description: c.description, amount: c.amount });
  });
  return out;
}
function pairUp(st, le, window) {
  const byAmount = /* @__PURE__ */ new Map();
  le.forEach((l, j) => {
    const list = byAmount.get(l.amount);
    if (list) list.push(j);
    else byAmount.set(l.amount, [j]);
  });
  const ledgerDays = le.map((l) => bkDayNumber(l.date));
  const options = [];
  st.forEach((s, i) => {
    const day = bkDayNumber(s.date);
    for (const j of byAmount.get(s.amount) ?? []) {
      const days = day - ledgerDays[j];
      if (Math.abs(days) <= window) options.push({ statement: i, ledger: j, amount: s.amount, days });
    }
  });
  options.sort((a, b) => Math.abs(a.days) - Math.abs(b.days) || a.statement - b.statement || a.ledger - b.ledger);
  const usedS = /* @__PURE__ */ new Set();
  const usedL = /* @__PURE__ */ new Set();
  const pairs = [];
  for (const o of options) {
    if (usedS.has(o.statement) || usedL.has(o.ledger)) continue;
    usedS.add(o.statement);
    usedL.add(o.ledger);
    pairs.push(o);
  }
  return pairs.sort((a, b) => a.statement - b.statement);
}
function nearMisses(st, le, stOnly, leOnly) {
  const out = [];
  const taken = /* @__PURE__ */ new Set();
  for (const i of stOnly) {
    const s = st[i];
    let best = null;
    for (const j of leOnly) {
      const l = le[j];
      if (taken.has(j) || l.amount !== s.amount) continue;
      const days = bkDayNumber(s.date) - bkDayNumber(l.date);
      if (!best || Math.abs(days) < Math.abs(best.days)) best = { statement: i, ledger: j, amount: s.amount, days };
    }
    if (best) {
      taken.add(best.ledger);
      out.push(best);
    }
  }
  return out;
}
function bkCardRec(input) {
  validate(input);
  const st = bkCardRecItems(input, "statement");
  const le = bkCardRecItems(input, "ledger");
  const pairs = pairUp(st, le, input.windowDays);
  const pairedS = new Set(pairs.map((p) => p.statement));
  const pairedL = new Set(pairs.map((p) => p.ledger));
  const statementOnly = st.map((_, i) => i).filter((i) => !pairedS.has(i));
  const ledgerOnly = le.map((_, j) => j).filter((j) => !pairedL.has(j));
  const statementOnlyTotal = sum(statementOnly.map((i) => st[i].amount));
  const ledgerOnlyTotal = sum(ledgerOnly.map((j) => le[j].amount));
  const adjustedStatement = sum([input.statementClosing, ledgerOnlyTotal]);
  const adjustedLedger = sum([input.ledgerClosing, statementOnlyTotal]);
  const carried = input.carried ?? [];
  const report = {
    pairs,
    statementOnly,
    ledgerOnly,
    statementRowsTotal: sum(input.statementRows.map((r) => r.amount)),
    ledgerRowsTotal: sum(input.ledgerRows.map((r) => r.amount)),
    carriedStatementTotal: sum(carried.filter((c) => c.side === "statement").map((c) => c.amount)),
    carriedLedgerTotal: sum(carried.filter((c) => c.side === "ledger").map((c) => c.amount)),
    pairedTotal: sum(pairs.map((p) => p.amount)),
    statementOnlyTotal,
    ledgerOnlyTotal,
    adjustedStatement,
    adjustedLedger,
    difference: sum([adjustedStatement, 0 - adjustedLedger]),
    reconciled: adjustedStatement === adjustedLedger,
    nearMisses: nearMisses(st, le, statementOnly, ledgerOnly)
  };
  return { ...report, checks: bkVerifyCardRec(input, report) };
}
var SAFE = BigInt(Number.MAX_SAFE_INTEGER);
var big = (values) => {
  let t = 0n;
  for (let i = values.length - 1; i >= 0; i--) t += BigInt(values[i]);
  return t;
};
var usd = (v) => v > SAFE || v < -SAFE ? `${v} cents` : formatUSD(Number(v));
function daysBetween(later, earlier) {
  const ms = (d) => {
    const [y, m, day] = d.split("-").map(Number);
    const t = /* @__PURE__ */ new Date(0);
    t.setUTCFullYear(y, m - 1, day);
    return t.getTime();
  };
  return Math.round((ms(later) - ms(earlier)) / 864e5);
}
function bkVerifyCardRec(input, r) {
  validate(input);
  const st = bkCardRecItems(input, "statement");
  const le = bkCardRecItems(input, "ledger");
  const checks = new CheckList();
  for (const side of ["statement", "ledger"]) {
    const opening = side === "statement" ? input.statementOpening : input.ledgerOpening;
    const closing = side === "statement" ? input.statementClosing : input.ledgerClosing;
    const rows = big((side === "statement" ? input.statementRows : input.ledgerRows).map((x) => x.amount));
    const walked = BigInt(opening) + rows;
    const flipped = BigInt(opening) - rows;
    const what = side === "statement" ? "Statement opening balance + the statement rows = statement closing balance" : "Ledger opening balance + the ledger rows = ledger closing balance";
    let detail;
    if (walked !== BigInt(closing)) {
      detail = `${usd(BigInt(opening))} + ${usd(rows)} = ${usd(walked)}, but the closing balance typed is ${usd(BigInt(closing))} (off by ${usd(walked - BigInt(closing))})`;
      if (rows !== 0n && flipped === BigInt(closing)) detail += `; with every row's sign turned round it would hold, so charges may be read as payments: check the sign choice for the ${SIDE_NAME[side]} rows`;
    }
    checks.that(`${side}-rolls`, what, walked === BigInt(closing), detail);
  }
  const seenS = /* @__PURE__ */ new Set();
  const seenL = /* @__PURE__ */ new Set();
  let bad;
  for (const p of r.pairs) {
    const s = st[p.statement];
    const l = le[p.ledger];
    if (!s || !l) bad ??= `a pair names a row that was not given (statement item ${p.statement + 1}, ledger item ${p.ledger + 1})`;
    else if (seenS.has(p.statement) || seenL.has(p.ledger)) bad ??= `a row is used in two pairs (statement item ${p.statement + 1}, ledger item ${p.ledger + 1})`;
    else if (s.amount !== l.amount || p.amount !== s.amount) bad ??= `statement item ${p.statement + 1} (${formatUSD(s.amount)}) is paired with ledger item ${p.ledger + 1} (${formatUSD(l.amount)})`;
    else if (daysBetween(s.date, l.date) !== p.days || Math.abs(p.days) > input.windowDays) bad ??= `statement item ${p.statement + 1} (${s.date}) and ledger item ${p.ledger + 1} (${l.date}) are more than ${input.windowDays} days apart, or the days shown are wrong`;
    seenS.add(p.statement);
    seenL.add(p.ledger);
  }
  checks.that("pairs-valid", `Every pair is two rows of the same amount, dated no more than ${input.windowDays} days apart, and no row is in two pairs`, bad === void 0, bad);
  const accounted = (n, paired, only) => {
    const onlySet = new Set(only);
    if (onlySet.size !== only.length) return "a row is listed twice as unpaired";
    for (let i = 0; i < n; i++) {
      const count = (paired.has(i) ? 1 : 0) + (onlySet.has(i) ? 1 : 0);
      if (count !== 1) return `item ${i + 1} is ${count === 0 ? "neither paired nor listed as unpaired" : "both paired and listed as unpaired"}`;
    }
    for (const i of only) if (i < 0 || i >= n) return `an unpaired item (${i + 1}) is not a row that was given`;
    return void 0;
  };
  const missS = accounted(st.length, seenS, r.statementOnly);
  const missL = accounted(le.length, seenL, r.ledgerOnly);
  checks.that(
    "rows-accounted",
    "Every statement row and every ledger row is in one pair or on its side’s unpaired list, once",
    missS === void 0 && missL === void 0,
    missS ? `statement side: ${missS}` : missL ? `ledger side: ${missL}` : void 0
  );
  const sortRows = (items, only) => only.filter((i) => items[i]).map((i) => ({ i, amount: items[i].amount, date: items[i].date })).sort((a, b) => a.amount - b.amount || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const us = sortRows(st, r.statementOnly);
  const ul = sortRows(le, r.ledgerOnly);
  let left;
  for (let a = 0, b = 0; a < us.length && b < ul.length && left === void 0; ) {
    if (us[a].amount < ul[b].amount) a++;
    else if (us[a].amount > ul[b].amount) b++;
    else {
      const amount = us[a].amount;
      const ss = [];
      const ll = [];
      while (a < us.length && us[a].amount === amount) ss.push(us[a++]);
      while (b < ul.length && ul[b].amount === amount) ll.push(ul[b++]);
      for (const s of ss) {
        const l = ll.find((x) => Math.abs(daysBetween(s.date, x.date)) <= input.windowDays);
        if (l) {
          left = `statement item ${s.i + 1} (${s.date}) and ledger item ${l.i + 1} (${l.date}) are both unpaired, both ${formatUSD(amount)}, and within ${input.windowDays} days`;
          break;
        }
      }
    }
  }
  checks.that("pairing-complete", "No unpaired statement row and unpaired ledger row have the same amount and dates inside the window", left === void 0, left);
  const onlyS = big(r.statementOnly.filter((i) => st[i]).map((i) => st[i].amount));
  const onlyL = big(r.ledgerOnly.filter((j) => le[j]).map((j) => le[j].amount));
  const pairedS = big(r.pairs.filter((p) => st[p.statement]).map((p) => st[p.statement].amount));
  const pairedL = big(r.pairs.filter((p) => le[p.ledger]).map((p) => le[p.ledger].amount));
  const allS = big(st.map((x) => x.amount));
  const allL = big(le.map((x) => x.amount));
  checks.that(
    "totals",
    "Paired plus unpaired re-adds to every row of each side, and the paired totals of the two sides are equal",
    pairedS + onlyS === allS && pairedL + onlyL === allL && pairedS === pairedL && BigInt(r.pairedTotal) === pairedS && BigInt(r.statementOnlyTotal) === onlyS && BigInt(r.ledgerOnlyTotal) === onlyL,
    `second pass: paired ${usd(pairedS)} (statement) and ${usd(pairedL)} (ledger); unpaired ${usd(onlyS)} (statement) and ${usd(onlyL)} (ledger)`
  );
  const adjS = BigInt(input.statementClosing) + onlyL;
  const adjL = BigInt(input.ledgerClosing) + onlyS;
  checks.that("adjusted-statement", "Adjusted statement balance = statement closing balance + the ledger items not on the statement", BigInt(r.adjustedStatement) === adjS, `second pass: ${usd(adjS)}`);
  checks.that("adjusted-ledger", "Adjusted ledger balance = ledger closing balance + the statement items not in the ledger", BigInt(r.adjustedLedger) === adjL, `second pass: ${usd(adjL)}`);
  const carried = input.carried ?? [];
  const cS = big(carried.filter((c) => c.side === "statement").map((c) => c.amount));
  const cL = big(carried.filter((c) => c.side === "ledger").map((c) => c.amount));
  const fromOpening = BigInt(input.statementOpening) + cL - (BigInt(input.ledgerOpening) + cS);
  checks.that(
    "difference-two-ways",
    "The difference shown = adjusted statement − adjusted ledger, and = (statement opening + carried ledger items) − (ledger opening + carried statement items)",
    BigInt(r.difference) === adjS - adjL && adjS - adjL === fromOpening && r.reconciled === (adjS === adjL),
    `from the closing balances: ${usd(adjS - adjL)}; from the opening balances and the carried items: ${usd(fromOpening)}`
  );
  checks.that(
    "balances-agree",
    "Adjusted statement balance = adjusted ledger balance",
    adjS === adjL && BigInt(r.adjustedStatement) === BigInt(r.adjustedLedger),
    adjS === adjL ? void 0 : `adjusted statement ${usd(adjS)}, adjusted ledger ${usd(adjL)}: off by ${usd(adjS - adjL)}`
  );
  const miss = r.nearMisses[0];
  checks.that(
    "near-misses",
    `No unpaired statement row has an unpaired ledger row of the same amount dated more than ${input.windowDays} days away`,
    r.nearMisses.length === 0,
    miss ? `${r.nearMisses.length} such row(s); first: statement ${bkCardRecItemLabel(input, "statement", miss.statement)} and ledger ${bkCardRecItemLabel(input, "ledger", miss.ledger)}, ${formatUSD(miss.amount)}, ${Math.abs(miss.days)} days apart` : void 0,
    "warning"
  );
  const stillCarried = r.statementOnly.filter((i) => st[i]?.source === "carried").length + r.ledgerOnly.filter((j) => le[j]?.source === "carried").length;
  checks.that("carried-paired", "Every item carried from the last reconciliation found its partner this period", stillCarried === 0, stillCarried ? `${stillCarried} carried item(s) are still unpaired` : void 0, "warning");
  const zero = [...st.filter((x) => x.amount === 0), ...le.filter((x) => x.amount === 0)].length;
  checks.that("zero-amounts", "No row has an amount of zero", zero === 0, zero ? `${zero} row(s) with an amount of zero` : void 0, "warning");
  if (input.statementDate) {
    const end = input.statementDate;
    const late = [...input.statementRows, ...input.ledgerRows].filter((x) => x.date > end).length;
    checks.that("after-closing-date", "No statement or ledger row is dated after the statement closing date", late === 0, late ? `${late} row(s) are dated after ${end}` : void 0, "warning");
  }
  return checks.all;
}
function bkCardRecItemLabel(input, side, index) {
  const item = bkCardRecItems(input, side)[index];
  if (!item) return `item ${index + 1}`;
  if (item.source === "carried") return `carried item ${item.index + 1}`;
  const rows = side === "statement" ? input.statementRows : input.ledgerRows;
  return `row ${rows[item.index].rowNumber}`;
}
var BK_CARD_REC_LINE_LABELS = {
  statementClosing: "Statement closing balance",
  ledgerOnly: "Plus ledger items not yet on the statement (net)",
  adjustedStatement: "Adjusted statement balance",
  ledgerClosing: "Ledger closing balance",
  statementOnly: "Plus statement items not yet in the ledger (net)",
  adjustedLedger: "Adjusted ledger balance",
  difference: "Difference: adjusted statement − adjusted ledger"
};
function bkCardRecTables(input, r) {
  const st = bkCardRecItems(input, "statement");
  const le = bkCardRecItems(input, "ledger");
  const L = BK_CARD_REC_LINE_LABELS;
  const onlyRows = (side, items, only, total) => [
    ["Row", "Date", "Description", "Amount"],
    ...only.map((i) => [bkCardRecItemLabel(input, side, i), items[i].date, items[i].description, toDecimal(items[i].amount)]),
    ["Total", "", "", toDecimal(total)]
  ];
  return {
    reconciliation: [
      ["Line", "Amount"],
      ["Statement opening balance", toDecimal(input.statementOpening)],
      ["Statement rows (net)", toDecimal(r.statementRowsTotal)],
      [L.statementClosing, toDecimal(input.statementClosing)],
      [L.ledgerOnly, toDecimal(r.ledgerOnlyTotal)],
      [L.adjustedStatement, toDecimal(r.adjustedStatement)],
      ["Ledger opening balance", toDecimal(input.ledgerOpening)],
      ["Ledger rows (net)", toDecimal(r.ledgerRowsTotal)],
      [L.ledgerClosing, toDecimal(input.ledgerClosing)],
      [L.statementOnly, toDecimal(r.statementOnlyTotal)],
      [L.adjustedLedger, toDecimal(r.adjustedLedger)],
      [L.difference, toDecimal(r.difference)]
    ],
    paired: [
      ["Statement row", "Statement date", "Ledger row", "Ledger date", "Days apart", "Description on the statement", "Amount"],
      ...r.pairs.map((p) => [bkCardRecItemLabel(input, "statement", p.statement), st[p.statement].date, bkCardRecItemLabel(input, "ledger", p.ledger), le[p.ledger].date, Math.abs(p.days), st[p.statement].description, toDecimal(p.amount)]),
      ["Total", "", "", "", "", "", toDecimal(r.pairedTotal)]
    ],
    statementOnly: onlyRows("statement", st, r.statementOnly, r.statementOnlyTotal),
    ledgerOnly: onlyRows("ledger", le, r.ledgerOnly, r.ledgerOnlyTotal)
  };
}
var BK_CARD_REC_STATEMENT_LABELS = {
  date: "Date (posting or transaction date)",
  description: "Description",
  amount: "Amount (one signed column, charges positive)",
  debit: "Charges (a debit, purchase or charge column)",
  credit: "Payments and credits (a credit or payment column)",
  balance: "Running balance (read, not compared)"
};
var BK_CARD_REC_LEDGER_LABELS = {
  date: "Date",
  description: "Description",
  amount: "Amount (one signed column, charges positive)",
  debit: "Charges (a credit to the card account)",
  credit: "Payments (a debit to the card account)",
  balance: "Running balance (read, not compared)"
};
function bkCardRecGuessColumns(which, rows, headerRow) {
  const g = bkGuessStatementColumns(rows, headerRow);
  const header = rows[g.headerRow] ?? [];
  const columns = { ...g.columns };
  if (columns.credit < 0 && columns.debit >= 0) {
    const used = new Set(Object.values(columns).filter((c) => c >= 0));
    const pay = header.findIndex((h, i) => !used.has(i) && /^\s*payments?(\s+(and|&)\s+credits?)?\s*$/i.test(h));
    if (pay >= 0) {
      columns.credit = pay;
      columns.amount = -1;
    }
  }
  const named = (col, word) => col >= 0 && word.test(header[col] ?? "");
  if (which === "ledger" && named(columns.debit, /\bdebits?\b/i) && named(columns.credit, /\bcredits?\b/i)) [columns.debit, columns.credit] = [columns.credit, columns.debit];
  return { ...g, columns };
}

export {
  BK_CARD_REC_DEFAULT_WINDOW,
  BK_CARD_REC_MAX_WINDOW,
  BK_CARD_REC_MAX_ROWS,
  bkCardRecItems,
  bkCardRec,
  bkVerifyCardRec,
  bkCardRecItemLabel,
  BK_CARD_REC_LINE_LABELS,
  bkCardRecTables,
  BK_CARD_REC_STATEMENT_LABELS,
  BK_CARD_REC_LEDGER_LABELS,
  bkCardRecGuessColumns
};
