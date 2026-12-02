// Mathproven agent tools 0.1.8. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  AgentInputError,
  NONPROFITS,
  beginColumnLog,
  checkValue,
  daysInMonth,
  isVerified,
  parseCivilDate,
  present,
  readXlsx,
  takeColumnLog,
  writeXlsx
} from "./lib/nonprofits.mjs";
import "./lib/upgrades.mjs";
import {
  CheckList,
  certificateText,
  certify,
  failures,
  formatUSD,
  parseAmount,
  passedAll,
  pmNormalizeHeader
} from "./lib/gifts.mjs";

// packages/agents/src/cli.ts
import { webcrypto } from "node:crypto";

// packages/agents/src/files.ts
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, resolve } from "node:path";

// packages/core/src/construction/usStates.ts
var US_STATES = [
  ["AL", "Alabama"],
  ["AK", "Alaska"],
  ["AZ", "Arizona"],
  ["AR", "Arkansas"],
  ["CA", "California"],
  ["CO", "Colorado"],
  ["CT", "Connecticut"],
  ["DE", "Delaware"],
  ["DC", "District of Columbia"],
  ["FL", "Florida"],
  ["GA", "Georgia"],
  ["HI", "Hawaii"],
  ["ID", "Idaho"],
  ["IL", "Illinois"],
  ["IN", "Indiana"],
  ["IA", "Iowa"],
  ["KS", "Kansas"],
  ["KY", "Kentucky"],
  ["LA", "Louisiana"],
  ["ME", "Maine"],
  ["MD", "Maryland"],
  ["MA", "Massachusetts"],
  ["MI", "Michigan"],
  ["MN", "Minnesota"],
  ["MS", "Mississippi"],
  ["MO", "Missouri"],
  ["MT", "Montana"],
  ["NE", "Nebraska"],
  ["NV", "Nevada"],
  ["NH", "New Hampshire"],
  ["NJ", "New Jersey"],
  ["NM", "New Mexico"],
  ["NY", "New York"],
  ["NC", "North Carolina"],
  ["ND", "North Dakota"],
  ["OH", "Ohio"],
  ["OK", "Oklahoma"],
  ["OR", "Oregon"],
  ["PA", "Pennsylvania"],
  ["RI", "Rhode Island"],
  ["SC", "South Carolina"],
  ["SD", "South Dakota"],
  ["TN", "Tennessee"],
  ["TX", "Texas"],
  ["UT", "Utah"],
  ["VT", "Vermont"],
  ["VA", "Virginia"],
  ["WA", "Washington"],
  ["WV", "West Virginia"],
  ["WI", "Wisconsin"],
  ["WY", "Wyoming"]
];

// packages/core/src/csv.ts
var PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;
var FORMULA_START = /^[=+\-@\t\r]/;
function guardCell(value) {
  if (PLAIN_NUMBER.test(value)) return value;
  return FORMULA_START.test(value) ? `'${value}` : value;
}
function encodeCell(cell, formulaGuard) {
  if (cell === null || cell === void 0) return "";
  let s = typeof cell === "number" ? String(cell) : cell;
  if (formulaGuard) s = guardCell(s);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function toCsv(rows, options = {}) {
  const guard = options.formulaGuard ?? true;
  const eol = options.lineEnding ?? "\r\n";
  return rows.map((row2) => row2.map((c) => encodeCell(c, guard)).join(",")).join(eol) + eol;
}
function parseCsv(text) {
  const rows = [];
  let row2 = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  const src = text.charCodeAt(0) === 65279 ? text.slice(1) : text;
  while (i < src.length) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"' && /^[ \t]*$/.test(field)) {
      field = "";
      inQuotes = true;
      i++;
      continue;
    }
    if (ch === ",") {
      row2.push(field);
      field = "";
      i++;
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      row2.push(field);
      rows.push(row2);
      row2 = [];
      field = "";
      if (ch === "\r" && src[i + 1] === "\n") i++;
      i++;
      continue;
    }
    field += ch;
    i++;
  }
  if (inQuotes) throw new Error("CSV ends inside a quoted field");
  if (field !== "" || row2.length > 0) {
    row2.push(field);
    rows.push(row2);
  }
  return rows;
}

// packages/core/src/ecommerce/cells.ts
function ecSplitTextRows(text) {
  const src = text.charCodeAt(0) === 65279 ? text.slice(1) : text;
  const lines = src.split(/\r?\n/);
  const first = lines.find((l) => l.trim() !== "") ?? "";
  const tabbed = first.split("	").length > (parseCsv(first)[0]?.length ?? 1);
  if (!tabbed) return parseCsv(src);
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  const unquote = (cell) => /^"[\s\S]*"$/.test(cell) && cell.length >= 2 ? cell.slice(1, -1).replace(/""/g, '"') : cell;
  return lines.map((l) => l.split("	").map(unquote));
}
var STRIPE_CATEGORIES = new Map([
  ["charge", "sale"],
  ["charge failure", "sale"],
  ["partial capture reversal", "sale"],
  ["refund", "refund"],
  ["refund failure", "refund"],
  ["dispute", "adjustment"],
  ["dispute reversal", "adjustment"],
  ["fee", "fee"],
  ["tax", "fee"],
  ["network cost", "fee"],
  ["payout", "payout"],
  ["payout reversal", "payout"],
  ["topup", "payout"],
  ["topup reversal", "payout"],
  ...[
    "payout minimum balance hold",
    "payout minimum balance release",
    "transfer",
    "transfer reversal",
    "connect collection transfer",
    "platform earning",
    "platform earning refund",
    "risk reserved funds",
    "connect reserved funds",
    "financing payout",
    "financing payout reversal",
    "financing paydown",
    "financing paydown reversal",
    "advance",
    "advance funding",
    "anticipation repayment",
    "issuing authorization hold",
    "issuing authorization release",
    "issuing transaction",
    "issuing dispute",
    "climate order purchase",
    "climate order refund",
    "contribution",
    "unreconciled customer funds",
    "other adjustment"
  ].map((key) => [key, "adjustment"])
]);
var PAYMENT = { in: "sale", out: "adjustment" };
var BOTH = (category) => ({ in: category, out: category });
var PAYPAL_TYPES = new Map([
  ...["express check out payment", "website payment", "mobile payment", "donation payment", "subscription payment", "preapproved payment bill user payment", "direct credit card payment", "virtual terminal payment"].map((k) => [k, PAYMENT]),
  ["general payment", PAYMENT],
  // not yet seen in an unfitted file (see above)
  ["pay in 4 payment", { out: "adjustment" }],
  ["pay in 4 purchase", { out: "adjustment" }],
  ["payment refund", { in: "adjustment", out: "refund" }],
  ["payment reversal", BOTH("adjustment")],
  ["chargeback", BOTH("adjustment")],
  ["chargeback reversal", BOTH("adjustment")],
  ["chargeback fee", BOTH("fee")],
  ["fee reversal", BOTH("fee")],
  ["general withdrawal", BOTH("payout")],
  ["general withdrawal bank account", BOTH("payout")],
  // not yet seen in an unfitted file (see above)
  ["user initiated withdrawal", BOTH("payout")],
  ["bank deposit to pp account", BOTH("payout")],
  ...["general card withdrawal", "direct deposit", "general currency conversion", "user initiated currency conversion", "hold on balance for dispute investigation", "cancellation of hold for dispute resolution", "general authorization", "void of authorization"].map((k) => [k, BOTH("adjustment")])
]);
var TERRITORIES = [["PR", "Puerto Rico"], ["GU", "Guam"], ["VI", "U.S. Virgin Islands"], ["AS", "American Samoa"], ["MP", "Northern Mariana Islands"]];
var STATE_NAMES = new Map([...US_STATES, ...TERRITORIES].map(([code, name]) => [code, name]));
var STATE_BY_NAME = new Map([...US_STATES, ...TERRITORIES].map(([code, name]) => [pmNormalizeHeader(name), code]));

// packages/agents/src/files.ts
var MAX_FILE_BYTES = 50 * 1024 * 1024;
function firstFilled(sheets) {
  const filled = sheets.find((s) => s.rows.some((r) => r.some((c) => c.trim() !== "")));
  return filled ? filled.rows : [];
}
function fromCsvText(text, name) {
  const clean = text.replace(/^﻿/, "");
  const rows = ecSplitTextRows(clean);
  const sheets = [{ name, rows }];
  return { name, sheets, rows: firstFilled(sheets) };
}
function looksLikeCsvText(value) {
  const v = value.trim();
  if (/\r?\n/.test(v)) return true;
  if (!v.includes(",") || existsSync(v)) return false;
  const pathLike = /\.(csv|xlsx|xls|txt|tsv)$/i.test(v) || /[\\/]/.test(v);
  return !pathLike;
}
function readFileArgument(value) {
  if (looksLikeCsvText(value)) return fromCsvText(value, "pasted CSV");
  const path = resolve(value.trim());
  if (!existsSync(path)) throw new AgentInputError(`No file at "${value}". Give the path to a .csv or .xlsx file on this computer, or the CSV text itself.`);
  const st = statSync(path);
  if (!st.isFile()) throw new AgentInputError(`"${value}" is a folder, not a file.`);
  if (st.size > MAX_FILE_BYTES) throw new AgentInputError(`"${basename(path)}" is larger than 50 MB.`);
  const ext2 = extname(path).toLowerCase();
  const name = basename(path);
  if (ext2 === ".csv" || ext2 === ".txt" || ext2 === ".tsv") return fromCsvText(readFileSync(path, "utf8"), name);
  if (ext2 === ".xlsx") {
    let sheets;
    try {
      sheets = readXlsx(new Uint8Array(readFileSync(path)));
    } catch (err) {
      throw new AgentInputError(`"${name}" could not be read as an .xlsx workbook (${err instanceof Error ? err.message : "unreadable"}).`);
    }
    return { name, sheets, rows: firstFilled(sheets) };
  }
  if (ext2 === ".xls") throw new AgentInputError(`"${name}" is an old .xls workbook. Save it as .xlsx or .csv first.`);
  throw new AgentInputError(`"${name}" is not a .csv or .xlsx file.`);
}
function saveProblem(path) {
  const full = resolve(path.trim());
  if (existsSync(full)) return `A file is already at "${full}". Give a new file name; nothing was replaced.`;
  if (!existsSync(dirname(full))) return `The folder "${dirname(full)}" does not exist, so nothing could be saved there.`;
  return "";
}
function saveFile(path, bytes) {
  const full = resolve(path.trim());
  if (existsSync(full)) throw new AgentInputError(`A file is already at "${full}". Give a new file name; nothing was replaced.`);
  writeFileSync(full, bytes, { flag: "wx" });
  return full;
}

// packages/core/src/license.ts
var LICENSE_PREFIX = "th1";
var LICENSE_MAX_SECONDS_AHEAD = 40 * 86400;
function fromBase64Url(text) {
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function verifyLicenseKey(key, publicKeyJwk, nowSeconds) {
  if (!publicKeyJwk) return null;
  const parts = key.trim().split(".");
  if (parts.length !== 3 || parts[0] !== LICENSE_PREFIX) return null;
  try {
    const publicKey = await globalThis.crypto.subtle.importKey("jwk", publicKeyJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    const ok = await globalThis.crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publicKey, fromBase64Url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return null;
    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[1])));
    if (claims.plan !== "pro" && claims.plan !== "firm" || !Number.isSafeInteger(claims.exp)) return null;
    const exp = claims.exp;
    if (exp <= nowSeconds) return null;
    if (exp - nowSeconds > LICENSE_MAX_SECONDS_AHEAD) return null;
    return { plan: claims.plan, exp };
  } catch {
    return null;
  }
}

// packages/agents/src/publicKey.ts
var LICENSE_PUBLIC_KEY = {
  kty: "EC",
  crv: "P-256",
  x: "awxbKSQo8sU9VXdPERV0E8JN2zy7OL_DcqRccYVpuqc",
  y: "tvxiXTMZ8O-nmzNHKEpnzXx5Gd7u8YfxSt0nseKN9J8"
};

// packages/agents/src/license.ts
async function planFromKey(key, now, publicKey = LICENSE_PUBLIC_KEY) {
  const k = (key ?? "").trim();
  if (k === "") return { plan: "free", keyProblem: "", expires: "" };
  const claims = await verifyLicenseKey(k, publicKey, Math.floor(now.getTime() / 1e3));
  if (!claims) {
    return {
      plan: "free",
      keyProblem: "The key given is not a current Mathproven key (expired, mistyped, or not issued by mathproven.com), so the free plan applies. A fresh key is on the account page at https://mathproven.com/account/.",
      expires: ""
    };
  }
  return { plan: claims.plan, keyProblem: "", expires: new Date(claims.exp * 1e3).toISOString().slice(0, 10) };
}

// packages/agents/src/limits.ts
var FREE_RUNS_PER_MONTH = 3;
var FILES_PER_RUN = { free: 1, pro: 25, firm: Number.POSITIVE_INFINITY };
var PLANS_INFO_URL = "https://mathproven.com/agents/#plans";
function tooManyFilesMessage(plan, given, allowed = FILES_PER_RUN[plan]) {
  const more = plan === "free" ? "the Pro and Firm plans" : "the Firm plan";
  return `${given} files were given and this run's plan reads ${allowed} a run. Reading more files in one run is part of ${more}, which take the key from a Mathproven account page (${PLANS_INFO_URL}). Run the files in smaller groups instead.`;
}
function monthUsedMessage(tool, month) {
  return `This computer has used its ${FREE_RUNS_PER_MONTH} free runs of ${tool} for ${month}. More runs a month are part of the Pro and Firm plans, which take the key from a Mathproven account page (${PLANS_INFO_URL}). The count starts again next month.`;
}
function monthOf(now) {
  return now.toISOString().slice(0, 7);
}

// packages/agents/src/runner.ts
var SAVE_TO = {
  name: "saveTo",
  kind: "text",
  label: "Save the result to",
  description: "Optional. A path on this computer ending .xlsx or .csv: the full result and its certificate are saved there (never over an existing file). Only a verified result is saved.",
  required: false
};
var TEMPLATE_SAVE_TO = {
  name: "saveTo",
  kind: "text",
  label: "Save the workbook to",
  description: "Optional. A path on this computer ending .xlsx for the blank workbook (never over an existing file). Without it the workbook is saved under its own name in the current folder.",
  required: false
};
var KEY = {
  name: "key",
  kind: "text",
  label: "Mathproven key",
  description: 'Optional. The key from a Mathproven account page (it starts "th1."), for a Pro or Firm plan. Checked on this computer; it is never sent anywhere.',
  required: false
};
function inputsOf(entry, opts = {}) {
  const out = [...entry.inputs];
  if (entry.kind === "template") out.push(TEMPLATE_SAVE_TO);
  else if (entry.kind !== "lookup") {
    const own = entry.fileExtensions ?? [];
    out.push(own.length === 0 ? SAVE_TO : { ...SAVE_TO, description: `Optional. A path on this computer ending .xlsx or .csv (the full result and its certificate), or ${own.join(" or ")} (the file the page itself downloads). Never saved over an existing file; only a verified result is saved.` });
  }
  if (entry.limits === "site" && !opts.keyless) out.push(KEY);
  return out;
}
function refused(entry, message, note = "") {
  const text = `Mathproven, ${entry.title}: not run. ${message}`;
  return { ok: false, verified: false, text: note ? [note, text].join("\n\n") : text };
}
function fileValues(input, value) {
  const list = Array.isArray(value) ? value : [value];
  if (input.kind === "file" && list.length !== 1) throw new AgentInputError(`"${input.name}" (${input.label}) takes one file.`);
  if (list.length === 0) throw new AgentInputError(`"${input.name}" (${input.label}) has no file in it.`);
  return list.map((v) => {
    if (typeof v !== "string" || v.trim() === "") throw new AgentInputError(`"${input.name}" (${input.label}) must be a path to a .csv or .xlsx file, or the CSV text itself.`);
    return v;
  });
}
var SHEET_NAME_BAD = /[\\/?*[\]:]/g;
function sheetName(name, used) {
  const base = (name.replace(SHEET_NAME_BAD, " ").trim() || "Sheet").slice(0, 31);
  let n = base;
  for (let i = 2; used.has(n.toLowerCase()); i++) n = `${base.slice(0, 28)} ${i}`;
  used.add(n.toLowerCase());
  return n;
}
function resultFile(path, tables, certificate) {
  const lower = path.toLowerCase();
  const certRows = certificate.split("\n").map((l) => [l]);
  if (lower.endsWith(".xlsx")) {
    const used = /* @__PURE__ */ new Set();
    const sheets = tables.map((t) => ({ name: sheetName(t.name, used), rows: t.rows }));
    sheets.push({ name: sheetName("Certificate", used), rows: certRows });
    return writeXlsx(sheets);
  }
  if (lower.endsWith(".csv")) {
    const rows = [];
    for (const t of tables) {
      rows.push([t.name]);
      for (const r of t.rows) rows.push([...r]);
      rows.push([]);
    }
    for (const r of certRows) rows.push(r);
    return new TextEncoder().encode(toCsv(rows));
  }
  throw new AgentInputError(`"saveTo" must end .xlsx or .csv: "${path}".`);
}
async function runEntry(entry, rawArgs, ctx) {
  if (rawArgs !== void 0 && rawArgs !== null && (typeof rawArgs !== "object" || Array.isArray(rawArgs))) return refused(entry, "The arguments must be an object of named inputs.");
  const args = rawArgs ?? {};
  const inputs = inputsOf(entry, { keyless: ctx.keyless });
  const known = new Set(inputs.map((i) => i.name));
  const unknown = Object.keys(args).filter((k) => !known.has(k));
  if (unknown.length > 0) return refused(entry, `Unknown input(s): ${unknown.join(", ")}. This tool takes: ${inputs.map((i) => i.name).join(", ")}.`);
  const given = (name) => args[name] !== void 0 && args[name] !== null && !(typeof args[name] === "string" && args[name].trim() === "");
  const missing = inputs.filter((i) => i.required && !given(i.name));
  if (missing.length > 0) return refused(entry, `Needed and not given: ${missing.map((i) => `"${i.name}" (${i.label}: ${i.description})`).join("; ")}`);
  const keyText = ctx.keyless ? void 0 : given("key") ? String(args.key) : ctx.key;
  const planCheck = ctx.plan ? { plan: ctx.plan, keyProblem: "", expires: "" } : await planFromKey(keyText, ctx.now);
  const note = planCheck.keyProblem;
  const plan = entry.limits === "site" ? planCheck.plan : "firm";
  let saveTo = "";
  if (given("saveTo")) {
    if (typeof args.saveTo !== "string") return refused(entry, '"saveTo" must be a path written as text.', note);
    saveTo = args.saveTo.trim();
    const wanted = entry.kind === "template" ? [".xlsx"] : [".xlsx", ".csv", ...entry.fileExtensions ?? []];
    if (!wanted.some((ext2) => saveTo.toLowerCase().endsWith(ext2))) return refused(entry, `"saveTo" must end ${wanted.join(" or ")}: "${saveTo}".`, note);
    if (!ctx.writeFile) return refused(entry, 'Saving a file is not available here. Run it again without "saveTo".', note);
    const problem = ctx.saveProblem?.(saveTo) ?? "";
    if (problem) return refused(entry, problem, note);
  }
  const files = {};
  const values = {};
  try {
    for (const input of entry.inputs) {
      if (!given(input.name)) {
        values[input.name] = void 0;
        continue;
      }
      if (input.kind === "file" || input.kind === "files") {
        const list = fileValues(input, args[input.name]);
        const allowed = plan === "free" ? Math.max(FILES_PER_RUN.free, entry.freeFilesPerRun ?? 0) : FILES_PER_RUN[plan];
        if (list.length > allowed) return refused(entry, ctx.keyless ? `${list.length} files were given and this copy of the tool reads ${allowed} a run. Run the files in smaller groups.` : tooManyFilesMessage(plan, list.length, allowed), note);
        files[input.name] = list.map((v) => ctx.readFile(v));
      } else {
        values[input.name] = checkValue(input, args[input.name]);
      }
    }
  } catch (err) {
    return refused(entry, err instanceof Error ? err.message : "An input could not be read.", note);
  }
  const month = monthOf(ctx.now);
  const counted = entry.limits === "site" && plan === "free" && ctx.counter !== void 0;
  if (counted && ctx.counter.used(entry.name, month) >= FREE_RUNS_PER_MONTH) return refused(entry, monthUsedMessage(entry.title, month), note);
  let result;
  let columnsRead = [];
  beginColumnLog();
  try {
    result = entry.run({ files, values, now: ctx.now });
  } catch (err) {
    takeColumnLog();
    return refused(entry, err instanceof Error ? err.message : "The input could not be used.", note);
  }
  columnsRead = takeColumnLog();
  const verified = isVerified(result.checks);
  const cert = await certify(entry.name, ctx.version, result.checks, JSON.stringify(result.tables), ctx.now);
  const certText = certificateText(cert);
  let savedTo = null;
  let saveNote = "";
  if (verified && entry.kind === "template" && result.file) {
    if (!ctx.writeFile) return refused(entry, "The workbook is made as a file, and saving files is not available where this ran. Run it where files can be saved (Claude Code, Cowork on this computer, or the local server), or download it from the web page.", note);
    const target = saveTo !== "" ? saveTo : result.file.suggestedName;
    try {
      savedTo = ctx.writeFile(target, result.file.bytes);
    } catch (err) {
      return refused(entry, err instanceof Error ? err.message : "The workbook could not be saved.", note);
    }
  } else if (verified && saveTo !== "") {
    try {
      const own = result.file !== void 0 && (entry.fileExtensions ?? []).some((ext2) => saveTo.toLowerCase().endsWith(ext2.toLowerCase()));
      savedTo = ctx.writeFile(saveTo, own ? result.file.bytes : resultFile(saveTo, result.tables, certText));
    } catch (err) {
      return refused(entry, err instanceof Error ? err.message : "The file could not be saved.", note);
    }
  } else if (!verified && saveTo !== "") {
    saveNote = "Nothing was saved: only a verified result is saved.";
  }
  if (counted) ctx.counter.add(entry.name, month);
  const shown = present(entry, result, ctx.ref, certText, savedTo, columnsRead);
  const text = [note, shown.text, saveNote].filter((s) => s !== "").join("\n\n");
  return { ok: true, verified: shown.verified, text, structured: shown.structured };
}

// packages/agents/src/version.ts
var AGENTS_VERSION = "0.1.4";

// packages/agents/src/cli.ts
var DEFAULT_SCRIPT = "scripts/mathproven.mjs";
var BOOLEAN_WORDS = /^(true|false|yes|no)$/i;
function parseFlags(tokens, kinds = /* @__PURE__ */ new Map()) {
  const flags = {};
  let stray = 0;
  const noValue = [];
  const put = (name, value) => {
    const had = flags[name];
    if (had === void 0) flags[name] = value;
    else flags[name] = Array.isArray(had) ? [...had, value] : [had, value];
  };
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token.startsWith("--") || token === "--") {
      stray++;
      continue;
    }
    const body = token.slice(2);
    const eq = body.indexOf("=");
    if (eq > 0) {
      put(body.slice(0, eq), body.slice(eq + 1));
      continue;
    }
    const next = tokens[i + 1];
    const kind = body === "json" ? "text" : kinds.get(body);
    if (kind === "boolean") {
      if (next !== void 0 && BOOLEAN_WORDS.test(next)) {
        put(body, next);
        i++;
      } else put(body, true);
    } else if (kind !== void 0) {
      if (next === void 0) noValue.push(body);
      else {
        put(body, next);
        i++;
      }
    } else if (next === void 0 || next.startsWith("--")) put(body, true);
    else {
      put(body, next);
      i++;
    }
  }
  return { flags, stray, noValue };
}
function inputPlaceholder(input) {
  switch (input.kind) {
    case "file":
      return "<path to a .csv or .xlsx file>";
    case "files":
      return "<path to a .csv or .xlsx file>";
    case "amount":
      return "<amount, such as 1,234.56>";
    case "amounts":
      return '["<amount>","<amount>"]';
    case "date":
      return "<YYYY-MM-DD>";
    case "year":
      return "<YYYY>";
    case "number":
      return "<number>";
    case "choice":
      return `<${(input.choices ?? []).join("|")}>`;
    case "boolean":
      return "<true|false>";
    case "text":
      return "<text>";
  }
}
function quoted(text) {
  return `'${text.replace(/'/g, "'\\''")}'`;
}
function commandLine(entry, script = DEFAULT_SCRIPT) {
  const parts = ["node", script, entry.name];
  for (const input of entry.inputs) {
    if (!input.required) continue;
    parts.push(`--${input.name}`, quoted(inputPlaceholder(input)));
  }
  return parts.join(" ");
}
function inputLine(input) {
  const many = input.kind === "files" || input.kind === "amounts" ? " (repeat the option for each one)" : "";
  return `--${input.name} ${inputPlaceholder(input)}  ${input.required ? "needed" : "optional"}. ${input.label}: ${input.description}${many}`;
}
function describeEntry(entry, options) {
  const script = options.script ?? DEFAULT_SCRIPT;
  return [
    `${entry.title} (${entry.name})`,
    "",
    entry.description,
    "",
    "Inputs:",
    ...inputsOf(entry, { keyless: options.keyless === true }).map((i) => `  ${inputLine(i)}`),
    "",
    "Run:",
    `  ${commandLine(entry, script)}`,
    "",
    `Every input can also be given as --<input>=<value> (for a value that starts with "--"), or all at once as --json '{"<input>": "<value>"}'.`
  ].join("\n");
}
function usage(options) {
  const script = options.script ?? DEFAULT_SCRIPT;
  const lines = [
    "Mathproven: verified paperwork math, run where your assistant runs. Nothing is sent to Mathproven.",
    "",
    `  node ${script} list                      the tools here`,
    `  node ${script} describe <tool>           a tool's inputs and its command`,
    `  node ${script} <tool> --<input> <value>  run a tool`,
    `  node ${script} <tool> --<input>=<value>  the same, for a value that starts with "--"`,
    `  node ${script} <tool> --json '<object>'  run a tool with its inputs as one JSON object`
  ];
  if (options.keyHelp) lines.push("", options.keyHelp);
  lines.push("", "Exit code 0: verified. 2: a check failed (NOT VERIFIED). 1: nothing was calculated.");
  return lines.join("\n");
}
function listText(entries2, json) {
  if (json) return JSON.stringify(entries2.map((e) => ({ name: e.name, title: e.title, kind: e.kind, section: e.section })));
  return entries2.map((e) => `${e.name}: ${e.title}`).join("\n");
}
function findEntry(entries2, name) {
  if (!name) return void 0;
  const want = name.trim().toLowerCase().replace(/-/g, "_");
  return entries2.find((e) => e.name === want);
}
function noSuchTool(entries2, name, options) {
  return { code: 1, text: `No tool named "${name}" here. The tools here are:
${listText(entries2, false)}

Run "node ${options.script ?? DEFAULT_SCRIPT} describe <tool>" for one tool's inputs.` };
}
function toolArgs(entry, flags, keyless = false) {
  const args = {};
  const json = flags.json;
  if (json !== void 0) {
    if (typeof json !== "string") return { problem: `--json takes one JSON object, such as --json '{"year": "2026"}'.` };
    let parsed;
    try {
      parsed = JSON.parse(json);
    } catch {
      return { problem: `--json is not valid JSON. It takes one object, such as --json '{"year": "2026"}'.` };
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return { problem: "--json takes one JSON object of named inputs." };
    Object.assign(args, parsed);
  }
  const inputs = inputsOf(entry, { keyless });
  const kinds = new Map(inputs.map((i) => [i.name, i.kind]));
  for (const [name, value] of Object.entries(flags)) {
    if (name === "json") continue;
    const many = kinds.get(name) === "files" || kinds.get(name) === "amounts";
    args[name] = Array.isArray(value) && !many ? value[value.length - 1] : value;
  }
  if (!keyless && !kinds.has("key")) delete args.key;
  return { args };
}
function ensureWebCrypto() {
  const g = globalThis;
  if (!g.crypto || !g.crypto.subtle) Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true, writable: true });
}
async function runCli(argv, options, now = /* @__PURE__ */ new Date()) {
  const entries2 = options.entries;
  const keyless = options.keyless === true;
  const [command, ...rest] = argv;
  if (command === void 0) return { code: 1, text: usage(options) };
  if (command === "help" || command === "--help" || command === "-h") return { code: 0, text: usage(options) };
  if (command === "list") return { code: 0, text: listText(entries2, rest.includes("--json")) };
  if (command === "describe") {
    const entry2 = findEntry(entries2, rest[0]);
    if (!entry2) return rest[0] ? noSuchTool(entries2, rest[0], options) : { code: 1, text: `Name a tool: node ${options.script ?? DEFAULT_SCRIPT} describe <tool>.

${listText(entries2, false)}` };
    return { code: 0, text: describeEntry(entry2, options) };
  }
  const entry = findEntry(entries2, command);
  if (!entry) return noSuchTool(entries2, command, options);
  const kinds = new Map(inputsOf(entry, { keyless }).map((i) => [i.name, i.kind]));
  const { flags, stray, noValue } = parseFlags(rest, kinds);
  if (stray > 0) return { code: 1, text: `Mathproven, ${entry.title}: not run. An unexpected word was given: every input is given as --<input> <value> (or --<input>=<value>).

${describeEntry(entry, options)}` };
  if (noValue.length > 0) return { code: 1, text: `Mathproven, ${entry.title}: not run. ${noValue.map((n) => `--${n}`).join(", ")} needs a value after it.` };
  const parsed = toolArgs(entry, flags, keyless);
  if ("problem" in parsed) return { code: 1, text: `Mathproven, ${entry.title}: not run. ${parsed.problem}` };
  ensureWebCrypto();
  const ctx = {
    now,
    ref: options.ref,
    version: options.version ?? AGENTS_VERSION,
    readFile: readFileArgument,
    saveProblem,
    writeFile: saveFile,
    ...keyless ? { keyless: true } : {}
  };
  try {
    const outcome = await runEntry(entry, parsed.args, ctx);
    return { code: !outcome.ok ? 1 : outcome.verified ? 0 : 2, text: outcome.text };
  } catch (err) {
    return { code: 1, text: `Mathproven, ${entry.title}: not run. ${err instanceof Error ? err.message : "The run stopped."}` };
  }
}
async function runCliProcess(options) {
  const result = await runCli(process.argv.slice(2), options);
  process.stdout.write(`${result.text}
`);
  process.exitCode = result.code;
}

// packages/core/src/reference/sourced.ts
var STATES = [
  ["AL", "Alabama"],
  ["AK", "Alaska"],
  ["AZ", "Arizona"],
  ["AR", "Arkansas"],
  ["CA", "California"],
  ["CO", "Colorado"],
  ["CT", "Connecticut"],
  ["DE", "Delaware"],
  ["FL", "Florida"],
  ["GA", "Georgia"],
  ["HI", "Hawaii"],
  ["ID", "Idaho"],
  ["IL", "Illinois"],
  ["IN", "Indiana"],
  ["IA", "Iowa"],
  ["KS", "Kansas"],
  ["KY", "Kentucky"],
  ["LA", "Louisiana"],
  ["ME", "Maine"],
  ["MD", "Maryland"],
  ["MA", "Massachusetts"],
  ["MI", "Michigan"],
  ["MN", "Minnesota"],
  ["MS", "Mississippi"],
  ["MO", "Missouri"],
  ["MT", "Montana"],
  ["NE", "Nebraska"],
  ["NV", "Nevada"],
  ["NH", "New Hampshire"],
  ["NJ", "New Jersey"],
  ["NM", "New Mexico"],
  ["NY", "New York"],
  ["NC", "North Carolina"],
  ["ND", "North Dakota"],
  ["OH", "Ohio"],
  ["OK", "Oklahoma"],
  ["OR", "Oregon"],
  ["PA", "Pennsylvania"],
  ["RI", "Rhode Island"],
  ["SC", "South Carolina"],
  ["SD", "South Dakota"],
  ["TN", "Tennessee"],
  ["TX", "Texas"],
  ["UT", "Utah"],
  ["VT", "Vermont"],
  ["VA", "Virginia"],
  ["WA", "Washington"],
  ["WV", "West Virginia"],
  ["WI", "Wisconsin"],
  ["WY", "Wyoming"]
];
var REF_US_STATES = STATES.map(([code, name]) => ({ code, name }));
var REF_US_STATES_DC = [...REF_US_STATES, { code: "DC", name: "District of Columbia" }].sort((a, b) => a.name.localeCompare(b.name));
function refMemberName(members, code) {
  return members.find((m) => m.code === code)?.name ?? code;
}
function refIsDay(text) {
  if (typeof text !== "string") return false;
  try {
    parseCivilDate(text);
    return true;
  } catch {
    return false;
  }
}
function refIsOfficialUrl(url, officialHosts = []) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  return host.endsWith(".gov") || host.endsWith(".us") || officialHosts.some((h) => host === h || host.endsWith(`.${h}`));
}
function refSourceProblem(s, latest, officialHosts = []) {
  if (!s) return "no source";
  if (typeof s.citation !== "string" || s.citation.trim().length < 6) return "no citation";
  if (typeof s.sourceUrl !== "string" || !refIsOfficialUrl(s.sourceUrl, officialHosts)) return "no official https source address";
  if (!refIsDay(s.checkedOn)) return "no checked date";
  if (s.checkedOn > latest) return `checked ${s.checkedOn}, after the table's date ${latest}`;
  return "";
}
var listed = (items) => [...new Set(items)].sort().join(", ");
function refCheckTable(table, keyOf = (r) => r.code, moreSources = () => []) {
  const checks = new CheckList();
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const gaps = Array.isArray(table.notCovered) ? table.notCovered : [];
  const members = new Set(table.members.map((m) => m.code));
  const strangers = [...rows.map((r) => r.code), ...gaps.map((g) => g.code)].filter((code) => !members.has(code));
  const keys = /* @__PURE__ */ new Map();
  for (const r of rows) keys.set(keyOf(r), (keys.get(keyOf(r)) ?? 0) + 1);
  const twice = [...keys.entries()].filter(([, n]) => n > 1).map(([k]) => k);
  const gapCount = /* @__PURE__ */ new Map();
  for (const g of gaps) gapCount.set(g.code, (gapCount.get(g.code) ?? 0) + 1);
  const gapTwice = [...gapCount.entries()].filter(([, n]) => n > 1).map(([k]) => k);
  const covered = new Set(rows.map((r) => r.code));
  const both = gaps.map((g) => g.code).filter((code) => covered.has(code));
  const unaccounted = [...members].filter((code) => !covered.has(code) && !gapCount.has(code));
  checks.that(
    "ref-members",
    "Every member is in the table or listed once as not yet covered, and no row appears twice",
    strangers.length + twice.length + gapTwice.length + both.length + unaccounted.length === 0,
    [
      strangers.length ? `not a member: ${listed(strangers)}` : "",
      twice.length ? `row more than once: ${listed(twice)}` : "",
      gapTwice.length ? `not-covered more than once: ${listed(gapTwice)}` : "",
      both.length ? `both covered and not covered: ${listed(both)}` : "",
      unaccounted.length ? `missing from both lists: ${listed(unaccounted)}` : ""
    ].filter(Boolean).join("; ")
  );
  const unsourced = [];
  const hosts = table.officialHosts ?? [];
  if (!refIsDay(table.checkedOn)) unsourced.push(`the table (its date ${table.checkedOn} is not a real day)`);
  for (const r of rows) {
    const own = refSourceProblem(r, table.checkedOn, hosts);
    if (own) unsourced.push(`${keyOf(r)} (${own})`);
    for (const more of moreSources(r)) {
      const extra = refSourceProblem(more, table.checkedOn, hosts);
      if (extra) unsourced.push(`${keyOf(r)} further source (${extra})`);
    }
  }
  for (const g of gaps) if (typeof g.reason !== "string" || g.reason.trim().length < 10) unsourced.push(`${g.code} (no reason given for leaving it out)`);
  checks.that("ref-sourced", "Every row names the official source it was read from, links it, and carries the date it was checked", unsourced.length === 0, unsourced.slice(0, 12).join("; "));
  checks.that("ref-coverage", "Every member has a row", gaps.length === 0, `${gaps.length} not yet covered: ${listed(gaps.map((g) => g.code))}`, "warning");
  return checks.all;
}

// packages/core/src/reference/findings.ts
function refNameList(codes, members) {
  const names2 = [...new Set(codes)].map((c) => refMemberName(members, c)).sort((a, b) => a.localeCompare(b));
  if (names2.length <= 1) return names2[0] ?? "";
  return `${names2.slice(0, -1).join(", ")} and ${names2[names2.length - 1]}`;
}
function refCount(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}
function refTally(items) {
  const by = /* @__PURE__ */ new Map();
  for (const it of items) by.set(it.value, [...by.get(it.value) ?? [], it.code]);
  return [...by].map(([value, codes]) => ({ value, codes })).sort((a, b) => b.codes.length - a.codes.length || (typeof a.value === "number" && typeof b.value === "number" ? a.value - b.value : String(a.value).localeCompare(String(b.value))));
}
function refExtremes(items) {
  if (items.length === 0) return null;
  for (const it of items) if (!Number.isSafeInteger(it.value)) throw new Error(`Not a whole number: ${it.value} (${it.code})`);
  const min = Math.min(...items.map((i) => i.value));
  const max = Math.max(...items.map((i) => i.value));
  return { min, minCodes: items.filter((i) => i.value === min).map((i) => i.code), max, maxCodes: items.filter((i) => i.value === max).map((i) => i.code) };
}

// packages/core/src/nonprofit/auditThresholds.ts
var NP_STATEMENT_LEVELS = {
  statement: { rank: 1, label: "Financial statement (no accountant’s report named)" },
  compilation: { rank: 2, label: "Compiled statements" },
  review: { rank: 3, label: "Reviewed statements" },
  audit: { rank: 4, label: "Audited statements" }
};
var CHECKED = "2026-10-20";
var FIRST_READ = "2026-10-19";
var dollars = (n) => n * 100;
var atLeast = (n) => ({ cents: dollars(n), inclusive: true });
var moreThan = (n) => ({ cents: dollars(n), inclusive: false });
var notMoreThan = (n) => ({ cents: dollars(n), inclusive: true });
var lessThan = (n) => ({ cents: dollars(n), inclusive: false });
var tier = (level, accepts, from, to) => to ? { level, accepts, from, to } : { level, accepts, from };
function row(code, citation, sourceUrl, measure, tiers, hasConditions, notes) {
  return { code, citation, sourceUrl, checkedOn: FIRST_READ, measure, tiers, hasConditions, notes };
}
var readOn = (day, r) => ({ ...r, checkedOn: day });
var CPA = "an independent CPA";
var ROWS = [
  row(
    "AR",
    "Ark. Code § 4-28-403(b), as amended by Act 338 of 2023",
    "https://arkleg.state.ar.us/Acts/FTPDocument?path=%2FACTS%2F2023R%2FPublic%2F&file=338.pdf&ddBienniumSession=2023%2F2023R",
    "Contributions in the preceding fiscal year",
    [tier("review", `Statement reviewed by ${CPA}`, moreThan(5e5), lessThan(1e6)), tier("audit", `Audited statement prepared by ${CPA}`, moreThan(1e6))],
    false,
    "Read in the act that amended the section (approved March 21, 2023). As the act words the two bands, a figure of exactly $1,000,000 is in neither of them. Later amendments, if any, were not read."
  ),
  row(
    "CA",
    "Form RRF-1 instructions (Rev. 01/2024), Part B, Question 8 (Gov. Code §§ 12586, 12587)",
    "https://oag.ca.gov/sites/all/files/agweb/pdfs/charities/charitable/rrf1_form.pdf",
    "Total revenue as reported on the Form 990, 990-EZ, or 990-PF",
    [tier("audit", `Audited statements under GAAP, audited by ${CPA}`, moreThan(2e6))],
    true,
    "Read in the Attorney General’s annual renewal form instructions. Government grants and service contracts for which the government requires an accounting of the funds may be deducted from total revenue first."
  ),
  row(
    "CT",
    "Conn. Gen. Stat. § 21a-190c(b)(2)",
    "https://www.cga.ct.gov/current/pub/chap_419d.htm",
    "Gross revenue in the year the report covers, not counting government grants or fees or revenue from funds held in trust for the charity",
    [tier("review", "Attestation that an audit or review report by a CPA has been completed", moreThan(5e5), notMoreThan(1e6)), tier("audit", "Attestation that an audit report by a CPA has been completed", moreThan(1e6))],
    true,
    "For financial statements first due after July 1, 2023 (the section keeps the earlier $500,000 audit rule for statements due on or before that day). The charity attests that the report was completed. The commissioner may waive the requirement for good cause on written request."
  ),
  row(
    "FL",
    "Fla. Stat. § 496.407(1)(b)",
    "https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0400-0499/0496/Sections/0496.407.html",
    "Annual contributions",
    [tier("review", `Reviewed or audited by ${CPA}`, atLeast(5e5), lessThan(1e6)), tier("audit", `Audited by ${CPA}`, atLeast(1e6))],
    true,
    "Below $500,000 a compilation, review, or audit is optional. Subsection (2) lets a charity file its Form 990 or 990-EZ in place of the financial statement; at $500,000 or more that form must be prepared by a CPA or another professional who prepares such forms. The department may require an audit or review when it finds discrepancies."
  ),
  readOn(
    CHECKED,
    row(
      "GA",
      "Georgia Secretary of State, How-To Guide: Charities, “Financial Statements” (O.C.G.A. § 43-17-5; Ga. Comp. R. & Regs. 590-9-4-.06)",
      "https://sos.ga.gov/how-to-guide/how-guide-charities",
      "What the charity received or collected in the fiscal year, not counting interest, dividends, or other income from investing charitable funds (Rule 590-9-4-.06)",
      [
        tier("review", `Financial statements under GAAP reviewed by ${CPA}`, moreThan(5e5), notMoreThan(1e6)),
        tier("audit", `Certified financial statement under GAAP: audited by ${CPA}, with the auditor’s report`, moreThan(1e6))
      ],
      true,
      "Read in the Secretary of State’s how-to guide for charities (registration, renewal, and reinstatement); the rule read on the Secretary of State’s rules site says what “received or collected” leaves out. O.C.G.A. § 43-17-5(a)(4), read on October 20, 2026 in Georgia’s public access code (opened from the General Assembly’s link), sets the same two bands: a review by a CPA above $500,000 up to $1,000,000, and an audited statement under GAAP above $1,000,000. Below the review band the guide asks for financial statements that need not be certified or reviewed. A renewal covers each of the two preceding fiscal years, each year at its own band. A newly formed charity that has received no contributions files an officer’s signed statement in place of financial statements."
    )
  ),
  row(
    "IL",
    "225 ILCS 460/4(a) and (b)(3)",
    "https://www.ilga.gov/legislation/ilcs/fulltext.asp?DocName=022504600K4",
    "Contributions in the 12-month fiscal or calendar year",
    [tier("review", `Reviewed statements with a report signed by ${CPA}`, moreThan(3e5), notMoreThan(5e5)), tier("audit", `Opinion signed by ${CPA} on the financial statement`, moreThan(5e5))],
    true,
    "A charity whose fundraising is not done only by staff employees or unpaid persons files the report with the accountant’s opinion once contributions are more than $25,000. Smaller charities file simpler reports set out in the same section."
  ),
  row(
    "KS",
    "K.S.A. 17-1763(c)",
    "https://www.ksrevisor.gov/statutes/chapters/ch17/017_017_0063.html",
    "Contributions received in the most recently completed fiscal year",
    [tier("audit", `Audited statement under GAAP with the opinion of ${CPA}`, moreThan(5e5))],
    false,
    "Filed in addition to the federal tax return or the financial statement the section otherwise asks for."
  ),
  row(
    "MD",
    "Md. Code, Bus. Reg. § 6-402(b)(7)",
    "https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gbr&section=6-402&enactments=false",
    "Gross income from charitable contributions in the most recently completed fiscal year",
    [tier("review", `Review by ${CPA}`, atLeast(3e5), lessThan(75e4)), tier("audit", `Audit by ${CPA}`, atLeast(75e4))],
    true,
    "Set for the registration statement; the annual report under § 6-408 carries the audit or review the Secretary of State requires. The Secretary may require an audit or review below $750,000, and may accept other documents in place of it from some charities that mainly collect donated goods."
  ),
  row(
    "MA",
    "Mass. Gen. Laws ch. 12, § 8F",
    "https://malegislature.gov/Laws/GeneralLaws/PartI/TitleII/Chapter12/Section8F",
    "Gross support and revenue in the fiscal year the report covers, not counting gains or losses on the sale of capital assets",
    [tier("review", `Audited, or reviewed by ${CPA} in place of the audit`, moreThan(5e5), notMoreThan(1e6)), tier("audit", `Audited by ${CPA}`, moreThan(1e6))],
    true,
    "For public charities filing the annual report (not those that file a probate account instead). The director may exempt types or classes of organizations from the audit or review report by regulation."
  ),
  row(
    "MI",
    "MCL 400.273(2)(j) and (3)",
    "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-400-273",
    "Contributions in the preceding tax year as reported on the Form 990-series return, including special event receipts net of direct costs, not counting government grants",
    [tier("review", `Reviewed or audited by ${CPA}`, atLeast(325e3), lessThan(575e3)), tier("audit", `Audited by ${CPA}`, atLeast(575e3))],
    true,
    "The section sets $250,000 and $500,000 and raises both by $25,000 for statements submitted from 2015 through 2019 and by another $25,000 for each later 5-year period starting January 1, 2020. The row’s figures are that arithmetic for registration statements submitted from January 1, 2025 through December 31, 2029. The Attorney General may waive the requirement once for a charity."
  ),
  row(
    "MN",
    "Minn. Stat. § 309.53, subd. 3",
    "https://www.revisor.mn.gov/statutes/cite/309.53",
    "Total revenue for the 12 months the financial statement covers",
    [tier("audit", `Audited statement under GAAP, examined by ${CPA}`, moreThan(75e4))],
    false,
    "Donated food that a nonprofit food shelf gives away free is not counted toward the total revenue figure."
  ),
  row(
    "MS",
    "Miss. Code § 79-11-507(1)-(4), in the Secretary of State’s compilation effective July 1, 2024",
    "https://www.sos.ms.gov/sites/default/files/charities/MS%20Regulation%20of%20Charitable%20Solicitations7_2024.pdf",
    "Contributions received as monetary donations in the fiscal year",
    [tier("review", `Statement reviewed by ${CPA}`, atLeast(25e4), notMoreThan(75e4)), tier("audit", `Statement with an opinion signed by ${CPA}`, moreThan(75e4))],
    true,
    "The bands are for charities whose fundraising is done only by unpaid persons; a charity whose fundraising is not done only by unpaid persons files the statement with the accountant’s opinion at any amount. The Secretary of State may ask a charity with more than $25,000 and less than $750,000 for an audited statement."
  ),
  row(
    "NH",
    "RSA 7:28, III-a and III-b",
    "https://gc.nh.gov/rsa/html/I/7/7-28.htm",
    "Revenue, gains, and other support",
    [tier("statement", "Latest financial statement prepared under GAAP", atLeast(5e5), lessThan(2e6)), tier("audit", "Latest audited financial statement prepared under GAAP", atLeast(2e6))],
    true,
    "For charities that file a Form 990 with the Attorney General. The GAAP statement from $500,000 continues to apply above $2,000,000, where the audited one is named. The director of charitable trusts may grant an exemption for financial burden, good for 3 years."
  ),
  readOn(
    CHECKED,
    row(
      "NJ",
      "N.J.S.A. 45:17A-24(d)(2), as amended by P.L.2021, c.381",
      "https://pub.njleg.gov/bills/2020/AL21/381_.HTM",
      "Gross revenue in monetary donations in the most recently completed fiscal year, not counting in-kind contributions directly related to the charity’s stated purposes",
      [tier("audit", `Statement under GAAP (or another basis the Attorney General approves) audited by ${CPA}, with any management letters`, moreThan(1e6))],
      true,
      "Read in the chapter law that amended the section (approved January 18, 2022, effective at once); the compiled statute did not open for this check. The Attorney General may set a greater figure by regulation and may accept a substantially similar report prepared for another state agency. From more than $25,000 to less than $1,000,000 the annual financial report is certified by the president or another authorized officer, and the Attorney General may ask for the audited statement. Regulations and later amendments were not read."
    )
  ),
  row(
    "NM",
    "NMDOJ, Charitable Organization Auditor and Auditor’s Report Requirements (effective 1/1/2024), under NMSA 1978, ch. 57, art. 22",
    "https://nmdoj.gov/wp-content/uploads/NM-Charitable-Organization-Auditor-and-Auditor-Changes-2024.pdf",
    "Total annual expenses as reported to the IRS, for fiscal periods beginning on or after January 1, 2024",
    [tier("audit", "Independent auditor’s report covering the period", moreThan(75e4))],
    true,
    "Read in the Department of Justice’s guide to the 2023 change (SB 240). For fiscal periods that began before January 1, 2024 the guide uses total revenue of more than $500,000 instead."
  ),
  readOn(
    CHECKED,
    row(
      "NY",
      "N.Y. Exec. Law § 172-b(1), (2), and (2-a)",
      "https://www.nysenate.gov/legislation/laws/EXC/172-B",
      "Gross revenue and support in the fiscal year",
      [
        tier("review", `Annual financial report with a review report by ${CPA}`, atLeast(25e4), notMoreThan(1e6)),
        tier("audit", `Annual financial report with an audit report by ${CPA}`, moreThan(1e6))
      ],
      true,
      "After reading a review report the Attorney General may ask for an audit report, due within 120 days of the request. Subdivision 2-a asks for an unaudited report when gross revenue and support is not in excess of $250,000, so a figure of exactly $250,000 is named there and in the review band. A parent may file a combined report with its affiliates under subdivision 4."
    )
  ),
  row(
    "PA",
    "10 P.S. § 162.5(f) (Solicitation of Funds for Charitable Purposes Act, § 5(f))",
    "https://www.palegis.us/statutes/unconsolidated/law-information/view-statute?txtType=PDF&SessYr=1990&SessInd=0&ActNum=0202.",
    "Annual contributions",
    [
      tier("compilation", "Compilation, review, or audit by an independent CPA or public accountant", atLeast(1e5), lessThan(25e4)),
      tier("review", "Review or audit by an independent CPA or public accountant", atLeast(25e4), lessThan(75e4)),
      tier("audit", "Audit by an independent CPA or public accountant", atLeast(75e4))
    ],
    true,
    "Below $100,000 a compilation, review, or audit is optional. The department may require an audit or review from any registrant, and may accept the charity’s own statement in place of one when special facts are shown. Government audits of government grants are accepted as part of the statements."
  ),
  row(
    "RI",
    "R.I. Gen. Laws § 5-53.1-4(a)",
    "https://webserver.rilegislature.gov/Statutes/TITLE5/5-53.1/5-53.1-4.htm",
    "Annual gross income",
    [tier("audit", `Annual financial statement audited by ${CPA}`, moreThan(1e6))],
    true,
    "As amended effective July 1, 2025. At $1,000,000 or less, a Form 990 or statements compiled by an independent public or certified accountant count as meeting the section. The director may require audited statements below that when there is reasonable cause to believe the chapter was violated."
  ),
  row(
    "TN",
    "Tennessee Secretary of State, Charities FAQs, “How does an organization register as a charity?”",
    "https://sos.tn.gov/charities/faqs",
    "Revenues, not counting government grants and grants from private foundations",
    [tier("audit", "Audited financial statement", moreThan(1e6))],
    false,
    "Read in the Secretary of State’s answer on registering a charity, which lists the audited statement with the registration filings once an accounting year is complete. The statute itself was not read for this row."
  ),
  row(
    "WV",
    "W. Va. Code § 29-19-5(a)(6)",
    "https://code.wvlegislature.gov/29-19-5/",
    "Contributions raised per year, not counting grants from government agencies or private foundations",
    [tier("review", `Statement of financial review by ${CPA}`, moreThan(2e5), lessThan(5e5)), tier("audit", `Report of an audit by ${CPA}`, moreThan(5e5))],
    false,
    "Filed with the registration statement, in addition to the balance sheet and income statement the section asks for. As the section words the two bands, a figure of exactly $500,000 is in neither of them."
  ),
  row(
    "WI",
    "Wis. Stat. § 202.12(3)(b) and (bm)",
    "https://docs.legis.wisconsin.gov/statutes/statutes/202/ii/12",
    "Contributions in the most recently completed fiscal year",
    [tier("review", `Statement under GAAP reviewed by ${CPA}`, moreThan(5e5), notMoreThan(1e6)), tier("audit", `Audited statement under GAAP with the opinion of ${CPA}`, moreThan(1e6))],
    true,
    "The same figures apply to the registration under § 202.12(1)(b). Each figure is subject to adjustment by the department under § 202.12(8). A charity may apply for a waiver under § 202.12(3)(d) when its contributions were under $300,000 in each of the past 3 fiscal years and one contributor gave more than the amount set there in the year."
  )
];
var NOT_READ = "Not yet read from an official source for this table.";
var BLOCKED = "The official site did not open for this check (it refuses automated reading), so no figure was read.";
var BLOCKED_CODES = [];
var READ_NO_FIGURE = {
  // https://law.alaska.gov/department/civil/consumer/charityreg.html (the statute site, akleg.gov, refused the check on
  // October 19 and timed out in a browser on October 20, four tries over about 20 minutes, Cloudflare error 522)
  AK: `Read on ${CHECKED}: the Department of Law’s charity registration page (AS 45.68) says Form 990s and audited statements are not sent with registration and are given only when the department asks. It names no dollar figure for audited, reviewed, or compiled statements. The statute itself did not open for this check.`,
  // https://alison.legislature.state.al.us/code-of-alabama?section=13A-9-71
  AL: `Read on ${CHECKED}: Ala. Code § 13A-9-71(g) has a registered charity file a sworn annual report with a financial statement (gross income, expenses, and net income), a balance sheet, and a schedule of its activities, or a copy of its Form 990. The section names no audited, reviewed, or compiled statement or dollar figure for one.`,
  // https://www.azleg.gov/ars/44/06551.htm and https://www.azleg.gov/ars/44/06561.htm
  AZ: `Read on ${CHECKED}: A.R.S. title 44, chapter 19 (solicitation of funds for charitable purposes) has two sections, § 44-6551 (definitions) and § 44-6561 (unlawful acts or practices); neither sets a charity registration or financial filing. No dollar figure for audited, reviewed, or compiled statements is named.`,
  // https://content.leg.colorado.gov/sites/default/files/images/olls/crs2024-title-06.pdf (the legislature's 2024 printout of title 6)
  CO: `Read on ${CHECKED}: C.R.S. § 6-16-104(2)(f) and (5)(a) have a registered charity file a financial report each year on the Secretary of State’s form, or, at the Secretary of State’s discretion, a copy of its Form 990; article 16 names no audited, reviewed, or compiled statement or dollar figure for one. The Secretary of State’s rules were not read.`,
  // https://code.dccouncil.gov/us/dc/council/code/sections/44-1703 (and 44-1704, 44-1706)
  DC: `Read on ${CHECKED}: D.C. Code §§ 44-1703, 44-1704, and 44-1706 set a certificate of registration and a report of contributions and expenses, and name no audited, reviewed, or compiled statement or dollar figure for one. The District’s regulations were not read.`,
  // https://delcode.delaware.gov/title6/c025/sc10/index.html and https://revenue.delaware.gov/business-tax-forms/fundraisers-and-charitable-solicitations/
  DE: `Read on ${CHECKED}: 6 Del. C. §§ 2591 to 2597 (the charitable/fraternal solicitation subchapter) set disclosure rules and records for professional solicitors and no charity registration, and the Division of Revenue’s page says no state statute requires charitable solicitations to be registered. No dollar figure for audited, reviewed, or compiled statements is named.`,
  // https://data.capitol.hawaii.gov/hrscurrent/Vol10_Ch0436-0474/HRS0467B/HRS_0467B-0006_0005.htm
  HI: `Read on ${CHECKED}: HRS § 467B-6.5 sets the annual financial report and a fee scale by total revenue; an audit report by a CPA goes with the report only when a government body or a third party required the charity to obtain one. No dollar figure is set for audited, reviewed, or compiled statements.`,
  // https://www.legis.iowa.gov/docs/code/13C.pdf
  IA: `Read on ${CHECKED}: Iowa Code chapter 13C registers paid fund-raisers; a charity gives its financial information on request, and files it with the Attorney General only after failing to give it. No audited, reviewed, or compiled statement or dollar figure for one is named.`,
  // https://legislature.idaho.gov/statutesrules/idstat/title48/t48ch12/ and its sections SECT48-1201 to SECT48-1206
  ID: `Read on ${CHECKED}: the Idaho Charitable Solicitation Act (Idaho Code §§ 48-1201 to 48-1206: findings, definitions, unlawful acts, the Attorney General’s authority, private actions, and the limit on actions) sets no charity registration or financial filing. No dollar figure for audited, reviewed, or compiled statements is named.`,
  // https://iga.in.gov/ic/2025/Title_23.html (IC 23-7-8) and https://www.in.gov/attorneygeneral/consumer-protection-division/charities-and-donors/charitable-fundraising/
  IN: `Read on ${CHECKED}: IC 23-7-8 registers professional fundraiser consultants and professional solicitors, and the Attorney General’s charitable fundraisers page says charities that solicit through their own employees or volunteers do not register or report their campaigns to the state. No audited, reviewed, or compiled statement or dollar figure for one is named.`,
  // https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=35030 (and id=35031 for KRS 367.658)
  KY: `Read on ${CHECKED}: KRS 367.657 has a soliciting charity file a copy of its most recent Form 990 with the Attorney General, or a notice of intent when it has none. No audited, reviewed, or compiled statement or dollar figure for one is named; the audit on request in KRS 367.658 is for a paid solicitor’s campaign report.`,
  // https://www.ag.state.la.us/Charities and its checklist, /Files/Article/70/Documents/CharitableOrganizationRegistrationChecklist.pdf;
  // the statutes at https://legis.la.gov/legis/Law.aspx?d=104159 (R.S. 51:1901) through d=104172 (R.S. 51:1909.1)
  LA: `Read on ${CHECKED}: La. R.S. 51:1901 to 51:1909.1 register professional solicitors (§ 1901.1) and set rules for commercial co-venturers and solicitations, and none of those sections names a financial statement for a charity to file. The Attorney General’s charities page has charities that use a professional solicitor register each year, and its checklist names no financial statement and says no Form 990 is needed. No dollar figure for audited, reviewed, or compiled statements is named. The Attorney General’s rules were not read.`,
  // https://legislature.maine.gov/statutes/9/title9sec5004.html and title9sec5005-B.html
  ME: `Read on ${CHECKED}: 9 M.R.S. §§ 5004 and 5005-B (licensing and the annual fund-raising activity report) name no audited, reviewed, or compiled statement or dollar figure for one. The department’s rules were not read.`,
  // https://revisor.mo.gov/main/OneSection.aspx?section=407.456 and section=407.462
  MO: `Read on ${CHECKED}: RSMo §§ 407.456 and 407.462 (registration, and the annual report on the Attorney General’s form) name no audited, reviewed, or compiled statement or dollar figure for one. The Attorney General’s rules were not read.`,
  // https://mca.legmt.gov/bills/mca/title_0300/chapter_0140/parts_index.html and https://dojmt.gov/office-of-consumer-protection/donations-to-charities/
  MT: `Read on ${CHECKED}: the parts of Montana Code Annotated 2025, title 30, chapter 14 (unfair trade practices and consumer protection) include telemarketing registration and no charitable solicitation part, and the Department of Justice’s page on donations to charities names no charity registration or financial filing. No dollar figure for audited, reviewed, or compiled statements was found. The rest of the code was not searched.`,
  // https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_131F/GS_131F-6.html
  NC: `Read on ${CHECKED}: G.S. 131F-6 asks for a financial report on the Department’s form (a Form 990 may stand in for parts of it) and makes a report audited by a CPA optional. No dollar figure is set for audited, reviewed, or compiled statements.`,
  // https://ndlegis.gov/cencode/t50c22.pdf
  ND: `Read on ${CHECKED}: N.D.C.C. § 50-22-04 asks for a GAAP financial statement signed by an officer with the annual report, and says it need not be certified. No dollar figure is set for audited, reviewed, or compiled statements.`,
  // https://sos.nebraska.gov/licensing/information-charitable-solicitors (the Attorney General's
  // protectthegoodlife.nebraska.gov/charity-fundraising asked for a sign-in on October 20 and was not read)
  NE: `Read on ${CHECKED}: the Secretary of State’s page on charitable solicitors says the law under which that office registered charitable solicitors before 1996 was repealed and charities are no longer required to register with it. With no registration, no dollar figure for audited, reviewed, or compiled statements is set. The statutes were not read.`,
  // https://www.leg.state.nv.us/NRS/NRS-082A.html
  NV: `Read on ${CHECKED}: NRS 82A.100 asks for a financial report for the latest fiscal year, which the Secretary of State may accept as a copy of the Form 990, and names no audited, reviewed, or compiled statement or dollar figure for one.`,
  // https://codes.ohio.gov/ohio-revised-code/section-1716.04
  OH: `Read on ${CHECKED}: R.C. 1716.04 asks for an annual financial report on the Attorney General’s form, and the Attorney General must accept a copy of the federal filing. No audited, reviewed, or compiled statement or dollar figure for one is named.`,
  // https://www.oscn.net/applications/oscn/DeliverDocument.asp?CiteID=66919 (18 O.S. § 552.3) and CiteID=488923 (§ 552.23),
  // on the Oklahoma State Courts Network, the Oklahoma Supreme Court's site; https://www.sos.ok.gov/forms/FM0101.PDF
  OK: `Read on ${CHECKED}: 18 O.S. § 552.3 has a charity register each year on the Secretary of State’s forms and give its gross contributions and its program, management and general, and fundraising expense totals, and § 552.23 bars any state filing requirement beyond what the laws set. The Secretary of State’s packet (SOS Form 101-01/13) asks for the same totals. Neither names an audited, reviewed, or compiled statement; no dollar figure for one is set.`,
  // https://secure.sos.state.or.us/oard/view.action?ruleNumber=137-010-0020 and https://www.oregonlegislature.gov/bills_laws/ors/ors128.html
  OR: `Read on ${CHECKED}: OAR 137-010-0020 asks for the independent auditor’s report only if an audit was prepared, and the reporting sections of ORS chapter 128 read name no audited or reviewed statement. No dollar figure is set for audited, reviewed, or compiled statements.`,
  // https://www.scstatehouse.gov/code/t33c056.php
  SC: `Read on ${CHECKED}: S.C. Code chapter 33-56 asks for an annual financial report certified by the chief executive and chief financial officers, and names no audited, reviewed, or compiled statement or dollar figure for one.`,
  // https://sdlegislature.gov/api/Statutes/37-30.html?all=true
  SD: `Read on ${CHECKED}: SDCL chapter 37-30 registers paid solicitors and has them file campaign financial reports; no section has a charity file its own statement, and no audited, reviewed, or compiled statement or dollar figure for one is named.`,
  // https://www.texasattorneygeneral.gov/divisions/charitable-trusts/registration-and-filings
  TX: `Read on ${CHECKED}: the Attorney General’s registration and filings page says most charities are not required to register with the state; registration is for certain law enforcement, public safety, and veterans organizations and their solicitors, and private foundations send the Attorney General a copy of their Form 990-PF. It names no audited, reviewed, or compiled statement or dollar figure for one. The statutes for those registrations were not read.`,
  // https://le.utah.gov/xcode/Title13/Chapter22/13-22-S110.html?v=C13-22-S110_2026050620260506 (and the other sections of
  // chapter 22, part 1, as renumbered effective May 6, 2026); https://commerce.utah.gov/dcp/for-businesses/charities/
  UT: `Read on ${CHECKED}: Utah Code § 13-22-110 (effective May 6, 2026) has a charity that is a nonprofit corporation file its most recent Form 990-series return with the Division of Corporations and Commercial Code each year, and § 13-22-104 registers professional fundraisers and fundraising consultants only. Chapter 22, part 1 names no audited, reviewed, or compiled statement or dollar figure for one.`,
  // https://law.lis.virginia.gov/vacode/title57/chapter5/section57-49/
  VA: `Read on ${CHECKED}: Va. Code § 57-49 accepts a balance sheet and income statement with an independent public accountant’s opinion, a certified statement, or a copy of the Form 990, and sets no dollar figure for audited, reviewed, or compiled statements.`,
  // https://legislature.vermont.gov/statutes/chapter/09/063 and sections 02471 to 02479
  VT: `Read on ${CHECKED}: the charitable solicitations subchapter (9 V.S.A. §§ 2471 to 2479) has paid fundraisers file a notice of solicitation with a bond (§ 2473) and a campaign financial report (§ 2477); no section has a charity register or file its own financial statement. No dollar figure is set for audited, reviewed, or compiled statements.`,
  // https://app.leg.wa.gov/RCW/default.aspx?cite=19.09.075
  WA: `Read on ${CHECKED}: RCW 19.09.075 asks for a solicitation report and the name of whoever prepares, reviews, or audits the financial statement, and sets no dollar figure for audited, reviewed, or compiled statements.`,
  // https://sos.wyo.gov/faqs.aspx?root=BUS (Business Entities, "Do I need to register my out-of-state nonprofit corporation in Wyoming?")
  WY: `Read on ${CHECKED}: the Secretary of State’s business entities questions and answers say Wyoming has no state requirements for charities and fund raisers (a nonprofit corporation from another state may still have to qualify as a foreign corporation). With no charity registration, no dollar figure for audited, reviewed, or compiled statements is set. The statutes were not read.`
};
function gap(code) {
  const read = READ_NO_FIGURE[code];
  if (read !== void 0) return { code, kind: "no-figure", reason: read };
  if (BLOCKED_CODES.includes(code)) return { code, kind: "blocked", reason: BLOCKED };
  return { code, kind: "not-read", reason: NOT_READ };
}
var NP_AUDIT_THRESHOLDS = {
  id: "charity-audit-thresholds",
  label: "state charity financial statement thresholds",
  checkedOn: CHECKED,
  members: REF_US_STATES_DC,
  rows: ROWS,
  notCovered: REF_US_STATES_DC.filter((m) => !ROWS.some((r) => r.code === m.code)).map((m) => gap(m.code))
};
function npDollars(c) {
  const text = formatUSD(c);
  return text.endsWith(".00") ? text.slice(0, -3) : text;
}
function npBandText(t) {
  const from = `${t.from.inclusive ? "at least" : "more than"} ${npDollars(t.from.cents)}`;
  if (!t.to) return from;
  return `${from} and ${t.to.inclusive ? "not more than" : "less than"} ${npDollars(t.to.cents)}`;
}
function npTierProblems(given) {
  const out = [];
  const tiers = Array.isArray(given) ? given : [];
  if (tiers.length === 0) return ["no bands"];
  tiers.forEach((t, i) => {
    const n = i + 1;
    if (!NP_STATEMENT_LEVELS[t.level]) out.push(`band ${n} names an unknown kind of statement`);
    if (!Number.isSafeInteger(t.from?.cents) || t.from.cents <= 0) out.push(`band ${n} has no lower figure above zero`);
    if (t.to && (!Number.isSafeInteger(t.to.cents) || t.to.cents <= t.from.cents)) out.push(`band ${n}'s upper figure is not above its lower figure`);
    const next = tiers[i + 1];
    if (!next) return;
    if ((NP_STATEMENT_LEVELS[next.level]?.rank ?? 0) <= (NP_STATEMENT_LEVELS[t.level]?.rank ?? 0)) out.push(`band ${n + 1} does not name a fuller statement than band ${n}`);
    if (next.from.cents <= t.from.cents) out.push(`band ${n + 1} does not start above band ${n}`);
    if (!t.to) out.push(`band ${n} has no upper figure but band ${n + 1} follows it`);
    else if (t.to.cents > next.from.cents || t.to.cents === next.from.cents && t.to.inclusive && next.from.inclusive) out.push(`bands ${n} and ${n + 1} overlap`);
  });
  return out;
}
var LOWEST = dollars(1e4);
var HIGHEST = dollars(1e7);
function checkNpAuditThresholdTable(table = NP_AUDIT_THRESHOLDS) {
  const checks = new CheckList();
  checks.addAll(refCheckTable(table));
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const badFigures = [];
  const badOrder = [];
  const badText = [];
  for (const r of rows) {
    const tiers = Array.isArray(r.tiers) ? r.tiers : [];
    const figures = tiers.flatMap((t) => [t.from?.cents, ...t.to ? [t.to.cents] : []]);
    const off = figures.filter((c) => !Number.isSafeInteger(c) || c % 100 !== 0 || c < LOWEST || c > HIGHEST);
    if (off.length) badFigures.push(`${r.code} (${off.map((c) => Number.isSafeInteger(c) ? npDollars(c) : String(c)).join(", ")})`);
    const order = npTierProblems(tiers);
    if (order.length) badOrder.push(`${r.code}: ${order.join("; ")}`);
    const text = [
      typeof r.measure === "string" && r.measure.trim().length >= 6 ? "" : "what it is measured on",
      typeof r.notes === "string" && r.notes.trim().length >= 20 ? "" : "notes",
      typeof r.hasConditions === "boolean" ? "" : "the conditions flag",
      tiers.every((t) => typeof t.accepts === "string" && t.accepts.trim().length >= 6) ? "" : "what each band names"
    ].filter(Boolean);
    if (text.length) badText.push(`${r.code} (no ${text.join(", ")})`);
  }
  checks.that("np-table-figures", "Every figure in the table is a whole-dollar amount between $10,000 and $10,000,000", badFigures.length === 0, `Out of range or not whole dollars: ${badFigures.join("; ")}`);
  checks.that("np-table-bands", "Every row has at least one band, its bands go up in order, and no figure falls in two bands", badOrder.length === 0, badOrder.slice(0, 8).join(" | "));
  checks.that("np-table-text", "Every row says what its figures are measured on, what each band names, and its conditions in a note", badText.length === 0, badText.join("; "));
  return checks.all;
}
var BAND_PHRASE = {
  statement: "a band for a financial statement with no accountant’s report named",
  compilation: "a compilation band",
  review: "a review band",
  audit: "an audit band"
};
var LEVEL_ORDER = Object.keys(NP_STATEMENT_LEVELS).sort((a, b) => NP_STATEMENT_LEVELS[a].rank - NP_STATEMENT_LEVELS[b].rank);
var tiersOf = (r) => Array.isArray(r.tiers) ? r.tiers : [];
var inCodeOrder = (codes) => [...codes].sort();
var GAP_KINDS = ["no-figure", "blocked", "not-read"];
function startsFirstWay(rows, level) {
  const starts = [];
  for (const r of rows) {
    const t = tiersOf(r).find((x) => x.level === level);
    if (t && Number.isSafeInteger(t.from?.cents)) starts.push({ code: r.code, cents: t.from.cents, inclusive: t.from.inclusive === true });
  }
  const at = (cents) => ({
    cents,
    moreThan: inCodeOrder(starts.filter((s) => s.cents === cents && !s.inclusive).map((s) => s.code)),
    atLeast: inCodeOrder(starts.filter((s) => s.cents === cents && s.inclusive).map((s) => s.code))
  });
  const figures = starts.map((s) => ({ code: s.code, value: s.cents }));
  const tally = refTally(figures);
  const topCount = tally[0]?.codes.length ?? 0;
  const ends = refExtremes(figures);
  return {
    count: starts.length,
    topCount,
    common: tally.filter((g) => g.codes.length === topCount).map((g) => at(g.value)),
    lowest: ends ? at(ends.min) : null,
    highest: ends ? at(ends.max) : null
  };
}
function startsSecondWay(rows, level) {
  const found = [];
  for (const r of rows) for (const t of tiersOf(r)) if (t.level === level) found.push({ code: r.code, cents: t.from?.cents, inclusive: t.from?.inclusive === true });
  found.sort((a, b) => a.cents < b.cents ? -1 : a.cents > b.cents ? 1 : 0);
  const runs = [];
  for (const s of found) {
    let run = runs[runs.length - 1];
    if (!run || run.cents !== s.cents) {
      run = { cents: s.cents, moreThan: [], atLeast: [] };
      runs.push(run);
    }
    (s.inclusive ? run.atLeast : run.moreThan).push(s.code);
  }
  const size = (g) => g.moreThan.length + g.atLeast.length;
  let topCount = 0;
  for (const g of runs) {
    g.moreThan.sort();
    g.atLeast.sort();
    topCount = Math.max(topCount, size(g));
  }
  return { count: found.length, topCount, common: runs.filter((g) => size(g) === topCount), lowest: runs[0] ?? null, highest: runs[runs.length - 1] ?? null };
}
function factsFirstWay(table, rows) {
  const gaps = Array.isArray(table.notCovered) ? table.notCovered : [];
  const ofKind = (k) => gaps.filter((g) => g.kind === k).length;
  return {
    coverage: { members: table.members.length, rows: rows.length, noFigure: ofKind("no-figure"), blocked: ofKind("blocked"), notRead: ofKind("not-read"), other: gaps.filter((g) => !GAP_KINDS.includes(g.kind)).length },
    audit: startsFirstWay(rows, "audit"),
    review: startsFirstWay(rows, "review"),
    bands: refTally(rows.map((r) => ({ code: r.code, value: tiersOf(r).map((t) => t.level).join("+") }))).map((g) => ({ levels: g.value, codes: inCodeOrder(g.codes) })),
    conditions: { with: inCodeOrder(rows.filter((r) => r.hasConditions === true).map((r) => r.code)), without: inCodeOrder(rows.filter((r) => r.hasConditions === false).map((r) => r.code)) }
  };
}
function factsSecondWay(table, rows) {
  const gaps = Array.isArray(table.notCovered) ? table.notCovered : [];
  const coverage = { members: 0, rows: 0, noFigure: 0, blocked: 0, notRead: 0, other: 0 };
  for (const m of table.members) {
    coverage.members += 1;
    if (rows.some((r) => r.code === m.code)) {
      coverage.rows += 1;
      continue;
    }
    switch (gaps.find((g) => g.code === m.code)?.kind) {
      case "no-figure":
        coverage.noFigure += 1;
        break;
      case "blocked":
        coverage.blocked += 1;
        break;
      case "not-read":
        coverage.notRead += 1;
        break;
      default:
        coverage.other += 1;
    }
  }
  const groups = {};
  const withConditions = [];
  const withoutConditions = [];
  for (const r of rows) {
    const levels = LEVEL_ORDER.filter((l) => tiersOf(r).some((t) => t.level === l)).join("+");
    (groups[levels] ??= []).push(r.code);
    (r.hasConditions ? withConditions : withoutConditions).push(r.code);
  }
  const bands = Object.keys(groups).sort((a, b) => groups[b].length - groups[a].length || a.localeCompare(b)).map((levels) => ({ levels, codes: inCodeOrder(groups[levels]) }));
  return { coverage, audit: startsSecondWay(rows, "audit"), review: startsSecondWay(rows, "review"), bands, conditions: { with: inCodeOrder(withConditions), without: inCodeOrder(withoutConditions) } };
}
function clauses(parts, sep) {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(`${sep} `)}${sep} and ${parts[parts.length - 1]}`;
}
function who(codes, members) {
  return codes.length <= 5 ? refNameList(codes, members) : refCount(codes.length, "state", "states");
}
function subject(codes, members, one, many) {
  if (codes.length <= 5) return `${refNameList(codes, members)} ${codes.length === 1 ? one : many}`;
  return `${codes.length} ${many}`;
}
function startParts(g, members) {
  const money = npDollars(g.cents);
  return [
    { word: "more than", codes: g.moreThan },
    { word: "at least", codes: g.atLeast }
  ].filter((p) => p.codes.length > 0).sort((a, b) => b.codes.length - a.codes.length).map((p) => `${p.word} ${money} in ${who(p.codes, members)}`).join("; ");
}
var startText = (g, members) => `${npDollars(g.cents)} (${startParts(g, members)})`;
function coverageText(c, members) {
  const states = members.filter((m) => m.code !== "DC").length;
  const whole = states === members.length ? `the ${states} states` : `the ${states} states and the District of Columbia`;
  const without = c.noFigure + c.blocked + c.notRead + c.other;
  if (without === 0) return `Of ${whole}, all ${c.rows} have a row.`;
  const kinds = [
    // Some of these were read on an agency page or a list of section titles, not the statute itself; each reason says which.
    [c.noFigure, `${c.noFigure === 1 ? "was" : "were"} looked up on an official source where no dollar figure for audited, reviewed or compiled statements was found (each reason below says what was read)`],
    [c.blocked, `could not be read because ${c.blocked === 1 ? "its official site" : "their official sites"} did not open for the check`],
    [c.notRead, `${c.notRead === 1 ? "has" : "have"} not been read yet`],
    [c.other, `${c.other === 1 ? "has" : "have"} no kind of reason recorded`]
  ];
  const present2 = kinds.filter(([n]) => n > 0);
  const rowsPart = `Of ${whole}, ${c.rows} ${c.rows === 1 ? "has" : "have"} a row`;
  const [only] = present2;
  if (present2.length === 1 && only) return `${rowsPart}; the other ${without === 1 ? "one" : without} ${only[1]}.`;
  return `${rowsPart}; of the other ${without}, ${clauses(present2.map(([n, words]) => `${n} ${words}`), ",")}.`;
}
function auditCommonText(rowCount, a, members) {
  if (rowCount === 0) return "";
  if (a.count === 0) return `None of the ${rowCount} states with a row has an audit band.`;
  const lead = a.count === rowCount ? `All ${rowCount} states with a row have an audit band` : `${a.count} of the ${rowCount} states with a row ${a.count === 1 ? "has" : "have"} an audit band`;
  if (a.count === 1 && a.lowest) return `${lead}; it starts from ${startText(a.lowest, members)}.`;
  if (a.topCount === 1) return `${lead}; no two of them start it from the same figure.`;
  if (a.common.length === 1) {
    const g = a.common[0];
    return `${lead}; the most common figure it starts from is ${npDollars(g.cents)}, in ${a.topCount} of them (${startParts(g, members)}).`;
  }
  return `${lead}; the most common figures it starts from are ${a.common.map((g) => startText(g, members)).join(" and ")}, in ${a.topCount} of them each.`;
}
function rangeText(level, s, members) {
  const band = BAND_PHRASE[level];
  if (s.count === 0 || !s.lowest || !s.highest) return "";
  if (s.count === 1) return `1 state with a row has ${band}, starting from ${startText(s.lowest, members)}.`;
  if (s.lowest.cents === s.highest.cents) return `Of the ${s.count} states with ${band}, every one starts it from ${startText(s.lowest, members)}.`;
  return `Of the ${s.count} states with ${band}, the lowest figure it starts from is ${startText(s.lowest, members)} and the highest is ${startText(s.highest, members)}.`;
}
function bandsText(rowCount, bands, members) {
  const describe = (levels) => {
    const phrases = (levels ? levels.split("+") : []).map((k) => BAND_PHRASE[k] ?? "a band of an unknown kind");
    if (phrases.length === 0) return "no band";
    return phrases.length === 1 ? `${phrases[0]} only` : `${phrases.slice(0, -1).join(", ")} and ${phrases[phrases.length - 1]}`;
  };
  if (bands.length === 0) return "";
  if (bands.length === 1) return `All ${rowCount} states with a row have ${describe(bands[0].levels)}.`;
  return `Of the ${rowCount} states with a row, ${clauses(
    bands.map((g) => `${subject(g.codes, members, "has", "have")} ${describe(g.levels)}`),
    ";"
  )}.`;
}
function conditionsText(rowCount, c, members) {
  const parts = [
    c.with.length ? `${subject(c.with, members, "has", "have")} conditions in the source that the bands alone do not show (each row’s note says which)` : "",
    c.without.length ? `${subject(c.without, members, "sets its", "set their")} bands with no further condition` : ""
  ].filter(Boolean);
  return parts.length ? `Of the ${rowCount} states with a row, ${parts.join("; ")}.` : "";
}
function npAuditThresholdsFindings(table = NP_AUDIT_THRESHOLDS) {
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const members = table.members;
  const one = factsFirstWay(table, rows);
  const two = factsSecondWay(table, rows);
  const id = (name) => `${table.id}-${name}`;
  const findings = [
    { id: id("coverage"), text: coverageText(one.coverage, members) },
    { id: id("audit-common"), text: auditCommonText(rows.length, one.audit, members) },
    { id: id("audit-range"), text: rangeText("audit", one.audit, members) },
    { id: id("bands"), text: bandsText(rows.length, one.bands, members) },
    { id: id("review-range"), text: rangeText("review", one.review, members) },
    { id: id("conditions"), text: conditionsText(rows.length, one.conditions, members) }
  ].filter((f) => f.text !== "");
  const checks = new CheckList();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const differ = (a, b) => `First way ${JSON.stringify(a)}; second way ${JSON.stringify(b)}`;
  const range = (s) => ({ count: s.count, lowest: s.lowest, highest: s.highest });
  const common = (s) => ({ count: s.count, topCount: s.topCount, common: s.common });
  const c = one.coverage;
  checks.that(id("coverage"), "The rows and the not-covered entries of each kind, counted again member by member", same(one.coverage, two.coverage), differ(one.coverage, two.coverage));
  const covered = c.rows + c.noFigure + c.blocked + c.notRead;
  checks.that(id("coverage-groups"), "The rows and the three kinds of not-covered entry add up to every member, once each", covered === c.members && c.other === 0, `${c.rows} rows, ${c.noFigure} read with no figure, ${c.blocked} blocked, ${c.notRead} not read and ${c.other} of no known kind, for ${c.members} members`);
  checks.that(id("audit-common"), "The most common figure the audit band starts from, counted again by sorting the figures into runs", same(common(one.audit), common(two.audit)), differ(common(one.audit), common(two.audit)));
  checks.that(id("audit-range"), "The lowest and highest figures the audit band starts from, found again by sorting", same(range(one.audit), range(two.audit)), differ(range(one.audit), range(two.audit)));
  checks.that(id("bands"), "Each row's kinds of band, grouped again by looking for each kind in rank order", same(one.bands, two.bands), differ(one.bands, two.bands));
  const inBands = one.bands.reduce((n, g) => n + g.codes.length, 0);
  checks.that(id("bands-groups"), "The groups of bands add up to the rows", inBands === rows.length, `${inBands} in the groups, ${rows.length} rows`);
  checks.that(id("review-range"), "The lowest and highest figures the review band starts from, found again by sorting", same(range(one.review), range(two.review)), differ(range(one.review), range(two.review)));
  checks.that(id("conditions"), "The rows with and without conditions, sorted again one row at a time", same(one.conditions, two.conditions), differ(one.conditions, two.conditions));
  const sorted = one.conditions.with.length + one.conditions.without.length;
  checks.that(id("conditions-groups"), "The rows with and without conditions add up to the rows", sorted === rows.length, `${one.conditions.with.length} with and ${one.conditions.without.length} without, ${rows.length} rows`);
  return { findings, checks: checks.all };
}

// packages/core/src/nonprofit/renewalDates.ts
var CHECKED2 = "2026-11-12";
var months = (n, d = 0) => ({ kind: "months", months: n, days: d });
var monthDay = (m, d) => ({ kind: "month-day", month: m, day: d });
var days = (n) => ({ kind: "days", days: n });
var fixed = (m, d) => ({ kind: "fixed", month: m, day: d });
var anniv = (offsetDays) => ({ kind: "anniversary", offsetDays });
var noExt = (text = "None stated on the source read.") => ({ how: "none", count: null, text });
var ext = (how, count, text) => ({ how, count, text });
var plus = (m, d = 0) => ({ from: "due", months: m, days: d });
function ruled(code, citation, sourceUrl, rule, ruleText, extension, notes) {
  return { code, citation, sourceUrl, checkedOn: CHECKED2, status: "rule", rule, ruleText, extension, notes };
}
function notCounted(code, citation, sourceUrl, ruleText, extension, notes) {
  return { code, citation, sourceUrl, checkedOn: CHECKED2, status: "not-counted", ruleText, extension, notes };
}
function noRegistration(code, citation, sourceUrl, notes) {
  return { code, citation, sourceUrl, checkedOn: CHECKED2, status: "none", ruleText: "No charity registration in the source read, so no renewal date.", extension: noExt("Not applicable."), notes };
}
var ROWS2 = [
  ruled("AK", "AS 45.68.010(d); Department of Law, Charitable Organization Registration", "https://law.alaska.gov/department/civil/consumer/charityreg.html", fixed(9, 1), "Registration expires September 1 each year; the renewal statement is filed by then.", noExt("None: the department’s page says it grants no extensions for charity registration."), "The statute was also read in the legislature’s print view (akleg.gov). The page says there are no late fees."),
  ruled("AL", "Code of Ala. § 13A-9-71(g)", "https://www.alabamaag.gov/wp-content/uploads/2026/05/File-Consumer-Alabama-Charitable-Code.pdf", days(90), "The annual report is due within 90 days after the close of the fiscal year.", ext("on-request", plus(0, 180), "The Attorney General may extend the time by up to 180 days; counted here from the due date, as the Attorney General’s due-date table counts it."), "Read in the Attorney General’s copy of the Code (the legislature’s code site did not open). The Attorney General’s page calls the annual report the renewal."),
  ruled("AR", "Ark. Code § 4-28-403(a)(1)(A) and (d), as amended by Act 137 of 2019 and Act 338 of 2023", "https://arkleg.state.ar.us/Home/FTPDocument?path=/ACTS/2019R/Public/ACT137.pdf", days(180), "The annual financial report is due no later than 180 days after the last day of the fiscal year.", ext("on-request", plus(6), "The Secretary of State may grant up to six months when the organization files a notice of the need, and three more months on written request (the three are not counted here)."), "Read in the session laws that amended the section; the Secretary of State’s charitable entities page gives the same 180 days."),
  ruled("CA", "Attorney General, Registry of Charities and Fundraisers, Renewals", "https://oag.ca.gov/charities/renewals", months(4, 15), "Annual filings and fees are due 4 months and 15 days after the fiscal year ends.", ext("automatic", plus(6), "Follows an extension granted by the IRS. The page’s examples (May 15, or November 15 with the IRS extension, for a December 31 year end) are six months later, which is what is counted here."), "The page’s second example, a January 31 year end due June 15 (December 15 extended), is the same count. Read on the Attorney General’s page; the Government Code sections were not read."),
  ruled("CO", "C.R.S. § 6-16-104(4)(a) and (5)(a); 8 CCR 1505-9, Rule 5.1.2", "https://www.coloradosos.gov/pubs/rule_making/CurrentRules/8CCR1505-9Charitable.pdf", monthDay(5, 15), "The renewal and financial report are due by the 15th day of the fifth calendar month after the close of the fiscal year.", ext("automatic", { from: "fye", month: 8, day: 15 }, "With an IRS extension filed, the 15th day of the eighth calendar month (the rule’s own date). A further three months may be granted on a sworn request (not counted here)."), "The Secretary of State’s renewal instructions call the eighth-month date an automatic three-month extension."),
  ruled("CT", "Conn. Gen. Stat. § 21a-190b(a)", "https://www.cga.ct.gov/current/pub/chap_419d.htm", months(11), "The registration is renewed each year not later than eleven months after the end of the fiscal year.", noExt(), "The section’s history note says an earlier extension for the financial report was taken out."),
  ruled("FL", "Fla. Stat. § 496.405(1)(a) and (1)(d); § 496.407(3)", "https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0400-0499/0496/Sections/0496.405.html", anniv(0), "The renewal statement is due on or before one year after the date the department approved the initial registration statement (its anniversary).", ext("on-request", null, "The department may extend the time for the financial statement, and the registration stays active meanwhile; no length is stated, so no extended date is counted."), "Needs the date the registration was approved. The department sends the renewal form at least 30 days ahead."),
  ruled("IL", "225 ILCS 460/4", "https://www.ilga.gov/legislation/ilcs/fulltext.asp?DocName=022504600K4", months(6), "The annual report is due by June 30 for books kept on a calendar year, or within 6 months after the close of the fiscal year.", ext("on-request", plus(0, 60), "The Attorney General may extend the time by up to 60 days on a timely written request for good cause."), "This is the annual report that keeps the registration in force."),
  ruled("KS", "K.S.A. 17-1763(d)", "https://www.ksrevisor.gov/statutes/chapters/ch17/017_017_0063.html", monthDay(6, "last"), "Registration expires on the last day of the sixth month following the month in which the fiscal year ends.", noExt(), "The date counted is the expiry, by which the renewal is filed."),
  ruled("MD", "Md. Code, Bus. Reg. § 6-408(b); COMAR 01.02.04.03", "https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gbr&section=6-408&enactments=false", months(6), "The annual report is due within 6 months after the end of the fiscal year, or a later date the Secretary of State sets.", ext("automatic", { from: "fye", month: 11, day: 15 }, "The Secretary of State’s page gives an automatic extension, with no federal extension needed, to the 15th day of the 11th month after the year end for a registration in good standing; the rule caps any extension there."), "The Secretary of State’s chart counts a January 31 year end to July 31, month end to month end, as counted here."),
  ruled("ME", "9 M.R.S. § 5004(4) and (6); § 5005-B", "https://legislature.maine.gov/statutes/9/title9sec5004.html", fixed(11, 30), "The license expires November 30 each year (or another time the director designates); the renewal application is filed before then.", noExt("None stated. A license may be renewed up to 90 days after it expires, with a late fee (not counted as an extension)."), "The annual fund-raising activity report goes with the renewal. The agency page was not read for a different practice."),
  ruled("MI", "MCL 400.277; Attorney General, renewal solicitation registration form (revised April 2026)", "https://legislature.mi.gov/Laws/MCL?objectName=mcl-400-277", months(7, -30), "A registration expires 1 year and 7 months after the end date of the financial statement filed with " +
    "it, and the renewal is due 30 days before. For the renewal that carries the year just ended, that is " +
    "7 months after this year end, less 30 days.", ext("on-request", null, "On request (by email, letter, or a box on the renewal form) the expiration date is extended by five " +
    "months, and the extension carries to later registrations; the form does not restate the renewal date " +
    "under it, so no extended date is counted."), "Our arithmetic: the registration being renewed was filed with the previous year’s statement, so it expires " +
    "19 months after the previous year end, which is 7 months after this one. The Attorney General’s renewal " +
    "form (michigan.gov) says the same: registrations expire 1 year and 7 months from the fiscal year end " +
    "submitted, and the renewal is due 30 days before. Second read November 12, 2026."),
  ruled("MN", "Minn. Stat. § 309.53, subd. 1", "https://www.revisor.mn.gov/statutes/cite/309.53", monthDay(7, 15), "The annual report is due by July 15 for a calendar year, or the 15th day of the seventh month after the close of the fiscal year.", ext("on-request", plus(4), "For cause shown, the Attorney General may extend the time by up to four months."), ""),
  ruled("MO", "RSMo § 407.462.2", "https://revisor.mo.gov/main/OneSection.aspx?section=407.462", days(75), "The annual report is due within 75 days of the close of each fiscal year.", noExt("None stated in the statute or the Attorney General’s registration questions; the rules were not read."), ""),
  ruled("MS", "Miss. Code Ann. § 79-11-503(4); Mississippi Charities Act Rules, Rules 2.05 and 2.06", "https://www.sos.ms.gov/sites/default/files/charities/MS%20Charities%20Act%20Rules%20-%20September%202025.pdf", monthDay(5, 15), "Renewal is due on or before the 15th day of the fifth month following the close of the fiscal year.", ext("on-request", null, "Extensions for the same time the IRS allows, requested online; the rule states no length, so no extended date is counted."), "The statute was read in the Secretary of State’s compilation of the act."),
  ruled("NC", "N.C.G.S. § 131F-5(c) and (d)", "https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/ByChapter/Chapter_131F.html", monthDay(5, 15), "The renewal is due on or before the 15th day of the fifth calendar month after the close of the fiscal year, or the date of an applicable federal extension, whichever is later.", ext("on-request", plus(0, 60), "For good cause the department may extend up to 60 days beyond the due date (counted here). A federal extension date, when later, is the due date instead; the statute does not state that date, so it is not counted."), "A copy of the federal extension application goes to the department within 7 days of filing it."),
  ruled("ND", "N.D.C.C. § 50-22-04(1)", "https://ndlegis.gov/cencode/t50c22.pdf", fixed(9, 1), "The annual report is due on or before September 1 each year.", ext("on-request", { from: "fixed", month: 12, day: 1 }, "On written application before the deadline the Secretary of State may extend the date, never past December 1 (counted here as the latest extended date)."), "An organization whose fiscal year ends within 3 months before the deadline may ask for a standing extension."),
  ruled("NH", "RSA 7:28, V; N.H. Admin. R. Jus 404.04(b) and 404.05", "https://gc.nh.gov/rsa/html/I/7/7-28.htm", months(4, 15), "Annual reports are due on or before 4 months and 15 days following the close of the fiscal year.", ext("on-request", plus(6), "A six-month extension on the unit’s request form, filed by the due date with its fee, for an organization in good standing."), "New Hampshire registers charitable organizations as charitable trusts; the first report has its own timing."),
  ruled("NJ", "N.J.S.A. 45:17A-23(b)", "https://www.njconsumeraffairs.gov/statutes/charitable-registration-and-Investigation-Act.pdf", months(6), "A renewal statement is filed each year within six months after the close of the fiscal year.", ext("on-request", plus(0, 180), "For good cause the Attorney General may extend the time by up to 180 days on a written request received before the deadline; the previous registration stays in effect."), "Read in the Division of Consumer Affairs’ own copy of the act (njconsumeraffairs.gov) and in P.L.2021, c.381; both have the same words for subsection b. Second read November 12, 2026."),
  ruled("NM", "NMSA 1978 § 57-22-6; Department of Justice, auditor and auditor’s report requirements (2024)", "https://nmdoj.gov/wp-content/uploads/NM-Charitable-Organization-Auditor-and-Auditor-Changes-2024.pdf", months(6), "The annual filing is due up to six months following the close of the fiscal year.", ext("on-request", null, "Extensions at the Attorney General’s discretion for good cause; no length is stated, so no extended date is counted."), "The statute text was read in 2023 Senate Bill 240 as passed (nmlegis.gov), the act that last amended the section, where the six-month sentence is unchanged; the Department of Justice’s 2024 guide says the due date is six months after the fiscal period ends. The current compilation did not open. Second read November 12, 2026."),
  ruled("NY", "N.Y. Executive Law § 172-b", "https://www.nysenate.gov/legislation/laws/EXC/172-B", monthDay(5, 15), "The annual financial report is due on or before the 15th day of the fifth calendar month after the close of the fiscal year.", ext("on-request", plus(0, 180), "The Attorney General may extend the time by up to 180 days."), "The Charities Bureau page was not read for its practice."),
  ruled("OH", "Ohio Rev. Code § 1716.02(A)", "https://codes.ohio.gov/ohio-revised-code/section-1716.02", monthDay(5, 15), "The registration is refiled on or before the 15th day of the fifth calendar month after the close of the fiscal year, or by an applicable federal extension date, whichever is later.", ext("automatic", null, "A federal extension date applies when later; the section does not state that date, so no extended date is counted."), ""),
  ruled("OR", "ORS 128.670(5) and (8)(d)", "https://www.oregonlegislature.gov/bills_laws/ors/ors128.html", months(4, 15), "Annual reports are due not later than four months and 15 days following the close of the fiscal year.", ext("on-request", null, "On written application the Attorney General may grant a reasonable period; no length is stated, so no extended date is counted."), "This is the annual report that keeps the registration in force."),
  ruled("PA", "Solicitation of Funds for Charitable Purposes Act, 1990 Act 202, § 5(a) and (k), as amended in 2017 (10 P.S. § 162.5)", "https://www.palegis.us/statutes/unconsolidated/law-information/view-statute?txtType=PDF&SessYr=1990&SessInd=0&ActNum=0202.", monthDay(5, 15), "The registration statement is refiled each year and postmarked by the 15th day of the fifth month following the close of the fiscal year.", ext("on-request", { from: "fye", month: 11, day: 15 }, "For good cause the department may extend the time to a mailing date no later than the 15th day of the 11th month following the year end; the previous registration stays in effect."), "The test is the postmark."),
  ruled("TN", "Tennessee Secretary of State, Charitable Solicitations FAQs", "https://sos.tn.gov/charities/faqs", monthDay(6, "last"), "The renewal is due by the last day of the sixth month after the end of the accounting year.", ext("on-request", plus(0, 90), "For good cause the office may extend the time by up to 90 days; a second 60 days with proof of an IRS extension is not counted here."), "Read on the Secretary of State’s questions page; the statute was not read."),
  ruled("VA", "Va. Code § 57-49(A) and (E)", "https://law.lis.virginia.gov/vacode/title57/chapter5/section57-49/", monthDay(5, 15), "The registration statement is refiled on or before the 15th day of the fifth calendar month of each following fiscal year.", ext("on-request", null, "An extension may be granted on written request; no length is stated, so no extended date is counted."), "Counted as the 15th day of the fifth month after the year end, the usual reading of the section’s words."),
  ruled("WA", "WAC 434-120-140(2)", "https://app.leg.wa.gov/WAC/default.aspx?cite=434-120-140", monthDay(11, "last-business"), "The renewal form and fee are received no later than the last business day of the eleventh month after the end of the accounting year.", noExt(), "The rule itself says business day, so the date steps back over a weekend and over Washington’s legal holidays as RCW 1.16.050 lists them (read on the legislature’s site, November 12, 2026), such as Memorial Day when May ends on a Monday."),
  ruled("WI", "Wis. Stat. § 202.12(1)(e) and (3)(a)", "https://docs.legis.wisconsin.gov/statutes/statutes/202/ii/12", fixed(7, 31), "All charitable organization registrations expire July 31 each year.", noExt("None in the statute. The department’s renewal questions describe a late charge window after July 31 (not counted as an extension)."), "The annual financial report is due within 12 months after the end of the fiscal year, a separate date not counted here."),
  notCounted("DC", "D.C. Code § 44-1704(c); Department of Licensing and Consumer Protection, business licensing questions", "https://dlcp.dc.gov/node/1614551", "The charitable solicitation license runs for a two- or four-year term from the day it is issued to the last day of the same month two or four years later; renewal opens 90 days before it expires.", noExt("None stated; late fees after expiry."), "Dated by the license term, not by a fiscal year end."),
  notCounted("HI", "HRS § 467B-6.5", "https://data.capitol.hawaii.gov/hrscurrent/Vol10_Ch0436-0474/HRS0467B/HRS_0467B-0006_0005.htm", "An organization that files a federal annual return files its report within ten business days of filing that return; one that does not, by the 15th day of the fifth month after the close of the fiscal year.", noExt("An organization with a federal extension provides a copy within 20 days after one is requested."), "Which date applies depends on the federal filing, which the page does not know."),
  notCounted("KY", "KRS 367.657(3); Attorney General, charity registration", "https://www.ag.ky.gov/Resources/Consumer-Resources/charity/Pages/registration.aspx", "The federal annual return is filed with the Attorney General each year at the same time it is filed with the IRS.", noExt("None stated by the state."), "Dated by the federal filing, not by a fiscal year end."),
  notCounted("LA", "Attorney General, Charities; La. R.S. 51:1901.1(E)", "https://www.ag.state.la.us/Charities", "Charities that use a professional solicitor register each year at least 10 days before soliciting.", noExt(), "Dated by the solicitation, not by a fiscal year end. The rule the page cites was not read."),
  notCounted("MA", "Attorney General, Frequently Asked Questions about Charitable Organizations; M.G.L. c. 12, § 8F; c. 68, § 19", "https://www.mass.gov/info-details/frequently-asked-questions-about-charitable-organizations", "The annual filing is due within four and one-half months of the end of the fiscal year.", ext("automatic", null, "An automatic six-month extension for organizations registered and in compliance, with no written request."), "Not counted: the source says four and one-half months, and the page does not turn half a month into days."),
  notCounted("NV", "NRS 82A.100(3); NRS 82.523(1)", "https://www.leg.state.nv.us/NRS/NRS-082A.html", "The charity information and financial report go with each annual list, or, for an organization that files none, on the last day of the month of the anniversary of its first filing.", noExt(), "Dated by the annual list or the first filing, which the page does not know."),
  notCounted("OK", "18 O.S. § 552.3(A)", "https://www.oscn.net/applications/oscn/DeliverDocument.asp?CiteID=66919", "The organization registers each year by the date it files its federal annual return or the date, plus extensions, that return is due, whichever comes first.", noExt("Federal extensions count; no separate state extension is stated."), "Dated by the federal return, which the section does not date. Read on the Oklahoma State Courts Network, the Oklahoma Supreme Court’s site."),
  notCounted("RI", "R.I. Gen. Laws § 5-53.1-2(e)", "https://webserver.rilegislature.gov/Statutes/TITLE5/5-53.1/5-53.1-2.htm", "Registration expires one year after the department approves the application (unless the director sets another period), and re-registration, for a similar one-year period, is filed no later than 30 days before the prior registration expires.", noExt("None stated for re-registration. The financial information may follow the IRS due date and extension dates (not counted here)."), "Not counted: the section does not say whether a re-registration’s year runs from its own approval or from the prior expiry, so the first approval date alone may not give the date. Moved from the counted rows on the second read, November 12, 2026."),
  notCounted("SC", "S.C. Code § 33-56-60(A) and § 33-56-30(A)", "https://www.scstatehouse.gov/code/t33c056.php", "The annual financial report is filed within four and one-half months of the close of the fiscal year.", ext("on-request", null, "Unless the Secretary of State grants a written extension; no length is stated."), "Not counted: the source says four and one-half months, and the page does not turn half a month into days."),
  notCounted("UT", "Utah Code §§ 13-22-104 and 13-22-110 (effective May 6, 2026)", "https://le.utah.gov/xcode/Title13/Chapter22/C13-22-S110_2026050620260506.html", "Registration is for professional fundraisers and consultants; a charity that is a nonprofit corporation files its latest federal annual return each year, with no date in the section.", noExt(), "The section dates nothing; the division’s rules were not read."),
  notCounted("WV", "W. Va. Code § 29-19-5(a) and (e)", "https://code.wvlegislature.gov/29-19-5/", "The registration is good for one full year and is refiled in each following year of solicitation.", ext("on-request", null, "For good cause the Secretary of State may extend the due date by up to 90 days; the section does not say which day is due."), "Not counted: neither the section nor the Secretary of State’s questions page states the due day."),
  noRegistration("AZ", "Laws 2013, ch. 234, § 4 (repealing A.R.S. §§ 44-6552 to 44-6560)", "https://www.azleg.gov/legtext/51leg/1r/laws/0234.htm", "The registration sections were repealed in 2013; what is left of the chapter is definitions and unlawful acts."),
  noRegistration("DE", "Division of Revenue, Fundraisers and Charitable Solicitations; 6 Del. C. §§ 2591 to 2597", "https://revenue.delaware.gov/business-tax-forms/fundraisers-and-charitable-solicitations/", "The division’s page says no state statute requires charitable solicitations to be registered."),
  noRegistration("IA", "Iowa Code § 13C.2", "https://www.legis.iowa.gov/docs/code/2026/13C.html", "Registers professional commercial fund-raisers only; a charity gives financial information on request."),
  noRegistration("ID", "Idaho Code §§ 48-1201 to 48-1206 (Idaho Charitable Solicitation Act)", "https://legislature.idaho.gov/statutesrules/idstat/title48/t48ch12/", "The act’s sections are findings, definitions, unlawful acts, enforcement, private actions, and the limit on actions; none is a registration."),
  noRegistration("IN", "Attorney General, Charitable Fundraising", "https://www.in.gov/attorneygeneral/consumer-protection-division/charities-and-donors/charitable-fundraising/", "Professional fundraisers, consultants, and solicitors register; charities that solicit through their own employees or volunteers do not."),
  noRegistration("NE", "Secretary of State, Information: Charitable Solicitors", "https://sos.nebraska.gov/licensing/information-charitable-solicitors", "The page says the law that registered charitable solicitors before 1996 was repealed."),
  noRegistration("SD", "SDCL ch. 37-30", "https://sdlegislature.gov/api/Statutes/37-30.html?all=true", "Registers paid solicitors for each solicitation; no section registers the charity itself."),
  noRegistration("TX", "Attorney General, Charitable Trusts, Registration and Filings", "https://www.texasattorneygeneral.gov/divisions/charitable-trusts/registration-and-filings", "Most charities do not register; certain law enforcement, public safety, and veterans organizations and their solicitors do, and their dates were not read."),
  noRegistration("VT", "9 V.S.A. § 2473", "https://legislature.vermont.gov/statutes/section/09/063/02473", "A paid fundraiser files a notice of solicitation; no section has the charity register."),
  noRegistration("WY", "Secretary of State, Business FAQs", "https://sos.wyo.gov/faqs.aspx?root=BUS", "The page says Wyoming has no state requirements for charities and fund raisers.")
];
var NOT_READ2 = {
  GA: "Not read: the Secretary of State’s charity pages refused the check twice on November 12, 2026, so no rule was read.",
  MT: "Not read: no official Montana page or code section on charity registration opened on November 12, 2026 (tried twice), and the code’s parts index read has no charitable solicitation part."
};
var WA_HOLIDAYS = {
  code: "WA",
  citation: "RCW 1.16.050(1) and (5)",
  sourceUrl: "https://app.leg.wa.gov/RCW/default.aspx?cite=1.16.050",
  checkedOn: CHECKED2,
  holidays: [
    { kind: "fixed", name: "New Year’s Day", month: 1, day: 1 },
    { kind: "nth-weekday", name: "Martin Luther King, Jr. Day", month: 1, weekday: 1, nth: 3 },
    { kind: "nth-weekday", name: "Presidents’ Day", month: 2, weekday: 1, nth: 3 },
    { kind: "nth-weekday", name: "Memorial Day", month: 5, weekday: 1, nth: "last" },
    { kind: "fixed", name: "Juneteenth", month: 6, day: 19 },
    { kind: "fixed", name: "Independence Day", month: 7, day: 4 },
    { kind: "nth-weekday", name: "Labor Day", month: 9, weekday: 1, nth: 1 },
    { kind: "fixed", name: "Veterans Day", month: 11, day: 11 },
    { kind: "nth-weekday", name: "Thanksgiving Day", month: 11, weekday: 4, nth: 4 },
    { kind: "after-nth-weekday", name: "Native American Heritage Day", month: 11, weekday: 4, nth: 4, days: 1 },
    { kind: "fixed", name: "Christmas Day", month: 12, day: 25 }
  ],
  saturday: -1,
  sunday: 1,
  weekendText: "A listed holiday other than Sunday that falls on a Sunday is kept on the Monday after; one that falls on a Saturday, on the Friday before. Sunday itself is listed as a legal holiday."
};
var NP_RENEWAL_DATES = {
  id: "charity-registration-renewal-dates",
  label: "state charity registration renewal due dates",
  checkedOn: CHECKED2,
  members: REF_US_STATES_DC,
  rows: ROWS2,
  notCovered: REF_US_STATES_DC.filter((m) => !ROWS2.some((r) => r.code === m.code)).map((m) => ({ code: m.code, kind: "not-read", reason: NOT_READ2[m.code] ?? "Not yet read from an official source for this table." })),
  // oscn.net is the Oklahoma State Courts Network, the Oklahoma Supreme Court's own site, which publishes the statutes.
  officialHosts: ["oscn.net"],
  holidays: [WA_HOLIDAYS]
};
function npHolidayListFor(table, row2) {
  if (row2.rule?.kind !== "month-day" || row2.rule.day !== "last-business") return null;
  return (table.holidays ?? []).find((l) => l.code === row2.code) ?? null;
}
function npRenewalRuleProblem(rule) {
  if (!rule || typeof rule !== "object") return "no rule";
  const whole = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
  switch (rule.kind) {
    case "months":
      return whole(rule.months, 1, 24) && whole(rule.days, -60, 60) ? "" : "months must be 1 to 24 and days -60 to 60";
    case "month-day":
      return whole(rule.month, 1, 12) && (rule.day === "last" || rule.day === "last-business" || whole(rule.day, 1, 31)) ? "" : "the month must be 1 to 12 and the day 1 to 31, last, or last-business";
    case "days":
      return whole(rule.days, 1, 366) ? "" : "days must be 1 to 366";
    case "fixed":
      return whole(rule.month, 1, 12) && whole(rule.day, 1, daysInMonth(2025, rule.month)) ? "" : "not a calendar date";
    case "anniversary":
      return whole(rule.offsetDays, -60, 60) ? "" : "offset must be -60 to 60 days";
    default:
      return "unknown kind of rule";
  }
}
function extensionProblem(e) {
  if (!e || typeof e !== "object") return "no extension entry";
  if (!["automatic", "on-request", "none"].includes(e.how)) return "unknown kind of extension";
  if (typeof e.text !== "string" || e.text.trim().length < 6) return "no extension wording";
  if (e.how === "none" && e.count) return "counts an extension it says is none";
  const c = e.count;
  if (!c) return "";
  const whole = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
  if (c.from === "due") return whole(c.months, 0, 12) && whole(c.days, 0, 366) && c.months + c.days > 0 ? "" : "extension length out of range";
  if (c.from === "fye" || c.from === "fixed") return whole(c.month, 1, 12) && whole(c.day, 1, 31) ? "" : "extension date out of range";
  return "unknown extension count";
}
function npHolidayListProblem(list, latest, officialHosts = []) {
  if (!list || typeof list !== "object") return "no holiday list";
  const src = refSourceProblem(list, latest, officialHosts);
  if (src) return src;
  const whole = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
  const hs = Array.isArray(list.holidays) ? list.holidays : [];
  if (hs.length === 0) return "no holidays";
  const names2 = /* @__PURE__ */ new Set();
  const keys = /* @__PURE__ */ new Set();
  for (const h of hs) {
    if (!h || typeof h.name !== "string" || h.name.trim().length < 3) return "a holiday with no name";
    if (names2.has(h.name)) return `${h.name} listed twice`;
    names2.add(h.name);
    if (!whole(h.month, 1, 12)) return `${h.name}: month out of range`;
    let key;
    if (h.kind === "fixed") {
      if (!whole(h.day, 1, daysInMonth(2025, h.month))) return `${h.name}: not a calendar date`;
      key = `${h.month}/${h.day}`;
    } else if (h.kind === "nth-weekday" || h.kind === "after-nth-weekday") {
      if (!whole(h.weekday, 0, 6)) return `${h.name}: weekday out of range`;
      if (!(h.nth === "last" && h.kind === "nth-weekday") && !whole(h.nth, 1, 4)) return `${h.name}: the nth must be 1 to 4 or last`;
      if (h.kind === "after-nth-weekday" && !whole(h.days, 1, 6)) return `${h.name}: days after must be 1 to 6`;
      key = `${h.kind} ${h.month} ${h.weekday} ${h.nth} ${h.kind === "after-nth-weekday" ? h.days : 0}`;
    } else return "unknown kind of holiday";
    if (keys.has(key)) return `${h.name} is the same day as another holiday`;
    keys.add(key);
  }
  const keptOnWeekday = (shift, from) => shift === 0 || whole(shift, -6, 6) && ![0, 6].includes(((from + shift) % 7 + 7) % 7);
  if (!keptOnWeekday(list.saturday, 6) || !keptOnWeekday(list.sunday, 0)) return "a weekend holiday would be kept on another weekend day";
  if (typeof list.weekendText !== "string" || list.weekendText.trim().length < 20) return "no weekend rule in words";
  return "";
}
function checkNpRenewalTable(table = NP_RENEWAL_DATES) {
  const checks = new CheckList();
  checks.addAll(refCheckTable(table));
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const badRules = [];
  const badExt = [];
  const badText = [];
  for (const r of rows) {
    if (r.status === "rule") {
      const p = npRenewalRuleProblem(r.rule);
      if (p) badRules.push(`${r.code} (${p})`);
    } else if (r.status === "not-counted" || r.status === "none") {
      if (r.rule) badRules.push(`${r.code} (has a rule but is marked ${r.status})`);
    } else badRules.push(`${r.code} (unknown status)`);
    const e = extensionProblem(r.extension);
    if (e) badExt.push(`${r.code} (${e})`);
    if (r.status === "none" && r.extension?.count) badExt.push(`${r.code} (counts an extension with no registration)`);
    if (typeof r.ruleText !== "string" || r.ruleText.trim().length < 20) badText.push(`${r.code} (rule wording)`);
    if (typeof r.notes !== "string") badText.push(`${r.code} (notes)`);
    if (r.status !== "rule" && (typeof r.notes !== "string" || r.notes.trim().length < 20)) badText.push(`${r.code} (the reason it gives no date)`);
  }
  checks.that("np-renew-rules", "Every counted row has a rule whose numbers are in range, and no other row has one", badRules.length === 0, badRules.join("; "));
  checks.that("np-renew-extensions", "Every row says what extension its source gives, and only a stated length is counted", badExt.length === 0, badExt.join("; "));
  checks.that("np-renew-text", "Every row states its rule in words, and a row with no date says why", badText.length === 0, badText.join("; "));
  const lists = Array.isArray(table.holidays) ? table.holidays : [];
  const badHol = [];
  const businessRows = rows.filter((r) => r.status === "rule" && r.rule?.kind === "month-day" && r.rule.day === "last-business").map((r) => r.code);
  for (const code of businessRows) {
    const mine = lists.filter((l) => l?.code === code);
    if (mine.length !== 1) badHol.push(`${code} (${mine.length} holiday lists for a last-business-day rule)`);
  }
  for (const l of lists) {
    if (!businessRows.includes(l?.code)) badHol.push(`${l?.code} (a holiday list with no last-business-day rule to use it)`);
    const p = npHolidayListProblem(l, table.checkedOn, table.officialHosts ?? []);
    if (p) badHol.push(`${l?.code} (${p})`);
  }
  checks.that("np-renew-holidays", "Every last-business-day rule has its state’s holiday list, read on an official source and dated, with every holiday’s numbers in range; no other rule uses one", badHol.length === 0, badHol.join("; "));
  return checks.all;
}
function npRenewalAgreesWithAuditTable(table = NP_RENEWAL_DATES) {
  const auditRows = new Set(NP_AUDIT_THRESHOLDS.rows.map((r) => r.code));
  const clash = table.rows.filter((r) => r.status === "none" && auditRows.has(r.code)).map((r) => r.code);
  const list = new CheckList();
  list.that("np-renew-audit-table", "No state read here as having no charity registration has a row of figures in the charity audit thresholds table", clash.length === 0, `In both: ${clash.join(", ")}`, "warning");
  return list.all[0];
}

// packages/core/src/nonprofit/registrationFees.ts
var NP_FEE_BASIS_LABELS = {
  revenue: "Total revenue",
  contributions: "Contributions",
  assets: "Total assets",
  netAssets: "Net assets"
};
var CHECKED3 = "2026-11-30";
var flat = (label, dollars2) => ({ label, schedule: { kind: "flat", fee: parseAmount(dollars2) } });
var tiered = (label, basis, basisText, list) => {
  const tiers = [];
  let from = 0;
  for (const [top, fee2, words, included = true] of list) {
    const to = top === null ? null : parseAmount(top) - (included ? 0 : 1);
    tiers.push({ from, to, fee: fee2 === null ? null : parseAmount(fee2), words });
    if (to !== null) from = to + 1;
  }
  return { label, schedule: { kind: "tiered", basis, basisText, tiers } };
};
function fee(code, citation, sourceUrl, initial, renewal, feeText, otherFees, notes, checkedOn = CHECKED3) {
  return { code, citation, sourceUrl, checkedOn, status: "fee", initial, renewal, feeText, otherFees, notes };
}
function noFee(code, citation, sourceUrl, feeText, notes, checkedOn = CHECKED3) {
  return { code, citation, sourceUrl, checkedOn, status: "no-fee", initial: [], renewal: [], feeText, otherFees: "", notes };
}
function notCounted2(code, citation, sourceUrl, feeText, otherFees, notes, checkedOn = CHECKED3) {
  return { code, citation, sourceUrl, checkedOn, status: "not-counted", initial: [], renewal: [], feeText, otherFees, notes };
}
function noRegistration2(code, citation, sourceUrl, notes) {
  return { code, citation, sourceUrl, checkedOn: "2026-11-12", status: "none", initial: [], renewal: [], feeText: "No charity registration in the source read, so no registration fee.", otherFees: "", notes };
}
var FL_TIERS = (label) => tiered(label, "contributions", "contributions received in the last fiscal year", [
  ["5000", "10", "less than $5,000", false],
  ["100000", "75", "$5,000 or more, but less than $100,000", false],
  ["200000", "125", "$100,000 or more, but less than $200,000", false],
  ["500000", "200", "$200,000 or more, but less than $500,000", false],
  ["1000000", "300", "$500,000 or more, but less than $1 million", false],
  ["10000000", "350", "$1 million or more, but less than $10 million", false],
  [null, "400", "$10 million or more"]
]);
var MD_TIERS = (label) => tiered(label, "contributions", "charitable contributions in the most recent fiscal year", [
  ["25000", "0", "less than $25,000", false],
  ["50001", "50", "at least $25,000 but less than $50,001", false],
  ["75001", "75", "at least $50,001 but less than $75,001", false],
  ["100001", "100", "at least $75,001 but less than $100,001", false],
  ["500001", "200", "at least $100,001 but less than $500,001", false],
  [null, "300", "at least $500,001"]
]);
var NC_TIERS = (label) => tiered(label, "contributions", "contributions received in the last fiscal year", [
  ["5000", "0", "less than $5,000", false],
  ["100000", "50", "$5,000 or more, but less than $100,000", false],
  ["200000", "100", "$100,000 or more, but less than $200,000", false],
  [null, "200", "$200,000 or more"]
]);
var NJ_TIERS = (label) => tiered(label, "contributions", "gross contributions in the most recently filed fiscal year", [
  ["100000", "60", "not more than $100,000"],
  ["500000", "150", "more than $100,000 but not more than $500,000"],
  [null, "250", "more than $500,000"]
]);
var OH_SOLICIT = (label) => tiered(label, "contributions", "contributions from people in Ohio in the last calendar or fiscal year", [
  ["5000", "0", "less than $5,000", false],
  ["25000", "50", "$5,000 or more but less than $25,000", false],
  ["50000", "100", "$25,000 or more but less than $50,000", false],
  [null, "200", "$50,000 or more"]
]);
var PA_TIERS = (label) => tiered(label, "contributions", "contributions received in the immediately preceding fiscal year", [
  ["25000", "15", "$25,000 or less"],
  ["100000", "100", "in excess of $25,000 but less than $100,000", false],
  ["100000", null, "exactly $100,000 (in no tier of the statute)"],
  ["500000", "150", "in excess of $100,000 but not exceeding $500,000"],
  [null, "250", "in excess of $500,000"]
]);
var ROWS3 = [
  fee("AK", "AS 45.68.010; Department of Law, Charitable Organization Registration", "https://law.alaska.gov/department/civil/consumer/charityreg.html", [flat("Registration", "40")], [flat("Renewal", "40")], "A $40 fee with the registration, which is filed each year.", "", "The page lists one $40 fee and says Alaska charges no late fees; the statute did not open, so the fee rests on the department’s page. Exempt groups file a one-time notice of exemption, with no fee stated."),
  fee("AL", "Code of Ala. § 13A-9-71(d) and (g)", "https://www.alabamaag.gov/wp-content/uploads/2026/05/File-Consumer-Alabama-Charitable-Code.pdf", [flat("Registration", "25")], [flat("Annual report", "25")], "A $25 fee with the registration and $25 with each annual report.", "", "Read in the Attorney General’s copy of the Code (the legislature’s code site did not open)."),
  noFee("AR", "Ark. Code §§ 4-28-401 to 4-28-416; Secretary of State, Charitable Registration in Arkansas", "https://www.sos.arkansas.gov/uploads/SoS_-CharitableRegistrationInArkansas.pdf", "The Secretary of State’s guide says there is no fee to register a charitable organization, and shows none for the annual financial report.", "Paid solicitors, telemarketers, and fund-raising counsel pay their own fees. The statute text was not read for this table."),
  fee(
    "CA",
    "Cal. Gov. Code §§ 12586, 12587; Attorney General, Registry of Charities and Fundraisers, Forms and Form RRF-1 (rev. 01/2024)",
    "https://oag.ca.gov/sites/all/files/agweb/pdfs/charities/charitable/rrf1_form.pdf",
    [flat("Initial registration", "50")],
    [
      tiered("Annual registration renewal", "revenue", "total revenue for the most recent full accounting period", [
        ["50000", "25", "less than $50,000", false],
        ["100000.99", "50", "between $50,000 and $100,000"],
        ["250000.99", "75", "between $100,001 and $250,000"],
        ["1000000.99", "100", "between $250,001 and $1 million"],
        ["5000000.99", "200", "between $1,000,001 and $5 million"],
        ["20000000.99", "400", "between $5,000,001 and $20 million"],
        ["100000000.99", "800", "between $20,000,001 and $100 million"],
        ["500000000.99", "1000", "between $100,000,001 and $500 million"],
        [null, "1200", "greater than $500 million"]
      ])
    ],
    "A $50 initial registration fee; the yearly renewal fee is in nine tiers by total revenue, from $25 to $1,200.",
    "Late fees of $25 a month or part of a month after the due date (the registry’s delinquency page).",
    "The form’s tiers are in whole dollars; a figure with cents between two tiers is read in the lower one. The initial fee is from the registry’s forms page (https://oag.ca.gov/charities/forms)."
  ),
  fee("CO", "C.R.S. title 6, art. 16; Secretary of State, Charities and Fundraisers Fee Schedule (revised April 30, 2024)", "https://www.coloradosos.gov/pubs/info_center/fees/charitable.html", [flat("Registration", "10")], [flat("Renewal", "10")], "A $10 fee for the registration and $10 for each renewal.", "Amendment $10; late or missing renewal $60; soliciting while not registered $300 (the fee schedule’s figures).", "The fee schedule says fees may change without notice."),
  fee("CT", "Conn. Gen. Stat. § 21a-190b", "https://www.cga.ct.gov/current/pub/chap_419d.htm", [flat("Registration", "50")], [flat("Renewal", "50")], "A nonrefundable $50 fee with each yearly registration application, the first and each renewal.", "Late fee of $25 for each month or part of a month late.", "The department’s questions page gives the same $50. An exempt organization files a one-time exemption claim at no cost."),
  fee("FL", "Fla. Stat. § 496.405(4)", "https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0400-0499/0496/Sections/0496.405.html", [FL_TIERS("Registration")], [FL_TIERS("Renewal")], "One schedule for the first registration and each renewal: seven tiers by contributions received in the last fiscal year, from $10 to $400.", "Late fee of $25 for each month or part of a month after the renewal was due.", "A parent organization filing for its chapters adds up all their contributions. Small all-volunteer charities exempt under § 496.406 file forms with no fee stated."),
  fee("IL", "225 ILCS 460; 760 ILCS 55; Attorney General, Charitable Organization registration instructions (Form CO.REG.INS, rev. 1/24)", "https://illinoisattorneygeneral.gov/Page-Attachments/CORegistrationInstructions.pdf", [], [flat("Annual report", "15")], "The instructions give a $15 filing fee for each annual report; no separate fee for the first registration was read.", "Registering after soliciting $200; re-registering after cancellation $200; $100 for each late annual report.", "The statute did not open. Some trusts with small revenue and assets may owe no report fee (not confirmed on a page opened)."),
  fee(
    "TN",
    "Tenn. Code § 48-101-506; Secretary of State, Charitable Solicitations FAQs",
    "https://sos.tn.gov/charities/faqs",
    [flat("Registration", "50")],
    [
      tiered("Renewal", "revenue", "gross revenue for the period the renewal reports", [
        ["50000", "0", "$0 to $50,000"],
        ["99999.99", "120", "$50,000.01 to $99,999.99"],
        ["249999.99", "160", "$100,000.00 to $249,999.99"],
        ["499999.99", "200", "$250,000.00 to $499,999.99"],
        [null, "240", "$500,000 and over"]
      ])
    ],
    "A $50 registration fee; the renewal fee is in five tiers by gross revenue, from $0 to $240, for renewals dated on or after July 1, 2025.",
    "Late fee of $25 for each month or part of a month late (the page’s table; its wording elsewhere says ten dollars).",
    "The $0 tier is marked on the page as the exemption for organizations under $50,000 in contributions. Read on the Secretary of State’s page in a browser; the statute was not read."
  ),
  fee(
    "VA",
    "Va. Code § 57-49(E)",
    "https://law.lis.virginia.gov/vacode/title57/chapter5/section57-49/",
    [flat("Initial registration", "100")],
    [
      tiered("Annual registration", "contributions", "gross contributions for the preceding year", [
        ["25000", "30", "do not exceed $25,000"],
        ["50000", "50", "exceed $25,000 but do not exceed $50,000"],
        ["100000", "100", "exceed $50,000 but do not exceed $100,000"],
        ["500000", "200", "exceed $100,000 but do not exceed $500,000"],
        ["1000000", "250", "exceed $500,000 but do not exceed $1 million"],
        [null, "325", "exceed $1 million"]
      ])
    ],
    "A $100 initial registration fee; the yearly fee is in six tiers by gross contributions for the preceding year, from $30 to $325.",
    "An exempt-status filing is $10. A lapsed registration refiles as new, paying both fees.",
    "An organization with a prior year of finances pays the $100 and the yearly fee on its first registration (not added here). Organizations registered through a parent have other wording in the section, not counted."
  ),
  fee("WA", "RCW 19.09.062; WAC 434-120-042", "https://app.leg.wa.gov/WAC/default.aspx?cite=434-120-042", [flat("Registration", "60")], [flat("Renewal", "40")], "A $60 fee for the first registration and $40 for each renewal.", "Late renewal $50, plus a further late fee for each year delinquent (WAC 434-120-048); re-registration $60.", "Amendments and optional registration by exempt organizations are free."),
  fee("WI", "Wis. Stat. §§ 202.041 and 202.12; Department of Financial Institutions, charitable organization fees", "https://dfi.wi.gov/Pages/BusinessServices/CharitableProfessionalOrganizations/Fees.aspx", [flat("Registration", "15")], [flat("Renewal", "54")], "A $15 fee for the first registration and $54 for each renewal, set by the department.", "Late renewal $25.", "The department sets the fees under § 202.041 and can change them. The separate annual financial report has no fee, per the department."),
  notCounted2("DC", "D.C. Code § 44-1704; Department of Licensing and Consumer Protection, charitable services fee listing", "https://dlcp.dc.gov/node/1618416", "The charitable solicitation license is $99 for a two-year term or $198 for a four-year term; no page read states the renewal fee.", "", "Not counted: the fee depends on the license term chosen, not on a money figure, and the renewal fee is not stated."),
  fee(
    "HI",
    "HRS § 467B-6.5(c) and (d); § 467B-2.1",
    "https://data.capitol.hawaii.gov/hrscurrent/Vol10_Ch0436-0474/HRS0467B/HRS_0467B-0006_0005.htm",
    [],
    [
      tiered("Annual financial report", "revenue", "total revenue for the fiscal year the report covers", [
        ["25000", "0", "less than $25,000", false],
        ["50000", "25", "at least $25,000 but less than $50,000", false],
        ["100000", "50", "at least $50,000 but less than $100,000", false],
        ["250000", "100", "at least $100,000 but less than $250,000", false],
        ["500000", "150", "at least $250,000 but less than $500,000", false],
        ["1000000", "200", "at least $500,000 but less than $1,000,000", false],
        ["2000000", "250", "at least $1,000,000 but less than $2,000,000", false],
        ["5000000", "350", "at least $2,000,000 but less than $5,000,000", false],
        [null, "600", "$5,000,000 or more"]
      ])
    ],
    "No fee is set for the registration itself in § 467B-2.1; the yearly fee comes with the annual financial report, in nine tiers by total revenue, from $0 to $600.",
    "Late fee of $20 a day, capped at $1,000; the state’s charity filing help page says late fees are waived for now under an amnesty.",
    "The fee is paid with the annual financial report, which keeps the registration in force."
  ),
  noFee("KY", "KRS 367.657; Attorney General, charity registration", "https://ag.ky.gov/Resources/Consumer-Resources/charity/Pages/registration.aspx", "The Attorney General’s page states no filing fee for a charitable organization’s registration, and lists none for the yearly filing.", "Professional solicitors and fundraising consultants pay their own fees. The statute was not read for this table."),
  fee("LA", "La. R.S. 51:1901 and following; Attorney General, Charities", "https://ag.louisiana.gov/Charities", [flat("Registration", "25")], [flat("Renewal", "25")], "A $25 yearly fee, the same for the first registration and each renewal.", "Paying online adds a card service charge.", "The fee is from the Attorney General’s page; the statute sections read set no charity fee, and the rule was not read. Louisiana registers charities that use a professional solicitor."),
  fee("KS", "K.S.A. 17-1763(e)", "https://www.ksrevisor.gov/statutes/chapters/ch17/017_017_0063.html", [flat("Registration", "25")], [flat("Yearly registration", "25")], "A $25 fee with each registration; registration expires each year and is filed again with the same fee.", "", "The statute names no separate renewal fee; the yearly filing is a new registration. Registration is with the Attorney General."),
  fee(
    "MD",
    "Md. Code, Bus. Reg. § 6-407; Secretary of State, Registering a Charity",
    "https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gbr&section=6-407&enactments=false",
    [MD_TIERS("Registration")],
    [MD_TIERS("Annual report")],
    "One yearly fee schedule, for the first registration and each annual report: six tiers by charitable contributions in the year, from $0 to $300.",
    "Late fee of $25 for each month or part of a month after the annual report was due.",
    "A charity under $25,000 that uses a professional solicitor still pays $50 (not counted here). The Secretary of State’s page counts public support, grants, and special-event revenue, not government money."
  ),
  fee("ME", "Office of Professional and Occupational Regulation, Charitable Organizations licensing; 9 M.R.S. § 5015-A", "https://www.maine.gov/pfr/professionallicensing/professions/charitable-solicitations-act/licensing/charitable-organizations", [flat("License", "20")], [flat("Renewal", "20")], "A $20 yearly license fee, the same for the first license and each renewal.", "Late fee of $50 for a license renewed after it expires.", "The fee is from the office’s page; its fee rule did not open. The statute lets the director set the fee by rule."),
  noFee("MI", "MCL 400.275(2); Attorney General, Charitable Organizations", "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-400-275", "The statute says registration of a charitable organization is without charge; the Attorney General’s page lists no fee for the first registration or the renewal.", "Charitable trust filings under the trustees act were not read for fees."),
  fee("MN", "Minn. Stat. § 309.52, subd. 2; § 309.53, subds. 2 and 8", "https://www.revisor.mn.gov/statutes/cite/309.53", [flat("Registration", "25")], [flat("Reregistration with the annual report", "25")], "A $25 registration fee and a $25 reregistration fee paid with each annual report.", "Late fee of $50 when the annual report is not filed on time.", "Registration applies once contributions pass $25,000 in a year."),
  fee("MO", "RSMo § 407.462; 15 CSR 60-3", "https://revisor.mo.gov/main/OneSection.aspx?section=407.462", [flat("Registration", "15")], [flat("Annual report", "15")], "A $15 fee for the registration and $15 with each annual report.", "Amendment $15; late annual report $10; reinstatement after expiry $35 plus the $15 registration fee (the rule).", "The rule, read on the Secretary of State’s site, gives the same $15."),
  fee("MS", "Miss. Code §§ 79-11-501 and following; Secretary of State, Charities Division portal instructions", "https://charities.sos.ms.gov/online/portal/ch/page/instructions/Portal.aspx", [flat("Registration", "50")], [flat("Renewal", "50")], "A $50 fee for the registration and $50 for each renewal.", "A notice of exemption also costs $50.", "Read on the Secretary of State’s portal instructions; the rules and the statute were not read."),
  fee(
    "NC",
    "N.C.G.S. § 131F-8; Secretary of State, Fees: Charities",
    "https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_131F/GS_131F-8.html",
    [NC_TIERS("License")],
    [NC_TIERS("Renewal")],
    "One schedule for each license application, the first and each renewal: four tiers by contributions for the last fiscal year, from $0 to $200.",
    "Late fee up to $25 a month (the Secretary of State says $25). A parent filing for affiliates pays a combined fee by the number of affiliates.",
    "The Secretary of State’s page adds that a charity under $50,000 with no paid officer, fundraiser, or solicitor needs no license; whether anyone was paid is not counted here."
  ),
  fee(
    "MA",
    "M.G.L. c. 12, § 8F",
    "https://malegislature.gov/Laws/GeneralLaws/PartI/TitleII/Chapter12/Section8F",
    [],
    [
      tiered("Annual filing", "revenue", "gross support and revenue in the fiscal year the report covers", [
        ["100000", "35", "not more than $100,000"],
        ["250000", "70", "more than $100,000 but not more than $250,000"],
        ["500000", "125", "more than $250,000 but not more than $500,000"],
        ["1000000", "250", "more than $500,000 but not more than $1,000,000"],
        ["10000000", "500", "more than $1,000,000 but not more than $10,000,000"],
        ["100000000", "1000", "more than $10,000,000 but not more than $100,000,000"],
        [null, "2000", "more than $100,000,000"]
      ])
    ],
    "The yearly filing fee is in seven tiers by gross support and revenue, from $35 to $2,000. No official page that opened stated the first registration fee.",
    "A report not filed within 30 days after notice: a civil penalty of up to $50 a day, at most $10,000 a report.",
    "The first registration fee is left out: the pages that would state it did not open."
  ),
  noFee("NV", "NRS 82A.100 and 82A.300", "https://www.leg.state.nv.us/NRS/NRS-082A.html", "The statute states no fee for the charitable solicitation registration, which is filed with the nonprofit corporation’s initial or annual list.", "The list’s own corporate fee is not a charity fee. Late filing by an organization that files no annual list: $50."),
  notCounted2("OK", "18 O.S. § 552.3; Secretary of State, Form 101 and fee page", "https://www.oscn.net/applications/oscn/DeliverDocument.asp?CiteID=66919", "The statute and the Secretary of State’s form give $15 when contributions do not exceed $10,000 and $65 otherwise; the Secretary of State’s fee page gives $15 for every charitable organization filing.", "Name or address change $25 (the statute).", "Not counted: the statute and the Secretary of State’s fee page disagree, so no fee is given until they agree."),
  fee("RI", "R.I. Gen. Laws § 5-53.1-2(d) and (e); Department of State, Register a Charitable Organization", "https://webserver.rilegislature.gov/Statutes/TITLE5/5-53.1/5-53.1-2.htm", [flat("Registration", "90")], [flat("Re-registration", "90")], "A $90 fee for filing the registration; the Department of State’s page says the same $90 is paid each year.", "", "The statute names no separate renewal amount; the yearly $90 rests on the Department of State’s page (https://www.sos.ri.gov/divisions/business-services/non-profit/register-charitable-organization)."),
  fee("SC", "S.C. Code § 33-56-30(A); Secretary of State, Charities", "https://www.scstatehouse.gov/code/t33c056.php", [flat("Registration", "50")], [flat("Yearly registration", "50")], "A $50 fee with the registration, which the Secretary of State’s page says is filed each year.", "Late annual financial report: $10 a day, up to $2,000 (§ 33-56-60(E)). The exemption filing and the annual report have no fee.", "The section does not itself say the fee is yearly; that rests on the Secretary of State’s page."),
  { code: "UT", citation: "Utah Code §§ 13-22-104 and 13-22-110 (effective May 6, 2026)", sourceUrl: "https://le.utah.gov/xcode/Title13/Chapter22/C13-22-S110_2026050620260506.html", checkedOn: CHECKED3, status: "none", initial: [], renewal: [], feeText: "No charity registration in the source read, so no registration fee.", otherFees: "", notes: "Registration is for professional fundraisers and consultants; a nonprofit corporation files its latest federal annual return each year, with no fee stated in the section." },
  notCounted2("WV", "W. Va. Code § 29-19-5; Secretary of State, Form CHR-1 (rev. October 3, 2022)", "https://sos.wv.gov/media/325/download", "The form gives $15 a year if the organization raised less than $1,000,000 and $50 if it raised more.", "Late fee of $25 for each month or part of a month late (the form).", 'Not counted: the form does not say which figure or year "raised" means, an amount of exactly $1,000,000 falls in neither tier, and the statute’s site refused every connection.'),
  fee("GA", "O.C.G.A. § 43-17-5; Ga. Comp. R. & Regs. 590-9-4-.04; Secretary of State, How-to Guide: Charities", "https://sos.ga.gov/how-to-guide/how-guide-charities", [flat("Registration", "35")], [flat("Renewal (every two years)", "20")], "A $35 fee for the first registration and $20 for each renewal. A registration lasts 24 months, so the renewal comes every two years, not yearly.", "Reinstatement $35. A renewal more than 30 days after expiry may be charged the first registration fee again (the rule).", "The renewal is every second year; the page’s sums count it as one renewal."),
  fee("ND", "N.D.C.C. ch. 50-22; Secretary of State, Charitable Organizations", "https://sos.nd.gov/business/nonprofit-services/charitable-organizations.html", [flat("Registration", "25")], [flat("Annual report", "10")], "A $25 registration fee and a $10 fee with each annual report.", "An inactive registration is reinstated with the annual report ($10) and a reregistration statement ($25).", "Read on the Secretary of State’s pages; the statute’s text could not be read from its file."),
  fee("NH", "RSA 7:28-a; N.H. Admin. R. Jus 402.04(e), 404.02(f), 404.05(c)", "https://www.gc.nh.gov/rsa/html/I/7/7-28-a.htm", [flat("Registration", "25")], [flat("Annual report", "75")], "A $25 registration fee and a $75 fee with each annual report, both nonrefundable.", "An extension request carries the $75 report fee, which then covers the report.", "The rules (https://gc.nh.gov/rules/state_agencies/jus400.html) tie the statute’s fees to the registration and the annual report."),
  fee(
    "NJ",
    "N.J.S.A. 45:17A-23(d) and 45:17A-25; N.J.A.C. 13:48-2.1(a); Division of Consumer Affairs, Charities Registration Information",
    "https://dca.njoag.gov/charities/charities-registration-information-portal/",
    [NJ_TIERS("Registration")],
    [NJ_TIERS("Annual renewal")],
    "Long-form filers pay by gross contributions in the most recently filed fiscal year: $60, $150, or $250. Short-form filers, and exempt organizations that choose to register, pay $30.",
    "Late fee of $25 when the complete filing and fee are more than 30 days late.",
    "The $30 short form turns on more than money (contributions of $25,000 or less and no paid staff or fundraisers), so it is not counted; the tiers are the long-form fees. The rule was read in its 2011 adoption notice (https://dca.njoag.gov/Adoptions/charado_022211.pdf); the division’s page gives the same amounts."
  ),
  noFee("NM", "NMSA 1978 ch. 57, art. 22; Department of Justice, Charities", "https://nmdoj.gov/get-help/charities/", "The department’s registration system says there are no fees to register, and no fee is stated for the annual report.", "A $100 penalty applies for failing to register or to file or extend the annual report on time."),
  fee(
    "NY",
    "N.Y. Executive Law §§ 172(3) and 172-b; EPTL 8-1.4(p); Attorney General, CHAR500",
    "https://www.nysenate.gov/legislation/laws/EPT/8-1.4",
    [flat("Article 7-A registration", "25")],
    [
      flat("Article 7-A annual filing", "25"),
      tiered("EPTL annual filing", "netAssets", "net worth (net assets) at the end of the year reported", [
        ["50000", "25", "less than $50,000", false],
        ["250000", "50", "$50,000 or more but less than $250,000", false],
        ["1000000", "100", "$250,000 or more but less than $1 million", false],
        ["10000000", "250", "$1 million or more but less than $10 million", false],
        ["50000000", "750", "$10 million or more but less than $50 million", false],
        [null, "1500", "$50 million or more"]
      ])
    ],
    "A $25 registration fee under Article 7-A. Each year a dual filer pays $25 under Article 7-A and an EPTL fee in six tiers by net worth, from $25 to $1,500.",
    "Re-registration after a 7-A registration ends for not filing: $150. EPTL late filing: up to $10 a day, at most $1,000, after notice.",
    "Counted as a dual filer. An organization claiming the Article 7-A or the EPTL exemption on the CHAR500 pays $0 for that part (not counted here). The year-end reading of net worth follows the form’s lines (https://ag.ny.gov/sites/default/files/regulatory-documents/CHAR500_2020_0.pdf)."
  ),
  fee(
    "OH",
    "Ohio Rev. Code § 1716.02(D); § 109.31",
    "https://codes.ohio.gov/ohio-revised-code/section-1716.02",
    [OH_SOLICIT("Registration")],
    [
      OH_SOLICIT("Yearly solicitation registration"),
      tiered("Charitable trust annual report (§ 109.31)", "assets", "total fair market value of assets at the end of the taxable year", [
        ["25000", "0", "less than $25,000", false],
        ["100000", "50", "$25,000 but less than $100,000", false],
        ["500000", "100", "$100,000 but less than $500,000", false],
        [null, "200", "$500,000 or more"]
      ])
    ],
    "The solicitation registration fee, paid with each registration, is in four tiers by contributions from people in Ohio, from $0 to $200. The yearly charitable trust report (§ 109.31) adds a fee in four tiers by year-end assets, from $0 to $200.",
    "A $200 late fee under each section, which the Attorney General may waive; an organization owing the § 109.31 late fee does not also owe the § 1716.02 one.",
    "Two separate filings; both are counted in the yearly fee. The § 109.31 report is not required of religious organizations, educational institutions, or trusts with receipts and assets each under $25,000 (https://codes.ohio.gov/ohio-revised-code/section-109.31)."
  ),
  notCounted2("OR", "ORS 128.670; OAR 137-010-0030; Department of Justice, Form CT-12 and Form RF-C", "https://secure.sos.state.or.us/oard/viewSingleRule.action?ruleVrsnRsn=10457", "No fee with the first registration. The yearly report carries a fee in seven tiers by total revenue ($20 to $400) plus a fee of 0.01% of net assets less fixed assets used in operations (none under $50,000, at most $2,000).", "Delinquency fee of $20, $50, or $100 by how late the filing is.", "Not counted: the second fee is a percentage of net assets less operating fixed assets, a figure the page does not ask for, and the rule and the form word its limits differently."),
  fee(
    "PA",
    "Solicitation of Funds for Charitable Purposes Act, 1990 Act 202, § 5(p) and (q) (10 P.S. § 162.5)",
    "https://www.palegis.us/statutes/unconsolidated/law-information/view-statute?txtType=HTM&SessYr=1990&ActNum=0202.&SessInd=0",
    [PA_TIERS("Registration")],
    [PA_TIERS("Annual registration")],
    "One annual registration fee, for the first and each later year: four tiers by contributions in the preceding fiscal year, $15, $100, $150, or $250.",
    "Late fee of $25 for each month or part of a month after the due date or extension (§ 5(q)).",
    "The statute’s wording puts exactly $100,000 in no tier (“less than $100,000” and “in excess of $100,000”), so no fee is given for that figure; the Department of State’s page reads it as $150. Short-form filers under section 7 pay $15 whatever their contributions (not counted)."
  ),
  noRegistration2("AZ", "Laws 2013, ch. 234, § 4 (repealing A.R.S. §§ 44-6552 to 44-6560)", "https://www.azleg.gov/legtext/51leg/1r/laws/0234.htm", "The registration sections were repealed in 2013."),
  noRegistration2("DE", "Division of Revenue, Fundraisers and Charitable Solicitations", "https://revenue.delaware.gov/business-tax-forms/fundraisers-and-charitable-solicitations/", "The division’s page says no state statute requires charitable solicitations to be registered."),
  noRegistration2("IA", "Iowa Code § 13C.2", "https://www.legis.iowa.gov/docs/code/2026/13C.html", "Registers professional commercial fund-raisers only."),
  noRegistration2("ID", "Idaho Code §§ 48-1201 to 48-1206 (Idaho Charitable Solicitation Act)", "https://legislature.idaho.gov/statutesrules/idstat/title48/t48ch12/", "None of the act’s sections is a registration."),
  noRegistration2("IN", "Attorney General, Charitable Fundraising", "https://www.in.gov/attorneygeneral/consumer-protection-division/charities-and-donors/charitable-fundraising/", "Professional fundraisers, consultants, and solicitors register; charities soliciting through their own people do not."),
  noRegistration2("NE", "Secretary of State, Information: Charitable Solicitors", "https://sos.nebraska.gov/licensing/information-charitable-solicitors", "The page says the law that registered charitable solicitors was repealed."),
  noRegistration2("SD", "SDCL ch. 37-30", "https://sdlegislature.gov/api/Statutes/37-30.html?all=true", "Registers paid solicitors; no section registers the charity itself."),
  noRegistration2("TX", "Attorney General, Charitable Trusts, Registration and Filings", "https://www.texasattorneygeneral.gov/divisions/charitable-trusts/registration-and-filings", "Most charities do not register; certain law enforcement, public safety, and veterans organizations do, and their fees were not read."),
  noRegistration2("VT", "9 V.S.A. § 2473", "https://legislature.vermont.gov/statutes/section/09/063/02473", "A paid fundraiser files a notice; no section has the charity register."),
  noRegistration2("WY", "Secretary of State, Business FAQs", "https://sos.wyo.gov/faqs.aspx?root=BUS", "The page says Wyoming has no state requirements for charities and fund raisers.")
];
for (const r of ROWS3) if (r.code === "IL" || r.code === "MA") r.initialNotRead = true;
var NOT_READ3 = {
  MT: "Not read: no Montana statute on charity registration was found on November 30, 2026, and the only official page that opened was a 2015 legislative staff report relying on outside sources."
};
var NP_REGISTRATION_FEES = {
  id: "charity-registration-fees",
  label: "state charity registration fees",
  checkedOn: CHECKED3,
  members: REF_US_STATES_DC,
  rows: ROWS3,
  notCovered: REF_US_STATES_DC.filter((m) => !ROWS3.some((r) => r.code === m.code)).map((m) => ({ code: m.code, kind: "not-read", reason: NOT_READ3[m.code] ?? "Not yet read from an official source for this table." })),
  // oscn.net is the Oklahoma State Courts Network, the Oklahoma Supreme Court's own site, which publishes the statutes.
  officialHosts: ["oscn.net"]
};
var isCents = (n) => Number.isSafeInteger(n) && n >= 0;
function npFeeScheduleProblem(s) {
  if (!s || typeof s !== "object") return "no schedule";
  if (s.kind === "flat") return isCents(s.fee) ? "" : "the fee is not whole cents";
  if (s.kind !== "tiered") return "unknown kind of schedule";
  if (!(s.basis in NP_FEE_BASIS_LABELS)) return "unknown figure for the tiers";
  if (typeof s.basisText !== "string" || s.basisText.trim().length < 6) return "the figure is not named in words";
  const t = Array.isArray(s.tiers) ? s.tiers : [];
  if (t.length < 2) return "fewer than two tiers";
  if (t[0].from !== 0) return "the first tier does not start at $0";
  for (let i = 0; i < t.length; i += 1) {
    const x = t[i];
    if (!isCents(x.from) || !(x.fee === null || isCents(x.fee))) return `tier ${i + 1} is not whole cents`;
    if (x.fee === null && (i === 0 || i === t.length - 1 || x.to !== x.from)) return `tier ${i + 1} gives no fee for more than one figure`;
    if (typeof x.words !== "string" || x.words.trim().length < 3) return `tier ${i + 1} has no boundary words`;
    const last = i === t.length - 1;
    if (last ? x.to !== null : !isCents(x.to) || x.to < x.from) return last ? "the last tier has a top" : `tier ${i + 1} ends before it starts`;
    if (i > 0 && x.from !== t[i - 1].to + 1) return `tier ${i + 1} does not start one cent above tier ${i}`;
  }
  return "";
}
function checkNpFeeTable(table = NP_REGISTRATION_FEES) {
  const checks = new CheckList();
  checks.addAll(refCheckTable(table));
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const badFees = [];
  const badText = [];
  for (const r of rows) {
    const parts = [...r.initial ?? [], ...r.renewal ?? []];
    if (r.status === "fee") {
      if (parts.length === 0) badFees.push(`${r.code} (marked as having fees but lists none)`);
      for (const p of parts) {
        if (typeof p?.label !== "string" || p.label.trim().length < 3) badFees.push(`${r.code} (a fee with no label)`);
        const q = npFeeScheduleProblem(p?.schedule);
        if (q) badFees.push(`${r.code} ${p?.label ?? ""} (${q})`);
      }
    } else if (["no-fee", "not-counted", "none"].includes(r.status)) {
      if (parts.length > 0) badFees.push(`${r.code} (lists a fee but is marked ${r.status})`);
    } else badFees.push(`${r.code} (unknown status)`);
    if (typeof r.feeText !== "string" || r.feeText.trim().length < 20) badText.push(`${r.code} (fee wording)`);
    if (typeof r.notes !== "string" || typeof r.otherFees !== "string") badText.push(`${r.code} (notes)`);
    if (r.status === "not-counted" && r.notes.trim().length < 20) badText.push(`${r.code} (the reason it is not counted)`);
    if (r.initialNotRead && (r.status !== "fee" || (r.initial ?? []).length > 0)) badFees.push(`${r.code} (a first registration fee marked not read must list no fee, on a row with fees)`);
  }
  checks.that("np-fee-schedules", "Every fee is whole cents, every tiered fee covers every figure from $0 up exactly once, and only a row with fees lists any", badFees.length === 0, badFees.join("; "));
  checks.that("np-fee-text", "Every row states its fees in words, and a row not counted says why", badText.length === 0, badText.join("; "));
  return checks.all;
}
function npScheduleWords(s) {
  if (s.kind === "flat") return formatUSD(s.fee);
  return `by ${s.basisText}: ${s.tiers.map((t) => t.fee === null ? `no fee stated for ${t.words}` : `${formatUSD(t.fee)} for ${t.words}`).join("; ")}`;
}
function npFilingWords(parts) {
  if (parts.length === 0) return "None in the source read";
  if (parts.length === 1) return npScheduleWords(parts[0].schedule);
  return parts.map((p) => `${p.label}: ${npScheduleWords(p.schedule)}`).join(". ");
}
function npFirstWords(r) {
  return r.initialNotRead ? "Not read on an official page that opened (not the same as no fee)" : npFilingWords(r.initial);
}
var NP_FEE_STATUS_WORDS = {
  fee: "Fees counted",
  "no-fee": "No fee",
  "not-counted": "Read, not counted",
  none: "No registration"
};

// packages/agents/src/tables/index.ts
var MEMBER_SHAPE = /^(?:[A-Za-z]{1,3}|\d{4}-[A-Za-z]{1,3})$/;
var DAY_SHAPE = /^\d{4}-\d{2}-\d{2}$/;
var SITE = "https://mathproven.com";
var STATES_HELP = /* @__PURE__ */ (() => "a state's two-letter postal code (OH, NY), or DC for the District of Columbia")();
var STATE_NOUN = /* @__PURE__ */ (() => ({ one: "state", many: "states" }))();
var NOT_ZERO = /* @__PURE__ */ (() => 'Missing means the table has no row for it, not a figure of zero or "none".')();
var sentence = /* @__PURE__ */ (() => ((s) => {
  const t = s.trim();
  return t === "" || /[.!?]$/.test(t) ? t : `${t}.`;
}))();
var joinText = /* @__PURE__ */ (() => ((parts) => parts.filter((p) => typeof p === "string" && p.trim() !== "").map(sentence).join(" ")))();
function unique(sources) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const s of sources) {
    const key = `${s.citation}|${s.sourceUrl}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ citation: s.citation, sourceUrl: s.sourceUrl, checkedOn: s.checkedOn });
  }
  return out;
}
var AS_READ_RULE = /* @__PURE__ */ (() => "The rows carry no dates of their own: each is the rule as read on the day beside its source, and the table holds no other version. A date on or after that day gets the row; a date before it gets the row with a plain note that the rule in force on that earlier date is not in the table.")();
function asReadNotes(rows, date) {
  const days2 = [...new Set(rows.map((r) => r.checkedOn))].sort();
  const later = days2.filter((d) => d > date);
  if (later.length > 0) {
    return [`The row was read on ${later.join(" and ")}, after ${date}. The table holds the rule as read that day and no earlier version, so whether it read the same on ${date} is not covered here.`];
  }
  return [`${date} is on or after the day the row was read (${days2.join(" and ")}); the row is the rule as read then. Rules change: the source address is where to read the current text.`];
}
function gapReason(gaps, code, fallback) {
  return gaps.find((g) => g.code === code)?.reason ?? fallback;
}
function asReadPick(rows, codeOf, gaps, code, date) {
  const mine = rows.filter((r) => codeOf(r) === code);
  if (mine.length === 0) return { rows: [], notCovered: gapReason(gaps, code, "Not read from an official source for this table yet."), notes: [] };
  return { rows: mine, notes: asReadNotes(mine, date) };
}
function once(f) {
  let done = false;
  let value;
  const get = () => {
    if (!done) {
      value = f();
      done = true;
    }
    return value;
  };
  return Object.assign(get, { computed: () => done });
}
var auditThresholds = /* @__PURE__ */ (() => ({
  id: "charity-audit-thresholds-by-state",
  page: "nonprofits/charity-audit-thresholds-by-state",
  section: "nonprofits",
  title: "Charity audit, review and compilation thresholds by state",
  pageTitle: "Charity Audit Thresholds by State: audit, review, and compilation figures",
  description: `The dollar figures at which a state's charitable solicitation (or charitable trust) law names audited, reviewed or compiled financial statements for a registered charity's registration or annual report, each band with its wording ("at least", "more than", "less than"), what the figures are measured on (total revenue, contributions), and the conditions in words; a state whose source names no figure says what it asks for instead. Use it when someone asks at what revenue a nonprofit needs an audit or a CPA review for its state charity registration.`,
  question: "At what revenue does Pennsylvania ask a charity for audited financial statements?",
  subject: "charity audit, review and compilation thresholds by state",
  notAdvice: "Mathproven gives figures only, not legal or tax advice. Rules change; the linked official source has the full wording. Mathproven is not affiliated with any agency whose rules are cited here.",
  memberNoun: STATE_NOUN,
  memberHelp: STATES_HELP,
  members: NP_AUDIT_THRESHOLDS.members,
  table: NP_AUDIT_THRESHOLDS,
  rows: NP_AUDIT_THRESHOLDS.rows,
  notCovered: NP_AUDIT_THRESHOLDS.notCovered,
  check: once(() => checkNpAuditThresholdTable()),
  findings: once(() => npAuditThresholdsFindings()),
  codeOf: (r) => r.code,
  sources: (r) => [{ citation: r.citation, sourceUrl: r.sourceUrl, checkedOn: r.checkedOn }],
  rowText: (r) => joinText([
    `Measured on: ${r.measure}`,
    ...r.tiers.map((t) => `${NP_STATEMENT_LEVELS[t.level].label}: ${npBandText(t)} (${t.accepts})`),
    r.hasConditions && "Has conditions (the note says which)",
    `Conditions (our summary): ${r.notes}`
  ]),
  dateRule: AS_READ_RULE,
  pick(code, date) {
    return asReadPick(this.rows, this.codeOf, this.notCovered, code, date);
  }
}))();
var RENEWAL_STATUS = /* @__PURE__ */ (() => ({ rule: "Counted", "not-counted": "Read, not counted", none: "No registration" }))();
var RENEWAL_EXT = /* @__PURE__ */ (() => ({ automatic: "Automatic", "on-request": "On request", none: "None" }))();
var extensionLine = /* @__PURE__ */ (() => ((x) => x.text.startsWith(RENEWAL_EXT[x.how]) ? x.text : `${RENEWAL_EXT[x.how]}. ${x.text}`))();
var renewalDates = /* @__PURE__ */ (() => ({
  id: "charity-registration-renewal-dates-by-state",
  page: "nonprofits/charity-registration-renewal-dates-by-state",
  section: "nonprofits",
  title: "Charity registration renewal due-date rules by state",
  pageTitle: "Charity Registration Renewal Due Dates by State, from a fiscal year end",
  description: "How each state dates the renewal of a charitable solicitation registration (or the annual report that keeps it in force): a number of months or days after the fiscal year end, a day of the Nth month after it, the registration's anniversary, or a fixed calendar date, and any extension, automatic or on request; states with no charity registration say so. Use it when someone asks when a nonprofit's charity registration renewal or annual report is due in a state.",
  question: "How is the charity registration renewal due date set in Pennsylvania?",
  subject: "charity registration renewal due dates by state",
  notAdvice: "Mathproven gives renewal rules only, not legal or tax advice. Rules change; the linked official source has the full wording. Mathproven is not affiliated with any agency whose rules are cited here.",
  memberNoun: STATE_NOUN,
  memberHelp: STATES_HELP,
  members: NP_RENEWAL_DATES.members,
  table: NP_RENEWAL_DATES,
  rows: NP_RENEWAL_DATES.rows,
  notCovered: NP_RENEWAL_DATES.notCovered,
  check: once(() => [...checkNpRenewalTable(NP_RENEWAL_DATES), npRenewalAgreesWithAuditTable(NP_RENEWAL_DATES)]),
  codeOf: (r) => r.code,
  sources: (r) => {
    const holidays = npHolidayListFor(NP_RENEWAL_DATES, r);
    return unique([r, ...holidays ? [{ citation: holidays.citation, sourceUrl: holidays.sourceUrl, checkedOn: holidays.checkedOn }] : []]);
  },
  rowText: (r) => joinText([`Status: ${RENEWAL_STATUS[r.status]}`, `Renewal rule (our words): ${r.ruleText}`, `Extension: ${extensionLine(r.extension)}`, r.notes && `Notes (our summary): ${r.notes}`]),
  dateRule: AS_READ_RULE,
  pick(code, date) {
    return asReadPick(this.rows, this.codeOf, this.notCovered, code, date);
  }
}))();
var registrationFees = /* @__PURE__ */ (() => ({
  id: "charity-registration-fees-by-state",
  page: "nonprofits/charity-registration-fees-by-state",
  section: "nonprofits",
  title: "Charity registration fees by state: first registration and renewal",
  pageTitle: "Charity Registration Fees by State: Initial and Renewal, by Revenue",
  description: "What each state charges to register a charity for charitable solicitation and to renew that registration (or file the annual report that keeps it in force): a flat fee, or a fee in tiers by a figure such as the year's revenue or contributions, with each tier's boundary as the source words it; late and amendment fees named but not counted; states with no charity registration or no fee say so. Use it when someone asks what a nonprofit pays to register or renew its charity registration in a state.",
  question: "What is the charity registration renewal fee in California for a nonprofit with $850,000 in revenue?",
  subject: "charity registration fees by state",
  notAdvice: "Mathproven gives fees only, not legal or tax advice. Fees change; the linked official source has the full schedule. Mathproven is not affiliated with any agency whose fees are cited here.",
  memberNoun: STATE_NOUN,
  memberHelp: STATES_HELP,
  members: NP_REGISTRATION_FEES.members,
  table: NP_REGISTRATION_FEES,
  rows: NP_REGISTRATION_FEES.rows,
  notCovered: NP_REGISTRATION_FEES.notCovered,
  check: once(() => checkNpFeeTable(NP_REGISTRATION_FEES)),
  codeOf: (r) => r.code,
  sources: (r) => [{ citation: r.citation, sourceUrl: r.sourceUrl, checkedOn: r.checkedOn }],
  rowText: (r) => joinText([
    `Status: ${NP_FEE_STATUS_WORDS[r.status]}`,
    r.status === "fee" && `First registration: ${npFirstWords(r)}`,
    r.status === "fee" && `Renewal: ${npFilingWords(r.renewal)}`,
    `Fees (our words): ${r.feeText}`,
    r.otherFees && `Other fees named (not counted): ${r.otherFees}`,
    r.notes && `Notes (our summary): ${r.notes}`
  ]),
  dateRule: AS_READ_RULE,
  pick(code, date) {
    return asReadPick(this.rows, this.codeOf, this.notCovered, code, date);
  }
}))();
var AGENT_TABLES = [auditThresholds, renewalDates, registrationFees];
function tablePageUrl(t, ref) {
  return `${SITE}/${t.page}/${ref ? `?ref=${encodeURIComponent(ref)}` : ""}`;
}
function resolveMember(t, raw, date) {
  const text = raw.trim();
  if (!MEMBER_SHAPE.test(text)) throw new AgentInputError(`The member must be a member's code: ${t.memberHelp}. It is never an amount or a name.`);
  if (t.resolve) return t.resolve(text, date);
  const code = text.toUpperCase();
  const found = t.members.find((m) => m.code === code);
  if (!found) throw new AgentInputError(`That code is not one of this table's ${t.members.length} ${t.memberNoun.many}. Give ${t.memberHelp}.`);
  return found;
}
function checkDay(raw) {
  const text = raw.trim();
  if (!DAY_SHAPE.test(text) || !refIsDay(text) || text < "1900-01-01" || text > "2200-12-31") throw new AgentInputError("The date must be a real day written YYYY-MM-DD, such as 2026-08-15.");
  return text;
}
function withoutFigures(checks) {
  return checks.map((c) => ({ id: c.id, label: c.label, passed: c.passed, severity: c.severity }));
}
function failedLines(checks) {
  return failures(checks).map((c) => c.label).join("; ");
}
function readTable(t, memberRaw, dateRaw, dateGiven = true) {
  const date = checkDay(dateRaw);
  const member = resolveMember(t, memberRaw, date);
  const checks = t.check();
  const verified = passedAll(checks);
  const pick = t.pick(member.code, date, dateGiven);
  const who2 = `${member.name} (${member.code})`;
  const notes = [...pick.notes, ...t.tableNotes ?? []];
  if (!verified) {
    return {
      table: t.id,
      title: t.title,
      page: tablePageUrl(t),
      member,
      date,
      rows: [],
      notCovered: null,
      notes: [],
      checks: withoutFigures(checks),
      verified,
      summary: `${t.title}: the table's own certificate failed (${failedLines(checks)}), so no row is given for ${who2}.`
    };
  }
  const rows = pick.rows.map((r) => ({ text: t.rowText(r), sources: unique(t.sources(r)) }));
  const notCovered = rows.length === 0 ? pick.notCovered ?? "Not covered by this table." : null;
  const summary = notCovered === null ? `${who2}, for ${date}: ${rows.length === 1 ? "its row" : `its ${rows.length} rows`} in the table, with the citation, source address and day read of each.` : `${who2} is not covered by this table for ${date}. ${sentence(notCovered)} ${NOT_ZERO}`;
  return { table: t.id, title: t.title, page: tablePageUrl(t), member, date, rows, notCovered, notes, checks, verified, summary };
}
for (const t of AGENT_TABLES) {
  t.check();
  t.findings?.();
}

// packages/agents/src/tables/entries.ts
function dayOf(now) {
  return now.toISOString().slice(0, 10);
}
function lookupEntryName(t) {
  return t.id.replace(/-/g, "_");
}
function memberInput(t) {
  return { name: "member", kind: "text", label: t.memberNoun.one.replace(/^./, (c) => c.toUpperCase()), description: `The ${t.memberNoun.one} to read, by its code: ${t.memberHelp}.`, required: true };
}
function dateInput(t) {
  return { name: "date", kind: "date", label: "Date", description: `Optional. The day the answer is for, written YYYY-MM-DD; without it, the run's own day. ${t.dateRule}`, required: false };
}
var ANSWER_LINE = "Each row comes with its citation, official source address and the day it was read; a member with no row is answered as not covered, with the reason, never as a zero.";
var EXAMPLES = {
  "charity-audit-thresholds-by-state": [
    {
      label: "The page's worked example: Pennsylvania's three bands",
      args: { member: "PA", date: "2026-11-25" },
      verified: true,
      contains: ["at least $100,000 and less than $250,000", "at least $250,000 and less than $750,000", "at least $750,000", "https://"]
    },
    { label: "Alabama is not covered: its source names no figure", args: { member: "AL" }, verified: true, contains: ["not covered", "names no audited, reviewed, or compiled statement"] }
  ],
  "charity-registration-fees-by-state": [
    { label: "California's fees, from the page's worked example", args: { member: "CA", date: "2026-12-01" }, verified: true, contains: ["Status: Fees counted", "First registration: $50.00", "$100.00 for between $250,001 and $1 million", "https://"] },
    { label: "Michigan registers charities with no fee", args: { member: "MI", date: "2026-12-01" }, verified: true, contains: ["Status: No fee"] },
    { label: "Montana is not covered: not read", args: { member: "MT", date: "2026-12-01" }, verified: true, contains: ["not covered"] }
  ],
  "charity-registration-renewal-dates-by-state": [
    { label: "Pennsylvania's rule, from the page's worked example", args: { member: "PA", date: "2026-11-25" }, verified: true, contains: ["Status: Counted", "Renewal rule (our words):", "Extension:"] },
    { label: "Georgia is not covered: not read for this table", args: { member: "GA" }, verified: true, contains: ["not covered"] }
  ],
  "fuel-tax-rates-third-quarter-2026": [
    {
      label: "The page's worked example: New York's diesel rate for a day in the quarter",
      args: { member: "NY", date: "2026-08-15" },
      verified: true,
      contains: ["$0.3805", "New York State Department of Taxation and Finance, IFTA-105", "2026-10-14"]
    },
    { label: "Kentucky: the surcharge is kept apart from the base rate", args: { member: "ky", date: "2026-07-01" }, verified: true, contains: ["$0.2200", "diesel $0.1050"] },
    { label: "Oregon is not covered: the quarter's tables print no diesel rate for it", args: { member: "OR", date: "2026-09-30" }, verified: true, contains: ["not covered", "no diesel rate for Oregon"] },
    { label: "A date outside the quarter is not covered, and says which quarter the table holds", args: { member: "NY", date: "2026-11-25" }, verified: true, contains: ["not covered", "July 1, 2026 to September 30, 2026"] }
  ],
  "capital-gains-rate-thresholds": [
    {
      label: "The page's worked example: 2027, single",
      args: { member: "S", date: "2027-03-01" },
      verified: true,
      contains: ["$51,050.00", "$563,200.00", "$200,000.00", "Rev. Proc. 2026-35"]
    },
    { label: "A tax year and status together", args: { member: "2026-MFJ" }, verified: true, contains: ["$98,900.00", "$613,700.00", "$250,000.00"] },
    { label: "Tax year 2028 is not covered", args: { member: "MFJ", date: "2028-06-01" }, verified: true, contains: ["not covered", "tax years 2025, 2026 and 2027 only"] }
  ],
  "uncashed-check-dormancy-periods": [
    {
      label: "The page's worked example: North Carolina, vendor and payroll checks",
      args: { member: "NC", date: "2026-10-19" },
      verified: true,
      contains: ["Vendor check: 5 years", "Payroll check: 1 year", "N.C. Gen. Stat."]
    },
    { label: "A date before the row was read: the earlier rule is not covered", args: { member: "NC", date: "2020-01-01" }, verified: true, contains: ["not covered here", "Vendor check: 5 years"] }
  ],
  "unclaimed-property-notice-windows": [
    {
      label: "The page's worked example: Delaware's 120 to 60 days before the report",
      args: { member: "DE", date: "2026-12-01" },
      verified: true,
      contains: ["Not more than 120 days, at least 60 days before"]
    },
    { label: "New York's window, from the same example", args: { member: "NY", date: "2026-12-01" }, verified: true, contains: ["At least 90 days before"] },
    { label: "Maine is not covered", args: { member: "ME" }, verified: true, contains: ["not covered"] }
  ],
  "prompt-payment-deadlines": [
    {
      label: "The page's worked example: Ohio, a contractor pays a subcontractor",
      args: { member: "OH", date: "2026-03-02" },
      verified: true,
      contains: ["Contractor pays a subcontractor: 10 days after", "18.00% per year", "Ohio Rev. Code § 4113.61(A)(1)"]
    },
    { label: "New Hampshire is not covered", args: { member: "NH" }, verified: true, contains: ["not covered"] }
  ],
  "retainage-limits": [
    { label: "The page's worked example: California, public jobs", args: { member: "CA" }, verified: true, contains: ["Public jobs: general rate 5.00%", "Cal. Pub. Contract Code § 7201(b)", "Rate has conditions"] },
    { label: "Texas is not covered: not checked yet", args: { member: "TX" }, verified: true, contains: ["not covered", "missing does not mean no limit"] }
  ],
  "economic-nexus-thresholds": [
    { label: `The page's worked example: Kansas reads "in excess of" $100,000`, args: { member: "KS" }, verified: true, contains: ["More than $100,000.00", "Sales test only"] },
    { label: 'Rhode Island reads "equal to or exceeding" $100,000', args: { member: "RI" }, verified: true, contains: ["$100,000.00 or more", "200 or more", "Either test"] },
    { label: "A date before the row was read: the earlier rule is not covered", args: { member: "WA", date: "2019-01-01" }, verified: true, contains: ["not covered here", "no longer applies from 2019-03-14"] }
  ],
  "surplus-lines-tax-rates": [
    { label: "The page's worked example: Oregon's 2% tax and 0.3% second charge", args: { member: "OR" }, verified: true, contains: ["Surplus lines premium tax rate: 2%", "Second charge: 0.3% (State Fire Marshal tax)"] },
    { label: "A date before the row was read: the earlier rule is not covered", args: { member: "OR", date: "2025-01-01" }, verified: true, contains: ["not covered here"] }
  ],
  "surplus-lines-stamping-fees": [
    { label: "The page's worked example: New York, a policy effective December 15, 2026", args: { member: "NY", date: "2026-12-15" }, verified: true, contains: ["0.15%", "2023-01-01 to 2026-12-31"] },
    { label: "The page's worked example: New York, a policy effective January 15, 2027", args: { member: "NY", date: "2027-01-15" }, verified: true, contains: ["0.17%", "2027-01-01 on"] },
    { label: "Michigan is not covered: not read", args: { member: "MI", date: "2026-12-15" }, verified: true, contains: ["not covered"] },
    { label: "A policy date before every window the table holds is not covered", args: { member: "NY", date: "2022-06-01" }, verified: true, contains: ["not covered", "a fee for that date was not read"] }
  ],
  "surplus-lines-tax-filing-due-dates": [
    { label: "The page's worked example: Florida, counting from December 1, 2026", args: { member: "FL", date: "2026-12-01" }, verified: true, contains: ["How often: Quarterly", "the next due date is 2027-02-14, a Sunday, for business of October to December 2026", "https://"] },
    { label: "Nebraska, due the day counted from", args: { member: "NE", date: "2026-12-01" }, verified: true, contains: ["the next due date is 2026-12-01"] },
    { label: "Tennessee is not covered: not read", args: { member: "TN", date: "2026-12-01" }, verified: true, contains: ["not covered"] },
    { label: "A date before the row was read gets the rule, with no next due date counted", args: { member: "NE", date: "2026-01-01" }, verified: true, contains: ["not covered here"] }
  ],
  "trust-record-retention-by-state": [
    { label: "The page's worked example: Pennsylvania, five years", args: { member: "PA" }, verified: true, contains: ["5 years", "whichever is later"] },
    { label: "A date before the row was read: the earlier rule is not covered", args: { member: "PA", date: "2024-06-30" }, verified: true, contains: ["not covered here"] }
  ],
  "rent-late-fee-limits": [
    { label: "The page's worked example: North Carolina takes the greater of two figures", args: { member: "NC", date: "2026-11-01" }, verified: true, contains: ["the greater of $15.00 or 5% of the rent", "Day 5 after the due date"] },
    { label: "The page's worked example: New York takes the lesser", args: { member: "NY", date: "2026-11-01" }, verified: true, contains: ["the lesser of $50.00 or 5% of the rent", "Day 6 after the due date"] },
    { label: "Alabama is not covered", args: { member: "AL" }, verified: true, contains: ["not covered"] }
  ],
  "security-deposit-rules": [
    { label: "The page's worked example: Florida's 15 and 30 days", args: { member: "FL", date: "2025-06-30" }, verified: true, contains: ["Return period: 15 days", "Return period: 30 days"] },
    { label: "California is not covered: its sources have not been read", args: { member: "CA" }, verified: true, contains: ["not covered", "missing does not mean no rule"] }
  ]
};
function cellsOf(rows) {
  return rows.map((r) => [...r]);
}
function entryFor(t) {
  return {
    name: lookupEntryName(t),
    page: t.page,
    section: t.section,
    kind: "lookup",
    title: t.title,
    description: `${t.description} ${ANSWER_LINE}`,
    question: t.question,
    subject: t.subject,
    inputs: [memberInput(t), dateInput(t)],
    limits: "free",
    notAdvice: t.notAdvice,
    run({ values, now }) {
      const member = typeof values.member === "string" ? values.member : "";
      const given = typeof values.date === "string";
      const a = readTable(t, member, given ? values.date : dayOf(now), given);
      const who2 = `${a.member.name} (${a.member.code})`;
      const tables = [];
      if (a.notCovered !== null) {
        tables.push({ name: "Not covered", rows: cellsOf([["Member", "Date", "Reason"], [who2, a.date, a.notCovered]]) });
      } else if (a.rows.length > 0) {
        tables.push({ name: "Rows", rows: cellsOf([["Member", "Row", "Citation", "Source address", "Read on"], ...a.rows.map((r) => [who2, r.text, r.sources[0]?.citation ?? "", r.sources[0]?.sourceUrl ?? "", r.sources[0]?.checkedOn ?? ""])]) });
        const more = a.rows.flatMap((r) => r.sources.slice(1).map((s) => [who2, s.citation, s.sourceUrl, s.checkedOn]));
        if (more.length > 0) tables.push({ name: "Further sources", rows: cellsOf([["Member", "Citation", "Source address", "Read on"], ...more]) });
      }
      return { summary: [a.summary, ...a.notes].join(" "), tables, checks: a.checks };
    },
    examples: EXAMPLES[t.id] ?? []
  };
}
function lookupEntries() {
  return AGENT_TABLES.map(entryFor);
}

// mp-entry:mp-entry:main
var pool = [...NONPROFITS, ...lookupEntries()];
var names = ["donor_retention_rate", "year_end_giving_statements", "gift_acknowledgment_checklist", "donor_deduplication", "donor_upgrades_downgrades", "donation_gift_log_template", "giving_by_fund_and_month", "lybunt_sybunt_report", "quid_pro_quo_payment_split", "charity_audit_thresholds_by_state", "charity_registration_renewal_dates_by_state", "charity_registration_fees_by_state"];
var entries = names.map((name) => pool.find((e) => e.name === name)).filter((e) => e !== void 0);
runCliProcess({ entries, ref: "marketplace-claude-plugin", version: "0.1.8", keyHelp: "A Mathproven key, when there is one: --key <key>. It is checked here, against Mathproven's public key, and never sent anywhere." });
