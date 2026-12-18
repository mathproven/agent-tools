// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  scaledFormat,
  scaledParse
} from "./sheetInput.mjs";
import {
  columnName,
  readXlsxCells,
  strToU8,
  zipSync
} from "./fflate.mjs";
import {
  CheckList
} from "./money.mjs";

// packages/core/src/bookkeeping/sheetTotals.ts
function bkTotalsBookFromXlsx(bytes) {
  const book = readXlsxCells(bytes);
  return { source: "xlsx", sheets: book.sheets, names: book.names, recalcOnOpen: book.recalcOnOpen };
}
function bkTotalsBookFromCsv(name, rows) {
  const cells = [];
  rows.forEach(
    (row, r) => row.forEach((raw, c) => {
      const text = raw.trim();
      if (text === "") return;
      const n = readNumberText(text);
      const ref2 = `${columnName(c)}${r + 1}`;
      if (n) cells.push({ row: r, col: c, ref: ref2, kind: "number", value: n.canon, format: n.percent ? "0%" : n.decimals > 0 ? `0.${"0".repeat(n.decimals)}` : "0" });
      else cells.push({ row: r, col: c, ref: ref2, kind: "text", value: text, format: "General" });
    })
  );
  return { source: "csv", sheets: [{ name, cells, hiddenRows: [] }], names: [] };
}
var ZERO = { n: 0n, s: 0 };
var TEN = 10n;
var POW10 = [];
function pow10(k) {
  if (k < 80) return POW10[k] ??= TEN ** BigInt(k);
  return TEN ** BigInt(k);
}
function norm(n, s) {
  let m = n;
  let t = s;
  while (t > 0 && m % TEN === 0n) {
    m /= TEN;
    t--;
  }
  return { n: m, s: t };
}
function add(a, b) {
  const s = Math.max(a.s, b.s);
  return norm(a.n * pow10(s - a.s) + b.n * pow10(s - b.s), s);
}
function neg(a) {
  return { n: -a.n, s: a.s };
}
function sub(a, b) {
  return add(a, neg(b));
}
function abs(a) {
  return a.n < 0n ? neg(a) : a;
}
function cmp(a, b) {
  const s = Math.max(a.s, b.s);
  const x = a.n * pow10(s - a.s);
  const y = b.n * pow10(s - b.s);
  return x < y ? -1 : x > y ? 1 : 0;
}
function same(a, b) {
  return cmp(a, b) === 0;
}
function scaled(a, s) {
  return a.n * pow10(s - a.s);
}
function roundTo(a, d) {
  if (a.s <= d) return a;
  const div = pow10(a.s - d);
  let q = a.n / div;
  const r = a.n % div;
  if (2n * (r < 0n ? -r : r) >= div) q += a.n < 0n ? -1n : 1n;
  return d >= 0 ? norm(q, d) : norm(q * pow10(-d), 0);
}
function leadExp(a) {
  if (a.n === 0n) return null;
  return (a.n < 0n ? -a.n : a.n).toString().length - 1 - a.s;
}
function sig15(a) {
  const e = leadExp(a);
  return e === null ? a : roundTo(a, 14 - e);
}
function sig10(a) {
  const e = leadExp(a);
  return e === null ? a : roundTo(a, 9 - e);
}
function decText(a, places) {
  const r = roundTo(a, places);
  return scaledFormat(r.n * pow10(places - r.s), places);
}
function show(a, places) {
  const [whole, frac] = decText(a, places).split(".");
  const sign = whole.startsWith("-") ? "-" : "";
  const digits = whole.replace("-", "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}${digits}${frac !== void 0 ? `.${frac}` : ""}`;
}
function parseDec(text) {
  const m = /^([+-])?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d{1,3}))?$/.exec(text.trim());
  if (!m || !m[2] && !m[3]) return null;
  const frac = m[3] ?? "";
  const exp = m[4] ? Number(m[4]) : 0;
  let n = BigInt((m[2] ?? "") + frac || "0");
  let s = frac.length - exp;
  if (s < 0) {
    n *= pow10(-s);
    s = 0;
  }
  return norm(m[1] === "-" ? -n : n, s);
}
function readNumberText(raw) {
  let s = raw.trim().replace(/[−‒–]/g, "-");
  if (s === "") return null;
  let negative = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  let sign = "";
  if (/^[+-]/.test(s)) {
    sign = s[0];
    s = s.slice(1).trim();
  }
  s = s.replace(/^[$€£¥]\s?/, "");
  if (!sign && /^[+-]/.test(s)) {
    sign = s[0];
    s = s.slice(1).trim();
  }
  if (!sign && s.endsWith("-")) {
    sign = "-";
    s = s.slice(0, -1).trim();
  }
  s = s.replace(/\s?[$€£¥]$/, "");
  let percent = false;
  if (s.endsWith("%")) {
    percent = true;
    s = s.slice(0, -1).trim();
  }
  const m = /^((?:\d{1,3}(?:,\d{3})+)|\d+)?(?:\.(\d+))?$/.exec(s);
  if (!m || !m[1] && !m[2]) return null;
  const whole = (m[1] ?? "0").replace(/,/g, "");
  const frac = m[2] ?? "";
  if (whole.length > 1 && whole.startsWith("0") && !frac) return null;
  if (negative && sign) return null;
  const minus = negative !== (sign === "-");
  const canon = `${minus ? "-" : ""}${whole}${frac ? `.${frac}` : ""}`;
  const value = parseDec(canon);
  return value ? { value, canon, decimals: frac.length, percent } : null;
}
var FORMAT_CACHE = /* @__PURE__ */ new Map();
function formatInfo(code) {
  const hit = FORMAT_CACHE.get(code);
  if (hit) return hit;
  let info;
  if (!code || /general/i.test(code)) info = { decimals: null, notAmount: false };
  else {
    let first = "";
    let inQuote = false;
    for (let i = 0; i < code.length; i++) {
      const ch = code[i];
      if (ch === '"') inQuote = !inQuote;
      else if (ch === ";" && !inQuote) break;
      first += ch;
    }
    const elapsed = /\[(h+|m+|s+)\]/i.test(first);
    const c = first.replace(/"[^"]*"/g, "").replace(/\\./g, "").replace(/[_*]./g, "").replace(/\[[^\]]*\]/g, "");
    if (elapsed || /[dmyhs]/i.test(c.replace(/E[+-]/gi, ""))) info = { decimals: null, notAmount: true };
    else if (c.includes("%")) info = { decimals: null, notAmount: true };
    else if (c.trim() === "@") info = { decimals: null, notAmount: false };
    else if (/E[+-]/i.test(c) || c.includes("/") || /[0#?],+(?![0#?,])/.test(c)) info = { decimals: null, notAmount: false };
    else {
      const point = c.indexOf(".");
      info = { decimals: point < 0 ? 0 : Math.min((c.slice(point + 1).match(/[0#?]/g) ?? []).length, 20), notAmount: false };
    }
  }
  FORMAT_CACHE.set(code, info);
  return info;
}
function key(c) {
  return `${c.sheet}:${c.row}:${c.col}`;
}
function ref(row, col) {
  return `${columnName(col)}${row + 1}`;
}
function yearLike(c) {
  const v = c.num ?? c.textNum;
  return v !== null && v.s === 0 && v.n >= 1900n && v.n <= 2100n && !/[.,]/.test(c.raw);
}
function amountOf(c) {
  if (!c || c.fmt.notAmount) return null;
  return c.num ?? c.textNum;
}
function isBlank(c) {
  return !c || c.kind === "text" && c.raw.trim() === "";
}
function buildGrids(book, unreadable) {
  return book.sheets.map((s, index) => {
    const rows = [];
    const cols = [];
    let maxRow = -1;
    let maxCol = -1;
    let firstRow = Number.MAX_SAFE_INTEGER;
    for (const cell of s.cells) {
      let num = null;
      let textNum = null;
      let canon = "";
      if (cell.kind === "number") {
        num = parseDec(cell.value);
        if (num) canon = cell.value.trim();
        else unreadable.push(`${s.name}!${cell.ref} ("${cell.value.slice(0, 30)}")`);
      } else if (cell.kind === "text" && !cell.formula) {
        const t = readNumberText(cell.value);
        if (t && !t.percent) {
          textNum = t.value;
          canon = t.canon;
        }
      }
      const fmt = formatInfo(cell.format);
      const v = num ?? textNum;
      const dec = fmt.decimals ?? (v ? Math.min(sig10(v).s, 10) : 0);
      const c = { sheet: index, row: cell.row, col: cell.col, ref: cell.ref, kind: cell.kind, raw: cell.value, format: cell.format, num, textNum, canon, fmt, dec, stale: false };
      if (cell.formula) {
        c.formula = cell.formula;
        c.stale = book.recalcOnOpen === true;
      }
      (rows[cell.row] ??= [])[cell.col] = c;
      (cols[cell.col] ??= []).push(c);
      maxRow = Math.max(maxRow, cell.row);
      maxCol = Math.max(maxCol, cell.col);
      if (!isBlank(c)) firstRow = Math.min(firstRow, cell.row);
    }
    for (const col of cols) if (col) col.sort((a, b) => a.row - b.row);
    return { name: s.name, index, rows, cols, maxRow, maxCol, firstRow, hidden: new Set(s.hiddenRows), sums: /* @__PURE__ */ new Map() };
  });
}
function at(g, r, c) {
  return g.rows[r]?.[c];
}
var SUBTOTAL_INSIDE = /\b(?:SUBTOTAL|AGGREGATE)\s*\(/i;
var GROUPS = { sum: [0, 1, 2], sub9: [0], sub109: [0] };
function lowerBound(a, x) {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const m = lo + hi >>> 1;
    if (a[m] < x) lo = m + 1;
    else hi = m;
  }
  return lo;
}
function span(rows, r1, r2) {
  return [lowerBound(rows, r1), lowerBound(rows, r2 + 1)];
}
function rangeMax(dec, lo, hi) {
  if (hi <= lo) return 0;
  const k = 31 - Math.clz32(hi - lo);
  const t = dec[k];
  return Math.max(t[lo], t[hi - (1 << k)]);
}
function groupOf(g, c) {
  return c.formula && SUBTOTAL_INSIDE.test(c.formula) ? 2 : g.hidden.has(c.row) ? 1 : 0;
}
function columnSums(g, col, ledger) {
  const hit = g.sums.get(col);
  if (hit) return hit;
  const list = g.cols[col] ?? [];
  let scale = 0;
  for (const c of list) {
    const v = c.kind === "number" ? c.num : c.textNum;
    if (v && v.s > scale) scale = v.s;
  }
  const raw = [0, 1, 2].map(() => ({ cells: [], trows: [], tvals: [], brows: [], arows: [] }));
  const numbers = [];
  for (const c of list) {
    const k = groupOf(g, c);
    const p = raw[k];
    p.arows.push(c.row);
    if (c.kind === "error" || c.kind === "none") p.brows.push(c.row);
    else if (c.kind === "number" && c.num) {
      p.cells.push(c);
      numbers.push({ row: c.row, text: c.canon, group: k });
    } else if (c.kind === "text" && c.textNum && !yearLike(c)) {
      p.trows.push(c.row);
      p.tvals.push(scaled(c.textNum, scale));
    }
  }
  const bundle = (p) => {
    const n = p.cells.length;
    const rows = new Int32Array(n);
    const sum = [0n];
    const absSum = [0n];
    const shown = [0n];
    const loose = new Int32Array(n + 1);
    const drift = new Int32Array(n + 1);
    const d0 = new Int8Array(n);
    for (let i = 0; i < n; i++) {
      const c = p.cells[i];
      const v = c.num;
      const x = scaled(v, scale);
      rows[i] = c.row;
      sum.push(sum[i] + x);
      absSum.push(absSum[i] + (x < 0n ? -x : x));
      let sh = x;
      let lo = 0;
      let dr = 0;
      if (c.fmt.decimals === null) lo = 1;
      else {
        const r = roundTo(v, c.fmt.decimals);
        if (!same(r, v)) {
          dr = 1;
          sh = scaled(r, scale);
        }
      }
      shown.push(shown[i] + sh);
      loose[i + 1] = loose[i] + lo;
      drift[i + 1] = drift[i] + dr;
      d0[i] = c.dec;
    }
    const dec = [d0];
    for (let k = 1; 1 << k <= n; k++) {
      const prev = dec[k - 1];
      const half = 1 << k - 1;
      const cur = new Int8Array(n - (1 << k) + 1);
      for (let i = 0; i < cur.length; i++) cur[i] = Math.max(prev[i], prev[i + half]);
      dec.push(cur);
    }
    const tsum = [0n];
    p.tvals.forEach((v, i) => tsum.push(tsum[i] + v));
    return { rows, sum, abs: absSum, shown, loose, drift, dec, trows: Int32Array.from(p.trows), tsum, brows: Int32Array.from(p.brows), arows: Int32Array.from(p.arows) };
  };
  const column = { key: `${g.index}:${col}`, scale, groups: [bundle(raw[0]), bundle(raw[1]), bundle(raw[2])] };
  g.sums.set(col, column);
  ledger.push({ column: column.key, where: `${g.name}!${columnName(col)}`, numbers });
  return column;
}
var Unsupported = class extends Error {
  constructor(message, notSum = false) {
    super(message);
    this.notSum = notSum;
  }
};
var CELL_RE = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})(?![A-Za-z0-9_(![])/;
var COLS_RE = /^\$?([A-Za-z]{1,3}):\$?([A-Za-z]{1,3})(?![A-Za-z0-9_(![])/;
var ROWS_RE = /^\$?(\d{1,7}):\$?(\d{1,7})(?![A-Za-z0-9_.(![])/;
var TABLE_RE = /^(?:[A-Za-z_\\][A-Za-z0-9_.\\]*)?\[(?:[^[\]]|\[[^\]]*\])*\]/;
function colIndex(letters) {
  let n = 0;
  for (const ch of letters.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
var FormulaParser = class _FormulaParser {
  constructor(text, sheet, grids, names, depth = 0) {
    this.text = text;
    this.sheet = sheet;
    this.grids = grids;
    this.names = names;
    this.depth = depth;
  }
  i = 0;
  parse() {
    const node = this.expr();
    this.space();
    if (this.i < this.text.length) {
      const ch = this.text[this.i];
      throw new Unsupported(`"${ch}" in the formula`, /[*/^&=<>%]/.test(ch));
    }
    return node;
  }
  space() {
    while (this.i < this.text.length && /\s/.test(this.text[this.i])) this.i++;
  }
  peek() {
    this.space();
    return this.text[this.i] ?? "";
  }
  expr() {
    const terms = [];
    let sign = 1;
    let ch = this.peek();
    while (ch === "+" || ch === "-") {
      if (ch === "-") sign = sign === 1 ? -1 : 1;
      this.i++;
      ch = this.peek();
    }
    terms.push({ sign, node: this.term() });
    for (; ; ) {
      ch = this.peek();
      if (ch !== "+" && ch !== "-") break;
      this.i++;
      let s = ch === "-" ? -1 : 1;
      let more = this.peek();
      while (more === "+" || more === "-") {
        if (more === "-") s = s === 1 ? -1 : 1;
        this.i++;
        more = this.peek();
      }
      terms.push({ sign: s, node: this.term() });
    }
    return terms.length === 1 && terms[0].sign === 1 ? terms[0].node : { t: "add", terms };
  }
  term() {
    const ch = this.peek();
    const rest = this.text.slice(this.i);
    if (ch === "(") {
      this.i++;
      const inner = this.expr();
      if (this.peek() !== ")") throw new Unsupported("an unclosed bracket");
      this.i++;
      return inner;
    }
    const num = /^(\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?(?![A-Za-z0-9_:(])/.exec(rest);
    if (num && !ROWS_RE.test(rest)) {
      this.i += num[0].length;
      return { t: "num", v: parseDec(num[0]) };
    }
    const fn = /^(?:_xlfn\.)?([A-Za-z][A-Za-z0-9.]*)\s*\(/.exec(rest);
    if (fn) {
      this.i += fn[0].length;
      const name = fn[1].toUpperCase();
      if (name !== "SUM" && name !== "SUBTOTAL" && name !== "ROUND") throw new Unsupported(`${name}()`);
      const code = name === "SUBTOTAL" ? /^\s*(\d+)\s*,/.exec(this.text.slice(this.i)) : null;
      if (code && code[1] !== "9" && code[1] !== "109") throw new Unsupported("SUBTOTAL other than 9 or 109", true);
      const args = this.args();
      if (name === "SUM") {
        if (args.length === 0) throw new Unsupported("SUM()");
        return { t: "sum", fn: "sum", args };
      }
      if (name === "SUBTOTAL") {
        const code2 = args[0];
        if (!code2 || code2.t !== "num" || args.length < 2) throw new Unsupported("SUBTOTAL");
        const k = code2.v.s === 0 ? Number(code2.v.n) : -1;
        if (k !== 9 && k !== 109) throw new Unsupported("SUBTOTAL other than 9 or 109", true);
        return { t: "sum", fn: k === 9 ? "sub9" : "sub109", args: args.slice(1) };
      }
      if (name === "ROUND") {
        const d = args[1];
        if (args.length !== 2 || !d || d.t !== "num" || d.v.s !== 0) throw new Unsupported("ROUND");
        return { t: "round", x: args[0], d: Number(d.v.n) };
      }
      throw new Unsupported(`${name}()`);
    }
    return { t: "area", a: this.reference() };
  }
  args() {
    const out = [];
    if (this.peek() === ")") {
      this.i++;
      return out;
    }
    for (; ; ) {
      out.push(this.expr());
      const ch = this.peek();
      this.i++;
      if (ch === ")") return out;
      if (ch !== ",") throw new Unsupported("something other than cells and numbers inside its brackets", /[*/^&=<>%]/.test(ch));
    }
  }
  /** A cell, a range, whole columns or rows, on this sheet or another of the workbook, or a defined name for one. */
  reference() {
    this.space();
    let sheet = this.sheet;
    const rest = this.text.slice(this.i);
    if (/^\[\d+\]/.test(rest)) throw new Unsupported("a reference to another workbook");
    const table = TABLE_RE.exec(rest);
    if (table) throw new Unsupported(`an Excel Table reference (${table[0]}), which this page does not read`);
    const quoted = /^'((?:[^']|'')+)'!/.exec(rest);
    const plain = quoted ? null : /^([A-Za-z0-9_.À-￿]+(?::[A-Za-z0-9_.À-￿]+)?)!/.exec(rest);
    if (quoted || plain) {
      const name2 = quoted ? quoted[1].replace(/''/g, "'") : plain[1];
      if (name2.includes(":")) throw new Unsupported("a reference across several sheets");
      const found = this.grids.findIndex((g2) => g2.name.toLowerCase() === name2.toLowerCase());
      if (found < 0) throw new Unsupported(`a sheet named "${name2}" that is not in this workbook`);
      sheet = found;
      this.i += (quoted ?? plain)[0].length;
    }
    const here = this.text.slice(this.i);
    const g = this.grids[sheet];
    const cols = COLS_RE.exec(here);
    if (cols) {
      this.i += cols[0].length;
      const a = colIndex(cols[1]);
      const b = colIndex(cols[2]);
      return { sheet, r1: 0, r2: Math.max(g.maxRow, 0), c1: Math.min(a, b), c2: Math.max(a, b), single: false };
    }
    const rws = ROWS_RE.exec(here);
    if (rws) {
      this.i += rws[0].length;
      const a = Number(rws[1]) - 1;
      const b = Number(rws[2]) - 1;
      return { sheet, r1: Math.min(a, b), r2: Math.max(a, b), c1: 0, c2: Math.max(g.maxCol, 0), single: false };
    }
    const first = CELL_RE.exec(here);
    if (first) {
      this.i += first[0].length;
      const r = Number(first[2]) - 1;
      const c = colIndex(first[1]);
      const after = this.text.slice(this.i);
      if (after.startsWith(":")) {
        const second = CELL_RE.exec(after.slice(1));
        if (!second) throw new Unsupported("a range it does not read");
        this.i += 1 + second[0].length;
        const r2 = Number(second[2]) - 1;
        const c2 = colIndex(second[1]);
        return { sheet, r1: Math.min(r, r2), r2: Math.max(r, r2), c1: Math.min(c, c2), c2: Math.max(c, c2), single: false };
      }
      return { sheet, r1: r, r2: r, c1: c, c2: c, single: true };
    }
    if (here.startsWith("#REF!")) throw new Unsupported("#REF!");
    const name = /^[A-Za-z_\\][A-Za-z0-9_.\\]*/.exec(here);
    if (name && sheet === this.sheet && this.depth === 0) {
      const wanted = name[0].toLowerCase();
      const def = this.names.find((n) => n.name.toLowerCase() === wanted && n.sheet === this.sheet) ?? this.names.find((n) => n.name.toLowerCase() === wanted && n.sheet === null);
      if (!def) throw new Unsupported(`the name ${name[0]}, which this workbook does not define`);
      if (relativeName(def.ref)) throw new Unsupported(`the name ${name[0]}, whose reference (${def.ref}) is written without $ signs, so it moves with the cell that uses it, and this page does not follow it`);
      this.i += name[0].length;
      let inner;
      try {
        inner = new _FormulaParser(def.ref, this.sheet, this.grids, this.names, 1).parse();
      } catch {
        throw new Unsupported(
          /,/.test(def.ref) ? `the name ${name[0]}, which stands for several ranges at once (${def.ref})` : `the name ${name[0]}, which stands for ${def.ref}, not one range this page reads`
        );
      }
      if (inner.t !== "area") throw new Unsupported(`the name ${name[0]}, which stands for ${def.ref}, not one range`);
      return inner.a;
    }
    throw new Unsupported("something it does not read");
  }
};
function relativeName(ref2) {
  const body = ref2.replace(/'(?:[^']|'')+'!/g, " ").replace(/[^\s,:'!()+\-*/]+!/g, " ");
  const ranges = body.includes(":");
  for (const part of body.split(/[\s,:()+\-*/]+/)) {
    if (/^\$?[A-Za-z]{1,3}\$?\d{1,7}$/.test(part)) {
      if (!/^\$[A-Za-z]{1,3}\$\d{1,7}$/.test(part)) return true;
    } else if (ranges && (/^[A-Za-z]{1,3}$/.test(part) || /^\d{1,7}$/.test(part))) return true;
  }
  return false;
}
function isTotalFormula(node) {
  const hasSum = (n) => n.t === "sum" || n.t === "round" && hasSum(n.x) || n.t === "add" && n.terms.some((t) => hasSum(t.node));
  if (hasSum(node)) return true;
  const inner = node.t === "round" ? node.x : node;
  return inner.t === "add" && inner.terms.filter((t) => t.node.t === "area" && t.node.a.single).length >= 2 && inner.terms.every((t) => t.node.t === "num" || t.node.t === "area" && t.node.a.single);
}
function areaText(grids, a, here, sep = " to ") {
  const g = grids[a.sheet];
  const r2 = Math.min(a.r2, Math.max(g.maxRow, a.r1));
  const c2 = Math.min(a.c2, Math.max(g.maxCol, a.c1));
  const first = `${a.sheet === here ? "" : `${g.name}!`}${ref(a.r1, a.c1)}`;
  return a.r1 === r2 && a.c1 === c2 ? first : `${first}${sep}${ref(r2, c2)}`;
}
function refersToItself(node, self) {
  const walk = (n, inSum) => {
    if (n.t === "num") return false;
    if (n.t === "round") return walk(n.x, inSum);
    if (n.t === "add") return n.terms.some((t) => walk(t.node, false));
    if (n.t === "sum") return n.args.some((x) => walk(x, true));
    const a = n.a;
    return a.sheet === self.sheet && self.row >= a.r1 && self.row <= a.r2 && self.col >= a.c1 && self.col <= a.c2 && (inSum || a.single);
  };
  return walk(node, false);
}
function circularIn(ctx, g, col, r1, r2, self) {
  const rows = ctx.circular.get(`${g.index}:${col}`);
  if (!rows) return void 0;
  for (let i = lowerBound(rows, r1); i < rows.length && rows[i] <= r2; i++) {
    if (g.index === self.sheet && rows[i] === self.row && col === self.col) continue;
    return at(g, rows[i], col);
  }
  return void 0;
}
function evaluate(node, self, ctx) {
  const ev = { value: ZERO, raw: ZERO, abs: ZERO, count: 0, shown: ZERO, drift: 0, driftCells: [], dec: 0, constants: 0, text: [], textCount: 0, textSum: ZERO, hasMinus: false, hasRound: false, areas: [], terms: [] };
  const fail = (why) => {
    ev.problem ??= why;
    return ZERO;
  };
  const leaf = (v, sign, shown, count, size) => {
    ev.raw = sign === 1 ? add(ev.raw, v) : sub(ev.raw, v);
    ev.abs = add(ev.abs, size);
    ev.count += count;
    if (ev.shown) ev.shown = shown === null ? null : sign === 1 ? add(ev.shown, shown) : sub(ev.shown, shown);
  };
  const walk = (n, sign, fn) => {
    if (n.t === "num") {
      ev.constants++;
      leaf(n.v, sign, n.v, 1, n.v);
      ev.terms.push({ sign, text: decText(n.v, n.v.s) });
      return n.v;
    }
    if (n.t === "round") {
      ev.hasRound = true;
      return roundTo(walk(n.x, sign, null), n.d);
    }
    if (n.t === "add") {
      let total2 = ZERO;
      for (const t of n.terms) {
        if (t.sign === -1) ev.hasMinus = true;
        const s = sign === t.sign ? 1 : -1;
        const v = walk(t.node, s, null);
        total2 = t.sign === 1 ? add(total2, v) : sub(total2, v);
      }
      return total2;
    }
    if (n.t === "sum") {
      let total2 = ZERO;
      for (const arg of n.args) total2 = add(total2, walk(arg, sign, arg.t === "area" ? n.fn : null));
      return total2;
    }
    const a = n.a;
    const g = ctx.grids[a.sheet];
    if (fn === null) {
      if (!a.single) return fail(`it puts + or - directly on the range ${areaText(ctx.grids, a, self.sheet, ":")}, which is not a plain sum`);
      if (a.sheet === self.sheet && a.r1 === self.row && a.c1 === self.col) return fail(`it refers to its own cell, ${self.ref}`);
      ev.areas.push({ a, fn: null });
      const cell = at(g, a.r1, a.c1);
      const loop = circularIn(ctx, g, a.c1, a.r1, a.r1, self);
      if (loop) return fail(`it adds ${loop.ref}, whose own formula refers to its own cell (a circular reference)`);
      if (!cell || isBlank(cell)) return ZERO;
      if (cell.kind === "error") return fail(`${cell.ref} holds the error ${cell.raw}`);
      if (cell.kind === "none") return fail(`${cell.ref} has a formula with no saved result`);
      if (cell.kind === "bool") {
        if (cell.raw !== "TRUE") return ZERO;
        const one = { n: 1n, s: 0 };
        leaf(one, sign, one, 1, one);
        ev.terms.push({ sign, text: "1" });
        return one;
      }
      const v = cell.num ?? cell.textNum;
      if (!v) return fail(`${cell.ref} holds text, "${cell.raw.slice(0, 30)}"`);
      let shown = null;
      if (cell.num && cell.fmt.decimals !== null) {
        shown = roundTo(v, cell.fmt.decimals);
        if (!same(shown, v)) {
          ev.drift++;
          ev.driftCells.push(cell);
        }
      }
      leaf(v, sign, shown, 1, abs(v));
      ev.dec = Math.max(ev.dec, cell.dec);
      ev.terms.push({ sign, text: cell.canon });
      return v;
    }
    if (a.sheet === self.sheet && self.row >= a.r1 && self.row <= a.r2 && self.col >= a.c1 && self.col <= a.c2) return fail(`it adds a range that holds its own cell, ${self.ref}`);
    ev.areas.push({ a, fn });
    const r2 = Math.min(a.r2, g.maxRow);
    const c2 = Math.min(a.c2, g.maxCol);
    let total = ZERO;
    for (let c = a.c1; c <= c2 && a.r1 <= r2; c++) {
      if (!g.cols[c]?.length) continue;
      const loop = circularIn(ctx, g, c, a.r1, r2, self);
      if (loop) return fail(`it adds ${loop.ref}, whose own formula refers to its own cell (a circular reference)`);
      const col = columnSums(g, c, ctx.columns);
      if (fn === "sub9") {
        const [lo, hi] = span(col.groups[1].arows, a.r1, r2);
        if (hi > lo) return fail("its range has hidden rows, and SUBTOTAL(9) counts rows hidden by hand but not rows a filter hides, which the file does not tell apart");
      }
      let sum = 0n;
      let size = 0n;
      let shown = 0n;
      let loose = false;
      let count = 0;
      for (const k of GROUPS[fn]) {
        const b = col.groups[k];
        const [blo, bhi] = span(b.brows, a.r1, r2);
        if (bhi > blo) {
          const bad = at(g, b.brows[blo], c);
          return fail(bad.kind === "error" ? `${bad.ref} holds the error ${bad.raw}` : `${bad.ref} has a formula with no saved result`);
        }
        const [lo, hi] = span(b.rows, a.r1, r2);
        if (hi > lo) {
          sum += b.sum[hi] - b.sum[lo];
          size += b.abs[hi] - b.abs[lo];
          shown += b.shown[hi] - b.shown[lo];
          if (b.loose[hi] > b.loose[lo]) loose = true;
          ev.drift += b.drift[hi] - b.drift[lo];
          ev.dec = Math.max(ev.dec, rangeMax(b.dec, lo, hi));
          count += hi - lo;
        }
        const [tlo, thi] = span(b.trows, a.r1, r2);
        if (thi > tlo) {
          ev.textCount += thi - tlo;
          ev.textSum = add(ev.textSum, norm(b.tsum[thi] - b.tsum[tlo], col.scale));
          for (let i = tlo; i < thi && i < tlo + 6; i++) ev.text.push(at(g, b.trows[i], c));
        }
      }
      if (count === 0) continue;
      const v = norm(sum, col.scale);
      total = add(total, v);
      leaf(v, sign, loose ? null : norm(shown, col.scale), count, norm(size, col.scale));
      ev.terms.push({ sign, range: { column: col.key, r1: a.r1, r2, fn } });
    }
    return total;
  };
  ev.value = walk(node, 1, null);
  ev.text.sort((x, y) => x.sheet - y.sheet || x.row - y.row || x.col - y.col);
  ev.text = ev.text.slice(0, 6);
  return ev;
}
function agrees(stored, sum, absSum, count, decimals) {
  const diff = abs(sub(stored, sum));
  if (diff.n === 0n) return true;
  if (cmp({ n: diff.n * 2n * pow10(decimals), s: diff.s }, { n: 1n, s: 0 }) >= 0) return false;
  const size = add(absSum, abs(stored));
  const lhs = { n: diff.n * pow10(17), s: diff.s };
  const rhs = { n: size.n * BigInt(count + 2) * 12n, s: size.s };
  return cmp(lhs, rhs) <= 0;
}
function placesFor(total, stored, sum, partsDec, matches) {
  let d = Math.max(total.dec, partsDec);
  if (!matches) {
    const diff = sig15(sub(stored, sum));
    if (diff.n !== 0n && same(roundTo(diff, d), ZERO)) d = Math.max(d, Math.min(diff.s, 10));
  }
  return Math.min(d, 10);
}
function cellList(cells, max = 6) {
  if (cells.length === 0) return "no cells";
  const sorted = [...cells].sort((a, b) => a.sheet - b.sheet || a.row - b.row || a.col - b.col);
  const runs = [];
  for (const c of sorted) {
    const run = runs[runs.length - 1];
    const prev = run?.[run.length - 1];
    const next = prev && prev.sheet === c.sheet && (prev.col === c.col && prev.row + 1 === c.row && (run.length === 1 || run[0].col === c.col) || prev.row === c.row && prev.col + 1 === c.col && (run.length === 1 || run[0].row === c.row));
    if (next) run.push(c);
    else runs.push([c]);
  }
  const words = runs.flatMap((run) => run.length > 2 ? [`${run[0].ref} to ${run[run.length - 1].ref}`] : run.map((c) => c.ref));
  if (words.length > max) return `${words.slice(0, max).join(", ")} and more (${sorted.length} cells in all)`;
  return words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}
function wordList(words, max = 6) {
  if (words.length > max) return `${words.slice(0, max).join(", ")} and ${words.length - max} more`;
  return words.length <= 1 ? words[0] ?? "" : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}
var AFTER_TOTAL = /^(?:expenses?|expenditures?|income|revenues?|sales|costs?|amounts?|spent|spending|paid|received|receipts|payments?|deposits?|withdrawals?|credits?|debits?|charges?|fees?|tax(?:es)?|budget(?:ed)?|actual|operating|other|general|cash|assets?|liabilit(?:y|ies)|equity|cogs|payroll|wages|pay|payable|receivable|salar(?:y|ies)|purchases?|hours|units|value|due|owed|owing|balance|net|left|remaining|profit|loss|invoiced?|billed|collected|outstanding|gross|current|fixed|variable|monthly|annual|yearly|weekly|daily|q[1-4]|h[12]|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|for|of|in|this|year|month|quarter|week|ytd|mtd|all|after|before|excl\.?|incl\.?|including|excluding|with|without|\d{4})$/i;
function bkTotalsIsTotalLabel(text, strict = false) {
  const t = text.trim().replace(/\s+/g, " ");
  if (t.length === 0 || t.length > 40) return false;
  if (/%|\bpercent|\baverage\b|\bavg\b|\bmean\b|\brate\b|\bratio\b|\bmargin\b|\bper\b|\bcount of\b|\brunning\b/i.test(t)) return false;
  if (/^(?:(?:grand|sub|net|overall|final|report|page|column|row)[\s-]?)?totals?\s*:?$/i.test(t)) return true;
  const after = /^totals?\s*[:\-–]?\s+(.+?)\s*:?$/i.exec(t);
  if (after) {
    const words = after[1].split(" ");
    if (words.length > (strict ? 2 : 4) || /&|\band\b/i.test(after[1])) return false;
    return AFTER_TOTAL.test(words[0]);
  }
  return t.split(" ").length <= 5 && /^[\p{L}\p{N}][\p{L}\p{N} .,&'/()-]{0,30}\s(?:sub[\s-]?)?totals?\s*:?$/iu.test(t);
}
var DIFFERENCE = /\b(?:left ?over|leftover|net|balance|remaining|remainder|profit|loss|discount(?:ed)?|less|due|owed|owing|change|difference|variance|outstanding|minus)\b/i;
var TAKEN_AWAY = /\b(?:discounts?|less|deposits?|refunds?|returns?|credits?|paid|payments?|minus|rebates?|allowances?|write[- ]?offs?|deductions?|withheld|withholding)\b/i;
var DOWN_EXCLUDE = /%|\bpercent(?:age)?\b|\brates?\b|\bratio\b|\baverage\b|\bavg\b|\bmean\b|\bmargin\b|\bprice\b|\bper\b|\bbalance\b|\byears?\b|\bdates?\b|\bid\b|\bno\b\.?|\bnumber\b|#|\bcode\b|\bacct\b|\bzip\b|\bphone\b|\bref\b|\bsku\b/i;
var LINE_AMOUNT = /\bqty\b|\bquantity\b|\bunits?\b|\bhours?\b|\bhrs\b|\beach\b|\bprice\b|\brates?\b|\bwages?\b|\bhourly\b|\bper\b|\bcount\b|\bmiles\b|\bgallons\b|%|\bpercent/i;
var HEADING_WORD = /^(?:years?|fy|fiscal year|category|categories|items?|accounts?|description|months?|period|date|name)\s*:?$/i;
var DESCRIPTION_HEAD = /\b(?:description|merchant|payee|vendor|memo|details?|narrative|transactions?|particulars|name|items?)\b/i;
function sheetInfo(g) {
  const lead = [];
  const header = [];
  const headingOnly = [];
  const totals = /* @__PURE__ */ new Map();
  const strictCol = /* @__PURE__ */ new Map();
  for (let r = 0; r <= g.maxRow; r++) {
    let first;
    let filled = 0;
    const amounts = [];
    for (const c of g.rows[r] ?? []) {
      if (isBlank(c)) continue;
      filled++;
      first ??= c;
      if (amountOf(c) !== null) amounts.push(c);
    }
    lead[r] = first;
    const label = first && first.kind === "text" && !first.textNum ? first.raw.trim() : "";
    headingOnly[r] = label !== "" && filled === 1;
    let isHeader = false;
    if (amounts.length > 0 && amounts.every(yearLike)) {
      const years = amounts.map((c) => Number((c.num ?? c.textNum).n));
      isHeader = r === g.firstRow || !label || HEADING_WORD.test(label) || years.some((y, i) => i > 0 && y === years[i - 1] + 1);
    }
    header[r] = isHeader;
    if (label && first) {
      let strict = strictCol.get(first.col);
      if (strict === void 0) {
        const head = at(g, g.firstRow, first.col);
        strict = !!head && head.kind === "text" && DESCRIPTION_HEAD.test(head.raw);
        strictCol.set(first.col, strict);
      }
      if (bkTotalsIsTotalLabel(label, strict && r > g.firstRow)) totals.set(r, { col: first.col, text: label, kind: DIFFERENCE.test(label) ? "difference" : "sum" });
    }
  }
  return { lead, totals, header, headingOnly };
}
function candidate(words, cells, xlsx, sign = () => 1) {
  let sum = ZERO;
  let size = ZERO;
  let sumNoText = ZERO;
  let hasText = false;
  let dec = 0;
  let shown = xlsx ? ZERO : null;
  const parts = cells.map((cell) => ({ cell, sign: sign(cell) }));
  for (const { cell, sign: s } of parts) {
    const v = amountOf(cell);
    sum = s === 1 ? add(sum, v) : sub(sum, v);
    size = add(size, abs(v));
    if (cell.num) sumNoText = s === 1 ? add(sumNoText, v) : sub(sumNoText, v);
    else hasText = true;
    dec = Math.max(dec, cell.dec);
    if (shown) {
      if (cell.fmt.decimals === null) shown = null;
      else {
        const r = roundTo(v, cell.fmt.decimals);
        shown = s === 1 ? add(shown, r) : sub(shown, r);
      }
    }
  }
  return { words, parts, sum, abs: size, sumNoText, hasText, dec, shown };
}
function groupHeads(cells) {
  if (cells.length < 3) return null;
  const heads = [];
  let i = 0;
  while (i < cells.length) {
    const h = amountOf(cells[i]);
    let j = i + 1;
    if (j >= cells.length) return null;
    let acc = amountOf(cells[j]);
    let size = add(abs(h), abs(acc));
    while (!agrees(h, acc, size, j - i, Math.max(cells[i].dec, 2))) {
      j++;
      if (j >= cells.length) return null;
      const v = amountOf(cells[j]);
      acc = add(acc, v);
      size = add(size, abs(v));
    }
    heads.push(cells[i]);
    i = j + 1;
  }
  return heads.length >= 2 ? heads : null;
}
var KIND_WORDS = {
  formula: "Formula result does not match its cells",
  range: "SUM range stops short of the numbers above it",
  labelled: "Typed total differs from the numbers it sits with",
  text: "A number stored as text is left out of the total",
  rounding: "Total is off by rounding",
  double: "Total counts some cells twice"
};
function bkTotalsKindWords(kind, severity = "error") {
  if (severity === "error") return KIND_WORDS[kind];
  if (kind === "range") return "Warning: SUM leaves out numbers next to its range";
  const w = KIND_WORDS[kind];
  return `Warning: ${w.charAt(0).toLowerCase()}${w.slice(1)}`;
}
function bkCheckSheetTotals(book) {
  if (book.sheets.length === 0) throw new Error("This file has no sheets.");
  const unreadable = [];
  const grids = buildGrids(book, unreadable);
  const all = grids.flatMap((g) => g.rows.flatMap((row) => (row ?? []).filter((c) => !!c)));
  if (all.length === 0) throw new Error("This file has no filled cells.");
  const xlsx = book.source === "xlsx";
  const recalc = book.recalcOnOpen === true;
  const findings = [];
  const comparisons = [];
  const notChecked = [];
  const ledger = { columns: [], entries: [] };
  const ctx = { grids, columns: ledger.columns, circular: /* @__PURE__ */ new Map() };
  const found = /* @__PURE__ */ new Set();
  const where = (c) => `${grids[c.sheet].name}!${c.ref}`;
  const infos = grids.map(sheetInfo);
  const addFinding = (c, kind, total, stored, sum, places, note2, dedupe = kind, severity = "error") => {
    const id = `${key(c)}:${dedupe}`;
    if (found.has(id)) return;
    found.add(id);
    findings.push({ sheet: grids[c.sheet].name, cell: c.ref, kind, severity, total, shows: decText(stored, places), addsTo: decText(sum, places), difference: decText(sub(stored, sum), places), note: note2 });
  };
  const record = (c, how, against, stored, sum, places, result2, kind) => {
    comparisons.push({ sheet: grids[c.sheet].name, cell: c.ref, how, against, shows: decText(stored, places), addsTo: decText(sum, places), result: result2, kind });
  };
  const note = (c, reason) => {
    notChecked.push({ sheet: grids[c.sheet].name, cell: c.ref, reason });
  };
  const logLedger = (c, terms, sum, verdict, decimals) => {
    ledger.entries.push({ where: where(c), terms, total: c.canon, sum: decText(sum, sum.s), agrees: verdict, decimals });
  };
  const shownDrift = (c, stored, shownSum, count, drift, partsDec, partsText, driftText, label) => {
    if (!xlsx || c.fmt.decimals === null || shownSum === null || count < 2 || drift === 0) return;
    const shownTotal = roundTo(stored, c.fmt.decimals);
    if (same(roundTo(shownSum, c.fmt.decimals), shownTotal)) return;
    const d = Math.max(c.fmt.decimals, partsDec);
    addFinding(
      c,
      "rounding",
      label,
      shownTotal,
      shownSum,
      d,
      `${c.ref} shows ${show(shownTotal, c.fmt.decimals)}, but the amounts as shown in ${partsText} add to ${show(shownSum, d)}. The cells hold more decimals than they show (${driftText}), and the total is worked out from the full values.`,
      "rounding",
      "warning"
    );
  };
  const formulaInfo = /* @__PURE__ */ new Map();
  let formulaTotals = 0;
  const recalcReason = (textual) => `Its formula ${textual} was not compared: the file asks to be recalculated when it is opened, so the result saved with it is not final.`;
  const errorReason = (c, textual) => `It shows ${c.raw} instead of a number (its formula is ${textual}), so there is no saved total to compare.${/#REF!/i.test(c.formula ?? "") ? " Its formula refers to cells that were deleted." : ""}`;
  const totalCells = /* @__PURE__ */ new Set();
  const totalRowsByCol = /* @__PURE__ */ new Map();
  const markTotal = (c) => {
    totalCells.add(key(c));
    const k = `${c.sheet}:${c.col}`;
    (totalRowsByCol.get(k) ?? totalRowsByCol.set(k, []).get(k)).push(c.row);
  };
  const parsed = [];
  for (const c of all) {
    if (!c.formula) continue;
    const textual = `=${c.formula}`;
    const sumLike = /^\s*(?:SUM|SUBTOTAL)\s*\(/i.test(c.formula);
    let node;
    try {
      node = new FormulaParser(c.formula, c.sheet, grids, book.names).parse();
    } catch (err) {
      const looksLikeTotal = sumLike || /^\s*ROUND\s*\(\s*SUM\s*\(/i.test(c.formula) || /^[\s$A-Za-z0-9!'.:]+(?:[+-][\s$A-Za-z0-9!'.:]+)+$/.test(c.formula);
      if (!looksLikeTotal || err instanceof Unsupported && err.notSum) continue;
      markTotal(c);
      if (recalc) {
        formulaTotals++;
        note(c, recalcReason(textual));
      } else if (c.kind === "error") {
        formulaTotals++;
        note(c, errorReason(c, textual));
      } else if (sumLike && err instanceof Unsupported) {
        formulaTotals++;
        note(c, `Its formula ${textual} uses ${err.message}, so it was not compared.`);
      }
      continue;
    }
    parsed.push({ c, node });
    if (isTotalFormula(node)) markTotal(c);
    if (refersToItself(node, c)) {
      const k = `${c.sheet}:${c.col}`;
      (ctx.circular.get(k) ?? ctx.circular.set(k, []).get(k)).push(c.row);
    }
  }
  for (const list of ctx.circular.values()) list.sort((a, b) => a - b);
  for (const list of totalRowsByCol.values()) list.sort((a, b) => a - b);
  for (const { c, node } of parsed) {
    const textual = `=${c.formula}`;
    if (!isTotalFormula(node)) continue;
    formulaTotals++;
    if (recalc) {
      note(c, recalcReason(textual));
      continue;
    }
    if (c.kind === "error") {
      note(c, errorReason(c, textual));
      continue;
    }
    if (c.kind === "none") {
      note(c, `It has the formula ${textual}, but the file holds no saved result for it (a program that does not calculate wrote the file), so there is nothing to compare.`);
      continue;
    }
    if (!c.num) {
      if (c.kind === "number") note(c, `Its saved result "${c.raw.slice(0, 30)}" could not be read as a number.`);
      continue;
    }
    const ev = evaluate(node, c, ctx);
    if (ev.problem) {
      note(c, `${textual} was not compared: ${ev.problem}.`);
      continue;
    }
    const stored = c.num;
    const decimals = Math.max(c.dec, ev.dec);
    const ok = agrees(stored, ev.value, ev.abs, ev.count, decimals);
    logLedger(c, ev.terms, ev.raw, ev.hasRound ? null : ok, decimals);
    const places = placesFor(c, stored, ev.value, ev.dec, ok);
    record(c, "formula", `the cells its formula adds (${textual})`, stored, ev.value, places, ok ? "matches" : "differs", "formula");
    formulaInfo.set(key(c), { cell: c, node, ev, consistent: ok, textual });
    if (!ok) {
      addFinding(
        c,
        "formula",
        textual,
        stored,
        ev.value,
        places,
        `${c.ref} holds ${show(stored, places)}, but the cells its formula adds come to ${show(ev.value, places)}. The file's saved result is out of date: it was saved without recalculating (calculation set to manual) or written by a program that does not recalculate.`
      );
      continue;
    }
    rangeCheck(c, node, ev, textual);
    if (ev.textCount > 0 && ev.textSum.n !== 0n) {
      const withText = add(ev.value, ev.textSum);
      let textDec = 0;
      for (const t of ev.text) textDec = Math.max(textDec, t.dec);
      const p2 = placesFor(c, stored, withText, Math.max(ev.dec, textDec), false);
      const shown = ev.text.map((t) => `${t.ref} (${t.raw.trim()})`);
      const named = ev.textCount > shown.length ? `${shown.join(", ")} and ${ev.textCount - shown.length} more` : wordList(shown);
      const one = ev.textCount === 1;
      addFinding(
        c,
        "text",
        textual,
        stored,
        withText,
        p2,
        `${named} ${one ? "holds a number stored as text" : "hold numbers stored as text"}, so ${textual} leaves ${one ? "it" : "them"} out. ${c.ref} holds ${show(stored, p2)}; with ${one ? "it" : "them"} counted the cells add to ${show(withText, p2)}.`
      );
      continue;
    }
    if (!ev.hasMinus) {
      const partsText = wordList(ev.areas.map((x) => areaText(grids, x.a, c.sheet)));
      const driftText = ev.drift === ev.count - ev.constants ? partsText : ev.driftCells.length === ev.drift ? cellList(ev.driftCells, 4) : `${ev.drift} of the ${ev.count} cells`;
      shownDrift(c, stored, ev.shown, ev.count, ev.drift, ev.dec, partsText, driftText, textual);
    }
  }
  function rangeCheck(c, node, ev, textual) {
    if (ev.hasRound || ev.hasMinus || ev.constants > 0 || node.t !== "sum" || node.args.length !== 1) return;
    const arg = node.args[0];
    if (arg.t !== "area" || arg.a.sheet !== c.sheet) return;
    const a = arg.a;
    const g = grids[c.sheet];
    const info = infos[c.sheet];
    const down = a.c1 === a.c2 && a.c1 === c.col && a.r2 < c.row;
    const across = !down && a.r1 === a.r2 && a.r1 === c.row && a.c2 < c.col - 1;
    if (!down && !across) return;
    const end = down ? at(g, a.r2, c.col) : at(g, c.row, a.c2);
    if (!end || end.kind !== "number" || amountOf(end) === null) return;
    const line = (cell) => {
      if (!cell || cell.kind !== "number" || !cell.num || cell.fmt.notAmount || totalCells.has(key(cell))) return false;
      if (node.fn === "sub109" && g.hidden.has(cell.row)) return false;
      if (down) {
        if (info.header[cell.row]) return false;
        const lab = info.lead[cell.row];
        const text2 = lab && lab.kind === "text" && lab.col < c.col ? lab.raw : "";
        return !(text2 && (TAKEN_AWAY.test(text2) || DIFFERENCE.test(text2) || bkTotalsIsTotalLabel(text2)));
      }
      const head = at(g, g.firstRow, cell.col);
      const text = head && head.kind === "text" && g.firstRow < c.row ? head.raw : "";
      return !(text && (LINE_AMOUNT.test(text) || DOWN_EXCLUDE.test(text) || bkTotalsIsTotalLabel(text)));
    };
    const n = down ? c.row - 1 - a.r2 : c.col - 1 - a.c2;
    if (n > 1e3) return;
    const below = [];
    for (let i = 1; i <= n; i++) {
      const cell = down ? at(g, a.r2 + i, c.col) : at(g, c.row, a.c2 + i);
      if (!line(cell)) return;
      below.push(cell);
    }
    const above = [];
    const judgeLeft = (up, gap, canBeError) => judgeLeftFor(c, ev, textual, a, down, info, up, gap, canBeError);
    const holdsTotal = () => {
      const rows = totalRowsByCol.get(`${c.sheet}:${c.col}`) ?? [];
      const k = lowerBound(rows, a.r1);
      if (k < rows.length && rows[k] <= a.r2) return true;
      for (const r of info.totals.keys()) if (r >= a.r1 && r <= a.r2) return true;
      return false;
    };
    if (down && line(at(g, a.r1, c.col)) && !holdsTotal()) {
      for (let r = a.r1 - 1; r >= 0; r--) {
        const cell = at(g, r, c.col);
        if (!line(cell)) break;
        if (above.length >= 1e3) return;
        above.push(cell);
      }
    }
    above.reverse();
    if (below.length > 0) {
      judgeLeft([], below, true);
      return;
    }
    if (above.length > 0) judgeLeft(above, [], false);
  }
  function judgeLeftFor(c, ev, textual, a, down, info, above, below, canBeError) {
    const left = [...above, ...below];
    if (left.length === 0) return;
    let block = ev.value;
    let size = ev.abs;
    let dec = ev.dec;
    for (const p of left) {
      block = add(block, p.num);
      size = add(size, abs(p.num));
      dec = Math.max(dec, p.dec);
    }
    const stored = c.num;
    const decimals = Math.max(c.dec, dec);
    if (agrees(stored, block, size, ev.count + left.length, decimals)) return;
    const lab = info.totals.get(c.row);
    const labelled = down && lab !== void 0 && lab.kind === "sum" && lab.col < c.col;
    const error = labelled && canBeError;
    const top = above.length > 0 ? above[0].row : a.r1;
    const blockText = down ? `${ref(top, c.col)} to ${ref(c.row - 1, c.col)}` : `${ref(c.row, a.c1)} to ${ref(c.row, c.col - 1)}`;
    const words = labelled ? "the numbers above it" : down ? "the numbers directly above it" : "the numbers directly to its left";
    const where2 = above.length === 0 ? "between its range and its cell" : "directly above its range";
    const places = placesFor(c, stored, block, dec, false);
    logLedger(c, [...ev.terms, ...left.map((p) => ({ sign: 1, text: p.canon }))], block, false, decimals);
    record(c, labelled ? "total row" : "formula", `${words} (${blockText})`, stored, block, places, "differs", "range");
    const names = cellList(left);
    addFinding(
      c,
      "range",
      textual,
      stored,
      block,
      places,
      error ? `${c.ref}, in the row labelled "${lab.text}", holds ${show(stored, places)}, but the numbers above it (${blockText}) add to ${show(block, places)}. ${textual} leaves out ${names}.` : labelled ? `${c.ref}, in the row labelled "${lab.text}", holds ${show(stored, places)}, but with the numbers directly above its range (${blockText}) the column adds to ${show(block, places)}. ${textual} leaves out ${names}, directly above its range. A total often starts below an opening line, so this is a warning.` : `${c.ref} holds ${show(stored, places)}, but ${words} (${blockText}) add to ${show(block, places)}. ${textual} leaves out ${names}, ${where2}. With no total label to say what it adds, that may be meant, so this is a warning.`,
      "range",
      error ? "error" : "warning"
    );
  }
  const sumRows = /* @__PURE__ */ new Map();
  for (const fi of formulaInfo.values()) {
    const k = `${fi.cell.sheet}:${fi.cell.col}`;
    const list = sumRows.get(k) ?? [];
    list.push(fi.cell.row);
    sumRows.set(k, list);
  }
  for (const list of sumRows.values()) list.sort((a, b) => a - b);
  const overlap = (x, y) => x.sheet === y.sheet && x.r1 <= y.r2 && y.r1 <= x.r2 && x.c1 <= y.c2 && y.c1 <= x.c2;
  for (const fi of formulaInfo.values()) {
    if (!fi.consistent || fi.ev.hasMinus) continue;
    const doubled = [];
    for (const { a, fn } of fi.ev.areas) {
      if (a.c2 - a.c1 > 50 || doubled.length >= 4) continue;
      const g = grids[a.sheet];
      for (let col = a.c1; col <= Math.min(a.c2, g.maxCol) && doubled.length < 4; col++) {
        const rows = sumRows.get(`${a.sheet}:${col}`);
        if (!rows) continue;
        for (let i = lowerBound(rows, a.r1), seen = 0; i < rows.length && rows[i] <= a.r2 && seen < 50 && doubled.length < 4; i++, seen++) {
          const inner = formulaInfo.get(`${a.sheet}:${rows[i]}:${col}`);
          if (inner === fi || inner.ev.hasMinus) continue;
          if (fn !== null && fn !== "sum" && SUBTOTAL_INSIDE.test(inner.cell.formula)) continue;
          if (fn === "sub109" && g.hidden.has(inner.cell.row)) continue;
          if (inner.ev.areas.some((x) => fi.ev.areas.some((y) => overlap(x.a, y.a))) && !doubled.some((d) => d.cell === inner.cell)) doubled.push({ cell: inner.cell, textual: inner.textual });
        }
      }
    }
    if (doubled.length === 0) continue;
    const c = fi.cell;
    const stored = c.num;
    let without = fi.ev.value;
    let dec = fi.ev.dec;
    for (const d of doubled) {
      without = sub(without, d.cell.num);
      dec = Math.max(dec, d.cell.dec);
    }
    const places = placesFor(c, stored, without, dec, false);
    const names = cellList(doubled.map((d) => d.cell));
    const one = doubled.length === 1;
    addFinding(
      c,
      "double",
      fi.textual,
      stored,
      without,
      places,
      `${fi.textual} adds ${names}, which ${one ? `is itself a sum (${doubled[0].textual}) of cells` : "are themselves sums of cells"} inside the same range, so those cells are counted twice. ${c.ref} holds ${show(stored, places)}; without ${names} the cells add to ${show(without, places)}.`,
      "double",
      "warning"
    );
  }
  let labelledTotals = 0;
  const judge = (x, how, cands, name, takenAway = "") => {
    const stored = amountOf(x);
    const decimalsOf = (cd2) => Math.max(x.dec, cd2.dec);
    const against = (cd2) => `${cd2.words} (${cellList(cd2.parts.map((p) => p.cell))})`;
    const log = (cd2, verdict) => logLedger(
      x,
      cd2.parts.map((p) => ({ sign: p.sign, text: p.cell.canon })),
      cd2.sum,
      verdict,
      decimalsOf(cd2)
    );
    const label = how === "total row" ? `the row labelled "${name}"` : `the column headed "${name}"`;
    const matched = cands.find((cd2) => agrees(stored, cd2.sum, cd2.abs, cd2.parts.length, decimalsOf(cd2)));
    if (matched) {
      labelledTotals++;
      const places2 = placesFor(x, stored, matched.sum, matched.dec, true);
      log(matched, true);
      record(x, how, against(matched), stored, matched.sum, places2, "matches", "labelled");
      if (matched.parts.every((p) => p.sign === 1)) {
        const drifted = matched.parts.filter((p) => p.cell.num && p.cell.fmt.decimals !== null && !same(roundTo(p.cell.num, p.cell.fmt.decimals), p.cell.num)).map((p) => p.cell);
        const list = cellList(matched.parts.map((p) => p.cell));
        shownDrift(x, stored, matched.shown, matched.parts.length, drifted.length, matched.dec, list, cellList(drifted, 4), `${how === "total row" ? "Total row" : "Total column"} ${x.ref}`);
      }
      return;
    }
    if (takenAway) {
      note(x, `It is in ${label}, but the numbers above it include the row labelled "${takenAway}", which may be taken away rather than added, so it was not compared.`);
      return;
    }
    labelledTotals++;
    const dT = x.fmt.decimals ?? stored.s;
    for (const cd2 of cands) {
      const rounded = roundTo(cd2.sum, dT);
      const asRounded = dT >= 1 && cd2.sum.s > dT && same(stored, rounded);
      const asShown = cd2.shown !== null && !same(cd2.shown, cd2.sum) && same(stored, cd2.shown);
      if (!asRounded && !asShown) continue;
      const pl = placesFor(x, stored, cd2.sum, cd2.dec, false);
      log(cd2, false);
      record(x, how, against(cd2), stored, cd2.sum, pl, "rounding", "rounding");
      addFinding(
        x,
        "rounding",
        decText(stored, pl),
        stored,
        cd2.sum,
        pl,
        asRounded ? `${x.ref} holds ${show(stored, dT)}; ${against(cd2)} add to ${show(cd2.sum, pl)}, which rounds to ${show(rounded, dT)} at ${dT} decimal${dT === 1 ? "" : "s"}.` : `${x.ref} holds ${show(stored, pl)}, the sum of ${against(cd2)} rounded one by one to the decimals they show; their full values add to ${show(cd2.sum, pl)}.`,
        `rounding ${how}`,
        "warning"
      );
      return;
    }
    const cd = cands[0];
    const places = placesFor(x, stored, cd.sum, cd.dec, false);
    log(cd, false);
    record(x, how, against(cd), stored, cd.sum, places, "differs", "labelled");
    const whole = dT === 0 && cd.sum.s > 0 && same(stored, roundTo(cd.sum, 0)) ? " It equals their sum only when that is rounded to a whole number." : "";
    addFinding(
      x,
      "labelled",
      decText(stored, places),
      stored,
      cd.sum,
      places,
      `${x.ref}, in ${label}, holds ${show(stored, places)}, but ${against(cd)} add to ${show(cd.sum, places)}.${whole} Its parts are read from the layout, not from a formula, so this is a warning to check.`,
      `labelled ${how}`,
      "warning"
    );
  };
  for (const g of grids) {
    const info = infos[g.index];
    const totalRows = [...info.totals.keys()].sort((a, b) => a - b);
    const labelOf = (r) => {
      const l = info.lead[r];
      return l && l.kind === "text" && !l.textNum ? l.raw.trim() : "";
    };
    const sections = /* @__PURE__ */ new Map();
    let prev = -1;
    for (const t of totalRows) {
      const lab = info.totals.get(t);
      for (let c = lab.col + 1; c <= g.maxCol; c++) {
        const x = at(g, t, c);
        if (x && x.kind === "text" && !x.textNum && x.raw.trim() !== "") break;
        if (!x || amountOf(x) === null) continue;
        const block = [];
        const above = [];
        let inBlock = true;
        let hard = false;
        let heading = "";
        let blocked = null;
        for (let r = t - 1; r > prev; r--) {
          if (info.header[r]) {
            hard = true;
            const h = at(g, r, c);
            if (h && h.kind === "text") heading = h.raw.trim();
            break;
          }
          const cell = at(g, r, c);
          if (isBlank(cell)) {
            if (info.headingOnly[r]) inBlock = false;
            continue;
          }
          if (cell.kind === "error" || cell.kind === "none" || cell.stale) {
            blocked = cell;
            hard = true;
            break;
          }
          if (amountOf(cell) !== null) {
            (inBlock ? block : above).push(cell);
            continue;
          }
          hard = true;
          if (cell.kind === "text") heading = cell.raw.trim();
          break;
        }
        let sec = sections.get(c);
        const sameSection = !hard && prev >= 0 && sec !== void 0 && sec.end === prev;
        if (!sameSection || !sec) sec = { totals: [], all: [], end: t };
        const prevCell = sameSection ? at(g, prev, c) : void 0;
        const earlierCount = sec.totals.length;
        for (const p of above) sec.all.push(p);
        for (const p of block) sec.all.push(p);
        sec.totals.push(x);
        sec.end = t;
        sections.set(c, sec);
        const s = sec;
        if (x.formula || x.stale) continue;
        if (blocked) {
          note(x, `It is in the row labelled "${lab.text}", but ${blocked.ref} above it ${blocked.kind === "error" ? `holds the error ${blocked.raw}` : blocked.stale ? "holds a formula whose saved result is not final" : "has a formula with no saved result"}, so it was not compared with the numbers above it.`);
          continue;
        }
        if (heading && !bkTotalsIsTotalLabel(heading) && DOWN_EXCLUDE.test(heading)) continue;
        if (lab.kind === "difference") {
          note(x, `The label "${lab.text}" reads as an amount left after something is taken away, not a sum of the numbers above it, so it was not compared.`);
          continue;
        }
        const top = [...block].reverse();
        const cands = [];
        const grand = /\b(?:grand|overall|all)\b/i.test(lab.text) || block.length === 0;
        if (grand && earlierCount > 0) cands.push(candidate("the totals above it", s.totals.slice(0, earlierCount), xlsx));
        if (block.length > 0) cands.push(candidate("the numbers above it", top, xlsx));
        if (block.some((p) => g.hidden.has(p.row))) cands.push(candidate("the numbers above it in shown rows", top.filter((p) => !g.hidden.has(p.row)), xlsx));
        if (block.some((p) => p.formula && formulaInfo.has(key(p)))) cands.push(candidate("the numbers above it other than sums", top.filter((p) => !(p.formula && formulaInfo.has(key(p)))), xlsx));
        const heads = groupHeads(top);
        if (heads) cands.push(candidate("the group totals above it", heads, xlsx));
        const prevAmount = prevCell && amountOf(prevCell) !== null ? prevCell : void 0;
        if (prevAmount) cands.push(candidate(`the total in row ${prev + 1} and the numbers below it`, [prevAmount, ...top], xlsx));
        const takenAway = (p) => p !== prevAmount && amountOf(p).n > 0n && TAKEN_AWAY.test(labelOf(p.row));
        const away = top.find(takenAway);
        if (away) {
          const sign = (p) => takenAway(p) ? -1 : 1;
          cands.push(candidate("the numbers above it, less those labelled as taken away", top, xlsx, sign));
          if (prevAmount) cands.push(candidate(`the total in row ${prev + 1} and the numbers below it, less those labelled as taken away`, [prevAmount, ...top], xlsx, sign));
        }
        if (grand && earlierCount > 0 && s.all.length > 0) cands.push(candidate("all the numbers above it", s.all, xlsx));
        if (cands.length === 0) continue;
        judge(x, "total row", cands, lab.text, away ? labelOf(away.row) : "");
      }
      prev = t;
    }
    const totalCols = [];
    for (let r = 0; r <= g.maxRow; r++) {
      const row = g.rows[r];
      if (!row) continue;
      const first = info.lead[r];
      for (const c of row) {
        if (!c || c === first || c.kind !== "text" || c.textNum) continue;
        const text = c.raw.trim();
        if (!bkTotalsIsTotalLabel(text) || DIFFERENCE.test(text)) continue;
        let below;
        for (let k = r + 1; k <= Math.min(g.maxRow, r + 3) && !below; k++) below = at(g, k, c.col);
        if (below && amountOf(below) !== null) totalCols.push({ row: r, col: c.col, text });
      }
    }
    const headsOf = /* @__PURE__ */ new Map();
    for (const t of totalCols) (headsOf.get(t.row) ?? headsOf.set(t.row, /* @__PURE__ */ new Set()).get(t.row)).add(t.col);
    for (const tc of totalCols) {
      const heads = headsOf.get(tc.row);
      const rows = [];
      let lineAmount = false;
      let lineHead = "";
      for (let r = tc.row + 1; r <= g.maxRow && !lineAmount; r++) {
        const x = at(g, r, tc.col);
        if (isBlank(x)) continue;
        if (amountOf(x) === null) {
          if (x.kind === "text" && !x.textNum) break;
          continue;
        }
        if (x.stale) continue;
        const fi = x.formula ? formulaInfo.get(key(x)) : void 0;
        if (x.formula && !fi?.consistent) continue;
        const s1 = [];
        const s2 = [];
        const s3 = [];
        let open = true;
        let blocked = false;
        for (let c = tc.col - 1; c >= 0; c--) {
          const cell = at(g, r, c);
          if (heads.has(c)) {
            open = false;
            if (amountOf(cell) !== null) s3.push(cell);
            continue;
          }
          const head2 = at(g, tc.row, c);
          const headText = head2 && head2.kind === "text" ? head2.raw : "";
          if (headText && LINE_AMOUNT.test(headText)) {
            lineAmount = true;
            lineHead = headText.trim();
            break;
          }
          if (headText && DOWN_EXCLUDE.test(headText)) break;
          if (isBlank(cell)) continue;
          if (cell.kind === "error" || cell.kind === "none" || cell.stale) {
            blocked = true;
            break;
          }
          if (amountOf(cell) !== null) {
            s2.push(cell);
            if (open) s1.push(cell);
            continue;
          }
          break;
        }
        if (lineAmount || blocked || s2.length + s3.length === 0) continue;
        const cands = [];
        if (s1.length) cands.push(candidate("the numbers to its left", [...s1].reverse(), xlsx));
        if (s3.length && s1.length) cands.push(candidate("the subtotal and the numbers to its left", [s3[0], ...[...s1].reverse()], xlsx));
        if (s3.length) cands.push(candidate("the subtotals to its left", [...s3].reverse(), xlsx));
        if (s2.length > s1.length) cands.push(candidate("all the numbers to its left", [...s2].reverse(), xlsx));
        const v = amountOf(x);
        const ok = cands.find((cd) => agrees(v, cd.sum, cd.abs, cd.parts.length, Math.max(x.dec, cd.dec)) || !!fi && fi.ev.textCount > 0 && cd.hasText && agrees(v, cd.sumNoText, cd.abs, cd.parts.length, Math.max(x.dec, cd.dec)));
        rows.push({ x, cands, typed: !x.formula, ok });
      }
      if (lineAmount) {
        notChecked.push({
          sheet: g.name,
          cell: at(g, tc.row, tc.col).ref,
          reason: `The column headed "${tc.text}" sits beside the column headed "${lineHead}", so it reads as line amounts (a quantity, hours or a rate times a price), not a sum of the numbers to its left, and it was not compared.`
        });
        continue;
      }
      const typed = rows.filter((r) => r.typed);
      if (typed.length === 0) continue;
      const head = at(g, tc.row, tc.col);
      const considered = rows.length;
      const plain = rows.filter((r) => r.ok).length;
      if (considered < 3) {
        if (typed.some((r) => !r.ok)) notChecked.push({ sheet: g.name, cell: head.ref, reason: `The column headed "${tc.text}" has ${considered} row${considered === 1 ? "" : "s"} to go by, too few to tell whether it adds across, so it was not compared.` });
        continue;
      }
      if (plain * 2 < considered) {
        notChecked.push({ sheet: g.name, cell: head.ref, reason: `The column headed "${tc.text}" is not the sum of the numbers to its left in ${considered - plain} of its ${considered} rows, so it was not read as their total.` });
        continue;
      }
      const added = /* @__PURE__ */ new Set();
      for (const r of rows) if (r.ok) {
        for (const p of r.ok.parts) if (amountOf(p.cell).n !== 0n) added.add(p.cell.col);
      }
      const unproven = /* @__PURE__ */ new Set();
      for (const r of typed) if (!r.ok) {
        for (const p of r.cands[0].parts) if (amountOf(p.cell).n !== 0n && !added.has(p.cell.col)) unproven.add(p.cell.col);
      }
      if (unproven.size > 0) {
        const names = [...unproven].sort((a, b) => a - b).map((c) => {
          const h = at(g, tc.row, c);
          return h && h.kind === "text" ? `"${h.raw.trim()}"` : columnName(c);
        });
        notChecked.push({
          sheet: g.name,
          cell: head.ref,
          reason: `The column headed "${tc.text}" adds across in ${plain} of its ${considered} rows, but no row that adds up shows the column${names.length === 1 ? "" : "s"} headed ${wordList(names)} being added, so it was not compared.`
        });
        continue;
      }
      for (const r of typed) judge(r.x, "total column", r.cands, tc.text);
    }
  }
  const sheetIndex = new Map(grids.map((g) => [g.name, g.index]));
  const byPlace = (a, b) => {
    const ra = refPos(a.cell);
    const rb = refPos(b.cell);
    return sheetIndex.get(a.sheet) - sheetIndex.get(b.sheet) || ra.row - rb.row || ra.col - rb.col;
  };
  findings.sort(byPlace);
  notChecked.sort(byPlace);
  const numbers = all.filter((c) => c.kind === "number").length;
  const formulas = all.filter((c) => c.formula).length;
  const result = { source: book.source, sheets: grids.length, cells: all.length, numbers, formulas, formulaTotals, labelledTotals, recalcOnOpen: recalc, comparisons, findings, notChecked, checks: [], ledger };
  result.checks = bkSheetTotalsChecks(result, unreadable);
  return result;
}
function refPos(ref2) {
  const m = /^([A-Z]+)(\d+)$/.exec(ref2);
  return m ? { row: Number(m[2]), col: colIndex(m[1]) } : { row: 0, col: 0 };
}
function bkTotalsSecondPass(ledger) {
  const out = [];
  const columns = /* @__PURE__ */ new Map();
  for (const col of ledger.columns) {
    try {
      let scale = 0;
      for (const n of col.numbers) scale = Math.max(scale, placesOf(n.text));
      scale = Math.min(scale, 60);
      const read = { scale, rows: [[], [], []], sum: [[0n], [0n], [0n]], abs: [[0n], [0n], [0n]] };
      for (const n of col.numbers) {
        const v = scaledParse(n.text, scale, "number");
        const s = read.sum[n.group];
        const a = read.abs[n.group];
        read.rows[n.group].push(n.row);
        s.push(s[s.length - 1] + v);
        a.push(a[a.length - 1] + (v < 0n ? -v : v));
      }
      columns.set(col.column, read);
    } catch (err) {
      columns.set(col.column, `${col.where}: ${err instanceof Error ? err.message : "could not be read again"}`);
    }
  }
  for (const e of ledger.entries) {
    try {
      let places = Math.max(placesOf(e.total), placesOf(e.sum));
      for (const t of e.terms) {
        if (t.range) {
          const c = columns.get(t.range.column);
          if (c === void 0 || typeof c === "string") throw new Error(c ?? "a column it adds was not read");
          places = Math.max(places, c.scale);
        } else places = Math.max(places, placesOf(t.text ?? ""));
      }
      places = Math.min(places, 60);
      const read = (t) => scaledParse(t, places, "number");
      let sum = 0n;
      let size = 0n;
      let count = 0;
      for (const t of e.terms) {
        if (t.range) {
          const c = columns.get(t.range.column);
          const up = 10n ** BigInt(places - c.scale);
          for (const k of GROUPS[t.range.fn]) {
            const [lo, hi] = span(c.rows[k], t.range.r1, t.range.r2);
            const v2 = (c.sum[k][hi] - c.sum[k][lo]) * up;
            sum += t.sign === 1 ? v2 : -v2;
            size += (c.abs[k][hi] - c.abs[k][lo]) * up;
            count += hi - lo;
          }
          continue;
        }
        const v = read(t.text ?? "0");
        sum += t.sign === 1 ? v : -v;
        size += v < 0n ? -v : v;
        count++;
      }
      if (sum !== read(e.sum)) {
        out.push(`${e.where}: the parts add to ${scaledFormat(sum, places, true)} read again, not ${e.sum}`);
        continue;
      }
      if (e.agrees === null) continue;
      const total = read(e.total);
      const diff = total - sum < 0n ? sum - total : total - sum;
      const bound = (size + (total < 0n ? -total : total)) * BigInt(count + 2) * 12n;
      const agrees2 = diff === 0n || diff * 2n * 10n ** BigInt(e.decimals) < 10n ** BigInt(places) && diff * 10n ** 17n <= bound;
      if (agrees2 !== e.agrees) out.push(`${e.where}: the second pass finds the total ${agrees2 ? "equal to" : "different from"} its parts`);
    } catch (err) {
      out.push(`${e.where}: ${err instanceof Error ? err.message : "could not be read again"}`);
    }
  }
  return out;
}
function placesOf(text) {
  const m = /^[+-]?\d*(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text.trim());
  if (!m) return 0;
  return Math.max(0, (m[1] ?? "").length - (m[2] ? Number(m[2]) : 0));
}
function listOf(items, max = 12) {
  const shown = items.slice(0, max);
  return `${shown.join("; ")}${items.length > max ? `; and ${items.length - max} more, all in the tables` : ""}`;
}
function bkSheetTotalsChecks(r, unreadable = []) {
  const checks = new CheckList();
  const by = (kind, severity) => r.findings.filter((f) => f.kind === kind && (!severity || f.severity === severity));
  const line = (f) => f.kind === "rounding" ? `${f.sheet}!${f.cell}: ${f.shows} against ${f.addsTo}` : `${f.sheet}!${f.cell} holds ${f.shows}, its parts add to ${f.addsTo}`;
  checks.that("cells-read", `Every cell of the file was read: ${r.sheets} sheet(s), ${r.cells} filled cell(s), ${r.numbers} number(s), ${r.formulas} formula(s)`, unreadable.length === 0, `${unreadable.length} number cell(s) could not be read: ${listOf(unreadable)}`);
  checks.that(
    "totals-found",
    "The file has totals: SUM-style formulas, or rows and columns labelled as totals",
    r.formulaTotals + r.labelledTotals + r.notChecked.length > 0,
    "No SUM-style formula and no row or column labelled Total, Subtotal or Grand total was found, so nothing was compared",
    "warning"
  );
  const formula = by("formula");
  checks.that("formula-totals", `Every SUM-style formula's saved result equals the cells it adds (${r.formulaTotals} formula(s))`, formula.length === 0, listOf(formula.map(line)));
  const ranges = by("range", "error");
  checks.that("total-ranges", "Every SUM in a row labelled as a total takes in the unbroken run of numbers directly above it", ranges.length === 0, listOf(ranges.map(line)));
  const text = by("text");
  checks.that("text-numbers", "No number inside a summed range is stored as text", text.length === 0, listOf(text.map(line)));
  const labelled = by("labelled");
  checks.that(
    "labelled-totals",
    `Every typed number in a row or column labelled as a total equals the numbers it sits under or beside (${r.labelledTotals} compared; those parts are read from the layout, so a difference is a warning to check)`,
    labelled.length === 0,
    listOf(labelled.map(line)),
    "warning"
  );
  const loose = [...by("range", "warning"), ...by("double")];
  checks.that("formula-ranges", "No SUM leaves out numbers between its range and its cell, or counts a cell twice", loose.length === 0, listOf(loose.map(line)), "warning");
  const rounding = by("rounding");
  checks.that("rounding", "No total differs from its parts by a rounding step", rounding.length === 0, listOf(rounding.map(line)), "warning");
  checks.that("not-compared", "Every total that was found could be compared", r.notChecked.length === 0, listOf(r.notChecked.map((n) => `${n.sheet}!${n.cell}: ${n.reason}`)), "warning");
  const differs = bkTotalsSecondPass(r.ledger);
  checks.that("second-pass", `Each total's parts were read again from their text and added as whole numbers a second way, and both ways agree (${r.ledger.entries.length} comparison(s))`, differs.length === 0, listOf(differs));
  const keyOf = (sheet, cell, kind) => `${sheet}\0${cell}\0${kind}`;
  const listed = new Set(r.findings.map((f) => keyOf(f.sheet, f.cell, f.kind)));
  const differing = r.comparisons.filter((c) => c.result !== "matches");
  const missing = differing.filter((c) => !listed.has(keyOf(c.sheet, c.cell, c.kind)));
  const behind = new Set(differing.map((c) => keyOf(c.sheet, c.cell, c.kind)));
  const unexplained = r.findings.filter((f) => (f.kind === "formula" || f.kind === "labelled" || f.kind === "range") && !behind.has(keyOf(f.sheet, f.cell, f.kind)));
  checks.that(
    "findings-listed",
    `Every comparison that differs is in the findings table, and every finding of a total that differs has its comparison (${differing.length} comparison(s) differ)`,
    missing.length === 0 && unexplained.length === 0,
    [...missing.map((c) => `${c.sheet}!${c.cell} differs but is not listed`), ...unexplained.map((f) => `${f.sheet}!${f.cell} is listed with no comparison behind it`)].join("; ")
  );
  return checks.all;
}
function bkSheetTotalsTables(r) {
  return {
    findings: [
      ["Sheet", "Cell", "What was found", "Total", "Total in the file", "Its parts add to", "Difference", "Details"],
      ...r.findings.map((f) => [f.sheet, f.cell, bkTotalsKindWords(f.kind, f.severity), f.total, f.shows, f.addsTo, f.difference, f.note])
    ],
    comparisons: [["Sheet", "Cell", "Found as", "Compared with", "Total in the file", "Its parts add to", "Result"], ...r.comparisons.map((c) => [c.sheet, c.cell, c.how, c.against, c.shows, c.addsTo, c.result])],
    notChecked: [["Sheet", "Cell", "Why it was not compared"], ...r.notChecked.map((n) => [n.sheet, n.cell, n.reason])]
  };
}
function bkSheetTotalsSummary(r) {
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const errors = r.findings.filter((f) => f.severity === "error").length;
  const rounding = r.findings.filter((f) => f.kind === "rounding").length;
  const toCheck = r.findings.filter((f) => f.severity === "warning" && f.kind !== "rounding").length;
  const read = `${plural(r.formulaTotals, "SUM-style formula", "SUM-style formulas")} and ${plural(r.labelledTotals, "number", "numbers")} in rows or columns labelled as totals were found, across ${plural(r.sheets, "sheet", "sheets")} and ${plural(r.cells, "filled cell", "filled cells")}.`;
  if (r.formulaTotals + r.labelledTotals === 0 && r.notChecked.length === 0) {
    return `No totals were found to compare: the file has no SUM-style formulas and no rows or columns labelled Total, Subtotal or Grand total. ${plural(r.cells, "filled cell was", "filled cells were")} read.`;
  }
  const out = [];
  const none = errors === 0 && r.comparisons.length === 0;
  if (errors > 0) out.push(`${plural(errors, "total does", "totals do")} not match ${errors === 1 ? "its" : "their"} parts.`);
  else if (none) out.push(`No total could be compared: ${r.notChecked.length === 1 ? "the one found is" : `the ${r.notChecked.length} found are`} listed with the reason.`);
  else if (toCheck + rounding > 0) out.push("The file itself shows no total that is wrong.");
  else out.push("Every total compared matches its parts.");
  if (toCheck > 0) out.push(`${plural(toCheck, "total is", "totals are")} worth a check (listed as ${toCheck === 1 ? "a warning, not an error" : "warnings, not errors"}).`);
  if (rounding > 0) out.push(`${plural(rounding, "total is", "totals are")} off by rounding.`);
  if (r.recalcOnOpen) out.push("The file asks to be recalculated when it is opened, so the results saved with its formulas are not final and were not compared.");
  if (r.notChecked.length > 0 && !none) out.push(`${plural(r.notChecked.length, "total", "totals")} could not be compared (listed with the reason).`);
  out.push(read);
  return out.join(" ");
}
function bkTotalsSampleWorkbook() {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const sheet = (rows, widths) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>` + rows.map(
    (row, r) => `<row r="${r + 1}">` + row.map((c, i) => {
      const ref2 = `${columnName(i)}${r + 1}`;
      const s = c.s ? ` s="${c.s}"` : "";
      if (c.t !== void 0) return `<c r="${ref2}"${s} t="inlineStr"><is><t>${esc(c.t)}</t></is></c>`;
      if (c.f !== void 0) return `<c r="${ref2}"${s}><f>${esc(c.f)}</f><v>${c.v}</v></c>`;
      if (c.v !== void 0) return `<c r="${ref2}"${s}><v>${c.v}</v></c>`;
      return "";
    }).join("") + "</row>"
  ).join("") + "</sheetData></worksheet>";
  const h = (t) => ({ t, s: 1 });
  const tx = (t) => ({ t });
  const m = (v) => ({ v, s: 2 });
  const fm = (f, v) => ({ f, v, s: 2 });
  const expenses = [
    [h("Category"), h("Jan"), h("Feb"), h("Mar"), h("Q1 total")],
    [tx("Rent"), m("2400"), m("2400"), m("2400"), fm("SUM(B2:D2)", "7200")],
    [tx("Utilities"), m("310.45"), m("298.1"), m("322.8"), fm("SUM(B3:D3)", "931.35")],
    // D4 was pasted in as text.
    [tx("Software"), m("129"), m("129"), { t: "129.00", s: 2 }, fm("SUM(B4:D4)", "258")],
    // E5 was typed, with two digits swapped (263.25).
    [tx("Supplies"), m("86.2"), m("112.75"), m("64.3"), m("236.25")],
    // B6 was saved before B3 changed from 300.45 to 310.45; C6's range stops at row 4.
    [h("Total"), fm("SUM(B2:B5)", "2915.65"), fm("SUM(C2:C4)", "2827.1"), fm("SUM(D2:D5)", "2787.1")]
  ];
  const mileage = [
    [h("Trip"), h("Miles"), h("Rate"), h("Amount")],
    [tx("Jan 9 client visit"), { v: "71.2", s: 3 }, { v: "0.67", s: 4 }, fm("B2*C2", "47.704")],
    [tx("Feb 3 supplier"), { v: "64.3", s: 3 }, { v: "0.67", s: 4 }, fm("B3*C3", "43.081")],
    [tx("Mar 17 site survey"), { v: "82.2", s: 3 }, { v: "0.67", s: 4 }, fm("B4*C4", "55.074")],
    [h("Total"), { f: "SUM(B2:B4)", v: "217.7", s: 3 }, {}, fm("SUM(D2:D4)", "145.859")]
  ];
  const files = {
    "[Content_Types].xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
    ),
    "_rels/.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
    ),
    "xl/workbook.xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Q1 expenses" sheetId="1" r:id="rId1"/><sheet name="Mileage" sheetId="2" r:id="rId2"/></sheets><calcPr calcId="999999" calcMode="manual" calcOnSave="0"/></workbook>'
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'
    ),
    // One piece per line, joined at run time: a bundler folds literals joined with + into one long line.
    "xl/styles.xml": strToU8(
      [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
        '<numFmts count="1"><numFmt numFmtId="164" formatCode="0.0"/></numFmts>',
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>',
        '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>',
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
        '<cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
        '<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>',
        '<xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>'
      ].join("")
    ),
    "xl/worksheets/sheet1.xml": strToU8(sheet(expenses, [14, 12, 12, 12, 12])),
    "xl/worksheets/sheet2.xml": strToU8(sheet(mileage, [22, 9, 8, 10]))
  };
  return zipSync(files, { level: 6, mtime: new Date(Date.UTC(2026, 0, 1)) });
}
var BK_TOTALS_SAMPLE_NAME = "spreadsheet-totals-sample.xlsx";

export {
  bkTotalsBookFromXlsx,
  bkTotalsBookFromCsv,
  readNumberText,
  bkTotalsIsTotalLabel,
  bkTotalsKindWords,
  bkCheckSheetTotals,
  bkTotalsSecondPass,
  bkSheetTotalsChecks,
  bkSheetTotalsTables,
  bkSheetTotalsSummary,
  bkTotalsSampleWorkbook,
  BK_TOTALS_SAMPLE_NAME
};
