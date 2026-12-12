// Synthetic funds for the internal demo. No real LP data.
//
// Fund A ("Meridian") is internally consistent — the GP's statement ties and
// the headline metrics match what the cash flows imply. Nothing should flag.
//
// Fund B ("Ardent") has three PLANTED errors that mirror what actually happens
// on real statements:
//   1. Management fee charged at 2.00% when the LPA says 1.75%  (overcharge)
//   2. A $18,000 capital-account break in Q1-2023 that doesn't tie
//   3. A net IRR / TVPI printed higher than the cash flows support

import type { Cashflow, CapitalPeriod, Fund } from "../lib/types";
import { computeReturns } from "../lib/engine";

interface QEvent {
  end: string;
  call: number;
  dist: number;
  gainLoss: number;
}

function build(
  commitment: number,
  events: QEvent[],
  chargedRatePct: number, // the rate the GP actually deducted
): { periods: CapitalPeriod[]; cashflows: Cashflow[] } {
  const periods: CapitalPeriod[] = [];
  const cashflows: Cashflow[] = [];
  let beginning = 0;

  for (const q of events) {
    const fee = (commitment * (chargedRatePct / 100)) / 4;
    const ending =
      beginning + q.call - q.dist - fee + q.gainLoss;
    periods.push({
      periodEnd: q.end,
      beginningBalance: round(beginning),
      contributions: q.call,
      distributions: q.dist,
      managementFees: round(fee),
      gainLoss: q.gainLoss,
      endingBalance: round(ending),
    });
    if (q.call > 0) cashflows.push({ date: q.end, type: "call", amount: q.call });
    if (q.dist > 0)
      cashflows.push({ date: q.end, type: "distribution", amount: q.dist });
    beginning = ending;
  }
  return { periods, cashflows };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

// ---------------------------------------------------------------- Fund A
const meridianEvents: QEvent[] = [
  { end: "2022-03-31", call: 2_000_000, dist: 0, gainLoss: 40_000 },
  { end: "2022-06-30", call: 1_500_000, dist: 0, gainLoss: 95_000 },
  { end: "2022-09-30", call: 1_000_000, dist: 0, gainLoss: 110_000 },
  { end: "2022-12-31", call: 1_000_000, dist: 0, gainLoss: 150_000 },
  { end: "2023-03-31", call: 500_000, dist: 0, gainLoss: 175_000 },
  { end: "2023-06-30", call: 0, dist: 250_000, gainLoss: 210_000 },
  { end: "2023-09-30", call: 0, dist: 0, gainLoss: 240_000 },
  { end: "2023-12-31", call: 0, dist: 400_000, gainLoss: 300_000 },
];

const meridianBuilt = build(8_000_000, meridianEvents, 1.75);
const meridianReturns = computeReturns({
  commitment: 8_000_000,
  cashflows: meridianBuilt.cashflows,
  periods: meridianBuilt.periods,
} as Fund);

const meridian: Fund = {
  id: "meridian-iii",
  name: "Meridian Capital Partners III",
  strategy: "Mid-market buyout",
  vintage: 2022,
  commitment: 8_000_000,
  feeSchedule: [
    { fromDate: "2000-01-01", toDate: "2100-01-01", annualRatePct: 1.75, basis: "committed" },
  ],
  periods: meridianBuilt.periods,
  cashflows: meridianBuilt.cashflows,
  reported: {
    irrPct: round(meridianReturns.irrPct),
    tvpi: round2(meridianReturns.tvpi),
    dpi: round2(meridianReturns.dpi),
    rvpi: round2(meridianReturns.rvpi),
    moic: round2(meridianReturns.moic),
    totalFees: meridianBuilt.periods.reduce((s, p) => s + p.managementFees, 0),
  },
};

// ---------------------------------------------------------------- Fund B
const ardentEvents: QEvent[] = [
  { end: "2022-03-31", call: 2_500_000, dist: 0, gainLoss: 50_000 },
  { end: "2022-06-30", call: 1_500_000, dist: 0, gainLoss: 120_000 },
  { end: "2022-09-30", call: 1_000_000, dist: 0, gainLoss: 90_000 },
  { end: "2022-12-31", call: 1_000_000, dist: 0, gainLoss: 160_000 },
  { end: "2023-03-31", call: 500_000, dist: 0, gainLoss: 200_000 },
  { end: "2023-06-30", call: 0, dist: 300_000, gainLoss: 250_000 },
  { end: "2023-09-30", call: 0, dist: 0, gainLoss: 300_000 },
  { end: "2023-12-31", call: 0, dist: 500_000, gainLoss: 350_000 },
];

// GP actually deducted 2.00% (the overcharge is baked into the balances).
const ardentBuilt = build(10_000_000, ardentEvents, 2.0);

// Shadow returns on the (clean, pre-tamper) data — this is the truth.
const ardentTrue = computeReturns({
  commitment: 10_000_000,
  cashflows: ardentBuilt.cashflows,
  periods: ardentBuilt.periods,
} as Fund);

// PLANT error #2: a $18,000 break in the Q1-2023 ending balance (index 4).
// NAV (last period ending) is left untouched, so returns stay clean.
ardentBuilt.periods[4] = {
  ...ardentBuilt.periods[4],
  endingBalance: round(ardentBuilt.periods[4].endingBalance + 18_000),
};

const ardent: Fund = {
  id: "ardent-ii",
  name: "Ardent Growth Fund II",
  strategy: "Growth equity",
  vintage: 2022,
  commitment: 10_000_000,
  // LPA says 1.75% on committed — but the GP charged 2.00% above.
  feeSchedule: [
    { fromDate: "2000-01-01", toDate: "2100-01-01", annualRatePct: 1.75, basis: "committed" },
  ],
  periods: ardentBuilt.periods,
  cashflows: ardentBuilt.cashflows,
  // PLANT error #3: headline IRR / TVPI printed higher than the cash flows support.
  reported: {
    irrPct: round(ardentTrue.irrPct + 0.9),
    tvpi: round2(ardentTrue.tvpi + 0.04),
    dpi: round2(ardentTrue.dpi),
    rvpi: round2(ardentTrue.rvpi + 0.04),
    moic: round2(ardentTrue.tvpi + 0.04),
    totalFees: ardentBuilt.periods.reduce((s, p) => s + p.managementFees, 0),
  },
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export const FUNDS: Fund[] = [ardent, meridian];
