"use client";

import React from "react";
import { useSrmaStore } from "@/store/use-srma-store";

export interface PrismaFlowViewProps {
  title?: string;
}

/**
 * Publication-grade monochrome PRISMA 2020 SVG Flow Diagram (square corners, crisp hairlines,
 * straight orthogonal arrows — formatted for BMJ / Cochrane / LaTeX manuscripts).
 */
export function PrismaFlowView({ title }: PrismaFlowViewProps) {
  const studiesOrder = useSrmaStore((s) => s.studiesOrder);
  const studiesById = useSrmaStore((s) => s.studiesById);
  const sourceStats = useSrmaStore((s) => s.sourceStats);

  const studies = studiesOrder.map((id) => studiesById[id]).filter(Boolean);
  const dbCount = sourceStats.openalex + sourceStats.pubmed;
  const regCount = sourceStats.clinicaltrials + sourceStats.import;
  const dupes = sourceStats.duplicatesRemoved;
  const uniqueRecords = studies.length;

  let included = 0;
  let excluded = 0;
  let maybe = 0;
  const reasonsMap: Record<string, number> = {};

  for (const st of studies) {
    if (st.finalDecision === "include") included += 1;
    else if (st.finalDecision === "exclude") {
      excluded += 1;
      const r = st.exclusionReason || "Eligibility criteria";
      reasonsMap[r] = (reasonsMap[r] ?? 0) + 1;
    } else if (st.finalDecision === "maybe") maybe += 1;
  }

  const screened = included + excluded + maybe;
  const topReasons = Object.entries(reasonsMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const robAssessed = studies.filter(
    (s) => s.finalDecision === "include" && s.rob2.overall !== "unassessed",
  ).length;

  return (
    <figure className="lx-figure">
      <div className="lx-figure-frame">
        <svg
          viewBox="0 0 840 480"
          className="lx-prisma-svg"
          role="img"
          aria-label="PRISMA 2020 systematic review flow diagram"
        >
          <defs>
            <marker
              id="lx-arrowhead"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" />
            </marker>
          </defs>

          {/* Left vertical phase labels */}
          <rect x="12" y="16" width="28" height="114" className="lx-svg-band" />
          <text x="26" y="73" textAnchor="middle" transform="rotate(-90 26 73)" className="lx-svg-band-text">
            IDENTIFICATION
          </text>

          <rect x="12" y="152" width="28" height="194" className="lx-svg-band" />
          <text x="26" y="249" textAnchor="middle" transform="rotate(-90 26 249)" className="lx-svg-band-text">
            SCREENING
          </text>

          <rect x="12" y="368" width="28" height="96" className="lx-svg-band" />
          <text x="26" y="416" textAnchor="middle" transform="rotate(-90 26 416)" className="lx-svg-band-text">
            INCLUDED
          </text>

          {/* Identification — Databases */}
          <g transform="translate(58, 16)">
            <rect width="366" height="114" className="lx-svg-box" />
            <text x="16" y="28" className="lx-svg-h">
              Records identified from databases (n = {dbCount})
            </text>
            <text x="16" y="54" className="lx-svg-p">
              OpenAlex Scholarly Graph: n = {sourceStats.openalex}
            </text>
            <text x="16" y="76" className="lx-svg-p">
              PubMed / MEDLINE E-Utilities: n = {sourceStats.pubmed}
            </text>
            <text x="16" y="98" className="lx-svg-muted">
              Total raw records across all sources: n = {dbCount + regCount}
            </text>
          </g>

          {/* Identification — Registries & Other Methods */}
          <g transform="translate(456, 16)">
            <rect width="368" height="114" className="lx-svg-box" />
            <text x="16" y="28" className="lx-svg-h">
              Records removed before screening / registries
            </text>
            <text x="16" y="54" className="lx-svg-p">
              ClinicalTrials.gov v2 Registry: n = {sourceStats.clinicaltrials}
            </text>
            <text x="16" y="76" className="lx-svg-p">
              Manual RIS / BibTeX imports: n = {sourceStats.import}
            </text>
            <text x="16" y="98" className="lx-svg-p">
              Duplicate records removed (DOI/Title): n = {dupes}
            </text>
          </g>

          {/* Connectors */}
          <path d="M 241 130 L 241 150" className="lx-svg-line" markerEnd="url(#lx-arrowhead)" />
          <path d="M 424 73 L 454 73" className="lx-svg-line" markerEnd="url(#lx-arrowhead)" />

          {/* Screening — Screened */}
          <g transform="translate(58, 152)">
            <rect width="366" height="86" className="lx-svg-box" />
            <text x="16" y="28" className="lx-svg-h">
              Unique records screened (n = {screened} / {uniqueRecords})
            </text>
            <text x="16" y="52" className="lx-svg-p">
              Remaining unscreened: n = {uniqueRecords - screened}
            </text>
            <text x="16" y="72" className="lx-svg-p">
              Flagged for full-text review (Maybe): n = {maybe}
            </text>
          </g>

          <path d="M 424 195 L 454 195" className="lx-svg-line" markerEnd="url(#lx-arrowhead)" />

          {/* Screening — Excluded */}
          <g transform="translate(456, 152)">
            <rect width="368" height="194" className="lx-svg-box" />
            <text x="16" y="28" className="lx-svg-h">
              Records excluded (n = {excluded})
            </text>
            {topReasons.length === 0 ? (
              <text x="16" y="58" className="lx-svg-muted">
                No exclusions recorded yet.
              </text>
            ) : (
              topReasons.map(([reason, count], i) => (
                <text key={reason} x="16" y={56 + i * 24} className="lx-svg-p">
                  {reason} (n = {count})
                </text>
              ))
            )}
          </g>

          <path d="M 241 238 L 241 262" className="lx-svg-line" markerEnd="url(#lx-arrowhead)" />

          {/* Screening — Assessed for Eligibility */}
          <g transform="translate(58, 264)">
            <rect width="366" height="82" className="lx-svg-box" />
            <text x="16" y="28" className="lx-svg-h">
              Reports assessed for synthesis eligibility (n = {included + maybe})
            </text>
            <text x="16" y="54" className="lx-svg-p">
              Confirmed include: n = {included} · Pending full text: n = {maybe}
            </text>
          </g>

          <path d="M 241 346 L 241 366" className="lx-svg-line" markerEnd="url(#lx-arrowhead)" />

          {/* Included */}
          <g transform="translate(58, 368)">
            <rect width="766" height="96" className="lx-svg-box lx-svg-box-final" />
            <text x="18" y="32" className="lx-svg-h-lg">
              Studies included in qualitative and quantitative synthesis (n = {included})
            </text>
            <text x="18" y="58" className="lx-svg-p">
              Cochrane RoB 2 quality appraisal completed: {robAssessed} of {included} included studies
            </text>
            <text x="18" y="80" className="lx-svg-muted">
              Page MJ et al. The PRISMA 2020 statement: updated guideline for reporting systematic reviews. BMJ 2021;372:n71.
            </text>
          </g>
        </svg>
      </div>
      <figcaption className="lx-figcaption">
        <strong>{title || "Figure 2. PRISMA 2020 Flow Diagram."}</strong> Counts synchronize in real
        time with screening decisions, DOI/title deduplication, and RoB 2 quality appraisals.
      </figcaption>
    </figure>
  );
}
