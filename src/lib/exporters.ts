import { EMPTY_ROB2, type ExtractionColumn, type PicoProtocol, type StudyRecord } from "./srma-types";

function csvEscape(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportStudiesCsv(
  studies: StudyRecord[],
  columns: ExtractionColumn[],
): string {
  const baseHeaders = [
    "ID",
    "Source",
    "Title",
    "Authors",
    "Year",
    "Journal",
    "DOI",
    "PMID",
    "NCT_ID",
    "Citations",
    "Human_Decision",
    "AI_Decision",
    "AI_Confidence",
    "Final_Decision",
    "Exclusion_Reason",
    "RoB2_Overall",
  ];
  const extHeaders = columns.map((c) => `Ext_${c.key}`);
  const headerRow = [...baseHeaders, ...extHeaders].map(csvEscape).join(",");

  const rows = studies.map((s) => {
    const base = [
      s.id,
      s.source,
      s.title,
      s.authors.join("; "),
      s.year ?? "",
      s.journal,
      s.doi ?? "",
      s.pmid ?? "",
      s.nctId ?? "",
      s.citationCount,
      s.humanDecision,
      s.aiDecision,
      s.aiConfidence ?? "",
      s.finalDecision,
      s.exclusionReason ?? "",
      s.rob2.overall,
    ];
    const ext = columns.map((c) => s.extraction[c.key] ?? "");
    return [...base, ...ext].map(csvEscape).join(",");
  });

  return [headerRow, ...rows].join("\n");
}

export function exportStudiesRis(studies: StudyRecord[]): string {
  return studies
    .map((s) => {
      const lines = [
        "TY  - JOUR",
        `ID  - ${s.id}`,
        `TI  - ${s.title}`,
        ...s.authors.map((a) => `AU  - ${a}`),
        s.year ? `PY  - ${s.year}` : "",
        `JO  - ${s.journal}`,
        s.doi ? `DO  - ${s.doi}` : "",
        s.url ? `UR  - ${s.url}` : "",
        `AB  - ${s.abstract.replace(/\s+/g, " ")}`,
        `N1  - PrismaScreen Decision: ${s.finalDecision}${s.exclusionReason ? ` (${s.exclusionReason})` : ""}`,
        "ER  - ",
      ].filter(Boolean);
      return lines.join("\n");
    })
    .join("\n\n");
}

export function exportStudiesBibtex(studies: StudyRecord[]): string {
  return studies
    .map((s) => {
      const firstAuthor = (s.authors[0] || "study")
        .split(/\s+/)
        .pop()
        ?.replace(/[^a-zA-Z]/g, "")
        .toLowerCase() || "study";
      const key = `${firstAuthor}${s.year ?? "nd"}_${s.id.replace(/[^a-zA-Z0-9]/g, "").slice(-4)}`;
      return [
        `@article{${key},`,
        `  title = {${s.title}},`,
        `  author = {${s.authors.join(" and ")}},`,
        `  journal = {${s.journal}},`,
        s.year ? `  year = {${s.year}},` : "",
        s.doi ? `  doi = {${s.doi}},` : "",
        `  note = {PrismaScreen status: ${s.finalDecision}}`,
        `}`,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n");
}

export function exportPrismaAuditJson(
  protocol: PicoProtocol,
  studies: StudyRecord[],
  duplicatesRemoved: number,
): string {
  const included = studies.filter((s) => s.finalDecision === "include");
  const excluded = studies.filter((s) => s.finalDecision === "exclude");
  const maybe = studies.filter((s) => s.finalDecision === "maybe");
  const unscreened = studies.filter((s) => s.finalDecision === "unscreened");

  const exclusionReasons: Record<string, number> = {};
  for (const s of excluded) {
    const r = s.exclusionReason || "Unspecified";
    exclusionReasons[r] = (exclusionReasons[r] ?? 0) + 1;
  }

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      tool: "PrismaScreen SRMA Workbench",
      protocol,
      prisma2020: {
        recordsIdentified: studies.length + duplicatesRemoved,
        duplicatesRemoved,
        recordsScreened: studies.length - unscreened.length,
        recordsExcluded: excluded.length,
        studiesIncluded: included.length,
        studiesMaybe: maybe.length,
        exclusionReasons,
      },
      studies,
    },
    null,
    2,
  );
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain") {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Parses uploaded .ris or .bib reference files (from Rayyan, PubMed, EndNote, Zotero)
 * into normalized StudyRecord items ready for deduplication & screening.
 */
export function parseReferenceFile(content: string): StudyRecord[] {
  const trimmed = content.trim();
  if (!trimmed) return [];

  // RIS format detection
  if (/^TY\s{1,2}-/m.test(trimmed)) {
    const blocks = trimmed.split(/\nER\s{1,2}-[^\n]*/);
    return blocks
      .map((block, idx): StudyRecord | null => {
        const lines = block.split(/\r?\n/);
        let title = "";
        let abstract = "";
        let journal = "";
        let doi: string | undefined;
        let year: number | null = null;
        const authors: string[] = [];

        for (const line of lines) {
          const m = line.match(/^([A-Z0-9]{2})\s{1,2}-\s*(.*)$/);
          if (!m) continue;
          const [, tag, val] = m;
          const v = val.trim();
          if (tag === "TI" || tag === "T1") title = v;
          else if (tag === "AU" || tag === "A1") authors.push(v);
          else if (tag === "AB" || tag === "N2") abstract += (abstract ? " " : "") + v;
          else if (tag === "JO" || tag === "JF" || tag === "T2") journal = v;
          else if (tag === "DO") doi = v.replace(/^https?:\/\/doi\.org\//i, "").toLowerCase();
          else if (tag === "PY" || tag === "Y1") {
            const ym = v.match(/\d{4}/);
            if (ym) year = Number(ym[0]);
          }
        }
        if (!title) return null;
        return {
          id: `imp-ris-${Date.now()}-${idx}`,
          doi,
          url: doi ? `https://doi.org/${doi}` : undefined,
          source: "import",
          title,
          authors: authors.length ? authors : ["Imported Author"],
          year,
          journal: journal || "RIS Reference Import",
          abstract: abstract || "Imported via RIS file.",
          citationCount: 0,
          studyType: "Imported Reference",
          humanDecision: "unscreened",
          aiDecision: "unscreened",
          finalDecision: "unscreened",
          tags: ["ris-import"],
          rob2: { ...EMPTY_ROB2 },
          extraction: {},
        };
      })
      .filter((s): s is StudyRecord => Boolean(s));
  }

  // BibTeX format detection
  const entries = trimmed.split(/@\w+\s*\{/).slice(1);
  return entries
    .map((entry, idx): StudyRecord | null => {
      const getField = (name: string) => {
        const re = new RegExp(`${name}\\s*=\\s*[{\"]([^}\"]+)[}\"]`, "i");
        return entry.match(re)?.[1]?.trim() ?? "";
      };
      const title = getField("title");
      if (!title) return null;
      const authorRaw = getField("author");
      const authors = authorRaw ? authorRaw.split(/\s+and\s+/i).map((a) => a.trim()) : ["Imported Author"];
      const yearStr = getField("year").match(/\d{4}/)?.[0];
      const doi = getField("doi") || undefined;
      return {
        id: `imp-bib-${Date.now()}-${idx}`,
        doi,
        url: doi ? `https://doi.org/${doi}` : undefined,
        source: "import",
        title,
        authors,
        year: yearStr ? Number(yearStr) : null,
        journal: getField("journal") || getField("booktitle") || "BibTeX Import",
        abstract: getField("abstract") || "Imported via BibTeX file.",
        citationCount: 0,
        studyType: "Imported Reference",
        humanDecision: "unscreened",
        aiDecision: "unscreened",
        finalDecision: "unscreened",
        tags: ["bibtex-import"],
        rob2: { ...EMPTY_ROB2 },
        extraction: {},
      };
    })
    .filter((s): s is StudyRecord => Boolean(s));
}
