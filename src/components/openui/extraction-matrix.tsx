"use client";

import React, { useEffect, useState } from "react";
import { useSrmaStore } from "@/store/use-srma-store";
import {
  downloadTextFile,
  exportPrismaAuditJson,
  exportStudiesBibtex,
  exportStudiesCsv,
  exportStudiesRis,
} from "@/lib/exporters";
import { Plus } from "lucide-react";

export interface ExtractionMatrixViewProps {
  title?: string;
  extraColumns?: string[];
}

function guessField(text: string, key: string): string {
  const lower = text.toLowerCase();
  if (key === "studyDesign") {
    if (/double-blind|randomized/.test(lower)) return "Randomized controlled trial";
    if (/meta-analysis/.test(lower)) return "Meta-analysis";
    if (/cohort/.test(lower)) return "Cohort study";
    if (/prospective/.test(lower)) return "Prospective validation";
    return "Empirical study";
  }
  if (key === "sampleSize") {
    const mCohort = text.match(/(\d{2,5})\s+(?:patients|participants|adults|subjects|individuals)/i);
    if (mCohort) return `N = ${mCohort[1]}`;
    const mN = text.match(/\bn\s*=\s*(\d{2,5})\b/i);
    if (mN) return `N = ${mN[1]}`;
    const mEnr = text.match(/enrolled\s+(\d{2,5})/i);
    return mEnr ? `N = ${mEnr[1]}` : "See full text";
  }
  if (key === "followUp") {
    const m = text.match(/(\d+\s*(?:weeks?|months?|years?))/i);
    return m ? m[1] : "Not reported";
  }
  if (key === "comparator") {
    if (/placebo/.test(lower)) return "Placebo";
    if (/standard of care|usual care/.test(lower)) return "Standard of care";
    if (/physician|clinician/.test(lower)) return "Human clinicians";
    if (/ssri|sertraline|fluoxetine/.test(lower)) return "SSRI pharmacotherapy";
    return "Control arm";
  }
  return "";
}

export function ExtractionMatrixView({ title, extraColumns }: ExtractionMatrixViewProps) {
  const studiesOrder = useSrmaStore((s) => s.studiesOrder);
  const studiesById = useSrmaStore((s) => s.studiesById);
  const columns = useSrmaStore((s) => s.extractionColumns);
  const protocol = useSrmaStore((s) => s.protocol);
  const sourceStats = useSrmaStore((s) => s.sourceStats);
  const updateExtractionCell = useSrmaStore((s) => s.updateExtractionCell);
  const addExtractionColumn = useSrmaStore((s) => s.addExtractionColumn);

  const [newColLabel, setNewColLabel] = useState("");

  useEffect(() => {
    if (!Array.isArray(extraColumns) || extraColumns.length === 0) return;
    for (const label of extraColumns) {
      if (!label || typeof label !== "string") continue;
      const key = label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "");
      if (key) {
        addExtractionColumn({ key, label, description: "Custom extraction field" });
      }
    }
  }, [extraColumns, addExtractionColumn]);

  const allStudies = studiesOrder.map((id) => studiesById[id]).filter(Boolean);
  const included = allStudies.filter((s) => s.finalDecision === "include");
  const rows = included.length > 0 ? included : allStudies.slice(0, 6);

  const handleAddColumn = () => {
    const clean = newColLabel.trim();
    if (!clean) return;
    const key = clean
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    addExtractionColumn({ key: key || `col_${Date.now()}`, label: clean, description: "Custom column" });
    setNewColLabel("");
  };

  const handleAutoExtract = () => {
    for (const s of rows) {
      const full = `${s.title} ${s.abstract}`;
      for (const col of columns) {
        if (!s.extraction[col.key]) {
          const val = guessField(full, col.key);
          if (val) updateExtractionCell(s.id, col.key, val);
        }
      }
    }
  };

  return (
    <section className="lx-section">
      <div className="lx-section-head">
        <div>
          <h2 className="lx-section-title">
            {title || `Table 1. Characteristics of Included Studies (n = ${rows.length})`}
          </h2>
          <p className="lx-subtitle">
            Click any cell to edit inline · Schema expands dynamically via OpenUI or below
          </p>
        </div>
        <div className="lx-head-controls">
          <button type="button" className="lx-btn lx-btn-outline" onClick={handleAutoExtract}>
            Auto-Extract Fields
          </button>
          <span className="lx-sep">·</span>
          <button
            type="button"
            className="lx-inline-link"
            onClick={() =>
              downloadTextFile("prismascreen-extraction.csv", exportStudiesCsv(rows, columns), "text/csv")
            }
          >
            CSV
          </button>
          <button
            type="button"
            className="lx-inline-link"
            onClick={() => downloadTextFile("prismascreen-included.ris", exportStudiesRis(rows))}
          >
            RIS
          </button>
          <button
            type="button"
            className="lx-inline-link"
            onClick={() => downloadTextFile("prismascreen-included.bib", exportStudiesBibtex(rows))}
          >
            BibTeX
          </button>
          <button
            type="button"
            className="lx-inline-link"
            onClick={() =>
              downloadTextFile(
                "prismascreen-prisma-audit.json",
                exportPrismaAuditJson(protocol, allStudies, sourceStats.duplicatesRemoved),
                "application/json",
              )
            }
          >
            JSON
          </button>
        </div>
      </div>

      <div className="lx-table-scroll">
        <table className="lx-booktabs">
          <thead>
            <tr>
              <th style={{ minWidth: 210 }}>Study (Author, Year)</th>
              {columns.map((c) => (
                <th key={c.key} title={c.description} style={{ minWidth: 130 }}>
                  {c.label}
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
                    {s.authors[0]} · {s.year ?? "n.d."} · <em>{s.journal}</em>
                  </div>
                </td>
                {columns.map((c) => (
                  <td key={c.key}>
                    <input
                      className="lx-inline-input"
                      placeholder="—"
                      value={s.extraction[c.key] ?? ""}
                      onChange={(e) => updateExtractionCell(s.id, c.key, e.target.value)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="lx-add-inline">
        <input
          className="lx-input"
          placeholder="Add custom extraction column (e.g. KCCQ-CSS Change, LVEF Cutoff)…"
          value={newColLabel}
          onChange={(e) => setNewColLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAddColumn()}
        />
        <button type="button" className="lx-btn lx-btn-outline" onClick={handleAddColumn}>
          <Plus size={13} /> Add Column
        </button>
      </div>
    </section>
  );
}
