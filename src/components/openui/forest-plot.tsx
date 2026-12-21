"use client";

import React, { useMemo, useState } from "react";
import { computeRandomEffectsMeta } from "@/lib/meta-analysis";
import { useSrmaStore } from "@/store/use-srma-store";
import { Plus, Trash2 } from "lucide-react";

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
    const label = newLabel.trim() || `Study ${forestRows.length + 1} (${new Date().getFullYear()})`;
    addForestRow({
      id: `row-${Date.now()}`,
      label,
      year: new Date().getFullYear(),
      eventsTreat: 12,
      totalTreat: 120,
      eventsCtrl: 22,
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
      const nMatch = (s.extraction.sampleSize || s.abstract).match(
        /(\d{2,5})\s+(?:patients|participants|adults)/i,
      );
      const halfN = nMatch ? Math.max(10, Math.round(Number(nMatch[1]) / 2)) : 100;
      addForestRow({
        id: s.id,
        label: `${author} et al. (${s.year ?? "n.d."})`,
        year: s.year,
        eventsTreat: 0,
        totalTreat: halfN,
        eventsCtrl: 0,
        totalCtrl: halfN,
      });
    }
  };

  // Logarithmic axis mapper [0.1, 4.0] -> [10, 230]
  const minLog = Math.log(0.1);
  const maxLog = Math.log(4.0);
  const xLeft = 10;
  const xRight = 230;
  const mapX = (rr: number) => {
    const clamped = Math.max(0.1, Math.min(4.0, rr));
    const t = (Math.log(clamped) - minLog) / (maxLog - minLog);
    return xLeft + t * (xRight - xLeft);
  };
  const nullX = mapX(1.0);
  const ticks = [0.1, 0.25, 0.5, 1, 2, 4];

  return (
    <figure className="lx-figure">
      <div className="lx-section-head">
        <div>
          <h2 className="lx-section-title">
            {title || outcomeLabel || storeOutcome}
          </h2>
          <p className="lx-subtitle">
            DerSimonian–Laird random-effects model · Edit any 2×2 event count to recompute live
          </p>
        </div>
        <button type="button" className="lx-btn lx-btn-outline" onClick={handleImportIncluded}>
          Sync Included Studies
        </button>
      </div>

      {/* Row-Aligned Publication Forest Table (NEJM / Cochrane style) */}
      <div className="lx-table-scroll">
        <table className="lx-booktabs lx-forest-table">
          <thead>
            <tr>
              <th style={{ width: "26%" }}>Study</th>
              <th className="lx-num">Tx (e/N)</th>
              <th className="lx-num">Ctrl (e/N)</th>
              <th style={{ width: "248px", textAlign: "center" }}>Risk Ratio (95% CI)</th>
              <th className="lx-num">RR [95% CI]</th>
              <th className="lx-num">Wt</th>
              <th style={{ width: 26 }} />
            </tr>
          </thead>
          <tbody>
            {forestRows.map((row) => {
              const comp = meta?.studies.find((s) => s.id === row.id);
              const size = comp ? Math.max(6, Math.min(14, 4 + Math.sqrt(comp.weightPct) * 1.25)) : 8;
              return (
                <tr key={row.id}>
                  <td>
                    <input
                      className="lx-inline-input lx-inline-label"
                      value={row.label}
                      onChange={(e) => updateForestRow(row.id, { label: e.target.value })}
                    />
                  </td>
                  <td className="lx-num">
                    <span className="lx-pair-input">
                      <input
                        type="number"
                        min={0}
                        className="lx-inline-input lx-inline-num"
                        value={row.eventsTreat}
                        onChange={(e) =>
                          updateForestRow(row.id, { eventsTreat: Math.max(0, Number(e.target.value)) })
                        }
                      />
                      <span>/</span>
                      <input
                        type="number"
                        min={1}
                        className="lx-inline-input lx-inline-num"
                        value={row.totalTreat}
                        onChange={(e) =>
                          updateForestRow(row.id, { totalTreat: Math.max(1, Number(e.target.value)) })
                        }
                      />
                    </span>
                  </td>
                  <td className="lx-num">
                    <span className="lx-pair-input">
                      <input
                        type="number"
                        min={0}
                        className="lx-inline-input lx-inline-num"
                        value={row.eventsCtrl}
                        onChange={(e) =>
                          updateForestRow(row.id, { eventsCtrl: Math.max(0, Number(e.target.value)) })
                        }
                      />
                      <span>/</span>
                      <input
                        type="number"
                        min={1}
                        className="lx-inline-input lx-inline-num"
                        value={row.totalCtrl}
                        onChange={(e) =>
                          updateForestRow(row.id, { totalCtrl: Math.max(1, Number(e.target.value)) })
                        }
                      />
                    </span>
                  </td>
                  <td className="lx-plot-cell">
                    {comp && (
                      <svg viewBox="0 0 240 26" className="lx-forest-row-svg">
                        <line x1={nullX} y1={0} x2={nullX} y2={26} className="lx-svg-null" />
                        <line
                          x1={mapX(comp.ciLow)}
                          y1={13}
                          x2={mapX(comp.ciHigh)}
                          y2={13}
                          className="lx-svg-whisker"
                        />
                        <line
                          x1={mapX(comp.ciLow)}
                          y1={9}
                          x2={mapX(comp.ciLow)}
                          y2={17}
                          className="lx-svg-whisker"
                        />
                        <line
                          x1={mapX(comp.ciHigh)}
                          y1={9}
                          x2={mapX(comp.ciHigh)}
                          y2={17}
                          className="lx-svg-whisker"
                        />
                        <rect
                          x={mapX(comp.rr) - size / 2}
                          y={13 - size / 2}
                          width={size}
                          height={size}
                          className="lx-svg-square"
                        />
                      </svg>
                    )}
                  </td>
                  <td className="lx-num lx-mono">
                    {comp
                      ? `${comp.rr.toFixed(2)} [${comp.ciLow.toFixed(2)}, ${comp.ciHigh.toFixed(2)}]`
                      : "—"}
                  </td>
                  <td className="lx-num lx-mono">
                    {comp ? `${comp.weightPct.toFixed(1)}%` : "—"}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="lx-row-del"
                      onClick={() => removeForestRow(row.id)}
                      aria-label={`Remove ${row.label}`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              );
            })}

            {/* Pooled Random-Effects Summary Row + Log Axis */}
            {meta && (
              <tr className="lx-row-summary">
                <td>
                  <strong>Random-effects model</strong>
                  <div className="lx-muted">N = {meta.totalParticipants.toLocaleString()}</div>
                </td>
                <td className="lx-num lx-mono">
                  {forestRows.reduce((a, r) => a + r.eventsTreat, 0)}/
                  {forestRows.reduce((a, r) => a + r.totalTreat, 0)}
                </td>
                <td className="lx-num lx-mono">
                  {forestRows.reduce((a, r) => a + r.eventsCtrl, 0)}/
                  {forestRows.reduce((a, r) => a + r.totalCtrl, 0)}
                </td>
                <td className="lx-plot-cell">
                  <svg viewBox="0 0 240 46" className="lx-forest-row-svg">
                    <line x1={nullX} y1={0} x2={nullX} y2={26} className="lx-svg-null" />
                    <polygon
                      points={`${mapX(meta.pooledCiLow)},13 ${mapX(meta.pooledRr)},5 ${mapX(meta.pooledCiHigh)},13 ${mapX(meta.pooledRr)},21`}
                      className="lx-svg-diamond"
                    />
                    <line x1={xLeft} y1={28} x2={xRight} y2={28} className="lx-svg-axis" />
                    {ticks.map((t) => (
                      <g key={t}>
                        <line x1={mapX(t)} y1={28} x2={mapX(t)} y2={32} className="lx-svg-axis" />
                        <text x={mapX(t)} y={43} textAnchor="middle" className="lx-svg-tick">
                          {t}
                        </text>
                      </g>
                    ))}
                  </svg>
                </td>
                <td className="lx-num lx-mono">
                  <strong>
                    {meta.pooledRr.toFixed(2)} [{meta.pooledCiLow.toFixed(2)},{" "}
                    {meta.pooledCiHigh.toFixed(2)}]
                  </strong>
                </td>
                <td className="lx-num lx-mono">
                  <strong>100%</strong>
                </td>
                <td />
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* LaTeX-Style Statistical Footnote */}
      {meta && (
        <figcaption className="lx-figcaption">
          <em>Heterogeneity:</em> τ² = {meta.tauSquared.toFixed(3)}, Q = {meta.cochranQ.toFixed(2)}{" "}
          (df = {meta.df}), I² = {meta.iSquared.toFixed(1)}%.{" "}
          <em>Test for overall effect:</em> Z = {meta.zScore.toFixed(2)}, p{" "}
          {meta.pValue < 0.001 ? "< 0.001" : `= ${meta.pValue.toFixed(3)}`}. Values &lt; 1.0 favor
          intervention; squares are proportional to inverse-variance study weights.
        </figcaption>
      )}

      <div className="lx-add-inline">
        <input
          className="lx-input"
          placeholder="Add study row (e.g. EMPEROR-Preserved 2021)…"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAddRow()}
        />
        <button type="button" className="lx-btn lx-btn-outline" onClick={handleAddRow}>
          <Plus size={13} /> Add Study
        </button>
      </div>
    </figure>
  );
}
