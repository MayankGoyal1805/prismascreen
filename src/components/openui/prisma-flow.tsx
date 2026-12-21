"use client";

import React from "react";
import { useSrmaStore } from "@/store/use-srma-store";

export interface PrismaFlowViewProps {
  title?: string;
  compact?: boolean;
}

export function PrismaFlowView({ title, compact = false }: PrismaFlowViewProps) {
  const studiesOrder = useSrmaStore((s) => s.studiesOrder);
  const studiesById = useSrmaStore((s) => s.studiesById);
  const sourceStats = useSrmaStore((s) => s.sourceStats);

  const studies = studiesOrder.map((id) => studiesById[id]).filter(Boolean);
  const dbCount = sourceStats.openalex + sourceStats.pubmed;
  const regCount = sourceStats.clinicaltrials + sourceStats.import;
  const totalIdentified = dbCount + regCount || studies.length + sourceStats.duplicatesRemoved;
  const dupes = sourceStats.duplicatesRemoved;
  const uniqueRecords = studies.length;

  let included = 0;
  let excluded = 0;
  let maybe = 0;
  let unscreened = 0;
  const reasonsMap: Record<string, number> = {};

  for (const st of studies) {
    if (st.finalDecision === "include") included += 1;
    else if (st.finalDecision === "exclude") {
      excluded += 1;
      const r = st.exclusionReason || "Eligibility criteria";
      reasonsMap[r] = (reasonsMap[r] ?? 0) + 1;
    } else if (st.finalDecision === "maybe") maybe += 1;
    else unscreened += 1;
  }

  const screened = included + excluded + maybe;
  const topReasons = Object.entries(reasonsMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const robAssessed = studies.filter(
    (s) => s.finalDecision === "include" && s.rob2.overall !== "unassessed",
  ).length;

  return (
    <div className={`ps-card ps-prisma-card ${compact ? "ps-prisma-compact" : ""}`}>
      <div className="ps-card-header">
        <div>
          <div className="ps-eyebrow">PRISMA 2020 LIVE FLOW</div>
          <h3 className="ps-card-title">{title || "Study Identification & Screening Funnel"}</h3>
        </div>
        <span className="ps-pill ps-pill-info">
          {screened}/{uniqueRecords} screened
        </span>
      </div>

      <svg
        viewBox="0 0 640 430"
        className="ps-prisma-svg"
        role="img"
        aria-label="PRISMA 2020 systematic review flow diagram"
      >
        <defs>
          <marker
            id="ps-arrow"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" />
          </marker>
        </defs>

        {/* Stage Vertical Ribbons */}
        <rect x="8" y="14" width="22" height="94" rx="6" className="ps-svg-ribbon-id" />
        <text x="19" y="61" textAnchor="middle" transform="rotate(-90 19 61)" className="ps-svg-ribbon-text">
          IDENTIFY
        </text>

        <rect x="8" y="124" width="22" height="172" rx="6" className="ps-svg-ribbon-scr" />
        <text x="19" y="210" textAnchor="middle" transform="rotate(-90 19 210)" className="ps-svg-ribbon-text">
          SCREEN
        </text>

        <rect x="8" y="312" width="22" height="104" rx="6" className="ps-svg-ribbon-inc" />
        <text x="19" y="364" textAnchor="middle" transform="rotate(-90 19 364)" className="ps-svg-ribbon-text">
          INCLUDE
        </text>

        {/* Box 1A: Databases */}
        <g transform="translate(44, 14)">
          <rect width="276" height="94" rx="10" className="ps-svg-box" />
          <text x="14" y="24" className="ps-svg-box-title">
            Records via Databases (n = {dbCount})
          </text>
          <text x="14" y="46" className="ps-svg-box-sub">
            OpenAlex Scholarly Graph: {sourceStats.openalex}
          </text>
          <text x="14" y="64" className="ps-svg-box-sub">
            PubMed / MEDLINE E-Utilities: {sourceStats.pubmed}
          </text>
          <text x="14" y="82" className="ps-svg-box-muted">
            Total raw records identified: {totalIdentified}
          </text>
        </g>

        {/* Box 1B: Registries & Other Methods */}
        <g transform="translate(346, 14)">
          <rect width="282" height="94" rx="10" className="ps-svg-box ps-svg-box-alt" />
          <text x="14" y="24" className="ps-svg-box-title">
            Registries &amp; Other Methods (n = {regCount})
          </text>
          <text x="14" y="46" className="ps-svg-box-sub">
            ClinicalTrials.gov v2 Registry: {sourceStats.clinicaltrials}
          </text>
          <text x="14" y="64" className="ps-svg-box-sub">
            Manual RIS / BibTeX Imports: {sourceStats.import}
          </text>
          <text x="14" y="82" className="ps-svg-box-warn">
            Duplicates removed (DOI/Title): {dupes}
          </text>
        </g>

        {/* Arrows down to Screened */}
        <path
          d="M 182 108 L 182 124"
          className="ps-svg-line"
          markerEnd="url(#ps-arrow)"
        />
        <path
          d="M 487 108 L 487 116 L 235 116 L 235 124"
          className="ps-svg-line"
          markerEnd="url(#ps-arrow)"
        />

        {/* Box 2A: Screened */}
        <g transform="translate(44, 128)">
          <rect width="276" height="82" rx="10" className="ps-svg-box" />
          <text x="14" y="24" className="ps-svg-box-title">
            Unique Records to Screen (n = {uniqueRecords})
          </text>
          <text x="14" y="46" className="ps-svg-box-sub">
            Screened so far: {screened} • Remaining: {unscreened}
          </text>
          <text x="14" y="66" className="ps-svg-box-amber">
            Flagged Maybe / Full-Text Review: {maybe}
          </text>
        </g>

        {/* Arrow right to Excluded */}
        <path
          d="M 320 169 L 344 169"
          className="ps-svg-line"
          markerEnd="url(#ps-arrow)"
        />

        {/* Box 2B: Excluded with Reasons */}
        <g transform="translate(346, 128)">
          <rect width="282" height="164" rx="10" className="ps-svg-box ps-svg-box-danger" />
          <text x="14" y="24" className="ps-svg-box-title">
            Records Excluded (n = {excluded})
          </text>
          {topReasons.length === 0 ? (
            <text x="14" y="52" className="ps-svg-box-muted">
              No exclusions recorded yet. Press E in deck.
            </text>
          ) : (
            topReasons.map(([reason, count], i) => (
              <text key={reason} x="14" y={50 + i * 22} className="ps-svg-box-sub">
                • {reason.slice(0, 30)}: {count}
              </text>
            ))
          )}
          <text x="14" y="144" className="ps-svg-box-muted">
            Updates live as human or AI triages studies
          </text>
        </g>

        {/* Arrow down to Eligibility */}
        <path
          d="M 182 210 L 182 228"
          className="ps-svg-line"
          markerEnd="url(#ps-arrow)"
        />

        {/* Box 2C: Assessed for Full-Text / Synthesis Eligibility */}
        <g transform="translate(44, 230)">
          <rect width="276" height="62" rx="10" className="ps-svg-box" />
          <text x="14" y="24" className="ps-svg-box-title">
            Eligible / Advancing (n = {included + maybe})
          </text>
          <text x="14" y="45" className="ps-svg-box-sub">
            Confirmed Include: {included} • Pending Maybe: {maybe}
          </text>
        </g>

        {/* Arrow down to Final Included */}
        <path
          d="M 182 292 L 182 312"
          className="ps-svg-line"
          markerEnd="url(#ps-arrow)"
        />

        {/* Box 3: Included in Final Review & Meta-Analysis */}
        <g transform="translate(44, 314)">
          <rect width="584" height="98" rx="12" className="ps-svg-box ps-svg-box-success" />
          <text x="18" y="30" className="ps-svg-box-title-lg">
            Studies Included in Qualitative &amp; Quantitative Synthesis (n = {included})
          </text>
          <text x="18" y="56" className="ps-svg-box-sub">
            RoB 2 Quality Assessed: {robAssessed} / {included} included studies
          </text>
          <text x="18" y="78" className="ps-svg-box-muted">
            PRISMA 2020 compliant audit trail • Exportable to CSV, RIS, BibTeX &amp; JSON
          </text>
        </g>
      </svg>
    </div>
  );
}
