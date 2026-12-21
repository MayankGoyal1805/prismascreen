"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSrmaStore } from "@/store/use-srma-store";
import { computeInterRaterAgreement } from "@/lib/meta-analysis";
import {
  DEFAULT_EXCLUSION_REASONS,
  type ScreeningDecision,
  type StudyRecord,
} from "@/lib/srma-types";
import { ChevronLeft, ChevronRight, ExternalLink, Undo2 } from "lucide-react";

export interface ScreeningDeckViewProps {
  query?: string;
  title?: string;
  filter?: "all" | "unscreened" | "include" | "exclude" | "maybe" | "conflicts";
  isStreaming?: boolean;
  onAdvanceStage?: (stage: "extraction" | "synthesis") => void;
}

function renderHighlightedAbstract(
  text: string,
  includeTerms: string[],
  excludeTerms: string[],
): React.ReactNode {
  const inc = includeTerms.filter((t) => t.trim().length >= 3);
  const exc = excludeTerms.filter((t) => t.trim().length >= 3);
  const allTerms = [...inc, ...exc];
  if (allTerms.length === 0) return text;

  const escaped = allTerms
    .sort((a, b) => b.length - a.length)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  const incSet = new Set(inc.map((t) => t.toLowerCase()));
  const parts = text.split(re);

  return parts.map((part, idx) => {
    const lower = part.toLowerCase();
    if (incSet.has(lower)) {
      return (
        <mark key={idx} className="lx-mark-inc">
          {part}
        </mark>
      );
    }
    if (exc.some((e) => e.toLowerCase() === lower)) {
      return (
        <mark key={idx} className="lx-mark-exc">
          {part}
        </mark>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function sourceLabel(source: StudyRecord["source"]) {
  switch (source) {
    case "openalex":
      return "OpenAlex";
    case "pubmed":
      return "PubMed";
    case "clinicaltrials":
      return "ClinicalTrials.gov";
    default:
      return "Import";
  }
}

export function ScreeningDeckView({
  query,
  title,
  filter: initialFilter = "all",
  isStreaming = false,
  onAdvanceStage,
}: ScreeningDeckViewProps) {
  const studiesOrder = useSrmaStore((s) => s.studiesOrder);
  const studiesById = useSrmaStore((s) => s.studiesById);
  const selectedStudyId = useSrmaStore((s) => s.selectedStudyId);
  const protocol = useSrmaStore((s) => s.protocol);
  const blindMode = useSrmaStore((s) => s.blindMode);
  const isSearching = useSrmaStore((s) => s.isSearching);
  const selectStudy = useSrmaStore((s) => s.selectStudy);
  const setHumanDecision = useSrmaStore((s) => s.setHumanDecision);
  const setBlindMode = useSrmaStore((s) => s.setBlindMode);
  const ingestStudies = useSrmaStore((s) => s.ingestStudies);
  const setSearching = useSrmaStore((s) => s.setSearching);
  const runHeuristicAiTriage = useSrmaStore((s) => s.runHeuristicAiTriage);
  const undoStackLen = useSrmaStore((s) => s.undoStack.length);
  const undoLastDecision = useSrmaStore((s) => s.undoLastDecision);

  const [activeFilter, setActiveFilter] = useState<
    "all" | "unscreened" | "include" | "exclude" | "maybe" | "conflicts"
  >(initialFilter);
  const [selectedReason, setSelectedReason] = useState<string>(DEFAULT_EXCLUSION_REASONS[0]);
  const [keywordFilter, setKeywordFilter] = useState("");
  const fetchedQueryRef = useRef<string | null>(null);

  useEffect(() => {
    if (isStreaming || !query?.trim()) return;
    if (fetchedQueryRef.current === query.trim()) return;
    if (studiesOrder.length > 0 && useSrmaStore.getState().lastSearchQuery === query.trim()) {
      fetchedQueryRef.current = query.trim();
      return;
    }
    fetchedQueryRef.current = query.trim();
    let cancelled = false;
    setSearching(true, query.trim(), null);

    fetch("/api/literature", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: query.trim(),
        limitPerSource: 8,
        yearFrom: protocol.yearFrom,
        yearTo: protocol.yearTo,
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data.studies)) {
          ingestStudies(
            data.studies,
            {
              ...data.countsBySource,
              duplicatesRemoved: data.duplicatesRemoved ?? 0,
            },
            "replace",
          );
          useSrmaStore.getState().runHeuristicAiTriage();
        }
        setSearching(false, query.trim(), null);
      })
      .catch((err) => {
        if (!cancelled) {
          setSearching(false, query.trim(), err instanceof Error ? err.message : "Search failed");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [query, isStreaming, studiesOrder.length, protocol.yearFrom, protocol.yearTo, ingestStudies, setSearching]);

  const allStudies = useMemo(
    () => studiesOrder.map((id) => studiesById[id]).filter(Boolean),
    [studiesOrder, studiesById],
  );
  const agreement = useMemo(() => computeInterRaterAgreement(allStudies), [allStudies]);

  const filteredStudies = useMemo(() => {
    const q = keywordFilter.trim().toLowerCase();
    return allStudies.filter((s) => {
      if (q && !`${s.title} ${s.abstract} ${s.journal} ${s.authors.join(" ")}`.toLowerCase().includes(q)) {
        return false;
      }
      if (activeFilter === "all") return true;
      if (activeFilter === "conflicts") {
        return (
          s.humanDecision !== "unscreened" &&
          s.aiDecision !== "unscreened" &&
          s.humanDecision !== s.aiDecision
        );
      }
      return s.finalDecision === activeFilter;
    });
  }, [allStudies, activeFilter, keywordFilter]);

  const activeStudy =
    filteredStudies.find((s) => s.id === selectedStudyId) ?? filteredStudies[0] ?? null;
  const activeIdx = activeStudy
    ? filteredStudies.findIndex((s) => s.id === activeStudy.id)
    : -1;

  const decideAndAdvance = (decision: ScreeningDecision, reason?: string) => {
    if (!activeStudy) return;
    setHumanDecision(activeStudy.id, decision, reason);
    const next = filteredStudies[activeIdx + 1] ?? filteredStudies[0];
    if (next && next.id !== activeStudy.id) {
      selectStudy(next.id);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!activeStudy) return;
      const k = e.key.toLowerCase();
      if (k === "i") {
        e.preventDefault();
        decideAndAdvance("include");
      } else if (k === "e") {
        e.preventDefault();
        decideAndAdvance("exclude", selectedReason);
      } else if (k === "m") {
        e.preventDefault();
        decideAndAdvance("maybe");
      } else if (k === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        const next = filteredStudies[(activeIdx + 1) % Math.max(1, filteredStudies.length)];
        if (next) selectStudy(next.id);
      } else if (k === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        const prev =
          filteredStudies[
            (activeIdx - 1 + filteredStudies.length) % Math.max(1, filteredStudies.length)
          ];
        if (prev) selectStudy(prev.id);
      } else if (k === "b") {
        e.preventDefault();
        setBlindMode(!blindMode);
      } else if (k === "z") {
        e.preventDefault();
        undoLastDecision();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const includedCount = allStudies.filter((s) => s.finalDecision === "include").length;

  return (
    <section className="lx-section">
      {/* Section Heading & Ruled Filter Bar */}
      <div className="lx-section-head">
        <div>
          <h1 className="lx-section-title">{title || protocol.title}</h1>
        </div>
        <div className="lx-head-controls">
          <button
            type="button"
            className={`lx-text-toggle ${blindMode ? "is-warn" : ""}`}
            onClick={() => setBlindMode(!blindMode)}
          >
            {blindMode ? "Blind Mode: Active" : "Blind Mode: Off"}
          </button>
          <span className="lx-sep">·</span>
          <button type="button" className="lx-text-toggle" onClick={runHeuristicAiTriage}>
            Re-score AI Triage
          </button>
        </div>
      </div>

      <div className="lx-filter-bar">
        <div className="lx-filter-tabs">
          {(
            [
              ["all", `All (${allStudies.length})`],
              ["unscreened", `Pending (${allStudies.filter((s) => s.finalDecision === "unscreened").length})`],
              ["include", `Include (${includedCount})`],
              ["maybe", `Maybe (${allStudies.filter((s) => s.finalDecision === "maybe").length})`],
              ["exclude", `Exclude (${allStudies.filter((s) => s.finalDecision === "exclude").length})`],
              ["conflicts", `Conflicts (${agreement.conflicts})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`lx-filter-tab ${activeFilter === key ? "is-active" : ""} ${
                key === "conflicts" && agreement.conflicts > 0 ? "is-conflict" : ""
              }`}
              onClick={() => setActiveFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          className="lx-filter-search"
          placeholder="Filter records…"
          value={keywordFilter}
          onChange={(e) => setKeywordFilter(e.target.value)}
        />
      </div>

      {isSearching ? (
        <div className="lx-loading">
          Querying OpenAlex, PubMed E-Utilities, and ClinicalTrials.gov and deduplicating DOIs…
        </div>
      ) : !activeStudy ? (
        <div className="lx-empty">No records match the current filter.</div>
      ) : (
        <div className="lx-deck-grid">
          {/* Left Column: Ruled Citation Queue (no card boxes) */}
          <div className="lx-queue" role="listbox" aria-label="Study screening queue">
            {filteredStudies.map((s) => {
              const isConflict =
                !blindMode &&
                s.humanDecision !== "unscreened" &&
                s.aiDecision !== "unscreened" &&
                s.humanDecision !== s.aiDecision;
              return (
                <button
                  key={s.id}
                  type="button"
                  role="option"
                  aria-selected={activeStudy.id === s.id}
                  className={`lx-queue-row status-${s.finalDecision} ${
                    activeStudy.id === s.id ? "is-selected" : ""
                  }`}
                  onClick={() => selectStudy(s.id)}
                >
                  <div className="lx-queue-meta">
                    <span>{sourceLabel(s.source)}</span>
                    <span className="lx-mono">{s.year ?? "—"}</span>
                  </div>
                  <div className="lx-queue-title">{s.title}</div>
                  <div className="lx-queue-authors">
                    {s.authors[0]} · <em>{s.journal}</em>
                    {isConflict && <span className="lx-conflict-flag"> · conflict</span>}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Center Manuscript Reader */}
          <article className="lx-manuscript">
            <div className="lx-record-meta">
              <span>{sourceLabel(activeStudy.source)}</span>
              {activeStudy.studyType && (
                <>
                  <span>·</span>
                  <span>{activeStudy.studyType}</span>
                </>
              )}
              {activeStudy.year && (
                <>
                  <span>·</span>
                  <span className="lx-mono">{activeStudy.year}</span>
                </>
              )}
              {activeStudy.citationCount > 0 && (
                <>
                  <span>·</span>
                  <span className="lx-mono">
                    {activeStudy.citationCount.toLocaleString()} citations
                  </span>
                </>
              )}
              {activeStudy.url && (
                <>
                  <span>·</span>
                  <a href={activeStudy.url} target="_blank" rel="noreferrer" className="lx-doi-link">
                    {activeStudy.doi
                      ? `doi:${activeStudy.doi}`
                      : activeStudy.pmid
                        ? `PMID ${activeStudy.pmid}`
                        : activeStudy.nctId ?? "Source"}
                    <ExternalLink size={11} />
                  </a>
                </>
              )}
              <span className="lx-record-pos lx-mono">
                Record {activeIdx + 1} of {filteredStudies.length}
              </span>
            </div>

            <h2 className="lx-paper-title">{activeStudy.title}</h2>
            <p className="lx-paper-byline">
              <span className="lx-authors">{activeStudy.authors.join(", ")}</span>
              {" — "}
              <em>{activeStudy.journal}</em>
            </p>

            {/* Typeset Abstract with subtle archival highlights */}
            <div className="lx-abstract-wrap">
              <div className="lx-abstract-label">
                <span>Abstract</span>
                <span className="lx-abstract-legend">
                  <mark className="lx-mark-inc">PICO match</mark>{" "}
                  <mark className="lx-mark-exc">Exclusion cue</mark>
                </span>
              </div>
              <p className="lx-abstract">
                {renderHighlightedAbstract(
                  activeStudy.abstract,
                  protocol.highlightIncludeTerms,
                  protocol.highlightExcludeTerms,
                )}
              </p>
            </div>

            {/* Marginal AI Note underneath abstract (Astra + Opus consensus) */}
            {blindMode ? (
              <div className="lx-marginal-note is-blind">
                <strong>Blind review active.</strong> AI co-reviewer assessment is concealed until
                blind mode is lifted (<kbd>B</kbd>).
              </div>
            ) : (
              activeStudy.aiDecision !== "unscreened" && (
                <div className={`lx-marginal-note status-${activeStudy.aiDecision}`}>
                  <strong>
                    AI Co-Reviewer: <em>{activeStudy.aiDecision}</em>
                    {activeStudy.aiConfidence ? ` (${(activeStudy.aiConfidence / 100).toFixed(2)})` : ""}
                  </strong>
                  {" — "}
                  {activeStudy.aiRationale}
                  {activeStudy.humanDecision !== "unscreened" &&
                    activeStudy.humanDecision !== activeStudy.aiDecision && (
                      <span className="lx-conflict-inline">
                        {" "}
                        [Disagreement with human vote: {activeStudy.humanDecision}]
                      </span>
                    )}
                </div>
              )
            )}

            {/* Exclusion Reason Selector + Square Academic Decision Bar */}
            <div className="lx-decision-block">
              <div className="lx-reason-row">
                <label className="lx-reason-label" htmlFor="lx-excl-select">
                  Exclusion reason:
                </label>
                <div className="lx-reason-list" id="lx-excl-select">
                  {DEFAULT_EXCLUSION_REASONS.slice(0, 6).map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      className={`lx-reason-btn ${selectedReason === reason ? "is-active" : ""}`}
                      onClick={() => setSelectedReason(reason)}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
              </div>

              <div className="lx-decision-actions">
                <div className="lx-vote-group">
                  <button
                    type="button"
                    className={`lx-vote-btn lx-vote-include ${
                      activeStudy.humanDecision === "include" ? "is-picked" : ""
                    }`}
                    onClick={() => decideAndAdvance("include")}
                  >
                    <kbd>I</kbd> Include
                  </button>
                  <button
                    type="button"
                    className={`lx-vote-btn lx-vote-maybe ${
                      activeStudy.humanDecision === "maybe" ? "is-picked" : ""
                    }`}
                    onClick={() => decideAndAdvance("maybe")}
                  >
                    <kbd>M</kbd> Maybe
                  </button>
                  <button
                    type="button"
                    className={`lx-vote-btn lx-vote-exclude ${
                      activeStudy.humanDecision === "exclude" ? "is-picked" : ""
                    }`}
                    onClick={() => decideAndAdvance("exclude", selectedReason)}
                  >
                    <kbd>E</kbd> Exclude
                  </button>
                </div>

                <div className="lx-nav-group">
                  {undoStackLen > 0 && (
                    <button
                      type="button"
                      className="lx-btn lx-btn-outline"
                      onClick={undoLastDecision}
                      title="Undo last decision (Z)"
                    >
                      <Undo2 size={13} /> Undo
                    </button>
                  )}
                  <button
                    type="button"
                    className="lx-btn lx-btn-outline"
                    onClick={() => {
                      const prev =
                        filteredStudies[
                          (activeIdx - 1 + filteredStudies.length) % filteredStudies.length
                        ];
                      if (prev) selectStudy(prev.id);
                    }}
                    aria-label="Previous record"
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    type="button"
                    className="lx-btn lx-btn-outline"
                    onClick={() => {
                      const next = filteredStudies[(activeIdx + 1) % filteredStudies.length];
                      if (next) selectStudy(next.id);
                    }}
                    aria-label="Next record"
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>

              {includedCount > 0 && onAdvanceStage && (
                <div className="lx-handoff-row">
                  <span>
                    <strong className="lx-mono">{includedCount}</strong> studies included in synthesis
                  </span>
                  <div className="lx-handoff-links">
                    <button
                      type="button"
                      className="lx-inline-link"
                      onClick={() => onAdvanceStage("extraction")}
                    >
                      Proceed to Extraction &amp; RoB 2 →
                    </button>
                    <span>·</span>
                    <button
                      type="button"
                      className="lx-inline-link"
                      onClick={() => onAdvanceStage("synthesis")}
                    >
                      Proceed to Meta-Analysis →
                    </button>
                  </div>
                </div>
              )}
            </div>
          </article>
        </div>
      )}
    </section>
  );
}
