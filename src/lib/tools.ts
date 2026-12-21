import { searchAllDatabases } from "@/lib/literature";
import { tool } from "ai";
import { z } from "zod";

export const appTools = {
  search_literature: tool({
    description:
      "Search real peer-reviewed literature across OpenAlex, PubMed E-Utilities, and ClinicalTrials.gov with automatic DOI/title deduplication. Returns compact study metadata and counts for systematic review planning.",
    inputSchema: z.object({
      query: z.string().trim().min(2).describe("Biomedical or scientific search query"),
      limitPerSource: z
        .number()
        .int()
        .min(3)
        .max(12)
        .optional()
        .describe("Records to fetch per database (default 6)"),
      yearFrom: z.number().int().optional().describe("Earliest publication year"),
      yearTo: z.number().int().optional().describe("Latest publication year"),
    }),
    execute: async ({ query, limitPerSource, yearFrom, yearTo }, { abortSignal }) => {
      const res = await searchAllDatabases({
        query,
        limitPerSource: limitPerSource ?? 6,
        yearFrom,
        yearTo,
        signal: abortSignal,
      });
      // Trim output so LLM context stays fast and clean
      return {
        query,
        countsBySource: res.countsBySource,
        duplicatesRemoved: res.duplicatesRemoved,
        uniqueCount: res.studies.length,
        topStudies: res.studies.slice(0, 10).map((s) => ({
          id: s.id,
          source: s.source,
          title: s.title,
          year: s.year,
          journal: s.journal,
          doi: s.doi,
          pmid: s.pmid,
          nctId: s.nctId,
          abstractSnippet: s.abstract.slice(0, 280),
        })),
      };
    },
  }),
} as const;

export const appToolNames = new Set(Object.keys(appTools));
