import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { FUNDS as SAMPLE_FUNDS } from "./data/funds";
import type { Basis, Cashflow, Fund } from "./lib/types";
import { Report } from "./Report";

const LS_KEY = "shadowbook.funds.v1";
const BRAND_KEY = "shadowbook.branding.v1";

interface Branding {
  preparedBy: string;
  preparedFor: string;
}

// ---- draft (string-typed, editable) shapes ----
interface DraftRow {
  periodEnd: string;
  beginningBalance: string;
  contributions: string;
  distributions: string;
  managementFees: string;
  gainLoss: string;
  endingBalance: string;
}
interface Draft {
  id: string;
  name: string;
  strategy: string;
  vintage: string;
  commitment: string;
  feeRate: string;
  feeBasis: Basis;
  rows: DraftRow[];
  irrPct: string;
  tvpi: string;
  dpi: string;
  rvpi: string;
  moic: string;
}

export function App() {
  const [userFunds, setUserFunds] = useState<Fund[]>(() => loadUserFunds());
  const allFunds = useMemo(() => [...userFunds, ...SAMPLE_FUNDS], [userFunds]);
  const [selectedId, setSelectedId] = useState(SAMPLE_FUNDS[0].id);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  const [branding, setBranding] = useState<Branding>(() => loadBranding());
  const [brandOpen, setBrandOpen] = useState(false);

  const selected =
    allFunds.find((f) => f.id === selectedId) ?? SAMPLE_FUNDS[0];
  const isUserFund = userFunds.some((f) => f.id === selectedId);

  function persist(funds: Fund[]) {
    setUserFunds(funds);
    localStorage.setItem(LS_KEY, JSON.stringify(funds));
  }

  function persistBranding(b: Branding) {
    setBranding(b);
    localStorage.setItem(BRAND_KEY, JSON.stringify(b));
  }

  function startNew() {
    setDraft(blankDraft());
  }
  function editSelected() {
    if (isUserFund) setDraft(fundToDraft(selected));
  }
  function cancelEdit() {
    setDraft(null);
  }
  function saveDraft() {
    if (!draft) return;
    const fund = draftToFund(draft);
    const rest = userFunds.filter((f) => f.id !== fund.id);
    persist([fund, ...rest]);
    setSelectedId(fund.id);
    setDraft(null);
  }
  function deleteSelected() {
    persist(userFunds.filter((f) => f.id !== selectedId));
    setSelectedId(SAMPLE_FUNDS[0].id);
    setDraft(null);
  }

  return (
    <div className="app" data-theme={theme ?? undefined}>
      <header className="masthead no-print">
        <div className="brand">
          <span className="mark" aria-hidden>
            ▚
          </span>
          <div>
            <div className="bname">Shadow Book</div>
            <div className="btag">LP-side verification &middot; Look-Through Capital &middot; v0.1</div>
          </div>
        </div>
        <div className="head-right">
          {!draft && (
            <label className="picker">
              <span>Fund</span>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
              >
                {userFunds.length > 0 && (
                  <optgroup label="Your funds">
                    {userFunds.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Samples">
                  {SAMPLE_FUNDS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
          )}
          {!draft && (
            <button className="btn primary" onClick={startNew}>
              + New fund
            </button>
          )}
          {!draft && isUserFund && (
            <button className="btn" onClick={editSelected}>
              Edit
            </button>
          )}
          <div className="brandmenu no-print">
            <button
              className="btn"
              onClick={() => setBrandOpen((o) => !o)}
              title="Report header"
              aria-expanded={brandOpen}
            >
              ⚙ Report header
            </button>
            {brandOpen && (
              <div className="brandpanel">
                <Field label="Prepared by">
                  <input
                    value={branding.preparedBy}
                    onChange={(e) =>
                      persistBranding({ ...branding, preparedBy: e.target.value })
                    }
                    placeholder="Your firm"
                  />
                </Field>
                <Field label="Prepared for">
                  <input
                    value={branding.preparedFor}
                    onChange={(e) =>
                      persistBranding({ ...branding, preparedFor: e.target.value })
                    }
                    placeholder="LP / client"
                  />
                </Field>
              </div>
            )}
          </div>
          <button
            className="theme"
            onClick={() => setTheme(nextTheme)}
            title="Toggle theme"
          >
            {theme === "dark" ? "☾" : theme === "light" ? "☀" : "◐"}
          </button>
        </div>
      </header>

      <main className="sheet">
        {draft ? (
          <>
            <Editor
              draft={draft}
              setDraft={setDraft}
              onSave={saveDraft}
              onCancel={cancelEdit}
              onDelete={
                userFunds.some((f) => f.id === draft.id) ? deleteSelected : undefined
              }
            />
            {draftReady(draft) && (
              <LiveReport draft={draft} branding={branding} />
            )}
          </>
        ) : (
          <Report
            fund={selected}
            preparedBy={branding.preparedBy}
            preparedFor={branding.preparedFor}
          />
        )}
      </main>
    </div>
  );
}

function LiveReport({ draft, branding }: { draft: Draft; branding: Branding }) {
  const fund = useMemo(() => draftToFund(draft), [draft]);
  return (
    <>
      <div className="live-note no-print">
        Live preview — verifying as you type.
      </div>
      <Report
        fund={fund}
        preparedBy={branding.preparedBy}
        preparedFor={branding.preparedFor}
      />
    </>
  );
}

// ---------------------------------------------------------------- Editor
function Editor({
  draft,
  setDraft,
  onSave,
  onCancel,
  onDelete,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  onSave: () => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const setRow = (i: number, patch: Partial<DraftRow>) =>
    set({ rows: draft.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const addRow = () => {
    const prev = draft.rows[draft.rows.length - 1];
    set({
      rows: [
        ...draft.rows,
        { ...blankRow(), beginningBalance: prev ? prev.endingBalance : "0" },
      ],
    });
  };
  const removeRow = (i: number) =>
    set({ rows: draft.rows.filter((_, j) => j !== i) });

  return (
    <section className="editor no-print">
      <div className="ed-head">
        <h1>{draft.name.trim() || "New fund"}</h1>
        <div className="ed-actions">
          {onDelete && (
            <button className="btn danger" onClick={onDelete}>
              Delete
            </button>
          )}
          <button className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn primary" onClick={onSave}>
            Save fund
          </button>
        </div>
      </div>

      <div className="ed-grid">
        <Field label="Fund name">
          <input value={draft.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Strategy">
          <input
            value={draft.strategy}
            onChange={(e) => set({ strategy: e.target.value })}
          />
        </Field>
        <Field label="Vintage">
          <input
            value={draft.vintage}
            onChange={(e) => set({ vintage: e.target.value })}
            inputMode="numeric"
          />
        </Field>
        <Field label="Commitment ($)">
          <input
            value={draft.commitment}
            onChange={(e) => set({ commitment: e.target.value })}
            inputMode="decimal"
          />
        </Field>
        <Field label="Mgmt fee rate (% / yr, per LPA)">
          <input
            value={draft.feeRate}
            onChange={(e) => set({ feeRate: e.target.value })}
            inputMode="decimal"
          />
        </Field>
        <Field label="Fee basis">
          <select
            value={draft.feeBasis}
            onChange={(e) => set({ feeBasis: e.target.value as Basis })}
          >
            <option value="committed">committed</option>
            <option value="invested">invested</option>
            <option value="nav">nav</option>
          </select>
        </Field>
      </div>

      <h2 className="ed-sub">
        Capital account — enter each quarter exactly as the GP printed it
      </h2>
      <div className="tablewrap">
        <table className="grid edit">
          <thead>
            <tr>
              <th>Quarter end</th>
              <th className="num">Beginning</th>
              <th className="num">Calls</th>
              <th className="num">Distributions</th>
              <th className="num">Fees charged</th>
              <th className="num">P&amp;L</th>
              <th className="num">Ending</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {draft.rows.map((r, i) => (
              <tr key={i}>
                <td>
                  <input
                    className="cell"
                    placeholder="2023-03-31"
                    value={r.periodEnd}
                    onChange={(e) => setRow(i, { periodEnd: e.target.value })}
                  />
                </td>
                {(
                  [
                    "beginningBalance",
                    "contributions",
                    "distributions",
                    "managementFees",
                    "gainLoss",
                    "endingBalance",
                  ] as (keyof DraftRow)[]
                ).map((k) => (
                  <td key={k}>
                    <input
                      className="cell num"
                      inputMode="decimal"
                      value={r[k]}
                      onChange={(e) => setRow(i, { [k]: e.target.value })}
                    />
                  </td>
                ))}
                <td>
                  <button
                    className="rowdel"
                    onClick={() => removeRow(i)}
                    title="Remove quarter"
                  >
                    ✕
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn ghost addrow" onClick={addRow}>
        + Add quarter
      </button>

      <h2 className="ed-sub">Headline metrics the GP reported</h2>
      <div className="ed-grid metrics">
        <Field label="Net IRR (%)">
          <input value={draft.irrPct} onChange={(e) => set({ irrPct: e.target.value })} inputMode="decimal" />
        </Field>
        <Field label="TVPI (x)">
          <input value={draft.tvpi} onChange={(e) => set({ tvpi: e.target.value })} inputMode="decimal" />
        </Field>
        <Field label="DPI (x)">
          <input value={draft.dpi} onChange={(e) => set({ dpi: e.target.value })} inputMode="decimal" />
        </Field>
        <Field label="RVPI (x)">
          <input value={draft.rvpi} onChange={(e) => set({ rvpi: e.target.value })} inputMode="decimal" />
        </Field>
        <Field label="MOIC (x)">
          <input value={draft.moic} onChange={(e) => set({ moic: e.target.value })} inputMode="decimal" />
        </Field>
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

// ---------------------------------------------------------------- helpers
function nextTheme(t: "light" | "dark" | null): "light" | "dark" | null {
  return t === null ? "light" : t === "light" ? "dark" : null;
}

function parseNum(s: string): number {
  const n = parseFloat(String(s).replace(/[^0-9.\-]/g, ""));
  return isNaN(n) ? 0 : n;
}

function loadUserFunds(): Fund[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Fund[]) : [];
  } catch {
    return [];
  }
}

function loadBranding(): Branding {
  try {
    const raw = localStorage.getItem(BRAND_KEY);
    if (!raw) return { preparedBy: "", preparedFor: "" };
    const parsed = JSON.parse(raw) as Partial<Branding>;
    return {
      preparedBy: typeof parsed.preparedBy === "string" ? parsed.preparedBy : "",
      preparedFor:
        typeof parsed.preparedFor === "string" ? parsed.preparedFor : "",
    };
  } catch {
    return { preparedBy: "", preparedFor: "" };
  }
}

function draftReady(d: Draft): boolean {
  return parseNum(d.commitment) > 0 && d.rows.some((r) => r.periodEnd.trim());
}

function blankRow(): DraftRow {
  return {
    periodEnd: "",
    beginningBalance: "0",
    contributions: "0",
    distributions: "0",
    managementFees: "0",
    gainLoss: "0",
    endingBalance: "0",
  };
}

function blankDraft(): Draft {
  return {
    id: "user-" + Math.abs(hash(String(performance.now()))).toString(36),
    name: "",
    strategy: "",
    vintage: "",
    commitment: "",
    feeRate: "2.00",
    feeBasis: "committed",
    rows: [blankRow()],
    irrPct: "",
    tvpi: "",
    dpi: "",
    rvpi: "",
    moic: "",
  };
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h << 5) - h + s.charCodeAt(i);
  return h;
}

function draftToFund(d: Draft): Fund {
  const commitment = parseNum(d.commitment);
  const rows = d.rows.filter((r) => r.periodEnd.trim());
  return {
    id: d.id,
    name: d.name.trim() || "Untitled fund",
    strategy: d.strategy.trim() || "—",
    vintage: parseNum(d.vintage) || new Date().getFullYear(),
    commitment,
    feeSchedule: [
      {
        fromDate: "2000-01-01",
        toDate: "2100-01-01",
        annualRatePct: parseNum(d.feeRate),
        basis: d.feeBasis,
      },
    ],
    periods: rows.map((r) => ({
      periodEnd: r.periodEnd,
      beginningBalance: parseNum(r.beginningBalance),
      contributions: parseNum(r.contributions),
      distributions: parseNum(r.distributions),
      managementFees: parseNum(r.managementFees),
      gainLoss: parseNum(r.gainLoss),
      endingBalance: parseNum(r.endingBalance),
    })),
    cashflows: rows.flatMap((r) => {
      const out: Cashflow[] = [];
      const call = parseNum(r.contributions);
      const dist = parseNum(r.distributions);
      if (call > 0) out.push({ date: r.periodEnd, type: "call" as const, amount: call });
      if (dist > 0)
        out.push({ date: r.periodEnd, type: "distribution" as const, amount: dist });
      return out;
    }),
    reported: {
      irrPct: parseNum(d.irrPct),
      tvpi: parseNum(d.tvpi),
      dpi: parseNum(d.dpi),
      rvpi: parseNum(d.rvpi),
      moic: parseNum(d.moic),
      totalFees: rows.reduce((s, r) => s + parseNum(r.managementFees), 0),
    },
  };
}

function fundToDraft(f: Fund): Draft {
  const sched = f.feeSchedule[0];
  const s = (n: number) => String(n);
  return {
    id: f.id,
    name: f.name,
    strategy: f.strategy,
    vintage: s(f.vintage),
    commitment: s(f.commitment),
    feeRate: s(sched?.annualRatePct ?? 2),
    feeBasis: sched?.basis ?? "committed",
    rows: f.periods.map((p) => ({
      periodEnd: p.periodEnd,
      beginningBalance: s(p.beginningBalance),
      contributions: s(p.contributions),
      distributions: s(p.distributions),
      managementFees: s(p.managementFees),
      gainLoss: s(p.gainLoss),
      endingBalance: s(p.endingBalance),
    })),
    irrPct: s(f.reported.irrPct),
    tvpi: s(f.reported.tvpi),
    dpi: s(f.reported.dpi),
    rvpi: s(f.reported.rvpi),
    moic: s(f.reported.moic),
  };
}
