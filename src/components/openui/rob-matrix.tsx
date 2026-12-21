"use client";

import React from "react";
import { useSrmaStore } from "@/store/use-srma-store";
import type { Rob2Assessment, RobLevel } from "@/lib/srma-types";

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
      return { symbol: "+", cls: "lx-rob-low", title: "Low risk of bias" };
    case "some_concerns":
      return { symbol: "!", cls: "lx-rob-warn", title: "Some concerns" };
    case "high":
      return { symbol: "−", cls: "lx-rob-high", title: "High risk of bias" };
    default:
      return { symbol: "·", cls: "lx-rob-none", title: "Unassessed — click to set" };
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

  const rows =
    candidates.length > 0
      ? candidates
      : studiesOrder
          .slice(0, 5)
          .map((id) => studiesById[id])
          .filter(Boolean);

  const autoAssess = () => {
    for (const s of rows) {
      const txt = `${s.title} ${s.abstract} ${s.studyType ?? ""}`.toLowerCase();
      const isRct = /randomiz|double-blind|placebo-controlled|phase 3/.test(txt);
      const isBlinded = /double-blind|masked|blinded/.test(txt);
      const isTrial = Boolean(s.nctId) || /protocol|registered|nct\d/.test(txt);
      updateRob2Cell(s.id, "d1Randomization", isRct ? "low" : "some_concerns");
      updateRob2Cell(s.id, "d2Deviations", isBlinded ? "low" : "some_concerns");
      updateRob2Cell(s.id, "d3MissingData", /intention-to-treat|itt|complete/.test(txt) ? "low" : "some_concerns");
      updateRob2Cell(s.id, "d4Measurement", "low");
      updateRob2Cell(s.id, "d5Selection", isTrial ? "low" : "some_concerns");
    }
  };

  const summary = DOMAINS.map((d) => {
    const counts = { low: 0, some_concerns: 0, high: 0, unassessed: 0 };
    for (const s of rows) counts[s.rob2[d.key]] += 1;
    return { ...d, counts, total: Math.max(1, rows.length) };
  });

  return (
    <section className="lx-section">
      <div className="lx-section-head">
        <div>
          <h2 className="lx-section-title">{title || "Table 2. Cochrane RoB 2 Quality Appraisal"}</h2>
          <p className="lx-subtitle">
            Click any traffic-light indicator to cycle judgment (+ Low · ! Some concerns · − High)
          </p>
        </div>
        <button type="button" className="lx-btn lx-btn-outline" onClick={autoAssess}>
          Pre-Assess from Abstracts
        </button>
      </div>

      {rows.length === 0 ? (
        <div className="lx-empty">Include studies in screening to appraise methodological bias.</div>
      ) : (
        <>
          <div className="lx-table-scroll">
            <table className="lx-booktabs">
              <thead>
                <tr>
                  <th>Study</th>
                  {DOMAINS.map((d) => (
                    <th key={d.key} title={d.label} className="lx-center">
                      {d.short}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <div className="lx-cell-title">{s.title}</div>
                      <div className="lx-cell-sub">
                        {s.authors[0]} ({s.year ?? "n.d."}) · <em>{s.journal}</em>
                      </div>
                    </td>
                    {DOMAINS.map((d) => {
                      const b = badgeForLevel(s.rob2[d.key]);
                      return (
                        <td key={d.key} className="lx-center">
                          <button
                            type="button"
                            className={`lx-rob-dot ${b.cls}`}
                            onClick={() => cycleRob2Cell(s.id, d.key)}
                            title={`${d.label}: ${b.title}`}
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

          <div className="lx-rob-bars">
            {summary.map((item) => (
              <div key={item.key} className="lx-rob-bar-row">
                <span className="lx-mono">{item.short}</span>
                <div className="lx-rob-track">
                  <div
                    className="lx-rob-seg-low"
                    style={{ width: `${(item.counts.low / item.total) * 100}%` }}
                  />
                  <div
                    className="lx-rob-seg-warn"
                    style={{ width: `${(item.counts.some_concerns / item.total) * 100}%` }}
                  />
                  <div
                    className="lx-rob-seg-high"
                    style={{ width: `${(item.counts.high / item.total) * 100}%` }}
                  />
                </div>
                <span className="lx-mono lx-muted">
                  {Math.round((item.counts.low / item.total) * 100)}% low
                </span>
              </div>
            ))}
          </div>
          <p className="lx-figcaption">
            Domains: D1, randomization process; D2, deviations from intended interventions; D3,
            missing outcome data; D4, measurement of the outcome; D5, selection of the reported result.
          </p>
        </>
      )}
    </section>
  );
}
