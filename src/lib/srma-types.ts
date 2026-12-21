export type ScreeningDecision = "unscreened" | "include" | "exclude" | "maybe";

export type StudySource = "openalex" | "pubmed" | "clinicaltrials" | "import";

export type RobLevel = "low" | "some_concerns" | "high" | "unassessed";

export interface Rob2Assessment {
  d1Randomization: RobLevel;
  d2Deviations: RobLevel;
  d3MissingData: RobLevel;
  d4Measurement: RobLevel;
  d5Selection: RobLevel;
  overall: RobLevel;
  notes?: string;
}

export interface EffectEstimate {
  measure: "OR" | "RR" | "HR" | "MD" | "SMD";
  estimate: number;
  ciLow: number;
  ciHigh: number;
  sampleSize?: number;
  weight?: number;
}

export interface StudyRecord {
  id: string;
  doi?: string;
  pmid?: string;
  nctId?: string;
  url?: string;
  openAccessUrl?: string;
  source: StudySource;
  title: string;
  authors: string[];
  year: number | null;
  journal: string;
  abstract: string;
  citationCount: number;
  studyType?: string;
  concepts?: string[];

  // Dual-reviewer (Human vs AI) screening state
  humanDecision: ScreeningDecision;
  aiDecision: ScreeningDecision;
  aiConfidence?: number; // 0..100
  aiRationale?: string;
  aiPicoMatch?: {
    population?: "match" | "partial" | "mismatch";
    intervention?: "match" | "partial" | "mismatch";
    comparator?: "match" | "partial" | "mismatch";
    outcome?: "match" | "partial" | "mismatch";
  };
  finalDecision: ScreeningDecision;
  exclusionReason?: string;
  notes?: string;
  tags: string[];

  // Quality assessment & data extraction
  rob2: Rob2Assessment;
  extraction: Record<string, string>;
  effectEstimate?: EffectEstimate;
}

export interface PicoProtocol {
  title: string;
  researchQuestion: string;
  population: string;
  intervention: string;
  comparator: string;
  outcome: string;
  studyDesigns: string[];
  yearFrom: number;
  yearTo: number;
  inclusionCriteria: string[];
  exclusionCriteria: string[];
  highlightIncludeTerms: string[];
  highlightExcludeTerms: string[];
}

export interface ExtractionColumn {
  key: string;
  label: string;
  description: string;
}

export interface SourceStats {
  openalex: number;
  pubmed: number;
  clinicaltrials: number;
  import: number;
  duplicatesRemoved: number;
}

export type WorkbenchStage =
  | "protocol"
  | "screening"
  | "extraction"
  | "synthesis";

export const DEFAULT_EXCLUSION_REASONS = [
  "Wrong population",
  "Wrong intervention",
  "Wrong comparator",
  "Wrong outcome",
  "Wrong study design",
  "Non-empirical / review / editorial",
  "Insufficient data / abstract only",
  "Duplicate record",
] as const;

export const DEFAULT_EXTRACTION_COLUMNS: ExtractionColumn[] = [
  { key: "studyDesign", label: "Study Design", description: "RCT, cohort, case-control, etc." },
  { key: "sampleSize", label: "Sample Size (N)", description: "Total enrolled / analyzed participants" },
  { key: "population", label: "Population", description: "Baseline cohort characteristics" },
  { key: "intervention", label: "Intervention", description: "Agent, dose, duration, protocol" },
  { key: "comparator", label: "Comparator", description: "Placebo, standard care, active control" },
  { key: "primaryOutcome", label: "Primary Outcome", description: "Main reported effect & statistical significance" },
  { key: "followUp", label: "Follow-up", description: "Duration of observation" },
];

export const EMPTY_ROB2: Rob2Assessment = {
  d1Randomization: "unassessed",
  d2Deviations: "unassessed",
  d3MissingData: "unassessed",
  d4Measurement: "unassessed",
  d5Selection: "unassessed",
  overall: "unassessed",
};
