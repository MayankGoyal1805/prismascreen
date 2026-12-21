import { EMPTY_ROB2, type StudyRecord, type StudySource } from "./srma-types";

interface OpenAlexWork {
  id: string;
  doi?: string | null;
  title?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  cited_by_count?: number;
  type?: string;
  open_access?: { oa_url?: string | null };
  primary_location?: {
    landing_page_url?: string | null;
    source?: { display_name?: string | null } | null;
  } | null;
  authorships?: Array<{ author?: { display_name?: string | null } | null }>;
  abstract_inverted_index?: Record<string, number[]> | null;
  concepts?: Array<{ display_name?: string; score?: number }>;
}

function reconstructAbstract(index?: Record<string, number[]> | null): string {
  if (!index) return "";
  const pairs: Array<[number, string]> = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const pos of positions) {
      pairs.push([pos, word]);
    }
  }
  pairs.sort((a, b) => a[0] - b[0]);
  return pairs.map((p) => p[1]).join(" ").trim();
}

function normalizeDoi(doi?: string | null): string | undefined {
  if (!doi) return undefined;
  return doi
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .trim()
    .toLowerCase();
}

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function searchOpenAlex(
  query: string,
  limit = 12,
  yearFrom?: number,
  yearTo?: number,
  signal?: AbortSignal,
): Promise<StudyRecord[]> {
  const params = new URLSearchParams({
    search: query,
    "per-page": String(Math.min(Math.max(limit, 3), 25)),
    sort: "relevance_score:desc",
    select:
      "id,doi,title,display_name,publication_year,cited_by_count,type,open_access,primary_location,authorships,abstract_inverted_index,concepts",
  });

  const filters: string[] = ["has_abstract:true"];
  if (yearFrom) filters.push(`from_publication_date:${yearFrom}-01-01`);
  if (yearTo) filters.push(`to_publication_date:${yearTo}-12-31`);
  params.set("filter", filters.join(","));

  const res = await fetch(`https://api.openalex.org/works?${params.toString()}`, {
    headers: { "User-Agent": "PrismaScreen/1.0 (mailto:research@prismascreen.dev)" },
    signal,
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: OpenAlexWork[] };
  const works = data.results ?? [];

  return works
    .map((w): StudyRecord => {
      const doi = normalizeDoi(w.doi);
      const title = (w.title || w.display_name || "Untitled Study").replace(/<[^>]+>/g, "").trim();
      const abstract = reconstructAbstract(w.abstract_inverted_index);
      const authors = (w.authorships ?? [])
        .map((a) => a.author?.display_name)
        .filter((n): n is string => Boolean(n))
        .slice(0, 6);
      const shortId = w.id.split("/").pop() || Math.random().toString(36).slice(2, 10);
      return {
        id: `oa-${shortId}`,
        doi,
        url: doi ? `https://doi.org/${doi}` : w.primary_location?.landing_page_url || w.id,
        openAccessUrl: w.open_access?.oa_url || undefined,
        source: "openalex",
        title,
        authors: authors.length ? authors : ["Unknown Author"],
        year: w.publication_year ?? null,
        journal: w.primary_location?.source?.display_name || "Indexed Journal",
        abstract: abstract || "No abstract indexed in OpenAlex.",
        citationCount: w.cited_by_count ?? 0,
        studyType: w.type || "article",
        concepts: (w.concepts ?? [])
          .filter((c) => (c.score ?? 0) > 0.35 && c.display_name)
          .slice(0, 5)
          .map((c) => c.display_name as string),
        humanDecision: "unscreened",
        aiDecision: "unscreened",
        finalDecision: "unscreened",
        tags: [],
        rob2: { ...EMPTY_ROB2 },
        extraction: {},
      };
    })
    .filter((s) => s.title.length > 4);
}

function extractXmlTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(re);
  return m ? m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
}

function extractAllXmlTags(block: string, tag: string): string[] {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi");
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(block)) !== null) {
    const cleaned = m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (cleaned) out.push(cleaned);
  }
  return out;
}

export async function searchPubMed(
  query: string,
  limit = 10,
  yearFrom?: number,
  yearTo?: number,
  signal?: AbortSignal,
): Promise<StudyRecord[]> {
  let term = query;
  if (yearFrom || yearTo) {
    term += ` AND (${yearFrom ?? 1990}:${yearTo ?? 2026}[dp])`;
  }
  const searchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(
    term,
  )}&retmax=${Math.min(Math.max(limit, 3), 20)}&sort=relevance&retmode=json`;

  const searchRes = await fetch(searchUrl, { signal });
  if (!searchRes.ok) return [];
  const searchJson = (await searchRes.json()) as {
    esearchresult?: { idlist?: string[] };
  };
  const ids = searchJson.esearchresult?.idlist ?? [];
  if (ids.length === 0) return [];

  const fetchUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${ids.join(
    ",",
  )}&retmode=xml`;
  const fetchRes = await fetch(fetchUrl, { signal });
  if (!fetchRes.ok) return [];
  const xml = await fetchRes.text();

  const articleBlocks = xml.split(/<PubmedArticle[\s>]/i).slice(1);
  return articleBlocks
    .map((block): StudyRecord | null => {
      const pmid = extractXmlTag(block, "PMID");
      const title = extractXmlTag(block, "ArticleTitle");
      if (!pmid || !title) return null;

      const abstractParts = extractAllXmlTags(block, "AbstractText");
      const abstract = abstractParts.join(" ").trim() || "No abstract available on PubMed.";
      const journal =
        extractXmlTag(block, "Title") || extractXmlTag(block, "ISOAbbreviation") || "PubMed";
      const yearStr =
        extractXmlTag(block, "Year") || extractXmlTag(block, "MedlineDate").slice(0, 4);
      const year = /^\d{4}$/.test(yearStr) ? Number(yearStr) : null;

      const doiMatch = block.match(/<ArticleId IdType="doi">([^<]+)<\/ArticleId>/i);
      const doi = normalizeDoi(doiMatch?.[1]);

      const authorMatches = [...block.matchAll(/<Author[^>]*>([\s\S]*?)<\/Author>/gi)];
      const authors = authorMatches
        .slice(0, 6)
        .map((m) => {
          const last = extractXmlTag(m[1], "LastName");
          const fore = extractXmlTag(m[1], "ForeName") || extractXmlTag(m[1], "Initials");
          return [fore, last].filter(Boolean).join(" ").trim();
        })
        .filter(Boolean);

      const pubTypes = extractAllXmlTags(block, "PublicationType");
      const studyType =
        pubTypes.find((t) => /randomized|clinical trial|meta-analysis|systematic review|cohort/i.test(t)) ||
        pubTypes[0] ||
        "Journal Article";

      return {
        id: `pm-${pmid}`,
        pmid,
        doi,
        url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
        source: "pubmed",
        title,
        authors: authors.length ? authors : ["PubMed Author"],
        year,
        journal,
        abstract,
        citationCount: 0,
        studyType,
        concepts: pubTypes.slice(0, 4),
        humanDecision: "unscreened",
        aiDecision: "unscreened",
        finalDecision: "unscreened",
        tags: [],
        rob2: { ...EMPTY_ROB2 },
        extraction: {},
      };
    })
    .filter((s): s is StudyRecord => Boolean(s));
}

interface ClinicalTrialsStudy {
  protocolSection?: {
    identificationModule?: { nctId?: string; briefTitle?: string; officialTitle?: string };
    statusModule?: { overallStatus?: string; startDateStruct?: { date?: string } };
    designModule?: {
      studyType?: string;
      phases?: string[];
      enrollmentInfo?: { count?: number };
    };
    descriptionModule?: { briefSummary?: string };
    conditionsModule?: { conditions?: string[] };
    sponsorCollaboratorsModule?: { leadSponsor?: { name?: string } };
    outcomesModule?: {
      primaryOutcomes?: Array<{ measure?: string }>;
    };
  };
}

export async function searchClinicalTrials(
  query: string,
  limit = 6,
  signal?: AbortSignal,
): Promise<StudyRecord[]> {
  const params = new URLSearchParams({
    "query.term": query,
    pageSize: String(Math.min(Math.max(limit, 2), 12)),
    format: "json",
  });
  const res = await fetch(`https://clinicaltrials.gov/api/v2/studies?${params.toString()}`, {
    signal,
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { studies?: ClinicalTrialsStudy[] };

  return (data.studies ?? [])
    .map((st): StudyRecord | null => {
      const p = st.protocolSection;
      const nctId = p?.identificationModule?.nctId;
      const title = p?.identificationModule?.briefTitle || p?.identificationModule?.officialTitle;
      if (!nctId || !title) return null;

      const startYearStr = p?.statusModule?.startDateStruct?.date?.slice(0, 4) ?? "";
      const year = /^\d{4}$/.test(startYearStr) ? Number(startYearStr) : null;
      const enrollment = p?.designModule?.enrollmentInfo?.count;
      const phases = p?.designModule?.phases?.join(", ");
      const primaryOutcome = p?.outcomesModule?.primaryOutcomes?.[0]?.measure;
      const summary = p?.descriptionModule?.briefSummary || "";
      const status = p?.statusModule?.overallStatus || "REGISTERED";

      const abstract = [
        summary,
        primaryOutcome ? `Primary Outcome: ${primaryOutcome}.` : "",
        enrollment ? `Target/Actual Enrollment: N=${enrollment}.` : "",
        `Trial Status: ${status}${phases ? ` (${phases})` : ""}.`,
      ]
        .filter(Boolean)
        .join(" ");

      return {
        id: `ct-${nctId}`,
        nctId,
        url: `https://clinicaltrials.gov/study/${nctId}`,
        source: "clinicaltrials",
        title,
        authors: [p?.sponsorCollaboratorsModule?.leadSponsor?.name || "ClinicalTrials.gov Sponsor"],
        year,
        journal: `ClinicalTrials.gov (${nctId})`,
        abstract,
        citationCount: 0,
        studyType: p?.designModule?.studyType || "Interventional Trial",
        concepts: (p?.conditionsModule?.conditions ?? []).slice(0, 4),
        humanDecision: "unscreened",
        aiDecision: "unscreened",
        finalDecision: "unscreened",
        tags: [status.toLowerCase()],
        rob2: { ...EMPTY_ROB2 },
        extraction: enrollment ? { sampleSize: `N=${enrollment}` } : {},
      };
    })
    .filter((s): s is StudyRecord => Boolean(s));
}

export interface MultiSourceSearchResult {
  studies: StudyRecord[];
  countsBySource: Record<StudySource, number>;
  duplicatesRemoved: number;
  totalRaw: number;
}

export async function searchAllDatabases(options: {
  query: string;
  sources?: StudySource[];
  limitPerSource?: number;
  yearFrom?: number;
  yearTo?: number;
  signal?: AbortSignal;
}): Promise<MultiSourceSearchResult> {
  const {
    query,
    sources = ["openalex", "pubmed", "clinicaltrials"],
    limitPerSource = 8,
    yearFrom,
    yearTo,
    signal,
  } = options;

  const tasks: Array<Promise<{ source: StudySource; items: StudyRecord[] }>> = [];
  if (sources.includes("openalex")) {
    tasks.push(
      searchOpenAlex(query, limitPerSource, yearFrom, yearTo, signal)
        .then((items) => ({ source: "openalex" as const, items }))
        .catch(() => ({ source: "openalex" as const, items: [] })),
    );
  }
  if (sources.includes("pubmed")) {
    tasks.push(
      searchPubMed(query, limitPerSource, yearFrom, yearTo, signal)
        .then((items) => ({ source: "pubmed" as const, items }))
        .catch(() => ({ source: "pubmed" as const, items: [] })),
    );
  }
  if (sources.includes("clinicaltrials")) {
    tasks.push(
      searchClinicalTrials(query, Math.max(4, Math.floor(limitPerSource * 0.6)), signal)
        .then((items) => ({ source: "clinicaltrials" as const, items }))
        .catch(() => ({ source: "clinicaltrials" as const, items: [] })),
    );
  }

  const settled = await Promise.all(tasks);
  const countsBySource: Record<StudySource, number> = {
    openalex: 0,
    pubmed: 0,
    clinicaltrials: 0,
    import: 0,
  };

  const raw: StudyRecord[] = [];
  for (const res of settled) {
    countsBySource[res.source] = res.items.length;
    raw.push(...res.items);
  }

  const seenDoi = new Set<string>();
  const seenTitle = new Set<string>();
  const deduped: StudyRecord[] = [];
  let duplicatesRemoved = 0;

  for (const study of raw) {
    const doiKey = study.doi ? normalizeDoi(study.doi) : undefined;
    const titleKey = normalizeTitle(study.title);
    if ((doiKey && seenDoi.has(doiKey)) || (titleKey && seenTitle.has(titleKey))) {
      duplicatesRemoved += 1;
      continue;
    }
    if (doiKey) seenDoi.add(doiKey);
    if (titleKey) seenTitle.add(titleKey);
    deduped.push(study);
  }

  return {
    studies: deduped,
    countsBySource,
    duplicatesRemoved,
    totalRaw: raw.length,
  };
}
