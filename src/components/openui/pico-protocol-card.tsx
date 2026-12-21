"use client";

import React, { useState } from "react";
import { useSrmaStore } from "@/store/use-srma-store";
import { Plus, X, Play } from "lucide-react";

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
    <div className="ps-card ps-pico-card">
      <div className="ps-card-header">
        <div>
          <div className="ps-eyebrow">PRISMA-P PROTOCOL &amp; PICO ELIGIBILITY FRAMEWORK</div>
          <h3 className="ps-card-title">{title || protocol.title}</h3>
        </div>
        {onRunSearch && (
          <button
            type="button"
            className="ps-btn ps-btn-primary ps-btn-sm"
            onClick={() => onRunSearch(queryInput || lastSearchQuery)}
          >
            <Play size={13} /> Run Multi-DB Search
          </button>
        )}
      </div>

      <div className="ps-pico-grid">
        {(
          [
            ["P", "Population", "population"],
            ["I", "Intervention", "intervention"],
            ["C", "Comparator", "comparator"],
            ["O", "Outcome", "outcome"],
          ] as const
        ).map(([letter, label, field]) => (
          <label key={field} className="ps-pico-box">
            <span className="ps-pico-label">
              <strong className="ps-pico-letter">{letter}</strong> {label}
            </span>
            <textarea
              rows={2}
              className="ps-textarea"
              value={protocol[field]}
              onChange={(e) => updateProtocol({ [field]: e.target.value })}
            />
          </label>
        ))}
      </div>

      <div className="ps-criteria-grid">
        <div>
          <div className="ps-sublabel">Inclusion Highlight Terms (Green in Abstracts)</div>
          <div className="ps-chip-list">
            {protocol.highlightIncludeTerms.map((term) => (
              <span key={term} className="ps-term-chip ps-term-inc">
                {term}
                <button
                  type="button"
                  onClick={() =>
                    updateProtocol({
                      highlightIncludeTerms: protocol.highlightIncludeTerms.filter((t) => t !== term),
                    })
                  }
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
          <div className="ps-add-row-bar">
            <input
              className="ps-input ps-input-sm"
              placeholder="Add green highlight keyword..."
              value={newIncTerm}
              onChange={(e) => setNewIncTerm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addTerm("inc")}
            />
            <button type="button" className="ps-btn ps-btn-ghost ps-btn-sm" onClick={() => addTerm("inc")}>
              <Plus size={13} />
            </button>
          </div>
        </div>

        <div>
          <div className="ps-sublabel">Exclusion Signal Terms (Red in Abstracts)</div>
          <div className="ps-chip-list">
            {protocol.highlightExcludeTerms.map((term) => (
              <span key={term} className="ps-term-chip ps-term-exc">
                {term}
                <button
                  type="button"
                  onClick={() =>
                    updateProtocol({
                      highlightExcludeTerms: protocol.highlightExcludeTerms.filter((t) => t !== term),
                    })
                  }
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
          <div className="ps-add-row-bar">
            <input
              className="ps-input ps-input-sm"
              placeholder="Add red exclusion signal..."
              value={newExcTerm}
              onChange={(e) => setNewExcTerm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addTerm("exc")}
            />
            <button type="button" className="ps-btn ps-btn-ghost ps-btn-sm" onClick={() => addTerm("exc")}>
              <Plus size={13} />
            </button>
          </div>
        </div>
      </div>

      {onRunSearch && (
        <div className="ps-query-bar">
          <input
            className="ps-input"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Boolean search query across OpenAlex + PubMed + ClinicalTrials.gov..."
            onKeyDown={(e) => e.key === "Enter" && onRunSearch(queryInput)}
          />
          <button
            type="button"
            className="ps-btn ps-btn-primary"
            onClick={() => onRunSearch(queryInput)}
          >
            Query 3 Databases
          </button>
        </div>
      )}
    </div>
  );
}
