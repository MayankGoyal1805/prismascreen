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

function buildDeterministicOpenUiProgram(
  prompt: string,
  ctx: NonNullable<WorkbenchRequest["context"]>,
): string {
  const lower = prompt.toLowerCase();
  const title = escapeStr(ctx.protocolTitle || "Systematic Review & Meta-Analysis");
  const query = escapeStr(ctx.searchQuery || prompt);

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
      : `["Primary Effect", "Adverse Events"]`;

  if (/forest|meta-analysis|meta analysis|pooled|synthesi|effect size|heterogeneit/.test(lower)) {
    return `root = Col([forest, prisma], 6)
forest = ForestPlot("Figure 1. Random-Effects Meta-Analysis — ${title}")
prisma = PrismaFlow("Figure 2. PRISMA 2020 Flow Diagram — ${title}")`;
  }

  if (/rob|risk of bias|bias|quality|extract|matrix|table|column/.test(lower)) {
    return `root = Col([extract, rob], 6)
extract = ExtractionMatrix("Table 1. Structured Data Extraction — ${title}", ${extraColsExpr})
rob = RobMatrix("Table 2. Cochrane RoB 2 Quality Appraisal")`;
  }

  if (/conflict|disagree|kappa|blind/.test(lower)) {
    return `root = Col([deck], 4)
deck = ScreeningDeck("${query}", "Conflict Adjudication — ${title}", "conflicts")`;
  }

  if (/protocol|pico|criteria|setup|define|plan/.test(lower)) {
    return `root = Col([pico, deck], 6)
pico = PicoProtocolCard("${title}")
deck = ScreeningDeck("${query}", "${title}", "all")`;
  }

  const afterFor = prompt.match(/for:\s*(.+)$/i)?.[1]?.trim();
  const stripped = (afterFor || prompt)
    .replace(/^(search|find|screen|review|build|create|run|show)\s+/i, "")
    .trim();
  const searchTerm = escapeStr(stripped || ctx.searchQuery || prompt);

  return `root = Col([deck], 4)
deck = ScreeningDeck("${searchTerm}", "${title}", "all")`;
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
        `\n\nCURRENT WORKSPACE STATE:\n- Protocol: ${ctx.protocolTitle ?? "Untitled"}\n- Active Search Query: ${ctx.searchQuery ?? "none"}\n- Total Unique Studies: ${ctx.totalStudies ?? 0}\n- Included: ${ctx.includedCount ?? 0}, Excluded: ${ctx.excludedCount ?? 0}, Maybe: ${ctx.maybeCount ?? 0}, Conflicts: ${ctx.conflictCount ?? 0}\n- Respond ONLY with clean, concise OpenUI Lang statements starting with root = Col([...]). Do not emit redundant introductory banner cards.`;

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

    const program = buildDeterministicOpenUiProgram(prompt, ctx);
    const lines = program.split("\n");
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        for (let i = 0; i < lines.length; i++) {
          const chunk = (i === 0 ? "" : "\n") + lines[i];
          controller.enqueue(encoder.encode(chunk));
          await new Promise((r) => setTimeout(r, 35));
        }
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "X-PrismaScreen-Mode": "openui-lang-runtime",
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
