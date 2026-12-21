"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { library } from "@/lib/library";
import { ThemeProvider } from "@openuidev/intelligent-ui-library";
import { Renderer } from "@openuidev/react-lang";
import { SRMA_PRESETS, useSrmaStore } from "@/store/use-srma-store";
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
import { Code2, Command, Moon, Sun, Upload } from "lucide-react";

interface CanvasView {
  id: string;
  label: string;
  prompt: string;
  program: string;
  mode: string;
}

const STAGE_PROMPTS: Record<WorkbenchStage, (query: string) => string> = {
  protocol: (q) => `Open PICO protocol builder for: ${q}`,
  screening: (q) => `Search and screen studies for: ${q}`,
  extraction: () =>
    "Generate structured extraction matrix adding KCCQ-CSS and Adverse Events columns plus Cochrane RoB 2.",
  synthesis: () =>
    "Generate DerSimonian-Laird random-effects forest plot and PRISMA 2020 flow diagram.",
};

export default function PrismaWorkbench() {
  const [themeMode, setThemeMode] = useState<"light" | "dark">("light");
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandInput, setCommandInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [showCodeDrawer, setShowCodeDrawer] = useState(false);
  const [activeView, setActiveView] = useState<CanvasView | null>(null);
  const [activePresetId, setActivePresetId] = useState<string>(SRMA_PRESETS[0].id);
  const [importNotice, setImportNotice] = useState<string | null>(null);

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
  const ingestStudies = useSrmaStore((s) => s.ingestStudies);

  const abortRef = useRef<AbortController | null>(null);
  const initializedRef = useRef(false);
  const commandInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const allStudies = useMemo(
    () => studiesOrder.map((id) => studiesById[id]).filter(Boolean),
    [studiesOrder, studiesById],
  );
  const agreement = useMemo(() => computeInterRaterAgreement(allStudies), [allStudies]);

  const prisma = useMemo(() => {
    const dbCount = sourceStats.openalex + sourceStats.pubmed;
    const regCount = sourceStats.clinicaltrials + sourceStats.import;
    const totalIdentified = dbCount + regCount || allStudies.length + sourceStats.duplicatesRemoved;
    let inc = 0;
    let exc = 0;
    let maybe = 0;
    const reasons: Record<string, number> = {};
    for (const s of allStudies) {
      if (s.finalDecision === "include") inc += 1;
      else if (s.finalDecision === "exclude") {
        exc += 1;
        const r = s.exclusionReason || "Eligibility criteria";
        reasons[r] = (reasons[r] ?? 0) + 1;
      } else if (s.finalDecision === "maybe") maybe += 1;
    }
    const screened = inc + exc + maybe;
    const topReasons = Object.entries(reasons)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    const robAssessed = allStudies.filter(
      (s) => s.finalDecision === "include" && s.rob2.overall !== "unassessed",
    ).length;
    return {
      dbCount,
      regCount,
      totalIdentified,
      dupes: sourceStats.duplicatesRemoved,
      unique: allStudies.length,
      screened,
      remaining: allStudies.length - screened,
      inc,
      exc,
      maybe,
      topReasons,
      robAssessed,
    };
  }, [allStudies, sourceStats]);

  const runOpenUiCommand = useCallback(
    async (prompt: string, label?: string, overrideQuery?: string) => {
      const cleanPrompt = prompt.trim();
      if (!cleanPrompt) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const viewId = `view-${Date.now()}`;
      setActiveView({
        id: viewId,
        label: label || cleanPrompt.slice(0, 36),
        prompt: cleanPrompt,
        program: "",
        mode: "streaming",
      });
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

        const modeHeader = res.headers.get("X-PrismaScreen-Mode") || "openui-lang-runtime";
        if (!res.ok || !res.body) throw new Error(`Request failed (${res.status})`);

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          accumulated += decoder.decode(value, { stream: true });
          const snapshot = accumulated;
          setActiveView((prev) =>
            prev && prev.id === viewId
              ? { ...prev, program: snapshot, mode: modeHeader }
              : prev,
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

  // Hydrate persisted store once and bootstrap initial screening view
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const maybePromise = useSrmaStore.persist.rehydrate();
    Promise.resolve(maybePromise).finally(() => {
      const q = useSrmaStore.getState().lastSearchQuery || SRMA_PRESETS[0].searchQuery;
      runOpenUiCommand(STAGE_PROMPTS.screening(q), "Screening", q);
    });
  }, [runOpenUiCommand]);

  // Global Cmd/Ctrl+K toggle for OpenUI generative command line
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((open) => {
          const next = !open;
          if (next) setTimeout(() => commandInputRef.current?.focus(), 20);
          return next;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleStageSelect = (stage: WorkbenchStage, label: string) => {
    setActiveStage(stage);
    const q = useSrmaStore.getState().lastSearchQuery || SRMA_PRESETS[0].searchQuery;
    runOpenUiCommand(STAGE_PROMPTS[stage](q), label, q);
  };

  const handlePresetChange = (presetId: string) => {
    const preset = SRMA_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(presetId);
    applyPreset(presetId);
    setActiveStage("screening");
    runOpenUiCommand(
      `Search and screen studies for: ${preset.searchQuery}`,
      preset.label,
      preset.searchQuery,
    );
  };

  const handleCommandSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;
    const q = commandInput.trim();
    setCommandInput("");
    setCommandOpen(false);
    runOpenUiCommand(q);
  };

  return (
    <ThemeProvider mode={themeMode}>
      <div className="lx-page" data-theme={themeMode}>
        {/* Single 52px Scholarly Journal Masthead */}
        <header className="lx-masthead">
          <div className="lx-masthead-inner">
            <div className="lx-brand-group">
              <span className="lx-wordmark">PrismaScreen</span>
              <span className="lx-sep" aria-hidden="true">/</span>
              <select
                aria-label="Select systematic review protocol"
                className="lx-review-select"
                value={activePresetId}
                onChange={(e) => handlePresetChange(e.target.value)}
              >
                {SRMA_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.badge})
                  </option>
                ))}
              </select>
            </div>

            <nav className="lx-nav" aria-label="Systematic review sections">
              {(
                [
                  ["protocol", "I. Protocol"],
                  ["screening", `II. Screening (${prisma.unique})`],
                  ["extraction", `III. Extraction & RoB (${prisma.inc})`],
                  ["synthesis", "IV. Synthesis"],
                ] as const
              ).map(([stage, label]) => (
                <button
                  key={stage}
                  type="button"
                  className={`lx-nav-link ${activeStage === stage ? "is-active" : ""}`}
                  onClick={() => handleStageSelect(stage, label)}
                >
                  {label}
                </button>
              ))}
            </nav>

            <div className="lx-masthead-actions">
              <button
                type="button"
                className={`lx-util-btn ${commandOpen ? "is-active" : ""}`}
                onClick={() => {
                  setCommandOpen((o) => {
                    const next = !o;
                    if (next) setTimeout(() => commandInputRef.current?.focus(), 20);
                    return next;
                  });
                }}
                title="Open OpenUI generative command bar (Ctrl/Cmd+K)"
              >
                <Command size={13} />
                <span>Command</span>
                <kbd>⌘K</kbd>
              </button>
              <button
                type="button"
                className={`lx-util-btn ${showCodeDrawer ? "is-active" : ""}`}
                onClick={() => setShowCodeDrawer((s) => !s)}
                title="Inspect live OpenUI Lang source"
              >
                <Code2 size={14} />
              </button>
              <button
                type="button"
                className="lx-util-btn"
                onClick={() => setThemeMode((m) => (m === "light" ? "dark" : "light"))}
                title="Toggle paper / ink mode"
              >
                {themeMode === "light" ? <Moon size={14} /> : <Sun size={14} />}
              </button>
            </div>
          </div>
        </header>

        {/* Expandable OpenUI Command Strip (hidden by default to maximize manuscript space) */}
        {commandOpen && (
          <div className="lx-command-strip">
            <form className="lx-command-form" onSubmit={handleCommandSubmit}>
              <span className="lx-command-prompt">\openui</span>
              <input
                ref={commandInputRef}
                className="lx-command-input"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder="Search a new clinical question or request a view (e.g. 'Screen SGLT2 inhibitors in CKD' or 'Show conflict adjudication')..."
              />
              <button type="submit" className="lx-btn lx-btn-ink" disabled={isStreaming}>
                {isStreaming ? "Streaming…" : "Execute"}
              </button>
            </form>
          </div>
        )}

        {/* Optional OpenUI Lang Source Inspector */}
        {showCodeDrawer && activeView && (
          <div className="lx-source-strip">
            <div className="lx-source-inner">
              <div className="lx-source-head">
                <span>OpenUI Lang Source — rendered via @openuidev/react-lang</span>
                <span>{activeView.mode}</span>
              </div>
              <pre>{activeView.program || "% streaming..."}</pre>
            </div>
          </div>
        )}

        {/* Main 2-Column Editorial Layout: Manuscript Workspace + Tufte Margin */}
        <div className="lx-body">
          <main className="lx-main">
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
              <div className="lx-loading">Loading manuscript workbench…</div>
            )}
          </main>

          {/* Tufte-Style Right Margin: Booktabs PRISMA Table, Inter-Rater κ & Exports */}
          <aside className="lx-margin">
            <section className="lx-margin-section">
              <div className="lx-margin-head">
                <h2 className="lx-margin-title">Table 1. PRISMA 2020 Summary</h2>
                <span className="lx-mono-muted">
                  {prisma.screened}/{prisma.unique}
                </span>
              </div>
              <table className="lx-booktabs lx-booktabs-compact">
                <thead>
                  <tr>
                    <th>Stage</th>
                    <th className="lx-num">n</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Databases (OpenAlex, PubMed)</td>
                    <td className="lx-num">{prisma.dbCount}</td>
                  </tr>
                  <tr>
                    <td>Registries &amp; Imports</td>
                    <td className="lx-num">{prisma.regCount}</td>
                  </tr>
                  <tr>
                    <td className="lx-muted">Duplicates removed</td>
                    <td className="lx-num lx-muted">−{prisma.dupes}</td>
                  </tr>
                  <tr className="lx-row-rule">
                    <td>Records screened</td>
                    <td className="lx-num">{prisma.screened}</td>
                  </tr>
                  <tr>
                    <td className="lx-inc-text">Included in synthesis</td>
                    <td className="lx-num lx-inc-text">{prisma.inc}</td>
                  </tr>
                  <tr>
                    <td className="lx-maybe-text">Full-text / Maybe</td>
                    <td className="lx-num lx-maybe-text">{prisma.maybe}</td>
                  </tr>
                  <tr>
                    <td className="lx-exc-text">Excluded</td>
                    <td className="lx-num lx-exc-text">{prisma.exc}</td>
                  </tr>
                </tbody>
              </table>

              {prisma.topReasons.length > 0 && (
                <div className="lx-reasons-summary">
                  <div className="lx-smallcaps">Exclusion breakdown</div>
                  <ul>
                    {prisma.topReasons.map(([reason, count]) => (
                      <li key={reason}>
                        <span>{reason}</span>
                        <span className="lx-mono">{count}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <section className="lx-margin-section">
              <div className="lx-margin-head">
                <h2 className="lx-margin-title">Dual-Reviewer Reliability</h2>
                <button
                  type="button"
                  className={`lx-text-toggle ${blindMode ? "is-warn" : ""}`}
                  onClick={() => setBlindMode(!blindMode)}
                >
                  {blindMode ? "Blind: On" : "Blind: Off"}
                </button>
              </div>
              <dl className="lx-stat-list">
                <div>
                  <dt>Cohen&apos;s κ</dt>
                  <dd className="lx-mono">
                    {blindMode
                      ? "hidden"
                      : agreement.cohensKappa !== null
                        ? `${agreement.cohensKappa.toFixed(2)} (${agreement.interpretation.toLowerCase()})`
                        : "—"}
                  </dd>
                </div>
                <div>
                  <dt>Disagreements</dt>
                  <dd className={`lx-mono ${!blindMode && agreement.conflicts > 0 ? "lx-exc-text" : ""}`}>
                    {blindMode ? "hidden" : `${agreement.conflicts} of ${agreement.dualScreened}`}
                  </dd>
                </div>
                <div>
                  <dt>RoB 2 appraised</dt>
                  <dd className="lx-mono">
                    {prisma.robAssessed} / {prisma.inc}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="lx-margin-section">
              <div className="lx-margin-head">
                <h2 className="lx-margin-title">Sources &amp; Audit Export</h2>
              </div>
              <p className="lx-margin-note">
                OpenAlex ({sourceStats.openalex}) · PubMed ({sourceStats.pubmed}) · ClinicalTrials.gov (
                {sourceStats.clinicaltrials})
                {sourceStats.import > 0 ? ` · Imported (${sourceStats.import})` : ""}
              </p>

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
                      setImportNotice(`Imported ${parsed.length} records from ${file.name}.`);
                    } else {
                      setImportNotice(`No valid RIS/BibTeX entries found in ${file.name}.`);
                    }
                  });
                  e.target.value = "";
                }}
              />

              <div className="lx-link-list">
                <button
                  type="button"
                  className="lx-inline-link"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={12} /> Import .RIS / .BibTeX
                </button>
                <span className="lx-sep">·</span>
                <button
                  type="button"
                  className="lx-inline-link"
                  onClick={async () => {
                    try {
                      const r = await fetch("/samples/hfpef-landmark-trials.ris");
                      const txt = await r.text();
                      const parsed = parseReferenceFile(txt);
                      if (parsed.length > 0) {
                        ingestStudies(parsed, { import: parsed.length }, "merge");
                        useSrmaStore.getState().runHeuristicAiTriage();
                        setImportNotice(`Loaded ${parsed.length} sample NEJM trials (.RIS).`);
                      }
                    } catch {
                      setImportNotice("Could not load sample RIS file.");
                    }
                  }}
                >
                  Load sample .RIS
                </button>
              </div>
              {importNotice && <p className="lx-margin-note">{importNotice}</p>}

              <div className="lx-export-links">
                <button
                  type="button"
                  className="lx-inline-link"
                  onClick={() =>
                    downloadTextFile(
                      "prismascreen-studies.csv",
                      exportStudiesCsv(allStudies, extractionColumns),
                      "text/csv",
                    )
                  }
                >
                  CSV
                </button>
                <span>·</span>
                <button
                  type="button"
                  className="lx-inline-link"
                  onClick={() =>
                    downloadTextFile(
                      "prismascreen-included.ris",
                      exportStudiesRis(allStudies.filter((s) => s.finalDecision === "include")),
                    )
                  }
                >
                  RIS
                </button>
                <span>·</span>
                <button
                  type="button"
                  className="lx-inline-link"
                  onClick={() =>
                    downloadTextFile(
                      "prismascreen-included.bib",
                      exportStudiesBibtex(allStudies.filter((s) => s.finalDecision === "include")),
                    )
                  }
                >
                  BibTeX
                </button>
                <span>·</span>
                <button
                  type="button"
                  className="lx-inline-link"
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

              <p className="lx-margin-keys">
                Keys: <kbd>I</kbd> include · <kbd>M</kbd> maybe · <kbd>E</kbd> exclude ·{" "}
                <kbd>Z</kbd> undo · <kbd>J</kbd>/<kbd>K</kbd> nav · <kbd>B</kbd> blind
              </p>
            </section>
          </aside>
        </div>
      </div>
    </ThemeProvider>
  );
}
