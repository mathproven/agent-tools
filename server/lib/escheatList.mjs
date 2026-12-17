// Mathproven agent tools 0.1.12. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  DORMANCY_TABLE,
  dormancyPeriodEnd,
  findDormancyRow,
  verifyDormancyPeriodEnd
} from "./dormancyPeriods.mjs";
import {
  REF_US_STATES_DC,
  refMemberName
} from "./sourced.mjs";
import {
  bkCellToIsoDate,
  bkHeaderList,
  bkMoneyCell
} from "./cells-2.mjs";
import {
  sheetCell,
  sheetDataRows,
  sheetGuessColumns,
  sheetIsTotalWord
} from "./sheetInput.mjs";
import {
  CheckList,
  formatUSD,
  toDecimal
} from "./money.mjs";

// packages/core/src/bookkeeping/escheatList.ts
var BK_ESCHEAT_ROLES = ["number", "payee", "state", "date", "kind", "amount"];
var BK_ESCHEAT_LABELS = {
  number: "Check number",
  payee: "Payee",
  state: "Payee state",
  date: "Issue date",
  kind: "Type (vendor or payroll)",
  amount: "Amount"
};
var BK_ESCHEAT_REQUIRED = ["state", "date", "amount"];
var SYNONYMS = {
  state: ["payee state", "state", "st", "payee home state", "home state", "state of payee", "last known state", "address state", "province state"],
  date: ["issue date", "check date", "date issued", "date written", "date"],
  kind: ["type", "check type", "kind", "payment type", "category"],
  amount: ["amount", "check amount", "amt", "value", "payment"],
  number: ["check number", "check no", "check", "number", "no", "num", "reference", "ref"],
  payee: ["payee", "pay to", "name", "vendor", "employee", "description", "memo"]
};
function bkEscheatGuessColumns(rows, atHeaderRow) {
  return sheetGuessColumns(rows, BK_ESCHEAT_ROLES, SYNONYMS, atHeaderRow);
}
function bkEscheatKind(text) {
  const t = text.trim().toLowerCase().replace(/[^a-z]+/g, " ").trim();
  if (/^(payroll|wages?|salary|salaries|pay ?check|payroll check|wage check|pr|employee)( check)?$/.test(t)) return "payroll";
  if (/^(vendor|vendors|supplier|accounts payable|ap|a p|payable|vendor payment|vendor check|ap check)( check)?$/.test(t)) return "vendor";
  return null;
}
function bkReadOutstandingChecks(rows, mapping, options) {
  if (rows.length <= mapping.headerRow + 1) throw new Error("The file has no rows under its header row.");
  const col = mapping.columns;
  const headers = bkHeaderList(rows, mapping.headerRow);
  for (const role of BK_ESCHEAT_REQUIRED) {
    if (col[role] < 0) throw new Error(`No "${BK_ESCHEAT_LABELS[role]}" column could be identified (${headers}). Choose it in the column mapping.`);
  }
  if (col.kind < 0 && options.kindWhenBlank === null) throw new Error("The list has no type column. Choose it in the column mapping, or pick the type for every check in the list.");
  const used = BK_ESCHEAT_ROLES.map((role) => col[role]).filter((i) => i >= 0);
  if (new Set(used).size !== used.length) throw new Error("The same column is chosen for two different parts. Each column can be used once.");
  const out = { checks: [], problems: [], leftOut: [] };
  for (const { rowNumber, cells } of sheetDataRows(rows, mapping.headerRow)) {
    const cell = (role) => sheetCell(cells, col[role]);
    const dateText = cell("date");
    const amountText = cell("amount");
    const words = [cell("number"), cell("payee"), cell("state"), (cells[0] ?? "").trim()];
    if (dateText === "" && words.some(sheetIsTotalWord)) {
      out.leftOut.push({ rowNumber, reason: "the file’s own total line" });
      if (out.fileTotal === void 0) {
        try {
          const v = bkMoneyCell(amountText);
          if (v !== void 0) out.fileTotal = options.signs === "negative" ? -v : v;
        } catch {
        }
      }
      continue;
    }
    if (dateText === "" && amountText === "") {
      out.leftOut.push({ rowNumber, reason: "no issue date and no amount" });
      continue;
    }
    const reasons = [];
    let date = "";
    if (dateText === "") reasons.push("no issue date");
    else {
      try {
        date = bkCellToIsoDate(dateText, options.dateOrder);
      } catch {
        reasons.push(`the issue date "${dateText}" could not be read`);
      }
    }
    let amount = 0;
    if (amountText === "") reasons.push("no amount");
    else {
      try {
        const v = bkMoneyCell(amountText);
        if (v === void 0) reasons.push("no amount");
        else {
          amount = options.signs === "negative" ? -v : v;
          if (amount === 0) reasons.push("an amount of zero");
          else if (amount < 0) reasons.push(options.signs === "negative" ? `the amount "${amountText}" is positive, and this list writes checks as negative amounts` : `the amount "${amountText}" is negative, and this list writes checks as positive amounts`);
        }
      } catch {
        reasons.push(`the amount "${amountText}" could not be read`);
      }
    }
    const kindText = cell("kind");
    let kind = kindText === "" ? options.kindWhenBlank : bkEscheatKind(kindText);
    if (kind === null) reasons.push(kindText === "" ? "no type (vendor or payroll)" : `the type "${kindText}" is neither vendor nor payroll`);
    if (reasons.length > 0) {
      out.problems.push({ rowNumber, reason: reasons.join("; ") });
      continue;
    }
    out.checks.push({ rowNumber, number: cell("number"), payee: cell("payee"), state: cell("state"), date, kind, amount: amount === 0 ? 0 : amount });
  }
  return out;
}
var squeeze = (s) => s.toUpperCase().replace(/[^A-Z]/g, "");
function bkEscheatState(text, table = DORMANCY_TABLE) {
  const raw = text.trim();
  if (raw === "") return { key: "-", code: "", status: "blank", name: "No payee state" };
  const s = squeeze(raw);
  const member = table.members.find((m) => m.code === s || squeeze(m.name) === s);
  if (!member) return { key: `?${raw.toUpperCase()}`, code: "", status: "not-in-table", name: raw };
  return { key: member.code, code: member.code, status: findDormancyRow(member.code, table) ? "dated" : "not-read", name: member.name };
}
var STATUS_ORDER = { dated: 0, "not-read": 1, "not-in-table": 2, blank: 3 };
function bkEscheatList(input, table = DORMANCY_TABLE) {
  const groups = /* @__PURE__ */ new Map();
  const lines = input.checks.map((c, index) => {
    const st = bkEscheatState(c.state, table);
    let years = null;
    let periodEnds = null;
    let daysFromAsOf = null;
    let ended = null;
    if (st.status === "dated") {
      const r = dormancyPeriodEnd({ state: st.code, kind: c.kind, checkDate: c.date, asOf: input.asOf }, table);
      years = r.years;
      periodEnds = r.periodEnds;
      daysFromAsOf = r.daysFromAsOf;
      ended = r.daysFromAsOf <= 0;
    }
    let g = groups.get(st.key);
    if (!g) {
      const row = st.status === "dated" ? findDormancyRow(st.code, table) : void 0;
      g = { ...st, lines: [], count: 0, total: 0, endedCount: 0, endedTotal: 0, aheadCount: 0, aheadTotal: 0, firstEnds: null, lastEnds: null, report: row?.report?.text ?? null, citation: row?.citation ?? "", checkedOn: row?.checkedOn ?? "" };
      groups.set(st.key, g);
    }
    g.lines.push(index);
    g.count += 1;
    g.total += c.amount;
    if (ended === true) {
      g.endedCount += 1;
      g.endedTotal += c.amount;
    } else if (ended === false) {
      g.aheadCount += 1;
      g.aheadTotal += c.amount;
    }
    if (periodEnds !== null) {
      if (g.firstEnds === null || periodEnds < g.firstEnds) g.firstEnds = periodEnds;
      if (g.lastEnds === null || periodEnds > g.lastEnds) g.lastEnds = periodEnds;
    }
    return { ...c, index, group: st.key, years, periodEnds, daysFromAsOf, ended };
  });
  const ordered = [...groups.values()].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name));
  const total = lines.reduce((s, l) => s + l.amount, 0);
  const result = { asOf: input.asOf, lines, groups: ordered, count: lines.length, total };
  return { ...result, checks: bkVerifyEscheatList(input, result, table) };
}
var big = (values) => values.reduce((s, v) => s + BigInt(v), 0n);
var rowList = (rows) => rows.length > 12 ? `${rows.slice(0, 12).join(", ")} and ${rows.length - 12} more` : rows.join(", ");
function bkVerifyEscheatList(input, r, table = DORMANCY_TABLE) {
  const checks = new CheckList();
  const given = input.checks;
  const lines = Array.isArray(r.lines) ? r.lines : [];
  const groups = Array.isArray(r.groups) ? r.groups : [];
  const changed = given.map((c, i) => {
    const l = lines[i];
    const same = l !== void 0 && l.index === i && l.rowNumber === c.rowNumber && l.state === c.state && l.date === c.date && l.kind === c.kind && l.amount === c.amount && l.number === c.number && l.payee === c.payee;
    return same ? -1 : c.rowNumber;
  }).filter((n) => n >= 0);
  checks.that(
    "lines-as-given",
    "Every check in the list is shown once, with the state, date, type and amount it was given",
    changed.length === 0 && lines.length === given.length,
    `${lines.length} line(s) for ${given.length} check(s)${changed.length ? `; changed or missing: row(s) ${rowList(changed)}` : ""}`
  );
  const totalBig = big(given.map((c) => c.amount));
  checks.equal("list-count", "Checks counted again from the list", given.length, r.count);
  checks.that("list-total-second-way", "The list total, added again in whole cents a second way", totalBig === BigInt(r.total), `added again: ${toDecimal(Number(totalBig))}; shown: ${toDecimal(r.total)}`);
  checks.that("amounts-positive", "Every check amount is a whole number of cents above zero", given.every((c) => Number.isSafeInteger(c.amount) && c.amount > 0), "a check amount is zero, negative or not whole cents");
  const seen = /* @__PURE__ */ new Map();
  for (const g of groups) for (const i of g.lines) seen.set(i, (seen.get(i) ?? 0) + 1);
  const misplaced = given.map((c, i) => {
    const key = bkEscheatState(c.state, table).key;
    const holder = groups.filter((g) => g.lines.includes(i));
    return seen.get(i) === 1 && holder[0]?.key === key && lines[i]?.group === key ? -1 : c.rowNumber;
  }).filter((n) => n >= 0);
  const strays = [...seen.keys()].filter((i) => i < 0 || i >= given.length || !Number.isInteger(i));
  const keys = groups.map((g) => g.key);
  checks.that(
    "one-group-each",
    "Every check is in exactly one group, the one its payee state names, states with no row included",
    misplaced.length === 0 && strays.length === 0 && new Set(keys).size === keys.length,
    [misplaced.length ? `in no group, two groups or the wrong one: row(s) ${rowList(misplaced)}` : "", strays.length ? `a group lists a check that is not in the list` : "", new Set(keys).size !== keys.length ? "two groups share a state" : ""].filter(Boolean).join("; ")
  );
  checks.equal("groups-tie-count", "The group counts add up to the number of checks in the list", given.length, groups.reduce((s, g) => s + g.count, 0));
  const groupBig = big(groups.map((g) => g.total));
  checks.that("groups-tie-total", "The group totals add up to the list total, to the cent", groupBig === totalBig, `groups: ${toDecimal(Number(groupBig))}; list: ${toDecimal(Number(totalBig))}`);
  const badGroups = groups.filter((g) => {
    const own = g.lines.map((i) => given[i]).filter((c) => c !== void 0);
    const ended = g.lines.filter((i) => lines[i]?.ended === true);
    const ahead = g.lines.filter((i) => lines[i]?.ended === false);
    const sumOf = (idx) => big(idx.map((i) => given[i]?.amount ?? 0));
    return own.length !== g.count || big(own.map((c) => c.amount)) !== BigInt(g.total) || ended.length !== g.endedCount || ahead.length !== g.aheadCount || sumOf(ended) !== BigInt(g.endedTotal) || sumOf(ahead) !== BigInt(g.aheadTotal) || (g.status === "dated" ? g.endedCount + g.aheadCount !== g.count || BigInt(g.endedTotal) + BigInt(g.aheadTotal) !== BigInt(g.total) : g.endedCount + g.aheadCount !== 0);
  }).map((g) => g.name);
  checks.that("group-totals", "Each group’s count and total are its own checks, split into ended and still ahead with nothing over or missing", badGroups.length === 0, `does not add up: ${badGroups.join(", ")}`);
  const wrongDate = [];
  const undated = [];
  given.forEach((c, i) => {
    const l = lines[i];
    if (!l) return;
    const st = bkEscheatState(c.state, table);
    if (st.status !== "dated") {
      if (l.years !== null || l.periodEnds !== null || l.daysFromAsOf !== null || l.ended !== null) undated.push(c.rowNumber);
      return;
    }
    let ok = false;
    try {
      const calc = dormancyPeriodEnd({ state: st.code, kind: c.kind, checkDate: c.date, asOf: input.asOf }, table);
      ok = calc.years === l.years && calc.periodEnds === l.periodEnds && calc.daysFromAsOf === l.daysFromAsOf && l.ended === calc.daysFromAsOf <= 0;
      if (ok && l.periodEnds !== null && l.years !== null && l.daysFromAsOf !== null) {
        const again = verifyDormancyPeriodEnd({ row: calc.row, kind: c.kind, checkDate: c.date, asOf: input.asOf, years: l.years, periodEnds: l.periodEnds, daysFromAsOf: l.daysFromAsOf }, table);
        ok = again.every((k) => k.passed || k.severity !== "error");
      }
    } catch {
      ok = false;
    }
    if (!ok) wrongDate.push(c.rowNumber);
  });
  checks.that(
    "dates-as-calculator",
    "Each check’s end date is the one the dormancy table’s calculator gives for its state, type and issue date, counted again a second way",
    wrongDate.length === 0,
    `differs for row(s) ${rowList(wrongDate)}`
  );
  checks.that("no-date-without-row", "A check whose state has no row in the table is given no date", undated.length === 0, `given a date with no row: row(s) ${rowList(undated)}`);
  if (input.statedTotal !== void 0) checks.cents("ties-stated-total", "The list ties to the outstanding-check total typed from the reconciliation", input.statedTotal, Number(totalBig));
  else checks.that("ties-stated-total", "The list ties to the outstanding-check total on the reconciliation", false, "No outstanding-check total was typed, so the list is tied to its own rows only.", "warning");
  if (input.fileTotal !== void 0) checks.cents("ties-file-total", "The list ties to the total line in the file", input.fileTotal, Number(totalBig));
  const noRow = groups.filter((g) => g.status !== "dated");
  checks.that(
    "states-with-rows",
    "Every check’s payee state has a row in the dormancy table",
    noRow.length === 0,
    `Listed with no date, never guessed: ${noRow.map((g) => `${g.status === "not-read" ? `${g.name} (not read for the table yet)` : g.status === "blank" ? "no payee state written" : `"${g.name}" (not a state or DC in the table)`}: ${g.count} check(s), ${formatUSD(g.total)}`).join("; ")}.`,
    "warning"
  );
  const excepted = groups.filter((g) => g.status === "dated" && g.lines.some((i) => given[i]?.kind === "vendor")).map((g) => findDormancyRow(g.code, table)).filter((row) => row !== void 0 && row.vendorException !== "");
  checks.that(
    "vendor-exception",
    "No vendor check is in a state whose row notes an exception for checks between businesses",
    excepted.length === 0,
    `The row notes an exception for checks between businesses in ${excepted.map((row) => refMemberName(REF_US_STATES_DC, row.code)).join(", ")}; the date shown is only the row’s period added to the issue date. ${excepted.map((row) => `${row.code}: ${row.vendorException}`).join(" ")}`,
    "warning"
  );
  return checks.all;
}
var STATUS_WORDS = {
  dated: "In the table",
  "not-read": "Not read for the table yet",
  "not-in-table": "Not a state or DC in the table",
  blank: "No payee state written"
};
var groupName = (g) => g.code ? `${g.name} (${g.code})` : g.name;
function bkEscheatGroupsTable(r) {
  return [
    ["Payee state", "Table row", "Checks", "Total", "Period ended by the as-of date", "Amount ended", "Still ahead", "Amount ahead", "First end date", "Last end date", "Annual report in the row", "Source"],
    ...r.groups.map((g) => [
      groupName(g),
      STATUS_WORDS[g.status],
      g.count,
      toDecimal(g.total),
      g.status === "dated" ? g.endedCount : "",
      g.status === "dated" ? toDecimal(g.endedTotal) : "",
      g.status === "dated" ? g.aheadCount : "",
      g.status === "dated" ? toDecimal(g.aheadTotal) : "",
      g.firstEnds ?? "",
      g.lastEnds ?? "",
      g.status === "dated" ? g.report ?? "Not read yet" : "",
      g.citation ? `${g.citation} (read ${g.checkedOn})` : ""
    ]),
    ["All checks", "", r.count, toDecimal(r.total), "", "", "", "", "", "", "", ""]
  ];
}
function bkEscheatLinesTable(r) {
  const rows = [];
  for (const g of r.groups) {
    const own = g.lines.map((i) => r.lines[i]).filter((l) => l !== void 0);
    own.sort((a, b) => (a.periodEnds ?? "").localeCompare(b.periodEnds ?? "") || a.rowNumber - b.rowNumber);
    for (const l of own) {
      rows.push([
        l.rowNumber,
        l.number,
        l.payee,
        groupName(g),
        l.kind === "vendor" ? "Vendor" : "Payroll",
        l.date,
        toDecimal(l.amount),
        l.years === null ? "" : l.years,
        l.periodEnds ?? "No row in the table",
        l.daysFromAsOf === null ? "" : l.daysFromAsOf,
        l.ended === null ? "" : l.ended ? "Ended" : "Ahead"
      ]);
    }
  }
  return [["File row", "Check number", "Payee", "Payee state", "Type", "Issue date", "Amount", "Years in the row", "Period ends", "Days from the as-of date", "By the as-of date"], ...rows];
}

export {
  BK_ESCHEAT_ROLES,
  BK_ESCHEAT_LABELS,
  BK_ESCHEAT_REQUIRED,
  bkEscheatGuessColumns,
  bkEscheatKind,
  bkReadOutstandingChecks,
  bkEscheatState,
  bkEscheatList,
  bkVerifyEscheatList,
  bkEscheatGroupsTable,
  bkEscheatLinesTable
};
