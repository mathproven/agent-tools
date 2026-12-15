// Mathproven agent tools 0.1.11. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  CheckList,
  toDecimal
} from "./money.mjs";

// packages/core/src/bookkeeping/groupTotals.ts
function bkGroupTotals(rows, by, id, blankName, statement) {
  const byKey = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const key = r.key.trim();
    let g = byKey.get(key);
    if (!g) {
      g = { name: key === "" ? blankName : key, blank: key === "", count: 0, charges: 0, credits: 0, net: 0 };
      byKey.set(key, g);
    }
    g.count += 1;
    if (r.amount > 0) g.charges += r.amount;
    else if (r.amount < 0) g.credits -= r.amount;
    g.net = g.charges - g.credits;
  }
  const groups = [...byKey.values()];
  let net = 0n;
  let count = 0;
  for (const g of groups) {
    net += BigInt(g.charges) - BigInt(g.credits);
    count += g.count;
  }
  const checks = new CheckList();
  const wantNet = BigInt(statement.net);
  checks.that(
    id,
    `The ${by} totals add up to the statement: ${groups.length} group${groups.length === 1 ? "" : "s"}, ${count} transaction${count === 1 ? "" : "s"}`,
    net === wantNet && count === statement.count,
    `the groups hold ${count} transactions and net ${toDecimal(Number(net))}; the statement has ${statement.count} and ${toDecimal(statement.net)}`
  );
  return { by, groups, count, net: Number(net), checks: checks.all };
}
function bkGroupTotalsTable(t) {
  const charges = t.groups.reduce((s, g) => s + g.charges, 0);
  const credits = t.groups.reduce((s, g) => s + g.credits, 0);
  return [
    [t.by, "Transactions", "Charges", "Payments and credits", "Net"],
    ...t.groups.map((g) => [g.name, g.count, toDecimal(g.charges), toDecimal(g.credits), toDecimal(g.net)]),
    ["Total", t.count, toDecimal(charges), toDecimal(credits), toDecimal(charges - credits)]
  ];
}
var BK_GROUP_TOTALS_MONEY = ["Charges", "Payments and credits", "Net"];

export {
  bkGroupTotals,
  bkGroupTotalsTable,
  BK_GROUP_TOTALS_MONEY
};
