import { useMemo } from "react";
import { runVerification, money, fmt2 } from "./lib/engine";
import type { Fund } from "./lib/types";

export function Report({
  fund,
  preparedBy = "",
  preparedFor = "",
}: {
  fund: Fund;
  preparedBy?: string;
  preparedFor?: string;
}) {
  const result = useMemo(() => runVerification(fund), [fund]);
  const clean = result.exceptions.length === 0;
  const today = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="report">
      {/* Print-only letterhead */}
      <div className="print-head print-only">
        <div className="ph-brand">▚ Shadow Book</div>
        <div className="ph-title">Independent Verification Report</div>
        <div className="ph-meta">
          {fund.name} &middot; {today}
        </div>
        {(preparedBy || preparedFor) && (
          <div className="ph-prep">
            {preparedBy && <div>Prepared by {preparedBy}</div>}
            {preparedFor && <div>Prepared for {preparedFor}</div>}
          </div>
        )}
      </div>

      <section className="fundhead">
        <div>
          <h1>{fund.name}</h1>
          <div className="meta">
            {fund.strategy} &middot; Vintage {fund.vintage} &middot; Commitment{" "}
            {money(fund.commitment)}
          </div>
          {preparedFor && (
            <div className="prep-for no-print">Prepared for {preparedFor}</div>
          )}
        </div>
        <button className="btn primary export no-print" onClick={() => window.print()}>
          ⇩ Export report (PDF)
        </button>
      </section>

      {clean ? (
        <div className="verdict ok">
          <div className="v-h">Everything ties.</div>
          <div className="v-s">
            Fees, roll-forward, and returns all reconcile to what the GP reported.
          </div>
        </div>
      ) : (
        <div className="verdict bad">
          <div className="v-h">
            {result.exceptions.length} exception
            {result.exceptions.length === 1 ? "" : "s"} found
            {result.dollarsAtIssue > 0 && (
              <>
                {" "}
                &middot;{" "}
                <span className="v-dollars">{money(result.dollarsAtIssue)}</span> at
                issue
              </>
            )}
          </div>
          <div className="v-s">
            The GP's statement does not fully reconcile. Details below.
          </div>
        </div>
      )}

      <div className="summary">
        <div className="stat">
          <div className="stat-k">Exceptions</div>
          <div className="stat-v num">{result.exceptions.length}</div>
        </div>
        <div className="stat">
          <div className="stat-k">At issue</div>
          <div className="stat-v num">{money(result.dollarsAtIssue)}</div>
        </div>
        <div className="stat">
          <div className="stat-k">Quarters reviewed</div>
          <div className="stat-v num">{result.rollForward.length}</div>
        </div>
      </div>

      {result.exceptions.length > 0 && (
        <section className="block">
          <h2>Exceptions</h2>
          <div className="exceptions">
            {result.exceptions.map((e) => (
              <div key={e.id} className={`exc sev-${e.severity}`}>
                <div className="exc-top">
                  <span className={`pill sev-${e.severity}`}>{e.severity}</span>
                  <span className="exc-cat">{e.category}</span>
                  {e.impact !== null && (
                    <span className="exc-impact">{money(e.impact)}</span>
                  )}
                </div>
                <div className="exc-title">{e.title}</div>
                <div className="exc-detail">{e.detail}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="block">
        <h2>Performance — reported vs. recomputed</h2>
        <div className="tablewrap">
          <table className="grid">
            <thead>
              <tr>
                <th>Metric</th>
                <th className="num">GP reported</th>
                <th className="num">Shadow Book</th>
                <th className="num">Delta</th>
              </tr>
            </thead>
            <tbody>
              {result.returnRows.map((r) => (
                <tr key={r.key} className={r.breached ? "flag" : ""}>
                  <td>{r.label}</td>
                  <td className="num">{fmtV(r.reported, r.unit)}</td>
                  <td className="num">{fmtV(r.shadow, r.unit)}</td>
                  <td className="num delta">
                    {r.breached ? fmtV(r.delta, r.unit, true) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="block">
        <h2>Management fee — charged vs. LPA terms</h2>
        <div className="tablewrap">
          <table className="grid">
            <thead>
              <tr>
                <th>Quarter</th>
                <th>Basis</th>
                <th className="num">Rate</th>
                <th className="num">GP charged</th>
                <th className="num">Per LPA</th>
                <th className="num">Delta</th>
              </tr>
            </thead>
            <tbody>
              {result.fees.map((f) => (
                <tr key={f.periodEnd} className={Math.abs(f.delta) > 1 ? "flag" : ""}>
                  <td>{f.periodEnd}</td>
                  <td className="muted">{f.basis}</td>
                  <td className="num">{fmt2(f.rate)}%</td>
                  <td className="num">{money(f.reported)}</td>
                  <td className="num">{money(f.expected)}</td>
                  <td className="num delta">
                    {Math.abs(f.delta) > 1 ? money(f.delta) : "—"}
                  </td>
                </tr>
              ))}
              <tr className="total">
                <td colSpan={3}>Total</td>
                <td className="num">{money(result.feeTotals.reported)}</td>
                <td className="num">{money(result.feeTotals.expected)}</td>
                <td className="num delta">
                  {Math.abs(result.feeTotals.delta) > 1
                    ? money(result.feeTotals.delta)
                    : "—"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="block">
        <h2>Capital account — does it tie?</h2>
        <div className="tablewrap">
          <table className="grid roll">
            <thead>
              <tr>
                <th>Quarter</th>
                <th className="num">Beginning</th>
                <th className="num">Calls</th>
                <th className="num">Distributions</th>
                <th className="num">Fees</th>
                <th className="num">P&amp;L</th>
                <th className="num">Reported end</th>
                <th className="num">Rebuilt end</th>
                <th className="tie">Tie</th>
              </tr>
            </thead>
            <tbody>
              {result.rollForward.map((r) => (
                <tr key={r.periodEnd} className={r.ties ? "" : "flag"}>
                  <td>{r.periodEnd}</td>
                  <td className="num">{money(r.beginningBalance)}</td>
                  <td className="num">{money(r.contributions)}</td>
                  <td className="num">{money(r.distributions)}</td>
                  <td className="num">{money(r.managementFees)}</td>
                  <td className="num">{money(r.gainLoss)}</td>
                  <td className="num">{money(r.reportedEnding)}</td>
                  <td className="num">{money(r.expectedEnding)}</td>
                  <td className="tie">
                    {r.ties ? (
                      <span className="ok">✓</span>
                    ) : (
                      <span className="bad">
                        ✕ {money(Math.abs(r.diff) > 1 ? r.diff : r.continuityDiff ?? 0)}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <footer className="foot">
        Recomputed independently from the capital account and dated cash flows by
        Shadow Book. This is an oversight tool, not an audit or an accusation — most
        discrepancies are honest errors worth raising with the GP. Carry / waterfall
        checks require the LPA terms (v1.1).
      </footer>

      <div className="print-foot print-only">
        Shadow Book &middot; Confidential &middot; Prepared for internal use
      </div>
    </div>
  );
}

function fmtV(n: number, unit: "pct" | "x", signed = false): string {
  if (!isFinite(n)) return "—";
  const s = signed && n > 0 ? "+" : "";
  return unit === "pct" ? `${s}${n.toFixed(2)}%` : `${s}${n.toFixed(2)}x`;
}
