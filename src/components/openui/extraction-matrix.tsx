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
import { Download, Plus, Sparkles } from "lucide-react";

export interface ExtractionMatrixViewProps {
  title?: string;
  extraColumns?: string[];
}

function guessField(text: string, key: string): string {
  const lower = text.toLowerCase();
  if (key === "studyDesign") {
    if (/double-blind|randomized/.test(lower)) return "Randomized Controlled Trial";
    if (/meta-analysis/.test(lower)) return "Meta-Analysis";
    if (/cohort/.test(lower)) return "Cohort Study";
    if (/prospective/.test(lower)) return "Prospective Validation";
    return "Empirical Study";
  }
  if (key === "sampleSize") {
    const mCohort = text.match(/(\d{2,5})\s+(?:patients|participants|adults|subjects|individuals)/i);
    if (mCohort) return `N=${mCohort[1]}`;
    const mN = text.match(/\bn\s*=\s*(\d{2,5})\b/i);
    if (mN) return `N=${mN[1]}`;
    const mEnr = text.match(/enrolled\s+(\d{2,5})/i);
    return mEnr ? `N=${mEnr[1]}` : "See full text";
  }
  if (key === "followUp") {
    const m = text.match(/(\d+\s*(?:weeks?|months?|years?))/i);
    return m ? m[1] : "Not stated in abstract";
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
        addExtractionColumn({ key, label, description: "Custom AI-generated extraction field" });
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
    <div className="ps-card">
      <div className="ps-card-header">
        <div>
          <div className="ps-eyebrow">DYNAMIC DATA EXTRACTION MATRIX</div>
          <h3 className="ps-card-title">
            {title || `Structured Extraction (${rows.length} ${included.length ? "Included" : "Candidate"} Studies)`}
          </h3>
        </div>
        <div className="ps-btn-row">
          <button type="button" className="ps-btn ps-btn-secondary ps-btn-sm" onClick={handleAutoExtract}>
            <Sparkles size={14} /> Auto-Extract Fields
          </button>
          <button
            type="button"
            className="ps-btn ps-btn-ghost ps-btn-sm"
            onClick={() => downloadTextFile("prismascreen-extraction.csv", exportStudiesCsv(rows, columns), "text/csv")}
          >
            <Download size={14} /> CSV
          </button>
          <button
            type="button"
            className="ps-btn ps-btn-ghost ps-btn-sm"
            onClick={() => downloadTextFile("prismascreen-included.ris", exportStudiesRis(rows))}
          >
            RIS
          </button>
          <button
            type="button"
            className="ps-btn ps-btn-ghost ps-btn-sm"
            onClick={() => downloadTextFile("prismascreen-included.bib", exportStudiesBibtex(rows))}
          >
            BibTeX
          </button>
          <button
            type="button"
            className="ps-btn ps-btn-ghost ps-btn-sm"
            onClick={() =>
              downloadTextFile(
                "prismascreen-prisma-audit.json",
                exportPrismaAuditJson(protocol, allStudies, sourceStats.duplicatesRemoved),
                "application/json",
              )
            }
          >
            PRISMA JSON
          </button>
        </div>
      </div>

      <div className="ps-table-wrap">
        <table className="ps-table">
          <thead>
            <tr>
              <th style={{ minWidth: 210 }}>Study (Author, Year)</th>
              {columns.map((c) => (
                <th key={c.key} title={c.description} style={{ minWidth: 140 }}>
                  {c.label}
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
                    {s.authors[0]} • {s.year ?? "n.d."} • {s.journal}
                  </div>
                </td>
                {columns.map((c) => (
                  <td key={c.key}>
                    <input
                      className="ps-cell-input ps-cell-text"
                      placeholder="Enter value..."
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

      <div className="ps-add-row-bar">
        <input
          className="ps-input ps-input-sm"
          placeholder="Add custom extraction column (e.g. KCCQ-CSS Change, Adverse Events)..."
          value={newColLabel}
          onChange={(e) => setNewColLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAddColumn()}
        />
        <button type="button" className="ps-btn ps-btn-secondary ps-btn-sm" onClick={handleAddColumn}>
          <Plus size={14} /> Add Column
        </button>
      </div>
    </div>
  );
}
