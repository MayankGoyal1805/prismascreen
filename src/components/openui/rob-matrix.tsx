"use client";

import React from "react";
import { useSrmaStore } from "@/store/use-srma-store";
import type { Rob2Assessment, RobLevel } from "@/lib/srma-types";
import { ShieldCheck, Sparkles } from "lucide-react";

const DOMAINS: Array<{ key: keyof Omit<Rob2Assessment, "notes">; short: string; label: string }> = [
  { key: "d1Randomization", short: "D1", label: "Randomization process" },
  { key: "d2Deviations", short: "D2", label: "Deviations from intended interventions" },
  { key: "d3MissingData", short: "D3", label: "Missing outcome data" },
  { key: "d4Measurement", short: "D4", label: "Measurement of the outcome" },
  { key: "d5Selection", short: "D5", label: "Selection of the reported result" },
  { key: "overall", short: "Overall", label: "Overall Risk of Bias" },
];

function badgeForLevel(level: RobLevel) {
  switch (level) {
    case "low":
      return { symbol: "+", cls: "ps-rob-low", title: "Low risk of bias" };
    case "some_concerns":
      return { symbol: "!", cls: "ps-rob-warn", title: "Some concerns" };
    case "high":
      return { symbol: "−", cls: "ps-rob-high", title: "High risk of bias" };
    default:
      return { symbol: "?", cls: "ps-rob-none", title: "Unassessed — click to set" };
  }
}

export interface RobMatrixViewProps {
  title?: string;
}

export function RobMatrixView({ title }: RobMatrixViewProps) {
  const studiesOrder = useSrmaStore((s) => s.studiesOrder);
  const studiesById = useSrmaStore((s) => s.studiesById);
  const cycleRob2Cell = useSrmaStore((s) => s.cycleRob2Cell);
  const updateRob2Cell = useSrmaStore((s) => s.updateRob2Cell);

  const candidates = studiesOrder
    .map((id) => studiesById[id])
    .filter((s) => s && (s.finalDecision === "include" || s.finalDecision === "maybe"));

  const rows = candidates.length > 0 ? candidates : studiesOrder.slice(0, 5).map((id) => studiesById[id]).filter(Boolean);

  const autoAssess = () => {
    for (const s of rows) {
      const txt = `${s.title} ${s.abstract} ${s.studyType ?? ""}`.toLowerCase();
      const isRct = /randomiz|double-blind|placebo-controlled|phase 3/.test(txt);
      const isBlinded = /double-blind|masked|blinded/.test(txt);
      const isTrial = Boolean(s.nctId) || /protocol|registered|nct\d/.test(txt);
      updateRob2Cell(s.id, "d1Randomization", isRct ? "low" : "some_concerns");
      updateRob2Cell(s.id, "d2Deviations", isBlinded ? "low" : "some_concerns");
      updateRob2Cell(s.id, "d3MissingData", /intention-to-treat|itt|complete/.test(txt) ? "low" : "some_concerns");
      updateRob2Cell(s.id, "d4Measurement", isBlinded ? "low" : "low");
      updateRob2Cell(s.id, "d5Selection", isTrial ? "low" : "some_concerns");
    }
  };

  // Summary bars across D1..D5 + Overall
  const summary = DOMAINS.map((d) => {
    const counts = { low: 0, some_concerns: 0, high: 0, unassessed: 0 };
    for (const s of rows) {
      counts[s.rob2[d.key]] += 1;
    }
    return { ...d, counts, total: Math.max(1, rows.length) };
  });

  return (
    <div className="ps-card">
      <div className="ps-card-header">
        <div>
          <div className="ps-eyebrow">COCHRANE ROB 2 TRAFFIC-LIGHT MATRIX</div>
          <h3 className="ps-card-title">{title || "Methodological Quality & Bias Assessment"}</h3>
        </div>
        <div className="ps-btn-row">
          <button type="button" className="ps-btn ps-btn-secondary ps-btn-sm" onClick={autoAssess}>
            <Sparkles size={14} /> Pre-Assess from Abstracts
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="ps-empty">Include studies in the screening deck to assess Risk of Bias.</div>
      ) : (
        <>
          <div className="ps-table-wrap">
            <table className="ps-table ps-rob-table">
              <thead>
                <tr>
                  <th>Study</th>
                  {DOMAINS.map((d) => (
                    <th key={d.key} title={d.label} className="ps-center">
                      {d.short}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="ps-study-cell-title">{s.title}</div>
                      <div className="ps-study-cell-meta">
                        {s.authors[0]} ({s.year ?? "n.d."}) • {s.finalDecision.toUpperCase()}
                      </div>
                    </td>
                    {DOMAINS.map((d) => {
                      const b = badgeForLevel(s.rob2[d.key]);
                      return (
                        <td key={d.key} className="ps-center">
                          <button
                            type="button"
                            className={`ps-rob-dot ${b.cls}`}
                            onClick={() => cycleRob2Cell(s.id, d.key)}
                            title={`${d.label}: ${b.title} (click to cycle)`}
                          >
                            {b.symbol}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="ps-rob-summary">
            <div className="ps-rob-summary-head">
              <ShieldCheck size={14} />
              <span>Domain-Level Summary Distribution (click any traffic light above to override)</span>
            </div>
            <div className="ps-rob-bars">
              {summary.map((item) => (
                <div key={item.key} className="ps-rob-bar-row">
                  <span className="ps-rob-bar-label">{item.short}</span>
                  <div className="ps-rob-bar-track">
                    <div
                      className="ps-rob-seg-low"
                      style={{ width: `${(item.counts.low / item.total) * 100}%` }}
                    />
                    <div
                      className="ps-rob-seg-warn"
                      style={{ width: `${(item.counts.some_concerns / item.total) * 100}%` }}
                    />
                    <div
                      className="ps-rob-seg-high"
                      style={{ width: `${(item.counts.high / item.total) * 100}%` }}
                    />
                  </div>
                  <span className="ps-rob-bar-pct">
                    {Math.round((item.counts.low / item.total) * 100)}% low
                  </span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
