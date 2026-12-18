// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  scaledFormat
} from "./sheetInput.mjs";
import {
  CheckList
} from "./money.mjs";

// packages/core/src/bookkeeping/duplicatesCheck.ts
function sameWords(description) {
  if (typeof description !== "string") return "";
  return description.split(/\s+/).filter((word) => word !== "").join(" ").toLowerCase();
}
function dayCount(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const year = BigInt(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const leap = year % 400n === 0n || year % 4n === 0n && year % 100n !== 0n;
  const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const length = lengths[month - 1];
  if (year < 1n || length === void 0 || day < 1 || day > length) return null;
  let days = BigInt(day);
  for (let i = 0; i < month - 1; i++) days += BigInt(lengths[i] ?? 0);
  const past = year - 1n;
  return past * 365n + past / 4n - past / 100n + past / 400n + days;
}
function whole(n) {
  return typeof n === "number" && Number.isSafeInteger(n) ? BigInt(n) : null;
}
var usd = (cents) => `${cents < 0n ? "-" : ""}$${scaledFormat(cents < 0n ? -cents : cents, 2)}`;
function rowList(numbers) {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  const shown = sorted.slice(0, 20).join(", ");
  return sorted.length > 20 ? `${shown} and ${sorted.length - 20} more` : shown;
}
function addTo(lists, key, item) {
  const list = lists.get(key);
  if (list) list.push(item);
  else lists.set(key, [item]);
}
function bkVerifyDuplicates(input, report) {
  const checks = new CheckList();
  const typedDays = whole(input.nearDays);
  const days = typedDays !== null && typedDays > 0n ? typedDays : 0n;
  const facts = [];
  const byNumber = /* @__PURE__ */ new Map();
  const unreadable = [];
  for (const row of input.rows) {
    const fact = { rowNumber: row.rowNumber, date: row.date, day: dayCount(row.date), words: sameWords(row.description), cents: whole(row.amount) };
    const own = Number.isSafeInteger(row.rowNumber) && row.rowNumber >= 1 && !byNumber.has(row.rowNumber);
    if (own) byNumber.set(row.rowNumber, fact);
    if (!own || fact.day === null || fact.cents === null) unreadable.push(row.rowNumber);
    facts.push(fact);
  }
  checks.that("bk-dup-readable", "Every row has a real calendar date, an amount in whole cents, and a row number of its own", unreadable.length === 0, `not so for row(s) ${rowList(unreadable)}`);
  const kinds = [
    ["exact", report.exactGroups],
    ["near", report.nearGroups]
  ];
  const groupOf = /* @__PURE__ */ new Map();
  const twice = [];
  const strangers = [];
  const labels = /* @__PURE__ */ new Set();
  let labelClash = false;
  for (const [kind, list] of kinds) {
    for (const group of list) {
      if (group.label === "" || labels.has(group.label)) labelClash = true;
      labels.add(group.label);
      for (const n of group.rowNumbers) {
        if (!byNumber.has(n)) strangers.push(n);
        if (groupOf.has(n)) twice.push(n);
        else groupOf.set(n, { kind, group });
      }
    }
  }
  const groupAt = (f) => byNumber.get(f.rowNumber) === f ? groupOf.get(f.rowNumber)?.group : void 0;
  const timesShown = /* @__PURE__ */ new Map();
  for (const shown of report.rows) timesShown.set(shown.rowNumber, (timesShown.get(shown.rowNumber) ?? 0) + 1);
  const shownAt = /* @__PURE__ */ new Map();
  for (const shown of report.rows) shownAt.set(shown.rowNumber, shown);
  const missing = [];
  const repeated = [];
  const changed = [];
  const mislabelled = [];
  for (const row of input.rows) {
    const shown = shownAt.get(row.rowNumber);
    if (!shown) {
      missing.push(row.rowNumber);
      continue;
    }
    if (timesShown.get(row.rowNumber) !== 1) repeated.push(row.rowNumber);
    if (shown.date !== row.date || shown.description !== row.description || shown.amount !== row.amount) changed.push(row.rowNumber);
    const at = groupOf.get(row.rowNumber);
    if (shown.list !== (at ? at.kind : "none") || shown.group !== (at ? at.group.label : "")) mislabelled.push(row.rowNumber);
  }
  const added = report.rows.filter((shown) => !byNumber.has(shown.rowNumber)).map((shown) => shown.rowNumber);
  const sameOrder = report.rows.length === input.rows.length && input.rows.every((row, i) => report.rows[i]?.rowNumber === row.rowNumber);
  const everyRow = [
    missing.length ? `row(s) ${rowList(missing)} are missing from the result` : "",
    repeated.length ? `row(s) ${rowList(repeated)} are in the result more than once` : "",
    added.length ? `the result has row(s) ${rowList(added)}, which are not rows of the file` : "",
    changed.length ? `row(s) ${rowList(changed)} are not shown as they were read` : "",
    mislabelled.length ? `row(s) ${rowList(mislabelled)} carry a list or group other than the one they are in` : "",
    twice.length ? `row(s) ${rowList(twice)} are in more than one group` : "",
    strangers.length ? `the groups name row(s) ${rowList(strangers)}, which are not rows of the file` : "",
    labelClash ? "two groups have the same label, or a group has none" : "",
    missing.length + repeated.length + added.length === 0 && !sameOrder ? "the rows are not in the order of the file" : ""
  ].filter(Boolean);
  checks.that("bk-dup-every-row", "Every row of the file is in exactly one of the three lists, shown as it was read", everyRow.length === 0, everyRow.join("; "));
  checks.add({
    id: "bk-dup-days",
    label: "The number of days used for near repeats is the number you typed (blank is 0)",
    passed: typedDays !== null && typedDays >= 0n && report.nearDays === input.nearDays,
    severity: "error",
    expected: String(input.nearDays),
    actual: String(report.nearDays)
  });
  const members = (g) => {
    const out = [];
    for (const n of g.rowNumbers) {
      const f = byNumber.get(n);
      if (!f) return null;
      out.push(f);
    }
    return out;
  };
  const badExact = [];
  for (const g of report.exactGroups) {
    const rows = members(g);
    const first = rows?.[0];
    const sound = g.kind === "exact" && rows !== null && first !== void 0 && rows.length >= 2 && first.day !== null && first.cents !== null && rows.every((f, i) => f.date === first.date && f.cents === first.cents && f.words === first.words && (i === 0 || f.rowNumber > (rows[i - 1]?.rowNumber ?? f.rowNumber))) && whole(g.amount) === first.cents && g.firstDate === first.date && g.lastDate === first.date && sameWords(g.description) === first.words;
    if (!sound) badExact.push(g.label);
  }
  checks.that("bk-dup-exact-agree", "Every exact group has two or more rows with the same date, the same amount, and the same description", badExact.length === 0, `not so for ${badExact.join(", ")}`);
  const sameDate = /* @__PURE__ */ new Map();
  for (const f of facts) addTo(sameDate, JSON.stringify([f.date, String(f.cents), f.words]), f);
  const apart = [];
  for (const list of sameDate.values()) {
    const at = list[0] ? groupAt(list[0]) : void 0;
    if (list.length < 2) continue;
    if (!at || list.some((f) => groupAt(f) !== at)) for (const f of list) apart.push(f.rowNumber);
  }
  checks.that("bk-dup-exact-complete", "No two rows outside the same group have the same date, amount, and description", apart.length === 0, `row(s) ${rowList(apart)} agree on all three and are not in one group together`);
  if (days > 0n) {
    const badNear = [];
    for (const g of report.nearGroups) {
      const rows = members(g);
      const first = rows?.[0];
      const last = rows?.[rows.length - 1];
      let sound = g.kind === "near" && rows !== null && first !== void 0 && last !== void 0 && rows.length >= 2 && first.cents !== null && first.day !== null && last.day !== null && last.day > first.day;
      if (sound && rows && first && last) {
        let before;
        for (const f of rows) {
          if (f.day === null || f.cents !== first.cents || f.words !== first.words) sound = false;
          if (before && f.day !== null && before.day !== null) {
            const gap = f.day - before.day;
            if (gap < 0n || gap > days || gap === 0n && f.rowNumber <= before.rowNumber) sound = false;
          }
          before = f;
        }
        if (whole(g.amount) !== first.cents || g.firstDate !== first.date || g.lastDate !== last.date || sameWords(g.description) !== first.words) sound = false;
      }
      if (!sound) badNear.push(g.label);
    }
    checks.that(
      "bk-dup-near-agree",
      "Every near group has two or more rows with the same amount and description, on more than one date, each within the typed number of days of the row before it",
      badNear.length === 0,
      `not so for ${badNear.join(", ")}`
    );
    const dated = (f) => f.day !== null;
    const alike = /* @__PURE__ */ new Map();
    for (const f of facts) {
      if (dated(f)) addTo(alike, JSON.stringify([String(f.cents), f.words]), f);
    }
    const apartNear = [];
    for (const list of alike.values()) {
      if (list.length < 2) continue;
      list.sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
      const dates = [];
      for (const f of list) {
        const current = dates[dates.length - 1];
        if (current && current[0] && current[0].day === f.day) current.push(f);
        else dates.push([f]);
      }
      for (let i = 1; i < dates.length; i++) {
        const earlier = dates[i - 1] ?? [];
        const later = dates[i] ?? [];
        const a = earlier[0];
        const b = later[0];
        if (!a || !b || b.day - a.day > days) continue;
        const both = [...earlier, ...later];
        const at = groupAt(a);
        if (!at || both.some((f) => groupAt(f) !== at)) for (const f of both) apartNear.push(f.rowNumber);
      }
    }
    checks.that(
      "bk-dup-near-complete",
      "No two rows outside the same group have the same amount and description on different dates within the typed number of days of each other",
      apartNear.length === 0,
      `row(s) ${rowList(apartNear)} are that close and are not in one group together`
    );
  } else {
    checks.that("bk-dup-near-off", "No number of days was typed, so no near group is listed", report.nearGroups.length === 0, `${report.nearGroups.length} near group(s) are listed`);
  }
  const badLater = [];
  const laterOf = (list) => {
    const total = { rows: 0n, cents: 0n };
    for (const g of list) {
      let first;
      let count = 0n;
      let sum = 0n;
      for (const n of g.rowNumbers) {
        const f = byNumber.get(n);
        if (!f) continue;
        count += 1n;
        sum += f.cents ?? 0n;
        const day = f.day ?? 0n;
        const firstDay = first?.day ?? 0n;
        if (!first || day < firstDay || day === firstDay && f.rowNumber < first.rowNumber) first = f;
      }
      const rows = count > 0n ? count - 1n : 0n;
      const cents = first ? sum - (first.cents ?? 0n) : 0n;
      if (whole(g.laterRows) !== rows || whole(g.laterAmount) !== cents) badLater.push(g.label);
      total.rows += rows;
      total.cents += cents;
    }
    return total;
  };
  const same = (shown, tally) => whole(shown.rows) === tally.rows && whole(shown.amount) === tally.cents;
  const said = (shown) => {
    const cents = whole(shown.amount);
    return `${shown.rows} row(s), ${cents === null ? String(shown.amount) : usd(cents)}`;
  };
  const readded = (tally) => `${tally.rows} row(s), ${usd(tally.cents)}`;
  const exactLater = laterOf(report.exactGroups);
  const nearLater = laterOf(report.nearGroups);
  const t = report.totals;
  const laterDetail = [
    badLater.length ? `the figures on ${badLater.join(", ")} are not its rows re-added` : "",
    same(t.exactLater, exactLater) ? "" : `exact groups re-add to ${readded(exactLater)}, shown ${said(t.exactLater)}`,
    same(t.nearLater, nearLater) ? "" : `near groups re-add to ${readded(nearLater)}, shown ${said(t.nearLater)}`
  ].filter(Boolean);
  checks.that("bk-dup-later-totals", "The rows and dollars in the second and later rows of each group, re-added from the rows, equal the totals shown", laterDetail.length === 0, laterDetail.join("; "));
  const lists = { exact: { rows: 0n, cents: 0n }, near: { rows: 0n, cents: 0n }, none: { rows: 0n, cents: 0n }, file: { rows: 0n, cents: 0n } };
  for (const f of facts) {
    const at = byNumber.get(f.rowNumber) === f ? groupOf.get(f.rowNumber) : void 0;
    for (const tally of [lists[at ? at.kind : "none"], lists.file]) {
      tally.rows += 1n;
      tally.cents += f.cents ?? 0n;
    }
  }
  const shownRows = [t.exact.rows, t.near.rows, t.none.rows].map(whole);
  const shownCents = [t.exact.amount, t.near.amount, t.none.amount].map(whole);
  const sumOf = (values) => values.reduce((n, v) => n === null || v === null ? null : n + v, 0n);
  const listDetail = [
    same(t.exact, lists.exact) ? "" : `exact repeats re-add to ${readded(lists.exact)}, shown ${said(t.exact)}`,
    same(t.near, lists.near) ? "" : `near repeats re-add to ${readded(lists.near)}, shown ${said(t.near)}`,
    same(t.none, lists.none) ? "" : `rows with no repeat found re-add to ${readded(lists.none)}, shown ${said(t.none)}`,
    same(t.file, lists.file) ? "" : `the file re-adds to ${readded(lists.file)}, shown ${said(t.file)}`,
    sumOf(shownRows) === lists.file.rows && sumOf(shownCents) === lists.file.cents ? "" : `the three lists shown do not add up to the file's ${readded(lists.file)}`
  ].filter(Boolean);
  checks.that("bk-dup-list-totals", "The three lists, re-added from the rows, equal the totals shown and add up to the file: rows and dollars", listDetail.length === 0, listDetail.join("; "));
  const blank = facts.filter((f) => f.words === "").map((f) => f.rowNumber);
  checks.that("bk-dup-blank-descriptions", "Every row has a description", blank.length === 0, `${blank.length} row(s) have no description and are compared on date and amount only: row(s) ${rowList(blank)}`, "warning");
  return checks.all;
}

export {
  bkVerifyDuplicates
};
