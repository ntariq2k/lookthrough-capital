// Shadow Book — domain model for LP-side verification.

export type Basis = "committed" | "invested" | "nav";

export interface FeeScheduleEntry {
  fromDate: string; // inclusive, ISO yyyy-mm-dd
  toDate: string; // inclusive
  annualRatePct: number; // e.g. 1.75
  basis: Basis;
}

export interface Cashflow {
  date: string;
  type: "call" | "distribution";
  amount: number; // always positive; sign is implied by type
}

/** One quarter of the capital-account statement, exactly as the GP reported it. */
export interface CapitalPeriod {
  periodEnd: string;
  beginningBalance: number;
  contributions: number; // capital called in period
  distributions: number; // returned in period
  managementFees: number; // fee the GP actually charged
  gainLoss: number; // P&L allocated (realized + unrealized)
  endingBalance: number; // GP-reported ending
}

/** Headline numbers the GP printed on the statement. */
export interface ReportedMetrics {
  irrPct: number;
  tvpi: number;
  dpi: number;
  rvpi: number;
  moic: number;
  totalFees: number;
}

export interface Fund {
  id: string;
  name: string;
  strategy: string;
  vintage: number;
  commitment: number;
  feeSchedule: FeeScheduleEntry[]; // the CORRECT terms per the LPA
  periods: CapitalPeriod[];
  cashflows: Cashflow[];
  reported: ReportedMetrics;
}

// ---- engine outputs ----

export interface FeeRow {
  periodEnd: string;
  basis: Basis;
  rate: number;
  expected: number;
  reported: number;
  delta: number; // reported - expected  (positive = overcharge)
}

export interface RollForwardRow {
  periodEnd: string;
  beginningBalance: number;
  contributions: number;
  distributions: number;
  managementFees: number;
  gainLoss: number;
  reportedEnding: number;
  expectedEnding: number;
  diff: number; // reported - expected
  continuityDiff: number | null; // beginning - prior ending
  ties: boolean;
}

export interface ShadowReturns {
  irrPct: number;
  tvpi: number;
  dpi: number;
  rvpi: number;
  moic: number;
  contributions: number;
  distributions: number;
  nav: number;
}

export interface ReturnRow {
  key: string;
  label: string;
  reported: number;
  shadow: number;
  delta: number;
  unit: "pct" | "x";
  breached: boolean;
}

export type Severity = "high" | "medium" | "low";

export interface Exception {
  id: string;
  severity: Severity;
  category: string;
  title: string;
  detail: string;
  impact: number | null; // dollars at issue, if quantifiable
}

export interface VerificationResult {
  fees: FeeRow[];
  feeTotals: { expected: number; reported: number; delta: number };
  rollForward: RollForwardRow[];
  returns: ShadowReturns;
  returnRows: ReturnRow[];
  exceptions: Exception[];
  dollarsAtIssue: number;
}
