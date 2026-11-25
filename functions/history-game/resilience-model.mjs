import {
  applyListedTrade,
  emergencyListedSales,
  listedValue,
  markListed,
  withListedShares,
} from "./dealing-model.mjs";

export const STARTING_NET_WORTH = 20000;
export const STARTING_INVESTMENT_CASH = 3500;

export const INDUSTRIES = Object.freeze({
  electronics: {
    name: "Electronics and semiconductors",
    description: "Higher export margins; sensitive to trade and falling orders.",
    openingFactoryValue: 2600, build: 4800, cost: 69,
    domesticPrice: 106, exportPrice: 119, overhead: 900,
    domestic: 62, export: 50, cycle: 1.25, delay: 0.18,
    depreciation: 0.04, electronics: 0.8, autos: 0.1,
  },
  machinery: {
    name: "Automotive components and machinery",
    description: "Export exposure and substantial factory bills.",
    openingFactoryValue: 2400, build: 4500, cost: 68,
    domesticPrice: 100, exportPrice: 113, overhead: 850,
    domestic: 62, export: 46, cycle: 1, delay: 0.20,
    depreciation: 0.03, electronics: 0.1, autos: 0.8,
  },
  essentials: {
    name: "Food and household essentials",
    description: "Steadier domestic orders, but thinner margins.",
    openingFactoryValue: 1600, build: 3300, cost: 61,
    domesticPrice: 87, exportPrice: 94, overhead: 700,
    domestic: 100, export: 12, cycle: 0.35, delay: 0.06,
    depreciation: 0.025, electronics: 0, autos: 0,
  },
  materials: {
    name: "Construction materials",
    description: "Sensitive to construction demand; customers often pay later.",
    openingFactoryValue: 2500, build: 4700, cost: 66,
    domesticPrice: 102, exportPrice: 110, overhead: 1000,
    domestic: 108, export: 8, cycle: 1.35, delay: 0.25,
    depreciation: 0.03, electronics: 0, autos: 0.05,
  },
});

const copy = (value) => JSON.parse(JSON.stringify(value));
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const middle = ([low, high]) => (low + high) / 2;

export function industryFor(id) {
  if (!Object.prototype.hasOwnProperty.call(INDUSTRIES, id)) {
    throw new Error("Choose an available industry.");
  }
  return INDUSTRIES[id];
}

export function initialCompany(industry, director = "conservative") {
  const factoryBook = industryFor(industry).openingFactoryValue * 2;

  return withListedShares({
    industry,
    director,
    initialNetWorth: STARTING_NET_WORTH,
    cash: STARTING_NET_WORTH - STARTING_INVESTMENT_CASH - factoryBook,
    advisorCash: STARTING_INVESTMENT_CASH,
    debt: 0,
    borrowed: 0,
    property: 0,
    propertyBought: 0,
    propertySold: 0,
    propertySaleCap: 0,
    factories: 2,
    factoryBook,
    boardCapital: 0,
    inventory: 0,
    inventoryBook: 0,
    receivables: 0,
    recentOperatingCash: 0,
    suspended: false,
    failureReason: "",
  });
}

export function investmentValue(state) {
  return state.advisorCash + listedValue(state) + state.property - state.debt;
}

export function companyValue(state) {
  return state.cash + state.factoryBook + state.inventoryBook +
    state.receivables + investmentValue(state);
}

export function companyTerms(state, rules, brief) {
  const p = industryFor(state.industry);
  const e = rules.economy;
  const trade = (brief.events || []).filter(({ id }) =>
    ["electronics", "car-threat", "car-settlement"].includes(id)
  );
  const exposure = (id) => id === "electronics" ? p.electronics : p.autos;
  const sectorAdjustment = (key) => trade.reduce(
    (sum, event) => sum + event.effects[key] * exposure(event.id), 0
  );

  const exportBenchmark = middle(brief.forecast.export) -
    trade.reduce((sum, event) => sum + event.effects.exportDelta, 0);

  const domestic = Math.max(0, Math.round(
    p.domestic * clamp(
      1 + p.cycle * (middle(brief.forecast.domestic) / 100 - 1), 0.25, 1.7
    )
  ));

  const exports = Math.max(0, Math.round(
    p.export * clamp(1 + p.cycle * (exportBenchmark / 75 - 1), 0.15, 1.8) +
    sectorAdjustment("exportDelta")
  ));

  const uncertainty = state.industry === "essentials"
    ? 0.12 : brief.index < 4 ? 0.16 : 0.22;
  const range = (n) => [
    Math.max(0, Math.floor(n * (1 - uncertainty))),
    Math.ceil(n * (1 + uncertainty)),
  ];
  const priceFactor = clamp(1 + (e.priceLevel - 1) * p.cycle, 0.55, 1.5);
  const bookPerFactory = state.factories
    ? Math.floor(state.factoryBook / state.factories) : 0;

  return {
    forecast: { domestic: range(domestic), export: range(exports) },
    center: { domestic, export: exports },
    factoryPrice: p.build,
    closeFee: Math.ceil(p.build * 0.40),
    factoryResale: Math.floor(bookPerFactory * 0.35),
    factoryCapacity: 50,
    maxFactories: 5,
    overhead: Math.round(p.overhead * e.payrollLevel),
    depreciation: p.depreciation,
    unitCost: Math.max(1, Math.round(p.cost * e.costLevel)),
    domesticPrice: Math.max(1, Math.round(p.domesticPrice * priceFactor)),
    exportPrice: Math.max(
      1, Math.round(p.exportPrice * priceFactor + sectorAdjustment("exportPriceDelta"))
    ),
    paymentDelay: clamp(p.delay + e.delay, 0, 0.60),
    storage: 5,
  };
}

function creditLimit(state, rules) {
  const worth = Math.max(0, companyValue(state));
  const collateral = rules.creditBase + worth * 0.12 +
    state.property * 0.65 + listedValue(state) * 0.18 +
    state.factoryBook * 0.45 + state.receivables * 0.10 +
    Math.max(0, state.recentOperatingCash) * 0.55;

  return Math.max(0, Math.floor(Math.min(
    rules.maxDebt, worth * 1.8,
    collateral * rules.creditFactor * (state.recentOperatingCash < 0 ? 0.85 : 1)
  )));
}

export function availableInvestmentCash(state, reserved = 0) {
  return Math.max(0, state.advisorCash - reserved);
}

export function financeLimits(state, rules, reserved = 0) {
  const availableCash = availableInvestmentCash(state, reserved);
  const roundLoanCap = Math.min(
    rules.maxNewDebt, Math.floor(Math.max(0, companyValue(state)) * 0.35)
  );

  return {
    borrow: Math.max(0, Math.min(
      roundLoanCap - state.borrowed,
      creditLimit(state, rules) - state.debt
    )),
    repay: Math.min(availableCash, state.debt),
    buyProperty: Math.max(0, Math.min(
      availableCash, rules.maxInvestmentPurchase - state.propertyBought
    )),
    sellProperty: Math.max(0, Math.min(
      state.property, state.propertySaleCap - state.propertySold
    )),
  };
}

export function applyFinance(state, rules, kind, amount, reserved = 0) {
  const limits = financeLimits(state, rules, reserved);

  if (
    state.suspended ||
    !Object.prototype.hasOwnProperty.call(limits, kind) ||
    !Number.isSafeInteger(amount) || amount < 1 || amount > limits[kind]
  ) {
    throw new Error("That amount is no longer available. Check the current limit.");
  }

  const next = { ...state };
  let cashChange;

  switch (kind) {
    case "borrow":
      next.debt += amount;
      next.borrowed += amount;
      cashChange = amount;
      break;
    case "repay":
      next.debt -= amount;
      cashChange = -amount;
      break;
    case "buyProperty":
      next.property += amount;
      next.propertyBought += amount;
      cashChange = -amount;
      break;
    case "sellProperty":
      next.property -= amount;
      next.propertySold += amount;
      cashChange = Math.floor(amount * rules.propertyBid);
      if (cashChange < 1) throw new Error("The sale is too small.");
      break;
    default:
      throw new Error("Choose a finance action.");
  }

  next.advisorCash += cashChange;
  return { state: next, receipt: { kind, amount, cashChange } };
}

export function tradeWithInvestmentCash(state, prices, symbol, side, lots, reserved = 0) {
  const result = applyListedTrade(
    { ...state, cash: state.advisorCash },
    prices, symbol, side, lots, availableInvestmentCash(state, reserved)
  );

  return {
    state: { ...result.state, advisorCash: result.state.cash, cash: state.cash },
    receipt: result.receipt,
  };
}

export function exportUnitsFor(decision, openingInventory = 0) {
  if (!decision) return null;

  if (Object.prototype.hasOwnProperty.call(decision, "exportUnits")) {
    return decision.exportUnits;
  }

  // Read plans saved before the desk switched to a whole-number input.
  if (
    Number.isSafeInteger(decision.exports) &&
    decision.exports >= 0 && decision.exports <= 100
  ) {
    return Math.floor((openingInventory + decision.production) * decision.exports / 100);
  }

  return null;
}

export function prepareProduction(state, input, rules, brief) {
  const terms = companyTerms(state, rules, brief);
  const isPlan = input && typeof input === "object" && !Array.isArray(input);
  const split = isPlan && ("japanNew" in input || "overseasNew" in input);
  const japanNew = split ? input.japanNew : null;
  const overseasNew = split ? input.overseasNew : null;
  const splitOK = !split || (
    Number.isSafeInteger(japanNew) && japanNew >= 0 &&
    Number.isSafeInteger(overseasNew) && overseasNew >= 0
  );
  const production = split && splitOK
    ? japanNew + overseasNew
    : input?.production;
  const quantitiesOK = isPlan && splitOK &&
    Number.isSafeInteger(production) && Number.isSafeInteger(input.factories);

  const change = quantitiesOK && input.factories >= -1 && input.factories <= 3
    ? input.factories : 0;
  const factories = state.factories + change;
  const buildCost = Math.max(0, change) * terms.factoryPrice;
  const closeFee = change < 0 ? terms.closeFee : 0;
  const resale = change < 0 ? terms.factoryResale : 0;
  const factoryCashChange = resale - closeFee - buildCost;
  const factoryReserve = Math.max(0, -factoryCashChange);

  const productiveFactories = Math.max(0, state.factories + Math.min(change, 0));
  const physicalCapacity = productiveFactories * terms.factoryCapacity;
  const capacity = physicalCapacity;
  const overhead = Math.max(state.factories, factories) * terms.overhead;
  const fundedCapacity = Math.max(0, Math.min(
    capacity, Math.floor(state.cash / terms.unitCost)
  ));

  const validOutput = quantitiesOK && production >= 0 && production <= fundedCapacity;
  const unusedBeforeContract = validOutput ? capacity - production : 0;
  const hadContract = state.contractLine === true;
  const setupCost = Math.ceil(terms.factoryPrice * 0.12);
  const returnCost = Math.ceil(terms.factoryPrice * 0.08);

  // The director uses spare capacity only; your own orders are not displaced.
  const enoughSpareCapacity = capacity > 0 &&
    unusedBeforeContract >= Math.ceil(capacity * 0.20);
  const canPaySetup = validOutput &&
    state.cash - production * terms.unitCost >= setupCost;
  const contractLine = enoughSpareCapacity && (hadContract || canPaySetup);
  const contractCapacity = contractLine
    ? Math.min(terms.factoryCapacity, unusedBeforeContract) : 0;
  const switchCost = contractLine === hadContract ? 0 :
    contractLine ? setupCost : returnCost;
  const contractPayment = Math.floor(
    terms.overhead * 0.70 * contractCapacity / terms.factoryCapacity
  );
  const contractChange = contractLine === hadContract ? "none" :
    contractLine ? "started" : "ended";

  // Carry-over stock uses the PUBLIC forecast mix, never actual orders.
  const totalDemand = terms.center.domestic + terms.center.export;
  const stockForExport = totalDemand > 0
    ? Math.round(state.inventory * terms.center.export / totalDemand)
    : 0;

  const available = quantitiesOK ? state.inventory + production : state.inventory;
  const exportUnits = !quantitiesOK ? null : split
    ? overseasNew + stockForExport
    : exportUnitsFor(input, state.inventory);

  let problem = "";
  if (state.suspended) problem = "The company is closed.";
  else if (!quantitiesOK || production < 0) {
    problem = "Use whole numbers of zero or more for new goods.";
  } else if (
    input.factories < -1 || input.factories > 3 ||
    factories < 1 || factories > terms.maxFactories
  ) {
    problem = "Keep 1–5 factories. Open at most three or close one per round.";
} else if (factoryReserve > state.advisorCash) {
    problem = "There is not enough investment cash for this factory decision.";
  } else if (production > capacity) {
    problem = `Japan and overseas together must be ${capacity} new goods or fewer.`;
  } else if (production > fundedCapacity) {
    problem = `The company can fund up to ${fundedCapacity} new goods from operating cash.`;
  } else if (!Number.isSafeInteger(exportUnits) || exportUnits < 0 || exportUnits > available) {
    problem = `Send a whole number from 0 to ${available} goods overseas.`;
  }

  return {
    valid: !problem, problem, terms, capacity, physicalCapacity, fundedCapacity, factories,
    buildCost, closeFee, resale, overhead, stockForExport,
    factoryCashChange, factoryReserve,
    contractLine, contractChange, contractCapacity, contractPayment, switchCost,
    productionCost: quantitiesOK ? production * terms.unitCost : 0,
    decision: problem ? null : {
      production, exportUnits, factories: change,
      ...(split ? { japanNew, overseasNew } : {}),
    },
  };
}

export function reservedFactoryCash(state, decision, rules, brief) {
  if (!decision || !rules || !brief || state.suspended) return 0;
  return prepareProduction(state, decision, rules, brief).factoryReserve;
}

/* Only management uses this fallback. It does not know actual orders. */
function neutralDecision(state, rules, brief) {
  const plan = prepareProduction(
    state, { production: 0, exports: 0, factories: 0 }, rules, brief
  );
  const { terms } = plan;
  const budgetedOutput = Math.min(plan.fundedCapacity, Math.max(
    0, Math.floor((state.cash - plan.overhead) / terms.unitCost)
  ));

  let best = { production: 0, exports: 0, factories: 0 };
  let bestMargin = -Infinity;

  for (let production = 0; production <= budgetedOutput; production += 1) {
    const available = state.inventory + production;

    for (let exports = 0; exports <= 100; exports += 5) {
      const allocated = Math.floor(available * exports / 100);
      const soldExport = Math.min(allocated, terms.center.export);
      const soldDomestic = Math.min(available - allocated, terms.center.domestic);
      const unsold = available - soldExport - soldDomestic;
      const margin = soldExport * terms.exportPrice + soldDomestic * terms.domesticPrice -
        production * terms.unitCost - unsold * terms.storage;

      if (margin > bestMargin) {
        bestMargin = margin;
        best = { production, exports, factories: 0 };
      }
    }
  }

  return best;
}

export function openCompany(state, packet) {
  const before = copy(state);
  let after = copy(state);
  let directorAdded = 0;
  let directorContribution = 0;

  if (!after.suspended) {
    after.property = Math.max(0, Math.round(
      after.property * (1 + packet.combined.propertyBps / 10000)
    ));
    after.propertyBought = 0;
    after.propertySold = 0;
    after.propertySaleCap = Math.floor(after.property * packet.rules.propertySaleFraction);
    after.borrowed = 0;
    after = markListed(after, packet.dealing.path[0]);

    const terms = companyTerms(after, packet.rules, packet.brief);
    const prior = after.lastProduction;
    const currentCapacity = after.factories * terms.factoryCapacity;
    const expandedCapacity = currentCapacity + terms.factoryCapacity;
    const demandAtLowForecast = terms.forecast.domestic[0] + terms.forecast.export[0];
    const cashToRunExpandedPlant = expandedCapacity * terms.unitCost +
      (after.factories + 1) * terms.overhead;

    // The expansion grant buys the factory, not the cash to run it.
    // Strong orders alone are not evidence that another factory is needed.
    const ranNearCapacity = prior &&
      prior.physicalCapacity === currentCapacity &&
      prior.contractCapacity === 0 &&
      prior.fundedCapacity >= currentCapacity &&
      prior.production >= currentCapacity * 0.90;

    const trulyShortOfGoods = prior &&
      prior.totalDemand >= prior.goodsOffered + 10 &&
      prior.unsold <= 5;

    if (
      after.director === "expansion-minded" &&
      [2, 3].includes(packet.index) &&
      !after.boardCapital &&
      !after.contractLine &&
      after.factories < terms.maxFactories &&
      ranNearCapacity &&
      trulyShortOfGoods &&
      demandAtLowForecast - after.inventory >= expandedCapacity - 10 &&
      after.cash >= cashToRunExpandedPlant
    ) {
      directorAdded = 1;
      directorContribution = terms.factoryPrice;
      after.factories += directorAdded;
      after.factoryBook += directorContribution;
      after.boardCapital += directorContribution;
    }
  }

  return { round: packet.index, before, after, directorAdded, directorContribution };
}

// This measures the investment desk before company bills or emergency sales.
export function adviserRoundResult(state, opening, rules, brief) {
  const marketChange = investmentValue(state) - investmentValue(opening.before);
  const interest = Math.ceil((opening.after.debt + state.borrowed) * brief.rate);
  const propertyIncome = Math.floor(state.property * rules.propertyYield);

  return {
    marketChange, interest, propertyIncome,
    result: marketChange + propertyIncome - interest,
  };
}

export function closeCompany(state, input, packet, opening) {
  const { rules, brief } = packet;
  const base = {
    round: packet.index, date: brief.date,
    directorAdded: opening.directorAdded,
    openingWorth: companyValue(opening.after),
  };

  if (state.suspended) {
    return { ...base, after: copy(state), inactive: true };
  }

  const plan = prepareProduction(
    state, input || neutralDecision(state, rules, brief), rules, brief
  );
  if (!plan.valid) throw new Error(plan.problem);

  const t = plan.terms;
  const next = copy(state);
  const shock = packet.outcome.economy[state.industry];
  const domesticDemand = Math.max(0, Math.round(t.center.domestic * shock.domesticFactor));
  const exportDemand = Math.max(0, Math.round(t.center.export * shock.exportFactor));
  const available = state.inventory + plan.decision.production;
  const exportAllocation = plan.decision.exportUnits;
  const soldExport = Math.min(exportAllocation, exportDemand);
  const soldDomestic = Math.min(available - exportAllocation, domesticDemand);
  const sold = soldDomestic + soldExport;
  const unsold = available - sold;
  const revenue = soldDomestic * t.domesticPrice + soldExport * t.exportPrice;
  const invoices = Math.round(revenue * t.paymentDelay);
  const invoiceLoss = Math.round(state.receivables * shock.writeOff);
  const received = revenue - invoices + state.receivables - invoiceLoss;

  const goodsCost = state.inventoryBook + plan.productionCost;
  const costSold = available ? Math.floor(goodsCost * sold / available) : 0;
  const inventoryBook = Math.min(
    goodsCost - costSold,
    Math.floor(unsold * Math.min(t.domesticPrice, t.exportPrice) * 0.85)
  );
  const storage = unsold * t.storage;
  const soldFactoryBook = plan.decision.factories < 0
    ? Math.floor(state.factoryBook / state.factories) : 0;

  next.factories = plan.factories;
  next.factoryBook += plan.buildCost - soldFactoryBook;
  const depreciation = Math.min(next.factoryBook, Math.ceil(next.factoryBook * t.depreciation));
  next.factoryBook -= depreciation;
  next.inventory = unsold;
  next.inventoryBook = inventoryBook;
  next.receivables = invoices;

const idleCapacity = Math.max(
    0, plan.physicalCapacity - plan.decision.production - plan.contractCapacity
  );
  const idleFactoryCost = Math.round(idleCapacity / t.factoryCapacity * t.overhead);

  const operations = {
    physicalCapacity: plan.physicalCapacity,
    fundedCapacity: plan.fundedCapacity,
    production: plan.decision.production,
    contractChange: plan.contractChange,
    contractCapacity: plan.contractCapacity,
    goodsOffered: available,
    totalDemand: domesticDemand + exportDemand,
    unsold,
    idleCapacity,
    idleFactoryCost,
    overhead: plan.overhead,
    contractPayment: plan.contractPayment,
    switchCost: plan.switchCost,
  };

  next.lastProduction = operations;
  next.contractLine = plan.contractLine;

  const operatingCashFlow = received + plan.contractPayment - plan.productionCost -
    plan.overhead - storage - plan.switchCost;
  next.recentOperatingCash = Math.round((state.recentOperatingCash + operatingCashFlow) / 2);
  next.cash += operatingCashFlow;

  const {
    marketChange, interest, propertyIncome, result: marketAndFinance,
  } = adviserRoundResult(state, opening, rules, brief);

  const principal = Math.min(state.debt, Math.max(
    Math.ceil(state.debt * rules.principalRate),
    state.debt - creditLimit(state, rules)
  ));

  next.advisorCash += plan.factoryCashChange + propertyIncome - interest - principal;
  next.debt -= principal;

  // Separate budgets for normal decisions; the company still backs its bills.
  const companyPaidBank = Math.max(0, -next.advisorCash);
  if (companyPaidBank) {
    next.cash -= companyPaidBank;
    next.advisorCash = 0;
  }

  const investmentCashUsed = Math.min(next.advisorCash, Math.max(0, -next.cash));
  next.cash += investmentCashUsed;
  next.advisorCash -= investmentCashUsed;

  let forcedLoss = emergencyListedSales(next, rules.emergencyStockRate).loss;

  if (next.cash < 0 && next.property > 0) {
    const book = Math.min(next.property, Math.ceil(-next.cash / rules.emergencyPropertyRate));
    const proceeds = Math.floor(book * rules.emergencyPropertyRate);
    next.property -= book;
    next.cash += proceeds;
    forcedLoss += book - proceeds;
  }

  while (next.cash < 0 && next.factories > 0) {
    const book = Math.floor(next.factoryBook / next.factories);
    const proceeds = Math.floor(book * 0.50);
    next.factories -= 1;
    next.factoryBook -= book;
    next.cash += proceeds;
    forcedLoss += book - proceeds;
  }

  const unpaid = Math.max(0, -next.cash);
  next.cash += unpaid;
  next.debt += unpaid;
  next.failureReason = unpaid > 0 ? "The company could not pay its bills after emergency sales."
    : next.factories === 0 ? "The company lost all its factories."
    : companyValue(next) <= 0 ? "Company liabilities reached or exceeded its assets." : "";
  next.suspended = Boolean(next.failureReason);
  if (next.suspended) next.contractLine = false;
  const operatingProfit = revenue + plan.contractPayment -
    (goodsCost - inventoryBook) - plan.overhead - storage - invoiceLoss - depreciation -
    soldFactoryBook + plan.resale - plan.closeFee - plan.switchCost;
  const netChange = companyValue(next) - companyValue(opening.before);

  if (netChange !== opening.directorContribution + marketAndFinance + operatingProfit - forcedLoss) {
    throw new Error("The company accounts do not reconcile.");
  }

  const openingRiskAssets = listedValue(opening.before) + opening.before.property;
  const riskAssets = listedValue(state) + state.property;

  return {
    ...base, inactive: false, after: next, decision: plan.decision,
    forecast: t.forecast, domesticDemand, exportDemand,
    capacity: plan.capacity, openingInventory: state.inventory,
    soldDomestic, soldExport, unsold, storage, operations,
    operatingCashFlow, operatingProfit, marketAndFinance, netChange,
    interest, principal, companyPaidBank, investmentCashUsed, forcedLoss,
    financeEvidence: {
      marketChange,
      newBorrowing: state.borrowed,
      debtBeforePayment: state.debt,
      investmentCash: state.advisorCash,
      riskAssets,
      openingRiskAssets,
      openingGrossAssets: companyValue(opening.before) + opening.before.debt,
    },
  };
}

export function companyReport(state, history) {
  let peak = state.initialNetWorth;
  let drawdown = 0;

  for (const entry of history) {
    for (const value of [entry.openingWorth, companyValue(entry.after)]) {
      peak = Math.max(peak, value);
      drawdown = Math.max(drawdown, (peak - value) / peak);
    }
  }

  const netWorth = companyValue(state);
  const forcedLoss = history.reduce((sum, entry) => sum + (entry.forcedLoss || 0), 0);

  return {
    netWorth,
    peak,
    drawdown,
    belowPeak: Math.max(0, peak - netWorth),
    cash: state.cash,
    debt: state.debt,
    forcedLoss,
    outcome: state.suspended ? "Closed" :
      forcedLoss > 0 ? "Operating after emergency sales" : "Operating",
    reason: state.failureReason,
  };
}