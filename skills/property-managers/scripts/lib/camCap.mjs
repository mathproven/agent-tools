// Mathproven agent tools 0.1.10. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  CheckList,
  assertCents,
  formatUSD,
  sum
} from "./money.mjs";

// packages/core/src/property/camCap.ts
var CAM_CAP_TYPES = ["cumulative-compounding", "cumulative-simple", "noncumulative-compounding", "noncumulative-simple"];
var CAM_CAP_TYPE_LABELS = {
  "cumulative-compounding": "Cumulative, compounding",
  "cumulative-simple": "Cumulative, non-compounding",
  "noncumulative-compounding": "Non-cumulative, compounding",
  "noncumulative-simple": "Non-cumulative, non-compounding"
};
var camCapIsCumulative = (t) => t === "cumulative-compounding" || t === "cumulative-simple";
var isCompounding = (t) => t === "cumulative-compounding" || t === "noncumulative-compounding";
var MAX_YEARS = 30;
var MAX_INCREASE_BP = 1e5;
function mulDivRound(a, num, den) {
  const n = a * num;
  const negative = n < 0n !== den < 0n;
  const an = n < 0n ? -n : n;
  const ad = den < 0n ? -den : den;
  let q = an / ad;
  if (2n * (an % ad) >= ad) q += 1n;
  if (q > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("An amount is too large to work with.");
  const result = Number(q);
  return negative && result !== 0 ? -result : result;
}
function validate(input) {
  assertCents(input.baseControllable, "base-year controllable expenses");
  if (input.baseControllable < 0) throw new Error("Base-year controllable expenses cannot be negative.");
  if (!Number.isSafeInteger(input.increaseBp) || input.increaseBp < 0 || input.increaseBp > MAX_INCREASE_BP) {
    throw new Error("The allowed increase must be a percentage from 0 to 1,000 a year.");
  }
  if (!CAM_CAP_TYPES.includes(input.type)) throw new Error("The cap type must be cumulative or non-cumulative, compounding or non-compounding.");
  if (!Array.isArray(input.years) || input.years.length === 0) throw new Error("Enter at least one year after the base year.");
  if (input.years.length > MAX_YEARS) throw new Error(`At most ${MAX_YEARS} years after the base year can be worked out.`);
  input.years.forEach((y, i) => {
    const name = y.label || `Year ${i + 1}`;
    assertCents(y.controllable, `controllable expenses for ${name}`);
    assertCents(y.uncontrollable, `uncontrollable expenses for ${name}`);
    if (y.controllable < 0) throw new Error(`Controllable expenses for ${name} are negative. Enter zero or more.`);
    if (y.uncontrollable < 0) throw new Error(`Uncontrollable expenses for ${name} are negative. Enter zero or more.`);
  });
  if (input.tenantShareBp !== void 0 && (!Number.isSafeInteger(input.tenantShareBp) || input.tenantShareBp < 0 || input.tenantShareBp > 1e4)) {
    throw new Error("The tenant share must be a percentage from 0 to 100.");
  }
}
function runType(input, type) {
  const B = BigInt(input.baseControllable);
  const r = BigInt(input.increaseBp);
  const step = mulDivRound(B, r, 10000n);
  const caps = [];
  const billed = [];
  const yoy = [];
  let prior = input.baseControllable;
  let growth = 1n;
  let scale = 1n;
  input.years.forEach((y, i) => {
    const n = i + 1;
    growth *= 10000n + r;
    scale *= 10000n;
    const yearOverYear = isCompounding(type) ? mulDivRound(BigInt(prior), 10000n + r, 10000n) : prior + step;
    let cap;
    if (type === "cumulative-compounding") cap = mulDivRound(B, growth, scale);
    else if (type === "cumulative-simple") cap = input.baseControllable + mulDivRound(B, r * BigInt(n), 10000n);
    else cap = yearOverYear;
    const b = Math.min(y.controllable, cap);
    caps.push(cap);
    billed.push(b);
    yoy.push(yearOverYear);
    prior = b;
  });
  return { caps, billed, yoy };
}
function computeCamCap(input) {
  validate(input);
  const run = runType(input, input.type);
  const share = input.tenantShareBp;
  let room = 0;
  const years = input.years.map((y, i) => {
    const cap = run.caps[i];
    const billed = run.billed[i];
    const recoverable = y.uncontrollable + billed;
    const carried = camCapIsCumulative(input.type) ? Math.min(room, Math.max(0, billed - run.yoy[i])) : 0;
    room += cap - billed - carried;
    return {
      ...y,
      n: i + 1,
      cap,
      billedControllable: billed,
      excess: y.controllable - billed,
      unusedRoom: cap - billed,
      carriedRoomUsed: carried,
      recoverable,
      tenantShare: share === void 0 ? null : mulDivRound(BigInt(recoverable), BigInt(share), 10000n)
    };
  });
  const comparison = CAM_CAP_TYPES.map((type) => {
    const t = runType(input, type);
    const billed = sum(t.billed);
    return { type, lastCap: t.caps[t.caps.length - 1], billedControllable: billed, excess: sum(input.years.map((y) => y.controllable)) - billed };
  });
  const result = {
    input,
    baseIncrease: mulDivRound(BigInt(input.baseControllable), BigInt(input.increaseBp), 10000n),
    years,
    totals: {
      controllable: sum(years.map((y) => y.controllable)),
      uncontrollable: sum(years.map((y) => y.uncontrollable)),
      billedControllable: sum(years.map((y) => y.billedControllable)),
      excess: sum(years.map((y) => y.excess)),
      carriedRoomUsed: sum(years.map((y) => y.carriedRoomUsed)),
      recoverable: sum(years.map((y) => y.recoverable)),
      tenantShare: share === void 0 ? null : sum(years.map((y) => y.tenantShare ?? 0))
    },
    comparison
  };
  return { ...result, checks: verifyCamCap(result) };
}
function halfUp(base, num, den) {
  return (2n * base * num + den) / (2n * den);
}
function isRounded(amount, base, num, den) {
  return BigInt(amount) === halfUp(base, num, den);
}
function typeAgain(input, type) {
  const B = BigInt(input.baseControllable);
  const rate = BigInt(input.increaseBp);
  const step = halfUp(B, rate, 10000n);
  let prior = B;
  let lastCap = 0n;
  let billed = 0n;
  input.years.forEach((y, i) => {
    const n = BigInt(i + 1);
    let cap;
    if (type === "cumulative-compounding") cap = halfUp(B, (10000n + rate) ** n, 10000n ** n);
    else if (type === "cumulative-simple") cap = B + halfUp(B * n, rate, 10000n);
    else if (type === "noncumulative-compounding") cap = halfUp(prior, 10000n + rate, 10000n);
    else cap = prior + step;
    const c = BigInt(y.controllable);
    const b = c < cap ? c : cap;
    billed += b;
    prior = b;
    lastCap = cap;
  });
  return { lastCap, billed };
}
function verifyCamCap(r) {
  const input = r.input;
  const checks = new CheckList();
  const B = BigInt(input.baseControllable);
  const rate = BigInt(input.increaseBp);
  const type = input.type;
  const ys = r.years;
  const changed = input.years.flatMap((y, i) => {
    const o = ys[i];
    return o && o.label === y.label && o.controllable === y.controllable && o.uncontrollable === y.uncontrollable && o.n === i + 1 ? [] : [y.label || `Year ${i + 1}`];
  });
  checks.that("years-as-entered", "Every year entered is here, in order, with the amounts entered", changed.length === 0 && ys.length === input.years.length, `Years changed or missing: ${changed.join(", ") || `${ys.length} years for ${input.years.length} entered`}`);
  checks.that("base-increase", "Increase a year on the base = base-year controllable × the allowed increase, to the cent", isRounded(r.baseIncrease, B, rate, 10000n), `${formatUSD(r.baseIncrease)} is not the base × the increase`);
  const badCaps = [];
  let exactNum = B;
  let exactDen = 1n;
  ys.forEach((y, i) => {
    exactNum *= 10000n + rate;
    exactDen *= 10000n;
    const prior = BigInt(i === 0 ? input.baseControllable : ys[i - 1].billedControllable);
    let ok;
    if (type === "cumulative-compounding") ok = isRounded(y.cap, exactNum, 1n, exactDen);
    else if (type === "cumulative-simple") ok = isRounded(y.cap - input.baseControllable, B * BigInt(i + 1), rate, 10000n);
    else if (type === "noncumulative-compounding") ok = isRounded(y.cap, prior, 10000n + rate, 10000n);
    else ok = BigInt(y.cap) === prior + BigInt(r.baseIncrease);
    if (!ok) badCaps.push(y.label || `Year ${i + 1}`);
  });
  const capRule = {
    "cumulative-compounding": "Each cap = base-year controllable × (1 + increase) for each year since the base, rounded once",
    "cumulative-simple": "Each cap = base-year controllable + the base × the increase × years since the base",
    "noncumulative-compounding": "Each cap = the prior year's billed controllable × (1 + increase)",
    "noncumulative-simple": "Each cap = the prior year's billed controllable + the base × the increase"
  };
  checks.that("caps", capRule[type], badCaps.length === 0, `Caps that do not follow the rule: ${badCaps.join(", ")}`);
  const badYears = ys.filter(
    (y) => y.billedControllable !== Math.min(y.controllable, y.cap) || y.excess !== y.controllable - y.billedControllable || y.unusedRoom !== y.cap - y.billedControllable || y.recoverable !== y.uncontrollable + y.billedControllable || y.excess < 0 || y.unusedRoom < 0
  ).map((y) => y.label);
  checks.that("year-arithmetic", "Each year: billed = the lesser of controllable and the cap, billed + excess = controllable, uncontrollable + billed = recoverable", badYears.length === 0, `Years that do not add up: ${badYears.join(", ")}`);
  const badCarried = ys.filter((y, i) => {
    if (!camCapIsCumulative(type)) return y.carriedRoomUsed !== 0;
    const left = BigInt(sum(ys.slice(0, i).map((e) => e.cap - e.billedControllable - e.carriedRoomUsed)));
    const prior = BigInt(i === 0 ? input.baseControllable : ys[i - 1].billedControllable);
    const yoy = type === "cumulative-compounding" ? halfUp(prior, 10000n + rate, 10000n) : prior + halfUp(B, rate, 10000n);
    const over = BigInt(y.billedControllable) - yoy;
    const used = over > 0n ? over < left ? over : left : 0n;
    return BigInt(y.carriedRoomUsed) !== used;
  }).map((y) => y.label);
  checks.that("carried-room", "Room carried from earlier years and used = billed above a year-over-year cap, at most the room earlier years left unused (cumulative caps only)", badCarried.length === 0, `Years whose carried room does not match: ${badCarried.join(", ")}`);
  const t = r.totals;
  const controllable = sum(input.years.map((y) => y.controllable));
  const uncontrollable = sum(input.years.map((y) => y.uncontrollable));
  checks.cents("controllable-total", "Controllable expenses total = the years entered, added up", controllable, t.controllable);
  checks.cents("billed-plus-excess", "Billed controllable + excess not billed = controllable expenses, over all years", controllable, t.billedControllable + t.excess);
  checks.cents("recoverable-two-ways", "Recoverable total = uncontrollable + controllable − excess, from the totals", uncontrollable + controllable - t.excess, t.recoverable);
  const shown = [
    ["uncontrollable", t.uncontrollable, uncontrollable],
    ["billed controllable", t.billedControllable, sum(ys.map((y) => y.billedControllable))],
    ["excess", t.excess, sum(ys.map((y) => y.excess))],
    ["carried room used", t.carriedRoomUsed, sum(ys.map((y) => y.carriedRoomUsed))],
    ["recoverable", t.recoverable, sum(ys.map((y) => y.recoverable))],
    ["tenant share", t.tenantShare, input.tenantShareBp === void 0 ? null : sum(ys.map((y) => y.tenantShare ?? 0))]
  ];
  const wrong = shown.filter(([, a, b]) => a !== b).map(([name]) => name);
  checks.that("summary-totals", "The summary totals match the years", wrong.length === 0, `Totals that do not match: ${wrong.join(", ")}`);
  if (input.tenantShareBp !== void 0) {
    const s = BigInt(input.tenantShareBp);
    const off = ys.filter((y) => y.tenantShare === null || !isRounded(y.tenantShare, BigInt(y.recoverable), s, 10000n)).map((y) => y.label);
    checks.that("tenant-share", "Each year's tenant share = recoverable × the tenant's share, to the cent", off.length === 0, `Shares that do not match: ${off.join(", ")}`);
  } else {
    checks.that("tenant-share", "No tenant share is shown when none is entered", ys.every((y) => y.tenantShare === null) && t.tenantShare === null, "A tenant share is shown with no share entered");
  }
  const mine = r.comparison.find((c) => c.type === type);
  checks.that(
    "comparison-matches",
    "The comparison row for the chosen type matches the years shown",
    !!mine && mine.billedControllable === t.billedControllable && mine.excess === t.excess && mine.lastCap === (ys[ys.length - 1]?.cap ?? -1),
    "The chosen type in the comparison does not match the years shown"
  );
  const badRows = CAM_CAP_TYPES.filter((type2) => {
    const c = r.comparison.find((x) => x.type === type2);
    if (!c) return true;
    const again = typeAgain(input, type2);
    return BigInt(c.billedControllable) !== again.billed || BigInt(c.lastCap) !== again.lastCap || c.billedControllable + c.excess !== controllable;
  }).map((type2) => CAM_CAP_TYPE_LABELS[type2]);
  checks.that("comparison-rows", "Each type in the comparison is worked out again from its own rule, and billed + excess = controllable expenses", badRows.length === 0 && r.comparison.length === CAM_CAP_TYPES.length, `Rows that do not match their rule: ${badRows.join(", ") || "a type is missing"}`);
  checks.that("increase-entered", "An allowed increase is entered", input.increaseBp > 0, "The allowed increase is 0%, so every cap equals the base year (or the prior year billed)", "warning");
  checks.that("base-entered", "Base-year controllable expenses are entered", input.baseControllable > 0, "Base-year controllable expenses are zero, so the caps are zero", "warning");
  if (!camCapIsCumulative(type)) {
    const lost = sum(ys.slice(0, -1).map((y) => y.unusedRoom));
    checks.that("room-lost", "No room under the cap is lost before the last year", lost === 0, `Under a non-cumulative cap, ${formatUSD(lost)} of room under the caps is lost before the last year: a low year lowers the caps after it`, "warning");
  }
  return checks.all;
}

export {
  CAM_CAP_TYPES,
  CAM_CAP_TYPE_LABELS,
  camCapIsCumulative,
  computeCamCap,
  verifyCamCap
};
