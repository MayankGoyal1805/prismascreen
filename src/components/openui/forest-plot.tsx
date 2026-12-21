"use client";

import React, { useMemo, useState } from "react";
import { computeRandomEffectsMeta } from "@/lib/meta-analysis";
import { useSrmaStore } from "@/store/use-srma-store";
import { Plus, Trash2, Sparkles } from "lucide-react";

export interface ForestPlotViewProps {
  title?: string;
  outcomeLabel?: string;
}

export function ForestPlotView({ title, outcomeLabel }: ForestPlotViewProps) {
  const forestRows = useSrmaStore((s) => s.forestRows);
  const storeOutcome = useSrmaStore((s) => s.forestOutcomeLabel);
  const updateForestRow = useSrmaStore((s) => s.updateForestRow);
  const addForestRow = useSrmaStore((s) => s.addForestRow);
  const removeForestRow = useSrmaStore((s) => s.removeForestRow);
  const studiesOrder = useSrmaStore((s) => s.studiesOrder);
  const studiesById = useSrmaStore((s) => s.studiesById);

  const [newLabel, setNewLabel] = useState("");

  const meta = useMemo(() => computeRandomEffectsMeta(forestRows), [forestRows]);

  const handleAddRow = () => {
    const label = newLabel.trim() || `Trial ${forestRows.length + 1} (${new Date().getFullYear()})`;
    addForestRow({
      id: `row-${Date.now()}`,
      label,
      year: new Date().getFullYear(),
      eventsTreat: 14,
      totalTreat: 120,
      eventsCtrl: 24,
      totalCtrl: 120,
    });
    setNewLabel("");
  };

  const handleImportIncluded = () => {
    const included = studiesOrder
      .map((id) => studiesById[id])
      .filter((s) => s && s.finalDecision === "include");
    for (const s of included) {
      if (forestRows.some((r) => r.id === s.id)) continue;
      const author = (s.authors[0] || "Study").split(/\s+/).pop() || "Study";
      // Initialize with editable placeholder arms (user fills verified counts from full text)
      const nMatch = (s.extraction.sampleSize || s.abstract).match(/(?:n\s*=\s*|enrolled\s+)(\d{2,5})/i);
      const halfN = nMatch ? Math.max(10, Math.round(Number(nMatch[1]) / 2)) : 50;
      addForestRow({
        id: s.id,
        label: `${author} et al. (${s.year ?? "n.d."}) [enter events]`,
        year: s.year,
        eventsTreat: 0,
        totalTreat: halfN,
        eventsCtrl: 0,
        totalCtrl: halfN,
      });
    }
  };

  // Log scale mapper: RR from 0.1 to 4.0 mapped onto x in [20, 300]
  const minLog = Math.log(0.1);
  const maxLog = Math.log(4.0);
  const plotLeft = 16;
  const plotRight = 304;
  const mapX = (rr: number) => {
    const clamped = Math.max(0.1, Math.min(4.0, rr));
    const t = (Math.log(clamped) - minLog) / (maxLog - minLog);
    return plotLeft + t * (plotRight - plotLeft);
  };
  const nullX = mapX(1.0);
  const ticks = [0.1, 0.25, 0.5, 1, 2, 4];

  const svgHeight = meta ? 68 + meta.studies.length * 34 + 44 : 120;

  return (
    <div className="ps-card ps-forest-card">
      <div className="ps-card-header">
        <div>
          <div className="ps-eyebrow">LIVE RANDOM-EFFECTS META-ANALYSIS (DERSIMONIAN–LAIRD)</div>
          <h3 className="ps-card-title">{title || outcomeLabel || storeOutcome}</h3>
        </div>
        <button
          type="button"
          className="ps-btn ps-btn-ghost ps-btn-sm"
          onClick={handleImportIncluded}
          title="Pull included studies from screening queue into meta-analysis table"
        >
          <Sparkles size={14} /> Sync Included Studies
        </button>
      </div>

      {meta && (
        <div className="ps-kpi-strip">
          <div className="ps-kpi">
            <span className="ps-kpi-label">Pooled Risk Ratio</span>
            <strong className="ps-kpi-val">
              {meta.pooledRr.toFixed(2)}{" "}
              <span className="ps-kpi-ci">
                ({meta.pooledCiLow.toFixed(2)}–{meta.pooledCiHigh.toFixed(2)})
              </span>
            </strong>
          </div>
          <div className="ps-kpi">
            <span className="ps-kpi-label">Overall Effect</span>
            <strong className="ps-kpi-val">
              Z = {meta.zScore.toFixed(2)}, p = {meta.pValue < 0.001 ? "<0.001" : meta.pValue.toFixed(3)}
            </strong>
          </div>
          <div className="ps-kpi">
            <span className="ps-kpi-label">Heterogeneity (I² / τ²)</span>
            <strong className="ps-kpi-val">
              I² = {meta.iSquared.toFixed(1)}% • τ² = {meta.tauSquared.toFixed(3)}
            </strong>
          </div>
          <div className="ps-kpi">
            <span className="ps-kpi-label">Total Participants</span>
            <strong className="ps-kpi-val">N = {meta.totalParticipants.toLocaleString()}</strong>
          </div>
        </div>
      )}

      <div className="ps-forest-layout">
        {/* Editable 2x2 Extraction Table */}
        <div className="ps-table-wrap">
          <table className="ps-table">
            <thead>
              <tr>
                <th>Study</th>
                <th className="ps-num">Tx Ev</th>
                <th className="ps-num">Tx N</th>
                <th className="ps-num">Ctrl Ev</th>
                <th className="ps-num">Ctrl N</th>
                <th className="ps-num">RR (95% CI)</th>
                <th className="ps-num">Wt%</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {forestRows.map((row) => {
                const comp = meta?.studies.find((s) => s.id === row.id);
                return (
                  <tr key={row.id}>
                    <td>
                      <input
                        className="ps-cell-input ps-cell-text"
                        value={row.label}
                        onChange={(e) => updateForestRow(row.id, { label: e.target.value })}
                      />
                    </td>
                    <td className="ps-num">
                      <input
                        type="number"
                        min={0}
                        className="ps-cell-input ps-cell-num"
                        value={row.eventsTreat}
                        onChange={(e) =>
                          updateForestRow(row.id, { eventsTreat: Math.max(0, Number(e.target.value)) })
                        }
                      />
                    </td>
                    <td className="ps-num">
                      <input
                        type="number"
                        min={1}
                        className="ps-cell-input ps-cell-num"
                        value={row.totalTreat}
                        onChange={(e) =>
                          updateForestRow(row.id, { totalTreat: Math.max(1, Number(e.target.value)) })
                        }
                      />
                    </td>
                    <td className="ps-num">
                      <input
                        type="number"
                        min={0}
                        className="ps-cell-input ps-cell-num"
                        value={row.eventsCtrl}
                        onChange={(e) =>
                          updateForestRow(row.id, { eventsCtrl: Math.max(0, Number(e.target.value)) })
                        }
                      />
                    </td>
                    <td className="ps-num">
                      <input
                        type="number"
                        min={1}
                        className="ps-cell-input ps-cell-num"
                        value={row.totalCtrl}
                        onChange={(e) =>
                          updateForestRow(row.id, { totalCtrl: Math.max(1, Number(e.target.value)) })
                        }
                      />
                    </td>
                    <td className="ps-num ps-mono">
                      {comp ? `${comp.rr.toFixed(2)} (${comp.ciLow.toFixed(2)}–${comp.ciHigh.toFixed(2)})` : "—"}
                    </td>
                    <td className="ps-num ps-mono">{comp ? `${comp.weightPct.toFixed(1)}%` : "—"}</td>
                    <td>
                      <button
                        type="button"
                        className="ps-icon-btn"
                        onClick={() => removeForestRow(row.id)}
                        aria-label={`Remove ${row.label}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="ps-add-row-bar">
            <input
              className="ps-input ps-input-sm"
              placeholder="Add study row (e.g. EMPEROR-Preserved 2021)..."
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddRow()}
            />
            <button type="button" className="ps-btn ps-btn-secondary ps-btn-sm" onClick={handleAddRow}>
              <Plus size={14} /> Add Study
            </button>
          </div>
        </div>

        {/* Live SVG Forest Plot */}
        {meta && (
          <div className="ps-forest-svg-panel">
            <div className="ps-forest-legend">
              <span>← Favors Intervention</span>
              <span>Null (1.0)</span>
              <span>Favors Control →</span>
            </div>
            <svg viewBox={`0 0 320 ${svgHeight}`} className="ps-forest-svg">
              {/* Vertical null line at RR = 1.0 */}
              <line
                x1={nullX}
                y1={14}
                x2={nullX}
                y2={svgHeight - 36}
                strokeDasharray="4 4"
                className="ps-forest-null-line"
              />

              {/* Individual Study CI Whiskers + Weight-scaled Squares */}
              {meta.studies.map((st, idx) => {
                const y = 30 + idx * 34;
                const x1 = mapX(st.ciLow);
                const x2 = mapX(st.ciHigh);
                const xc = mapX(st.rr);
                const size = Math.max(6, Math.min(16, 5 + Math.sqrt(st.weightPct) * 1.4));
                return (
                  <g key={st.id}>
                    <line x1={x1} y1={y} x2={x2} y2={y} className="ps-forest-whisker" />
                    <line x1={x1} y1={y - 4} x2={x1} y2={y + 4} className="ps-forest-whisker" />
                    <line x1={x2} y1={y - 4} x2={x2} y2={y + 4} className="ps-forest-whisker" />
                    <rect
                      x={xc - size / 2}
                      y={y - size / 2}
                      width={size}
                      height={size}
                      rx={2}
                      className="ps-forest-square"
                    />
                    <text x={plotLeft} y={y - 10} className="ps-forest-row-label">
                      {st.label.slice(0, 28)}
                    </text>
                  </g>
                );
              })}

              {/* Pooled Random-Effects Diamond */}
              {(() => {
                const dy = 34 + meta.studies.length * 34;
                const dLow = mapX(meta.pooledCiLow);
                const dMid = mapX(meta.pooledRr);
                const dHigh = mapX(meta.pooledCiHigh);
                const points = `${dLow},${dy} ${dMid},${dy - 9} ${dHigh},${dy} ${dMid},${dy + 9}`;
                return (
                  <g>
                    <line
                      x1={plotLeft}
                      y1={dy - 18}
                      x2={plotRight}
                      y2={dy - 18}
                      className="ps-forest-divider"
                    />
                    <polygon points={points} className="ps-forest-diamond" />
                    <text x={plotLeft} y={dy + 20} className="ps-forest-pooled-label">
                      Pooled RE: {meta.pooledRr.toFixed(2)} [{meta.pooledCiLow.toFixed(2)},{" "}
                      {meta.pooledCiHigh.toFixed(2)}]
                    </text>
                  </g>
                );
              })()}

              {/* Log-Scale Axis */}
              <line
                x1={plotLeft}
                y1={svgHeight - 24}
                x2={plotRight}
                y2={svgHeight - 24}
                className="ps-forest-axis"
              />
              {ticks.map((t) => {
                const tx = mapX(t);
                return (
                  <g key={t}>
                    <line
                      x1={tx}
                      y1={svgHeight - 24}
                      x2={tx}
                      y2={svgHeight - 19}
                      className="ps-forest-axis"
                    />
                    <text x={tx} y={svgHeight - 6} textAnchor="middle" className="ps-forest-tick">
                      {t}
                    </text>
                  </g>
                );
              })}
            </svg>
            <p className="ps-hint">
              Edit any 2×2 event count on the left — the DerSimonian–Laird pooled diamond, I², and p-value recompute live in-browser.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
