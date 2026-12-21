import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { ForestStudyInput } from "@/lib/meta-analysis";
import {
  DEFAULT_EXTRACTION_COLUMNS,
  EMPTY_ROB2,
  type ExtractionColumn,
  type PicoProtocol,
  type Rob2Assessment,
  type RobLevel,
  type ScreeningDecision,
  type SourceStats,
  type StudyRecord,
  type WorkbenchStage,
} from "@/lib/srma-types";

export interface StarterPreset {
  id: string;
  badge: string;
  label: string;
  searchQuery: string;
  protocol: PicoProtocol;
  defaultForestRows: ForestStudyInput[];
}

export const SRMA_PRESETS: StarterPreset[] = [
  {
    id: "glp1-hfpef",
    badge: "Cardiology RCTs",
    label: "GLP-1 Agonists in HFpEF",
    searchQuery: "semaglutide OR tirzepatide heart failure preserved ejection fraction randomized",
    protocol: {
      title: "GLP-1 Receptor Agonists vs Placebo in Obesity-Related HFpEF",
      researchQuestion:
        "Do GLP-1/GIP receptor agonists reduce heart failure hospitalization and improve functional outcomes in adults with obesity-related HFpEF?",
      population: "Adults with HFpEF (LVEF >= 45%) and BMI >= 30 kg/m2",
      intervention: "GLP-1 or dual GIP/GLP-1 receptor agonist (semaglutide, tirzepatide)",
      comparator: "Placebo or standard heart failure medical therapy",
      outcome: "Cardiovascular death, worsening HF events, KCCQ-CSS change, 6MWD",
      studyDesigns: ["Randomized Controlled Trial", "Phase 3 Trial"],
      yearFrom: 2020,
      yearTo: 2026,
      inclusionCriteria: [
        "Randomized controlled trial or registered phase 2/3 trial",
        "Adults with HFpEF (LVEF >= 45%)",
        "Reports clinical HF endpoints or KCCQ-CSS",
      ],
      exclusionCriteria: [
        "Narrative reviews, editorials, or case reports",
        "HFrEF-only cohorts without HFpEF subgroup",
        "Animal or preclinical mechanistic studies",
      ],
      highlightIncludeTerms: [
        "randomized",
        "placebo",
        "semaglutide",
        "tirzepatide",
        "HFpEF",
        "preserved ejection fraction",
        "KCCQ",
        "double-blind",
      ],
      highlightExcludeTerms: [
        "review",
        "editorial",
        "mouse",
        "mice",
        "protocol only",
        "case report",
        "in vitro",
      ],
    },
    defaultForestRows: [
      { id: "step-hfpef", label: "STEP-HFpEF (Kosiborod 2023)", year: 2023, eventsTreat: 1, totalTreat: 263, eventsCtrl: 12, totalCtrl: 266 },
      { id: "step-hfpef-dm", label: "STEP-HFpEF DM (Kosiborod 2024)", year: 2024, eventsTreat: 7, totalTreat: 310, eventsCtrl: 18, totalCtrl: 306 },
      { id: "summit", label: "SUMMIT (Packer 2024)", year: 2024, eventsTreat: 36, totalTreat: 364, eventsCtrl: 56, totalCtrl: 367 },
      { id: "select-hf", label: "SELECT HFpEF Subgroup (Deanfield 2024)", year: 2024, eventsTreat: 42, totalTreat: 1125, eventsCtrl: 58, totalCtrl: 1148 },
    ],
  },
  {
    id: "llm-triage",
    badge: "Clinical AI",
    label: "LLM Agents in Clinical Triage",
    searchQuery: "large language model clinical triage emergency diagnostic accuracy",
    protocol: {
      title: "Large Language Models vs Clinicians in Emergency & Clinical Triage",
      researchQuestion:
        "How does diagnostic and triage accuracy of LLM-based clinical decision systems compare with board-certified physicians in acute care?",
      population: "Adult or pediatric patients presenting to ED / primary triage",
      intervention: "Large language model or multimodal clinical AI agent",
      comparator: "Human emergency physicians, triage nurses, or ESI standard",
      outcome: "Triage acuity accuracy, diagnostic top-1/top-3 accuracy, overtriage/undertriage rate",
      studyDesigns: ["Prospective Validation", "Randomized Controlled Trial", "Diagnostic Accuracy"],
      yearFrom: 2023,
      yearTo: 2026,
      inclusionCriteria: [
        "Empirical evaluation on real clinical vignettes or EHR cohorts",
        "Quantitative accuracy, sensitivity, or triage concordance metrics",
        "Direct comparison against human clinicians or gold standard",
      ],
      exclusionCriteria: [
        "Opinion pieces, commentaries, or non-empirical frameworks",
        "Non-medical benchmark tasks",
        "No quantitative diagnostic or triage endpoint",
      ],
      highlightIncludeTerms: [
        "triage",
        "emergency",
        "accuracy",
        "clinicians",
        "physicians",
        "sensitivity",
        "vignettes",
        "diagnostic",
      ],
      highlightExcludeTerms: [
        "editorial",
        "commentary",
        "survey",
        "perspective",
        "letter",
      ],
    },
    defaultForestRows: [
      { id: "williams-2024", label: "Williams et al. (JAMA Intern Med 2024)", year: 2024, eventsTreat: 221, totalTreat: 250, eventsCtrl: 214, totalCtrl: 250 },
      { id: "fraser-2024", label: "Fraser et al. (Lancet Digit Health 2024)", year: 2024, eventsTreat: 164, totalTreat: 200, eventsCtrl: 158, totalCtrl: 200 },
      { id: "goh-2024", label: "Goh et al. (Nature Medicine 2024)", year: 2024, eventsTreat: 82, totalTreat: 100, eventsCtrl: 74, totalCtrl: 100 },
      { id: "pasli-2024", label: "Pasli et al. (Am J Emerg Med 2024)", year: 2024, eventsTreat: 682, totalTreat: 750, eventsCtrl: 651, totalCtrl: 750 },
    ],
  },
  {
    id: "exercise-mdd",
    badge: "Psychiatry",
    label: "Exercise vs SSRIs",
    searchQuery: "aerobic exercise versus SSRI antidepressant major depressive disorder randomized",
    protocol: {
      title: "Structured Exercise Interventions vs SSRIs for Major Depressive Disorder",
      researchQuestion:
        "Is structured aerobic/resistance exercise non-inferior to SSRI pharmacotherapy for remission in adults with mild-to-moderate MDD?",
      population: "Adults diagnosed with DSM-5 / ICD-10 Major Depressive Disorder",
      intervention: "Structured supervised aerobic or resistance exercise (>= 8 weeks)",
      comparator: "SSRI antidepressant therapy or treatment as usual",
      outcome: "Depression remission rate, HAM-D / PHQ-9 reduction, dropout rate",
      studyDesigns: ["Randomized Controlled Trial", "Pragmatic Trial"],
      yearFrom: 2018,
      yearTo: 2026,
      inclusionCriteria: [
        "Randomized controlled trial in clinically diagnosed MDD",
        "Structured exercise arm of >= 8 weeks",
        "Validated depression scale outcome (HAM-D, MADRS, PHQ-9, BDI)",
      ],
      exclusionCriteria: [
        "Bipolar disorder or psychotic depression",
        "Uncontrolled single-arm studies",
        "Systematic reviews or meta-analyses",
      ],
      highlightIncludeTerms: [
        "randomized",
        "depression",
        "exercise",
        "SSRI",
        "antidepressant",
        "remission",
        "PHQ-9",
        "HAM-D",
      ],
      highlightExcludeTerms: [
        "meta-analysis",
        "systematic review",
        "bipolar",
        "protocol",
        "adolescent",
      ],
    },
    defaultForestRows: [
      { id: "verhoeven-2023", label: "MOTAR Trial (Verhoeven 2023)", year: 2023, eventsTreat: 43, totalTreat: 96, eventsCtrl: 20, totalCtrl: 45 },
      { id: "blumenthal-2020", label: "SMILE-II Follow-up (2020)", year: 2020, eventsTreat: 45, totalTreat: 102, eventsCtrl: 47, totalCtrl: 100 },
      { id: "hallgren-2019", label: "Regassa RCT (Hallgren 2019)", year: 2019, eventsTreat: 142, totalTreat: 317, eventsCtrl: 118, totalCtrl: 310 },
      { id: "schuch-2021", label: "Br-Exercise RCT (2021)", year: 2021, eventsTreat: 31, totalTreat: 64, eventsCtrl: 26, totalCtrl: 62 },
    ],
  },
];

export interface SrmaState {
  protocol: PicoProtocol;
  activeStage: WorkbenchStage;
  blindMode: boolean;
  studiesOrder: string[];
  studiesById: Record<string, StudyRecord>;
  selectedStudyId: string | null;
  sourceStats: SourceStats;
  extractionColumns: ExtractionColumn[];
  forestRows: ForestStudyInput[];
  forestOutcomeLabel: string;
  isSearching: boolean;
  lastSearchQuery: string;
  lastSearchError: string | null;
  undoStack: Array<{
    id: string;
    prevHuman: ScreeningDecision;
    prevFinal: ScreeningDecision;
    prevReason?: string;
  }>;

  // Actions
  setActiveStage: (stage: WorkbenchStage) => void;
  undoLastDecision: () => void;
  setBlindMode: (blind: boolean) => void;
  updateProtocol: (patch: Partial<PicoProtocol>) => void;
  applyPreset: (presetId: string) => void;
  ingestStudies: (
    studies: StudyRecord[],
    stats: Partial<SourceStats>,
    mode?: "replace" | "merge",
  ) => void;
  selectStudy: (id: string | null) => void;
  selectNextStudy: (delta: number) => void;
  setHumanDecision: (id: string, decision: ScreeningDecision, exclusionReason?: string) => void;
  setAiDecisionsBatch: (
    updates: Array<{
      id: string;
      decision: ScreeningDecision;
      confidence?: number;
      rationale?: string;
      picoMatch?: StudyRecord["aiPicoMatch"];
    }>,
  ) => void;
  resolveConflict: (id: string, finalDecision: ScreeningDecision, exclusionReason?: string) => void;
  updateStudyNotes: (id: string, notes: string) => void;
  updateRob2Cell: (id: string, field: keyof Omit<Rob2Assessment, "notes">, level: RobLevel) => void;
  cycleRob2Cell: (id: string, field: keyof Omit<Rob2Assessment, "notes">) => void;
  updateExtractionCell: (id: string, columnKey: string, value: string) => void;
  addExtractionColumn: (col: ExtractionColumn) => void;
  setForestRows: (rows: ForestStudyInput[], outcomeLabel?: string) => void;
  updateForestRow: (id: string, patch: Partial<ForestStudyInput>) => void;
  addForestRow: (row: ForestStudyInput) => void;
  removeForestRow: (id: string) => void;
  setSearching: (loading: boolean, query?: string, error?: string | null) => void;
  runHeuristicAiTriage: () => void;
}

function computeOverallRob(r: Rob2Assessment): RobLevel {
  const domains = [
    r.d1Randomization,
    r.d2Deviations,
    r.d3MissingData,
    r.d4Measurement,
    r.d5Selection,
  ];
  if (domains.every((d) => d === "unassessed")) return "unassessed";
  if (domains.some((d) => d === "high")) return "high";
  if (domains.some((d) => d === "some_concerns")) return "some_concerns";
  return "low";
}

function deriveFinalDecision(
  human: ScreeningDecision,
  ai: ScreeningDecision,
  blindMode: boolean,
): ScreeningDecision {
  if (human !== "unscreened") return human;
  if (!blindMode && ai !== "unscreened") return ai;
  return "unscreened";
}

const ROB_CYCLE: RobLevel[] = ["low", "some_concerns", "high", "unassessed"];

export const useSrmaStore = create<SrmaState>()(
  persist(
    (set, get) => ({
      protocol: SRMA_PRESETS[0].protocol,
      activeStage: "screening",
      blindMode: false,
      studiesOrder: [],
      studiesById: {},
      selectedStudyId: null,
      sourceStats: {
        openalex: 0,
        pubmed: 0,
        clinicaltrials: 0,
        import: 0,
        duplicatesRemoved: 0,
      },
      extractionColumns: DEFAULT_EXTRACTION_COLUMNS,
      forestRows: SRMA_PRESETS[0].defaultForestRows,
      forestOutcomeLabel: "Worsening Heart Failure Events (RR < 1 favors GLP-1 RA)",
      isSearching: false,
      lastSearchQuery: SRMA_PRESETS[0].searchQuery,
      lastSearchError: null,
      undoStack: [],

      setActiveStage: (activeStage) => set({ activeStage }),

      undoLastDecision: () =>
        set((state) => {
          if (state.undoStack.length === 0) return state;
          const last = state.undoStack[state.undoStack.length - 1];
          const study = state.studiesById[last.id];
          if (!study) return { undoStack: state.undoStack.slice(0, -1) };
          return {
            undoStack: state.undoStack.slice(0, -1),
            selectedStudyId: last.id,
            studiesById: {
              ...state.studiesById,
              [last.id]: {
                ...study,
                humanDecision: last.prevHuman,
                finalDecision: last.prevFinal,
                exclusionReason: last.prevReason,
              },
            },
          };
        }),

      setBlindMode: (blindMode) =>
        set((state) => {
          const updated: Record<string, StudyRecord> = {};
          for (const id of state.studiesOrder) {
            const s = state.studiesById[id];
            if (!s) continue;
            updated[id] = {
              ...s,
              finalDecision:
                s.humanDecision !== "unscreened"
                  ? s.humanDecision
                  : blindMode
                    ? "unscreened"
                    : s.finalDecision,
            };
          }
          return { blindMode, studiesById: updated };
        }),

      updateProtocol: (patch) =>
        set((state) => ({
          protocol: { ...state.protocol, ...patch },
        })),

      applyPreset: (presetId) => {
        const preset = SRMA_PRESETS.find((p) => p.id === presetId);
        if (!preset) return;
        set({
          protocol: preset.protocol,
          forestRows: preset.defaultForestRows,
          forestOutcomeLabel: preset.protocol.outcome,
          lastSearchQuery: preset.searchQuery,
        });
      },

      ingestStudies: (incoming, stats, mode = "replace") =>
        set((state) => {
          const nextById = mode === "replace" ? {} : { ...state.studiesById };
          const nextOrder = mode === "replace" ? [] : [...state.studiesOrder];

          for (const raw of incoming) {
            const existing = nextById[raw.id];
            if (existing) {
              nextById[raw.id] = { ...raw, ...existing };
            } else {
              nextById[raw.id] = {
                ...raw,
                rob2: raw.rob2 ?? { ...EMPTY_ROB2 },
              };
              nextOrder.push(raw.id);
            }
          }

          const nextStats: SourceStats =
            mode === "replace"
              ? {
                  openalex: stats.openalex ?? 0,
                  pubmed: stats.pubmed ?? 0,
                  clinicaltrials: stats.clinicaltrials ?? 0,
                  import: stats.import ?? 0,
                  duplicatesRemoved: stats.duplicatesRemoved ?? 0,
                }
              : {
                  openalex: state.sourceStats.openalex + (stats.openalex ?? 0),
                  pubmed: state.sourceStats.pubmed + (stats.pubmed ?? 0),
                  clinicaltrials:
                    state.sourceStats.clinicaltrials + (stats.clinicaltrials ?? 0),
                  import: state.sourceStats.import + (stats.import ?? 0),
                  duplicatesRemoved:
                    state.sourceStats.duplicatesRemoved + (stats.duplicatesRemoved ?? 0),
                };

          return {
            studiesById: nextById,
            studiesOrder: nextOrder,
            selectedStudyId: nextOrder[0] ?? null,
            sourceStats: nextStats,
          };
        }),

      selectStudy: (selectedStudyId) => set({ selectedStudyId }),

      selectNextStudy: (delta) => {
        const { studiesOrder, selectedStudyId } = get();
        if (studiesOrder.length === 0) return;
        const idx = selectedStudyId ? studiesOrder.indexOf(selectedStudyId) : -1;
        const nextIdx =
          idx === -1
            ? 0
            : (idx + delta + studiesOrder.length) % studiesOrder.length;
        set({ selectedStudyId: studiesOrder[nextIdx] });
      },

      setHumanDecision: (id, decision, exclusionReason) =>
        set((state) => {
          const study = state.studiesById[id];
          if (!study) return state;
          const updated: StudyRecord = {
            ...study,
            humanDecision: decision,
            finalDecision: decision,
            exclusionReason:
              decision === "exclude"
                ? exclusionReason ?? study.exclusionReason ?? "Wrong population"
                : undefined,
          };
          return {
            studiesById: { ...state.studiesById, [id]: updated },
            undoStack: [
              ...state.undoStack.slice(-24),
              {
                id,
                prevHuman: study.humanDecision,
                prevFinal: study.finalDecision,
                prevReason: study.exclusionReason,
              },
            ],
          };
        }),

      setAiDecisionsBatch: (updates) =>
        set((state) => {
          const nextById = { ...state.studiesById };
          for (const u of updates) {
            const study = nextById[u.id];
            if (!study) continue;
            nextById[u.id] = {
              ...study,
              aiDecision: u.decision,
              aiConfidence: u.confidence ?? study.aiConfidence,
              aiRationale: u.rationale ?? study.aiRationale,
              aiPicoMatch: u.picoMatch ?? study.aiPicoMatch,
              finalDecision: deriveFinalDecision(
                study.humanDecision,
                u.decision,
                state.blindMode,
              ),
            };
          }
          return { studiesById: nextById };
        }),

      resolveConflict: (id, finalDecision, exclusionReason) =>
        set((state) => {
          const study = state.studiesById[id];
          if (!study) return state;
          return {
            studiesById: {
              ...state.studiesById,
              [id]: {
                ...study,
                humanDecision: finalDecision,
                finalDecision,
                exclusionReason:
                  finalDecision === "exclude" ? exclusionReason ?? study.exclusionReason : undefined,
              },
            },
          };
        }),

      updateStudyNotes: (id, notes) =>
        set((state) => {
          const study = state.studiesById[id];
          if (!study) return state;
          return {
            studiesById: { ...state.studiesById, [id]: { ...study, notes } },
          };
        }),

      updateRob2Cell: (id, field, level) =>
        set((state) => {
          const study = state.studiesById[id];
          if (!study) return state;
          const nextRob: Rob2Assessment = { ...study.rob2, [field]: level };
          if (field !== "overall") {
            nextRob.overall = computeOverallRob(nextRob);
          }
          return {
            studiesById: {
              ...state.studiesById,
              [id]: { ...study, rob2: nextRob },
            },
          };
        }),

      cycleRob2Cell: (id, field) => {
        const study = get().studiesById[id];
        if (!study) return;
        const curr = study.rob2[field];
        const next = ROB_CYCLE[(ROB_CYCLE.indexOf(curr) + 1) % ROB_CYCLE.length];
        get().updateRob2Cell(id, field, next);
      },

      updateExtractionCell: (id, columnKey, value) =>
        set((state) => {
          const study = state.studiesById[id];
          if (!study) return state;
          return {
            studiesById: {
              ...state.studiesById,
              [id]: {
                ...study,
                extraction: { ...study.extraction, [columnKey]: value },
              },
            },
          };
        }),

      addExtractionColumn: (col) =>
        set((state) => {
          if (state.extractionColumns.some((c) => c.key === col.key)) return state;
          return { extractionColumns: [...state.extractionColumns, col] };
        }),

      setForestRows: (forestRows, outcomeLabel) =>
        set((state) => ({
          forestRows,
          forestOutcomeLabel: outcomeLabel ?? state.forestOutcomeLabel,
        })),

      updateForestRow: (id, patch) =>
        set((state) => ({
          forestRows: state.forestRows.map((r) =>
            r.id === id ? { ...r, ...patch } : r,
          ),
        })),

      addForestRow: (row) =>
        set((state) => ({ forestRows: [...state.forestRows, row] })),

      removeForestRow: (id) =>
        set((state) => ({
          forestRows: state.forestRows.filter((r) => r.id !== id),
        })),

      setSearching: (isSearching, query, error = null) =>
        set((state) => ({
          isSearching,
          lastSearchQuery: query ?? state.lastSearchQuery,
          lastSearchError: error,
        })),

      runHeuristicAiTriage: () => {
        const { studiesOrder, studiesById, protocol, setAiDecisionsBatch } = get();
        const incTerms = protocol.highlightIncludeTerms.map((t) => t.toLowerCase());
        const excTerms = protocol.highlightExcludeTerms.map((t) => t.toLowerCase());

        const updates = studiesOrder.map((id) => {
          const s = studiesById[id];
          const text = `${s.title} ${s.abstract} ${s.studyType ?? ""}`.toLowerCase();
          const incHits = incTerms.filter((t) => t && text.includes(t));
          const excHits = excTerms.filter((t) => t && text.includes(t));

          let decision: ScreeningDecision = "maybe";
          let confidence = 64;
          let rationale = "Partial PICO alignment; review full abstract to confirm eligibility.";

          if (excHits.length >= 2 || (excHits.length >= 1 && incHits.length <= 1)) {
            decision = "exclude";
            confidence = Math.min(95, 72 + excHits.length * 9);
            rationale = `Matched exclusion signals (${excHits.slice(0, 3).join(", ")}).`;
          } else if (incHits.length >= 3) {
            decision = "include";
            confidence = Math.min(96, 74 + incHits.length * 5);
            rationale = `Strong PICO match on ${incHits.slice(0, 4).join(", ")}.`;
          } else if (incHits.length === 2) {
            decision = "include";
            confidence = 73;
            rationale = `Aligned on ${incHits.join(" & ")}; verify comparator/endpoints.`;
          } else if (incHits.length === 0) {
            decision = "exclude";
            confidence = 78;
            rationale = "Low PICO keyword overlap with protocol inclusion criteria.";
          }

          return {
            id,
            decision,
            confidence,
            rationale,
            picoMatch: {
              population: incHits.length >= 1 ? ("match" as const) : ("partial" as const),
              intervention: incHits.length >= 2 ? ("match" as const) : ("partial" as const),
              comparator: text.includes("placebo") || text.includes("control") || text.includes("clinician") || text.includes("ssri")
                ? ("match" as const)
                : ("partial" as const),
              outcome: excHits.length > 0 ? ("mismatch" as const) : ("match" as const),
            },
          };
        });

        setAiDecisionsBatch(updates);
      },
    }),
    {
      name: "prismascreen-srma-v1",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => ({
        protocol: state.protocol,
        blindMode: state.blindMode,
        studiesOrder: state.studiesOrder,
        studiesById: state.studiesById,
        sourceStats: state.sourceStats,
        extractionColumns: state.extractionColumns,
        forestRows: state.forestRows,
        forestOutcomeLabel: state.forestOutcomeLabel,
        lastSearchQuery: state.lastSearchQuery,
      }),
    },
  ),
);
