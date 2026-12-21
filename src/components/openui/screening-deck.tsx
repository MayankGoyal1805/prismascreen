"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSrmaStore } from "@/store/use-srma-store";
import { computeInterRaterAgreement } from "@/lib/meta-analysis";
import {
  DEFAULT_EXCLUSION_REASONS,
  type ScreeningDecision,
  type StudyRecord,
} from "@/lib/srma-types";
import {
  Check,
  X,
  HelpCircle,
  Eye,
  EyeOff,
  ExternalLink,
  Sparkles,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Search,
  Undo2,
} from "lucide-react";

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
        <mark key={idx} className="ps-mark-inc">
          {part}
        </mark>
      );
    }
    if (exc.some((e) => e.toLowerCase() === lower)) {
      return (
        <mark key={idx} className="ps-mark-exc">
          {part}
        </mark>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function sourceBadgeLabel(source: StudyRecord["source"]) {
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

  // Fetch real literature from OpenAlex + PubMed + ClinicalTrials.gov if a new query prop arrives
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

  // Rayyan-style keyboard shortcuts: I / E / M / J / K / B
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
    <div className="ps-card ps-deck-card">
      <div className="ps-card-header">
        <div>
          <div className="ps-eyebrow">RAYYAN-GRADE TITLE &amp; ABSTRACT SCREENING DECK</div>
          <h3 className="ps-card-title">{title || protocol.title}</h3>
        </div>
        <div className="ps-btn-row">
          <button
            type="button"
            className={`ps-btn ps-btn-sm ${blindMode ? "ps-btn-warn" : "ps-btn-ghost"}`}
            onClick={() => setBlindMode(!blindMode)}
            title="Toggle Blind Dual-Reviewer Mode (Shortcut: B)"
          >
            {blindMode ? <EyeOff size={14} /> : <Eye size={14} />}
            {blindMode ? "Blind Mode ON" : "Blind Mode OFF"}
          </button>
          <button
            type="button"
            className="ps-btn ps-btn-secondary ps-btn-sm"
            onClick={runHeuristicAiTriage}
          >
            <Sparkles size={14} /> AI Pre-Screen All
          </button>
        </div>
      </div>

      {/* Filter & Inter-Rater Agreement Strip */}
      <div className="ps-deck-toolbar">
        <div className="ps-filter-pills">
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
              className={`ps-filter-pill ${activeFilter === key ? "is-active" : ""} ${
                key === "conflicts" && agreement.conflicts > 0 ? "has-alert" : ""
              }`}
              onClick={() => setActiveFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="ps-toolbar-right">
          {!blindMode && agreement.cohensKappa !== null && (
            <span className="ps-pill ps-pill-neutral" title="Human vs AI Inter-Rater Reliability">
              Cohen&apos;s κ = {agreement.cohensKappa.toFixed(2)} ({agreement.interpretation})
            </span>
          )}
          <div className="ps-search-mini">
            <Search size={13} />
            <input
              placeholder="Filter queue..."
              value={keywordFilter}
              onChange={(e) => setKeywordFilter(e.target.value)}
            />
          </div>
        </div>
      </div>

      {isSearching ? (
        <div className="ps-loading-box">
          Querying OpenAlex, PubMed E-Utilities &amp; ClinicalTrials.gov and deduplicating DOIs...
        </div>
      ) : !activeStudy ? (
        <div className="ps-empty">
          No studies match this filter yet. Run a live search above or switch filters.
        </div>
      ) : (
        <div className="ps-deck-split">
          {/* Compact Queue List */}
          <div className="ps-deck-list">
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
                  className={`ps-queue-item ${activeStudy.id === s.id ? "is-selected" : ""}`}
                  onClick={() => selectStudy(s.id)}
                >
                  <div className="ps-queue-top">
                    <span className={`ps-dot ps-dot-${s.finalDecision}`} />
                    <span className="ps-source-tag">{sourceBadgeLabel(s.source)}</span>
                    <span className="ps-queue-year">{s.year ?? "—"}</span>
                    {isConflict && <AlertTriangle size={12} className="ps-conflict-icon" />}
                  </div>
                  <div className="ps-queue-title">{s.title}</div>
                  <div className="ps-queue-sub">
                    {s.authors[0]} • {s.journal}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Focused Screening Reader */}
          <div className="ps-deck-reader">
            <div className="ps-reader-meta">
              <span className="ps-pill ps-pill-info">{sourceBadgeLabel(activeStudy.source)}</span>
              {activeStudy.studyType && <span className="ps-pill ps-pill-neutral">{activeStudy.studyType}</span>}
              {activeStudy.year && <span className="ps-pill ps-pill-neutral">{activeStudy.year}</span>}
              {activeStudy.citationCount > 0 && (
                <span className="ps-pill ps-pill-neutral">{activeStudy.citationCount} citations</span>
              )}
              {activeStudy.url && (
                <a
                  href={activeStudy.url}
                  target="_blank"
                  rel="noreferrer"
                  className="ps-link-pill"
                >
                  {activeStudy.doi ? `DOI` : activeStudy.pmid ? `PMID ${activeStudy.pmid}` : activeStudy.nctId ?? "Source"}
                  <ExternalLink size={11} />
                </a>
              )}
              <span className="ps-reader-pos">
                {activeIdx + 1} / {filteredStudies.length}
              </span>
            </div>

            <h4 className="ps-reader-title">{activeStudy.title}</h4>
            <div className="ps-reader-authors">
              {activeStudy.authors.join(", ")} — <em>{activeStudy.journal}</em>
            </div>

            {/* AI Second-Reviewer Banner (hidden in Blind Mode!) */}
            {!blindMode && activeStudy.aiDecision !== "unscreened" && (
              <div className={`ps-ai-banner ps-ai-${activeStudy.aiDecision}`}>
                <div className="ps-ai-banner-top">
                  <strong>
                    AI Co-Reviewer: {activeStudy.aiDecision.toUpperCase()}
                    {activeStudy.aiConfidence ? ` (${activeStudy.aiConfidence}% conf)` : ""}
                  </strong>
                  {activeStudy.humanDecision !== "unscreened" &&
                    activeStudy.humanDecision !== activeStudy.aiDecision && (
                      <span className="ps-pill ps-pill-warn">CONFLICT WITH HUMAN</span>
                    )}
                </div>
                <p>{activeStudy.aiRationale}</p>
              </div>
            )}

            {blindMode && (
              <div className="ps-blind-banner">
                <EyeOff size={14} />
                <span>
                  Blind Mode active: AI co-reviewer decisions are hidden to prevent anchoring bias. Turn Blind Mode OFF after screening to inspect Cohen&apos;s κ and conflicts.
                </span>
              </div>
            )}

            {/* PICO-Highlighted Abstract */}
            <div className="ps-abstract-box">
              <div className="ps-abstract-legend">
                <span>Abstract</span>
                <span>
                  <mark className="ps-mark-inc">Include PICO terms</mark>{" "}
                  <mark className="ps-mark-exc">Exclude signals</mark>
                </span>
              </div>
              <p className="ps-abstract-text">
                {renderHighlightedAbstract(
                  activeStudy.abstract,
                  protocol.highlightIncludeTerms,
                  protocol.highlightExcludeTerms,
                )}
              </p>
            </div>

            {/* Exclusion Reason Chips */}
            <div className="ps-reasons-row">
              <span className="ps-reasons-label">Exclusion reason:</span>
              <div className="ps-reasons-chips">
                {DEFAULT_EXCLUSION_REASONS.slice(0, 6).map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    className={`ps-reason-chip ${selectedReason === reason ? "is-active" : ""}`}
                    onClick={() => setSelectedReason(reason)}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            </div>

            {/* Action Decision Bar */}
            <div className="ps-decision-bar">
              <div className="ps-decision-buttons">
                <button
                  type="button"
                  className={`ps-btn ps-btn-include ${
                    activeStudy.humanDecision === "include" ? "is-picked" : ""
                  }`}
                  onClick={() => decideAndAdvance("include")}
                >
                  <Check size={15} /> Include <kbd>I</kbd>
                </button>
                <button
                  type="button"
                  className={`ps-btn ps-btn-maybe ${
                    activeStudy.humanDecision === "maybe" ? "is-picked" : ""
                  }`}
                  onClick={() => decideAndAdvance("maybe")}
                >
                  <HelpCircle size={15} /> Maybe <kbd>M</kbd>
                </button>
                <button
                  type="button"
                  className={`ps-btn ps-btn-exclude ${
                    activeStudy.humanDecision === "exclude" ? "is-picked" : ""
                  }`}
                  onClick={() => decideAndAdvance("exclude", selectedReason)}
                >
                  <X size={15} /> Exclude <kbd>E</kbd>
                </button>
              </div>

              <div className="ps-nav-buttons">
                {undoStackLen > 0 && (
                  <button
                    type="button"
                    className="ps-btn ps-btn-ghost ps-btn-sm"
                    onClick={undoLastDecision}
                    title="Undo last decision (Z)"
                  >
                    <Undo2 size={13} /> Undo <kbd>Z</kbd>
                  </button>
                )}
                <button
                  type="button"
                  className="ps-icon-btn"
                  onClick={() => {
                    const prev =
                      filteredStudies[
                        (activeIdx - 1 + filteredStudies.length) % filteredStudies.length
                      ];
                    if (prev) selectStudy(prev.id);
                  }}
                  title="Previous (K)"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  className="ps-icon-btn"
                  onClick={() => {
                    const next = filteredStudies[(activeIdx + 1) % filteredStudies.length];
                    if (next) selectStudy(next.id);
                  }}
                  title="Next (J)"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            {includedCount > 0 && onAdvanceStage && (
              <div className="ps-handoff-bar">
                <span>
                  <strong>{includedCount}</strong> studies included in synthesis
                </span>
                <div className="ps-btn-row">
                  <button
                    type="button"
                    className="ps-btn ps-btn-secondary ps-btn-sm"
                    onClick={() => onAdvanceStage("extraction")}
                  >
                    Extract Data &amp; RoB 2 →
                  </button>
                  <button
                    type="button"
                    className="ps-btn ps-btn-primary ps-btn-sm"
                    onClick={() => onAdvanceStage("synthesis")}
                  >
                    Run Meta-Analysis &amp; Forest Plot →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
