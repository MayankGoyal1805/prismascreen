"use client";

import React, { useState } from "react";
import { useSrmaStore } from "@/store/use-srma-store";
import { Plus, X } from "lucide-react";

export interface PicoProtocolCardViewProps {
  title?: string;
  onRunSearch?: (query: string) => void;
}

export function PicoProtocolCardView({ title, onRunSearch }: PicoProtocolCardViewProps) {
  const protocol = useSrmaStore((s) => s.protocol);
  const updateProtocol = useSrmaStore((s) => s.updateProtocol);
  const lastSearchQuery = useSrmaStore((s) => s.lastSearchQuery);

  const [newIncTerm, setNewIncTerm] = useState("");
  const [newExcTerm, setNewExcTerm] = useState("");
  const [queryInput, setQueryInput] = useState(lastSearchQuery);

  const addTerm = (kind: "inc" | "exc") => {
    const val = (kind === "inc" ? newIncTerm : newExcTerm).trim();
    if (!val) return;
    if (kind === "inc") {
      if (!protocol.highlightIncludeTerms.includes(val)) {
        updateProtocol({ highlightIncludeTerms: [...protocol.highlightIncludeTerms, val] });
      }
      setNewIncTerm("");
    } else {
      if (!protocol.highlightExcludeTerms.includes(val)) {
        updateProtocol({ highlightExcludeTerms: [...protocol.highlightExcludeTerms, val] });
      }
      setNewExcTerm("");
    }
  };

  return (
    <section className="lx-section">
      <div className="lx-section-head">
        <div>
          <h1 className="lx-section-title">{title || protocol.title}</h1>
          <p className="lx-subtitle">
            PRISMA-P eligibility protocol — edits synchronize live with abstract highlighting
          </p>
        </div>
        {onRunSearch && (
          <button
            type="button"
            className="lx-btn lx-btn-ink"
            onClick={() => onRunSearch(queryInput || lastSearchQuery)}
          >
            Execute Multi-DB Search
          </button>
        )}
      </div>

      <table className="lx-booktabs lx-pico-table">
        <thead>
          <tr>
            <th style={{ width: 150 }}>PICO Element</th>
            <th>Eligibility Specification</th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ["P · Population", "population"],
              ["I · Intervention", "intervention"],
              ["C · Comparator", "comparator"],
              ["O · Outcome", "outcome"],
            ] as const
          ).map(([label, field]) => (
            <tr key={field}>
              <td className="lx-pico-key">{label}</td>
              <td>
                <textarea
                  rows={2}
                  className="lx-inline-textarea"
                  value={protocol[field]}
                  onChange={(e) => updateProtocol({ [field]: e.target.value })}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="lx-terms-grid">
        <div>
          <div className="lx-smallcaps">Inclusion Highlight Terms</div>
          <div className="lx-term-list">
            {protocol.highlightIncludeTerms.map((term) => (
              <span key={term} className="lx-term lx-term-inc">
                {term}
                <button
                  type="button"
                  onClick={() =>
                    updateProtocol({
                      highlightIncludeTerms: protocol.highlightIncludeTerms.filter((t) => t !== term),
                    })
                  }
                  aria-label={`Remove ${term}`}
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
          <div className="lx-add-inline">
            <input
              className="lx-input"
              placeholder="Add inclusion highlight term…"
              value={newIncTerm}
              onChange={(e) => setNewIncTerm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addTerm("inc")}
            />
            <button type="button" className="lx-btn lx-btn-outline" onClick={() => addTerm("inc")}>
              <Plus size={12} />
            </button>
          </div>
        </div>

        <div>
          <div className="lx-smallcaps">Exclusion Cue Terms</div>
          <div className="lx-term-list">
            {protocol.highlightExcludeTerms.map((term) => (
              <span key={term} className="lx-term lx-term-exc">
                {term}
                <button
                  type="button"
                  onClick={() =>
                    updateProtocol({
                      highlightExcludeTerms: protocol.highlightExcludeTerms.filter((t) => t !== term),
                    })
                  }
                  aria-label={`Remove ${term}`}
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
          <div className="lx-add-inline">
            <input
              className="lx-input"
              placeholder="Add exclusion cue term…"
              value={newExcTerm}
              onChange={(e) => setNewExcTerm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addTerm("exc")}
            />
            <button type="button" className="lx-btn lx-btn-outline" onClick={() => addTerm("exc")}>
              <Plus size={12} />
            </button>
          </div>
        </div>
      </div>

      {onRunSearch && (
        <div className="lx-add-inline" style={{ marginTop: 14 }}>
          <input
            className="lx-input lx-mono"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Boolean search query across OpenAlex, PubMed & ClinicalTrials.gov…"
            onKeyDown={(e) => e.key === "Enter" && onRunSearch(queryInput)}
          />
          <button
            type="button"
            className="lx-btn lx-btn-ink"
            onClick={() => onRunSearch(queryInput)}
          >
            Query Databases
          </button>
        </div>
      )}
    </section>
  );
}
