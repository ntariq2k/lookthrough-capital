// Shadow Book verification engine.
//
// This is the part the LP is actually paying for: independent re-computation
// of the numbers the GP reported, from first principles. It does NOT trust the
// GP's headline figures — it rebuilds them from the capital account and the
// dated cash flows and reports where they diverge.

import type {
  Fund,
  FeeRow,
  RollForwardRow,
  ShadowReturns,
  ReturnRow,
  Exception,
  VerificationResult,
  Basis,
} from "./types";

const MS_PER_YEAR = 365 * 24 * 3600 * 1000;

// ---- thresholds (materiality) ----
const FEE_TOL = 500; // $ per fund
const TIE_TOL = 1; // $ rounding
const IRR_TOL = 0.25; // percentage points
const MULT_TOL = 0.02; // x

function yearFraction(from: string, to: string): number {
  return (new Date(to).getTime() - new Date(from).getTime()) / MS_PER_YEAR;
}

/** XIRR — Newton-Raphson with a bisection fallback. Returns a decimal rate. */
export function xirr(flows: { date: string; amount: number }[]): number | null {
  const sorted = [...flows].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  );
  if (sorted.length < 2) return null;
  const t0 = sorted[0].date;
  const npv = (r: number) =>
    sorted.reduce(
      (s, f) => s + f.amount / Math.pow(1 + r, yearFraction(t0, f.date)),
      0,
    );
  const dNpv = (r: number) =>
    sorted.reduce((s, f) => {
      const t = yearFraction(t0, f.date);
      return s - (t * f.amount) / Math.pow(1 + r, t + 1);
    }, 0);

  // Newton
  let r = 0.1;
  for (let i = 0; i < 100; i++) {
    const f = npv(r);
    if (Math.abs(f) < 1e-6) return r;
    const df = dNpv(r);
    if (df === 0 || !isFinite(df)) break;
    let rn = r - f / df;
    if (!isFinite(rn)) break;
    if (rn <= -0.9999) rn = -0.9999;
    if (Math.abs(rn - r) < 1e-9) return rn;
    r = rn;
  }

  // Bisection fallback over a wide bracket
  let lo = -0.9999;
  let hi = 10;
  let flo = npv(lo);
  let fhi = npv(hi);
  if (flo * fhi > 0) return null;
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    const fm = npv(mid);
    if (Math.abs(fm) < 1e-6) return mid;
    if (flo * fm < 0) {
      hi = mid;
      fhi = fm;
    } else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

function basisAmount(fund: Fund, basis: Basis, _periodEnd: string): number {
  // v1 supports the committed basis directly. invested/nav bases resolve to
  // committed as a placeholder until we ingest those series (v1.1).
  switch (basis) {
    case "committed":
    default:
      return fund.commitment;
  }
}

function scheduleFor(fund: Fund, periodEnd: string) {
  const hit = fund.feeSchedule.find(
    (e) => periodEnd >= e.fromDate && periodEnd <= e.toDate,
  );
  return hit ?? fund.feeSchedule[fund.feeSchedule.length - 1];
}

/** Recompute the management fee the LP SHOULD have been charged, per the LPA. */
export function recomputeFees(fund: Fund): FeeRow[] {
  return fund.periods.map((p) => {
    const sched = scheduleFor(fund, p.periodEnd);
    const base = basisAmount(fund, sched.basis, p.periodEnd);
    const expected = (base * (sched.annualRatePct / 100)) / 4; // quarterly
    return {
      periodEnd: p.periodEnd,
      basis: sched.basis,
      rate: sched.annualRatePct,
      expected,
      reported: p.managementFees,
      delta: p.managementFees - expected,
    };
  });
}

/** Tie every capital-account roll-forward, plus quarter-to-quarter continuity. */
export function checkRollForward(fund: Fund): RollForwardRow[] {
  return fund.periods.map((p, i) => {
    const expectedEnding =
      p.beginningBalance +
      p.contributions -
      p.distributions -
      p.managementFees +
      p.gainLoss;
    const diff = p.endingBalance - expectedEnding;
    const continuityDiff =
      i > 0 ? p.beginningBalance - fund.periods[i - 1].endingBalance : null;
    const ties =
      Math.abs(diff) <= TIE_TOL &&
      (continuityDiff === null || Math.abs(continuityDiff) <= TIE_TOL);
    return {
      periodEnd: p.periodEnd,
      beginningBalance: p.beginningBalance,
      contributions: p.contributions,
      distributions: p.distributions,
      managementFees: p.managementFees,
      gainLoss: p.gainLoss,
      reportedEnding: p.endingBalance,
      expectedEnding,
      diff,
      continuityDiff,
      ties,
    };
  });
}

/** Recompute LP-level returns from the dated cash flows and the ending NAV. */
export function computeReturns(fund: Fund): ShadowReturns {
  const contributions = fund.cashflows
    .filter((c) => c.type === "call")
    .reduce((s, c) => s + c.amount, 0);
  const distributions = fund.cashflows
    .filter((c) => c.type === "distribution")
    .reduce((s, c) => s + c.amount, 0);
  const last = fund.periods[fund.periods.length - 1];
  const nav = last ? last.endingBalance : 0;

  const flows = fund.cashflows.map((c) => ({
    date: c.date,
    amount: c.type === "call" ? -c.amount : c.amount,
  }));
  if (last) flows.push({ date: last.periodEnd, amount: nav });

  const irr = xirr(flows);
  const tvpi = contributions ? (distributions + nav) / contributions : 0;
  const dpi = contributions ? distributions / contributions : 0;
  const rvpi = contributions ? nav / contributions : 0;

  return {
    irrPct: irr === null ? NaN : irr * 100,
    tvpi,
    dpi,
    rvpi,
    moic: tvpi, // LP-net MOIC == TVPI at this level
    contributions,
    distributions,
    nav,
  };
}

export function runVerification(fund: Fund): VerificationResult {
  const fees = recomputeFees(fund);
  const feeTotals = fees.reduce(
    (a, f) => ({
      expected: a.expected + f.expected,
      reported: a.reported + f.reported,
      delta: a.delta + f.delta,
    }),
    { expected: 0, reported: 0, delta: 0 },
  );

  const rollForward = checkRollForward(fund);
  const returns = computeReturns(fund);

  const returnRows: ReturnRow[] = [
    row("irr", "Net IRR", fund.reported.irrPct, returns.irrPct, "pct", IRR_TOL),
    row("tvpi", "TVPI", fund.reported.tvpi, returns.tvpi, "x", MULT_TOL),
    row("dpi", "DPI", fund.reported.dpi, returns.dpi, "x", MULT_TOL),
    row("rvpi", "RVPI", fund.reported.rvpi, returns.rvpi, "x", MULT_TOL),
    row("moic", "MOIC", fund.reported.moic, returns.moic, "x", MULT_TOL),
  ];

  const exceptions: Exception[] = [];

  // Fees
  if (Math.abs(feeTotals.delta) > FEE_TOL) {
    const over = feeTotals.delta > 0;
    exceptions.push({
      id: "fee-total",
      severity: "high",
      category: "Fees",
      title: over
        ? "Management fee overcharged vs. LPA terms"
        : "Management fee undercharged vs. LPA terms",
      detail: `GP charged ${money(feeTotals.reported)} in management fees; the LPA terms imply ${money(
        feeTotals.expected,
      )}. Difference of ${money(Math.abs(feeTotals.delta))} across ${
        fees.length
      } quarters.`,
      impact: Math.abs(feeTotals.delta),
    });
  }

  // Roll-forward integrity
  for (const r of rollForward) {
    if (Math.abs(r.diff) > TIE_TOL) {
      exceptions.push({
        id: `rf-${r.periodEnd}`,
        severity: "high",
        category: "Integrity",
        title: `Capital account does not tie — ${r.periodEnd}`,
        detail: `Reported ending ${money(r.reportedEnding)} vs. rebuilt ${money(
          r.expectedEnding,
        )} (beginning + calls − distributions − fees ± P&L). Off by ${money(
          r.diff,
        )}.`,
        impact: Math.abs(r.diff),
      });
    }
    if (r.continuityDiff !== null && Math.abs(r.continuityDiff) > TIE_TOL) {
      exceptions.push({
        id: `cont-${r.periodEnd}`,
        severity: "medium",
        category: "Integrity",
        title: `Opening balance doesn't roll forward — ${r.periodEnd}`,
        detail: `This quarter's opening ${money(
          r.beginningBalance,
        )} does not equal the prior quarter's close. Off by ${money(
          r.continuityDiff,
        )}.`,
        impact: Math.abs(r.continuityDiff),
      });
    }
  }

  // Performance
  for (const rr of returnRows) {
    if (!rr.breached) continue;
    const dir = rr.delta > 0 ? "overstated" : "understated";
    const gap =
      rr.unit === "pct" ? `${Math.abs(rr.delta).toFixed(2)}%` : `${Math.abs(rr.delta).toFixed(2)}x`;
    exceptions.push({
      id: `ret-${rr.key}`,
      severity: rr.key === "irr" ? "high" : "medium",
      category: "Performance",
      title: `${rr.label} ${dir} vs. your cash flows`,
      detail: `GP reported ${fmtVal(rr.reported, rr.unit)}; recomputed from your dated cash flows and ending NAV is ${fmtVal(
        rr.shadow,
        rr.unit,
      )} — a gap of ${gap}.`,
      impact: null,
    });
  }

  const order: Record<string, number> = { high: 0, medium: 1, low: 2 };
  exceptions.sort((a, b) => order[a.severity] - order[b.severity]);

  // Continuity breaks are the mirror of a roll-forward break, so exclude them
  // from the dollar tally to avoid counting the same discrepancy twice.
  const dollarsAtIssue = exceptions
    .filter((e) => !e.id.startsWith("cont-"))
    .reduce((s, e) => s + (e.impact ?? 0), 0);

  return {
    fees,
    feeTotals,
    rollForward,
    returns,
    returnRows,
    exceptions,
    dollarsAtIssue,
  };
}

// ---- helpers ----

function row(
  key: string,
  label: string,
  reported: number,
  shadow: number,
  unit: "pct" | "x",
  tol: number,
): ReturnRow {
  const delta = reported - shadow;
  // Only compare a metric the GP actually reported (a blank field reads as 0),
  // and only when the shadow value is finite.
  const breached = reported !== 0 && isFinite(shadow) && Math.abs(delta) > tol;
  return { key, label, reported, shadow, delta, unit, breached };
}

export function money(n: number): string {
  const sign = n < 0 ? "-" : "";
  return (
    sign +
    "$" +
    Math.abs(Math.round(n)).toLocaleString("en-US")
  );
}
export function fmt2(n: number): string {
  return n.toFixed(2);
}
export function fmtPct(n: number): string {
  return `${n >= 0 ? "" : ""}${n.toFixed(2)}%`;
}
function fmtVal(n: number, unit: "pct" | "x"): string {
  return unit === "pct" ? `${n.toFixed(2)}%` : `${n.toFixed(2)}x`;
}
