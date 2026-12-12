# Look-Through Capital — Shadow Book

**Independent LP-side verification of private fund capital accounts, management fees and returns.**

Limited partners receive a quarterly capital account statement from the GP and, in practice, take it on
trust. Shadow Book doesn't. It rebuilds every reported number from first principles — the capital
account roll-forward, the management fee implied by the LPA, and the full return series — then reports
where the GP's figures diverge, **in dollars**.

**▶ [Live demo](https://ntariq2k.github.io/lookthrough-capital/)** — loads two synthetic funds, each
seeded with realistic errors. No sign-up, no backend; everything runs in the browser.

---

## What it checks

| Check | What it does | Flags when |
|---|---|---|
| **Management fee** | Recomputes the quarterly fee from the LPA fee schedule and basis, period by period | Cumulative delta > $500 |
| **Roll-forward tie-out** | Rebuilds each quarter's ending balance as `beginning + calls − distributions − fees ± P&L` | Off by > $1 |
| **Quarter continuity** | Checks this quarter's opening equals the prior quarter's close | Off by > $1 |
| **Net IRR** | Recomputes via XIRR over dated cash flows plus terminal NAV | > 0.25pp from reported |
| **TVPI / DPI / RVPI / MOIC** | Rebuilds each multiple from contributions, distributions and NAV | > 0.02x from reported |

Findings come out as a ranked exception report — severity, category, plain-English explanation, and the
dollar impact — rather than a wall of numbers the LP has to interpret.

## The interesting part: `src/lib/engine.ts`

The whole verification engine is one dependency-free TypeScript module. Of note:

- **`xirr()`** — Newton-Raphson with a bisection fallback over a wide bracket, so it converges on the
  irregular, sign-flipping cash flows real funds produce instead of returning `#NUM!` the way the
  spreadsheet version does.
- **Materiality thresholds** are explicit constants, not magic numbers buried in comparisons. A $1
  rounding difference is not an exception; a $40,000 fee overcharge is.
- **Fee basis** is modelled as `committed | invested | nav` against a dated schedule, because step-downs
  after the investment period are exactly where reported fees and LPA terms stop agreeing.

## Running it

```bash
npm install
npm run dev     # http://127.0.0.1:5178
npm run build
```

## Stack

React 18 · TypeScript (strict) · Vite 6 · no backend, no database, no telemetry. Fund data lives in
`localStorage`; nothing is transmitted anywhere.

## Status & scope

v1 prototype. The two funds in `src/data/funds.ts` — Meridian Capital Partners III and Ardent Growth
Fund II — are **synthetic**. No client, employer or investor data appears anywhere in this repository.

Known v1 limits, stated plainly: the `invested` and `nav` fee bases currently resolve to `committed`
pending ingestion of those series; carried-interest and waterfall verification is designed but not yet
built; statement ingestion is manual entry rather than PDF parsing.

## Why I built it

I spent 18 years on the operations and technology side of private capital — private-equity fund
accounting at J.P. Morgan and Credit Suisse, nine full-cycle eFront FrontInvest implementations as
employee #9 in eFront's North America practice, ILPA reporting work at SEI, a technical project role at
Goldman Sachs, and a $25B AUM operations-and-controls modernization at Dragoneer Investment Group across
Investran, Arcesium and 73Strings (8 funds, 90+ SPVs). The recurring pattern: the numbers that matter
most to an LP are the ones nobody independently recomputes.

This is that recomputation, as software.

— [Nomi Ali Tariq](https://www.linkedin.com/in/nomialitariq)

## License

MIT
