// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  bkCellToIsoDate
} from "./cells-2.mjs";
import {
  CheckList,
  decimalToCents,
  toDecimal
} from "./money.mjs";

// packages/core/src/bookkeeping/cardExportChecks.ts
var BK_CATEGORY_TURNED = /\b(reversal|reversed|reverse|returned|returns?|refunds?|refunded|adjustments?|waived?)\b/i;
function bkDateCell(raw, order) {
  const s = (raw ?? "").trim();
  try {
    return s === "" ? "" : bkCellToIsoDate(s, order);
  } catch {
    return s;
  }
}
var SCIENTIFIC = /^[+-]?\d+(\.\d+)?[eE][+-]?\d+$/;
function bkCardNumberLost(raw) {
  return SCIENTIFIC.test((raw ?? "").trim());
}
function bkLastFour(raw) {
  const s = (raw ?? "").trim();
  if (SCIENTIFIC.test(s)) return "";
  const digits = s.replace(/\D/g, "");
  return digits.length > 4 ? digits.slice(-4) : s;
}
function bkDateColumnUsed(base, rows, ownAt, ownName) {
  const at = base.mapping.columns.date;
  if (at === ownAt) return { name: ownName, own: true };
  const header = base.mapping.headerRow >= 0 ? (rows[base.mapping.headerRow]?.[at] ?? "").replace(/^﻿/, "").trim() : "";
  return { name: header || `column ${at + 1}`, own: false };
}
function bkDatedByNote(used, ownName, ownWhy, otherName) {
  return used.own ? `Each row is dated by its ${ownName}${ownWhy}; its ${otherName} is kept beside it with the days between.` : `Each row is dated by its ${used.name}, the date column chosen in place of the ${ownName}; the ${ownName} and the ${otherName} are both kept as the file writes them, with the days between.`;
}
function bkRowDirection(amount, kind) {
  const a = BigInt(amount);
  if (a === 0n) return null;
  if (kind === "bank") return a > 0n ? "in" : "out";
  return a > 0n ? "out" : "in";
}
var plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
function bkWordSignCheck(base, id, label, judge, severity = "error") {
  let judged = 0;
  const wrong = [];
  for (const r of base.rows) {
    const w = judge(r);
    const dir = bkRowDirection(r.amount, base.kind);
    if (!w || !dir) continue;
    judged++;
    if (w.expect !== dir) wrong.push(`row ${r.rowNumber} (${w.word})`);
  }
  const say = (d) => base.kind === "card" ? d === "in" ? "less owed" : "more owed" : d === "in" ? "money in" : "money out";
  const checks = new CheckList();
  checks.that(
    id,
    `${label} (${plural(judged, "row")} judged)`,
    wrong.length === 0,
    `${wrong.length} of ${judged} read the other way round; first: ${wrong[0] ?? ""}. On this reading ${say("out")} is ${base.kind === "card" ? "positive" : "negative"}; a row read the other way may mean a column or the sign choice is wrong.`,
    severity
  );
  return checks.all;
}
var isoDay = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 864e5;
};
function bkDatePairs(base, cells, words, dateOrder, datedBy) {
  const read = (raw) => {
    const s = raw.trim();
    if (s === "") return null;
    try {
      return bkCellToIsoDate(s, dateOrder);
    } catch {
      return null;
    }
  };
  const off = [];
  const pairs = base.rows.map((r) => {
    const c = cells(r);
    const a = read(c.first);
    const b = read(c.second);
    const days = a !== null && b !== null ? isoDay(b) - isoDay(a) : null;
    if (a === null) off.push(`row ${r.rowNumber} (${c.first.trim() === "" ? `no ${words.first}` : `${words.first} not a date`})`);
    else if (b === null) off.push(`row ${r.rowNumber} (${c.second.trim() === "" ? `no ${words.second}` : `${words.second} not a date`})`);
    else if (days !== null && days < 0) off.push(`row ${r.rowNumber} (${words.first} after ${words.second})`);
    return { rowNumber: r.rowNumber, first: a ?? c.first.trim(), second: b ?? c.second.trim(), days };
  });
  const checks = new CheckList();
  checks.that(
    "posting-dates",
    `Each ${words.first} is a date on or before its ${words.second} (${plural(pairs.length, "row")})`,
    off.length === 0,
    `${off.length} row(s) do not; first: ${off[0] ?? ""}. The rows are still dated by their ${datedBy}; both dates are kept as the file writes them.`,
    "warning"
  );
  return { pairs, checks: checks.all };
}
var BODY = /^(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d{1,2})?$/;
var STORED = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
function readCell(raw) {
  const s = (raw ?? "").trim().replace(/−/g, "-").replace(/^USD\s*/i, "").replace(/\s*USD$/i, "");
  if (s === "" || /^[-–—]+$/.test(s)) return null;
  let t = s.replace(/^\$\s*(?=\()/, "");
  let negative = false;
  let marked = false;
  let signs = 0;
  if (t.startsWith("(") && t.endsWith(")")) {
    negative = !negative;
    signs++;
    t = t.slice(1, -1).trim();
  }
  const mark = /\s*(CR|DR)$/i.exec(t);
  if (mark) {
    marked = true;
    signs++;
    t = t.slice(0, mark.index).trim();
  }
  if (t.endsWith("-")) {
    negative = !negative;
    signs++;
    t = t.slice(0, -1).trim();
  }
  for (const where of ["before", "after"]) {
    if (t.startsWith("-") || t.startsWith("+")) {
      if (t.startsWith("-")) negative = !negative;
      signs++;
      t = t.slice(1).trim();
    }
    if (where === "before" && t.startsWith("$")) t = t.slice(1).trim();
  }
  if (signs <= 1 && t !== "" && t !== "." && BODY.test(t)) {
    const [whole = "", frac = ""] = t.replace(/,/g, "").split(".");
    const size = BigInt(whole || "0") * 100n + BigInt((frac + "00").slice(0, 2));
    return { size, writing: marked ? "marked" : negative ? "negative" : "plain" };
  }
  if (STORED.test(s)) {
    const { cents, clean } = decimalToCents(s);
    if (!clean) return void 0;
    return { size: BigInt(cents < 0 ? -cents : cents), writing: s.startsWith("-") ? "negative" : "plain" };
  }
  return void 0;
}
function bkCellWriting(raw) {
  const r = readCell(raw);
  return r === null ? "blank" : r === void 0 ? "other" : r.writing;
}
function bkCellSize(raw) {
  const r = readCell(raw);
  return r === null || r === void 0 ? r : r.size;
}
function bkDebitCreditCheck(base, rows, cols, id, label) {
  const wrong = [];
  for (const r of base.rows) {
    const line = rows[r.rowNumber - 1] ?? [];
    const d = bkCellSize(line[cols.debit]);
    const c = bkCellSize(line[cols.credit]);
    if (d === void 0 || c === void 0) {
      wrong.push(r.rowNumber);
      continue;
    }
    const want = base.kind === "card" ? (d ?? 0n) - (c ?? 0n) : (c ?? 0n) - (d ?? 0n);
    if (BigInt(r.amount) !== want) wrong.push(r.rowNumber);
  }
  const checks = new CheckList();
  checks.that(id, `${label} (${plural(base.rows.length, "row")}, read again from the file's own cells)`, wrong.length === 0, `${wrong.length} row(s) are read otherwise; first: row ${wrong[0] ?? ""}. The Debit and Credit columns may be chosen the wrong way round.`);
  return checks.all;
}
function bkSignedCells(base, rows, col) {
  return base.rows.filter((r) => {
    const w = bkCellWriting(rows[r.rowNumber - 1]?.[col]);
    return w === "negative" || w === "marked";
  }).map((r) => r.rowNumber);
}
function bkDebitCreditCells(r, kind) {
  const a = r.amount;
  if (a === 0) return ["", "0.00"];
  const out = kind === "card" ? a > 0 : a < 0;
  const size = a < 0 ? -a : a;
  return out ? [toDecimal(size), ""] : ["", toDecimal(size)];
}

export {
  BK_CATEGORY_TURNED,
  bkDateCell,
  bkCardNumberLost,
  bkLastFour,
  bkDateColumnUsed,
  bkDatedByNote,
  bkWordSignCheck,
  bkDatePairs,
  bkDebitCreditCheck,
  bkSignedCells,
  bkDebitCreditCells
};
