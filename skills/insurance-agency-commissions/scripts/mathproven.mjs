// Mathproven agent tools 0.1.12. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  DILIGENT_SEARCH,
  checkDsTable,
  dsExportWords,
  dsFindings,
  dsRuleWords
} from "./lib/surplusLinesDiligentSearch.mjs";
import {
  AgentInputError,
  INSURANCE_COMMISSIONS,
  beginColumnLog,
  checkValue,
  isVerified,
  present,
  readXlsx,
  takeColumnLog,
  writeXlsx
} from "./lib/insurance-commissions.mjs";
import {
  STAMPING_FEE_TABLE,
  sfCheckTable,
  sfFeeText,
  sfRowOn,
  sfRowSources,
  sfRowsFor,
  sfWindowText
} from "./lib/surplusLinesStampingFees.mjs";
import {
  SURPLUS_LINES_TAX_TABLE,
  slCheckTable,
  slPercentText,
  slRowOn,
  slRowSources,
  surplusLinesTaxFindings
} from "./lib/surplusLinesTax.mjs";
import {
  REF_US_STATES_DC,
  civilDayNumber,
  civilFromDayNumber,
  daysInMonth,
  formatCivilDate,
  parseCivilDate,
  refCheckTable,
  refIsDay,
  refMemberName,
  weekdayName
} from "./lib/sourced.mjs";
import {
  parseCsv,
  pmNormalizeHeader,
  toCsv
} from "./lib/missingCommissions.mjs";
import {
  CheckList,
  certificateText,
  certify,
  failures,
  formatUSD,
  passedAll
} from "./lib/money.mjs";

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
  const ext = extname(path).toLowerCase();
  const name = basename(path);
  if (ext === ".csv" || ext === ".txt" || ext === ".tsv") return fromCsvText(readFileSync(path, "utf8"), name);
  if (ext === ".xlsx") {
    let sheets;
    const workbook = new Uint8Array(readFileSync(path));
    try {
      sheets = readXlsx(workbook);
    } catch (err) {
      throw new AgentInputError(`"${name}" could not be read as an .xlsx workbook (${err instanceof Error ? err.message : "unreadable"}).`);
    }
    return { name, sheets, rows: firstFilled(sheets), workbook };
  }
  if (ext === ".xls") throw new AgentInputError(`"${name}" is an old .xls workbook. Save it as .xlsx or .csv first.`);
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
    if (!wanted.some((ext) => saveTo.toLowerCase().endsWith(ext))) return refused(entry, `"saveTo" must end ${wanted.join(" or ")}: "${saveTo}".`, note);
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
      const own = result.file !== void 0 && (entry.fileExtensions ?? []).some((ext) => saveTo.toLowerCase().endsWith(ext.toLowerCase()));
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

// packages/core/src/insurance/surplusLinesDueDates.ts
var SL_PERIOD_MONTHS = { month: 1, quarter: 3, half: 6, year: 12 };
var CHECKED = "2026-11-28";
var CHECKED_2 = "2026-12-15";
function row(code, citation, sourceUrl, frequency, schedule, ruleText, zero, zeroText, weekendText, alsoText, notes) {
  return { code, citation, sourceUrl, checkedOn: CHECKED, status: "counted", frequency, schedule, ruleText, zero, zeroText, weekendText, alsoText, notes };
}
var ROWS = [
  row("AK", "Alaska Division of Insurance, Surplus Lines Brokers Quarterly Report, form 08-209 (Rev. 10/13/16) (AS 21.34.170, 21.34.180)", "https://www.commerce.alaska.gov/web/portals/11/pub/SurplusLines/08-209.pdf", "quarterly", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "business of October to December" }, { "month": 6, "day": 1, "covers": "business of January to March" }, { "month": 9, "day": 1, "covers": "business of April to June" }, { "month": 12, "day": 1, "covers": "business of July to September" }] }, "The quarterly report, premium tax and filing fee are due on the first day of the third month after each " +
    "quarter ends (June 1, September 1, December 1, March 1).", "not-required", "The form says not to file it when no business was written.", "A due date on a weekend or holiday moves to the next business day.", "", "Filed by the surplus lines broker firm; payment by ACH, on time when it reaches the state's bank. The " +
    "form is a 2016 revision and filings have been made through OPTins since 2018; no newer official list " +
    "of dates was found. The statute and the division's surplus lines page were not read for this table. " +
    "The 1% filing fee is a separate fee paid on the same dates."),
  row("AL", "Alabama Department of Insurance, Bulletin 2025-06 (Ala. Code § 27-10-31), effective January 1, 2026", "https://aldoi.gov/pdf/legal/Bulletin%202025-06.pdf", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "business of the preceding calendar year (January to December)" }] }, "The broker's annual policy listing and the tax are due by March 1 for the prior calendar year.", "not-required", "The department's broker FAQ says that from January 1, 2025 no zero annual tax statement (ID-15) is needed " +
    "when no business was done in the prior year.", "", "Quarterly policy reports, with an optional quarterly tax payment through SLIP+, are due May 30, August " +
    "30, November 30 and January 30; only the March 1 payment is set by statute.", "Filed by the individual licensed surplus line broker, not the agency. From January 1, 2026 policies " +
    "effective on or after that date are reported and paid in SLIP+ for States (run by the Florida Surplus " +
    "Lines Service Office) under the department's bulletin; older policies stay on the legacy platform. The " +
    "Alabama Code section itself was not read for this table. The department's surplus line broker questions " +
    "page gives the same March 1 annual date."),
  { ...row("AR", "Arkansas Insurance Department, Bulletin No. 9-2026 (August 5, 2026), Adoption of SLIP+ for Reporting " +
    "and Payment of Surplus Lines Taxes (Ark. Code Ann. § 23-65-315(a))", "https://portal.insurance.arkansas.gov/LegalPubsPublic/Documents/Bulletins/Bulletin_9-2026.pdf", "quarterly", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "business of October to December (prior year)" }, { "month": 5, "day": 30, "covers": "business of January to March" }, { "month": 8, "day": 29, "covers": "business of April to June" }, { "month": 11, "day": 29, "covers": "business of July to September" }] }, "The premium tax is due within 60 days after each calendar quarter; the department's 2027 schedule puts " +
    "the dates at May 30, August 29, November 29 and March 1, each for the quarter just ended.", "not-stated", "", "", "", "From January 1, 2027, policies and endorsements effective on or after that day are reported and paid " +
    "through SLIP+ for States, invoiced on the first business day after each quarter, with a 0.175% transaction " +
    "fee; earlier business stays on the old platform. The 60-day rule is the statute's, which the bulletin " +
    "cites; the dates here are the bulletin's own 2027 schedule. The first March 1 (2027, for business of " +
    "October to December 2026, still filed on the old platform) rests on the 60-day rule, which gives the " +
    "same day. Sixty days after December 31 is March 1, except in a leap year, when it is February 29 (the " +
    "next one is 2028, for business of October to December 2027): the schedule says March 1. The statute " +
    "itself was not opened for this table."), checkedOn: CHECKED_2 },
  row("AZ", "Ariz. Rev. Stat. § 20-415(B) (with § 20-416(A))", "https://www.azleg.gov/ars/20/00415.htm", "semiannual", { "kind": "dates", "dates": [{ "month": 2, "day": 15, "covers": "business of July to December of the preceding year" }, { "month": 8, "day": 15, "covers": "business of January to June" }] }, "For Arizona single-state risks the broker files a statement twice a year, by February 15 for July to December and by August 15 for January to June, and pays the tax by the same date.", "not-stated", "", "", "", "§ 20-416(A) ties the tax remittance to the § 20-415 statement due date. § 20-415(C)-(D) set quarterly statements to the clearinghouse (February 15, May 15, August 15, November 15) for multistate transactions occurring on or before December 31, 2014 only; that is historical. A broker whose license ends files and pays within 30 days (§ 20-416(D)). Also read § 20-416."),
  row("CA", "Cal. Ins. Code §§ 1775.1, 1775.5; CDTFA Tax Guide for Insurance Tax; California Department of Insurance, Surplus Line Tax Calendar (FS-006)", "https://www.cdtfa.ca.gov/taxes-and-fees/tax-on-insurers/getting-started.htm", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "annual return and payment for the preceding calendar year" }] }, "Every surplus line broker files the annual return and pays by March 1 for the prior year.", "required", "For monthly payers, a zero voucher is still required for a month with no tax due (CDI calendar). A separate " +
    "zero-premium annual return form exists per CDI notices (not read).", "", "A broker whose tax for the year before was $20,000 or more also pays monthly: each month's business " +
    "is due on the 1st of the third month after it (January's by April 1).", "Two official sources read: the CDTFA guide (annual March 1) and the Department of Insurance's surplus " +
    "line tax calendar for the monthly schedule. The statute text was not read for this table. Paid to the " +
    "California Department of Insurance (checks payable to the State Controller). The stamping fee is separate."),
  row("CT", "Conn. Gen. Stat. § 38a-743(c)", "https://www.cga.ct.gov/current/pub/chap_701d.htm#sec_38a-743", "quarterly", { "kind": "dates", "dates": [{ "month": 2, "day": 15, "covers": "October 1 to December 31 of the preceding year" }, { "month": 5, "day": 15, "covers": "January 1 to March 31" }, { "month": 8, "day": 15, "covers": "April 1 to June 30" }, { "month": 11, "day": 15, "covers": "July 1 to September 30" }] }, "For nonadmitted insurance placed from July 1, 2011 (Connecticut home state), the broker pays the tax " +
    "and files the return quarterly by the 15th of the second month after each quarter.", "not-required", "The Insurance Department's FAQ says $0 filings are not required.", "", "", "§ 38a-743(a) (older policies) used the 1st of the month (May 1, August 1, November 1, February 1); subsection " +
    "(c) with the 15th applies to policies procured, continued or renewed on or after July 1, 2011. Late " +
    "payment: 10% penalty plus 1% interest a month (subsection (d)). The CID FAQ lists the same four dates " +
    "for the SL-9 return."),
  row("DC", "D.C. Code § 31-2502.40(a)", "https://code.dccouncil.gov/us/dc/council/code/sections/31-2502.40", "semiannual", { "kind": "dates", "dates": [{ "month": 2, "day": 1, "covers": "six months ending December 31" }, { "month": 8, "day": 1, "covers": "six months ending June 30" }] }, "The licensed surplus lines producer pays the 2% tax twice a year, on February 1 for July to December and on August 1 for January to June.", "not-stated", "", "", "A sworn affidavit of the prior month's transactions is filed with the Department by the 10th of each month.", "Paid through the Commissioner (to the Collector of Taxes, an office since abolished per the editor's note). Failure to pay or to file the monthly affidavit can lead to license revocation (subsection (b))."),
  row("DE", "18 Del. C. §§ 1924(a), 1925(e)", "https://delcode.delaware.gov/title18/c019/sc02/index.html", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "business of the preceding calendar year" }] }, "The broker files a verified annual statement and pays the premium tax by March 1 for the prior calendar year, unless the Commissioner orders more frequent reporting and payment.", "not-stated", "", "", "", "The Commissioner may require more frequent reporting and payment; no such order was checked. An insured who independently procures coverage files its own report and pays by March 1 (§ 1926) - a separate filing. Late filing or payment is fined per day (§ 1927)."),
  row("FL", "Fla. Stat. §§ 626.932(2)(a), 626.931(1)", "https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0600-0699/0626/Sections/0626.931.html", "quarterly", { "kind": "days", "period": "quarter", "days": 45 }, "The surplus lines agent files a quarterly affidavit with the Florida Surplus Lines Service Office within 45 days after each calendar quarter and pays that quarter's tax at the same time.", "not-stated", "", "", "", "Paid to the Florida Surplus Lines Service Office, which forwards it to the Department of Financial Services within 10 days. The service fee (§ 626.9325) is also due within 45 days after each quarter but is a separate charge. Also read § 626.932."),
  row("GA", "Georgia Office of Commissioner of Insurance and Safety Fire, Non-Admitted Insurance Premium Tax FAQs (citing O.C.G.A. §§ 33-40-5, 33-5-29)", "https://oci.georgia.gov/regulatory-filings/premium-tax/non-admitted-insurance/non-admitted-insurance-premium-tax-faqs", "quarterly", { "kind": "dates", "dates": [{ "month": 1, "day": 15, "covers": "business of October to December" }, { "month": 4, "day": 15, "covers": "business of January to March" }, { "month": 7, "day": 15, "covers": "business of April to June" }, { "month": 10, "day": 15, "covers": "business of July to September" }] }, "Brokers file and pay quarterly, by the 15th of the month after each calendar quarter ends (January, " +
    "April, July, October). Payment is electronic; filings are invoiced through SLIP after each quarter closes.", "not-required", "The department asks brokers to file only when there is business to report; paper zero affidavits are " +
    "not to be sent, and SLIP does not require zero filings.", "", "", "Department FAQ page; the statute text itself was not opened. The page says SLIP invoices non-admitted " +
    "filers starting the day after each quarter ends. The page lists the four months without naming the quarter " +
    "each covers; each is read here as the calendar quarter that ended the month before."),
  row("HI", "Hawaii Insurance Division, Hawaii Surplus Lines Tax FAQs (rev. 7/26/23), question 7 (HRS § 431:8-315)", "https://cca.hawaii.gov/wp-content/uploads/2026/02/HI-SL-Tax-FAQs-Rev-7-26-23.pdf", "quarterly", { "kind": "period", "period": "quarter", "months": 2, "day": 15 }, "Quarterly tax statement and payment, due on the 15th of the second month after each calendar quarter: May 15, August 15, November 15 and February 15. A policy falls in the quarter of its effective date (the later of bound date or coverage start).", "not-required", "No statement is needed for a quarter in which no surplus lines business was transacted.", "", "", "Filed through OPTins with forms 104, 104A, 104B and 104C; payment is electronic only. Also covers individuals who independently procure with Hawaii as home state (HRS § 431:8-205). The FAQ PDF is linked from the Insurance Division's surplus lines tax page. Filings missing return-premium support are treated as incomplete and late."),
  row("IA", "Iowa Admin. Code r. 191—21.3(2), (3) (under Iowa Code § 515I.5(6))", "https://www.legis.iowa.gov/docs/iac/chapter/02-18-2026.191.21.rtf", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "policies issued during the preceding calendar year" }] }, "Once a year, by March 1, the producer files the premium tax information and a sworn report electronically with the Insurance Division for policies issued in the prior calendar year and pays the tax due on them.", "not-required", "No report is needed if no business was issued in the prior calendar year.", "", "", "Iowa Code § 515I.5(6) leaves timing to the commissioner's rule; the rule (chapter 21 as published 2/18/2026, ARC 7737C) sets March 1. Independently procured insurance (§ 515I.10) is a separate filing by the insured, on a schedule set by rule."),
  row("ID", "Idaho Code § 41-1229(1)", "https://legislature.idaho.gov/statutesrules/idstat/Title41/T41CH12/SECT41-1229/", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "business of the preceding calendar year" }] }, "Each broker pays the tax to the director once a year, by March 1, on the prior calendar year's business as shown on the broker's annual statement.", "not-stated", "", "", "", "Statute read on the legislature's site. The broker's annual statement, which the tax is measured by, is referred to in the same subsection. The stamping office (Surplus Line Association of Idaho) pages were not read for this."),
  row("IL", "Surplus Line Association of Illinois, Calculating & Remitting SL Taxes: Due Dates; Mid Year and Year End Tax Statements (215 ILCS 5/445; § 412)", "https://www.slai.org/docs/surplus-line-filing-taxes/remitting-taxes-due-dates/", "semiannual", { "kind": "dates", "dates": [{ "month": 2, "day": 1, "covers": "policies and endorsements filed with the Association July to December" }, { "month": 8, "day": 1, "covers": "policies and endorsements filed with the Association January to June" }] }, "Twice a year: the statement and tax for business filed January to June are due August 1, and for July " +
    "to December by February 1. The Association mails preprinted statements; the check goes to the Department " +
    "of Insurance with the statement.", "required", "A statement must be returned even with no activity and no tax due.", "", "The Fire Marshal tax statement for the calendar year is due with the year-end statement on February 1.", "The Association is the stamping office 215 ILCS 5/445 names, and the dates are read on its page. The " +
    "statute and the Department of Insurance's rule (50 Ill. Adm. Code 2701) could not be read for this table, " +
    "so their own wording was not read. Section 412 deems a return received on the mailing date (postmark), " +
    "per the SLAI page."),
  row("KS", "Kan. Stat. Ann. § 40-246c(a)", "https://www.ksrevisor.gov/statutes/chapters/ch40/040_002_0046c.html", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "premiums of the preceding calendar year" }] }, "Once a year, on March 1, the licensed agent pays the tax on the prior calendar year's gross premiums less returns, with the statement and policy reporting form filed online.", "required", "Department instructions (rev. 12/2025) ask an agent with no business in the prior year to complete an online attestation form instead of the statement.", "Department instructions say that in 2026 March 1 fell on a Sunday, so the due date moved to March 2.", "", "Statute read on the Revisor's site; filing details from the Kansas Insurance Department's instructions, rev. 12/2025), which cover all agents who held a Kansas surplus lines license in the prior year. Penalty up to double the tax for late filing or payment (§ 40-246c(c))."),
  row("KY", "Ky. Rev. Stat. § 304.10-180(1)", "https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=48240", "quarterly", { "kind": "days", "period": "quarter", "days": 30 }, "The broker remits the 3% surplus lines tax to the commissioner within 30 days after each calendar quarter ends, measured by the quarterly statement filed under KRS 304.10-170.", "not-stated", "", "", "", "This covers only the 3% surplus lines tax to the Department of Insurance. The broker also owes the premium surcharge (to the Department of Revenue, KRS 136.392) and the local government premium tax (to the city/county, KRS 91A.080), on their own schedules, not covered here. Statute effective July 14, 2018."),
  row("LA", "La. R.S. 22:439(A)(2), (3); LDI Form 1265", "https://legis.la.gov/Legis/Law.aspx?d=507056", "quarterly", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "business of October to December" }, { "month": 6, "day": 1, "covers": "business of January to March" }, { "month": 9, "day": 1, "covers": "business of April to June" }, { "month": 12, "day": 1, "covers": "business of July to September" }] }, "Each broker files a tax report and pays the tax four times a year, on March 1, June 1, September 1 and " +
    "December 1, each for the prior calendar quarter. New and renewal policies go in the quarter of their " +
    "effective date; other transactions in the quarter of the invoice.", "not-required", "No quarterly report is required for a quarter with no premium, but the March 1 report must be filed " +
    "in any case to certify the year's business or that there was none.", "", "The March 1 report also certifies all of the prior calendar year's surplus lines business (or none). " +
    "An insured who places coverage directly reports and pays the tax within 30 days of the transaction (§ " +
    "22:439(B)(2)); that is not the broker's filing.", "Statute shows Acts 2025, No. 79, eff. July 1, 2026 as the latest amendment. The quarter for each date " +
    "is from LDI Form 1265, which quotes the statute's 'prior calendar quarter' wording. LDI Bulletin 2026-03 " +
    "(March 3, 2026): from July 1, 2026, policies effective on or after that date are reported and taxes " +
    "paid through SLIP+ for States (FSLSO), with a 0.175% transaction fee; it does not change the due dates."),
  row("MA", "Mass. Gen. Laws ch. 175, § 168(d)(2)", "https://malegislature.gov/Laws/GeneralLaws/PartI/TitleXXII/Chapter175/Section168", "annual", { "kind": "dates", "dates": [{ "month": 1, "day": 31, "covers": "business of the preceding calendar year (year ending December 31)" }] }, "The special insurance broker files a sworn statement of the prior calendar year's gross premiums and return premiums by January 31 each year and pays the 4% amount when filing.", "not-stated", "", "", "Per policy: affidavit filed with the commissioner for each placement with an unauthorized insurer for a Massachusetts home-state insured, within 20 days of the procurement of the policy.", "The statute says 'special insurance broker' and calls the charge a fee. The statement goes to the state treasurer. No affidavit is needed if one for the same risk was filed within the prior 12 months (§ 168(c))."),
  row("MD", "Md. Code, Ins. § 3-325(a)", "https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gin&section=3-325&enactments=false", "semiannual", { "kind": "dates", "dates": [{ "month": 3, "day": 15, "covers": "business of July to December of the prior year" }, { "month": 9, "day": 15, "covers": "business of January to June" }] }, "A surplus lines broker who did surplus lines business in Maryland files the premium receipts tax report " +
    "and pays the tax twice a year, by March 15 and September 15, for the preceding half calendar year, unless " +
    "the Commissioner sets another interval.", "not-stated", "", "", "", "Filed with and paid to the Maryland Insurance Commissioner. The statute lets the Commissioner direct " +
    "a different interval and sets report content by regulation (not read). A separate quarterly affidavit " +
    "under § 3-307 exists but is not the tax return. The half-year mapping (March 15 for July-December, September " +
    "15 for January-June) follows from 'preceding half calendar year'."),
  row("ME", "36 M.R.S. § 2531(3), applying § 2521-A", "https://legislature.maine.gov/statutes/36/title36sec2521-A.html", "mixed", { "kind": "dates", "dates": [{ "month": 3, "day": 15, "covers": "final return for the prior calendar year" }, { "month": 4, "day": 30, "covers": "first estimated payment for the current year" }, { "month": 6, "day": 25, "covers": "second estimated payment for the current year" }, { "month": 10, "day": 31, "covers": "third estimated payment for the current year" }] }, "The surplus lines producer files and pays as an insurer does under § 2521-A: estimated tax by the last " +
    "day of April (35%), June 25 (35%) and the last day of October (15%), then a final return with the balance " +
    "by March 15 for the prior calendar year. A surplus lines producer may base each estimate on premiums " +
    "actually written in that period.", "not-stated", "", "", "A filer whose yearly tax is $1,000 or less may instead file one annual return with payment by March 15 for the prior calendar year.", "§ 2531 (read on the legislature's site) sends the nonadmitted premium tax return and payment through " +
    "§ 2521-A's requirements; payment goes to the State Tax Assessor (Maine Revenue Services). Percentages " +
    "are of the prior year's tax or the current year's expected tax, as § 2521-A states."),
  row("MI", "Mich. Comp. Laws § 500.1905(3)(d)", "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-500-1905", "semiannual", { "kind": "dates", "dates": [{ "month": 2, "day": 15, "covers": "the 6 months ending the preceding December 31 (July to December)" }, { "month": 8, "day": 15, "covers": "the 6 months ending June 30 (January to June)" }] }, "The surplus lines licensee files a sworn statement of premiums placed and returned for each half year by February 15 and August 15, paying the 2% tax and the 0.5% regulatory fee when filing.", "not-stated", "", "", "", "Filed with and paid to the Michigan insurance commissioner (now director). Insurance an insured procures directly falls under § 500.1951, not read for dates here."),
  row("MN", "Minn. Stat. § 297I.30, subd. 2; § 297I.35, subd. 1", "https://www.revisor.mn.gov/statutes/cite/297I.30", "semiannual", { "kind": "dates", "dates": [{ "month": 2, "day": 15, "covers": "the six months ending the preceding December 31 (July to December)" }, { "month": 8, "day": 15, "covers": "the six months ending June 30 (January to June)" }] }, "A surplus lines broker files a return for each six-month period by February 15 and August 15; the tax is due by the date the return is due.", "not-stated", "", "", "", "Filed with the Minnesota Commissioner of Revenue. Payment timing comes from § 297I.35 subd. 1 (taxes paid by the return's due date), which also requires electronic payment once yearly liability reaches $10,000. The commissioner may extend filing up to six months for good cause (§ 297I.30 subd. 9). No direct-procurement return schedule found in 297I.30 (subd. 3 repealed)."),
  row("MO", "Mo. Rev. Stat. § 384.059.1 (payment); § 384.057 (reports)", "https://revisor.mo.gov/main/OneSection.aspx?section=384.059", "annual", { "kind": "dates", "dates": [{ "month": 4, "day": 15, "covers": "net premiums of the preceding calendar year, as shown on the annual statement" }] }, "The tax on the prior year's net premiums must be paid before April 16 each year (so by April 15).", "not-stated", "", "", "Under § 384.057 the licensee also files a sworn annual statement for the prior calendar year before March 2 (by March 1), and a sworn quarterly statement within 45 days after each calendar quarter ends.", "Filed with the Missouri director of insurance. 'Before April 16' is read as due April 15."),
  row("MT", "Montana Commissioner of Securities and Insurance, Montana Surplus Lines Premium and Fire Tax Payment " +
    "and Transaction Fee Schedule (under Mont. Code Ann. §§ 33-2-310, 33-2-311)", "https://csimt.gov/wp-content/uploads/2025/11/Montana-Surplus-Lines-Premium-and-Fire-Tax-Payment-and-Transaction-Fee-Schedule-1.pdf", "annual", { "kind": "dates", "dates": [{ "month": 4, "day": 1, "covers": "all four quarters of the preceding tax (calendar) year" }] }, "From tax year 2026, quarterly tax invoices are issued in SLIP+ but all of a tax year's premium and fire " +
    "tax is due April 1 of the next year; paying quarterly is allowed, not required.", "not-stated", "", "", "", "The statutes (§ 33-2-310 and § 33-2-311, read on mca.legmt.gov) leave the reporting date and period " +
    "to the commissioner by rule; the rule itself (ARM 6.6.2810) was not read. The department schedule applies " +
    "to tax year 2026 and later; tax year 2025 and earlier run through the legacy portal (dates not stated). " +
    "A separate 0.175% SLIP+ transaction fee is due quarterly (Feb 15, May 15, Aug 15, Nov 15) and is not " +
    "the tax."),
  row("NC", "N.C. Gen. Stat. § 58-21-85(b1)", "https://www.ncleg.gov/EnactedLegislation/Statutes/PDF/BySection/Chapter_58/GS_58-21-85.pdf", "quarterly", { "kind": "days", "period": "quarter", "days": 30 }, "A surplus lines licensee invoiced through the North Carolina Surplus Lines Stamping Office's SLIP system pays the premium receipts tax 30 days after each quarter ends. For risk purchasing groups the tax is due when the licensee files its quarterly report.", "not-stated", "", "", "", "The 30-day rule applies to licensees billed through the stamping office's SLIP invoices (in practice all licensees placing NC home-state business); risk purchasing groups follow the quarterly report date instead. The old annual-report subsection (b) was repealed effective January 1, 2017. The HTML page could not be read for this table, the official PDF of the section was read."),
  row("ND", "N.D. Cent. Code §§ 26.1-44-03.1(3), 26.1-44-06.1(1)-(2)", "https://ndlegis.gov/cencode/t26-1c44.pdf", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "business of the preceding calendar year" }] }, "The surplus lines producer files the annual tax statement for the prior calendar year by March 1 and pays the tax with it.", "not-required", "No annual statement is needed if the producer placed no surplus lines business in the prior year.", "", "Premium-changing endorsements, audits and cancellations are filed quarterly: March 1, June 1, September 1 and December 1, each for the quarter ended two months earlier (§ 26.1-44-06.1(3)).", "Filed with the Insurance Commissioner (OPTins or paper with check). The department's surplus lines page gives the same March 1 date and says no zero report is needed."),
  row("NE", "Neb. Rev. Stat. § 44-5506", "https://nebraskalegislature.gov/laws/statutes.php?statute=44-5506", "quarterly", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "quarter ending the preceding December 31 (October to December)" }, { "month": 6, "day": 1, "covers": "quarter ending March 31 (January to March)" }, { "month": 9, "day": 1, "covers": "quarter ending June 30 (April to June)" }, { "month": 12, "day": 1, "covers": "quarter ending September 30 (July to September)" }] }, "Each licensee doing surplus lines business files a quarterly statement and pays the 3% tax with it, due March 1, June 1, September 1 and December 1 for the quarter that ended two months before.", "not-stated", "", "", "", "Filed with and paid to the Nebraska Director of Insurance. The statute does not say whether a no-business quarter needs a statement."),
  row("NH", "N.H. Rev. Stat. § 405:29, I", "https://gc.nh.gov/rsa/html/XXXVII/405/405-mrg.htm", "annual", { "kind": "dates", "dates": [{ "month": 1, "day": 31, "covers": "business of the preceding calendar year" }] }, "The surplus lines licensee files a sworn statement of the prior calendar year's net premiums by January 31 each year and pays the 3% tax to the state treasurer when filing.", "not-stated", "", "", "Per policy: monthly statement of policies procured in the prior month (RSA 405:25), within 10 days of the end of the month the policies were procured (due the 10th of the next month).", "Late filing or payment adds a penalty of 3% (1-30 days), 6% (31-60) or 12% (over 60) of the tax (RSA 405:29, II). The old gencourt.state.nh.us address redirects to gc.nh.gov."),
  row("NJ", "N.J.A.C. 11:19-3.3(b), as adopted at 47 N.J.R. 5(2) (May 18, 2015) and readopted at 54 N.J.R. (Aug. " +
    "15, 2022); N.J.S.A. 17:22-6.59 (P.L. 2011, c. 119, § 2)", "https://nj.gov/dobi/proposed/aa150518.pdf", "quarterly", { "kind": "dates", "dates": [{ "month": 2, "day": 14, "covers": "business of October to December (prior year)" }, { "month": 5, "day": 15, "covers": "business of January to March" }, { "month": 8, "day": 14, "covers": "business of April to June" }, { "month": 11, "day": 14, "covers": "business of July to September" }] }, "Each surplus lines producer files a quarterly tax return through the state's surplus lines portal and " +
    "remits the premium tax (and the fire surcharge) on four fixed dates: May 15, August 14, November 14 " +
    "and February 14, each for the quarter just ended. The statute has the agent send the tax with the quarterly " +
    "report.", "not-stated", "", "", "", "Filed by the licensed surplus lines producer with the Department of Banking and Insurance through SLIP " +
    "(njslasuite.com). N.J.S.A. 17:22-6.59 (read in P.L. 2011, c. 119 on pub.njleg.gov) says the check goes " +
    "with the quarterly report under 17:22-6.58; the four dates come from the rule. The 2015 adopted amendment " +
    "set the dates; the 2015 readoption (47 N.J.R. 9(2)) reprints the same dates; the 2022 readoption (effective " +
    "July 18, 2022, expires July 18, 2029), also opened, made only cross-reference changes to 11:19-3.5. " +
    "The current statute text on the legislature's site was not read for this table. Insured-procured insurance " +
    "is reported separately under 17:22-6.64 (within 30 days)."),
  row("NM", "Taxation and Revenue Department Form TRD-41397, Insurance Premium Surplus Lines Tax Quarterly Return " +
    "and instructions (Rev. 04/01/2020), under the Insurance Premium Tax Act (NMSA 1978, ch. 7, art. 40)", "https://realfile.tax.newmexico.gov/trd-41397.pdf", "quarterly", { "kind": "days", "period": "quarter", "days": 60 }, "The surplus lines broker files the quarterly surplus lines premium tax return and pays the tax for the " +
    "quarter within 60 days after each calendar quarter ends.", "required", "The department's instructions say filers with zero premiums must still file quarterly.", "", "", "Since January 1, 2020 the premium tax is collected by the Taxation and Revenue Department (not the Office " +
    "of Superintendent of Insurance), filed via TAP. The insurer premium tax schedule (April 15, July 15, " +
    "October 15, January 15 estimates plus an April 15 annual return, NMSA 7-40-7(A), read in the general " +
    "IPT instructions is for insurers, not surplus lines brokers. The statute text on nmonesource.com could " +
    "not be read for this table, so the 60-day rule is read on the department form only; the zero-filing " +
    "line is in the general IPT instructions, whose wording is aimed at companies."),
  row("NV", "NRS 685A.175(2); NRS 685A.180(1)", "https://www.leg.state.nv.us/NRS/NRS-685A.html", "quarterly", { "kind": "dates", "dates": [{ "month": 2, "day": 15, "covers": "quarter ending the preceding December 31 (October to December)" }, { "month": 5, "day": 15, "covers": "quarter ending March 31 (January to March)" }, { "month": 8, "day": 15, "covers": "quarter ending June 30 (April to June)" }, { "month": 11, "day": 15, "covers": "quarter ending September 30 (July to September)" }] }, "A broker who placed Nevada home-state coverage files a quarterly report and pays the tax by the 15th of the second month after each calendar quarter.", "not-stated", "", "", "Per policy: a report of each placement under NRS 685A.050, within 90 days of the date the insurance is effected.", "Paid to the Nevada Commissioner of Insurance. NRS 685A.180(2) puts insureds who procure directly on the same quarterly dates."),
  row("NY", "N.Y. Ins. Law § 2118(d)", "https://www.nysenate.gov/legislation/laws/ISC/2118", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 15, "covers": "policies procured in the preceding calendar year" }] }, "The excess line licensee pays the tax to the superintendent once a year, on March 15, for all policies placed during the prior calendar year, and files a return in the superintendent's form on the same day.", "not-stated", "", "", "", "Paid by the licensed excess line broker to the Department of Financial Services. Only the statute was read; ELANY and DFS filing pages were not checked for any interim estimated-payment practice."),
  row("OH", "Ohio Rev. Code § 3905.36(B)", "https://codes.ohio.gov/ohio-revised-code/section-3905.36", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 31, "covers": "the year's payment (the section does not name the period)" }] }, "The surplus lines licensee pays the 5% tax to the state once a year, on or before March 31. Late payment adds a 25% penalty plus interest, and the license is not renewed until paid.", "not-stated", "", "", "", "Paid by the surplus lines broker licensed under § 3905.30 to the Department of Insurance. An insured who procures directly files and pays by the same March 31 date under division (A), a separate filing. Payment counts as made when received. The section does not name the period the payment covers. The department's surplus lines page was not read for this table."),
  row("OK", "Okla. Admin. Code 365:25-3-13(c)(1); Oklahoma Insurance Department, Surplus Lines Broker FAQs (updated 02/02/2026)", "https://www.oid.ok.gov/wp-content/uploads/2024/06/Chapter-25-Adopted-Rule-Text.pdf", "quarterly", { "kind": "period", "period": "quarter", "months": 1, "day": "last" }, "Taxes collected by the surplus lines broker are remitted to the Insurance Commissioner by the end of " +
    "the month after each calendar quarter: April 30, July 31, October 31 and January 31.", "not-stated", "For the quarterly tax, not stated. The FAQ says the annual statement under 36 O.S. § 1114 is required even with no business.", "", "Annual statement of the prior calendar year's surplus lines business due on or before April 1 (36 O.S. " +
    "§ 1114,; the FAQ says it is required even with no business.", "The department's FAQ shows quarterly SLIP+ reporting by the last day of the quarter, the invoice issued " +
    "the next day, and invoice payment due April 30, July 31, October 31 and January 31, matching the rule. " +
    "Filing and payment are electronic only (SLIP+/OPTins). 36 O.S. § 1115 itself sets no date. Retrospective " +
    "premium adjustments are remitted within 30 days after the adjustment period ends (365:25-3-13(c)(2)(C))."),
  row("OR", "Or. Rev. Stat. § 735.470(2)", "https://www.oregonlegislature.gov/bills_laws/ors/ors735.html", "quarterly", { "kind": "days", "period": "quarter", "days": 45 }, "Surplus lines taxes are due on the 45th day after the calendar quarter in which the premium was collected. If the licensee's license ends or is not renewed, the taxes are due 30 days after that.", "not-stated", "", "", "", "Paid by the surplus lines licensee. The section does not give a separate date for the 0.3% State Fire Marshal tax in (1)(b). A separate monthly report of business on Oregon home-state risks over the preceding 90 days is due by the end of each month (ORS 735.465)."),
  row("PA", "Pa. Department of Revenue, Surplus Lines Agents Tax page; Form RCT-123 instructions (2024); 40 P.S. § 991.1621", "https://www.pa.gov/content/dam/copapwp-pagov/en/revenue/documents/formsandpublications/formsforbusinesses/corporationtax/documents/2024/2024_rct-123.pdf", "annual", { "kind": "dates", "dates": [{ "month": 1, "day": 31, "covers": "the preceding calendar year ended December 31" }] }, "The surplus lines agent files the annual gross premiums tax report (RCT-123) and pays the tax by January " +
    "31 for the prior calendar year, whether or not any business was written. A 60-day extension to file " +
    "can be requested by the due date, but it does not extend payment.", "required", "The department says the report is due even if no business was produced.", "If January 31 is a Saturday, Sunday or holiday, the report is due the next business day.", "", "Filed with and paid to the Department of Revenue (myPATH; payments of $1,000 or more electronically), " +
    "plus an image of the report uploaded to the Pennsylvania Surplus Lines Association's EFS; copies of " +
    "the monthly 1620 reports filed with PSLA go with it. The monthly 1620 report to PSLA (within 30 days " +
    "after each month) is a separate report, not the tax filing. The statute text itself was not opened for " +
    "this table."),
  row("RI", "R.I. Division of Taxation, Publication 2018-03 (Surplus lines brokers/licensees: guide to tax filings " +
    "and payments) and Advisory ADV 2021-12; R.I. Gen. Laws § 27-3-38(e)", "https://tax.ri.gov/sites/g/files/xkgbur541/files/notice/Guide_to_tax_filings_for_surplus_lines_03_27_18.pdf", "annual", { "kind": "dates", "dates": [{ "month": 4, "day": 1, "covers": "the preceding calendar year" }] }, "The surplus lines broker files the annual return (Form T-71A) with the Division of Taxation by April " +
    "1 for the prior calendar year. No extension is available. If the year's tax is expected to exceed $500, " +
    "estimated payments of 25% each are due April 15, June 15, September 15 and December 15 of the current " +
    "year.", "required", "A return is required every year while the license is held, even if no business was written.", "If April 1 (or an estimate date) falls on a weekend or holiday, it moves to the next business day.", "Quarterly estimated payments (25% each) on April 15, June 15, September 15 and December 15 when the year's liability is expected to exceed $500.", "Tax goes to the Division of Taxation; licensing and a separate annual report go to the Department of " +
    "Business Regulation. The statute (§ 27-3-38(e), read at ties the filing to the producer license renewal " +
    "and states no calendar day; the April 1 date (first day of the fourth month after the year) is the Division's, " +
    "confirmed in ADV 2021-12. The guide is dated March 27, 2018; electronic filing via the taxpayer portal " +
    "is available per the 2021 advisory."),
  row("SC", "S.C. Code § 38-45-20(5) (resident brokers); § 38-45-30(4) (nonresident brokers); § 38-45-90(A) (annual report)", "https://www.scstatehouse.gov/code/t38c045.php", "quarterly", { "kind": "days", "period": "quarter", "days": 30 }, "The broker pays the broker's premium tax to the Department of Insurance within 30 days after each of March 31, June 30, September 30 and December 31.", "not-stated", "", "", "Each broker who did business in the state during the year also files a detailed annual report of that business with the department within 30 days after December 31 (by January 30), in the director's form.", "Same four-date schedule for resident (§ 38-45-20(5)) and nonresident (§ 38-45-30(4)) brokers. The statute names the payee as 'the department'. No late-payment penalty, zero-filing or weekend rule in these sections."),
  row("SD", "S.D. Codified Laws § 58-32-44", "https://sdlegislature.gov/api/Statutes/58-32-44.html", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 31, "covers": "business of the preceding calendar year (the statute says before April 1)" }] }, "Each broker remits the year's surplus lines tax to the state treasurer, through the Division of Insurance " +
    "director, before April 1. A broker who remitted more than $5,000 of surplus lines tax in a prior calendar " +
    "year pays quarterly in the following year instead.", "not-stated", "", "", "Quarterly remittance applies the year after a broker remitted over $5,000; § 58-32-44 gives no quarterly " +
    "due dates itself. It applies the tax 'in the manner provided by § 10-44-2', and § 10-44-2 (insurer premium " +
    "tax) sets insurer quarterly dates of April 30, July 31, October 31 and January 31, but the surplus lines " +
    "section does not say those dates govern brokers, so they are not counted here.", "The annual date counted is the statute's 'before the first day of April' (so March 31 at the latest). " +
    "The Division of Insurance pages and forms (dlr.sd.gov: surplus lines broker information page, annual " +
    "filing checklist, premium tax report, reconciliation form) could not be read for this table, so the " +
    "Division's current filing practice (SLIP/Clearinghouse invoicing, quarterly dates, zero filings) was " +
    "not read."),
  { ...row("TN", "Tennessee Department of Commerce & Insurance, Surplus Lines Filing Procedures", "https://www.tn.gov/commerce/insurance/types-of-insurance-companies/surplus-lines/filing-procedures.html", "quarterly", { "kind": "period", "period": "quarter", "months": 2, "day": 15 }, "Policies filed through the clearinghouse are invoiced after each quarter, and the tax and the transaction fee are due on the 15th of the second month after it: May 15, August 15, November 15 and February 15. The agent's quarterly affidavit is due on the same dates.", "not-stated", "", "", "Per policy: new and renewal policies are filed within 30 days of the policy's effective date.", "Filed and paid electronically through the SLAS Clearinghouse's SLIP, not OPTins. The department's page cites no statute, and the Tennessee Code was not read for this table."), checkedOn: CHECKED_2 },
  row("TX", "Texas Comptroller of Public Accounts, Insurance Premium Tax (Surplus Lines/Purchasing Groups) page (Insurance Code Chapter 225)", "https://comptroller.texas.gov/taxes/insurance/surplus-lines.php", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "premiums received in the previous calendar year" }] }, "The Texas-licensed surplus lines agent reports and pays the tax once a year by March 1 for the prior " +
    "calendar year's premiums. An agent who accrues $70,000 or more of tax in a month makes a prepayment " +
    "by the 15th of the next month.", "not-stated", "", "", "Prepayments: when the agent accrues $70,000 or more in premium tax in a month, a prepayment is due by " +
    "the 15th of the following month; the yearly March 1 report covers the whole year.", "Filed by the Texas-licensed surplus lines agent when Texas is the insured's home state, to the Comptroller. " +
    "The Insurance Code chapter itself was not read for this table. The page does not address zero reports " +
    "or weekend dates."),
  row("VA", "Va. Code § 38.2-4809(A)(2), (B)(1); Virginia Tax, Insurance Premiums License Tax page (Forms 801 and 802)", "https://www.tax.virginia.gov/insurance-premiums-license-tax", "quarterly", { "kind": "dates", "dates": [{ "month": 1, "day": 30, "covers": "quarterly report and payment, October to December" }, { "month": 4, "day": 30, "covers": "quarterly report and payment, January to March" }, { "month": 7, "day": 30, "covers": "quarterly report and payment, April to June" }, { "month": 10, "day": 30, "covers": "quarterly report and payment, July to September" }] }, "A broker whose yearly premium license tax is expected to exceed $1,500 files a quarterly report (Form " +
    "801) with the Department of Taxation and pays the tax shown within 30 days after each calendar quarter " +
    "(the 30th of April, July, October and January). Every licensed broker also files a sworn annual report " +
    "(Form 802) by March 1 for the prior year.", "required", "No quarterly report is needed when the expected yearly tax is $1,500 or less, when there was no liability " +
    "for the quarter, or when credits or returned premiums cover it; the annual Form 802 is required from " +
    "every broker licensed during the year even with no business.", "", "Annual reconciliation report (Form 802) due on or before March 1 of the following year from every broker " +
    "licensed during the year; refunds come through it. Brokers under the $1,500 threshold report only annually.", "Filed with and paid to the Virginia Department of Taxation for insureds whose home state is Virginia. " +
    "The statute (§ 38.2-4809(B)(1)) and the Department's page agree: 30 calendar days after each quarter, " +
    "which the Department states as the 30th of April, July, October and January. Late annual report: $50 " +
    "per day fine. The SCC Bureau of Insurance has its own separate annual assessment, not counted here. " +
    "The annual report is filed even with no business; a quarterly report is not filed for a quarter with " +
    "nothing due."),
  row("VT", "8 V.S.A. § 5034 (quarterly report); § 5035(b) (remittance)", "https://legislature.vermont.gov/statutes/section/08/138/05034", "quarterly", { "kind": "period", "period": "quarter", "months": 1, "day": "last" }, "Each surplus lines broker files a verified report of the quarter's surplus lines business with the Commissioner of Taxes by the end of the month after each calendar quarter, and pays the premium receipts tax with that report.", "not-stated", "", "", "", "Tax is collected from the insured on delivery of the policy and remitted by the broker to the Commissioner of Taxes (Department of Taxes), not the Department of Financial Regulation. The Department of Taxes surplus lines page (tax.vermont.gov/business/misc-taxes/surplus-lines-direct-ins) and the DFR broker tax duties page could not be read for this table, so their weekend and no-business rules were not read here."),
  row("WA", "RCW 48.15.120(1) (tax); RCW 48.15.110(1) (annual statement); OIC Premium tax filing instructions for surplus line brokers 2025", "https://app.leg.wa.gov/RCW/default.aspx?cite=48.15.120", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "premiums of the preceding calendar year" }] }, "Each surplus line broker files a verified annual statement and pays the year's surplus line premium " +
    "tax to the state treasurer, through the insurance commissioner, by March 1 after the calendar year.", "required", "The commissioner's instructions require every licensed surplus line business entity, and every licensed " +
    "individual not affiliated with one, to file the annual form even when no Washington business was transacted.", "When March 1 falls on a weekend, the form and payment count as on time if received the next business day (OIC filing instructions).", "", "Filed online with the Office of the Insurance Commissioner; paper is not accepted. The Surplus Line " +
    "Association of Washington enters the premiums before the form opens; late items go on an amendment for " +
    "the correct tax year. Weekend and zero rules come from (the 2025 tax year page)."),
  row("WI", "Wis. Admin. Code Ins 6.17(5) (under Wis. Stat. § 618.43(3))", "https://docs.legis.wisconsin.gov/code/admin_code/ins/6/17", "annual", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "insurance procured, renewed or continued in the preceding calendar year" }] }, "The surplus lines agent reports and forwards all surplus lines premium tax collected to the commissioner once a year, by March 1, for the previous calendar year, through the office's electronic filing system.", "not-stated", "", "", "", "Wis. Stat. § 618.43(3) leaves the time of payment to the commissioner's rule; Ins 6.17(5) sets March 1. Agent and policyholder are jointly liable; late tax carries a 25% penalty plus 1% a month (§ 618.43(1)(c)). The 60-day report in § 618.42(2) is for directly procured insurance, not surplus lines."),
  { ...row("WV", "W. Va. Code § 33-12C-7(f)(1)", "https://code.wvlegislature.gov/33-12C-7/", "quarterly", { "kind": "dates", "dates": [{ "month": 3, "day": 1, "covers": "business of October to December (prior year), with the annual return" }, { "month": 4, "day": 25, "covers": "business of January to March" }, { "month": 7, "day": 25, "covers": "business of April to June" }, { "month": 10, "day": 25, "covers": "business of July to September" }] }, "The tax is paid on a calendar year basis in quarterly estimated installments, due by the 25th of the month after each of the first three quarters (April 25, July 25, October 25). The fourth quarter is paid with the annual return by March 1, which settles the whole year's tax less the three installments.", "not-stated", "", "", "", "The three installments are estimates; the March 1 annual return computes the year's actual tax. The Insurance Commissioner's rule and filing pages were not read for this table."), checkedOn: CHECKED_2 },
  row("WY", "Wyo. Stat. § 26-11-117(a) (affidavit report); § 26-11-118(e) (payment)", "https://wyoleg.gov/statutes/compress/title26.pdf", "quarterly", { "kind": "dates", "dates": [{ "month": 2, "day": 15, "covers": "October to December" }, { "month": 5, "day": 15, "covers": "January to March" }, { "month": 8, "day": 15, "covers": "April to June" }, { "month": 11, "day": 15, "covers": "July to September" }] }, "Each surplus lines broker files a quarterly affidavit report with the commissioner by February 15, May " +
    "15, August 15 and November 15 for the preceding quarter, and pays that quarter's premium tax when filing " +
    "it.", "not-stated", "", "", "Per policy: policy transaction report through the SLAS Clearinghouse (Insurance Department page), within 45 days of the coverage effective date.", "Filed through the SLAS Clearinghouse. The Insurance Department's surplus lines page says invoices go " +
    "out in April, July, October and January, with no grace period, fines up to $25 a day and 9% interest " +
    "on late tax. § 26-11-118(e) allows a different reporting and payment period under a compact, reciprocal " +
    "agreement or clearinghouse. The statute says the report is filed 'if applicable' and does not say more " +
    "about a quarter with no business.")
];
var NOT_READ = {
  CO: "Not read: the Division of Insurance pages and its regulation could not be read for this table on November 28, 2026; the dates found were only on the processing platform’s own page, which no Colorado source read names.",
  IN: "Not read: the current Indiana Code could not be read as text on the legislature’s site on November 28, 2026, and the department pages read name the filings but give no dates.",
  MS: "Not read on a state source: the dates found were in the surplus lines association’s producer manual, which does not say which half-year each covers, and the statute could not be read for this table on November 28, 2026.",
  UT: "Not read on a state source: the rule could not be read for this table on November 28, 2026, and the stamping office’s page dates the payment from its own monthly statement, not from the calendar."
};
var SL_DUE_DATES = {
  id: "surplus-lines-tax-filing-due-dates",
  label: "state surplus lines premium tax filing due dates",
  checkedOn: CHECKED_2,
  members: REF_US_STATES_DC,
  rows: ROWS,
  notCovered: REF_US_STATES_DC.filter((m) => !ROWS.some((r) => r.code === m.code)).map((m) => ({ code: m.code, reason: NOT_READ[m.code] ?? "Not yet read from an official source for this table." })),
  // slai.org: the Surplus Line Association of Illinois, the stamping office 215 ILCS 5/445 names; its due-dates page was read.
  officialHosts: ["slai.org"]
};
var num = (day) => civilDayNumber(parseCivilDate(day));
var fromNum = (n) => formatCivilDate(civilFromDayNumber(n));
var iso = (y, m, d) => formatCivilDate({ year: y, month: m, day: d });
var shiftMonth = (y, m, n) => {
  const idx = y * 12 + (m - 1) + n;
  const yy = Math.floor(idx / 12);
  return { y: yy, m: idx - yy * 12 + 1 };
};
var isWeekend = (day) => {
  const w = weekdayName(day);
  return w === "Saturday" || w === "Sunday";
};
var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function slPeriodLabel(period, end) {
  const e = parseCivilDate(end);
  const len = SL_PERIOD_MONTHS[period];
  if (period === "year") return `the year ${e.year}`;
  if (len === 1) return `${MONTHS[e.month - 1]} ${e.year}`;
  return `${MONTHS[e.month - len]} to ${MONTHS[e.month - 1]} ${e.year}`;
}
var HORIZON_DAYS = 800;
function dueForPeriodEndA(s, end) {
  if (s.kind === "days") return fromNum(num(end) + s.days);
  const e = parseCivilDate(end);
  const t = shiftMonth(e.year, e.month, s.months);
  const dim = daysInMonth(t.y, t.m);
  return iso(t.y, t.m, s.day === "last" ? dim : Math.min(s.day, dim));
}
function hitsA(s, from, until) {
  const y0 = parseCivilDate(from).year;
  const y1 = parseCivilDate(until).year;
  const out = [];
  if (s.kind === "dates") {
    for (let y = y0 - 1; y <= y1 + 1; y += 1) {
      for (const d of s.dates) {
        const day = iso(y, d.month, Math.min(d.day, daysInMonth(y, d.month)));
        if (day >= from && day < until) out.push({ due: day, covers: d.covers });
      }
    }
  } else {
    const len = SL_PERIOD_MONTHS[s.period];
    for (let y = y0 - 2; y <= y1 + 1; y += 1) {
      for (let m = len; m <= 12; m += len) {
        const end = iso(y, m, daysInMonth(y, m));
        const due = dueForPeriodEndA(s, end);
        if (due >= from && due < until) out.push({ due, covers: `business of ${slPeriodLabel(s.period, end)}` });
      }
    }
  }
  return out.sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
}
function hitOnB(s, n) {
  const c = civilFromDayNumber(n);
  const dim = daysInMonth(c.year, c.month);
  if (s.kind === "dates") {
    for (const d of s.dates) if (c.month === d.month && c.day === Math.min(d.day, dim)) return d.covers;
    return null;
  }
  const len = SL_PERIOD_MONTHS[s.period];
  if (s.kind === "days") {
    const end = civilFromDayNumber(n - s.days);
    const next = civilFromDayNumber(n - s.days + 1);
    if (next.day === 1 && end.month % len === 0) return `business of ${slPeriodLabel(s.period, fromNum(n - s.days))}`;
    return null;
  }
  const want = s.day === "last" ? dim : Math.min(s.day, dim);
  if (c.day !== want) return null;
  let first = n - c.day + 1;
  for (let i = 0; i < s.months; i += 1) {
    const prevLast = civilFromDayNumber(first - 1);
    first -= prevLast.day;
  }
  const p = civilFromDayNumber(first);
  if (p.month % len !== 0) return null;
  return `business of ${slPeriodLabel(s.period, iso(p.year, p.month, daysInMonth(p.year, p.month)))}`;
}
function hitsB(s, from, until) {
  const out = [];
  for (let n = num(from); n < num(until); n += 1) {
    const covers = hitOnB(s, n);
    if (covers !== null) out.push({ due: fromNum(n), covers });
  }
  return out;
}
function slDueScheduleProblem(s) {
  if (!s || typeof s !== "object") return "no schedule";
  const whole = (n, lo, hi) => Number.isSafeInteger(n) && n >= lo && n <= hi;
  if (s.kind === "dates") {
    if (!Array.isArray(s.dates) || s.dates.length < 1 || s.dates.length > 12) return "one to twelve dates a year";
    const seen = /* @__PURE__ */ new Set();
    let prev = 0;
    for (const d of s.dates) {
      if (!whole(d.month, 1, 12) || !whole(d.day, 1, daysInMonth(2025, d.month))) return "not a calendar date (February 29 is not one every year)";
      if (typeof d.covers !== "string" || d.covers.trim().length < 6) return "a date with no words for the business it covers";
      const key = d.month * 100 + d.day;
      if (seen.has(String(key))) return "the same date twice";
      if (key <= prev) return "dates not in calendar order";
      seen.add(String(key));
      prev = key;
    }
    return "";
  }
  if (!(s.period in SL_PERIOD_MONTHS)) return "unknown period";
  if (s.kind === "period") return whole(s.months, 0, 12) && (s.day === "last" || whole(s.day, 1, 31)) ? "" : "months must be 0 to 12 and the day 1 to 31 or last";
  if (s.kind === "days") return whole(s.days, 1, 366) ? "" : "days must be 1 to 366";
  return "unknown kind of schedule";
}
var FREQUENCIES = ["monthly", "quarterly", "semiannual", "annual", "mixed", "per-policy"];
function checkSlDueTable(table = SL_DUE_DATES) {
  const checks = new CheckList();
  checks.addAll(refCheckTable(table));
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const bad = [];
  const badFreq = [];
  const badText = [];
  for (const r of rows) {
    if (r.status === "counted") {
      const p = slDueScheduleProblem(r.schedule);
      if (p) bad.push(`${r.code} (${p})`);
    } else if (r.status === "not-counted") {
      if (r.schedule) bad.push(`${r.code} (has a schedule but is marked not counted)`);
    } else bad.push(`${r.code} (unknown status)`);
    if (!FREQUENCIES.includes(r.frequency)) badFreq.push(`${r.code} (unknown frequency)`);
    else if (r.status === "counted" && r.schedule) {
      const s = r.schedule;
      const n = s.kind === "dates" ? s.dates.length : 12 / SL_PERIOD_MONTHS[s.period];
      const want = n === 12 ? "monthly" : n === 4 ? "quarterly" : n === 2 ? "semiannual" : n === 1 ? "annual" : "mixed";
      if (r.frequency !== want && !(r.frequency === "mixed" && s.kind === "dates")) badFreq.push(`${r.code} (${r.frequency}, but the schedule has ${n} dates a year)`);
    }
    if (!["required", "not-required", "not-stated"].includes(r.zero)) badText.push(`${r.code} (zero report)`);
    if (typeof r.ruleText !== "string" || r.ruleText.trim().length < 20) badText.push(`${r.code} (rule wording)`);
    for (const k of ["zeroText", "weekendText", "alsoText", "notes"]) if (typeof r[k] !== "string") badText.push(`${r.code} (${k})`);
    if (r.status !== "counted" && (typeof r.notes !== "string" || r.notes.trim().length < 20)) badText.push(`${r.code} (the reason it gives no date)`);
  }
  checks.that("sl-due-schedules", "Every counted row has a schedule whose numbers are in range, and no other row has one", bad.length === 0, bad.join("; "));
  checks.that("sl-due-frequency", "Every row names how often it is filed, and a counted row’s frequency is the number of dates its schedule gives a year", badFreq.length === 0, badFreq.join("; "));
  checks.that("sl-due-text", "Every row states its rule in words, says whether a report with no business is filed, and a row with no date says why", badText.length === 0, badText.join("; "));
  return checks.all;
}
function yearLater(day) {
  const c = parseCivilDate(day);
  return iso(c.year + 1, c.month, Math.min(c.day, daysInMonth(c.year + 1, c.month)));
}
function slDueDates(fromDate, table = SL_DUE_DATES) {
  const from = formatCivilDate(parseCivilDate(fromDate, "date"));
  const until = yearLater(from);
  const far = fromNum(num(from) + HORIZON_DAYS);
  const name = (code) => refMemberName(table.members, code);
  const entries2 = table.rows.map((row2) => {
    if (row2.status !== "counted" || !row2.schedule) {
      return { row: row2, name: name(row2.code), next: null, after: null, year: [], nextWeekday: null, nextOnWeekend: false, noDateReason: "Read, but not dated by the calendar (see the row)." };
    }
    const hits = hitsA(row2.schedule, from, far);
    const next = hits[0] ?? null;
    return {
      row: row2,
      name: name(row2.code),
      next,
      after: hits[1] ?? null,
      year: hits.filter((x) => x.due < until),
      nextWeekday: next ? weekdayName(next.due) : null,
      nextOnWeekend: next ? isWeekend(next.due) : false,
      noDateReason: next ? "" : "No due date found in the next two years."
    };
  });
  const dated = entries2.filter((e) => e.next !== null).sort((a, b) => a.next.due < b.next.due ? -1 : a.next.due > b.next.due ? 1 : a.name.localeCompare(b.name));
  const undated = entries2.filter((e) => e.next === null).sort((a, b) => a.name.localeCompare(b.name));
  const result = { from, until, dated, undated, notRead: table.notCovered };
  return { ...result, checks: verifySlDueDates(result, table) };
}
var hitText = (h) => h ? `${h.due} (${h.covers})` : "none";
var listText2 = (hs) => hs.map(hitText).join(", ");
function verifySlDueDates(r, table = SL_DUE_DATES) {
  const checks = new CheckList();
  checks.addAll(checkSlDueTable(table));
  const byCode = new Map(table.rows.map((row2) => [row2.code, row2]));
  const far = fromNum(num(r.from) + HORIZON_DAYS);
  const until = yearLater(r.from);
  const wrongNext = [];
  if (r.until !== until) wrongNext.push(`the twelve months end ${r.until}, not ${until}`);
  const wrongOrder = [];
  const wrongYear = [];
  for (const e of r.dated) {
    const row2 = byCode.get(e.row.code);
    if (!row2 || row2.status !== "counted" || !row2.schedule) {
      wrongNext.push(`${e.row.code} (no counted schedule in the table)`);
      continue;
    }
    const again = hitsB(row2.schedule, r.from, far);
    if (hitText(again[0] ?? null) !== hitText(e.next)) wrongNext.push(`${e.row.code} (${hitText(e.next)} first way, ${hitText(again[0] ?? null)} second way)`);
    if (hitText(again[1] ?? null) !== hitText(e.after)) wrongNext.push(`${e.row.code} (after: ${hitText(e.after)} first way, ${hitText(again[1] ?? null)} second way)`);
    if (e.next && e.next.due < r.from) wrongOrder.push(`${e.row.code} (next ${e.next.due} is before ${r.from})`);
    if (e.next && e.after && e.after.due <= e.next.due) wrongOrder.push(`${e.row.code} (after ${e.after.due} is not later than next ${e.next.due})`);
    const yearAgain = again.filter((x) => x.due < until);
    if (listText2(yearAgain) !== listText2(e.year)) wrongYear.push(`${e.row.code} (${e.year.length} dates first way, ${yearAgain.length} second way)`);
    if (e.year.some((x) => x.due < r.from || x.due >= until)) wrongYear.push(`${e.row.code} (a date outside ${r.from} to ${r.until})`);
  }
  for (const e of r.undated) {
    const row2 = byCode.get(e.row.code);
    if (row2?.status === "counted" && row2.schedule && hitsB(row2.schedule, r.from, far).length > 0) wrongNext.push(`${e.row.code} (listed with no date, but its schedule gives one)`);
    if (e.next !== null || e.after !== null || e.year.length > 0) wrongNext.push(`${e.row.code} (listed with no date, but carries dates)`);
  }
  checks.that("sl-due-next", "Every next due date, and the one after it, counted again by asking of each day in turn whether it is a due date, is the same date for the same business", wrongNext.length === 0, wrongNext.join("; "));
  checks.that("sl-due-after-date", "Every next due date is on or after the date given, and the one after it is later", wrongOrder.length === 0, wrongOrder.join("; "));
  checks.that("sl-due-year", "Every state’s due dates in the twelve months from the date given are the same list counted both ways", wrongYear.length === 0, wrongYear.join("; "));
  const order = [];
  for (let i = 1; i < r.dated.length; i += 1) if (r.dated[i - 1].next.due > r.dated[i].next.due) order.push(`${r.dated[i - 1].row.code} before ${r.dated[i].row.code}`);
  checks.that("sl-due-order", "The states are listed soonest first", order.length === 0, order.join("; "));
  const seen = /* @__PURE__ */ new Map();
  for (const e of [...r.dated, ...r.undated]) seen.set(e.row.code, (seen.get(e.row.code) ?? 0) + 1);
  for (const g of r.notRead) seen.set(g.code, (seen.get(g.code) ?? 0) + 1);
  const off = table.members.filter((m) => seen.get(m.code) !== 1).map((m) => m.code);
  checks.that("sl-due-every-state", "Every state is listed once: with a date, read with no date and why, or not read", off.length === 0 && seen.size === table.members.length, `Listed other than once: ${off.join(", ")}`);
  const unreadDated = r.dated.filter((e) => !byCode.has(e.row.code) || table.notCovered.some((g) => g.code === e.row.code)).map((e) => e.row.code);
  checks.that("sl-due-unread", "No state that was not read is given a date", unreadDated.length === 0, unreadDated.join(", "));
  const weekdayWrong = r.dated.filter((e) => e.next !== null && (e.nextOnWeekend !== [0, 6].includes(((num(e.next.due) + 4) % 7 + 7) % 7) || e.nextWeekday !== weekdayName(e.next.due))).map((e) => e.row.code);
  checks.that("sl-due-weekday", "Each next due date’s weekday is worked out again from its day number", weekdayWrong.length === 0, weekdayWrong.join(", "));
  const weekend = r.dated.filter((e) => e.nextOnWeekend).map((e) => `${e.row.code} ${e.next.due} (${e.nextWeekday})`);
  checks.that("sl-due-weekend", "No next due date falls on a Saturday or Sunday (one that does is shown as the rule dates it, not moved; the row says what its source says about weekends)", weekend.length === 0, `On a weekend: ${weekend.join("; ")}`, "warning");
  return checks.all;
}
var ZERO_WORDS = { required: "Filed even with no business", "not-required": "Not filed with no business", "not-stated": "Not stated" };
var slDueZeroWords = (r) => r.zeroText ? `${ZERO_WORDS[r.zero]}: ${r.zeroText}` : ZERO_WORDS[r.zero];
var FREQ_WORDS = { monthly: "Monthly", quarterly: "Quarterly", semiannual: "Twice a year", annual: "Once a year", mixed: "Mixed", "per-policy": "Per policy" };
var slDueFrequencyWords = (r) => FREQ_WORDS[r.frequency];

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
  const days = [...new Set(rows.map((r) => r.checkedOn))].sort();
  const later = days.filter((d) => d > date);
  if (later.length > 0) {
    return [`The row was read on ${later.join(" and ")}, after ${date}. The table holds the rule as read that day and no earlier version, so whether it read the same on ${date} is not covered here.`];
  }
  return [`${date} is on or after the day the row was read (${days.join(" and ")}); the row is the rule as read then. Rules change: the source address is where to read the current text.`];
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
var stampingFees = /* @__PURE__ */ (() => ({
  id: "surplus-lines-stamping-fees",
  page: "insurance-commissions/surplus-lines-stamping-fees",
  section: "insurance-commissions",
  title: "Surplus lines stamping fees by state and policy effective date",
  pageTitle: "Surplus Lines Stamping Fees by State — fee rates beside the tax, sourced",
  description: "The surplus lines stamping, filing, service or transaction fee each state's stamping office, service office or state platform charges on surplus lines premium, as a percent of premium and any flat charge per filing, for the window of policy effective dates it applies to, with who sets it and what it is figured on. Use it when someone asks the stamping fee on a surplus lines (excess and surplus) policy in a home state for a policy effective date.",
  question: "What is the surplus lines stamping fee in New York for a policy effective January 15, 2027?",
  subject: "surplus lines stamping fees by state and policy date",
  notAdvice: "Mathproven gives fees only: what each cited page sets. It does not say who pays a fee or what to charge, collect, or file. Mathproven is not affiliated with any stamping office, service office, or state agency whose page is cited here.",
  memberNoun: STATE_NOUN,
  memberHelp: STATES_HELP,
  members: STAMPING_FEE_TABLE.members,
  table: STAMPING_FEE_TABLE,
  rows: STAMPING_FEE_TABLE.rows,
  notCovered: STAMPING_FEE_TABLE.notCovered,
  check: once(() => sfCheckTable()),
  codeOf: (r) => r.code,
  sources: (r) => unique(sfRowSources(r)),
  rowText: (r) => joinText([
    `${r.name}: ${sfFeeText(r)}, for policy effective dates ${sfWindowText(r)}`,
    r.none && "The source says there is no stamping fee or assessment; the fee is zero and the total is the tax alone",
    r.flatMinCents > 0 && `The flat charge applies only to a premium of at least ${formatUSD(r.flatMinCents)}`,
    r.flatConditions && `Flat charge conditions: ${r.flatConditions}`,
    `Set by: ${r.setBy}`,
    `Figured on (our summary): ${r.notes}`,
    r.rounding === "dollar" && "Rounded to the whole dollar by the source",
    r.inTaxTable && "Also the surplus lines tax rates table's second charge for this state; added once"
  ]),
  dateRule: "The date is the policy effective date: it picks the row whose window of effective dates covers it (a fee announced for a later day is its own row and is never used for an earlier date). A date outside every window the table holds for a state is not covered.",
  pick(code, date) {
    const all = sfRowsFor(code);
    if (all.length === 0) return { rows: [], notCovered: gapReason(this.notCovered, code, "Not read for this table yet."), notes: [] };
    const row2 = sfRowOn(code, date);
    if (!row2) {
      return { rows: [], notCovered: `The table holds this state's fee for policy effective dates ${all.map(sfWindowText).join("; ")}. ${date} is outside them: a fee for that date was not read.`, notes: [] };
    }
    const notes = [`The row in force for a policy effective ${date} (its window: ${sfWindowText(row2)}).`];
    if (date > row2.checkedOn) notes.push(...asReadNotes([row2], date));
    return { rows: [row2], notes };
  }
}))();
var surplusTax = /* @__PURE__ */ (() => ({
  id: "surplus-lines-tax-rates",
  page: "insurance-commissions/surplus-lines-tax-rates",
  section: "insurance-commissions",
  title: "Surplus lines premium tax rates by state",
  pageTitle: "Surplus Lines Tax Rates by State — premium tax with official sources",
  description: "The surplus lines premium tax rate each state's statute (or state agency page) sets when that state is the insured's home state, with a second charge where the same official source sets one as a percent of premium (a filing platform fee, a regulatory fee, a fire marshal tax), and a flag where the rate has conditions (line of business, calendar year, multistate allocation) with the conditions in words. Use it when someone asks the surplus lines or excess lines tax rate in a home state.",
  question: "What is the surplus lines tax rate in Oregon?",
  subject: "surplus lines premium tax rates by state",
  notAdvice: "Mathproven gives rates only: what each cited source sets. It does not say what to charge, collect, or file. Mathproven is not affiliated with any state agency whose rules are cited here.",
  memberNoun: STATE_NOUN,
  memberHelp: STATES_HELP,
  members: SURPLUS_LINES_TAX_TABLE.members,
  table: SURPLUS_LINES_TAX_TABLE,
  rows: SURPLUS_LINES_TAX_TABLE.rows,
  notCovered: SURPLUS_LINES_TAX_TABLE.notCovered,
  check: once(() => slCheckTable()),
  findings: once(() => surplusLinesTaxFindings()),
  codeOf: (r) => r.code,
  sources: (r) => unique(slRowSources(r)),
  rowText: (r) => joinText([
    `Surplus lines premium tax rate: ${slPercentText(r.taxPpm)}`,
    r.next && `From ${r.next.from}: ${slPercentText(r.next.taxPpm)} (${r.next.citation})`,
    `Second charge: ${r.charge ? `${slPercentText(r.charge.ppm)} (${r.charge.name})` : "none in the row"}`,
    r.rateHasConditions && "Rate has conditions (the note says which)",
    `Conditions (our summary): ${r.notes}`
  ]),
  dateRule: `${AS_READ_RULE} One exception: where a state has already set a new rate from a later day (Iowa: 0.9% from 2027-01-01), a date on or after that day gets the row with the new rate and its source.`,
  pick(code, date) {
    const picked = asReadPick(this.rows, this.codeOf, this.notCovered, code, date);
    const own = picked.rows[0];
    if (!own?.next) return picked;
    const row2 = slRowOn(own, date);
    const note = row2 === own ? `${date} is before ${own.next.from}${date >= own.checkedOn ? ": the rate given is the one in force then" : ""}. From ${own.next.from} the source sets ${slPercentText(own.next.taxPpm)} (${own.next.citation}).` : `${date} is on or after ${own.next.from}, when the rate became ${slPercentText(row2.taxPpm)} (${row2.citation}); before that day it was ${slPercentText(own.taxPpm)}.`;
    return { rows: [row2], notes: [note, ...asReadNotes([row2], date)] };
  }
}))();
var SL_DUE_STATUS = /* @__PURE__ */ (() => ({ counted: "Counted", "not-counted": "Read, not counted" }))();
var slDueTable = /* @__PURE__ */ (() => ({
  id: "surplus-lines-tax-filing-due-dates",
  page: "insurance-commissions/surplus-lines-tax-filing-due-dates",
  section: "insurance-commissions",
  title: "Surplus lines premium tax filing due dates by state",
  pageTitle: "Surplus Lines Tax Filing Due Dates by State, with the next due date",
  description: "When each state's surplus lines premium tax report and payment is due and how often (monthly, quarterly, twice a year or once a year), as the state's statute, rule or insurance department page dates it, whether a report is filed for a period with no business where the source says, and any other filing it names; with a date given, the next due date and the business it covers. Use it when someone asks when surplus lines (excess and surplus) premium tax is due in a state, or the next filing date.",
  question: "When is the next surplus lines premium tax filing due in Nebraska?",
  subject: "surplus lines premium tax filing due dates by state",
  notAdvice: "Mathproven gives dates only, not legal or tax advice. It does not say who has to file in a state, or what. Rules change; the linked official source has the full wording. Mathproven is not affiliated with any agency or stamping office whose rules are cited here.",
  memberNoun: STATE_NOUN,
  memberHelp: STATES_HELP,
  members: SL_DUE_DATES.members,
  table: SL_DUE_DATES,
  rows: SL_DUE_DATES.rows,
  notCovered: SL_DUE_DATES.notCovered,
  check: once(() => checkSlDueTable(SL_DUE_DATES)),
  codeOf: (r) => r.code,
  sources: (r) => [{ citation: r.citation, sourceUrl: r.sourceUrl, checkedOn: r.checkedOn }],
  rowText: (r) => joinText([
    `Status: ${SL_DUE_STATUS[r.status]}`,
    `How often: ${slDueFrequencyWords(r)}`,
    `Due (our words): ${r.ruleText}`,
    `Report with no business: ${slDueZeroWords(r)}`,
    r.weekendText && `Weekends (our summary of the source): ${r.weekendText}`,
    r.alsoText && `Also (our summary): ${r.alsoText}`,
    r.notes && `Notes (our summary): ${r.notes}`
  ]),
  dateRule: `${AS_READ_RULE} For a counted row, the date is also the day the next due date is counted from (that day included).`,
  pick(code, date) {
    const picked = asReadPick(this.rows, this.codeOf, this.notCovered, code, date);
    const row2 = picked.rows[0];
    if (!row2 || row2.status !== "counted" || date < row2.checkedOn) return picked;
    const result = slDueDates(date);
    if (result.checks.some((c) => !c.passed && c.severity === "error")) return picked;
    const e = result.dated.find((x) => x.row.code === row2.code);
    if (!e?.next) return picked;
    const after = e.after ? ` The one after that is ${e.after.due} (${e.after.covers}).` : "";
    return { ...picked, notes: [...picked.notes, `From ${date}, the next due date is ${e.next.due}, a ${e.nextWeekday}, for ${e.next.covers}, counted two ways.${after}`] };
  }
}))();
var dsTable = /* @__PURE__ */ (() => ({
  id: "surplus-lines-diligent-search-by-state",
  page: "insurance-commissions/surplus-lines-diligent-search-by-state",
  section: "insurance-commissions",
  title: "Surplus lines diligent search rules by state",
  pageTitle: "Surplus Lines Diligent Search Rules by State: declinations, export lists",
  description: "How many admitted insurers must decline a risk before it is placed with a surplus lines (nonadmitted) insurer in each state, or whether the state names a search with no number, as the state's statute, rule or insurance department states it; whether the state names an export list, the other exemptions its source names, and the record of the search it names. Use it when someone asks how many declinations a state needs for a surplus lines placement, or about its diligent search or diligent effort rule.",
  question: "How many declinations does New York require before placing coverage with a surplus lines insurer?",
  subject: "surplus lines diligent search rules, declinations needed, by state",
  notAdvice: "Mathproven gives the number each source names, not legal advice. It does not say whether a search was enough, whether a placement may be made, or what a broker must file. Rules change; the linked official source has the full wording. Mathproven is not affiliated with any agency or stamping office whose rules are cited here.",
  memberNoun: STATE_NOUN,
  memberHelp: STATES_HELP,
  members: DILIGENT_SEARCH.members,
  table: DILIGENT_SEARCH,
  rows: DILIGENT_SEARCH.rows,
  notCovered: DILIGENT_SEARCH.notCovered,
  check: once(() => checkDsTable(DILIGENT_SEARCH)),
  findings: once(() => dsFindings(DILIGENT_SEARCH)),
  codeOf: (r) => r.code,
  sources: (r) => [{ citation: r.citation, sourceUrl: r.sourceUrl, checkedOn: r.checkedOn }],
  rowText: (r) => joinText([
    `Declinations: ${dsRuleWords(r)}`,
    r.whoDeclines && `Who declines (our words): ${r.whoDeclines}`,
    `Rule (our words): ${r.ruleText}`,
    `Export list: ${dsExportWords(r)}`,
    r.exemptText && `Exemptions (our summary): ${r.exemptText}`,
    r.recordText && `Record of the search (our summary): ${r.recordText}`,
    r.notes && `Notes (our summary): ${r.notes}`
  ]),
  dateRule: AS_READ_RULE,
  pick(code, date) {
    return asReadPick(this.rows, this.codeOf, this.notCovered, code, date);
  }
}))();
var AGENT_TABLES = [surplusTax, stampingFees, slDueTable, dsTable];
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
  const who = `${member.name} (${member.code})`;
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
      summary: `${t.title}: the table's own certificate failed (${failedLines(checks)}), so no row is given for ${who}.`
    };
  }
  const rows = pick.rows.map((r) => ({ text: t.rowText(r), sources: unique(t.sources(r)) }));
  const notCovered = rows.length === 0 ? pick.notCovered ?? "Not covered by this table." : null;
  const summary = notCovered === null ? `${who}, for ${date}: ${rows.length === 1 ? "its row" : `its ${rows.length} rows`} in the table, with the citation, source address and day read of each.` : `${who} is not covered by this table for ${date}. ${sentence(notCovered)} ${NOT_ZERO}`;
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
  "charity-registration-exemptions-by-state": [
    { label: "Minnesota's threshold, from the page's worked example", args: { member: "MN", date: "2026-12-04" }, verified: true, contains: ["Status: Threshold", "Threshold: $25,000.00", "total contributions in excess of $25,000", "https://"] },
    { label: "Ohio is read but not compared: it counts gross revenue", args: { member: "OH", date: "2026-12-04" }, verified: true, contains: ["Status: Read, not compared"] },
    { label: "Montana is not covered: not read", args: { member: "MT", date: "2026-12-04" }, verified: true, contains: ["not covered"] }
  ],
  "solicitation-disclosure-statements-by-state": [
    { label: "Pennsylvania's statement, from the page's worked example", args: { member: "PA", date: "2026-12-09" }, verified: true, contains: ["Status: Fixed wording", "(insert the legal name of the charity as registered with the department)", "Blanks the statute prints", "the Department of State’s toll-free number", "https://"] },
    { label: "Kansas puts the disclosure on paid solicitors only", args: { member: "KS", date: "2026-12-09" }, verified: true, contains: ["Status: Paid solicitors only"] },
    { label: "Georgia is not covered: not read", args: { member: "GA", date: "2026-12-09" }, verified: true, contains: ["not covered"] }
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
  "surplus-lines-diligent-search-by-state": [
    { label: "The page's worked example: Pennsylvania, three admitted insurers", args: { member: "PA", date: "2026-12-11" }, verified: true, contains: ["Declinations: 3 admitted insurers", "https://"] },
    { label: "Texas names a search with no number", args: { member: "TX", date: "2026-12-11" }, verified: true, contains: ["A search, no number named"] },
    { label: "Colorado is not covered: not read", args: { member: "CO", date: "2026-12-11" }, verified: true, contains: ["not covered"] }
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
      const who = `${a.member.name} (${a.member.code})`;
      const tables = [];
      if (a.notCovered !== null) {
        tables.push({ name: "Not covered", rows: cellsOf([["Member", "Date", "Reason"], [who, a.date, a.notCovered]]) });
      } else if (a.rows.length > 0) {
        tables.push({ name: "Rows", rows: cellsOf([["Member", "Row", "Citation", "Source address", "Read on"], ...a.rows.map((r) => [who, r.text, r.sources[0]?.citation ?? "", r.sources[0]?.sourceUrl ?? "", r.sources[0]?.checkedOn ?? ""])]) });
        const more = a.rows.flatMap((r) => r.sources.slice(1).map((s) => [who, s.citation, s.sourceUrl, s.checkedOn]));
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
var pool = [...INSURANCE_COMMISSIONS, ...lookupEntries()];
var names = ["insurance_commission_calculator", "commission_statement_to_excel", "commission_summary_by_carrier", "commission_tracking_template", "commission_expected_vs_paid_reconciliation", "missing_insurance_commission_finder", "producer_commission_split_calculator", "surplus_lines_tax_on_policy_list", "surplus_lines_tax_rates", "surplus_lines_stamping_fees", "surplus_lines_tax_filing_due_dates", "surplus_lines_diligent_search_by_state"];
var entries = names.map((name) => pool.find((e) => e.name === name)).filter((e) => e !== void 0);
runCliProcess({ entries, ref: "marketplace-claude-plugin", version: "0.1.12", keyHelp: "A Mathproven key, when there is one: --key <key>. It is checked here, against Mathproven's public key, and never sent anywhere." });
