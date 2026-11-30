// Mathproven agent tools 0.1.5. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  isIsoDate,
  pmCellToCents,
  pmCellToIsoDate,
  pmNormalizeHeader,
  verifyStatementSequence
} from "./reconcile.mjs";
import {
  CheckList,
  formatUSD,
  sum,
  toDecimal
} from "./money.mjs";

// packages/core/src/sheetInput.ts
function sheetIsTotalWord(cell) {
  return /^(?:grand|statement|report|page|sub)?[\s-]*totals?\b/i.test(cell.trim());
}
function sheetRowList(rows) {
  const MAX_REASONS = 8;
  const MAX_ROWS = 20;
  const byReason = /* @__PURE__ */ new Map();
  for (const r of rows) {
    const list = byReason.get(r.reason);
    if (list) list.push(r.rowNumber);
    else byReason.set(r.reason, [r.rowNumber]);
  }
  const parts = [];
  let shown = 0;
  for (const [reason, numbers] of byReason) {
    if (parts.length === MAX_REASONS) break;
    const first = numbers.slice(0, MAX_ROWS);
    parts.push(`${reason}: row(s) ${first.join(", ")}${numbers.length > first.length ? ` and ${numbers.length - first.length} more` : ""}`);
    shown += numbers.length;
  }
  if (shown < rows.length) parts.push(`and ${rows.length - shown} more row(s) for other reasons`);
  return parts.join("; ");
}
function sheetRowChecks(problems, leftOut) {
  return [
    {
      id: "rows-read",
      label: "Every row with data could be read",
      passed: problems.length === 0,
      severity: "error",
      ...problems.length ? { detail: `${problems.length} row(s) could not be read and are not in the result. ${sheetRowList(problems)}` } : {}
    },
    {
      id: "rows-left-out",
      label: "No row with data was left out of the result",
      passed: leftOut.length === 0,
      severity: "warning",
      ...leftOut.length ? { detail: `${leftOut.length} row(s) with data are not used. ${sheetRowList(leftOut)}` } : {}
    }
  ];
}
function sheetNormalizeHeader(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function matchRow(header, roles, synonyms) {
  const names = header.map(sheetNormalizeHeader);
  const used = /* @__PURE__ */ new Set();
  const columns = {};
  let hits = 0;
  for (const role of roles) columns[role] = -1;
  for (const exact of [true, false]) {
    for (const role of roles) {
      if (columns[role] >= 0) continue;
      for (const word of synonyms[role]) {
        const col = names.findIndex((n, i) => !used.has(i) && n !== "" && (exact ? n === word : ` ${n} `.includes(` ${word} `)));
        if (col >= 0) {
          columns[role] = col;
          used.add(col);
          hits++;
          break;
        }
      }
    }
  }
  return { columns, hits };
}
function sheetGuessColumns(rows, roles, synonyms, atHeaderRow) {
  if (atHeaderRow !== void 0) return { headerRow: atHeaderRow, columns: matchRow(rows[atHeaderRow] ?? [], roles, synonyms).columns };
  let best = { headerRow: 0, ...matchRow(rows[0] ?? [], roles, synonyms) };
  for (let i = 1; i < Math.min(rows.length, 20); i++) {
    const m = matchRow(rows[i] ?? [], roles, synonyms);
    if (m.hits > best.hits) best = { headerRow: i, ...m };
  }
  return { headerRow: best.headerRow, columns: best.columns };
}
function sheetDataRows(rows, headerRow) {
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const cells = rows[i] ?? [];
    if (cells.some((c) => c.trim() !== "")) out.push({ rowNumber: i + 1, cells });
  }
  return out;
}
function sheetCell(cells, col) {
  return col >= 0 ? (cells[col] ?? "").trim() : "";
}
function scaledFormat(value, places, trim = false) {
  const v = BigInt(value);
  const abs = (v < 0n ? -v : v).toString().padStart(places + 1, "0");
  let out = places === 0 ? abs : `${abs.slice(0, abs.length - places)}.${abs.slice(abs.length - places)}`;
  if (trim && places > 0) out = out.replace(/\.?0+$/, "");
  return (v < 0n ? "-" : "") + out;
}

// packages/core/src/bookkeeping/cells.ts
function bkCellToIsoDate(raw, order = "mdy") {
  const s = raw.trim();
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(\s.*)?$/.exec(s);
  if (m) return pmCellToIsoDate(order === "dmy" ? `${m[2]}/${m[1]}/${m[3]}` : `${m[1]}/${m[2]}/${m[3]}`);
  return pmCellToIsoDate(s);
}
function bkFormatDate(iso, format) {
  if (!isIsoDate(iso)) throw new Error(`"${iso}" is not a valid date.`);
  const [y, m, d] = iso.split("-");
  return format === "iso" ? iso : format === "mdy" ? `${m}/${d}/${y}` : `${d}/${m}/${y}`;
}
function bkMoneyCell(raw, kind = "bank") {
  const s = (raw ?? "").trim();
  if (s === "" || /^[-–—]+$/.test(s)) return void 0;
  return pmCellToCents(s, { crIsNegative: kind === "card" });
}
var BK_STATEMENT_ROLES = ["date", "description", "amount", "debit", "credit", "balance"];
var BK_ROLE_LABELS = {
  date: "Date",
  description: "Description",
  amount: "Amount (one signed column)",
  debit: "Money out (debit or withdrawal column)",
  credit: "Money in (credit or deposit column)",
  balance: "Running balance"
};
var SYNONYMS = {
  date: ["date", "posting date", "posted date", "post date", "transaction date", "trans date", "effective date", "value date"],
  // 'running bal': Bank of America's checking export heads its balance column "Running Bal." (14 Nov 2026)
  balance: ["balance", "running balance", "running bal", "ledger balance", "closing balance", "available balance"],
  debit: ["debit", "debits", "debit amount", "withdrawal", "withdrawals", "withdrawal amount", "money out", "paid out", "charges"],
  credit: ["credit", "credits", "credit amount", "deposit", "deposits", "deposit amount", "money in", "paid in"],
  amount: ["amount", "transaction amount", "amt", "value"],
  description: ["description", "transaction description", "memo", "details", "narrative", "payee", "name", "particulars", "reference"]
};
var ORDER = ["date", "balance", "debit", "credit", "amount", "description"];
function matchHeaders(header) {
  const names = header.map(pmNormalizeHeader);
  const found = Object.fromEntries(ORDER.map((r) => [r, -1]));
  const taken = /* @__PURE__ */ new Set();
  for (const exact of [true, false]) {
    for (const role of ORDER) {
      if (found[role] >= 0) continue;
      search: for (const syn of SYNONYMS[role]) {
        for (let i = 0; i < names.length; i++) {
          const name = names[i];
          if (taken.has(i) || name === "") continue;
          if (exact ? name === syn : ` ${name} `.includes(` ${syn} `)) {
            found[role] = i;
            taken.add(i);
            break search;
          }
        }
      }
    }
  }
  if (found.debit >= 0 && found.credit >= 0) found.amount = -1;
  else if (found.amount >= 0) found.debit = found.credit = -1;
  return found;
}
var score = (columns) => Object.values(columns).filter((c) => c >= 0).length;
function bkGuessStatementColumns(rows, atHeaderRow) {
  let headerRow = atHeaderRow ?? Math.max(0, rows.findIndex((r) => r.some((c) => c.trim() !== "")));
  let columns = matchHeaders(rows[headerRow] ?? []);
  if (atHeaderRow === void 0) {
    rows.slice(0, 25).forEach((row, i) => {
      const candidate = matchHeaders(row);
      if (score(candidate) > score(columns)) {
        columns = candidate;
        headerRow = i;
      }
    });
  }
  return { headerRow, columns, dateOrder: "mdy", flipSigns: false };
}
function bkHeaderList(rows, headerRow) {
  const names = (rows[headerRow] ?? []).map((c) => c.trim()).filter(Boolean);
  if (names.length === 0) return "the header row is empty";
  return `headers found: ${names.slice(0, 12).join(", ")}${names.length > 12 ? ", …" : ""}`;
}

// packages/core/src/bookkeeping/merge.ts
function bkDateSpan(s) {
  const dates = s.transactions.map((t) => t.date).filter(isIsoDate).sort();
  return { first: dates[0] ?? "", last: dates[dates.length - 1] ?? "" };
}
function bkDuplicateKey(t) {
  return `${t.date}|${t.amount}|${t.description.toLowerCase().replace(/\s+/g, " ").trim()}`;
}
function bkMergeStatements(parts) {
  if (parts.length < 2) {
    throw new Error("Open at least two statements to merge.");
  }
  const summaries = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const statement = part.statement;
    const name = part.name;
    let start = statement.periodStart;
    if (!start) {
      const span = bkDateSpan(statement);
      start = span.first;
    }
    if (!start) {
      throw new Error(`"${name}" has no period start date and no dated transactions, so it cannot be placed in order.`);
    }
    let end = statement.periodEnd;
    if (!end) {
      const span = bkDateSpan(statement);
      end = span.last;
    }
    if (!end) {
      end = start;
    }
    summaries.push({
      name,
      start,
      end,
      openingBalance: statement.openingBalance,
      closingBalance: statement.closingBalance,
      count: statement.transactions.length,
      sum: sum(statement.transactions.map((t) => t.amount))
    });
  }
  const order = summaries.map((summary, index) => ({ summary, index })).sort((a, b) => a.summary.start < b.summary.start ? -1 : a.summary.start > b.summary.start ? 1 : a.index - b.index);
  const sorted = order.map((o) => o.summary);
  const statementAt = (i) => parts[order[i].index].statement;
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const merged = {
    openingBalance: first.openingBalance,
    closingBalance: last.closingBalance,
    periodStart: first.start,
    periodEnd: last.end,
    transactions: []
  };
  const sourceOf = [];
  for (let i = 0; i < sorted.length; i++) {
    const statement = statementAt(i);
    for (let j = 0; j < statement.transactions.length; j++) {
      const tx = statement.transactions[j];
      merged.transactions.push({
        date: tx.date,
        description: tx.description,
        amount: tx.amount
      });
      sourceOf.push(i);
    }
  }
  const duplicateGroups = /* @__PURE__ */ new Map();
  for (let i = 0; i < sorted.length; i++) {
    const part = sorted[i];
    const statement = statementAt(i);
    for (let j = 0; j < statement.transactions.length; j++) {
      const tx = statement.transactions[j];
      const key = bkDuplicateKey(tx);
      if (!duplicateGroups.has(key)) {
        duplicateGroups.set(key, []);
      }
      duplicateGroups.get(key).push({ part: part.name, partIndex: i, position: j + 1, transaction: { date: tx.date, description: tx.description, amount: tx.amount } });
    }
  }
  const duplicates = [];
  for (const group of duplicateGroups.values()) {
    const fromParts = new Set(group.map((g) => g.partIndex));
    if (fromParts.size > 1) {
      const first2 = group[0];
      duplicates.push({
        date: first2.transaction.date,
        description: first2.transaction.description,
        amount: first2.transaction.amount,
        occurrences: group.map((g) => ({ part: g.part, position: g.position }))
      });
    }
  }
  const table = [["Date", "Description", "Amount", "Balance", "Statement"]];
  let balance = merged.openingBalance;
  for (let i = 0; i < merged.transactions.length; i++) {
    const tx = merged.transactions[i];
    balance += tx.amount;
    table.push([
      tx.date,
      tx.description,
      toDecimal(tx.amount),
      toDecimal(balance),
      sorted[sourceOf[i]].name
    ]);
  }
  const checks = new CheckList();
  const unbalanced = [];
  for (let i = 0; i < sorted.length; i++) {
    const part = sorted[i];
    const statement = statementAt(i);
    const total = statement.openingBalance + sum(statement.transactions.map((t) => t.amount));
    if (total !== statement.closingBalance) {
      unbalanced.push({ name: part.name, opening: statement.openingBalance, sum: sum(statement.transactions.map((t) => t.amount)), closing: statement.closingBalance });
    }
  }
  checks.that(
    "parts-balance",
    "Every statement balances on its own: opening + transactions = closing",
    unbalanced.length === 0,
    unbalanced.length === 0 ? void 0 : `${unbalanced.length} statement(s) do not balance; first: ${unbalanced[0].name} is off by ${formatUSD(unbalanced[0].opening + unbalanced[0].sum - unbalanced[0].closing)}`
  );
  const sequenceChecks = verifyStatementSequence(
    sorted.map((part, i) => {
      const statement = statementAt(i);
      return { ...statement, periodStart: part.start, periodEnd: part.end };
    })
  );
  checks.addAll(sequenceChecks);
  const mergedSum = sum(merged.transactions.map((t) => t.amount));
  checks.cents(
    "merged-balance",
    "First opening balance + every transaction = last closing balance",
    merged.closingBalance,
    merged.openingBalance + mergedSum
  );
  const totalPartsCount = sorted.reduce((sum2, part) => sum2 + part.count, 0);
  checks.equal(
    "merged-count",
    "Merged transaction count = the statements’ counts added up",
    totalPartsCount,
    merged.transactions.length
  );
  const totalPartsSum = sorted.reduce((sum2, part) => sum2 + part.sum, 0);
  checks.cents(
    "merged-sum",
    "Merged total = the statements’ totals added up (second pass)",
    totalPartsSum,
    mergedSum
  );
  checks.that(
    "duplicates",
    "No transaction appears in more than one statement",
    duplicates.length === 0,
    duplicates.length === 0 ? void 0 : `${duplicates.length} transaction(s) appear in more than one statement; they are listed and were kept`,
    "warning"
  );
  return {
    parts: sorted,
    merged,
    duplicates,
    table,
    checks: checks.all
  };
}

// packages/core/src/bookkeeping/duplicates.ts
var BK_DUP_MAX_DAYS = 366;
var BK_DUP_LIST_NAMES = { exact: "Exact repeat", near: "Near repeat", none: "No repeat found" };
var MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function bkDayNumber(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const year = m ? Number(m[1]) : 0;
  const month = m ? Number(m[2]) : 0;
  const day = m ? Number(m[3]) : 0;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const length = month === 2 && leap ? 29 : MONTH_LENGTHS[month - 1] ?? 0;
  if (year < 1 || day < 1 || day > length) throw new Error(`"${iso}" is not a real calendar date written as YYYY-MM-DD.`);
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const dayOfYear = Math.floor((153 * (month > 2 ? month - 3 : month + 9) + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}
function safeCents(n, label) {
  if (n > BigInt(Number.MAX_SAFE_INTEGER) || n < -BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(`The ${label} is too large.`);
  return Number(n);
}
function bkFindDuplicates(input) {
  const days = input.nearDays;
  if (!Number.isSafeInteger(days) || days < 0 || days > BK_DUP_MAX_DAYS) {
    throw new Error(`Type the number of days as a whole number from 0 to ${BK_DUP_MAX_DAYS}, or leave it blank.`);
  }
  if (input.rows.length === 0) throw new Error("No transactions were read. Check the header row and the column mapping.");
  const numbers = /* @__PURE__ */ new Set();
  const items = input.rows.map((row, index) => {
    if (!Number.isSafeInteger(row.rowNumber) || row.rowNumber < 1) throw new Error("Every row needs its file row number, a whole number from 1 up.");
    if (numbers.has(row.rowNumber)) throw new Error(`Row number ${row.rowNumber} is used by more than one row.`);
    numbers.add(row.rowNumber);
    if (!Number.isSafeInteger(row.amount)) throw new Error(`The amount on row ${row.rowNumber} must be a whole number of cents.`);
    let day;
    try {
      day = bkDayNumber(row.date);
    } catch {
      throw new Error(`The date on row ${row.rowNumber} ("${row.date}") is not a real calendar date written as YYYY-MM-DD.`);
    }
    return { row, index, day, alike: bkDuplicateKey({ date: "", description: row.description, amount: row.amount }) };
  });
  const alike = /* @__PURE__ */ new Map();
  for (const item of items) {
    const list = alike.get(item.alike);
    if (list) list.push(item);
    else alike.set(item.alike, [item]);
  }
  const runs = [];
  const keep = (run) => {
    if (run.length > 1) runs.push({ run, first: run.reduce((least, item) => item.index < least ? item.index : least, items.length) });
  };
  for (const list of alike.values()) {
    list.sort((a, b) => a.day - b.day || a.row.rowNumber - b.row.rowNumber);
    let run = [];
    for (const item of list) {
      const before = run[run.length - 1];
      if (before !== void 0 && item.day - before.day > days) {
        keep(run);
        run = [];
      }
      run.push(item);
    }
    keep(run);
  }
  runs.sort((a, b) => a.first - b.first);
  const exactGroups = [];
  const nearGroups = [];
  const groupAt = /* @__PURE__ */ new Map();
  for (const { run } of runs) {
    const first = run[0];
    const last = run[run.length - 1];
    const kind = first.day === last.day ? "exact" : "near";
    const list = kind === "exact" ? exactGroups : nearGroups;
    let later2 = 0n;
    for (const item of run.slice(1)) later2 += BigInt(item.row.amount);
    const label = `${kind === "exact" ? "Exact" : "Near"} ${list.length + 1}`;
    const group = {
      kind,
      label,
      amount: first.row.amount,
      description: first.row.description,
      firstDate: first.row.date,
      lastDate: last.row.date,
      rowNumbers: run.map((item) => item.row.rowNumber),
      laterRows: run.length - 1,
      laterAmount: safeCents(later2, `total of the second and later rows of ${label}`)
    };
    list.push(group);
    for (const item of run) groupAt.set(item.index, group);
  }
  const tally = { exact: { rows: 0, amount: 0n }, near: { rows: 0, amount: 0n }, none: { rows: 0, amount: 0n } };
  const rows = items.map((item) => {
    const group = groupAt.get(item.index);
    const list = group ? group.kind : "none";
    tally[list].rows += 1;
    tally[list].amount += BigInt(item.row.amount);
    return { rowNumber: item.row.rowNumber, date: item.row.date, description: item.row.description, amount: item.row.amount, list, group: group ? group.label : "" };
  });
  const count = (list, label) => ({ rows: tally[list].rows, amount: safeCents(tally[list].amount, label) });
  const later = (groups2, label) => ({
    rows: groups2.reduce((n, g) => n + g.laterRows, 0),
    amount: safeCents(groups2.reduce((n, g) => n + BigInt(g.laterAmount), 0n), label)
  });
  const totals = {
    file: { rows: rows.length, amount: safeCents(tally.exact.amount + tally.near.amount + tally.none.amount, "file total") },
    exact: count("exact", "total of the exact repeats"),
    near: count("near", "total of the near repeats"),
    none: count("none", "total of the rows with no repeat found"),
    exactLater: later(exactGroups, "total of the second and later rows of the exact groups"),
    nearLater: later(nearGroups, "total of the second and later rows of the near groups")
  };
  const checks = new CheckList();
  const groups = [...exactGroups, ...nearGroups];
  const inGroups = /* @__PURE__ */ new Set();
  let placements = 0;
  for (const g of groups) {
    for (const n of g.rowNumbers) {
      inGroups.add(n);
      placements += 1;
    }
  }
  const loose = input.rows.filter((row) => !inGroups.has(row.rowNumber));
  const once = placements === inGroups.size;
  checks.that(
    "bk-dup-rows-once",
    "Every row read from the file is placed once: exact repeats + near repeats + no repeat found = rows read",
    once && placements + loose.length === input.rows.length,
    `${input.rows.length} row(s) read, ${placements + loose.length} placed${once ? "" : ", some in more than one group"}`
  );
  let straight = 0n;
  for (const row of input.rows) straight += BigInt(row.amount);
  let again = 0n;
  for (const g of groups) again += BigInt(g.amount) * BigInt(g.rowNumbers.length);
  for (const row of loose) again += BigInt(row.amount);
  checks.cents("bk-dup-readd", "The three lists add back up to the file total (second pass)", safeCents(straight, "file total"), safeCents(again, "file total"));
  return { nearDays: days, exactGroups, nearGroups, rows, totals, checks: checks.all };
}
function bkDuplicateGroupsTable(r) {
  return [
    ["Group", "Rows", "File rows", "First date", "Last date", "Description", "Amount of each row", "Second and later rows", "Amount in second and later rows"],
    ...[...r.exactGroups, ...r.nearGroups].map((g) => [g.label, g.rowNumbers.length, g.rowNumbers.join(", "), g.firstDate, g.lastDate, g.description, toDecimal(g.amount), g.laterRows, toDecimal(g.laterAmount)])
  ];
}
function bkDuplicateRowsTable(r) {
  const place = /* @__PURE__ */ new Map();
  for (const g of [...r.exactGroups, ...r.nearGroups]) {
    g.rowNumbers.forEach((n, i) => place.set(n, `${i + 1} of ${g.rowNumbers.length}`));
  }
  return [
    ["File row", "Date", "Description", "Amount", "List", "Group", "Place in group"],
    ...r.rows.map((row) => [row.rowNumber, row.date, row.description, toDecimal(row.amount), BK_DUP_LIST_NAMES[row.list], row.group, row.list === "none" ? "" : place.get(row.rowNumber) ?? ""])
  ];
}
function bkDuplicateTotalsTable(r) {
  const t = r.totals;
  const line = (name, c) => [name, c.rows, toDecimal(c.amount)];
  return [
    ["List", "Rows", "Amount"],
    line("Exact repeats", t.exact),
    line("Near repeats", t.near),
    line("No repeat found", t.none),
    line("Whole file", t.file),
    line("Second and later rows of exact groups", t.exactLater),
    line("Second and later rows of near groups", t.nearLater)
  ];
}
function bkLeftOutRows(rows, headerRow, extract) {
  const accounted = /* @__PURE__ */ new Set();
  for (const t of extract.transactions) accounted.add(t.rowNumber);
  for (const p of extract.problems) accounted.add(p.rowNumber);
  const balance = new Set((extract.balanceLines ?? []).map((b) => b.rowNumber));
  return sheetDataRows(rows, headerRow).filter((row) => !accounted.has(row.rowNumber)).map((row) => ({ rowNumber: row.rowNumber, reason: balance.has(row.rowNumber) ? "a balance line (the file's own beginning or ending balance), not a transaction" : "no date and no amount" }));
}

export {
  sheetIsTotalWord,
  sheetRowChecks,
  sheetNormalizeHeader,
  sheetGuessColumns,
  sheetDataRows,
  sheetCell,
  scaledFormat,
  bkCellToIsoDate,
  bkFormatDate,
  bkMoneyCell,
  BK_STATEMENT_ROLES,
  BK_ROLE_LABELS,
  bkGuessStatementColumns,
  bkHeaderList,
  bkMergeStatements,
  BK_DUP_MAX_DAYS,
  bkDayNumber,
  bkFindDuplicates,
  bkDuplicateGroupsTable,
  bkDuplicateRowsTable,
  bkDuplicateTotalsTable,
  bkLeftOutRows
};
