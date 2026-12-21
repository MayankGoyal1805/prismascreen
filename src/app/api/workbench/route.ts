import librarySpec from "@/generated/spec.json";
import { createOpenAI } from "@ai-sdk/openai";
import { generateSystemPrompt } from "@openuidev/lang-core";
import { stepCountIs, streamText } from "ai";
import { resolveRequestedModel } from "@/lib/models";
import { appTools } from "@/lib/tools";

const { promptOptions, ...library } = librarySpec;

export const runtime = "nodejs";

interface WorkbenchRequest {
  prompt: string;
  model?: string;
  context?: {
    protocolTitle?: string;
    searchQuery?: string;
    totalStudies?: number;
    includedCount?: number;
    excludedCount?: number;
    maybeCount?: number;
    conflictCount?: number;
    stage?: string;
  };
}

function escapeStr(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ");
}

/**
 * Generates a valid, high-craft OpenUI Lang program tailored to the user's SRMA command.
 * Used as a seamless local fallback when THESYS_API_KEY is not configured, while still
 * running through the exact same @openuidev/react-lang Renderer + custom SRMA library.
 */
function buildDeterministicOpenUiProgram(
  prompt: string,
  ctx: NonNullable<WorkbenchRequest["context"]>,
): string {
  const lower = prompt.toLowerCase();
  const title = escapeStr(ctx.protocolTitle || "Systematic Review & Meta-Analysis");
  const query = escapeStr(ctx.searchQuery || prompt);
  const included = ctx.includedCount ?? 0;
  const total = ctx.totalStudies ?? 0;
  const conflicts = ctx.conflictCount ?? 0;

  // Detect custom column requests like "add column for X"
  const customCols: string[] = [];
  if (/kccq|lvef|fev1|adverse|dosage|biomarker|mortality|safety|subgroup/.test(lower)) {
    if (lower.includes("kccq")) customCols.push("KCCQ-CSS Change");
    if (lower.includes("lvef")) customCols.push("LVEF Threshold");
    if (lower.includes("fev1")) customCols.push("FEV1 Change");
    if (lower.includes("adverse") || lower.includes("safety")) customCols.push("Adverse Events");
    if (lower.includes("dosage") || lower.includes("dose")) customCols.push("Dose & Regimen");
    if (lower.includes("mortality")) customCols.push("All-Cause Mortality");
  }
  const extraColsExpr =
    customCols.length > 0
      ? `[${customCols.map((c) => `"${escapeStr(c)}"`).join(", ")}]`
      : `["Key Effect Size", "Adverse Events"]`;

  if (/forest|meta-analysis|meta analysis|pooled|synthesi|effect size|heterogeneit/.test(lower)) {
    return `root = Col([banner, forest, prisma], 4)
banner = Card([bannerHead, bannerBody], "outline", 2, 4)
bannerHead = Row([Title("Quantitative Evidence Synthesis", "md"), Badge("DerSimonian–Laird RE", "info")], 3, "center", "between", true)
bannerBody = Text("Interactive random-effects meta-analysis paired with your live PRISMA 2020 funnel. Edit any 2×2 event count below to watch the pooled Risk Ratio diamond, I², and p-value recompute instantaneously.", "sm", "muted")
forest = ForestPlot("Random-Effects Forest Plot — ${title}")
prisma = PrismaFlow("PRISMA 2020 Flow Diagram — ${title}")`;
  }

  if (/rob|risk of bias|bias|quality|extract|matrix|table|column/.test(lower)) {
    return `root = Col([banner, extract, rob], 4)
banner = Card([bannerHead, bannerBody], "outline", 2, 4)
bannerHead = Row([Title("Data Extraction & Cochrane RoB 2 Appraisal", "md"), Badge("${included || total} Studies Ready", "success")], 3, "center", "between", true)
bannerBody = Text("Custom extraction schema dynamically expanded for this review alongside the 5-domain Cochrane RoB 2 traffic-light matrix. Click any traffic light to update domain bias judgments or export to CSV, RIS, BibTeX, and PRISMA JSON.", "sm", "muted")
extract = ExtractionMatrix("Structured Evidence Table — ${title}", ${extraColsExpr})
rob = RobMatrix("Cochrane RoB 2 Traffic-Light Matrix")`;
  }

  if (/conflict|disagree|kappa|blind/.test(lower)) {
    return `root = Col([banner, deck, prisma], 4)
banner = Card([bannerHead, bannerBody], "outline", 2, 4)
bannerHead = Row([Title("Dual-Reviewer Conflict Adjudication", "md"), Badge("${conflicts} Conflicts", "warning")], 3, "center", "between", true)
bannerBody = Text("Showing studies where Human and AI co-reviewer decisions diverge. Inspect PICO-highlighted abstracts, resolve conflicts with I / M / E keys, and watch Cohen's κ and PRISMA counts update in real time.", "sm", "muted")
deck = ScreeningDeck("${query}", "Conflict Resolution Queue", "conflicts")
prisma = PrismaFlow("Live PRISMA 2020 Audit Trail")`;
  }

  if (/protocol|pico|criteria|setup|define|plan/.test(lower)) {
    return `root = Col([banner, pico, deck], 4)
banner = Card([bannerHead, bannerBody], "outline", 2, 4)
bannerHead = Row([Title("PRISMA-P Protocol & Multi-Database Search", "md"), Badge("OpenAlex · PubMed · CT.gov", "info")], 3, "center", "between", true)
bannerBody = Text("Refine your PICO elements and green/red abstract highlight terms below. Any keyword edit immediately updates the live abstract highlighter in your screening cockpit.", "sm", "muted")
pico = PicoProtocolCard("${title}")
deck = ScreeningDeck("${query}", "Live Literature Screening Queue", "all")`;
  }

  // Default: Search & Screen real literature for any topic the user typed!
  const afterFor = prompt.match(/for:\s*(.+)$/i)?.[1]?.trim();
  const stripped = (afterFor || prompt)
    .replace(/^(search|find|screen|review|build|create|run|show)\s+/i, "")
    .trim();
  const searchTerm = escapeStr(stripped || ctx.searchQuery || prompt);

  return `root = Col([banner, deck, prisma], 4)
banner = Card([bannerHead, bannerBody], "outline", 2, 4)
bannerHead = Row([Title("Live Multi-Database Screening Cockpit", "md"), Badge("OpenAlex + PubMed + ClinicalTrials.gov", "success")], 3, "center", "between", true)
bannerBody = Text("Querying peer-reviewed databases and clinical trial registries with automatic DOI & title deduplication. Use keyboard shortcuts I (Include), M (Maybe), E (Exclude), Z (Undo), B (Blind Mode) — watch the PRISMA 2020 flow update on every vote.", "sm", "muted")
deck = ScreeningDeck("${searchTerm}", "${title}", "all")
prisma = PrismaFlow("Live PRISMA 2020 Flow Diagram")`;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as WorkbenchRequest;
    const prompt = body.prompt?.trim();
    if (!prompt) {
      return Response.json({ error: "prompt is required" }, { status: 400 });
    }

    const ctx = body.context ?? {};
    const apiKey = process.env.THESYS_API_KEY?.trim();

    if (apiKey) {
      const model = resolveRequestedModel(body.model) ?? "google/gemini-4-hydrogen-free";
      const openai = createOpenAI({ baseURL: "https://api.thesys.dev/v1", apiKey });
      const system =
        generateSystemPrompt({ cloud: true, library, promptOptions }) +
        `\n\nCURRENT WORKSPACE STATE:\n- Protocol: ${ctx.protocolTitle ?? "Untitled"}\n- Active Search Query: ${ctx.searchQuery ?? "none"}\n- Total Unique Studies: ${ctx.totalStudies ?? 0}\n- Included: ${ctx.includedCount ?? 0}, Excluded: ${ctx.excludedCount ?? 0}, Maybe: ${ctx.maybeCount ?? 0}, Conflicts: ${ctx.conflictCount ?? 0}\n- Respond ONLY with valid OpenUI Lang statements starting with root = Col([...]). Do not wrap in markdown fences.`;

      const result = streamText({
        model: openai.chat(model),
        system,
        prompt,
        tools: appTools,
        stopWhen: stepCountIs(10),
        maxRetries: 0,
        abortSignal: req.signal,
      });

      return new Response(result.textStream, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "X-PrismaScreen-Mode": `openui-gateway:${model}`,
        },
      });
    }

    // Stream deterministic real-data OpenUI Lang program progressively so OpenUI Renderer streams smoothly
    const program = buildDeterministicOpenUiProgram(prompt, ctx);
    const lines = program.split("\n");
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        for (let i = 0; i < lines.length; i++) {
          const chunk = (i === 0 ? "" : "\n") + lines[i];
          controller.enqueue(encoder.encode(chunk));
          await new Promise((r) => setTimeout(r, 45));
        }
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-PrismaScreen-Mode": "local-openui-engine",
      },
    });
  } catch (error) {
    console.error("[/api/workbench] error:", error);
    return Response.json(
      { error: error instanceof Error ? error.message : "Workbench generation failed" },
      { status: 500 },
    );
  }
}
