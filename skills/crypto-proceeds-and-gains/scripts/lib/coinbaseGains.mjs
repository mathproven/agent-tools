// Mathproven agent tools 0.1.7. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  CX_QUANTITY_PLACES,
  CheckList,
  cxExactDecimal,
  cxExtractTrades,
  cxMoneyCell,
  cxTimestamp,
  cxTradeLayout,
  formatUSD,
  pmCellToCents,
  pmCellToIsoDate,
  scaledFormat,
  sheetCell,
  sheetDataRows,
  sheetGuessColumns,
  sheetIsTotalWord,
  sheetNormalizeHeader,
  sheetRowChecks,
  sum,
  toDecimal
} from "./input.mjs";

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
function cxHeldFromLabel(text2) {
  const t = sheetNormalizeHeader(text2);
  if (t === "" || NEGATED.test(t)) return null;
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
function cxExtractHeldRows(rows, mapping) {
  const c = mapping.columns;
  for (const role of ["acquired", "disposed", "proceeds", "basis"]) if (c[role] < 0) throw new Error(`Choose the column that holds: ${CX_HELD_LABELS[role]}.`);
  const out = { rows: [], problems: [], skipped: [], fileTotal: null, title: cxHeldReportTitle(rows, mapping.headerRow) };
  const optional = (text2) => {
    if (!text2) return null;
    try {
      return pmCellToCents(text2);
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
      out.rows.push({
        rowNumber,
        asset: sheetCell(cells, c.asset).toUpperCase(),
        quantity: sheetCell(cells, c.quantity),
        acquired: pmCellToIsoDate(acquiredText),
        disposed: pmCellToIsoDate(disposedText),
        proceeds: pmCellToCents(proceedsText),
        costBasis: pmCellToCents(basisText),
        listedGain: gainText ? pmCellToCents(gainText) : null,
        ...c.term >= 0 ? { listedTerm: sheetCell(cells, c.term) } : {}
      });
    } catch (err) {
      out.problems.push({ rowNumber, reason: err instanceof Error ? err.message : "could not be read" });
    }
  }
  return out;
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
    fields(r.acquired);
    fields(r.disposed);
  }
  const lines = rows.map((r) => ({
    ...r,
    daysHeld: cxDayNumber(r.disposed) - cxDayNumber(r.acquired),
    held: r.disposed >= cxOverAYearFrom(r.acquired) ? "over-a-year" : "year-or-less",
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
  const backwards = rows.filter((x) => x.disposed < x.acquired).map((x) => x.rowNumber);
  checks.that("hp-dates", "Every row was acquired on or before the date it was disposed", backwards.length === 0, `Disposed before acquired: ${listRows(backwards)}`);
  const disagree = r.lines.filter((l) => l.held === "over-a-year" !== cxOverAYearByDays(l.acquired, l.disposed)).map((l) => l.rowNumber);
  checks.that("hp-two-ways", "The one-year line worked out from calendar dates and from day counts puts every row in the same group", disagree.length === 0, `The two ways differ on ${listRows(disagree)}`);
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
      if (cxOverAYearByDays(row.acquired, row.disposed) !== over) continue;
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
  const isNear = (x) => x.disposed >= x.acquired && Math.abs(cxDayNumber(x.disposed) - cxDayNumber(cxOverAYearFrom(x.acquired))) <= 1;
  const near = rows.filter(isNear).map((x) => x.rowNumber);
  const labelled = rows.filter((x) => (x.listedTerm ?? "").trim() !== "");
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
  return checks.all;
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
      ...r.lines.map((l) => [l.asset, l.quantity, l.acquired, l.disposed, l.daysHeld, cxOverAYearFrom(l.acquired), CX_HELD_NAMES[l.held], toDecimal(l.proceeds), toDecimal(l.costBasis), toDecimal(l.gain), l.rowNumber])
    ]
  };
}

// packages/core/src/crypto/lotsCheck.ts
var text = (a, b) => a < b ? -1 : a > b ? 1 : 0;
var magnitude = (n) => n < 0n ? -n : n;
var rowList = (rows) => [...new Set(rows)].sort((a, b) => a - b).join(", ");
function cxSecondLotPass(input) {
  const adjust = input.feeHandling === "adjust";
  const byAsset = /* @__PURE__ */ new Map();
  for (const t of input.trades) {
    let lists = byAsset.get(t.asset);
    if (!lists) {
      lists = { buys: [], sales: [] };
      byAsset.set(t.asset, lists);
    }
    (t.side === "buy" ? lists.buys : lists.sales).push(t);
  }
  const inTime = (a, b) => text(a.timestamp, b.timestamp) || a.rowNumber - b.rowNumber;
  const sells = [];
  const pieces = [];
  const holdings = [];
  for (const asset of [...byAsset.keys()].sort(text)) {
    const { buys, sales } = byAsset.get(asset);
    buys.sort(inTime);
    sales.sort(inTime);
    const quantities = [];
    const costs = [];
    const lotRows = [];
    let nextBuy = 0;
    for (const sale of sales) {
      while (nextBuy < buys.length && buys[nextBuy].timestamp <= sale.timestamp) {
        const buy = buys[nextBuy++];
        quantities.push(buy.quantity);
        costs.push(BigInt(buy.amount) + (adjust ? BigInt(buy.fee) : 0n));
        lotRows.push(buy.rowNumber);
      }
      let left = sale.quantity;
      let matched = 0n;
      let used = 0n;
      while (left > 0n) {
        let pick = -1;
        if (input.method === "fifo") {
          pick = quantities.findIndex((q) => q > 0n);
        } else {
          for (let i = quantities.length - 1; i >= 0; i--) {
            if (quantities[i] > 0n && (pick < 0 || costs[i] * quantities[pick] >= costs[pick] * quantities[i])) pick = i;
          }
        }
        if (pick < 0) break;
        const held = quantities[pick];
        const cost = costs[pick];
        const take = left < held ? left : held;
        const n = cost * (held - take);
        const stays = n / held + (2n * (n % held) > held ? 1n : 0n);
        quantities[pick] = held - take;
        costs[pick] = stays;
        left -= take;
        matched += take;
        used += cost - stays;
        pieces.push({ sellRowNumber: sale.rowNumber, buyRowNumber: lotRows[pick], quantity: take, costBasis: Number(cost - stays) });
      }
      sells.push({ sellRowNumber: sale.rowNumber, quantity: matched, costBasis: Number(used) });
    }
    for (; nextBuy < buys.length; nextBuy++) {
      quantities.push(buys[nextBuy].quantity);
      costs.push(BigInt(buys[nextBuy].amount) + (adjust ? BigInt(buys[nextBuy].fee) : 0n));
    }
    holdings.push({ asset, quantity: quantities.reduce((a, q) => a + q, 0n), costBasis: Number(costs.reduce((a, c) => a + c, 0n)) });
  }
  sells.sort((a, b) => a.sellRowNumber - b.sellRowNumber);
  pieces.sort((a, b) => a.sellRowNumber - b.sellRowNumber);
  return { sells, pieces, holdings };
}
function cxIsRounded(value, n, d) {
  if (d <= 0n) return false;
  const gap = magnitude(value * d - n);
  if (2n * gap !== d) return 2n * gap < d;
  return magnitude(value * d) > magnitude(n);
}
function cxIsRealTimestamp(stamp) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/.exec(stamp);
  if (!m) return false;
  const [year, month, day, hour, minute, second] = m.slice(1).map(Number);
  const leap = year % 4 === 0 && year % 100 !== 0 || year % 400 === 0;
  const daysIn = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= daysIn[month - 1] && hour <= 23 && minute <= 59 && second <= 59;
}
function cxVerifyGains(input, result, second) {
  const checks = new CheckList();
  const adjust = input.feeHandling === "adjust";
  const quantityText2 = (q) => scaledFormat(q, CX_QUANTITY_PLACES, true);
  let notWhole = 0;
  const cents = (n) => {
    if (typeof n === "number" && Number.isSafeInteger(n)) return BigInt(n);
    notWhole++;
    return 0n;
  };
  const units = (q) => {
    if (typeof q === "bigint") return q;
    notWhole++;
    return 0n;
  };
  const buys = /* @__PURE__ */ new Map();
  const sales = /* @__PURE__ */ new Map();
  const byRow = /* @__PURE__ */ new Map();
  const assets = /* @__PURE__ */ new Set();
  const accounts = /* @__PURE__ */ new Set();
  let saleProceeds = 0n;
  for (const t of input.trades) {
    byRow.set(t.rowNumber, [...byRow.get(t.rowNumber) ?? [], t]);
    assets.add(t.asset);
    accounts.add(t.account);
    const amount = cents(t.amount);
    const fee = adjust ? cents(t.fee) : 0n;
    if (t.side === "buy") {
      if (!buys.has(t.rowNumber)) buys.set(t.rowNumber, { asset: t.asset, timestamp: t.timestamp, quantity: units(t.quantity), cost: amount + fee });
    } else {
      saleProceeds += amount - fee;
      if (!sales.has(t.rowNumber)) sales.set(t.rowNumber, { asset: t.asset, timestamp: t.timestamp, quantity: units(t.quantity), proceeds: amount - fee });
    }
  }
  const convertPair = (list) => {
    if (list.length !== 2) return false;
    const given = list.find((t) => t.convert === "given" && t.side === "sell");
    const received = list.find((t) => t.convert === "received" && t.side === "buy");
    return !!given && !!received && given.asset !== received.asset && given.timestamp === received.timestamp;
  };
  const repeatedRows = [...byRow].filter(([, list]) => list.length > 1 && !convertPair(list)).map(([row]) => row);
  const rows = result.rows.map((r) => ({ ...r, q: units(r.quantity), p: cents(r.proceeds), c: cents(r.costBasis), g: cents(r.gain) }));
  const left = result.remaining.map((l) => ({ ...l, q: units(l.quantity), c: cents(l.costBasis) }));
  const short = result.shortfalls.map((s) => ({ ...s, q: units(s.quantity), p: cents(s.proceeds) }));
  const otherSells = second.sells.map((s) => ({ row: s.sellRowNumber, q: units(s.quantity), c: cents(s.costBasis) }));
  const otherPieces = second.pieces.map((p) => ({ sell: p.sellRowNumber, buy: p.buyRowNumber, q: units(p.quantity), c: cents(p.costBasis) }));
  const otherHoldings = second.holdings.map((h) => ({ asset: h.asset, q: units(h.quantity), c: cents(h.costBasis) }));
  checks.that("cx-gain-whole-numbers", "Every amount is a whole number of cents and every quantity a whole number of units", notWhole === 0, `${notWhole} figure(s) are not whole numbers`);
  const matchedBySale = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const m = matchedBySale.get(r.sellRowNumber) ?? { q: 0n, c: 0n };
    matchedBySale.set(r.sellRowNumber, { q: m.q + r.q, c: m.c + r.c });
  }
  const engineSales = [];
  const otherBySale = /* @__PURE__ */ new Map();
  for (const s of otherSells) {
    if (otherBySale.has(s.row) || !sales.has(s.row)) engineSales.push(s.row);
    otherBySale.set(s.row, { q: s.q, c: s.c });
  }
  for (const row of /* @__PURE__ */ new Set([...sales.keys(), ...matchedBySale.keys()])) {
    const mine = matchedBySale.get(row) ?? { q: 0n, c: 0n };
    const theirs = otherBySale.get(row) ?? { q: 0n, c: 0n };
    if (mine.q !== theirs.q || mine.c !== theirs.c) engineSales.push(row);
  }
  const pairs = /* @__PURE__ */ new Map();
  const pairOf = (sell, buy) => {
    const key = `${sell}:${buy}`;
    let pair = pairs.get(key);
    if (!pair) {
      pair = { sell, q: 0n, c: 0n, other: { q: 0n, c: 0n } };
      pairs.set(key, pair);
    }
    return pair;
  };
  for (const r of rows) {
    const pair = pairOf(r.sellRowNumber, r.buyRowNumber);
    pair.q += r.q;
    pair.c += r.c;
  }
  for (const p of otherPieces) {
    const pair = pairOf(p.sell, p.buy);
    pair.other.q += p.q;
    pair.other.c += p.c;
  }
  for (const pair of pairs.values()) if (pair.q !== pair.other.q || pair.c !== pair.other.c) engineSales.push(pair.sell);
  const leftByAsset = /* @__PURE__ */ new Map();
  for (const l of left) {
    const m = leftByAsset.get(l.asset) ?? { q: 0n, c: 0n };
    leftByAsset.set(l.asset, { q: m.q + l.q, c: m.c + l.c });
  }
  const engineAssets = [];
  const otherAssets = /* @__PURE__ */ new Set();
  for (const h of otherHoldings) {
    const mine = leftByAsset.get(h.asset) ?? { q: 0n, c: 0n };
    if (otherAssets.has(h.asset) || mine.q !== h.q || mine.c !== h.c) engineAssets.push(h.asset);
    otherAssets.add(h.asset);
  }
  for (const asset of /* @__PURE__ */ new Set([...assets, ...leftByAsset.keys()])) if (!otherAssets.has(asset)) engineAssets.push(asset);
  checks.that(
    "cx-gain-engines",
    "A second lot engine, written a different way, agrees on the lots, quantity, and cost basis of every sale and on what is left of every asset",
    engineSales.length === 0 && engineAssets.length === 0,
    [engineSales.length ? `sale row(s) ${rowList(engineSales)}` : "", engineAssets.length ? `asset(s) ${[...new Set(engineAssets)].sort(text).join(", ")}` : ""].filter(Boolean).join("; ")
  );
  const strayRows = rows.filter((r) => {
    const sale = sales.get(r.sellRowNumber);
    const buy = buys.get(r.buyRowNumber);
    return !sale || !buy || sale.asset !== r.asset || buy.asset !== r.asset || r.acquired !== buy.timestamp || r.disposed !== sale.timestamp || r.q <= 0n;
  });
  const strayShort = short.filter((s) => {
    const sale = sales.get(s.sellRowNumber);
    return !sale || sale.asset !== s.asset || s.disposed !== sale.timestamp || s.q <= 0n;
  });
  const lotRows = /* @__PURE__ */ new Set();
  const strayLots = left.filter((l) => {
    const buy = buys.get(l.buyRowNumber);
    const repeated = lotRows.has(l.buyRowNumber);
    lotRows.add(l.buyRowNumber);
    return repeated || !buy || buy.asset !== l.asset || l.acquired !== buy.timestamp || l.q <= 0n;
  });
  checks.that(
    "cx-gain-rows-trades",
    "Every worksheet row, lot still held, and unmatched quantity belongs to a real buy or sale of its own asset and carries that trade’s date and time",
    strayRows.length === 0 && strayShort.length === 0 && strayLots.length === 0,
    [strayRows.length + strayShort.length ? `sale row(s) ${rowList([...strayRows, ...strayShort].map((r) => r.sellRowNumber))}` : "", strayLots.length ? `buy row(s) ${rowList(strayLots.map((l) => l.buyRowNumber))}` : ""].filter(Boolean).join("; ")
  );
  const badQuantity = [.../* @__PURE__ */ new Set([...assets, ...rows.map((r) => r.asset), ...left.map((l) => l.asset), ...short.map((s) => s.asset)])].filter((asset) => {
    const of = (list, pick) => [...list].filter((x) => x.asset === asset).reduce((a, x) => a + pick(x), 0n);
    const bought = of(buys.values(), (b) => b.quantity);
    const sold = of(sales.values(), (s) => s.quantity);
    const matched = of(rows, (r) => r.q);
    return bought - matched !== of(left, (l) => l.q) || sold !== matched + of(short, (s) => s.q);
  });
  checks.that("cx-gain-quantity", "Quantity is conserved for every asset: bought minus sold equals what is left", badQuantity.length === 0, badQuantity.sort(text).join(", "));
  const fromLot = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const m = fromLot.get(r.buyRowNumber) ?? { q: 0n, c: 0n };
    fromLot.set(r.buyRowNumber, { q: m.q + r.q, c: m.c + r.c });
  }
  const leftInLot = /* @__PURE__ */ new Map();
  for (const l of left) {
    const m = leftInLot.get(l.buyRowNumber) ?? { q: 0n, c: 0n };
    leftInLot.set(l.buyRowNumber, { q: m.q + l.q, c: m.c + l.c });
  }
  const badLots = [...buys].filter(([row, buy]) => {
    const used = fromLot.get(row) ?? { q: 0n, c: 0n };
    const kept = leftInLot.get(row) ?? { q: 0n, c: 0n };
    return used.q + kept.q !== buy.quantity || used.c + kept.c !== buy.cost;
  });
  checks.that("cx-gain-lots", "Every lot is conserved: what was sold from it plus what is left equals what was bought, in quantity and in cost", badLots.length === 0, `buy row(s) ${rowList(badLots.map(([row]) => row))}`);
  const badBasis = [.../* @__PURE__ */ new Set([...assets, ...rows.map((r) => r.asset), ...left.map((l) => l.asset)])].filter((asset) => {
    const cost = [...buys.values()].filter((b) => b.asset === asset).reduce((a, b) => a + b.cost, 0n);
    const used = rows.filter((r) => r.asset === asset).reduce((a, r) => a + r.c, 0n);
    const kept = left.filter((l) => l.asset === asset).reduce((a, l) => a + l.c, 0n);
    return cost !== used + kept;
  });
  checks.that("cx-gain-basis", "Cost basis used plus basis left equals total cost, for every asset", badBasis.length === 0, badBasis.sort(text).join(", "));
  const lotState = /* @__PURE__ */ new Map();
  const badCost = [];
  for (const r of rows) {
    const buy = buys.get(r.buyRowNumber);
    if (!buy) continue;
    const lot = lotState.get(r.buyRowNumber) ?? { q: buy.quantity, c: buy.cost };
    const fits = r.q > 0n && r.q <= lot.q;
    const right = fits && (r.q === lot.q ? r.c === lot.c : cxIsRounded(r.c, lot.c * r.q, lot.q));
    if (!right) badCost.push(r.sellRowNumber);
    lotState.set(r.buyRowNumber, { q: lot.q - r.q, c: lot.c - r.c });
  }
  checks.that("cx-gain-row-cost", "Each row’s cost basis is its lot’s cost times the quantity taken divided by the lot’s quantity, rounded to the cent, and a lot taken whole gives all its cost", badCost.length === 0, `sale row(s) ${rowList(badCost)}`);
  const shownProceeds = rows.reduce((a, r) => a + r.p, 0n) + short.reduce((a, s) => a + s.p, 0n);
  checks.cents("cx-gain-proceeds", "Proceeds on the worksheet plus proceeds of any unmatched quantity equal total sale proceeds", Number(saleProceeds), Number(shownProceeds));
  const running = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const sale = sales.get(r.sellRowNumber);
    if (!sale) continue;
    const so = running.get(r.sellRowNumber) ?? { q: 0n, p: 0n, bad: false };
    const q = so.q + r.q;
    const p = so.p + r.p;
    running.set(r.sellRowNumber, { q, p, bad: so.bad || q > sale.quantity || !cxIsRounded(p, sale.proceeds * q, sale.quantity) });
  }
  const shortBySale = /* @__PURE__ */ new Map();
  for (const s of short) {
    const m = shortBySale.get(s.sellRowNumber) ?? { q: 0n, p: 0n };
    shortBySale.set(s.sellRowNumber, { q: m.q + s.q, p: m.p + s.p });
  }
  const badProceeds = [...sales].filter(([row, sale]) => {
    const so = running.get(row) ?? { q: 0n, p: 0n, bad: false };
    const rest = shortBySale.get(row) ?? { q: 0n, p: 0n };
    return so.bad || so.q + rest.q !== sale.quantity || so.p + rest.p !== sale.proceeds;
  });
  checks.that("cx-gain-row-proceeds", "Each sale’s own proceeds are split over its rows by quantity, to the cent, and any unmatched quantity carries the rest", badProceeds.length === 0, `sale row(s) ${rowList(badProceeds.map(([row]) => row))}`);
  const badGain = rows.filter((r) => r.g !== r.p - r.c).map((r) => r.sellRowNumber);
  checks.that("cx-gain-sum", "Gain or loss is proceeds minus cost basis on every row", badGain.length === 0, `sale row(s) ${rowList(badGain)}`);
  const badDates = rows.filter((r) => !cxIsRealTimestamp(r.acquired) || !cxIsRealTimestamp(r.disposed) || r.acquired > r.disposed).map((r) => r.sellRowNumber);
  checks.that("cx-gain-dates", "Acquired and disposed are real calendar dates and times, and every lot was acquired on or before the time it was sold", badDates.length === 0, `sale row(s) ${rowList(badDates)}`);
  checks.that("cx-gain-holdings", "No sale is larger than the holdings before it", short.length === 0, short.map((s) => `row ${s.sellRowNumber}: ${quantityText2(s.q)} ${s.asset} more than was held`).join("; "));
  checks.that("cx-gain-rows-once", "Every trade row was read once", repeatedRows.length === 0, `row(s) ${rowList(repeatedRows)}`);
  const named = [...accounts].sort(text).map((a) => a || "(no account)");
  checks.that("cx-gain-accounts", "All trades come from one account or wallet", accounts.size <= 1, `trades come from ${accounts.size} accounts or wallets (${named.slice(0, 6).join(", ")}${named.length > 6 ? ", …" : ""}); lots are pooled per asset across all of them`, "warning");
  return checks.all;
}

// packages/core/src/crypto/lots.ts
function cxRoundDiv(n, d) {
  if (d <= 0n) throw new Error("Division by zero or a negative number.");
  const abs = n < 0n ? -n : n;
  const q = abs / d + (2n * (abs % d) >= d ? 1n : 0n);
  return n < 0n ? -q : q;
}
function cxBuyCost(trade, feeHandling) {
  return feeHandling === "adjust" ? trade.amount + trade.fee : trade.amount;
}
function cxSellProceeds(trade, feeHandling) {
  return feeHandling === "adjust" ? trade.amount - trade.fee : trade.amount;
}
function cxOrderTrades(trades) {
  for (const t of trades) {
    if (typeof t.quantity !== "bigint" || t.quantity <= 0n) throw new Error(`Row ${t.rowNumber}: the quantity must be more than zero.`);
    if (!Number.isSafeInteger(t.amount) || t.amount < 0) throw new Error(`Row ${t.rowNumber}: the cost or proceeds must be a whole number of cents, zero or more.`);
    if (!Number.isSafeInteger(t.fee) || t.fee < 0) throw new Error(`Row ${t.rowNumber}: the fee must be a whole number of cents, zero or more.`);
    if (t.asset === "") throw new Error(`Row ${t.rowNumber}: no asset.`);
  }
  const rank = (t) => t.side === "buy" ? 0 : 1;
  return [...trades].sort((a, b) => a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : rank(a) - rank(b) || a.rowNumber - b.rowNumber);
}
function cxMatchLots(input) {
  const rows = [];
  const shortfalls = [];
  const lots = [];
  for (const trade of cxOrderTrades(input.trades)) {
    if (trade.side === "buy") {
      lots.push({ buyRowNumber: trade.rowNumber, asset: trade.asset, acquired: trade.timestamp, quantity: trade.quantity, costBasis: cxBuyCost(trade, input.feeHandling) });
      continue;
    }
    const proceeds = BigInt(cxSellProceeds(trade, input.feeHandling));
    let left = trade.quantity;
    let matched = 0n;
    let given = 0n;
    while (left > 0n) {
      let lot = null;
      for (const candidate of lots) {
        if (candidate.asset !== trade.asset || candidate.quantity <= 0n) continue;
        if (lot === null) {
          lot = candidate;
          if (input.method === "fifo") break;
        } else if (BigInt(candidate.costBasis) * lot.quantity > BigInt(lot.costBasis) * candidate.quantity) {
          lot = candidate;
        }
      }
      if (lot === null) break;
      const take = left < lot.quantity ? left : lot.quantity;
      const cost = take === lot.quantity ? lot.costBasis : Number(cxRoundDiv(BigInt(lot.costBasis) * take, lot.quantity));
      lot.quantity -= take;
      lot.costBasis -= cost;
      matched += take;
      left -= take;
      const upTo = cxRoundDiv(proceeds * matched, trade.quantity);
      const piece = Number(upTo - given);
      given = upTo;
      rows.push({
        sellRowNumber: trade.rowNumber,
        buyRowNumber: lot.buyRowNumber,
        asset: trade.asset,
        acquired: lot.acquired,
        disposed: trade.timestamp,
        quantity: take,
        proceeds: piece,
        costBasis: cost,
        gain: piece - cost
      });
    }
    if (left > 0n) {
      shortfalls.push({ sellRowNumber: trade.rowNumber, asset: trade.asset, disposed: trade.timestamp, quantity: left, proceeds: Number(proceeds - given) });
    }
  }
  return { method: input.method, rows, remaining: lots.filter((lot) => lot.quantity > 0n), shortfalls };
}
function cxCapitalGainsWorksheet(input) {
  cxOrderTrades(input.trades);
  const result = cxMatchLots(input);
  const checks = cxVerifyGains(input, result, cxSecondLotPass(input));
  const totalProceeds = sum(result.rows.map((r) => r.proceeds));
  const totalCostBasis = sum(result.rows.map((r) => r.costBasis));
  return { ...result, totalProceeds, totalCostBasis, totalGain: totalProceeds - totalCostBasis, checks };
}
function cxGainsTables(r) {
  const q = (n) => scaledFormat(n, CX_QUANTITY_PLACES, true);
  const day = (timestamp) => timestamp.slice(0, 10);
  return {
    rows: [
      ["Asset", "Quantity", "Date acquired", "Date disposed", "Proceeds", "Cost basis", "Gain or loss", "Sale row", "Buy row"],
      ...r.rows.map((x) => [x.asset, q(x.quantity), day(x.acquired), day(x.disposed), toDecimal(x.proceeds), toDecimal(x.costBasis), toDecimal(x.gain), x.sellRowNumber, x.buyRowNumber]),
      ["Total", "", "", "", toDecimal(r.totalProceeds), toDecimal(r.totalCostBasis), toDecimal(r.totalGain), "", ""]
    ],
    remaining: [["Asset", "Quantity", "Date acquired", "Cost basis", "Buy row"], ...r.remaining.map((l) => [l.asset, q(l.quantity), day(l.acquired), toDecimal(l.costBasis), l.buyRowNumber])],
    shortfalls: [["Sale row", "Asset", "Date disposed", "Quantity with no lot", "Proceeds of that quantity"], ...r.shortfalls.map((s) => [s.sellRowNumber, s.asset, day(s.disposed), q(s.quantity), toDecimal(s.proceeds)])]
  };
}

// packages/core/src/crypto/tieOut.ts
function cxProceedsTieOut(input) {
  const { disposals, reported } = input;
  if (disposals.length === 0) throw new Error("There are no sales in the export.");
  if (reported.length === 0) throw new Error("Type the total proceeds from the broker statement.");
  const typed = /* @__PURE__ */ new Map();
  for (const entry of reported) {
    if (typed.has(entry.account)) throw new Error(`Account ${entry.account} has more than one typed total.`);
    typed.set(entry.account, entry);
  }
  const byText2 = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const listedBasis = (d) => d.basis === null ? 0 : d.basis;
  const shown = (account) => account === "" ? "(no account)" : account;
  const accountNames = [.../* @__PURE__ */ new Set([...disposals.map((d) => d.account), ...reported.map((r) => r.account)])].sort(byText2);
  const accounts = accountNames.map((account) => {
    const mine = disposals.filter((d) => d.account === account);
    const proceeds = sum(mine.map((d) => d.proceeds));
    const basis = sum(mine.map(listedBasis));
    const entry = typed.get(account);
    const reportedProceeds2 = entry === void 0 ? null : entry.proceeds;
    const reportedBasis = entry === void 0 || entry.basis === void 0 ? null : entry.basis;
    const reportedCount = entry === void 0 || entry.count === void 0 ? null : entry.count;
    return {
      account,
      count: mine.length,
      proceeds,
      basis,
      reportedProceeds: reportedProceeds2,
      difference: reportedProceeds2 === null ? null : proceeds - reportedProceeds2,
      reportedBasis,
      basisDifference: reportedBasis === null ? null : basis - reportedBasis,
      reportedCount
    };
  });
  const linesBy = (keyOf) => [...new Set(disposals.map(keyOf))].sort(byText2).map((key) => {
    const mine = disposals.filter((d) => keyOf(d) === key);
    return { key, count: mine.length, proceeds: sum(mine.map((d) => d.proceeds)), basis: sum(mine.map(listedBasis)) };
  });
  const byAsset = linesBy((d) => d.asset);
  const byMonth = linesBy((d) => d.date.slice(0, 7));
  const count = disposals.length;
  const totalProceeds = sum(disposals.map((d) => d.proceeds));
  const totalBasis = sum(disposals.map(listedBasis));
  const reportedProceeds = sum(reported.map((r) => r.proceeds));
  const checks = new CheckList();
  checks.cents("cx-tie-proceeds", "Total proceeds in your export equal the total typed from the broker statement", reportedProceeds, totalProceeds);
  const untied = accounts.filter((a) => a.reportedProceeds === null || a.difference !== 0);
  checks.that(
    "cx-tie-accounts",
    "Every account's proceeds equal the amount typed for it",
    untied.length === 0,
    untied.map((a) => `${shown(a.account)}: export ${formatUSD(a.proceeds)}, statement ${a.reportedProceeds === null ? "not typed" : formatUSD(a.reportedProceeds)}`).join("; ")
  );
  const basisTyped = reported.some((r) => r.basis !== void 0);
  if (basisTyped) {
    const off = accounts.filter((a) => a.reportedBasis !== null && a.basisDifference !== 0);
    checks.that(
      "cx-tie-basis",
      "Cost basis in your export equals the amount typed, wherever one was typed",
      off.length === 0,
      off.map((a) => `${shown(a.account)}: export ${formatUSD(a.basis)}, statement ${formatUSD(a.reportedBasis === null ? 0 : a.reportedBasis)}`).join("; ")
    );
  }
  if (reported.some((r) => r.count !== void 0)) {
    const off = accounts.filter((a) => a.reportedCount !== null && a.reportedCount !== a.count);
    checks.that("cx-tie-count", "The number of sales equals the count typed, wherever one was typed", off.length === 0, off.map((a) => `${shown(a.account)}: export ${a.count}, statement ${a.reportedCount}`).join("; "));
  }
  let allProceeds = 0n;
  let allBasis = 0n;
  for (const d of disposals) {
    allProceeds += BigInt(d.proceeds);
    allBasis += BigInt(listedBasis(d));
  }
  const readds = (lines) => {
    let proceeds = 0n;
    let basis = 0n;
    let n = 0;
    for (const line of lines) {
      proceeds += BigInt(line.proceeds);
      basis += BigInt(line.basis);
      n += line.count;
    }
    return { ok: proceeds === allProceeds && basis === allBasis && n === disposals.length, proceeds };
  };
  const assets = readds(byAsset);
  checks.that(
    "cx-tie-by-asset",
    "Asset totals re-add to the export total and every sale is under exactly one asset",
    assets.ok,
    `assets add to ${formatUSD(Number(assets.proceeds))}, export total ${formatUSD(Number(allProceeds))}`
  );
  const months = readds(byMonth);
  checks.that(
    "cx-tie-by-month",
    "Month totals re-add to the export total and every sale is in exactly one month",
    months.ok,
    `months add to ${formatUSD(Number(months.proceeds))}, export total ${formatUSD(Number(allProceeds))}`
  );
  const seen = /* @__PURE__ */ new Set();
  const repeated = /* @__PURE__ */ new Set();
  for (const d of disposals) {
    if (seen.has(d.rowNumber)) repeated.add(d.rowNumber);
    seen.add(d.rowNumber);
  }
  checks.that("cx-tie-rows-once", "Every sale was counted once", repeated.size === 0, `row(s) ${[...repeated].sort((a, b) => a - b).join(", ")}`);
  if (basisTyped) {
    const unlisted = disposals.filter((d) => d.basis === null).length;
    checks.that("cx-tie-basis-listed", "Every sale in the export lists a cost basis", unlisted === 0, `${unlisted} sale(s) list no cost basis and count as zero`, "warning");
  }
  return { accounts, byAsset, byMonth, count, totalProceeds, totalBasis, reportedProceeds, difference: totalProceeds - reportedProceeds, checks: checks.all };
}
function cxDisposalsFrom(trades, lessFees) {
  return trades.filter((t) => t.side === "sell").map((t) => ({ rowNumber: t.rowNumber, date: t.timestamp.slice(0, 10), asset: t.asset, account: t.account, proceeds: lessFees ? t.amount - t.fee : t.amount, basis: t.basis }));
}
function cxTieOutTables(r) {
  const opt = (c) => c === null ? "" : toDecimal(c);
  const lines = (label, list) => [
    [label, "Sales", "Proceeds", "Cost basis listed"],
    ...list.map((l) => [l.key, l.count, toDecimal(l.proceeds), toDecimal(l.basis)]),
    ["Total", r.count, toDecimal(r.totalProceeds), toDecimal(r.totalBasis)]
  ];
  return {
    accounts: [
      ["Account", "Sales", "Proceeds in export", "Proceeds typed", "Difference", "Cost basis listed", "Cost basis typed", "Basis difference"],
      ...r.accounts.map((a) => [a.account || "(no account)", a.count, toDecimal(a.proceeds), opt(a.reportedProceeds), opt(a.difference), toDecimal(a.basis), opt(a.reportedBasis), opt(a.basisDifference)]),
      ["Total", r.count, toDecimal(r.totalProceeds), toDecimal(r.reportedProceeds), toDecimal(r.difference), toDecimal(r.totalBasis), "", ""]
    ],
    byAsset: lines("Asset", r.byAsset),
    byMonth: lines("Month", r.byMonth)
  };
}

// packages/core/src/crypto/coinbaseGains.ts
var ERA_NAMES = {
  price: "the layout written since 2024 (Price Currency, Price at Transaction)",
  spot: "the 2021 to 2023 layout (Spot Price Currency, Spot Price at Transaction)",
  usd: "the older layout with USD columns (USD Spot Price at Transaction, USD Subtotal)"
};
var NOT_COINBASE = "This file's header row is not Coinbase's transaction history layout (Timestamp, Transaction Type, Asset, Quantity Transacted, a Subtotal, a Total inclusive of fees, and Notes). This page reads only that layout. The capital gains worksheet and the proceeds tie-out on this site read other exports from their header words.";
var byText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
var quantityText = (q) => scaledFormat(q, CX_QUANTITY_PLACES, true);
var ROWS_SHOWN = 20;
var rowList2 = (rows) => {
  const list = [...new Set(rows)].sort((a, b) => a - b);
  return `row(s) ${list.slice(0, ROWS_SHOWN).join(", ")}${list.length > ROWS_SHOWN ? ` and ${list.length - ROWS_SHOWN} more` : ""}`;
};
function coinbaseLayout(rows, mapping) {
  const layout = cxTradeLayout(rows, mapping.headerRow);
  if (!layout || layout.id !== "coinbase") throw new Error(NOT_COINBASE);
  return layout;
}
function cxCoinbaseSaleYears(rows, mapping) {
  coinbaseLayout(rows, mapping);
  const read = cxExtractTrades(rows, mapping);
  const years = saleYearsOf(read.trades);
  if (years.length === 0) throw new Error(noSales(read.problems.length));
  return years;
}
function noSales(unreadable) {
  return `No sale in this history could be read, so there is no tax year to work through.${unreadable ? ` ${unreadable} row(s) could not be read.` : ""} Only Sell rows, and the coin given up in a Convert row whose cells show the value received, are sales here.`;
}
function saleYearsOf(trades) {
  return [...new Set(trades.filter((t) => t.side === "sell" && t.quantity > 0n).map((t) => Number(t.timestamp.slice(0, 4))))].sort((a, b) => a - b);
}
function cxCoinbaseGains(rows, mapping, options) {
  const layout = coinbaseLayout(rows, mapping);
  const { taxYear: year, method, feeHandling, form } = options;
  if (!Number.isInteger(year) || year < 2009 || year > 2100) throw new Error("Pick the tax year of the 1099-DA.");
  if (method !== "fifo" && method !== "hcfo") throw new Error("Pick the lot method to use.");
  if (feeHandling !== "adjust" && feeHandling !== "ignore") throw new Error("Pick how fees are handled.");
  if (form) {
    if (!Number.isSafeInteger(form.proceeds) || form.proceeds < 0) throw new Error("The gross proceeds typed from the 1099-DA must be an amount in dollars and cents, zero or more.");
    if (form.count !== void 0 && (!Number.isSafeInteger(form.count) || form.count < 0)) throw new Error("The number of sale transactions typed from the 1099-DA must be a whole number.");
  }
  if (mapping.columns.type < 0 || mapping.columns.quantity < 0) throw new Error("Choose the columns that hold the type (buy or sell) and the quantity.");
  const read = cxExtractTrades(rows, mapping);
  const problems = [...read.problems, ...read.trades.filter((t) => t.quantity === 0n).map((t) => ({ rowNumber: t.rowNumber, reason: "no quantity" }))].sort((a, b) => a.rowNumber - b.rowNumber);
  const trades = read.trades.filter((t) => t.quantity > 0n);
  const worksheet = cxCapitalGainsWorksheet({ trades, method, feeHandling });
  const lessFees = feeHandling === "adjust";
  const saleYears = saleYearsOf(trades);
  const prefix = `${year}-`;
  const sales = trades.filter((t) => t.side === "sell");
  const yearSales = sales.filter((t) => t.timestamp.startsWith(prefix));
  if (saleYears.length === 0) throw new Error(noSales(problems.length));
  if (yearSales.length === 0) throw new Error(`No sale in this history is dated in ${year} (Coinbase writes times in UTC). Years with sales: ${saleYears.join(", ")}.`);
  const yearRowsRaw = worksheet.rows.filter((r) => r.disposed.startsWith(prefix));
  const split = cxHoldingPeriodSplit(
    yearRowsRaw.map((r) => ({ rowNumber: r.sellRowNumber, asset: r.asset, quantity: quantityText(r.quantity), acquired: r.acquired.slice(0, 10), disposed: r.disposed.slice(0, 10), proceeds: r.proceeds, costBasis: r.costBasis, listedGain: null }))
  );
  const yearRows = yearRowsRaw.map((r, i) => ({ ...r, held: split.lines[i].held }));
  const yearShortfalls = worksheet.shortfalls.filter((s) => s.disposed.startsWith(prefix));
  const disposals = cxDisposalsFrom(yearSales, lessFees).map((d) => ({ ...d, account: "" }));
  const breakdown = cxProceedsTieOut({ disposals, reported: [{ account: "", proceeds: form ? form.proceeds : 0, ...form?.count !== void 0 ? { count: form.count } : {} }] });
  const saleFees = sum(yearSales.map((t) => t.fee));
  const convertProceeds = sum(yearSales.filter((t) => t.convert === "given").map((t) => t.amount));
  const difference = form ? breakdown.totalProceeds - form.proceeds : null;
  const converts = convertLines(rows, layout, read.trades);
  const unused = unusedByType(rows, mapping, read.skipped);
  const shortfalls = worksheet.shortfalls.map((s) => ({ ...s, unusedBefore: unusedBefore(rows, mapping, read.skipped, s) }));
  const cb = new CheckList();
  cb.add(columnsCheck(rows, mapping));
  cb.that("cb-era", "The header row names one of the layout's eras (2024 on, 2021 to 2023, or the older USD columns)", layout.era !== null, "The header has none of the layout's price columns, so no era is recognised and no Convert row can be valued", "warning");
  cb.addAll(cxCoinbaseYearChecks({ year, lessFees, sales, yearSales, yearRows: yearRowsRaw, yearShortfalls, disposals, tiedTotal: breakdown.totalProceeds }));
  if (read.converts > 0) {
    const gaps = convertGaps(rows, layout, read.trades);
    cb.that(
      "cb-convert-gap",
      "Each Convert row's total, inclusive of fees and/or spread (the value given up), is at least its subtotal (the value received) plus the fee it lists, to within half a cent",
      gaps.length === 0,
      `Not so on ${rowList2(gaps)}: the cells do not add up the way the layout's own header words say. The gain or loss on the coin given up uses the subtotal, the value received`,
      "warning"
    );
  }
  const sideDays = [`${year - 1}-12-31T`, `${year}-01-01T`, `${year}-12-31T`, `${year + 1}-01-01T`];
  const dateCell = (t) => sheetCell(rows[t.rowNumber - 1] ?? [], mapping.columns.date);
  const utcEdge = sales.filter((t) => (t.timestamp.startsWith(`${year}-01-01T`) || t.timestamp.startsWith(`${year + 1}-01-01T`)) && t.timestamp.slice(11, 13) < "10" && /(?:UTC|Z)\s*$/i.test(dateCell(t)));
  const offsetEdge = sales.filter((t) => sideDays.some((d) => t.timestamp.startsWith(d)) && hasOffset(dateCell(t)));
  const edgeSales = [.../* @__PURE__ */ new Set([...utcEdge, ...offsetEdge])];
  cb.that(
    "cb-year-edge",
    `No sale sits where its tax year depends on the time zone: none is timed on 1 January ${year} or 1 January ${year + 1} before 10:00 UTC, and none written with a UTC offset is dated within a day of either end of ${year}`,
    edgeSales.length === 0,
    [
      utcEdge.length ? `On ${rowList2(utcEdge.map((t) => t.rowNumber))} the sale is timed on 1 January before 10:00 UTC, which is 31 December in US time zones (Eastern until 05:00 UTC, Hawaii until 10:00 UTC); this page puts each such sale in the year of its UTC time` : "",
      offsetEdge.length ? `On ${rowList2(offsetEdge.map((t) => t.rowNumber))} the time is written with a UTC offset and dated 31 December or 1 January; this page takes the date as written, and in UTC the sale may fall in the other year` : ""
    ].filter(Boolean).join(". "),
    "warning"
  );
  if (!form) cb.that("cb-form-typed", "The gross proceeds were typed from the 1099-DA and compared", false, `Nothing was typed, so the ${year} proceeds are shown and not compared`, "warning");
  const RELABEL = {
    "cx-tie-proceeds": `The ${year} sale proceeds in the history equal the gross proceeds typed from the 1099-DA`,
    "cx-tie-count": `The number of ${year} sales in the history equals the number typed from the 1099-DA`
  };
  const tieChecks = breakdown.checks.filter((c) => c.id !== "cx-tie-accounts" && (form || !(c.id in RELABEL))).map((c) => c.id in RELABEL ? { ...c, label: RELABEL[c.id] } : c);
  const comparisons = tieChecks.filter((c) => c.id in RELABEL);
  const tieOwn = tieChecks.filter((c) => !(c.id in RELABEL));
  const RELABEL_HP = { "hp-rows": `The holding period split has every worksheet row of ${year} once, with its dates and amounts` };
  const splitChecks = split.checks.map((c) => c.id in RELABEL_HP ? { ...c, label: RELABEL_HP[c.id] } : c);
  const checks = [...comparisons, ...cb.all, ...worksheet.checks, ...read.checks, ...tieOwn, ...splitChecks, ...sheetRowChecks(problems, read.skipped)];
  return {
    layout,
    eraName: layout.era ? ERA_NAMES[layout.era] : "no era (the header has none of the price columns)",
    read,
    problems,
    worksheet,
    year: { year, rows: yearRows, shortfalls: yearShortfalls, sales: yearSales.length, split, breakdown, saleFees, convertProceeds },
    form,
    difference,
    differenceNotes: difference === null || difference === 0 ? [] : differenceNotes(difference, sizesToName(year, lessFees, yearSales, converts, edgeSales, saleFees, convertProceeds), breakdown),
    converts,
    unused,
    shortfalls,
    saleYears,
    checks
  };
}
function columnsCheck(rows, mapping) {
  const header = rows[mapping.headerRow] ?? [];
  const names = header.map(sheetNormalizeHeader);
  const own = [
    ["date", names.indexOf("timestamp"), "Timestamp"],
    ["type", names.indexOf("transaction type"), "Transaction Type"],
    ["asset", names.indexOf("asset"), "Asset"],
    ["quantity", names.indexOf("quantity transacted"), "Quantity Transacted"],
    ["amount", names.findIndex((n) => /^(?:[a-z]{3} )?subtotal$/.test(n)), "the Subtotal"],
    ["fee", names.findIndex((n) => /^(?:[a-z]{3} )?fees?(?: and or spread)?$/.test(n)), "the Fees"]
  ];
  const columns = mapping.columns;
  const off = own.filter(([role, col]) => columns[role] !== col);
  const shown = (col) => col === void 0 || col < 0 ? "no column" : `"${(header[col] ?? "").trim()}"`;
  return {
    id: "cb-columns",
    label: "The date, type, asset, quantity, amount and fee are read from the layout's own columns (Timestamp, Transaction Type, Asset, Quantity Transacted, the Subtotal and the Fees), found a second way from the exact header words",
    passed: off.length === 0,
    severity: "error",
    ...off.length ? { detail: off.map(([role, col, name]) => `${role}: read from ${shown(columns[role])}, the layout's own is ${col < 0 ? `${name}, which the header does not have` : `"${(header[col] ?? "").trim()}"`}`).join("; ") } : {}
  };
}
function cxCoinbaseYearChecks(x) {
  const checks = new CheckList();
  const { year } = x;
  const from = `${year}-01-01T00:00:00`;
  const to = `${year + 1}-01-01T00:00:00`;
  const net = (t) => BigInt(t.amount) - (x.lessFees ? BigInt(t.fee) : 0n);
  let during = 0n;
  let count = 0;
  for (const t of x.sales) {
    if (t.timestamp < from || t.timestamp >= to) continue;
    during += net(t);
    count++;
  }
  checks.that(
    "cb-year-sales",
    `The proceeds of the ${year} sales, added a second way straight from the sales read, equal the proceeds tied to the 1099-DA`,
    during === BigInt(x.tiedTotal),
    `${count} sale(s) from 1 January ${year} to 1 January ${year + 1} add up to ${formatUSD(Number(during))}; the proceeds tied are ${formatUSD(x.tiedTotal)}`
  );
  const picked = new Set(x.yearSales.map((t) => t.rowNumber));
  const onSheet = /* @__PURE__ */ new Map();
  for (const r of x.yearRows) onSheet.set(r.sellRowNumber, (onSheet.get(r.sellRowNumber) ?? 0n) + BigInt(r.proceeds));
  for (const s of x.yearShortfalls) onSheet.set(s.sellRowNumber, (onSheet.get(s.sellRowNumber) ?? 0n) + BigInt(s.proceeds));
  const tied = /* @__PURE__ */ new Map();
  for (const d of x.disposals) tied.set(d.rowNumber, (tied.get(d.rowNumber) ?? 0n) + BigInt(d.proceeds));
  const offSales = x.yearSales.filter((t) => onSheet.get(t.rowNumber) !== net(t) || tied.get(t.rowNumber) !== net(t)).map((t) => t.rowNumber);
  const strays = [.../* @__PURE__ */ new Set([...onSheet.keys(), ...tied.keys()])].filter((row) => !picked.has(row));
  let sheetTotal = 0n;
  for (const v of onSheet.values()) sheetTotal += v;
  checks.that(
    "cb-worksheet-ties",
    `Every sale of ${year} is on the worksheet with its own proceeds (plus any quantity with no lot), so the worksheet's proceeds for the year are the proceeds tied to the 1099-DA`,
    offSales.length === 0 && strays.length === 0 && sheetTotal === BigInt(x.tiedTotal),
    [offSales.length ? `not so for sale ${rowList2(offSales)}` : "", strays.length ? `worksheet or tie-out rows for sale ${rowList2(strays)}, which is not among the year's sales` : "", `worksheet ${formatUSD(Number(sheetTotal))}, tied ${formatUSD(x.tiedTotal)}`].filter(Boolean).join("; ")
  );
  return checks.all;
}
function exactSize(text2) {
  if (!text2) return null;
  try {
    const d = cxExactDecimal(text2);
    return { units: d.units < 0n ? -d.units : d.units, places: d.places };
  } catch {
    return null;
  }
}
function convertGaps(rows, layout, trades) {
  const bad = [];
  for (const t of trades) {
    if (t.convert !== "given") continue;
    const cells = rows[t.rowNumber - 1] ?? [];
    const subtotal = exactSize(sheetCell(cells, layout.columns.subtotal));
    const total = exactSize(sheetCell(cells, layout.columns.total));
    const fee = exactSize(sheetCell(cells, layout.columns.fee)) ?? { units: 0n, places: 0 };
    if (!subtotal || !total) {
      bad.push(t.rowNumber);
      continue;
    }
    const scale = Math.max(subtotal.places, total.places, fee.places, 2);
    const lift = (v) => v.units * 10n ** BigInt(scale - v.places);
    const gap = lift(total) - lift(subtotal) - lift(fee);
    const cent = 10n ** BigInt(scale - 2);
    if (-2n * gap > cent) bad.push(t.rowNumber);
  }
  return bad;
}
function convertLines(rows, layout, trades) {
  const cents = (text2) => {
    if (!text2) return null;
    try {
      const c = cxMoneyCell(text2).cents;
      return c < 0 ? -c : c;
    } catch {
      return null;
    }
  };
  const out = [];
  for (const given of trades) {
    if (given.convert !== "given") continue;
    const received = trades.find((t) => t.rowNumber === given.rowNumber && t.convert === "received");
    if (!received) continue;
    const cells = rows[given.rowNumber - 1] ?? [];
    out.push({
      rowNumber: given.rowNumber,
      timestamp: given.timestamp,
      givenAsset: given.asset,
      givenQuantity: given.quantity,
      receivedAsset: received.asset,
      receivedQuantity: received.quantity,
      valueReceived: given.amount,
      fee: cents(sheetCell(cells, layout.columns.fee)),
      valueGivenUp: cents(sheetCell(cells, layout.columns.total))
    });
  }
  return out;
}
function unusedKind(rows, mapping, p) {
  return sheetCell(rows[p.rowNumber - 1] ?? [], mapping.columns.type) || `(${p.reason})`;
}
function unusedByType(rows, mapping, skipped) {
  const groups = /* @__PURE__ */ new Map();
  for (const p of skipped) {
    const type = unusedKind(rows, mapping, p);
    const g = groups.get(type) ?? { type, rows: [], assets: [] };
    g.rows.push(p.rowNumber);
    const asset = sheetCell(rows[p.rowNumber - 1] ?? [], mapping.columns.asset).toUpperCase();
    if (asset && !g.assets.includes(asset)) g.assets.push(asset);
    groups.set(type, g);
  }
  return [...groups.values()].sort((a, b) => b.rows.length - a.rows.length || byText(a.type, b.type));
}
function unusedBefore(rows, mapping, skipped, s) {
  const counts = /* @__PURE__ */ new Map();
  for (const p of skipped) {
    const cells = rows[p.rowNumber - 1] ?? [];
    if (sheetCell(cells, mapping.columns.asset).toUpperCase() !== s.asset) continue;
    let when;
    try {
      when = cxTimestamp(sheetCell(cells, mapping.columns.date));
    } catch {
      continue;
    }
    if (when > s.disposed) continue;
    const type = unusedKind(rows, mapping, p);
    counts.set(type, (counts.get(type) ?? 0) + 1);
  }
  return [...counts].map(([type, n]) => `${type} (${n})`).join(", ");
}
function hasOffset(cell) {
  const m = /\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:UTC|GMT)?\s*[+-](\d{2}):?(\d{2})\s*$/i.exec(cell);
  return m !== null && (m[1] !== "00" || m[2] !== "00");
}
function sizesToName(year, lessFees, yearSales, converts, edgeSales, saleFees, convertProceeds) {
  const net = (t) => t.amount - (lessFees ? t.fee : 0);
  const yearConverts = converts.filter((c) => c.timestamp.startsWith(`${year}-`));
  const convertFees = sum(yearConverts.map((c) => c.fee ?? 0));
  const edgeIn = edgeSales.filter((t) => t.timestamp.startsWith(`${year}-`));
  const edgeOut = edgeSales.filter((t) => !t.timestamp.startsWith(`${year}-`));
  return [
    // Fees taken off here and not on the typed figure leave the history below it; left in here, above it.
    { size: saleFees, side: lessFees ? "below" : "above", text: `the fees on the year's sales in the history (${formatUSD(saleFees)}); the proceeds here are ${lessFees ? "after" : "before"} those fees` },
    { size: convertProceeds, side: "above", text: `the proceeds of the year's ${yearConverts.length} Convert row(s) (${formatUSD(convertProceeds)})` },
    { size: convertFees, side: "either", text: `the fees listed on the year's ${yearConverts.length} Convert row(s) (${formatUSD(convertFees)}); the coin given up is a sale here at the value received, after that fee` },
    { size: sum(edgeIn.map(net)), side: "above", text: `the proceeds of the sale(s) on ${rowList2(edgeIn.map((t) => t.rowNumber))}, which the year-edge warning names and this page counts in ${year}, though in another time zone they fall outside it (${formatUSD(sum(edgeIn.map(net)))})` },
    { size: sum(edgeOut.map(net)), side: "below", text: `the proceeds of the sale(s) on ${rowList2(edgeOut.map((t) => t.rowNumber))}, which the year-edge warning names and this page counts outside ${year}, though in another time zone they fall in it (${formatUSD(sum(edgeOut.map(net)))})` }
  ];
}
function differenceNotes(difference, sizes, breakdown) {
  const size = difference < 0 ? -difference : difference;
  const way = difference > 0 ? "above" : "below";
  const notes = sizes.filter((s) => s.size > 0 && s.size === size && (s.side === "either" || s.side === way)).map((s) => `The difference is the same size as ${s.text}.`);
  const same = (lines, what) => {
    for (const l of lines) if (way === "above" && l.proceeds === size && lines.length > 1) notes.push(`The difference is the same size as the ${what} ${l.key} (${formatUSD(l.proceeds)}, ${l.count} sale(s)).`);
  };
  same(breakdown.byAsset, "proceeds of the sales of");
  same(breakdown.byMonth, "proceeds of the sales in");
  return notes;
}
function cxCoinbaseGainsTables(r) {
  const y = r.year;
  const b = y.breakdown;
  const day = (t) => t.slice(0, 10);
  const whole = cxGainsTables(r.worksheet);
  const lines = (label, list) => [[label, "Sales", "Proceeds"], ...list.map((l) => [l.key, l.count, toDecimal(l.proceeds)]), ["Total", b.count, toDecimal(b.totalProceeds)]];
  const g = y.split.groups;
  return {
    tie: [
      ["Tax year", "Sales", "Proceeds in the history", "Typed from the 1099-DA", "Difference", "Fees on these sales"],
      [String(y.year), y.sales, toDecimal(b.totalProceeds), r.form ? toDecimal(r.form.proceeds) : "", r.difference === null ? "" : toDecimal(r.difference), toDecimal(y.saleFees)]
    ],
    byAsset: lines("Asset", b.byAsset),
    byMonth: lines("Month", b.byMonth),
    year: [
      ["Asset", "Quantity", "Date acquired", "Date disposed", "Held", "Proceeds", "Cost basis", "Gain or loss", "Sale row", "Buy row"],
      ...y.rows.map((x) => [x.asset, quantityText(x.quantity), day(x.acquired), day(x.disposed), CX_HELD_NAMES[x.held], toDecimal(x.proceeds), toDecimal(x.costBasis), toDecimal(x.gain), x.sellRowNumber, x.buyRowNumber]),
      ["Total", "", "", "", "", toDecimal(y.split.totalProceeds), toDecimal(y.split.totalCostBasis), toDecimal(y.split.totalGain), "", ""]
    ],
    held: [
      ["Held", "Rows", "Proceeds", "Cost basis", "Gain or loss"],
      ...g.map((x) => [CX_HELD_NAMES[x.held], x.count, toDecimal(x.proceeds), toDecimal(x.costBasis), toDecimal(x.gain)]),
      ["Total", g[0].count + g[1].count, toDecimal(y.split.totalProceeds), toDecimal(y.split.totalCostBasis), toDecimal(y.split.totalGain)]
    ],
    converts: [
      ["Row", "Date", "Given up", "Received", "Value received", "Fee and spread", "Value given up"],
      ...r.converts.map((c) => [c.rowNumber, day(c.timestamp), `${quantityText(c.givenQuantity)} ${c.givenAsset}`, `${quantityText(c.receivedQuantity)} ${c.receivedAsset}`, toDecimal(c.valueReceived), c.fee === null ? "" : toDecimal(c.fee), c.valueGivenUp === null ? "" : toDecimal(c.valueGivenUp)])
    ],
    unused: [["Type", "Rows", "Assets", "Row numbers"], ...r.unused.map((u) => [u.type, u.rows.length, u.assets.join(", "), rowList2(u.rows).replace(/^row\(s\) /, "")])],
    shortfalls: [
      ["Sale row", "Asset", "Date disposed", "Quantity with no lot", "Proceeds of that quantity", "Rows not used for this asset before the sale"],
      ...r.shortfalls.map((s) => [s.sellRowNumber, s.asset, day(s.disposed), quantityText(s.quantity), toDecimal(s.proceeds), s.unusedBefore])
    ],
    remaining: whole.remaining,
    history: whole.rows
  };
}

export {
  cxRoundDiv,
  cxCapitalGainsWorksheet,
  cxGainsTables,
  CX_HELD_ROLES,
  CX_HELD_LABELS,
  cxGuessHeldColumns,
  cxExtractHeldRows,
  CX_HELD_NAMES,
  cxHoldingPeriodSplit,
  cxHeldTitleChecks,
  cxHoldingPeriodTables,
  cxProceedsTieOut,
  cxDisposalsFrom,
  cxTieOutTables,
  cxCoinbaseSaleYears,
  cxCoinbaseGains,
  cxCoinbaseYearChecks,
  cxCoinbaseGainsTables
};
