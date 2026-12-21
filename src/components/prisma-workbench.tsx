"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { library } from "@/lib/library";
import { ThemeProvider } from "@openuidev/intelligent-ui-library";
import { Renderer } from "@openuidev/react-lang";
import { SRMA_PRESETS, useSrmaStore } from "@/store/use-srma-store";
import { PrismaFlowView } from "@/components/openui/prisma-flow";
import { computeInterRaterAgreement } from "@/lib/meta-analysis";
import {
  downloadTextFile,
  exportPrismaAuditJson,
  exportStudiesBibtex,
  exportStudiesCsv,
  exportStudiesRis,
  parseReferenceFile,
} from "@/lib/exporters";
import type { WorkbenchStage } from "@/lib/srma-types";
import {
  Sparkles,
  FlaskConical,
  ListChecks,
  Table2,
  BarChart3,
  Sun,
  Moon,
  Code2,
  Download,
  Send,
  Database,
  Eye,
  EyeOff,
  RefreshCw,
  Layers,
  Upload,
} from "lucide-react";

interface CanvasView {
  id: string;
  label: string;
  prompt: string;
  program: string;
  mode: string;
  createdAt: number;
}

const INITIAL_STAGE_PROMPTS: Record<WorkbenchStage, (query: string) => string> = {
  protocol: (q) => `Open PICO protocol builder and search databases for: ${q}`,
  screening: (q) => `Search OpenAlex, PubMed, and ClinicalTrials.gov and screen studies for: ${q}`,
  extraction: () =>
    "Generate the dynamic data extraction matrix with KCCQ-CSS Change and Adverse Events columns plus Cochrane RoB 2 risk-of-bias matrix.",
  synthesis: () =>
    "Generate the DerSimonian-Laird random-effects meta-analysis forest plot and live PRISMA 2020 flow diagram.",
};

const QUICK_COMMANDS = [
  {
    label: "Conflict Adjudication",
    prompt: "Show dual-reviewer conflicts and Cohen's kappa adjudication queue",
  },
  {
    label: "Extract + Custom Columns",
    prompt: "Build data extraction matrix adding KCCQ-CSS, LVEF cutoff, and Adverse Events columns plus RoB 2",
  },
  {
    label: "Random-Effects Forest Plot",
    prompt: "Run random-effects meta-analysis forest plot and PRISMA 2020 flow",
  },
  {
    label: "Edit PICO Protocol",
    prompt: "Open PICO protocol and eligibility criteria builder",
  },
];

export default function PrismaWorkbench() {
  const [themeMode, setThemeMode] = useState<"light" | "dark">("dark");
  const [commandInput, setCommandInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [showCodeDrawer, setShowCodeDrawer] = useState(false);
  const [engineBadge, setEngineBadge] = useState<string>("OpenUI Lang Runtime");
  const [views, setViews] = useState<CanvasView[]>([]);
  const [activeViewId, setActiveViewId] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string>(SRMA_PRESETS[0].id);

  const activeStage = useSrmaStore((s) => s.activeStage);
  const setActiveStage = useSrmaStore((s) => s.setActiveStage);
  const protocol = useSrmaStore((s) => s.protocol);
  const studiesOrder = useSrmaStore((s) => s.studiesOrder);
  const studiesById = useSrmaStore((s) => s.studiesById);
  const sourceStats = useSrmaStore((s) => s.sourceStats);
  const blindMode = useSrmaStore((s) => s.blindMode);
  const setBlindMode = useSrmaStore((s) => s.setBlindMode);
  const extractionColumns = useSrmaStore((s) => s.extractionColumns);
  const applyPreset = useSrmaStore((s) => s.applyPreset);
  const lastSearchQuery = useSrmaStore((s) => s.lastSearchQuery);
  const ingestStudies = useSrmaStore((s) => s.ingestStudies);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const initializedRef = useRef(false);

  const allStudies = useMemo(
    () => studiesOrder.map((id) => studiesById[id]).filter(Boolean),
    [studiesOrder, studiesById],
  );
  const agreement = useMemo(() => computeInterRaterAgreement(allStudies), [allStudies]);

  const counts = useMemo(() => {
    let inc = 0;
    let exc = 0;
    let maybe = 0;
    for (const s of allStudies) {
      if (s.finalDecision === "include") inc += 1;
      else if (s.finalDecision === "exclude") exc += 1;
      else if (s.finalDecision === "maybe") maybe += 1;
    }
    return { inc, exc, maybe, total: allStudies.length };
  }, [allStudies]);

  const runOpenUiCommand = useCallback(
    async (prompt: string, label?: string, overrideQuery?: string) => {
      const cleanPrompt = prompt.trim();
      if (!cleanPrompt) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const viewId = `view-${Date.now()}`;
      const shortLabel = label || (cleanPrompt.length > 32 ? `${cleanPrompt.slice(0, 32)}…` : cleanPrompt);

      setViews((prev) => [
        ...prev.slice(-7),
        {
          id: viewId,
          label: shortLabel,
          prompt: cleanPrompt,
          program: "",
          mode: "streaming",
          createdAt: Date.now(),
        },
      ]);
      setActiveViewId(viewId);
      setIsStreaming(true);

      const st = useSrmaStore.getState();
      const studies = st.studiesOrder.map((id) => st.studiesById[id]).filter(Boolean);
      const ag = computeInterRaterAgreement(studies);

      try {
        const res = await fetch("/api/workbench", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            prompt: cleanPrompt,
            context: {
              protocolTitle: st.protocol.title,
              searchQuery: overrideQuery ?? st.lastSearchQuery,
              totalStudies: studies.length,
              includedCount: studies.filter((s) => s.finalDecision === "include").length,
              excludedCount: studies.filter((s) => s.finalDecision === "exclude").length,
              maybeCount: studies.filter((s) => s.finalDecision === "maybe").length,
              conflictCount: ag.conflicts,
              stage: st.activeStage,
            },
          }),
        });

        const modeHeader = res.headers.get("X-PrismaScreen-Mode") || "openui-runtime";
        setEngineBadge(
          modeHeader.startsWith("openui-gateway:")
            ? `OpenUI Gateway · ${modeHeader.replace("openui-gateway:", "")}`
            : "OpenUI Lang Runtime · Live DBs",
        );

        if (!res.ok || !res.body) {
          throw new Error(`Request failed (${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          accumulated += decoder.decode(value, { stream: true });
          const snapshot = accumulated;
          setViews((prev) =>
            prev.map((v) =>
              v.id === viewId ? { ...v, program: snapshot, mode: modeHeader } : v,
            ),
          );
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        console.error("[PrismaWorkbench] command failed:", err);
      } finally {
        setIsStreaming(false);
      }
    },
    [],
  );

  // Hydrate persisted store once and bootstrap the initial live screening view
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const maybePromise = useSrmaStore.persist.rehydrate();
    Promise.resolve(maybePromise).finally(() => {
      const q = useSrmaStore.getState().lastSearchQuery || SRMA_PRESETS[0].searchQuery;
      runOpenUiCommand(INITIAL_STAGE_PROMPTS.screening(q), "Screening Cockpit", q);
    });
  }, [runOpenUiCommand]);

  const handleStageSelect = (stage: WorkbenchStage, label: string) => {
    setActiveStage(stage);
    const q = useSrmaStore.getState().lastSearchQuery || SRMA_PRESETS[0].searchQuery;
    runOpenUiCommand(INITIAL_STAGE_PROMPTS[stage](q), label, q);
  };

  const handlePresetClick = (presetId: string) => {
    const preset = SRMA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(presetId);
    applyPreset(presetId);
    setActiveStage("screening");
    runOpenUiCommand(
      `Search OpenAlex, PubMed, and ClinicalTrials.gov and screen studies for: ${preset.searchQuery}`,
      preset.label,
      preset.searchQuery,
    );
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;
    const q = commandInput.trim();
    setCommandInput("");
    runOpenUiCommand(q);
  };

  const activeView = views.find((v) => v.id === activeViewId) ?? views[views.length - 1] ?? null;

  return (
    <ThemeProvider mode={themeMode}>
      <div className="ps-shell" data-theme={themeMode}>
        {/* Top Clinical Studio Bar */}
        <header className="ps-topbar">
          <div className="ps-brand">
            <div className="ps-brand-icon">
              <Layers size={18} />
            </div>
            <div>
              <div className="ps-brand-name">
                PrismaScreen <span className="ps-brand-tag">OpenUI SRMA</span>
              </div>
              <div className="ps-brand-sub">Burn the Chat • Systematic Review &amp; Meta-Analysis Workbench</div>
            </div>
          </div>

          <div className="ps-presets">
            {SRMA_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`ps-preset-btn ${activePresetId === p.id ? "is-active" : ""}`}
                onClick={() => handlePresetClick(p.id)}
              >
                <span className="ps-preset-badge">{p.badge}</span>
                {p.label}
              </button>
            ))}
          </div>

          <div className="ps-topbar-right">
            <span className="ps-engine-pill" title="Powered by @openuidev/react-lang Renderer & custom SRMA library">
              <Sparkles size={12} /> {engineBadge}
            </span>
            <button
              type="button"
              className={`ps-icon-btn ${showCodeDrawer ? "is-active" : ""}`}
              onClick={() => setShowCodeDrawer((s) => !s)}
              title="Inspect live OpenUI Lang source"
            >
              <Code2 size={16} />
            </button>
            <button
              type="button"
              className="ps-icon-btn"
              onClick={() => setThemeMode((m) => (m === "dark" ? "light" : "dark"))}
              title="Toggle Light/Dark theme"
            >
              {themeMode === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        {/* 4-Stage SRMA Workflow Stepper */}
        <nav className="ps-stepper" aria-label="SRMA workflow stages">
          {(
            [
              ["protocol", "1. PICO Protocol & Search", FlaskConical],
              ["screening", "2. Blinded Screening", ListChecks],
              ["extraction", "3. Extraction & RoB 2", Table2],
              ["synthesis", "4. Forest Plot & PRISMA", BarChart3],
            ] as const
          ).map(([stage, label, Icon]) => (
            <button
              key={stage}
              type="button"
              className={`ps-step-btn ${activeStage === stage ? "is-active" : ""}`}
              onClick={() => handleStageSelect(stage, label.replace(/^\d+\.\s*/, ""))}
            >
              <Icon size={15} />
              <span>{label}</span>
              {stage === "screening" && counts.total > 0 && (
                <span className="ps-step-count">{counts.total}</span>
              )}
              {stage === "extraction" && counts.inc > 0 && (
                <span className="ps-step-count ps-step-count-inc">{counts.inc}</span>
              )}
            </button>
          ))}

          <div className="ps-stepper-spacer" />

          <div className="ps-shortcuts-hint">
            <span>Shortcuts:</span> <kbd>I</kbd> Include <kbd>M</kbd> Maybe <kbd>E</kbd> Exclude{" "}
            <kbd>J/K</kbd> Nav <kbd>B</kbd> Blind
          </div>
        </nav>

        {/* Main Split-Screen Workbench: Adaptive OpenUI Canvas + Persistent Live PRISMA Rail */}
        <div className="ps-main-grid">
          <main className="ps-canvas-pane">
            {/* Non-Chat Generative Command Bar */}
            <form className="ps-command-bar" onSubmit={handleCommandSubmit}>
              <Sparkles size={16} className="ps-command-icon" />
              <input
                className="ps-command-input"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder="Generate an SRMA screen or search a new clinical topic (e.g. 'Screen SGLT2 inhibitors in CKD and show RoB 2')..."
              />
              <button type="submit" className="ps-btn ps-btn-primary ps-btn-sm" disabled={isStreaming}>
                {isStreaming ? <RefreshCw size={14} className="ps-spin" /> : <Send size={14} />}
                {isStreaming ? "Streaming UI..." : "Generate UI"}
              </button>
            </form>

            {/* Quick Action Chips & Generated Screen Tabs */}
            <div className="ps-canvas-subbar">
              <div className="ps-quick-chips">
                {QUICK_COMMANDS.map((cmd) => (
                  <button
                    key={cmd.label}
                    type="button"
                    className="ps-quick-chip"
                    onClick={() => runOpenUiCommand(cmd.prompt, cmd.label)}
                  >
                    + {cmd.label}
                  </button>
                ))}
              </div>

              {views.length > 1 && (
                <div className="ps-view-tabs">
                  {views.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      className={`ps-view-tab ${activeView?.id === v.id ? "is-active" : ""}`}
                      onClick={() => setActiveViewId(v.id)}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Optional OpenUI Lang Source Inspector (for judges!) */}
            {showCodeDrawer && activeView && (
              <div className="ps-code-drawer">
                <div className="ps-code-drawer-head">
                  <span>LIVE OPENUI LANG PROGRAM ({activeView.mode})</span>
                  <span>Rendered by @openuidev/react-lang &lt;Renderer /&gt;</span>
                </div>
                <pre>{activeView.program || "// Waiting for stream..."}</pre>
              </div>
            )}

            {/* OpenUI Generative Surface */}
            <div className="ps-openui-surface">
              {activeView?.program ? (
                <Renderer
                  response={activeView.program}
                  library={library}
                  isStreaming={isStreaming}
                  onAction={(event) => {
                    const msg =
                      (event as { humanFriendlyMessage?: string }).humanFriendlyMessage ||
                      (event as { params?: { message?: string } }).params?.message ||
                      "";
                    if (msg) {
                      if (/extract|rob/i.test(msg)) setActiveStage("extraction");
                      else if (/forest|meta|prisma/i.test(msg)) setActiveStage("synthesis");
                      else if (/search/i.test(msg)) setActiveStage("screening");
                      runOpenUiCommand(msg);
                    }
                  }}
                />
              ) : (
                <div className="ps-loading-box">Initializing PrismaScreen OpenUI Workbench...</div>
              )}
            </div>
          </main>

          {/* Persistent Live Right Rail — Synchronized with Every OpenUI Component */}
          <aside className="ps-rail">
            <PrismaFlowView compact title="Live PRISMA 2020 Counter" />

            {/* Dual-Reviewer Agreement & Blind Mode Card */}
            <div className="ps-card ps-rail-card">
              <div className="ps-rail-head">
                <span className="ps-eyebrow">DUAL-REVIEWER TELEMETRY</span>
                <button
                  type="button"
                  className={`ps-pill-btn ${blindMode ? "is-warn" : ""}`}
                  onClick={() => setBlindMode(!blindMode)}
                >
                  {blindMode ? <EyeOff size={12} /> : <Eye size={12} />}
                  {blindMode ? "Blinded" : "Unblinded"}
                </button>
              </div>
              <div className="ps-metric-grid">
                <div className="ps-metric-box">
                  <span className="ps-metric-label">Cohen&apos;s κ</span>
                  <strong>
                    {blindMode
                      ? "Hidden"
                      : agreement.cohensKappa !== null
                        ? agreement.cohensKappa.toFixed(2)
                        : "—"}
                  </strong>
                  <small>{blindMode ? "Unblind to inspect" : agreement.interpretation}</small>
                </div>
                <div className="ps-metric-box">
                  <span className="ps-metric-label">Conflicts</span>
                  <strong className={agreement.conflicts > 0 && !blindMode ? "ps-text-warn" : ""}>
                    {blindMode ? "Hidden" : agreement.conflicts}
                  </strong>
                  <small>{agreement.dualScreened} dual-screened</small>
                </div>
              </div>
            </div>

            {/* Live Database Provenance */}
            <div className="ps-card ps-rail-card">
              <div className="ps-rail-head">
                <span className="ps-eyebrow">DATABASE PROVENANCE</span>
                <Database size={13} className="ps-muted-icon" />
              </div>
              <div className="ps-prov-list">
                <div className="ps-prov-row">
                  <span>OpenAlex Scholarly Graph</span>
                  <strong>{sourceStats.openalex}</strong>
                </div>
                <div className="ps-prov-row">
                  <span>PubMed / MEDLINE</span>
                  <strong>{sourceStats.pubmed}</strong>
                </div>
                <div className="ps-prov-row">
                  <span>ClinicalTrials.gov v2</span>
                  <strong>{sourceStats.clinicaltrials}</strong>
                </div>
                {sourceStats.import > 0 && (
                  <div className="ps-prov-row">
                    <span>RIS / BibTeX Imports</span>
                    <strong>{sourceStats.import}</strong>
                  </div>
                )}
                <div className="ps-prov-row ps-prov-dedupe">
                  <span>DOI / Title Deduplicated</span>
                  <strong>−{sourceStats.duplicatesRemoved}</strong>
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".ris,.bib,.bibtex,.txt"
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  file.text().then((txt) => {
                    const parsed = parseReferenceFile(txt);
                    if (parsed.length > 0) {
                      ingestStudies(parsed, { import: parsed.length }, "merge");
                      useSrmaStore.getState().runHeuristicAiTriage();
                      setImportNotice(`Imported ${parsed.length} records from ${file.name}`);
                    } else {
                      setImportNotice(`No valid RIS/BibTeX entries found in ${file.name}`);
                    }
                  });
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                className="ps-btn ps-btn-ghost ps-btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={13} /> Import .RIS / .BibTeX File
              </button>
              {importNotice && <p className="ps-rail-footnote">{importNotice}</p>}
            </div>

            {/* Publication Audit Exports */}
            <div className="ps-card ps-rail-card">
              <div className="ps-rail-head">
                <span className="ps-eyebrow">AUDIT TRAIL &amp; CITATION EXPORT</span>
                <Download size={13} className="ps-muted-icon" />
              </div>
              <div className="ps-export-grid">
                <button
                  type="button"
                  className="ps-btn ps-btn-secondary ps-btn-sm"
                  onClick={() =>
                    downloadTextFile(
                      "prismascreen-all-studies.csv",
                      exportStudiesCsv(allStudies, extractionColumns),
                      "text/csv",
                    )
                  }
                >
                  Full CSV
                </button>
                <button
                  type="button"
                  className="ps-btn ps-btn-secondary ps-btn-sm"
                  onClick={() =>
                    downloadTextFile(
                      "prismascreen-included.ris",
                      exportStudiesRis(allStudies.filter((s) => s.finalDecision === "include")),
                    )
                  }
                >
                  Included RIS
                </button>
                <button
                  type="button"
                  className="ps-btn ps-btn-secondary ps-btn-sm"
                  onClick={() =>
                    downloadTextFile(
                      "prismascreen-included.bib",
                      exportStudiesBibtex(allStudies.filter((s) => s.finalDecision === "include")),
                    )
                  }
                >
                  BibTeX
                </button>
                <button
                  type="button"
                  className="ps-btn ps-btn-secondary ps-btn-sm"
                  onClick={() =>
                    downloadTextFile(
                      "prismascreen-prisma2020.json",
                      exportPrismaAuditJson(protocol, allStudies, sourceStats.duplicatesRemoved),
                      "application/json",
                    )
                  }
                >
                  PRISMA JSON
                </button>
              </div>
              <p className="ps-rail-footnote">
                Active Query: <code>{lastSearchQuery}</code>
              </p>
            </div>
          </aside>
        </div>
      </div>
    </ThemeProvider>
  );
}
