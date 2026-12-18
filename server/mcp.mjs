#!/usr/bin/env node
// Mathproven agent tools 0.1.13. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  TRUCKING,
  TRUCKING_NOT_FOR_AGENTS
} from "./lib/trucking.mjs";
import {
  CRYPTO,
  CRYPTO_NOT_FOR_AGENTS
} from "./lib/crypto.mjs";
import "./lib/input.mjs";
import {
  NONPROFITS,
  NONPROFITS_NOT_FOR_AGENTS
} from "./lib/nonprofits.mjs";
import "./lib/gifts.mjs";
import {
  BOOKKEEPING,
  BOOKKEEPING_NOT_FOR_AGENTS
} from "./lib/bookkeeping.mjs";
import "./lib/citiExport.mjs";
import "./lib/amexExport.mjs";
import "./lib/appleCardExport.mjs";
import "./lib/cardExportChecks.mjs";
import "./lib/groupTotals.mjs";
import "./lib/bankRecWorkbook.mjs";
import "./lib/escheatList.mjs";
import "./lib/duplicatesCheck.mjs";
import "./lib/pettyCash.mjs";
import "./lib/bankExport.mjs";
import "./lib/sheetTotals.mjs";
import "./lib/dormancyPeriods.mjs";
import "./lib/recDifference.mjs";
import "./lib/bankRec.mjs";
import "./lib/cardRec.mjs";
import "./lib/duplicates.mjs";
import {
  PROPERTY_MANAGEMENT,
  PROPERTY_MANAGEMENT_NOT_FOR_AGENTS
} from "./lib/property-management.mjs";
import "./lib/camGrossUp.mjs";
import "./lib/strPayout.mjs";
import {
  CONSTRUCTION,
  CONSTRUCTION_NOT_FOR_AGENTS
} from "./lib/construction.mjs";
import "./lib/payappcheck.mjs";
import "./lib/lienWaiver.mjs";
import "./lib/promptPay.mjs";
import "./lib/percent.mjs";
import {
  GENERAL
} from "./lib/general.mjs";
import {
  INSURANCE_COMMISSIONS,
  INSURANCE_COMMISSIONS_NOT_FOR_AGENTS
} from "./lib/insurance-commissions.mjs";
import "./lib/surplusLinesStampingFees.mjs";
import "./lib/missingCommissions.mjs";
import "./lib/surplusLinesTax.mjs";
import {
  refIsDay
} from "./lib/sourced.mjs";
import {
  LAW_TRUST,
  LAW_TRUST_NOT_FOR_AGENTS
} from "./lib/law-trust.mjs";
import {
  ECOMMERCE,
  ECOMMERCE_NOT_FOR_AGENTS
} from "./lib/ecommerce.mjs";
import "./lib/stripePayouts.mjs";
import {
  ecSplitTextRows
} from "./lib/cells.mjs";
import "./lib/layouts.mjs";
import "./lib/usStates.mjs";
import "./lib/cells-2.mjs";
import {
  toCsv
} from "./lib/csv.mjs";
import "./lib/templates.mjs";
import {
  isVerified,
  present
} from "./lib/present.mjs";
import {
  readXlsx,
  writeXlsx
} from "./lib/fflate.mjs";
import {
  AgentInputError,
  beginColumnLog,
  checkValue,
  takeColumnLog
} from "./lib/sheets.mjs";
import "./lib/calendarDays.mjs";
import "./lib/sheetCells.mjs";
import "./lib/reconcile.mjs";
import "./lib/sheetInput.mjs";
import {
  certificateText,
  certify,
  failures,
  passedAll
} from "./lib/money.mjs";

// packages/agents/src/mcp.ts
import { webcrypto } from "node:crypto";

// packages/agents/src/countFile.ts
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
var TOOL_NAME = /^[a-z][a-z0-9_]{0,63}$/;
function countFilePath(pluginData, home = homedir()) {
  const data = (pluginData ?? "").trim();
  if (data !== "") return join(data, "runs.json");
  return join(home, ".mathproven", "runs.json");
}
function readCounts(path, month) {
  const empty = { month, runs: {} };
  if (!existsSync(path)) return empty;
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return empty;
  }
  if (typeof parsed !== "object" || parsed === null) return empty;
  const data = parsed;
  if (data.month !== month || typeof data.runs !== "object" || data.runs === null) return empty;
  const runs = {};
  for (const [tool, n] of Object.entries(data.runs)) {
    if (TOOL_NAME.test(tool) && Number.isSafeInteger(n) && n > 0) runs[tool] = n;
  }
  return { month, runs };
}
function writeCounts(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  try {
    writeFileSync(temp, `${JSON.stringify(data)}
`, "utf8");
    renameSync(temp, path);
  } catch (err) {
    try {
      rmSync(temp, { force: true });
    } catch {
    }
    throw err;
  }
}
var FileRunCounter = class {
  constructor(path) {
    this.path = path;
  }
  used(tool, month) {
    return readCounts(this.path, month).runs[tool] ?? 0;
  }
  add(tool, month) {
    const data = readCounts(this.path, month);
    data.runs[tool] = (data.runs[tool] ?? 0) + 1;
    try {
      writeCounts(this.path, data);
    } catch {
    }
  }
};

// packages/agents/src/files.ts
import { existsSync as existsSync2, readFileSync as readFileSync2, statSync, writeFileSync as writeFileSync2 } from "node:fs";
import { basename, dirname as dirname2, extname, resolve } from "node:path";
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
  if (!v.includes(",") || existsSync2(v)) return false;
  const pathLike = /\.(csv|xlsx|xls|txt|tsv)$/i.test(v) || /[\\/]/.test(v);
  return !pathLike;
}
function readFileArgument(value) {
  if (looksLikeCsvText(value)) return fromCsvText(value, "pasted CSV");
  const path = resolve(value.trim());
  if (!existsSync2(path)) throw new AgentInputError(`No file at "${value}". Give the path to a .csv or .xlsx file on this computer, or the CSV text itself.`);
  const st = statSync(path);
  if (!st.isFile()) throw new AgentInputError(`"${value}" is a folder, not a file.`);
  if (st.size > MAX_FILE_BYTES) throw new AgentInputError(`"${basename(path)}" is larger than 50 MB.`);
  const ext = extname(path).toLowerCase();
  const name = basename(path);
  if (ext === ".csv" || ext === ".txt" || ext === ".tsv") return fromCsvText(readFileSync2(path, "utf8"), name);
  if (ext === ".xlsx") {
    let sheets;
    const workbook = new Uint8Array(readFileSync2(path));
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
  if (existsSync2(full)) return `A file is already at "${full}". Give a new file name; nothing was replaced.`;
  if (!existsSync2(dirname2(full))) return `The folder "${dirname2(full)}" does not exist, so nothing could be saved there.`;
  return "";
}
function saveFile(path, bytes) {
  const full = resolve(path.trim());
  if (existsSync2(full)) throw new AgentInputError(`A file is already at "${full}". Give a new file name; nothing was replaced.`);
  writeFileSync2(full, bytes, { flag: "wx" });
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

// packages/agents/src/mcp.ts
var LEGACY_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
var MODERN_VERSIONS = ["2026-07-28"];
var SUPPORTED_VERSIONS = [...MODERN_VERSIONS, ...LEGACY_VERSIONS];
var SERVER_NAME = "mathproven";
var SERVER_TITLE = "Mathproven";
var META_VERSION = "io.modelcontextprotocol/protocolVersion";
var META_SERVER_INFO = "io.modelcontextprotocol/serverInfo";
var LIST_TTL_MS = 36e5;
var ERRORS = { parse: -32700, invalidRequest: -32600, methodNotFound: -32601, invalidParams: -32602, internal: -32603, unsupportedVersion: -32022 };
function inputProperty(input) {
  const base = { title: input.label, description: input.description };
  switch (input.kind) {
    case "files":
      return { type: "array", ...base, items: { type: "string" } };
    case "amounts":
      return { type: "array", ...base, items: { type: "string" } };
    case "choice":
      return { type: "string", ...base, enum: [...input.choices ?? []] };
    case "boolean":
      return { type: "boolean", ...base };
    case "year":
      return { type: "string", ...base, pattern: "^[0-9]{4}$" };
    case "date":
      return { type: "string", ...base, pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$" };
    case "file":
    case "amount":
    case "number":
    case "text":
      return { type: "string", ...base };
  }
}
function inputSchema(entry) {
  const properties = {};
  const required = [];
  for (const input of inputsOf(entry)) {
    properties[input.name] = inputProperty(input);
    if (input.required) required.push(input.name);
  }
  return { type: "object", properties, required, additionalProperties: false };
}
function toolOf(entry) {
  return {
    name: entry.name,
    title: entry.title,
    description: entry.description,
    inputSchema: inputSchema(entry),
    annotations: { title: entry.title, readOnlyHint: true, destructiveHint: false, openWorldHint: false }
  };
}
function settingValue(value) {
  const v = (value ?? "").trim();
  return /^\$\{[^}]*\}$/.test(v) ? "" : v;
}
function serverSettings() {
  const pluginKey = settingValue(process.env.CLAUDE_PLUGIN_OPTION_MATHPROVEN_KEY);
  const appKey = settingValue(process.env.MATHPROVEN_KEY);
  const pluginData = settingValue(process.env.CLAUDE_PLUGIN_DATA);
  return { key: pluginKey || appKey, pluginData };
}
function serverInstructions(entries2, titles = {}) {
  const named = (section) => titles[section] ?? section.replace(/[-_]+/g, " ");
  const tools = entries2.filter((e) => e.kind !== "lookup");
  const lookups = entries2.filter((e) => e.kind === "lookup");
  const sections = [...new Set(tools.map((e) => e.section))].map((s) => `${named(s)} (${tools.filter((e) => e.section === s).length})`);
  const lines = [
    `Mathproven's checked-math tools, run on this computer: ${tools.length} tool${tools.length === 1 ? "" : "s"} by section, ${sections.join(", ")}.`,
    "Each tool recomputes its result a second way and returns it with a reconciliation certificate, or says NOT VERIFIED and names the check that failed."
  ];
  if (lookups.length > 0) {
    const subjects = lookups.map((e) => e.subject ?? e.title);
    lines.push(`It also holds ${lookups.length} lookup table${lookups.length === 1 ? "" : "s"}, each answer with its citation and official source: ${subjects.join("; ")}.`);
  }
  lines.push("It reads only the files a call names and its own count of the month's free runs, and sends nothing anywhere.");
  return lines.join(" ");
}
function errorMessage(id, code, message, data) {
  return { jsonrpc: "2.0", id, error: data === void 0 ? { code, message } : { code, message, data } };
}
function isId(v) {
  return typeof v === "string" || typeof v === "number" && Number.isFinite(v);
}
function ensureWebCrypto() {
  const g = globalThis;
  if (!g.crypto || !g.crypto.subtle) Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true, writable: true });
}
var McpServer = class {
  constructor(options) {
    this.options = options;
    this.version = options.version ?? AGENTS_VERSION;
    this.instructions = options.instructions ?? serverInstructions(options.entries, options.sectionTitles);
    const settings = options.settings ?? serverSettings();
    this.key = settingValue(settings.key);
    this.counter = options.counter ?? new FileRunCounter(countFilePath(settingValue(settings.pluginData)));
    this.now = options.now ?? (() => /* @__PURE__ */ new Date());
    this.byName = new Map(options.entries.map((e) => [e.name, e]));
    this.tools = options.entries.map(toolOf);
  }
  tools;
  byName;
  version;
  key;
  counter;
  now;
  /** What the server holds, sent as `instructions` (serverInstructions). */
  instructions;
  serverInfo() {
    return { name: SERVER_NAME, title: SERVER_TITLE, version: this.version };
  }
  /** The answer to one parsed message, or null for a notification (nothing is sent back). */
  async handle(raw) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return errorMessage(null, ERRORS.invalidRequest, "Invalid request: each message must be one JSON-RPC object.");
    const req = raw;
    const hasId = "id" in req && req.id !== void 0;
    if (typeof req.method !== "string") {
      if (!hasId || "result" in req || "error" in req) return null;
      return errorMessage(isId(req.id) ? req.id : null, ERRORS.invalidRequest, 'Invalid request: "method" is missing.');
    }
    if (!hasId) return null;
    if (!isId(req.id)) return errorMessage(null, ERRORS.invalidRequest, 'Invalid request: "id" must be a string or a number.');
    const id = req.id;
    const params = typeof req.params === "object" && req.params !== null && !Array.isArray(req.params) ? req.params : {};
    const meta = typeof params._meta === "object" && params._meta !== null ? params._meta : {};
    const asked = meta[META_VERSION];
    const modern = asked !== void 0;
    if (modern && !MODERN_VERSIONS.includes(asked)) {
      return errorMessage(id, ERRORS.unsupportedVersion, "Unsupported protocol version", { supported: [...SUPPORTED_VERSIONS], requested: asked });
    }
    const done = (result, cached = false) => {
      if (!modern) return { jsonrpc: "2.0", id, result };
      const extra = cached ? { ttlMs: LIST_TTL_MS, cacheScope: "public" } : {};
      return { jsonrpc: "2.0", id, result: { resultType: "complete", ...result, ...extra, _meta: { [META_SERVER_INFO]: this.serverInfo() } } };
    };
    try {
      switch (req.method) {
        case "initialize": {
          const wanted = params.protocolVersion;
          const protocolVersion = typeof wanted === "string" && LEGACY_VERSIONS.includes(wanted) ? wanted : LEGACY_VERSIONS[0];
          return { jsonrpc: "2.0", id, result: { protocolVersion, capabilities: { tools: { listChanged: false } }, serverInfo: this.serverInfo(), instructions: this.instructions } };
        }
        case "server/discover":
          return {
            jsonrpc: "2.0",
            id,
            result: { resultType: "complete", supportedVersions: [...SUPPORTED_VERSIONS], capabilities: { tools: {} }, instructions: this.instructions, _meta: { [META_SERVER_INFO]: this.serverInfo() }, ttlMs: LIST_TTL_MS, cacheScope: "public" }
          };
        case "ping":
          return done({});
        case "tools/list":
          return done({ tools: this.tools }, true);
        case "tools/call":
          return done(await this.call(params));
        default:
          return errorMessage(id, ERRORS.methodNotFound, `Method not found: "${req.method}". This server answers initialize, server/discover, ping, tools/list and tools/call.`);
      }
    } catch (err) {
      if (err instanceof ParamsError) return errorMessage(id, ERRORS.invalidParams, err.message);
      return errorMessage(id, ERRORS.internal, "The server could not answer this request.");
    }
  }
  /** One tool call: the runner's outcome as text and as structured content. */
  async call(params) {
    const name = params.name;
    if (typeof name !== "string" || name === "") throw new ParamsError('tools/call needs "name": the tool to run.');
    const entry = this.byName.get(name);
    if (!entry) throw new ParamsError(`Unknown tool: "${name}". The tools are the ones tools/list gives.`);
    const args = params.arguments ?? {};
    if (typeof args !== "object" || args === null || Array.isArray(args)) {
      const text = `Mathproven, ${entry.title}: not run. The arguments must be an object of named inputs.`;
      return { content: [{ type: "text", text }], structuredContent: { tool: entry.name, verified: false, refused: true, message: text }, isError: true };
    }
    ensureWebCrypto();
    const ctx = {
      now: this.now(),
      ref: this.options.ref,
      version: this.version,
      readFile: readFileArgument,
      saveProblem,
      writeFile: saveFile,
      counter: this.counter,
      ...this.key !== "" ? { key: this.key } : {}
    };
    const outcome = await runEntry(entry, args, ctx);
    const structuredContent = outcome.structured ?? { tool: entry.name, verified: false, refused: true, message: outcome.text };
    return { content: [{ type: "text", text: outcome.text }], structuredContent, isError: !outcome.ok };
  }
  /** The answer to one line of input: one message, a batch (an array, answered as an array), or a parse error. */
  async handleLine(line) {
    const text = line.trim();
    if (text === "") return null;
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return errorMessage(null, ERRORS.parse, "Parse error: a message must be one JSON object on one line.");
    }
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) return errorMessage(null, ERRORS.invalidRequest, "Invalid request: an empty batch.");
      const out = [];
      for (const item of parsed) {
        const answer = await this.handle(item);
        if (answer) out.push(answer);
      }
      return out.length > 0 ? out : null;
    }
    return this.handle(parsed);
  }
};
var ParamsError = class extends Error {
};
var MAX_LINE_CHARS = 64 * 1024 * 1024;
var TOO_LONG = {
  jsonrpc: "2.0",
  id: null,
  error: { code: ERRORS.invalidRequest, message: "Invalid request: a message longer than 64 MiB was refused. Give a large file by its path, not as text." }
};
function startMcpServer(options, streams = { input: process.stdin, output: process.stdout }) {
  const server = new McpServer(options);
  let buffer = "";
  let dropping = false;
  let queue = Promise.resolve();
  const send = (answer) => {
    if (!answer) return;
    try {
      streams.output.write(`${JSON.stringify(answer)}
`);
    } catch {
    }
  };
  const take = (line) => {
    queue = queue.then(async () => send(await server.handleLine(line))).catch(() => void 0);
  };
  const refuseLong = () => {
    queue = queue.then(() => send(TOO_LONG)).catch(() => void 0);
  };
  return new Promise((resolveDone) => {
    streams.input.setEncoding?.("utf8");
    streams.input.on("data", (chunk) => {
      buffer += typeof chunk === "string" ? chunk : chunk.toString("utf8");
      let at = buffer.indexOf("\n");
      while (at >= 0) {
        if (dropping) dropping = false;
        else if (at > MAX_LINE_CHARS) refuseLong();
        else take(buffer.slice(0, at));
        buffer = buffer.slice(at + 1);
        at = buffer.indexOf("\n");
      }
      if (buffer.length > MAX_LINE_CHARS) {
        if (!dropping) refuseLong();
        dropping = true;
        buffer = "";
      }
    });
    streams.input.on("end", () => {
      if (!dropping && buffer.trim() !== "") take(buffer);
      buffer = "";
      void queue.then(() => resolveDone());
    });
  });
}
function runMcpProcess(options) {
  process.stdout.on("error", () => void 0);
  try {
    void startMcpServer(options);
  } catch (err) {
    process.stderr.write(`Mathproven MCP server could not start: ${err instanceof Error ? err.message : "unknown reason"}
`);
    process.exitCode = 1;
  }
}

// packages/agents/src/tables/index.ts
var MEMBER_SHAPE = /^(?:[A-Za-z]{1,3}|\d{4}-[A-Za-z]{1,3})$/;
var DAY_SHAPE = /^\d{4}-\d{2}-\d{2}$/;
var SITE = "https://mathproven.com";
var NOT_ZERO = /* @__PURE__ */ (() => 'Missing means the table has no row for it, not a figure of zero or "none".')();
var sentence = /* @__PURE__ */ (() => ((s) => {
  const t = s.trim();
  return t === "" || /[.!?]$/.test(t) ? t : `${t}.`;
}))();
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
var AGENT_TABLES = [];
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

// packages/agents/src/registry/index.ts
var TOOL_ENTRIES = [
  ...GENERAL,
  ...NONPROFITS,
  ...TRUCKING,
  ...CRYPTO,
  ...BOOKKEEPING,
  ...CONSTRUCTION,
  ...ECOMMERCE,
  ...INSURANCE_COMMISSIONS,
  ...LAW_TRUST,
  ...PROPERTY_MANAGEMENT
];
var ENTRIES = [...TOOL_ENTRIES, ...lookupEntries()];
var NOT_FOR_AGENTS = [
  ...NONPROFITS_NOT_FOR_AGENTS,
  ...TRUCKING_NOT_FOR_AGENTS,
  ...CRYPTO_NOT_FOR_AGENTS,
  ...BOOKKEEPING_NOT_FOR_AGENTS,
  ...CONSTRUCTION_NOT_FOR_AGENTS,
  ...ECOMMERCE_NOT_FOR_AGENTS,
  ...INSURANCE_COMMISSIONS_NOT_FOR_AGENTS,
  ...LAW_TRUST_NOT_FOR_AGENTS,
  ...PROPERTY_MANAGEMENT_NOT_FOR_AGENTS
];

// mp-entry:mp-entry:main
var all = [...ENTRIES];
var entries = all.filter((e) => e.kind !== "lookup");
runMcpProcess({ entries, ref: "marketplace-claude-plugin", version: "0.1.13", sectionTitles: { "general": "prove the math", "nonprofits": "nonprofits and churches", "trucking": "trucking fuel tax", "crypto": "crypto proceeds and gains", "bookkeeping": "bookkeepers and accountants", "construction": "construction subcontractors", "ecommerce": "E-commerce sellers", "insurance-commissions": "insurance agency commissions", "law-trust": "law firm trust accounts", "property-management": "property managers" } });
