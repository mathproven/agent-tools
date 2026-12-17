// Mathproven agent tools 0.1.12. Copyright 2026 OpenSlot LLC; see LICENSE and THIRD-PARTY-NOTICES.md.
// Built by scripts/build-plugin.mjs with esbuild from the TypeScript source of Mathproven's core and agents
// packages: bundled, not minified. Each "// packages/..." line names the source file of the code after it.
// It makes no network request and sends nothing anywhere.
import {
  pmCellToCents,
  pmCellToIsoDate
} from "./sheetCells.mjs";
import {
  scaledFormat,
  scaledParse,
  sheetCell,
  sheetDataRows,
  sheetGuessColumns,
  sheetIsTotalWord,
  sheetNormalizeHeader
} from "./sheetInput.mjs";
import {
  CheckList
} from "./money.mjs";

// packages/core/src/crypto/input.ts
var CX_QUANTITY_PLACES = 8;
var CX_TRADE_ROLES = ["date", "type", "asset", "quantity", "amount", "fee", "basis", "account"];
var CX_TRADE_LABELS = {
  date: "Date (and time)",
  type: "Type (buy or sell)",
  asset: "Asset",
  quantity: "Quantity",
  amount: "Total cost or proceeds",
  fee: "Fee",
  basis: "Cost basis listed for a sale",
  account: "Account or wallet"
};
var SYNONYMS = {
  date: ["timestamp", "date", "date time", "time", "date sold", "transaction date", "trade date", "datetime", "date utc", "timestamp utc"],
  type: ["transaction type", "type", "side", "action", "operation", "trade type"],
  asset: ["asset", "currency", "coin", "symbol", "ticker", "base asset", "base currency", "token"],
  quantity: ["quantity transacted", "quantity", "amount of asset", "units", "qty", "size", "volume", "quantity sold"],
  amount: ["proceeds", "total", "subtotal", "total usd", "usd amount", "gross proceeds", "value usd", "cost", "amount usd", "amount"],
  fee: ["fee", "fees", "fee usd", "fees usd", "commission", "fees and or spread"],
  basis: ["cost basis", "basis", "cost basis usd"],
  account: ["account", "wallet", "exchange", "portfolio", "source", "account name"]
};
var SUBTOTAL_FIRST = {
  ...SYNONYMS,
  amount: ["proceeds", "subtotal", "usd subtotal", "total", "total usd", "usd amount", "gross proceeds", "value usd", "cost", "amount usd", "amount"]
};
function isPriceOrRate(header) {
  return header.includes("%") || /\b(?:prices?|rates?|bps|basis points?|percent|percentage|pct)\b/.test(sheetNormalizeHeader(header));
}
function guessWith(rows, synonyms, atHeaderRow) {
  const look = Math.max(20, (atHeaderRow ?? 0) + 1);
  let masked = rows.map((r, i) => i < look ? r.map((cell) => isPriceOrRate(cell) ? "" : cell) : r);
  let m = sheetGuessColumns(masked, CX_TRADE_ROLES, synonyms, atHeaderRow);
  for (let tries = 0; tries < (masked[m.headerRow]?.length ?? 0) && m.columns.fee >= 0; tries++) {
    const { headerRow, columns } = m;
    if (!/\b(?:sub)?totals?\b/.test(sheetNormalizeHeader(masked[headerRow]?.[columns.fee] ?? ""))) break;
    masked = masked.map((r, i) => i === headerRow ? r.map((cell, j) => j === columns.fee ? "" : cell) : r);
    m = sheetGuessColumns(masked, CX_TRADE_ROLES, synonyms, headerRow);
  }
  return m;
}
function cxGuessTradeColumns(rows, atHeaderRow) {
  for (let i = atHeaderRow ?? 0; i < (atHeaderRow === void 0 ? Math.min(rows.length, 20) : atHeaderRow + 1); i++) {
    const exchange = cxExchangeLayout(rows, i);
    if (exchange && exchange.id !== "ledger") return { headerRow: i, columns: { ...exchange.mapping } };
  }
  const subtotalFirst = guessWith(rows, SUBTOTAL_FIRST, atHeaderRow);
  if (subtotalFirst.columns.fee >= 0 || cxTradeLayout(rows, subtotalFirst.headerRow)) return subtotalFirst;
  return guessWith(rows, SYNONYMS, atHeaderRow);
}
function cxTradeLayout(rows, headerRow) {
  const names = (rows[headerRow] ?? []).map(sheetNormalizeHeader);
  const at = (re) => names.findIndex((n) => re.test(n));
  const has = (re) => at(re) >= 0;
  const subtotal = at(/^(?:[a-z]{3} )?subtotal$/);
  const total = at(/^(?:[a-z]{3} )?total inclusive of fees\b/);
  const notes = at(/^notes$/);
  if (!(has(/^timestamp$/) && has(/^transaction type$/) && has(/^asset$/) && has(/^quantity transacted$/) && subtotal >= 0 && total >= 0 && notes >= 0)) return null;
  const prefixed = /^([a-z]{3}) subtotal$/.exec(names[subtotal]);
  const usdPrice = at(/^[a-z]{3} spot price at transaction$/);
  const spotPrice = at(/^spot price at transaction$/);
  const price = at(/^price at transaction$/);
  const era = usdPrice >= 0 ? "usd" : spotPrice >= 0 ? "spot" : price >= 0 ? "price" : null;
  return {
    id: "coinbase",
    name: "Coinbase transaction history",
    era,
    headerCurrency: prefixed ? prefixed[1].toUpperCase() : "",
    columns: {
      price: era === "usd" ? usdPrice : era === "spot" ? spotPrice : price,
      currency: at(/^(?:spot )?price currency$/),
      subtotal,
      total,
      fee: at(/^(?:[a-z]{3} )?fees?(?: and or spread)?$/),
      notes
    }
  };
}
function cxQuantityByCoin(rows, headerRow) {
  return cxExchangeLayout(rows, headerRow)?.id === "coin-columns";
}
var CX_APP_KINDS = {
  crypto_purchase: "buy",
  viban_purchase: "buy-to",
  "trading.limit_order.cash_account.purchase_commit": "buy-to",
  crypto_viban_exchange: "sell",
  crypto_exchange: "swap",
  dust_conversion_debited: "swap",
  dust_conversion_credited: "swap",
  dynamic_coin_swap_credited: "swap-leg",
  dynamic_coin_swap_debited: "swap-leg",
  lockup_swap_credited: "swap-leg",
  lockup_swap_debited: "swap-leg",
  crypto_wallet_swap_credited: "swap-leg",
  crypto_wallet_swap_debited: "swap-leg",
  crypto_payment: "payment",
  crypto_payment_refund: "payment",
  crypto_transfer: "transfer"
};
var LEFT_OUT = /* @__PURE__ */ new Set();
var leaveOut = (kinds) => kinds.split(" ").forEach((k) => LEFT_OUT.add(k));
leaveOut("referral_card_cashback card_cashback_reverted referral_bonus referral_gift reimbursement reimbursement_reverted");
leaveOut("crypto_earn_interest_paid crypto_earn_interest staking_reward mco_stake_reward supercharger_reward_to_app_credited");
leaveOut("crypto_earn_program_created crypto_earn_program_withdrawn crypto_earn_deposit crypto_earn_withdrawal");
leaveOut("lockup_lock lockup_unlock supercharger_deposit supercharger_withdrawal");
leaveOut("crypto_deposit crypto_withdrawal viban_deposit viban_withdrawal");
leaveOut("crypto_to_exchange_transfer exchange_to_crypto_transfer");
leaveOut("transfer_cashback pay_checkout_reward lockup_swap_rebate dynamic_coin_swap_bonus_exchange_deposit");
leaveOut("trading.limit_order.cash_account.purchase_lock trading.limit_order.cash_account.purchase_unlock");
leaveOut("trading.limit_order.fiat_wallet.purchase_lock trading.limit_order.fiat_wallet.purchase_unlock");
leaveOut("trading.limit_order.fiat_wallet.sell_lock trading.limit_order.crypto_wallet.fund_lock");
var CX_APP_LEFT_OUT_KINDS = [...LEFT_OUT];
function appKind(text) {
  const kind = text.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(CX_APP_KINDS, kind)) return CX_APP_KINDS[kind];
  return LEFT_OUT.has(kind) ? "left-out" : void 0;
}
var appReadKinds = () => Object.keys(CX_APP_KINDS).filter((k) => ["buy", "buy-to", "sell"].includes(CX_APP_KINDS[k]));
var CX_LEDGER_REFUSAL = "This is a ledger export: each trade in it is two rows, one for each asset, paired by their refid, and this reader does not pair them. The trades export lists each trade on one row, with its pair, cost, fee and vol, and is read here.";
function cxExchangeLayout(rows, headerRow) {
  const names = (rows[headerRow] ?? []).map(sheetNormalizeHeader);
  const at = (name) => names.indexOf(name);
  const all = (...list) => list.every((n) => names.includes(n));
  const none = { price: -1, margin: -1, misc: -1, unit: -1, sizeUnit: -1, toCurrency: -1, toAmount: -1, nativeCurrency: -1, time: -1 };
  if (all("txid", "ordertxid", "pair", "time", "type", "ordertype", "price", "cost", "fee", "vol", "margin")) {
    return {
      id: "pair-trades",
      // (job 109) Named: US-dollar public samples from two owners pass (data/real-exports/README.md, 1 Dec 2026).
      name: "Kraken's trades export (txid, ordertxid, pair, time, type, ordertype, price, cost, fee, vol, margin)",
      reading: "Each pair is split into the asset and the currency it is priced in; cost is the amount before the fee and vol the quantity. A pair priced in anything but US dollars, a pair whose currency cannot be told from its letters, and a margin trade (a margin figure other than 0, a blank margin cell, or a misc of closing) are rows that could not be read. This tool is independent and is not affiliated with Kraken.",
      mapping: { date: at("time"), type: at("type"), asset: at("pair"), quantity: at("vol"), amount: at("cost"), fee: at("fee"), basis: -1, account: -1 },
      columns: { ...none, price: at("price"), margin: at("margin"), misc: at("misc") }
    };
  }
  if (all("date", "time utc", "type", "symbol", "specification", "liquidity indicator", "trading fee rate bps", "usd amount usd", "fee usd usd", "usd balance usd", "trade id", "order id")) {
    return {
      id: "coin-columns",
      name: "a transaction history with an Amount, Fee and Balance column for each currency (Date, Time (UTC), Type, Symbol, USD Amount USD, and the like for each coin)",
      reading: `Buy and Sell rows are read: the Symbol (BTCUSD) is split into the coin and the currency it is priced in, the quantity is that coin's own Amount column ("BTC Amount BTC"), the cost or proceeds the USD Amount and the fee the Fee (USD), each without its sign, and the time the Date and Time (UTC) together. Credit and Debit rows (money or coins moved in or out) are listed and not used. Any other type, a symbol priced in anything but US dollars, and a coin with no Amount column are rows that could not be read.`,
      mapping: { date: at("date"), type: at("type"), asset: at("symbol"), quantity: -1, amount: at("usd amount usd"), fee: at("fee usd usd"), basis: -1, account: -1 },
      columns: { ...none, time: at("time utc") }
    };
  }
  if (all("portfolio", "trade id", "product", "side", "created at", "size", "size unit", "price", "fee", "total", "price fee total unit")) {
    return {
      id: "fills",
      name: "a fills export with a product on each row (product, side, size, price, fee, total)",
      reading: "Each fill's total has its fee in it, so its amount is the total less the fee on a buy and the total plus the fee on a sale; a product priced in anything but US dollars is a row that could not be read.",
      mapping: { date: at("created at"), type: at("side"), asset: at("product"), quantity: at("size"), amount: at("total"), fee: at("fee"), basis: -1, account: at("portfolio") },
      columns: { ...none, price: at("price"), unit: at("price fee total unit"), sizeUnit: at("size unit") }
    };
  }
  if (all("timestamp utc", "transaction description", "currency", "amount", "to currency", "to amount", "native currency", "native amount", "transaction kind")) {
    return {
      id: "app-kinds",
      name: "an app transaction export with a Transaction Kind on each row (Currency, Amount, To Currency, To Amount, Native Amount)",
      reading: `Only rows of the kinds ${appReadKinds().join(", ")} are read as buys and sales, at their Native Amount. Kinds whose names say they are neither (rewards, interest, cashback, deposits, withdrawals, transfers, moves between the app's own programs and money locked or unlocked for an order) are listed and not used. A swap of one coin for another, a payment made or refunded with a coin, a coin sent to another user, any other kind, and a row valued in anything but US dollars are rows that could not be read.`,
      mapping: { date: at("timestamp utc"), type: at("transaction kind"), asset: at("currency"), quantity: at("amount"), amount: at("native amount"), fee: -1, basis: -1, account: -1 },
      columns: { ...none, toCurrency: at("to currency"), toAmount: at("to amount"), nativeCurrency: at("native currency") }
    };
  }
  if (all("txid", "refid", "time", "type", "asset", "amount", "fee", "balance")) {
    return { id: "ledger", name: "a ledger export (txid, refid, time, type, asset, amount, fee, balance)", reading: CX_LEDGER_REFUSAL, mapping: guessWith(rows, SYNONYMS, headerRow).columns, columns: none };
  }
  return null;
}
var PAIR_QUOTES = ["EUR", "GBP", "CAD", "JPY", "CHF", "AUD", "AED", "ZEUR", "ZGBP", "ZCAD", "ZJPY", "ZCHF", "ZAUD", "USDT", "USDC", "DAI", "BTC", "XBT", "XXBT", "ETH", "XETH", "DOT", "SOL", "TUSD", "FDUSD", "RLUSD", "PYUSD", "BUSD", "GUSD", "USDUSD", "SUSD", "LUSD", "AUSD", "USDE", "USDS", "USDG"];
var CX_FIAT_CODES = /* @__PURE__ */ new Set(["USD", "EUR", "GBP", "CAD", "AUD", "CHF", "JPY", "AED"]);
var PAIR_COINS = /* @__PURE__ */ new Set();
var addPairCoins = (codes) => codes.split(" ").forEach((c) => PAIR_COINS.add(c));
addPairCoins("XBT BTC ETH LTC XRP XLM XMR ZEC ETC XDG DOGE BCH ADA DOT SOL LINK UNI AAVE ATOM ALGO XTZ TRX EOS DASH MLN REP GNO QTUM ICX LSK NANO OMG");
addPairCoins("FIL GRT COMP SNX YFI BAT MANA SAND AXS KSM FLOW NEAR SHIB APE AVAX LUNA LUNA2 KAVA OXT ENJ CRV MKR ZRX KNC PEPE BONK ARB TIA SEI INJ RNDR RENDER");
addPairCoins("RUNE IMX LDO MINA EGLD HBAR ICP VET XCN POL MATIC SUI APT TON JUP WIF ONDO FET GALA CHZ OP STX SUSHI PAXG TRUMP WBTC ETH2 OCEAN STORJ BAND");
addPairCoins("BAL ANKR AUDIO BNT CTSI CVC DYDX ENS EWT FLR FXS GLMR GMX HNT JASMY KEEP KP3R LPT LRC MASK MOVR NMR OGN ORCA PERP PHA QNT RAY REN REQ RLC");
addPairCoins("SAMO SBR SDN SGB SRM SUPER SYN TBTC TRU UMA UST WAVES WOO XRT YGG BLUR BEAM STRK ENA ETHFI PENGU POPCAT MEW FLOKI BRETT TAO WLD AKT AR ACH");
addPairCoins("API3 BICO GHST GMT GTC JTO KILT KIN LCX ORDI OSMO PYTH JASMY MOG NOT ZK ZETA SAGA ALT AEVO DYM ATH CELR COTI CQT ENJ FARM FIDA FORTH");
addPairCoins("GARI GODS HFT ICX IDEX KEY LIT LSETH MNGO MSOL NODL NYM OMNI PSTAKE RARI RBC REZ SAFE SC SCRT SPELL STG SWELL TEER TNSR TREMP UNFI WEN");
addPairCoins("XYO ZEX USDT USDC DAI TUSD PYUSD EURT USDG USDE USDS RLUSD FDUSD XAUT");
var PAIR_PART = /^[A-Z0-9][A-Z0-9.]*$/;
function cxSplitPair(raw) {
  const p = raw.trim().toUpperCase();
  const bare = (code) => /^[XZ][A-Z]{3}$/.test(code) && ["ZUSD", "ZEUR", "ZGBP", "ZCAD", "ZJPY", "ZCHF", "ZAUD", "XXBT", "XETH"].includes(code) ? code.slice(1) : code;
  if (p.includes("/")) {
    const parts = p.split("/");
    if (parts.length !== 2 || !PAIR_PART.test(parts[0]) || !PAIR_PART.test(parts[1])) return null;
    return { asset: bare(parts[0]), quote: bare(parts[1]) };
  }
  if (!/^[A-Z0-9]+$/.test(p)) return null;
  if (/^[XZ][A-Z0-9]{3}[XZ][A-Z]{3}$/.test(p)) return { asset: p.slice(1, 4), quote: p.slice(5) };
  const splits = [2, 3, 4, 5, 6].filter((n) => n < p.length).map((n) => ({ asset: p.slice(0, n), quote: p.slice(n) }));
  const one = (list) => list.length === 1 ? { asset: list[0].asset, quote: bare(list[0].quote) } : null;
  const usd = (r) => r.quote === "USD" || r.quote === "ZUSD";
  const coinInDollars = splits.filter((r) => usd(r) && PAIR_COINS.has(r.asset));
  if (coinInDollars.length > 0) return one(coinInDollars);
  const fiatInDollars = splits.filter((r) => usd(r) && CX_FIAT_CODES.has(r.asset));
  if (fiatInDollars.length > 0) return one(fiatInDollars);
  const coinElse = splits.filter((r) => PAIR_QUOTES.includes(r.quote) && PAIR_COINS.has(r.asset));
  if (coinElse.length > 0) return one(coinElse);
  return one(splits.filter((r) => PAIR_QUOTES.includes(r.quote) && CX_FIAT_CODES.has(r.asset)));
}
function cxExactDecimal(raw) {
  let s = raw.trim().replace(/[−–]/g, "-").replace(/^USD\s*/i, "").replace(/\s*USD$/i, "").trim();
  let negative = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    negative = true;
    s = s.slice(1, -1).trim();
  }
  const m = /^([+-])?\s*\$?\s*([+-])?\s*(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || !m[3] && !m[4] || m[1] && m[2] || negative && (m[1] || m[2])) throw new Error(`not a valid amount: "${raw}"`);
  if (m[1] === "-" || m[2] === "-") negative = true;
  const frac = m[4] ?? "";
  const units = BigInt(`${(m[3] ?? "").replace(/,/g, "")}${frac}` || "0");
  return { units: negative ? -units : units, places: frac.length };
}
function cxMoneyCell(raw) {
  return decimalCents(cxExactDecimal(raw), raw);
}
function decimalCents({ units, places }, raw) {
  const size = units < 0n ? -units : units;
  let cents = size;
  let subCent = false;
  if (places < 2) cents = size * 10n ** BigInt(2 - places);
  else if (places > 2) {
    const unit = 10n ** BigInt(places - 2);
    const rest = size % unit;
    cents = size / unit + (2n * rest >= unit ? 1n : 0n);
    subCent = rest !== 0n;
  }
  if (cents > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(`not a valid amount: "${raw}" is out of range`);
  return { cents: Number(units < 0n ? -cents : cents), subCent };
}
var NOTE_QUANTITY = /^(?:\d{1,3}(?:,\d{3})+|\d+)?(?:\.\d+)?$/;
var NOTE_ASSET = /^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/;
function noteQuantity(text) {
  if (!NOTE_QUANTITY.test(text) || !/\d/.test(text)) return null;
  const [whole = "", frac = ""] = text.replace(/,/g, "").split(".");
  const kept = frac.replace(/0+$/, "");
  if (kept.length > CX_QUANTITY_PLACES) return null;
  return BigInt(`${whole}${kept.padEnd(CX_QUANTITY_PLACES, "0")}` || "0");
}
function cxConvertNote(text) {
  const words = text.trim().split(/\s+/);
  if (words.length !== 6 || words[0].toLowerCase() !== "converted" || words[3].toLowerCase() !== "to") return null;
  const givenAsset = words[2];
  const receivedAsset = words[5].replace(/\.$/, "");
  const given = noteQuantity(words[1]);
  const received = noteQuantity(words[4]);
  if (given === null || received === null || !NOTE_ASSET.test(givenAsset) || !NOTE_ASSET.test(receivedAsset)) return null;
  return { given: { asset: givenAsset.toUpperCase(), quantity: given }, received: { asset: receivedAsset.toUpperCase(), quantity: received } };
}
function cxTimestamp(raw) {
  const s = raw.trim();
  const iso = /^(\d{4}-\d{2}-\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s);
  if (iso) return `${pmCellToIsoDate(iso[1])}T${iso[2]}:${iso[3]}:${iso[4] ?? "00"}`;
  const time = /\s(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?\s*(?:UTC|Z)?$/.exec(s);
  if (!time) return `${pmCellToIsoDate(s)}T00:00:00`;
  let hour = Number(time[1]);
  const half = time[4]?.toLowerCase();
  if (half === "pm" && hour < 12) hour += 12;
  if (half === "am" && hour === 12) hour = 0;
  if (hour > 23 || Number(time[2]) > 59 || Number(time[3] ?? "0") > 59) throw new Error(`not a recognizable time: "${raw}"`);
  return `${pmCellToIsoDate(s.slice(0, time.index))}T${String(hour).padStart(2, "0")}:${time[2]}:${time[3] ?? "00"}`;
}
function cxSide(text) {
  const t = text.toLowerCase();
  if (/\b(sell|sold|sale|dispos\w*)\b/.test(t)) return "sell";
  if (/\b(buy|bought|purchase\w*)\b/.test(t)) return "buy";
  return null;
}
var abs = (n) => n < 0n ? -n : n;
var lift = (units, places, scale) => units * 10n ** BigInt(scale - places);
function priceTimesQuantityIs(price, quantity, target) {
  const productPlaces = price.places + quantity.places;
  const scale = Math.max(productPlaces + 1, target.places, 3);
  const product = lift(abs(price.units) * abs(quantity.units), productPlaces, scale);
  const figure = lift(abs(target.units), target.places, scale);
  const gap = abs(product - figure);
  const halfCent = 5n * 10n ** BigInt(scale - 3);
  const priceSlack = 5n * abs(quantity.units) * 10n ** BigInt(scale - price.places - quantity.places - 1);
  return gap <= halfCent + priceSlack;
}
var ConvertProblem = class extends Error {
};
function convertValue(layout, cells, rowSide, quantityText) {
  if (!layout || !layout.era) throw new ConvertProblem("a Convert row in a layout whose cells do not show the value received");
  const settled = layout.era === "price" && rowSide === "received" || layout.era === "spot" && rowSide === "given";
  if (!settled) {
    throw new ConvertProblem(
      layout.era === "price" ? "a Convert row that lists the coin given up: in this layout its cells show the value given up, not the value received" : `a Convert row that lists the coin ${rowSide === "given" ? "given up" : "received"}: no tested export in this layout shows which of its cells is the value received`
    );
  }
  const cell = (col) => sheetCell(cells, col);
  const exact = (col, what) => {
    const text = cell(col);
    if (!text) throw new ConvertProblem(`a Convert row with no ${what}`);
    try {
      return cxExactDecimal(text);
    } catch {
      throw new ConvertProblem(`a Convert row whose ${what} "${text}" is not a number`);
    }
  };
  const price = exact(layout.columns.price, "price");
  const quantity = (() => {
    try {
      return cxExactDecimal(quantityText);
    } catch {
      throw new ConvertProblem(`a Convert row whose quantity "${quantityText}" is not a number`);
    }
  })();
  const subtotal = exact(layout.columns.subtotal, "subtotal");
  if (layout.era === "price") {
    if (!priceTimesQuantityIs(price, quantity, subtotal)) throw new ConvertProblem("a Convert row whose price times quantity is not its subtotal, so its cells do not show the value received");
    return subtotal;
  }
  const total = exact(layout.columns.total, "total");
  const fee = layout.columns.fee >= 0 && cell(layout.columns.fee) ? exact(layout.columns.fee, "fee") : { units: 0n, places: 0 };
  if (!priceTimesQuantityIs(price, quantity, total)) throw new ConvertProblem("a Convert row whose price times quantity is not its total, so its cells do not show the value received");
  const scale = Math.max(subtotal.places, total.places, fee.places, 3);
  const gap = abs(lift(abs(subtotal.units), subtotal.places, scale) + lift(abs(fee.units), fee.places, scale) - lift(abs(total.units), total.places, scale));
  if (gap > 5n * 10n ** BigInt(scale - 3)) throw new ConvertProblem("a Convert row whose subtotal and fee do not add up to its total, so its cells do not show the value received");
  return subtotal;
}
function cxExtractTrades(rows, mapping, defaultSide, options = {}) {
  const c = mapping.columns;
  const layout = cxTradeLayout(rows, mapping.headerRow);
  const exchange = layout ? null : cxExchangeLayout(rows, mapping.headerRow);
  if (exchange) return readExchange(rows, mapping, exchange, options);
  for (const role of ["date", "asset", "amount"]) if (c[role] < 0) throw new Error(`Choose the column that holds: ${CX_TRADE_LABELS[role]}.`);
  if (c.type < 0 && !defaultSide) throw new Error(`Choose the column that holds: ${CX_TRADE_LABELS.type}.`);
  const round = (options.subCent ?? (layout ? "round" : "refuse")) === "round";
  const readConverts = (options.converts ?? (layout ? "read" : "list")) === "read" && c.type >= 0;
  const notesColumn = layout ? layout.columns.notes : (rows[mapping.headerRow] ?? []).findIndex((h) => sheetNormalizeHeader(h) === "notes");
  const out = { trades: [], problems: [], skipped: [], otherRows: 0, layout, rounded: [], converts: 0, checks: [] };
  const size = (n) => n < 0 ? -n : n;
  for (const { rowNumber, cells } of sheetDataRows(rows, mapping.headerRow)) {
    const dateText = sheetCell(cells, c.date);
    const typeText = sheetCell(cells, c.type);
    if (!dateText && cells.some(sheetIsTotalWord)) {
      out.skipped.push({ rowNumber, reason: "total line" });
      continue;
    }
    if (!dateText && !sheetCell(cells, c.asset) && !sheetCell(cells, c.amount)) {
      out.skipped.push({ rowNumber, reason: "no date, asset, or amount" });
      continue;
    }
    const side = c.type >= 0 ? cxSide(typeText) : defaultSide;
    const convert = !side && readConverts && /^convert$/i.test(typeText);
    if (!side && !convert) {
      out.skipped.push({ rowNumber, reason: typeText ? `not a buy or a sale (${typeText.slice(0, 40)})` : "no type" });
      out.otherRows++;
      continue;
    }
    const rounded = [];
    const money = (text, column) => {
      if (!round) return size(pmCellToCents(text));
      const v = cxMoneyCell(text);
      if (v.subCent) rounded.push({ rowNumber, column });
      return size(v.cents);
    };
    try {
      if (!dateText) throw new Error("no date");
      const asset = sheetCell(cells, c.asset).toUpperCase();
      if (!asset) throw new Error("no asset");
      const quantityText = sheetCell(cells, c.quantity);
      let quantity = quantityText ? scaledParse(quantityText, CX_QUANTITY_PLACES, "quantity") : 0n;
      const negative = quantity < 0n;
      if (negative) quantity = -quantity;
      const amountText = sheetCell(cells, c.amount);
      if (!amountText) throw new Error("no cost or proceeds");
      const timestamp = cxTimestamp(dateText);
      const account = sheetCell(cells, c.account);
      if (convert) {
        const sides = cxConvertNote(notesColumn >= 0 ? sheetCell(cells, notesColumn) : "");
        if (!sides) throw new Error('a Convert row whose Notes do not name both sides ("Converted <quantity> <coin> to <quantity> <coin>")');
        if (sides.given.asset === sides.received.asset) throw new Error("a Convert row whose Notes name the same coin on both sides");
        if (!quantityText) throw new Error("a Convert row with no quantity");
        const rowSide = sides.given.asset === asset ? "given" : sides.received.asset === asset ? "received" : null;
        if (!rowSide || sides[rowSide].quantity !== quantity) throw new Error("a Convert row whose Notes do not name the row's own coin and quantity");
        if (layout?.era === "price" && negative !== (rowSide === "given")) throw new Error(`a Convert row whose quantity is written ${negative ? "negative (the coin left the account)" : "positive (the coin came in)"} but whose Notes say the coin was ${rowSide === "given" ? "given up" : "received"}`);
        if (layout && c.amount !== layout.columns.subtotal) throw new Error("a Convert row read with an amount column other than the layout's Subtotal");
        convertValue(layout, cells, rowSide, quantityText);
        const amount = money(amountText, "amount");
        out.trades.push(
          { rowNumber, timestamp, side: "sell", asset: sides.given.asset, quantity: rowSide === "given" ? quantity : sides.given.quantity, amount, fee: 0, basis: null, account, convert: "given" },
          { rowNumber, timestamp, side: "buy", asset: sides.received.asset, quantity: rowSide === "received" ? quantity : sides.received.quantity, amount, fee: 0, basis: null, account, convert: "received" }
        );
        out.converts++;
      } else {
        const feeText = sheetCell(cells, c.fee);
        const basisText = sheetCell(cells, c.basis);
        const amount = money(amountText, "amount");
        const fee = feeText ? money(feeText, "fee") : 0;
        out.trades.push({ rowNumber, timestamp, side, asset, quantity, amount, fee, basis: basisText ? money(basisText, "basis") : null, account });
      }
      out.rounded.push(...rounded);
    } catch (err) {
      out.problems.push({ rowNumber, reason: err instanceof Error ? err.message : "could not be read" });
    }
  }
  out.checks = cxTradeReadChecks(rows, mapping, out, { subCent: round ? "round" : "refuse", converts: readConverts ? "read" : "list" });
  return out;
}
var ZERO = { units: 0n, places: 0 };
var decimalSum = (a, b) => {
  const places = Math.max(a.places, b.places);
  return { units: lift(a.units, a.places, places) + lift(b.units, b.places, places), places };
};
var negated = (a) => ({ units: -a.units, places: a.places });
var exactSide = (text) => /^buy$/i.test(text) ? "buy" : /^sell$/i.test(text) ? "sell" : null;
var LEVERAGED = "a margin trade (a leveraged position opened or closed), not a purchase or sale of the coin itself";
function coinCell(text, coin) {
  if (!text) throw new Error(`no ${coin} Amount`);
  let s = text.trim();
  let bracketed = false;
  if (s.startsWith("(") && s.endsWith(")")) {
    bracketed = true;
    s = s.slice(1, -1).trim();
  }
  if (s.toUpperCase().endsWith(coin)) s = s.slice(0, s.length - coin.length).trim();
  const v = scaledParse(s, CX_QUANTITY_PLACES, `${coin} Amount`);
  if (bracketed && v < 0n) throw new Error(`the ${coin} Amount "${text.slice(0, 40)}" has conflicting signs`);
  return bracketed ? -v : v;
}
function readExchange(rows, mapping, ex, options) {
  if (ex.id === "ledger") throw new Error(CX_LEDGER_REFUSAL);
  const c = mapping.columns;
  const own = ex.mapping;
  const changed = ["date", "type", "asset", "quantity", "amount", "fee", "basis"].filter((role) => c[role] !== own[role]);
  if (changed.length > 0) {
    const header = rows[mapping.headerRow] ?? [];
    const named = CX_TRADE_ROLES.filter((role) => role !== "account").map((role) => `${CX_TRADE_LABELS[role]}: ${own[role] >= 0 ? `"${(header[own[role]] ?? "").trim()}"` : "none"}`);
    throw new Error(`The header row is ${ex.name}, which is read with its own columns (${named.join("; ")}). Set ${changed.map((role) => CX_TRADE_LABELS[role]).join(", ")} back as matched from the header.`);
  }
  const round = (options.subCent ?? "round") === "round";
  const k = ex.columns;
  const headerNames = (rows[mapping.headerRow] ?? []).map(sheetNormalizeHeader);
  const out = { trades: [], problems: [], skipped: [], otherRows: 0, layout: null, exchange: ex, rounded: [], converts: 0, checks: [] };
  for (const { rowNumber, cells } of sheetDataRows(rows, mapping.headerRow)) {
    const cell = (col) => sheetCell(cells, col);
    const dateText = cell(c.date);
    const typeText = cell(c.type);
    if (!dateText && cells.some(sheetIsTotalWord)) {
      out.skipped.push({ rowNumber, reason: "total line" });
      continue;
    }
    if (!dateText && !cell(c.asset) && !cell(c.amount)) {
      out.skipped.push({ rowNumber, reason: "no date, asset, or amount" });
      continue;
    }
    const kind = ex.id === "app-kinds" ? appKind(typeText) : void 0;
    const received = () => {
      try {
        return scaledParse(cell(c.quantity), CX_QUANTITY_PLACES, "quantity") > 0n;
      } catch {
        return false;
      }
    };
    if (kind === "left-out" || kind === "transfer" && received() || ex.id === "coin-columns" && /^(?:credit|debit)$/i.test(typeText)) {
      out.skipped.push({ rowNumber, reason: `not a buy or a sale (${typeText.slice(0, 40)})` });
      out.otherRows++;
      continue;
    }
    const rounded = [];
    const exact = (text, what) => {
      if (!text) throw new Error(`no ${what}`);
      try {
        return cxExactDecimal(text);
      } catch {
        throw new Error(`the ${what} "${text.slice(0, 40)}" is not a number`);
      }
    };
    const money = (d, raw, column, what) => {
      if (d.units < 0n) throw new Error(`the ${what} "${raw.slice(0, 40)}" is below zero`);
      const v = decimalCents(d, raw);
      if (v.subCent) {
        if (!round) throw new Error(`the ${what} "${raw.slice(0, 40)}" is written past the cent`);
        rounded.push({ rowNumber, column });
      }
      return v.cents;
    };
    const quantityOf = (text) => {
      if (!text) throw new Error("no quantity");
      const q = scaledParse(text, CX_QUANTITY_PLACES, "quantity");
      if (q <= 0n) throw new Error(`a quantity of zero or less ("${text.slice(0, 40)}")`);
      return q;
    };
    const when = () => {
      if (!dateText) throw new Error("no date");
      const timeText = cell(k.time).replace(/\.\d+$/, "");
      return cxTimestamp(timeText ? `${dateText} ${timeText}` : dateText);
    };
    try {
      let trade;
      if (ex.id === "pair-trades") {
        const side = exactSide(typeText);
        if (!side) throw new Error(typeText ? `a type that is neither buy nor sell (${typeText.slice(0, 40)})` : "no type");
        const marginText = cell(k.margin);
        if (!marginText) throw new Error("no margin figure, so whether it is a leveraged trade cannot be told");
        if (exact(marginText, "margin").units !== 0n || /\bclosing\b/i.test(cell(k.misc))) throw new Error(LEVERAGED);
        const pairText = cell(c.asset);
        if (!pairText) throw new Error("no pair");
        const pair = cxSplitPair(pairText);
        if (!pair) throw new Error(`a pair whose asset and currency cannot be told apart ("${pairText.slice(0, 40)}")`);
        if (CX_FIAT_CODES.has(pair.asset)) throw new Error(`a currency trade (${pair.asset} priced in ${pair.quote}, pair ${pairText.slice(0, 40)}), not a purchase or sale of a coin`);
        if (pair.quote !== "USD") throw new Error(`priced in ${pair.quote}, not US dollars (pair ${pairText.slice(0, 40)}): not added up as dollars`);
        const timestamp = when();
        const quantity = quantityOf(cell(c.quantity));
        const costText = cell(c.amount);
        const feeText = cell(c.fee);
        const cost = exact(costText, "cost");
        const fee = feeText ? exact(feeText, "fee") : ZERO;
        trade = { rowNumber, timestamp, side, asset: pair.asset, quantity, amount: money(cost, costText, "amount", "cost"), fee: money(fee, feeText, "fee", "fee"), basis: null, account: cell(c.account) };
      } else if (ex.id === "coin-columns") {
        const side = exactSide(typeText);
        if (!side) throw new Error(typeText ? `a type that is neither Buy, Sell, Credit nor Debit (${typeText.slice(0, 40)})` : "no type");
        const symbolText = cell(c.asset);
        if (!symbolText) throw new Error("no symbol");
        const pair = cxSplitPair(symbolText);
        if (!pair) throw new Error(`a symbol whose coin and currency cannot be told apart ("${symbolText.slice(0, 40)}")`);
        if (CX_FIAT_CODES.has(pair.asset)) throw new Error(`a currency trade (${pair.asset} priced in ${pair.quote}, symbol ${symbolText.slice(0, 40)}), not a purchase or sale of a coin`);
        if (pair.quote !== "USD") throw new Error(`priced in ${pair.quote}, not US dollars (symbol ${symbolText.slice(0, 40)}): not added up as dollars`);
        const coinColumn = headerNames.indexOf(`${pair.asset.toLowerCase()} amount ${pair.asset.toLowerCase()}`);
        if (coinColumn < 0) throw new Error(`no "${pair.asset} Amount ${pair.asset}" column for the coin the symbol ${symbolText.slice(0, 40)} names, so its quantity cannot be read`);
        const timestamp = when();
        const coinText = cell(coinColumn);
        const coin = coinCell(coinText, pair.asset);
        if (side === "buy" ? coin <= 0n : coin >= 0n) throw new Error(`a ${side === "buy" ? "buy" : "sale"} whose ${pair.asset} Amount ("${coinText.slice(0, 40)}") is not written as ${side === "buy" ? "coming in" : "going out"}`);
        const usdText = cell(c.amount);
        const usd = exact(usdText, "USD Amount");
        if (side === "buy" ? usd.units > 0n : usd.units < 0n) throw new Error(`a ${side === "buy" ? "buy" : "sale"} whose USD Amount ("${usdText.slice(0, 40)}") is not written as money ${side === "buy" ? "going out" : "coming in"}`);
        const feeText = cell(c.fee);
        const fee = feeText ? exact(feeText, "fee") : ZERO;
        if (fee.units > 0n) throw new Error(`a fee ("${feeText.slice(0, 40)}") written as money coming in, not paid`);
        const size = (d) => ({ units: abs(d.units), places: d.places });
        trade = { rowNumber, timestamp, side, asset: pair.asset, quantity: abs(coin), amount: money(size(usd), usdText, "amount", "USD Amount"), fee: money(size(fee), feeText, "fee", "fee"), basis: null, account: "" };
      } else if (ex.id === "fills") {
        const side = exactSide(typeText);
        if (!side) throw new Error(typeText ? `a side that is neither buy nor sell (${typeText.slice(0, 40)})` : "no side");
        const productText = cell(c.asset);
        if (!productText) throw new Error("no product");
        const parts = productText.toUpperCase().split("-");
        if (parts.length !== 2 || !PAIR_PART.test(parts[0]) || !PAIR_PART.test(parts[1])) throw new Error(`a product that does not name its asset and the currency it is priced in, as BTC-USD does ("${productText.slice(0, 40)}")`);
        const [asset, quote] = parts;
        const unit = cell(k.unit).toUpperCase();
        if (unit !== quote) throw new Error(`the price, fee and total are in ${unit || "no currency"}, but the product ${productText.slice(0, 40)} is priced in ${quote}`);
        if (quote !== "USD") throw new Error(`priced in ${quote}, not US dollars (product ${productText.slice(0, 40)}): not added up as dollars`);
        const sizeUnit = cell(k.sizeUnit).toUpperCase();
        if (k.sizeUnit >= 0 && sizeUnit !== asset) throw new Error(`a size given in ${sizeUnit || "no unit"}, not in ${asset}`);
        const timestamp = when();
        const quantity = quantityOf(cell(c.quantity));
        const totalText = cell(c.amount);
        const feeText = cell(c.fee);
        const total = exact(totalText, "total");
        const fee = feeText ? exact(feeText, "fee") : ZERO;
        if (fee.units < 0n) throw new Error(`a fee written below zero ("${feeText.slice(0, 40)}")`);
        const amount = side === "buy" ? decimalSum(negated(total), negated(fee)) : decimalSum(total, fee);
        if (amount.units < 0n) {
          throw new Error(side === "buy" ? `a buy whose total ("${totalText.slice(0, 40)}") is not written as money paid out of at least its fee` : `a sale whose total ("${totalText.slice(0, 40)}") and fee give proceeds below zero`);
        }
        trade = { rowNumber, timestamp, side, asset, quantity, amount: money(amount, totalText, "amount", "total less or plus the fee"), fee: money(fee, feeText, "fee", "fee"), basis: null, account: cell(c.account) };
      } else {
        if (!kind) {
          throw new Error(
            typeText ? `a kind this reader does not know as a buy, a sale or neither (${typeText.slice(0, 40)}): it may be a buy or a sale, so it is not left out unread` : "no Transaction Kind"
          );
        }
        if (kind === "swap") {
          throw new Error(
            typeText.toLowerCase() === "crypto_exchange" ? `a swap of one coin for another (${typeText}): the file gives one value for it, its Native Amount, and does not say whether that is the value given up or the value received, so it is not read` : `a dust conversion (${typeText}): small balances turned into another coin, its sides on separate rows that are not paired here, so it is not read`
          );
        }
        if (kind === "swap-leg") throw new Error(`one side of a swap of one coin for another (${typeText.slice(0, 60)}): its other side is on a row of its own, not paired here, so it is not read`);
        if (kind === "transfer") throw new Error(`a transfer sent to another user (${typeText.slice(0, 60)}): the coins sent may have paid for something, and this reader reads only buys and sales, so the row is not read`);
        if (kind === "payment") throw new Error(`a payment made or refunded with the coin (${typeText.slice(0, 60)}): paying with a coin parts with it and a refund brings it back, but this reader reads only buys and sales, so the row is not read`);
        const native = cell(k.nativeCurrency).toUpperCase();
        if (native !== "USD") throw new Error(`valued in ${native || "no currency"}, not US dollars (Native Currency): not added up as dollars`);
        const timestamp = when();
        const coin = (kind === "buy-to" ? cell(k.toCurrency) : cell(c.asset)).toUpperCase();
        const coinText = kind === "buy-to" ? cell(k.toAmount) : cell(c.quantity);
        if (!coin) throw new Error(kind === "buy-to" ? "no To Currency" : "no Currency");
        if (CX_FIAT_CODES.has(coin)) throw new Error(`the ${kind === "buy-to" ? "To Currency" : "Currency"} is a currency (${coin}), not a coin bought or sold`);
        if (!coinText) throw new Error("no quantity");
        const signed = scaledParse(coinText, CX_QUANTITY_PLACES, "quantity");
        if (kind === "sell" ? signed >= 0n : signed <= 0n) {
          throw new Error(kind === "sell" ? `a sale whose Amount ("${coinText.slice(0, 40)}") is not written negative, as a coin leaving the account is` : `a purchase whose coin amount ("${coinText.slice(0, 40)}") is not more than zero`);
        }
        const nativeText = cell(c.amount);
        const value = exact(nativeText, "Native Amount");
        trade = { rowNumber, timestamp, side: kind === "sell" ? "sell" : "buy", asset: coin, quantity: signed < 0n ? -signed : signed, amount: money({ units: abs(value.units), places: value.places }, nativeText, "amount", "Native Amount"), fee: 0, basis: null, account: cell(c.account) };
      }
      out.trades.push(trade);
      out.rounded.push(...rounded);
    } catch (err) {
      out.problems.push({ rowNumber, reason: err instanceof Error ? err.message : "could not be read" });
    }
  }
  out.checks = cxExchangeReadChecks(rows, mapping, { ...out, exchange: ex }, round ? "round" : "refuse");
  return out;
}
var ROWS_SHOWN = 20;
var rowsText = (rows) => {
  const list = [...new Set(rows)].sort((a, b) => a - b);
  return `row(s) ${list.slice(0, ROWS_SHOWN).join(", ")}${list.length > ROWS_SHOWN ? ` and ${list.length - ROWS_SHOWN} more` : ""}`;
};
function exactSize(raw) {
  const digits = raw.replace(/[^0-9.]/g, "");
  if (!/^\d*\.?\d*$/.test(digits) || !/\d/.test(digits)) return null;
  const [whole = "", frac = ""] = digits.split(".");
  return { units: BigInt(`${whole}${frac}` || "0"), places: frac.length };
}
function noteUnits(text) {
  const [whole = "", frac = "", more] = text.replace(/,/g, "").split(".");
  const kept = frac.replace(/0+$/, "");
  if (more !== void 0 || !/^\d*$/.test(whole) || !/^\d*$/.test(kept) || kept.length > CX_QUANTITY_PLACES || !/\d/.test(whole + frac)) return null;
  return BigInt(`${whole}${kept.padEnd(CX_QUANTITY_PLACES, "0")}` || "0");
}
function dollars(units, places) {
  const text = scaledFormat(abs(units), places).replace(/(\.\d\d\d*?)0+$/, "$1");
  return `${units > 0n ? "+" : units < 0n ? "-" : ""}$${text}`;
}
function roundingChecks(checks, figures, rounded) {
  const sized = [];
  const unsized = [];
  for (const f of figures) {
    if (!f.exact || f.exact.units < 0n || !Number.isSafeInteger(f.read)) unsized.push(f.rowNumber);
    else sized.push({ key: f.key, rowNumber: f.rowNumber, read: BigInt(f.read), ...f.exact, past: f.exact.places > 2 && f.exact.units % 10n ** BigInt(f.exact.places - 2) !== 0n });
  }
  const scale = sized.reduce((m, s) => Math.max(m, s.places), 2);
  const cent = 10n ** BigInt(scale - 2);
  let net = 0n;
  const far = [];
  for (const s of sized) {
    const read = s.read * cent;
    const exact = s.units * 10n ** BigInt(scale - s.places);
    net += read - exact;
    const gap = abs(read - exact);
    const right = s.past ? 2n * gap < cent || 2n * gap === cent && read > exact : gap === 0n;
    if (!right) far.push(s.rowNumber);
  }
  const pastKeys = sized.filter((s) => s.past).map((s) => s.key).sort();
  const readerKeys = rounded.map((r) => `${r.rowNumber}:${r.column}`).sort();
  const sameCells = pastKeys.length === readerKeys.length && pastKeys.every((k, i) => k === readerKeys[i]);
  const roundedRows = rounded.map((r) => r.rowNumber);
  checks.that(
    "cx-read-sub-cent",
    "No amount or fee is written past the cent",
    rounded.length === 0,
    `${rounded.length} cell(s) on ${new Set(roundedRows).size} row(s) are written past the cent and were rounded half away from zero to the cent; the rounding changed the figures used by ${dollars(net, scale)} in all (the figures used less the cells at full precision): ${rowsText(roundedRows)}`,
    "warning"
  );
  checks.that(
    "cx-read-cents",
    "Every amount and fee used is its cell rounded half away from zero to the cent (a cell written to the cent, exactly as written), and the cells past the cent are the ones listed as rounded",
    unsized.length === 0 && far.length === 0 && sameCells,
    [
      unsized.length ? `cells that are not a plain number on ${rowsText(unsized)}` : "",
      far.length ? `not the cell rounded half away from zero on ${rowsText(far)}` : "",
      sameCells ? "" : `${pastKeys.length} cell(s) past the cent found a second way, ${readerKeys.length} listed as rounded by the reader`
    ].filter(Boolean).join("; ")
  );
}
function cxTradeReadChecks(rows, mapping, x, options) {
  const checks = new CheckList();
  const c = mapping.columns;
  const cellOf = (rowNumber, col) => col >= 0 ? (rows[rowNumber - 1]?.[col] ?? "").trim() : "";
  const byRow = /* @__PURE__ */ new Map();
  for (const t of x.trades) byRow.set(t.rowNumber, [...byRow.get(t.rowNumber) ?? [], t]);
  if (options.subCent === "round") {
    const figures = [];
    for (const [rowNumber, list] of byRow) {
      const t = list.find((tr) => tr.convert !== "received") ?? list[0];
      const cells = t.convert ? [["amount", c.amount, t.amount]] : [["amount", c.amount, t.amount], ["fee", c.fee, t.fee], ["basis", c.basis, t.basis]];
      for (const [column, col, read] of cells) {
        const text = cellOf(rowNumber, col);
        if (text === "" || read === null) continue;
        figures.push({ key: `${rowNumber}:${column}`, rowNumber, read, exact: exactSize(text) });
      }
    }
    roundingChecks(checks, figures, x.rounded);
  }
  if (options.converts === "read") {
    const convertRows = [...byRow].filter(([, list]) => list.some((t) => t.convert !== void 0));
    if (convertRows.length > 0) {
      checks.that(
        "cx-read-converts",
        "No row converts one coin into another",
        false,
        `${convertRows.length} Convert row(s) were each read as two trades, both at the value received (the row's subtotal): a sale of the coin given up, whose proceeds are the value received, and a purchase of the coin received, whose cost is the value received. The row's fee is not taken off again: it already lies between the value given up and the value received. ${rowsText(convertRows.map(([row]) => row))}`,
        "warning"
      );
      const notesColumn = x.layout ? x.layout.columns.notes : (rows[mapping.headerRow] ?? []).findIndex((h) => sheetNormalizeHeader(h) === "notes");
      const bad = convertRows.filter(([rowNumber, list]) => {
        const given = list.filter((t) => t.convert === "given");
        const received = list.filter((t) => t.convert === "received");
        if (list.length !== 2 || given.length !== 1 || received.length !== 1) return true;
        const [g, r] = [given[0], received[0]];
        const words = cellOf(rowNumber, notesColumn).split(/\s+/);
        if (words.length !== 6 || words[0].toLowerCase() !== "converted" || words[3].toLowerCase() !== "to") return true;
        const givenCoin = words[2].toUpperCase();
        const receivedCoin = words[5].replace(/\.$/, "").toUpperCase();
        const rowCoin = cellOf(rowNumber, c.asset).toUpperCase();
        const rowQuantityText = cellOf(rowNumber, c.quantity);
        const rowNegative = /^[-−(]/.test(rowQuantityText);
        const rowUnits = noteUnits(rowQuantityText.replace(/^[-+−(]|\)$/g, ""));
        const listsGiven = rowCoin === givenCoin;
        const listsReceived = rowCoin === receivedCoin;
        const signRight = x.layout?.era !== "price" || rowNegative === listsGiven;
        return !((listsGiven || listsReceived) && signRight && g.side === "sell" && r.side === "buy" && g.asset === givenCoin && r.asset === receivedCoin && g.asset !== r.asset && g.quantity === (listsGiven ? rowUnits : noteUnits(words[1])) && r.quantity === (listsReceived ? rowUnits : noteUnits(words[4])) && (listsGiven ? noteUnits(words[1]) : noteUnits(words[4])) === rowUnits && r.amount === g.amount && g.fee === 0 && r.fee === 0 && g.timestamp === r.timestamp);
      }).map(([row]) => row);
      const coarse = convertRows.filter(([rowNumber]) => {
        if (!x.layout) return false;
        const price = exactSize(cellOf(rowNumber, x.layout.columns.price));
        const quantity = exactSize(cellOf(rowNumber, c.quantity));
        const fee = exactSize(cellOf(rowNumber, x.layout.columns.fee)) ?? { units: 0n, places: 0 };
        if (!price || !quantity || fee.units === 0n) return false;
        const scale = Math.max(price.places + quantity.places + 1, fee.places, 3);
        const slack = 5n * quantity.units * 10n ** BigInt(scale - price.places - quantity.places - 1) + 5n * 10n ** BigInt(scale - 3);
        return slack > fee.units * 10n ** BigInt(scale - fee.places);
      }).map(([row]) => row);
      checks.that(
        "cx-read-convert-precision",
        "Each Convert row's price is written finely enough for its quantity to tell the value received from the value given up within the row's fee",
        coarse.length === 0,
        `On ${rowsText(coarse)} price times quantity can be off by more than the row's fee, because the price is written to too few decimal places for so large a quantity. The cells cannot settle within the fee which value the subtotal is, so the gain or loss on each of those rows may be off by up to its fee`,
        "warning"
      );
      checks.that(
        "cx-read-convert-legs",
        "Each Convert row read gave one sale and one purchase of the coins its Notes name, at one amount with no fee. The side the row lists has the row's own quantity, which its Notes repeat; the other side's quantity comes from the Notes alone (for the coin received, only in the 2021 to 2023 layout, whose rows list the coin given up). In the 2024-on layout the row's quantity is negative exactly when its coin was given up",
        bad.length === 0,
        `Not so on ${rowsText(bad)}`
      );
    }
  }
  if (x.layout) {
    const byCurrency = /* @__PURE__ */ new Map();
    for (const rowNumber of byRow.keys()) {
      const code = (x.layout.columns.currency >= 0 ? cellOf(rowNumber, x.layout.columns.currency) : x.layout.headerCurrency).toUpperCase();
      if (code !== "" && code !== "USD") byCurrency.set(code, [...byCurrency.get(code) ?? [], rowNumber]);
    }
    const other = [...byCurrency.values()].flat();
    checks.that(
      "cx-read-currency",
      "Every row read is priced in US dollars, as the totals on this page are",
      other.length === 0,
      `Priced in another currency: ${[...byCurrency].map(([code, list]) => `${code} on ${list.length} row(s)`).join(", ")}. Those amounts are not dollars and are not added up as dollars here: ${rowsText(other)}`
    );
  }
  return checks.all;
}
function cxExchangeReadChecks(rows, mapping, x, subCent) {
  const checks = new CheckList();
  const c = mapping.columns;
  const k = x.exchange.columns;
  const id = x.exchange.id;
  const cellOf = (rowNumber, col) => col >= 0 ? (rows[rowNumber - 1]?.[col] ?? "").trim() : "";
  const negative = (text) => /^[-−(]/.test(text);
  const signedOf = (text) => {
    const e = exactSize(text);
    return e ? { units: negative(text) ? -e.units : e.units, places: e.places } : null;
  };
  const fillAmount = (t) => {
    const total = signedOf(cellOf(t.rowNumber, c.amount));
    const feeText = cellOf(t.rowNumber, c.fee);
    const fee = feeText === "" ? ZERO : exactSize(feeText);
    if (!total || !fee) return null;
    return t.side === "buy" ? decimalSum(negated(total), negated(fee)) : decimalSum(total, fee);
  };
  if (subCent === "round") {
    const figures = [];
    for (const t of x.trades) {
      const amount = id === "fills" ? fillAmount(t) : exactSize(cellOf(t.rowNumber, c.amount));
      figures.push({ key: `${t.rowNumber}:amount`, rowNumber: t.rowNumber, read: t.amount, exact: amount });
      const feeText = cellOf(t.rowNumber, c.fee);
      if (feeText !== "") figures.push({ key: `${t.rowNumber}:fee`, rowNumber: t.rowNumber, read: t.fee, exact: exactSize(feeText) });
    }
    roundingChecks(checks, figures, x.rounded);
  }
  const bad = (test) => x.trades.filter((t) => !test(t)).map((t) => t.rowNumber);
  const priceTimesSize = (t, amount) => {
    const price = signedOf(cellOf(t.rowNumber, k.price));
    const size = signedOf(cellOf(t.rowNumber, c.quantity));
    return !!price && !!size && !!amount && price.units > 0n && size.units > 0n && amount.units >= 0n && priceTimesQuantityIs(price, size, amount);
  };
  const tolerance = "to within half a cent, plus what the price's last decimal place can move it";
  if (id === "pair-trades") {
    const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const notUsd = bad((t) => new RegExp(`^[XZ]?${escaped(t.asset)}/?Z?USD$`).test(cellOf(t.rowNumber, c.asset).toUpperCase()));
    checks.that("cx-read-pair", "Every row read is priced in US dollars, and its asset is its pair with the dollar part taken off", notUsd.length === 0, `Not so on ${rowsText(notUsd)}`);
    const off = bad((t) => priceTimesSize(t, exactSize(cellOf(t.rowNumber, c.amount))));
    checks.that("cx-read-price-times-size", `Each trade's price times its quantity (vol) is its cost, ${tolerance}`, off.length === 0, `Not so on ${rowsText(off)}: the column read as the cost may not be the cost`);
  } else if (id === "fills") {
    const wrong = bad((t) => {
      const sizeUnit = k.sizeUnit >= 0 ? cellOf(t.rowNumber, k.sizeUnit).toUpperCase() : t.asset;
      return cellOf(t.rowNumber, c.asset).toUpperCase() === `${t.asset}-USD` && cellOf(t.rowNumber, k.unit).toUpperCase() === "USD" && sizeUnit === t.asset;
    });
    checks.that("cx-read-product", "Every fill read is of a product priced in US dollars (<asset>-USD), with its price, fee and total in USD and its size in the asset", wrong.length === 0, `Not so on ${rowsText(wrong)}`);
    const off = bad((t) => priceTimesSize(t, fillAmount(t)));
    checks.that("cx-read-price-times-size", `Each fill's price times its size is its amount (its total less the fee on a buy, plus the fee on a sale), ${tolerance}`, off.length === 0, `Not so on ${rowsText(off)}: the total or the fee may not be what the reader took them for`);
  } else if (id === "app-kinds") {
    const sizeOf = (text) => noteUnits(text.replace(/^[-+−]/, ""));
    const sameMoney = (a, b) => {
      const [p, q] = [exactSize(a), exactSize(b)];
      if (!p || !q) return false;
      const scale = Math.max(p.places, q.places);
      return lift(p.units, p.places, scale) === lift(q.units, q.places, scale);
    };
    const off = bad((t) => {
      const kind = appKind(cellOf(t.rowNumber, c.type));
      if (cellOf(t.rowNumber, k.nativeCurrency).toUpperCase() !== "USD" || kind !== "buy" && kind !== "buy-to" && kind !== "sell") return false;
      if (t.side !== (kind === "sell" ? "sell" : "buy") || t.fee !== 0) return false;
      const [coin, coinText] = kind === "buy-to" ? [cellOf(t.rowNumber, k.toCurrency), cellOf(t.rowNumber, k.toAmount)] : [cellOf(t.rowNumber, c.asset), cellOf(t.rowNumber, c.quantity)];
      if (coin.toUpperCase() !== t.asset || sizeOf(coinText) !== t.quantity || negative(coinText) !== (kind === "sell")) return false;
      const native = cellOf(t.rowNumber, c.amount);
      if (kind === "buy-to" && cellOf(t.rowNumber, c.asset).toUpperCase() === "USD") return sameMoney(cellOf(t.rowNumber, c.quantity), native);
      if (kind === "sell" && cellOf(t.rowNumber, k.toCurrency).toUpperCase() === "USD") return sameMoney(cellOf(t.rowNumber, k.toAmount), native);
      return true;
    });
    checks.that(
      "cx-read-app-sides",
      "Every row read is valued in US dollars and is the side its kind says, its asset and quantity are the coin the row names (To Currency and To Amount for viban_purchase), and where its other side is in US dollars, that side is the Native Amount",
      off.length === 0,
      `Not so on ${rowsText(off)}`
    );
    const kinds = /* @__PURE__ */ new Map();
    for (const s of x.skipped) {
      const kind = cellOf(s.rowNumber, c.type);
      if (kind) kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    }
    checks.that(
      "cx-read-app-kinds",
      `Every row is of a kind read as a buy or a sale (${appReadKinds().join(", ")})`,
      kinds.size === 0,
      `Kinds whose names say they are neither a buy nor a sale, listed and not used: ${[...kinds].map(([kind, n]) => `${kind.slice(0, 60)} (${n} row${n === 1 ? "" : "s"})`).join(", ")}. Rewards, interest, cashback and rebates are not buys; a withdrawal or a move to the exchange is taken as a move to another wallet, so coins spent or paid away from the app by one are not in these totals (a coin sent to another user is not left out: it is a row that could not be read); money locked for an order is not the order, which is read from its own row when it fills. Any other kind is a row that could not be read`,
      "warning"
    );
  } else if (id === "coin-columns") {
    const header = (rows[mapping.headerRow] ?? []).map((h) => h.trim().toUpperCase().replace(/\s+/g, " "));
    const wrong = bad((t) => {
      const coinText = cellOf(t.rowNumber, header.indexOf(`${t.asset} AMOUNT ${t.asset}`));
      const bare = coinText.replace(/[()\s+\-−]/g, "");
      const digits = bare.toUpperCase().endsWith(t.asset) ? bare.slice(0, bare.length - t.asset.length) : bare;
      const usdText = cellOf(t.rowNumber, c.amount);
      const usdZero = exactSize(usdText)?.units === 0n;
      return cellOf(t.rowNumber, c.asset).toUpperCase().replace("/", "") === `${t.asset}USD` && coinText !== "" && noteUnits(digits) === t.quantity && negative(coinText) === (t.side === "sell") && (usdZero || negative(usdText) === (t.side === "buy"));
    });
    checks.that(
      "cx-read-coin-amount",
      "Every trade read is priced in US dollars (its Symbol is its coin and USD), its quantity is its coin's own Amount cell, and that Amount comes in on a buy and goes out on a sale while the USD Amount goes the other way",
      wrong.length === 0,
      `Not so on ${rowsText(wrong)}`
    );
    const coinCells = header.map((h, i) => ({ i, m: /^([A-Z0-9.]+) AMOUNT \1$/.exec(h) ?? /^FEE \(?([A-Z0-9.]+)\)?(?: \1)?$/.exec(h), fee: h.startsWith("FEE") })).filter((x2) => x2.m && x2.m[1] !== "USD");
    const nonZero = (text) => /[1-9]/.test(/\d[\d.,]*/.exec(text)?.[0] ?? "");
    const moved = bad((t) => coinCells.every(({ i, m, fee }) => !fee && m[1] === t.asset || !nonZero(cellOf(t.rowNumber, i))));
    checks.that(
      "cx-read-coin-others",
      "On every trade read, no other coin's Amount and no Fee in a coin is filled in: the trade moves only its own coin and dollars, as it is read",
      moved.length === 0,
      `On ${rowsText(moved)} another coin's Amount or a fee in a coin is not zero; that movement is not in the trade as read, so the row's quantity or cost may be wrong`
    );
  }
  return checks.all;
}

export {
  CX_QUANTITY_PLACES,
  CX_TRADE_ROLES,
  CX_TRADE_LABELS,
  cxGuessTradeColumns,
  cxTradeLayout,
  cxQuantityByCoin,
  CX_APP_KINDS,
  CX_APP_LEFT_OUT_KINDS,
  CX_LEDGER_REFUSAL,
  cxExchangeLayout,
  CX_FIAT_CODES,
  cxSplitPair,
  cxExactDecimal,
  cxMoneyCell,
  cxConvertNote,
  cxTimestamp,
  cxSide,
  cxExtractTrades,
  cxTradeReadChecks,
  cxExchangeReadChecks
};
