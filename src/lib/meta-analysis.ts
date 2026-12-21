import type { ScreeningDecision, StudyRecord } from "./srma-types";

export interface ForestStudyInput {
  id: string;
  label: string;
  year: number | null;
  eventsTreat: number;
  totalTreat: number;
  eventsCtrl: number;
  totalCtrl: number;
}

export interface ForestStudyComputed extends ForestStudyInput {
  rr: number;
  ciLow: number;
  ciHigh: number;
  logRr: number;
  se: number;
  weightPct: number;
}

export interface MetaAnalysisResult {
  studies: ForestStudyComputed[];
  pooledRr: number;
  pooledCiLow: number;
  pooledCiHigh: number;
  logPooled: number;
  sePooled: number;
  zScore: number;
  pValue: number;
  cochranQ: number;
  df: number;
  iSquared: number; // 0..100 %
  tauSquared: number;
  totalParticipants: number;
}

/** Standard normal two-sided p-value approximation (Abramowitz & Stegun 7.1.26). */
function twoSidedNormalP(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erfc =
    t * (a1 + t * (a2 + t * (a3 + t * (a4 + t * a5)))) * Math.exp(-x * x);
  return Math.max(0, Math.min(1, erfc));
}

/**
 * DerSimonian–Laird Random-Effects Meta-Analysis on 2x2 binary outcome counts (Risk Ratio).
 * Uses 0.5 continuity correction when any cell is 0.
 */
export function computeRandomEffectsMeta(
  inputs: ForestStudyInput[],
): MetaAnalysisResult | null {
  const valid = inputs.filter(
    (s) =>
      s.totalTreat > 0 &&
      s.totalCtrl > 0 &&
      s.eventsTreat >= 0 &&
      s.eventsCtrl >= 0 &&
      s.eventsTreat <= s.totalTreat &&
      s.eventsCtrl <= s.totalCtrl,
  );
  if (valid.length === 0) return null;

  const perStudy = valid.map((s) => {
    const needsCorrection =
      s.eventsTreat === 0 ||
      s.eventsCtrl === 0 ||
      s.eventsTreat === s.totalTreat ||
      s.eventsCtrl === s.totalCtrl;
    const c = needsCorrection ? 0.5 : 0;
    const a = s.eventsTreat + c;
    const n1 = s.totalTreat + 2 * c;
    const b = s.eventsCtrl + c;
    const n2 = s.totalCtrl + 2 * c;

    const p1 = a / n1;
    const p2 = b / n2;
    const logRr = Math.log(p1 / p2);
    const variance = Math.max(1e-6, (n1 - a) / (a * n1) + (n2 - b) / (b * n2));
    const se = Math.sqrt(variance);
    const wiFixed = 1 / variance;

    return {
      ...s,
      logRr,
      variance,
      se,
      wiFixed,
      rr: Math.exp(logRr),
      ciLow: Math.exp(logRr - 1.96 * se),
      ciHigh: Math.exp(logRr + 1.96 * se),
    };
  });

  const sumW = perStudy.reduce((acc, s) => acc + s.wiFixed, 0);
  const sumWY = perStudy.reduce((acc, s) => acc + s.wiFixed * s.logRr, 0);
  const fixedMean = sumWY / sumW;

  const cochranQ = perStudy.reduce(
    (acc, s) => acc + s.wiFixed * (s.logRr - fixedMean) ** 2,
    0,
  );
  const df = Math.max(0, perStudy.length - 1);
  const sumW2 = perStudy.reduce((acc, s) => acc + s.wiFixed * s.wiFixed, 0);
  const denomC = sumW - sumW2 / sumW;
  const tauSquared =
    df > 0 && denomC > 0 ? Math.max(0, (cochranQ - df) / denomC) : 0;
  const iSquared =
    df > 0 && cochranQ > 0 ? Math.max(0, Math.min(100, ((cochranQ - df) / cochranQ) * 100)) : 0;

  const randomWeights = perStudy.map((s) => 1 / (s.variance + tauSquared));
  const sumWR = randomWeights.reduce((acc, w) => acc + w, 0);
  const logPooled =
    perStudy.reduce((acc, s, idx) => acc + randomWeights[idx] * s.logRr, 0) /
    sumWR;
  const sePooled = Math.sqrt(1 / sumWR);
  const zScore = logPooled / sePooled;
  const pValue = twoSidedNormalP(zScore);

  const studies: ForestStudyComputed[] = perStudy.map((s, idx) => ({
    id: s.id,
    label: s.label,
    year: s.year,
    eventsTreat: s.eventsTreat,
    totalTreat: s.totalTreat,
    eventsCtrl: s.eventsCtrl,
    totalCtrl: s.totalCtrl,
    rr: s.rr,
    ciLow: s.ciLow,
    ciHigh: s.ciHigh,
    logRr: s.logRr,
    se: s.se,
    weightPct: (randomWeights[idx] / sumWR) * 100,
  }));

  return {
    studies,
    pooledRr: Math.exp(logPooled),
    pooledCiLow: Math.exp(logPooled - 1.96 * sePooled),
    pooledCiHigh: Math.exp(logPooled + 1.96 * sePooled),
    logPooled,
    sePooled,
    zScore,
    pValue,
    cochranQ,
    df,
    iSquared,
    tauSquared,
    totalParticipants: valid.reduce((acc, s) => acc + s.totalTreat + s.totalCtrl, 0),
  };
}

export interface AgreementStats {
  dualScreened: number;
  agreements: number;
  conflicts: number;
  percentAgreement: number;
  cohensKappa: number | null;
  interpretation: string;
}

/**
 * Computes Human vs AI Inter-Rater Agreement (Cohen's Kappa) across 3 classes: include / exclude / maybe.
 */
export function computeInterRaterAgreement(studies: StudyRecord[]): AgreementStats {
  const classes: ScreeningDecision[] = ["include", "exclude", "maybe"];
  const dual = studies.filter(
    (s) => s.humanDecision !== "unscreened" && s.aiDecision !== "unscreened",
  );
  if (dual.length === 0) {
    return {
      dualScreened: 0,
      agreements: 0,
      conflicts: 0,
      percentAgreement: 0,
      cohensKappa: null,
      interpretation: "Screen studies to compute κ",
    };
  }

  let agreements = 0;
  const hCounts: Record<string, number> = { include: 0, exclude: 0, maybe: 0 };
  const aCounts: Record<string, number> = { include: 0, exclude: 0, maybe: 0 };

  for (const s of dual) {
    if (s.humanDecision === s.aiDecision) agreements += 1;
    hCounts[s.humanDecision] = (hCounts[s.humanDecision] ?? 0) + 1;
    aCounts[s.aiDecision] = (aCounts[s.aiDecision] ?? 0) + 1;
  }

  const n = dual.length;
  const po = agreements / n;
  let pe = 0;
  for (const c of classes) {
    pe += (hCounts[c] / n) * (aCounts[c] / n);
  }
  const kappa = pe >= 0.9999 ? 1 : (po - pe) / (1 - pe);

  let interpretation = "Slight";
  if (kappa >= 0.81) interpretation = "Almost Perfect";
  else if (kappa >= 0.61) interpretation = "Substantial";
  else if (kappa >= 0.41) interpretation = "Moderate";
  else if (kappa >= 0.21) interpretation = "Fair";
  else if (kappa < 0) interpretation = "Poor";

  return {
    dualScreened: n,
    agreements,
    conflicts: n - agreements,
    percentAgreement: po * 100,
    cohensKappa: kappa,
    interpretation,
  };
}
