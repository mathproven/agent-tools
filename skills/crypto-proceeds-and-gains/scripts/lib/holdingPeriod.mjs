// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  CheckList,
  formatUSD,
  pmCellToCents,
  pmCellToIsoDate,
  sheetCell,
  sheetDataRows,
  sheetGuessColumns,
  sheetIsTotalWord,
  sheetNormalizeHeader,
  sum,
  toDecimal
} from "./sheetInput.mjs";

// packages/core/src/crypto/holdingPeriod.ts
var CX_HELD_ROLES = ["asset", "quantity", "acquired", "disposed", "proceeds", "basis", "gain", "term"];
var CX_HELD_LABELS = {
  asset: "Asset",
  quantity: "Quantity",
  acquired: "Date acquired",
  disposed: "Date disposed",
  proceeds: "Proceeds",
  basis: "Cost basis",
  gain: "Gain or loss listed in the file",
  term: "Holding period listed in the file (short or long)"
};
var SYNONYMS = {
  // "symbol" before "currency": in a report that has both, the currency column holds the dollar, not the asset.
  asset: ["asset", "symbol", "currency", "coin", "ticker", "token", "description", "asset name"],
  quantity: ["quantity", "qty", "units", "amount", "size", "quantity sold", "volume"],
  acquired: ["date acquired", "acquired", "acquisition date", "date bought", "buy date", "purchase date", "date purchased", "open date", "received date"],
  disposed: ["date disposed", "disposed", "date sold", "sale date", "sell date", "disposal date", "date of sale", "close date", "sold date", "date of disposition", "disposition date"],
  proceeds: ["proceeds", "gross proceeds", "sale proceeds", "proceeds usd", "amount received"],
  basis: ["cost basis", "basis", "cost basis usd", "cost"],
  gain: ["gain or loss", "gain loss", "gains losses", "realized gain", "realized gain loss", "gain", "profit", "profit loss"],
  term: ["holding period", "term", "short long", "short term long term", "short or long term", "long or short term", "holding term", "term type", "gain type"]
};
var NOT_A_TERM = /\b(?:days?|dates?|gains?|loss(?:es)?|proceeds|cost|basis|amount|usd|value|price)\b/;
var AN_AMOUNT = /^[(+\-−]?\s*\$?\s*[(+\-−]?\s*(?:\d[\d,]*(?:\.\d*)?|\.\d+)\s*\)?$/;
function cxGuessHeldColumns(rows, atHeaderRow) {
  const m = sheetGuessColumns(rows, CX_HELD_ROLES, SYNONYMS, atHeaderRow);
  const col = m.columns.term;
  if (col >= 0) {
    const name = sheetNormalizeHeader(rows[m.headerRow]?.[col] ?? "");
    const money = rows.slice(m.headerRow + 1).some((r) => AN_AMOUNT.test((r[col] ?? "").trim()));
    if (name !== "gain type" && NOT_A_TERM.test(name) || money) m.columns.term = -1;
  }
  return m;
}
var NEGATED = /\b(?:not|non|no|never|isn t)\s+(?:(?:a|the)\s+)?(?:short|long|shortterm|longterm|one|1|more|less|over|under|within)\b/;
var DENIES_LONG = /\b(?:not|no|never|less|under|within|shorter|before)\s+(?:\S+\s+)?(?:long|longer|longterm|over|more|beyond|exceeding|after)\b/;
var KNOWN_SHORT = ["one year or less", "1 year or less", "held one year or less", "held 1 year or less", "less than one year", "less than 1 year", "under one year", "under 1 year", "within one year", "within 1 year"];
function cxHeldFromLabel(text) {
  const t = sheetNormalizeHeader(text);
  if (KNOWN_SHORT.includes(t)) return "year-or-less";
  if (t === "" || NEGATED.test(t) || DENIES_LONG.test(t)) return null;
  const short = /\bshort(?:term)?\b/.test(t) || t === "st" || /\b(?:one|1) year or less\b|\b(?:less than|under|within) (?:one|1) year\b/.test(t);
  const long = /\blong(?:term)?\b/.test(t) || t === "lt" || /\b(?:more than|longer than|over) (?:one|1) year\b/.test(t);
  if (short === long) return null;
  return short ? "year-or-less" : "over-a-year";
}
function cxHeldReportTitle(rows, headerRow) {
  for (let i = 0; i < headerRow; i++) {
    const cells = (rows[i] ?? []).map((c) => c.trim()).filter((c) => c !== "");
    if (cells.length !== 1) continue;
    const m = /^capital\s+gains?\s+report(?:\s+(?:for\s+)?(\d{4}))?$/i.exec(cells[0]);
    if (m) return { rowNumber: i + 1, year: m[1] ? Number(m[1]) : null };
  }
  return null;
}
var SHORT_DATE = /^(\d{1,2})([-/.])(\d{1,2})\2(\d{4}|\d{2})(?:\s|T|$)/;
function cxHeldForm(rows, mapping) {
  const c = mapping.columns;
  let comma = 0;
  let point = 0;
  let firstOver = false;
  let middleOver = false;
  for (const { cells } of sheetDataRows(rows, mapping.headerRow)) {
    for (const col of [c.proceeds, c.basis, c.gain]) {
      const body = /\d[\d.,]*/.exec(sheetCell(cells, col))?.[0] ?? "";
      if (/^(?:\d{1,3}(?:\.\d{3})+|\d+),\d{1,2}$/.test(body)) comma++;
      else if (/^\d+\.\d{1,2}$/.test(body) || /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(body)) point++;
    }
    for (const col of [c.acquired, c.disposed]) {
      const m = SHORT_DATE.exec(sheetCell(cells, col));
      if (!m) continue;
      if (Number(m[1]) > 12 && m[4].length === 4) firstOver = true;
      if (Number(m[3]) > 12) middleOver = true;
    }
  }
  return { decimalComma: comma > 0 && point === 0, dayFirst: firstOver && !middleOver };
}
function fromDecimalComma(raw) {
  const m = /\d[\d.,]*/.exec(raw);
  if (!m) return raw;
  if (!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?$/.test(m[0])) throw new Error(`not an amount with a decimal comma: "${raw}"`);
  return raw.slice(0, m.index) + m[0].replace(/\./g, "").replace(",", ".") + raw.slice(m.index + m[0].length);
}
var HEADER_CURRENCIES = /* @__PURE__ */ new Set(["USD", "EUR", "GBP", "CAD", "AUD", "NZD", "CHF", "JPY", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "INR", "SGD", "HKD", "ZAR", "BRL", "MXN", "TRY", "KRW"]);
function headerCurrency(header, columns) {
  const named = /* @__PURE__ */ new Set();
  for (const col of columns) {
    for (const word of (header[col] ?? "").toUpperCase().split(/[^A-Z]+/)) if (HEADER_CURRENCIES.has(word)) named.add(word);
  }
  return [...named].sort().join("/");
}
var VARIOUS = /^various$/i;
function cxExtractHeldRows(rows, mapping) {
  const c = mapping.columns;
  for (const role of ["acquired", "disposed", "proceeds", "basis"]) if (c[role] < 0) throw new Error(`Choose the column that holds: ${CX_HELD_LABELS[role]}.`);
  const form = cxHeldForm(rows, mapping);
  const currency = headerCurrency(rows[mapping.headerRow] ?? [], [c.proceeds, c.basis]);
  const out = { rows: [], problems: [], skipped: [], fileTotal: null, title: cxHeldReportTitle(rows, mapping.headerRow), form };
  const cents = (text) => pmCellToCents(form.decimalComma ? fromDecimalComma(text) : text);
  const date = (text) => {
    const short = SHORT_DATE.exec(text.trim());
    if (short && short[4].length === 2 && (form.dayFirst || Number(short[1]) > 12)) {
      throw new Error(`a date with a two-digit year whose order cannot be told: "${text}" (it may be written day, month, year or year, month, day)`);
    }
    if (short && form.decimalComma && !form.dayFirst && Number(short[1]) <= 12 && Number(short[3]) <= 12) {
      throw new Error(`a date whose day and month cannot be told apart: "${text}" (the file writes amounts with decimal commas, its dates do not show that it is written day first, and both numbers are 12 or under, so either could be the day)`);
    }
    return pmCellToIsoDate(text, form.dayFirst ? "dmy" : "mdy");
  };
  const optional = (text) => {
    if (!text) return null;
    try {
      return cents(text);
    } catch {
      return null;
    }
  };
  for (const { rowNumber, cells } of sheetDataRows(rows, mapping.headerRow)) {
    const acquiredText = sheetCell(cells, c.acquired);
    const disposedText = sheetCell(cells, c.disposed);
    const proceedsText = sheetCell(cells, c.proceeds);
    const basisText = sheetCell(cells, c.basis);
    const gainText = sheetCell(cells, c.gain);
    if (!acquiredText && !disposedText) {
      if (cells.some(sheetIsTotalWord)) {
        out.fileTotal ??= { rowNumber, proceeds: optional(proceedsText), costBasis: optional(basisText), gain: optional(gainText) };
        out.skipped.push({ rowNumber, reason: "total line" });
        continue;
      }
      if (!proceedsText && !basisText) {
        out.skipped.push({ rowNumber, reason: "no dates and no amounts" });
        continue;
      }
    }
    try {
      if (!acquiredText) throw new Error("no date acquired");
      if (!disposedText) throw new Error("no date disposed");
      if (!proceedsText) throw new Error("no proceeds");
      if (!basisText) throw new Error("no cost basis");
      const termText = c.term >= 0 ? sheetCell(cells, c.term) : "";
      const various = VARIOUS.test(acquiredText);
      if (various && cxHeldFromLabel(termText) === null) {
        throw new Error('the date acquired is "Various" (lots bought on several dates) and the row lists no holding period that reads as short or long term, so it cannot be placed in a group; no date is made up for it');
      }
      out.rows.push({
        rowNumber,
        asset: sheetCell(cells, c.asset).toUpperCase(),
        quantity: sheetCell(cells, c.quantity),
        acquired: various ? null : date(acquiredText),
        disposed: date(disposedText),
        proceeds: cents(proceedsText),
        costBasis: cents(basisText),
        listedGain: gainText ? cents(gainText) : null,
        ...c.term >= 0 ? { listedTerm: termText } : {},
        ...currency ? { currency } : {},
        ...form.decimalComma ? { decimalComma: true } : {},
        ...form.dayFirst ? { dayFirst: true } : {}
      });
    } catch (err) {
      out.problems.push({ rowNumber, reason: err instanceof Error ? err.message : "could not be read" });
    }
  }
  return out;
}
function cxHeldFormChecks(x) {
  const checks = new CheckList();
  const read = [x.form.decimalComma ? 'amounts with a decimal comma ("1.061,40" read as 1,061.40)' : "", x.form.dayFirst ? 'dates day first ("21/07/2025" read as 21 July 2025)' : ""].filter(Boolean);
  const shown = [x.form.decimalComma ? "no amount in it is written with a decimal point" : "", x.form.dayFirst ? "some of its dates start with a number above 12 and none has one in the middle" : ""].filter(Boolean);
  if (read.length > 0) {
    checks.that(
      "hp-read-form",
      "Amounts are written with a decimal point and dates month first, as the plain reading takes them",
      false,
      `The file writes ${read.join(" and ")}, as its own cells show: ${shown.join(", and ")}. It was read that way.`,
      "warning"
    );
  }
  return checks.all;
}
var CX_HELD_NAMES = {
  "year-or-less": "One year or less",
  "over-a-year": "More than one year"
};
function fields(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new Error(`Not a date written as YYYY-MM-DD: "${date}".`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}
var isLeap = (year) => year % 4 === 0 && year % 100 !== 0 || year % 400 === 0;
var monthLength = (year, month) => month === 2 ? isLeap(year) ? 29 : 28 : [4, 6, 9, 11].includes(month) ? 30 : 31;
var write = (y, m, d) => `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
function cxOverAYearFrom(acquired) {
  let [y, m, d] = fields(acquired);
  if (d < monthLength(y, m)) d += 1;
  else if (m < 12) [m, d] = [m + 1, 1];
  else [y, m, d] = [y + 1, 1, 1];
  y += 1;
  if (m === 2 && d === 29 && !isLeap(y)) [m, d] = [3, 1];
  return write(y, m, d);
}
function cxDayNumber(date) {
  const [year, month, day] = fields(date);
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const dayOfYear = Math.floor((153 * (month > 2 ? month - 3 : month + 9) + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}
function cxOverAYearByDays(acquired, disposed) {
  const [y, m, d] = fields(acquired);
  const anniversary = m === 2 && d === monthLength(y, 2) ? write(y + 1, 2, monthLength(y + 1, 2)) : write(y + 1, m, d);
  return cxDayNumber(disposed) - cxDayNumber(acquired) > cxDayNumber(anniversary) - cxDayNumber(acquired);
}
var signedUSD = (cents) => `${cents > 0 ? "+" : ""}${formatUSD(cents)}`;
function listRows(rows) {
  return `row(s) ${rows.slice(0, 20).join(", ")}${rows.length > 20 ? ` and ${rows.length - 20} more` : ""}`;
}
function cxHoldingPeriodSplit(rows, fileTotal = null) {
  for (const r of rows) {
    if (!Number.isSafeInteger(r.proceeds) || !Number.isSafeInteger(r.costBasis)) throw new Error(`Row ${r.rowNumber}: proceeds and cost basis must be whole numbers of cents.`);
    if (r.listedGain !== null && !Number.isSafeInteger(r.listedGain)) throw new Error(`Row ${r.rowNumber}: the gain or loss must be a whole number of cents.`);
    if (r.acquired === null) {
      if (cxHeldFromLabel(r.listedTerm ?? "") === null) throw new Error(`Row ${r.rowNumber}: the date acquired is Various and no holding period label places the row; no date is made up for it.`);
    } else fields(r.acquired);
    fields(r.disposed);
  }
  const lines = rows.map((r) => ({
    ...r,
    daysHeld: r.acquired === null ? null : cxDayNumber(r.disposed) - cxDayNumber(r.acquired),
    held: r.acquired === null ? cxHeldFromLabel(r.listedTerm ?? "") : r.disposed >= cxOverAYearFrom(r.acquired) ? "over-a-year" : "year-or-less",
    gain: r.proceeds - r.costBasis
  }));
  const group = (held) => {
    const mine = lines.filter((l) => l.held === held);
    return { held, count: mine.length, proceeds: sum(mine.map((l) => l.proceeds)), costBasis: sum(mine.map((l) => l.costBasis)), gain: sum(mine.map((l) => l.gain)) };
  };
  const groups = [group("year-or-less"), group("over-a-year")];
  const totalProceeds = groups[0].proceeds + groups[1].proceeds;
  const totalCostBasis = groups[0].costBasis + groups[1].costBasis;
  const totalGain = groups[0].gain + groups[1].gain;
  const result = { lines, groups, totalProceeds, totalCostBasis, totalGain };
  return { ...result, checks: cxVerifyHoldingPeriod(rows, fileTotal, result) };
}
function cxVerifyHoldingPeriod(rows, fileTotal, r) {
  const checks = new CheckList();
  const same = r.lines.length === rows.length && rows.every((row, i) => {
    const l = r.lines[i];
    return l.rowNumber === row.rowNumber && l.acquired === row.acquired && l.disposed === row.disposed && l.proceeds === row.proceeds && l.costBasis === row.costBasis;
  });
  checks.that("hp-rows", "The result has every row of the file once, with the dates and amounts read from it", same);
  const dated = rows.filter((x) => x.acquired !== null);
  const backwards = dated.filter((x) => x.disposed < x.acquired).map((x) => x.rowNumber);
  checks.that("hp-dates", "Every row was acquired on or before the date it was disposed", backwards.length === 0, `Disposed before acquired: ${listRows(backwards)}`);
  const disagree = r.lines.filter((l) => l.acquired !== null && l.held === "over-a-year" !== cxOverAYearByDays(l.acquired, l.disposed)).map((l) => l.rowNumber);
  checks.that("hp-two-ways", "The one-year line worked out from calendar dates and from day counts puts every row in the same group", disagree.length === 0, `The two ways differ on ${listRows(disagree)}`);
  const various = rows.filter((x) => x.acquired === null);
  if (various.length > 0) {
    const placed = new Map(r.lines.map((l) => [l.rowNumber, l.held]));
    const off2 = various.filter((x) => {
      const over = labelSecondWay(x.listedTerm ?? "");
      return over === null || placed.get(x.rowNumber) !== (over ? "over-a-year" : "year-or-less");
    });
    checks.that(
      "hp-various",
      "Every row has a date acquired to count the days from",
      false,
      `On ${various.length} row(s) the date acquired is written "Various" (a lot sold out of purchases made on several dates). No date is made up for them: each is placed by the holding period the file itself lists for it, which this page cannot check against the one-year line. ${listRows(various.map((x) => x.rowNumber))}`,
      "warning"
    );
    checks.that("hp-various-label", 'Every row acquired on "Various" dates is in the group its own holding period label names, read a second way', off2.length === 0, `Not so on ${listRows(off2.map((x) => x.rowNumber))}`);
  }
  const badGain = r.lines.filter((l) => l.gain !== l.proceeds - l.costBasis).map((l) => l.rowNumber);
  checks.that("hp-row-gain", "Gain or loss is proceeds minus cost basis on every row", badGain.length === 0, `Not so on ${listRows(badGain)}`);
  checks.equal("hp-once", "Every row is in exactly one group: the two row counts add up to the number of rows", rows.length, r.groups[0].count + r.groups[1].count);
  let allProceeds = 0n;
  let allBasis = 0n;
  for (const g of r.groups) {
    const over = g.held === "over-a-year";
    let count = 0;
    let proceeds = 0n;
    let basis = 0n;
    for (const row of rows) {
      if ((row.acquired === null ? labelSecondWay(row.listedTerm ?? "") : cxOverAYearByDays(row.acquired, row.disposed)) !== over) continue;
      count++;
      proceeds += BigInt(row.proceeds);
      basis += BigInt(row.costBasis);
    }
    allProceeds += proceeds;
    allBasis += basis;
    const name = CX_HELD_NAMES[g.held];
    checks.equal(`hp-count-${g.held}`, `${name}: the row count equals the rows counted a second way`, count, g.count);
    checks.cents(`hp-proceeds-${g.held}`, `${name}: proceeds equal the rows added a second way`, Number(proceeds), g.proceeds);
    checks.cents(`hp-basis-${g.held}`, `${name}: cost basis equals the rows added a second way`, Number(basis), g.costBasis);
    checks.cents(`hp-gain-${g.held}`, `${name}: gain or loss equals proceeds minus cost basis`, Number(proceeds - basis), g.gain);
  }
  checks.cents("hp-total-proceeds", "Total proceeds equal the proceeds of the two groups", Number(allProceeds), r.totalProceeds);
  checks.cents("hp-total-basis", "Total cost basis equals the cost basis of the two groups", Number(allBasis), r.totalCostBasis);
  checks.cents("hp-total-gain", "Total gain or loss equals total proceeds minus total cost basis", Number(allProceeds - allBasis), r.totalGain);
  const listed = rows.filter((x) => x.listedGain !== null);
  const off = (x) => BigInt(x.listedGain) - (BigInt(x.proceeds) - BigInt(x.costBasis));
  const centRows = listed.filter((x) => off(x) === 1n || off(x) === -1n);
  if (listed.length > 0) {
    const far = listed.filter((x) => off(x) > 1n || off(x) < -1n).map((x) => x.rowNumber);
    const high = centRows.filter((x) => off(x) === 1n).length;
    const low = centRows.length - high;
    checks.that("hp-listed-gain", `The gain or loss the file lists on ${listed.length} row(s) equals proceeds minus cost basis on each, to within one cent`, far.length === 0, `The file's figure differs by more than one cent on ${listRows(far)}`);
    checks.that(
      "hp-listed-gain-rounding",
      "The gain or loss the file lists equals proceeds minus cost basis to the cent on every row",
      centRows.length === 0,
      `On ${centRows.length} row(s) the file's figure is one cent off proceeds minus cost basis: ${high} one cent high and ${low} one cent low, a net difference of ${signedUSD(high - low)} (the file's gains less this page's), as when a program rounds a gain it works out from figures it does not print. The gain or loss on this page is proceeds minus cost basis on every row. ${listRows(centRows.map((x) => x.rowNumber))}`,
      "warning"
    );
  }
  if (fileTotal) {
    if (fileTotal.proceeds !== null) checks.cents("hp-file-proceeds", `Proceeds on the file's own total line (row ${fileTotal.rowNumber}) equal the proceeds of the rows`, fileTotal.proceeds, r.totalProceeds);
    if (fileTotal.costBasis !== null) checks.cents("hp-file-basis", `Cost basis on the file's own total line (row ${fileTotal.rowNumber}) equals the cost basis of the rows`, fileTotal.costBasis, r.totalCostBasis);
    if (fileTotal.gain !== null) {
      let ownGains = 0n;
      let rowProceeds = 0n;
      let rowBasis = 0n;
      for (const x of rows) {
        ownGains += x.listedGain !== null ? BigInt(x.listedGain) : BigInt(x.proceeds) - BigInt(x.costBasis);
        rowProceeds += BigInt(x.proceeds);
        rowBasis += BigInt(x.costBasis);
      }
      const written = BigInt(fileTotal.gain);
      checks.that(
        "hp-file-gain",
        `Gain or loss on the file's own total line (row ${fileTotal.rowNumber}) equals the gains the file gives its rows, added up, or its total proceeds less its total cost basis`,
        written === ownGains || written === rowProceeds - rowBasis,
        `The total line says ${formatUSD(fileTotal.gain)}; the file's own gains add up to ${formatUSD(Number(ownGains))}, and its proceeds less cost basis is ${formatUSD(Number(rowProceeds - rowBasis))}`
      );
      if (listed.length > 0) {
        const difference = BigInt(fileTotal.gain) - BigInt(r.totalGain);
        const within = (difference < 0n ? -difference : difference) <= BigInt(centRows.length);
        checks.that(
          "hp-file-gain-rounding",
          `Gain or loss on the file's own total line (row ${fileTotal.rowNumber}) equals the gain or loss on this page`,
          difference === 0n,
          `The file's total line is ${signedUSD(Number(difference))} from this page's gain or loss (proceeds minus cost basis), ${within ? `within the ${centRows.length} row(s) whose own gain is a cent off` : `more than the ${centRows.length} row(s) whose own gain is a cent off account for`}`,
          "warning"
        );
      }
    }
  }
  const isNear = (x) => x.acquired !== null && x.disposed >= x.acquired && Math.abs(cxDayNumber(x.disposed) - cxDayNumber(cxOverAYearFrom(x.acquired))) <= 1;
  const near = rows.filter(isNear).map((x) => x.rowNumber);
  const labelled = dated.filter((x) => (x.listedTerm ?? "").trim() !== "");
  if (labelled.length > 0) {
    const placed = new Map(r.lines.map((l) => [l.rowNumber, l.held]));
    const against = [];
    const againstNear = [];
    const unread = [];
    for (const x of labelled) {
      const said = cxHeldFromLabel(x.listedTerm);
      if (said === null) unread.push(x.rowNumber);
      else if (placed.get(x.rowNumber) !== said) (isNear(x) ? againstNear : against).push(x.rowNumber);
    }
    checks.that("hp-listed-term", `The holding period the file lists on ${labelled.length} row(s) puts each in the same group as this page, away from the one-year line`, against.length === 0, `The file's label names the other group on ${listRows(against)}`);
    checks.that(
      "hp-listed-term-near",
      "The holding period the file lists agrees with this page on the rows within a day of the one-year line too",
      againstNear.length === 0,
      `Within a day of the line, where one day decides the group and a date can shift by a day with the time zone an export uses, the file's label names the other group on ${listRows(againstNear)}`,
      "warning"
    );
    checks.that("hp-listed-term-read", "Every holding period the file lists reads as short term or long term", unread.length === 0, `Not read as either on ${listRows(unread)}; those rows are split by their dates alone`, "warning");
  }
  checks.that("hp-near-line", "No row was disposed within a day of its one-year line", near.length === 0, `Within a day of the line, where one day decides the group: ${listRows(near)}`, "warning");
  const named = rows.filter((x) => x.currency !== void 0 || x.decimalComma || x.dayFirst);
  if (named.length > 0) {
    const other = /* @__PURE__ */ new Map();
    for (const x of named) if (x.currency !== void 0 && x.currency !== "USD") other.set(x.currency, [...other.get(x.currency) ?? [], x.rowNumber]);
    const unnamed = named.filter((x) => (x.decimalComma || x.dayFirst) && x.currency === void 0).map((x) => x.rowNumber);
    const form = [named.some((x) => x.decimalComma) ? "its amounts with a decimal comma" : "", named.some((x) => x.dayFirst) ? "its dates day first" : ""].filter(Boolean).join(" and ");
    checks.that(
      "hp-currency",
      "Every amount is in US dollars, as the file's header words name it and as this page shows amounts",
      other.size === 0 && unnamed.length === 0,
      [
        other.size ? `The header names ${[...other.keys()].join(", ")} for the proceeds and cost basis: those figures are not dollars, and the totals here are not shown as verified dollars. ${listRows([...other.values()].flat())}` : "",
        unnamed.length ? `The file writes ${form}, as US exports do not, and its header names no currency for its amounts: they are not shown as verified dollars. ${listRows(unnamed)}` : ""
      ].filter(Boolean).join(" ")
    );
  }
  return checks.all;
}
var SHORT_WORDS = ["short", "shortterm"];
var LONG_WORDS = ["long", "longterm"];
var SHORT_PHRASES = ["N year or less", "less than N year", "under N year", "within N year"];
var LONG_PHRASES = ["more than N year", "longer than N year", "over N year"];
var DENIALS = ["not", "non", "no", "never"];
var DENIED = ["short", "long", "shortterm", "longterm", "one", "1", "more", "less", "over", "under", "within"];
var LONG_DENIERS = ["not", "no", "never", "less", "under", "within", "shorter", "before"];
var LONG_SIDE = ["long", "longer", "longterm", "over", "more", "beyond", "exceeding", "after"];
var SHORT_KNOWN = [
  ["one", "year", "or", "less"],
  ["1", "year", "or", "less"],
  ["held", "one", "year", "or", "less"],
  ["held", "1", "year", "or", "less"],
  ["less", "than", "one", "year"],
  ["less", "than", "1", "year"],
  ["under", "one", "year"],
  ["under", "1", "year"],
  ["within", "one", "year"],
  ["within", "1", "year"]
];
function labelSecondWay(text) {
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w !== "");
  const line = ` ${words.join(" ")} `;
  const said = (list) => list.some((w) => line.includes(` ${w} `));
  const phrased = (list) => list.some((p) => ["one", "1"].some((n) => line.includes(` ${p.replace("N", n)} `)));
  if (SHORT_KNOWN.some((known) => known.length === words.length && known.every((w, i) => words[i] === w))) return false;
  for (let i = 0; i < words.length; i++) if (LONG_SIDE.includes(words[i]) && [words[i - 1], words[i - 2]].some((w) => w !== void 0 && LONG_DENIERS.includes(w))) return null;
  for (let i = 0; i < words.length; i++) {
    const deny = DENIALS.includes(words[i]) ? i + 1 : words[i] === "isn" && words[i + 1] === "t" ? i + 2 : -1;
    if (deny < 0) continue;
    const next = words[deny] === "a" || words[deny] === "the" ? words[deny + 1] : words[deny];
    if (next !== void 0 && DENIED.includes(next)) return null;
  }
  const short = said(SHORT_WORDS) || words.join(" ") === "st" || phrased(SHORT_PHRASES);
  const long = said(LONG_WORDS) || words.join(" ") === "lt" || phrased(LONG_PHRASES);
  return short === long ? null : long;
}
function cxHeldTitleChecks(title, rows) {
  const checks = new CheckList();
  if (title?.year != null) {
    const outside = rows.filter((x) => Number(x.disposed.slice(0, 4)) !== title.year).map((x) => x.rowNumber);
    checks.that("hp-report-year", `Every date disposed falls in ${title.year}, the year on the file's title line (row ${title.rowNumber})`, outside.length === 0, `Disposed in another year: ${listRows(outside)}`, "warning");
  }
  return checks.all;
}
function cxHoldingPeriodTables(r) {
  return {
    summary: [
      ["Held", "Rows", "Proceeds", "Cost basis", "Gain or loss"],
      ...r.groups.map((g) => [CX_HELD_NAMES[g.held], g.count, toDecimal(g.proceeds), toDecimal(g.costBasis), toDecimal(g.gain)]),
      ["Total", r.lines.length, toDecimal(r.totalProceeds), toDecimal(r.totalCostBasis), toDecimal(r.totalGain)]
    ],
    rows: [
      ["Asset", "Quantity", "Date acquired", "Date disposed", "Days held", "Line date", "Held", "Proceeds", "Cost basis", "Gain or loss", "File row"],
      ...r.lines.map((l) => [l.asset, l.quantity, l.acquired ?? "Various", l.disposed, l.daysHeld ?? "", l.acquired === null ? "" : cxOverAYearFrom(l.acquired), CX_HELD_NAMES[l.held], toDecimal(l.proceeds), toDecimal(l.costBasis), toDecimal(l.gain), l.rowNumber])
    ]
  };
}

export {
  CX_HELD_ROLES,
  CX_HELD_LABELS,
  cxGuessHeldColumns,
  cxHeldFromLabel,
  cxHeldReportTitle,
  cxHeldForm,
  cxExtractHeldRows,
  cxHeldFormChecks,
  CX_HELD_NAMES,
  cxOverAYearFrom,
  cxDayNumber,
  cxOverAYearByDays,
  cxHoldingPeriodSplit,
  cxVerifyHoldingPeriod,
  cxHeldTitleChecks,
  cxHoldingPeriodTables
};
