# PrismaScreen — AI-Native SRMA Workbench on OpenUI

> **Burn the Chat** for Systematic Reviews & Meta-Analyses (SRMA).  
> Built for the **Burn The Chat — OpenUI Buildathon** (Application / "Slow Burn" Track).

![PrismaScreen Blinded Screening Workbench](docs/screening.png)

Systematic reviews normally force clinical and scientific researchers to bounce between **PubMed**, **Rayyan** (title/abstract screening), **Excel** (PICO & data extraction), **Cochrane RevMan** (RoB 2 & forest plots), and manual **PRISMA 2020** diagram tools.

**PrismaScreen** replaces the chatbot paradigm with a **scholarly LaTeX / Tufte / Cochrane OpenUI Workbench** backed by **live peer-reviewed literature APIs** and one shared reactive workspace store.

![PrismaScreen Forest Plot & PRISMA 2020](docs/forest-prisma.png)

## Why PrismaScreen Truly "Burns The Chat"

1. **6 Custom OpenUI SRMA Components (`library.extend`)** compiled via `openui generate`:
   - `PicoProtocolCard` — Editable PRISMA-P PICO protocol with live green/red abstract highlight terms.
   - `ScreeningDeck` — Rayyan-grade title/abstract screening cockpit with **`I` / `M` / `E` / `Z` / `J` / `K` / `B` keyboard triage**, archival PICO highlights, exclusion-reason tagging, **Blinded Dual-Reviewer Mode**, live **Human vs AI disagreement detection**, and **Cohen's κ**.
   - `PrismaFlow` — Monochrome BMJ-style **PRISMA 2020 SVG Flow Diagram** synchronized live across the entire workspace.
   - `ExtractionMatrix` — Dynamic booktabs data extraction table where OpenUI appends domain-specific columns on demand (via `⌘K` Command bar) with inline editing and **CSV / RIS / BibTeX / PRISMA-2020 JSON** exports.
   - `RobMatrix` — Interactive **Cochrane RoB 2 Traffic-Light Matrix** (D1–D5 + Overall) with clickable bias circles and domain distribution bars.
   - `ForestPlot` — Row-aligned publication **DerSimonian–Laird Random-Effects Forest Plot** computing pooled Risk Ratio, 95% CI, Z-score, p-value, I², and τ² live in-browser as you edit any 2×2 count.
2. **Real Multi-Database Search + File Import**:
   - Queries **OpenAlex**, **NCBI PubMed E-Utilities**, and **ClinicalTrials.gov v2** in parallel with automatic DOI & title deduplication.
   - Supports uploading your own **`.RIS` or `.BibTeX`** reference exports (or clicking **Load sample .RIS** to test immediately with [`public/samples/hfpef-landmark-trials.ris`](public/samples/hfpef-landmark-trials.ris)).
3. **Live OpenUI Lang Source Inspector (`</>`)**:
   - Click `</>` in the masthead at any time to inspect the exact OpenUI Lang program rendered by `@openuidev/react-lang`'s `<Renderer />`.

## Reproducible Local Setup (Zero API Keys Required)

```bash
git clone https://github.com/MayankGoyal1805/prismascreen.git
cd prismascreen
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- **Works out-of-the-box:** Queries real OpenAlex, PubMed, and ClinicalTrials.gov endpoints live and runs on the built-in OpenUI Lang Runtime Engine with zero keys needed.
- **Optional OpenUI Cloud Gateway (Free Gemini 4 Models):** Run `npm run generate:apiKey` to mint a free `THESYS_API_KEY` into `.env` — `/api/workbench` automatically switches to live streaming OpenUI Lang generation via `google/gemini-4-hydrogen-free` with server-side `search_literature` tool calling.

### 60-Second Verification Walkthrough
1. Wait ~2s on load for real studies from **OpenAlex**, **PubMed**, and **ClinicalTrials.gov** to populate.
2. Click **Import .RIS / .BibTeX** (upload [`public/samples/hfpef-landmark-trials.ris`](public/samples/hfpef-landmark-trials.ris)) or click **Load sample .RIS** — watch `Registries & Imports` in **Table 1. PRISMA 2020 Summary** increment live.
3. Press **`B`** (Blind Mode), then screen several records with **`I`** (Include), **`M`** (Maybe), **`E`** (Exclude), and **`Z`** (Undo) — watch Table 1 update on every keypress.
4. Press **`B`** again to unblind and inspect **Cohen's κ** and AI disagreements; click **`</>`** to inspect the live OpenUI Lang source.
5. Press **`⌘K`** (or click **Command**) and type `Build extraction matrix with KCCQ-CSS and Adverse Events plus RoB 2` to stream a custom OpenUI extraction + RoB 2 view.
6. Switch to **IV. Synthesis**, edit any `Tx (e/N)` cell in the Forest Plot table, and watch the pooled Risk Ratio diamond, I², and p-value recompute live above the full monochrome PRISMA 2020 figure.

## Tech Stack

- **OpenUI:** `@openuidev/react-lang`, `@openuidev/intelligent-ui-library`, `@openuidev/lang-core`, `@openuidev/cli`
- **Framework:** Next.js 16 (App Router) · React 19 · TypeScript · Zustand v4
- **Literature APIs:** OpenAlex REST API · NCBI PubMed E-Utilities · ClinicalTrials.gov v2 API
- **Statistics:** Pure TypeScript DerSimonian–Laird Random-Effects Meta-Analysis & Cohen's Kappa ($\kappa$)
