import { searchAllDatabases } from "@/lib/literature";
import type { StudySource } from "@/lib/srma-types";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      query?: string;
      sources?: StudySource[];
      limitPerSource?: number;
      yearFrom?: number;
      yearTo?: number;
    };

    const query = body.query?.trim();
    if (!query) {
      return NextResponse.json({ error: "query is required" }, { status: 400 });
    }

    const result = await searchAllDatabases({
      query,
      sources: body.sources ?? ["openalex", "pubmed", "clinicaltrials"],
      limitPerSource: Math.min(Math.max(body.limitPerSource ?? 8, 3), 15),
      yearFrom: body.yearFrom,
      yearTo: body.yearTo,
      signal: req.signal,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("[/api/literature] error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Literature search failed" },
      { status: 500 },
    );
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q")?.trim();
  if (!query) {
    return NextResponse.json({ error: "q parameter is required" }, { status: 400 });
  }
  const limit = Number(searchParams.get("limit") ?? "8");
  const result = await searchAllDatabases({
    query,
    limitPerSource: Number.isFinite(limit) ? limit : 8,
    signal: req.signal,
  });
  return NextResponse.json(result);
}
