# PrismaScreen — AI-Native SRMA Workbench on OpenUI

> **Burn the Chat** for Systematic Reviews & Meta-Analyses (SRMA).
> Built for the **Burn The Chat — OpenUI Buildathon** (Application / "Slow Burn" Track).

Systematic reviews normally force clinical and scientific researchers to juggle **PubMed**, **Rayyan** (title/abstract screening), **Excel** (PICO & data extraction), **Cochrane RevMan** (RoB 2 & forest plots), and manual **PRISMA 2020** diagram tools.

**PrismaScreen** replaces the chatbot paradigm with a **state-synchronized OpenUI Generative Workbench** backed by **live peer-reviewed literature APIs**:

## What Makes PrismaScreen Truly "Burn The Chat"

1. **Custom OpenUI SRMA Library (`library.extend`)** — Extends `@openuidev/intelligent-ui-library` with 6 domain-native generative components compiled via `openui generate`:
   - `PicoProtocolCard` — Live PRISMA-P PICO builder + editable green/red abstract highlight keyword chips.
   - `ScreeningDeck` — Rayyan-grade title/abstract screening cockpit with **`I` / `M` / `E` / `J` / `K` / `B` keyboard triage**, PICO keyword highlighting, exclusion-reason tagging, **Blinded Dual-Reviewer Mode**, live **Human vs AI conflict detection**, and **Cohen's κ** inter-rater agreement.
   - `PrismaFlow` — Live **PRISMA 2020 SVG Flow Diagram** (Databases vs. Registries, DOI/Title deduplication, Screened, Excluded with top reasons, and Included counts) synchronized in real time across every component and rail.
   - `ExtractionMatrix` — Dynamic study data extraction table where OpenUI appends review-specific columns on demand (e.g., *KCCQ-CSS Change*, *LVEF Cutoff*, *Adverse Events*) with inline editing and 1-click **CSV / RIS / BibTeX / PRISMA-2020 JSON** export.
   - `RobMatrix` — Interactive **Cochrane RoB 2 Traffic-Light Matrix** (D1–D5 + Overall) with clickable traffic lights and live domain distribution bars.
   - `ForestPlot` — Editable 2×2 event extraction table with **in-browser DerSimonian–Laird Random-Effects Meta-Analysis** computing pooled Risk Ratio, 95% CI, Z-score, p-value, I², and τ² live as you edit any cell.
2. **Real Multi-Database Literature Search (Zero Mocked Citations)** — Queries **OpenAlex**, **PubMed E-Utilities**, and **ClinicalTrials.gov v2** in parallel with automatic DOI & normalized-title deduplication.
3. **Shared Reactive Workspace Store** — Every OpenUI-rendered screen and the persistent right PRISMA rail share one Zustand store keyed by study ID. Pressing `E` inside an OpenUI `ScreeningDeck` instantaneously updates the PRISMA 2020 SVG flow, exclusion-reason breakdown, and Cohen's κ across the entire workspace.
4. **Live OpenUI Lang Source Inspector** — Click the `</>` button in the top bar to inspect the exact streaming OpenUI Lang program driving the active workbench canvas.

## Quick Start

```bash
npm install
# Optional: mint a free OpenUI Cloud Gateway key for live Gemini 4 Hydrogen/Neon/Carbon generation
npm run generate:apiKey
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- With `THESYS_API_KEY` set in `.env`, `/api/workbench` streams OpenUI Lang directly from the **OpenUI Cloud Gateway** (`google/gemini-4-hydrogen-free`) with live server-side `search_literature` tool calling.
- Without an API key, PrismaScreen falls back cleanly to its built-in **OpenUI Lang Runtime Engine** so anyone cloning the repo can test the full live 3-database SRMA workflow immediately.

## Tech Stack

- **OpenUI**: `@openuidev/react-lang`, `@openuidev/intelligent-ui-library`, `@openuidev/lang-core`, `@openuidev/cli`
- **Framework**: Next.js 16 (App Router) + React 19 + TypeScript + Zustand v4
- **Live Literature APIs**: OpenAlex REST API, NCBI PubMed E-Utilities (`esearch` + `efetch`), ClinicalTrials.gov v2 API
- **Statistics**: Pure TypeScript DerSimonian–Laird Random-Effects Meta-Analysis & Cohen's Kappa ($\kappa$)
