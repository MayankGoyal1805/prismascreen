"use client";

import React from "react";
import { defineComponent, useIsStreaming, useTriggerAction } from "@openuidev/react-lang";
import { z } from "zod";
import { PicoProtocolCardView } from "./pico-protocol-card";
import { ScreeningDeckView } from "./screening-deck";
import { PrismaFlowView } from "./prisma-flow";
import { RobMatrixView } from "./rob-matrix";
import { ExtractionMatrixView } from "./extraction-matrix";
import { ForestPlotView } from "./forest-plot";

export const PicoProtocolCard = defineComponent({
  name: "PicoProtocolCard",
  description:
    "Interactive PRISMA-P PICO protocol builder with editable Population, Intervention, Comparator, Outcome fields and live green/red abstract highlight keyword chips.",
  props: z.object({
    title: z.string().optional().describe("Review protocol heading"),
  }),
  component: function PicoProtocolComponent({ props }) {
    const triggerAction = useTriggerAction();
    return (
      <PicoProtocolCardView
        title={props.title}
        onRunSearch={(q) =>
          triggerAction(`Search OpenAlex, PubMed, and ClinicalTrials.gov for: ${q}`)
        }
      />
    );
  },
});

export const ScreeningDeck = defineComponent({
  name: "ScreeningDeck",
  description:
    "Interactive Rayyan-grade title/abstract screening cockpit. Automatically queries OpenAlex, PubMed, and ClinicalTrials.gov for `query`, highlights PICO terms, supports I/E/M/J/K/B keyboard triage, Blind Dual-Reviewer mode, Cohen's kappa, and conflict detection.",
  props: z.object({
    query: z
      .string()
      .optional()
      .describe("Search query to fetch real studies from OpenAlex, PubMed, and ClinicalTrials.gov"),
    title: z.string().optional().describe("Deck heading"),
    filter: z
      .enum(["all", "unscreened", "include", "exclude", "maybe", "conflicts"])
      .optional()
      .describe("Initial screening filter tab"),
  }),
  component: function ScreeningDeckComponent({ props }) {
    const isStreaming = useIsStreaming();
    const triggerAction = useTriggerAction();
    return (
      <ScreeningDeckView
        query={props.query}
        title={props.title}
        filter={props.filter ?? "all"}
        isStreaming={isStreaming}
        onAdvanceStage={(stage) =>
          triggerAction(
            stage === "extraction"
              ? "Generate the dynamic data extraction matrix and Cochrane RoB 2 risk-of-bias assessment for the included studies."
              : "Synthesize the random-effects meta-analysis forest plot and updated PRISMA 2020 flow diagram.",
          )
        }
      />
    );
  },
});

export const PrismaFlow = defineComponent({
  name: "PrismaFlow",
  description:
    "Live PRISMA 2020 systematic review SVG flow diagram wired directly to the shared screening store (Databases vs Registries, deduplication, screened, excluded with top reasons, and included counts).",
  props: z.object({
    title: z.string().optional().describe("Diagram title"),
  }),
  component: function PrismaFlowComponent({ props }) {
    return <PrismaFlowView title={props.title} />;
  },
});

export const RobMatrix = defineComponent({
  name: "RobMatrix",
  description:
    "Interactive Cochrane RoB 2 traffic-light matrix (D1-D5 + Overall) with clickable traffic lights and live domain-level bias distribution bars.",
  props: z.object({
    title: z.string().optional().describe("Matrix heading"),
  }),
  component: function RobMatrixComponent({ props }) {
    return <RobMatrixView title={props.title} />;
  },
});

export const ExtractionMatrix = defineComponent({
  name: "ExtractionMatrix",
  description:
    "Dynamic study data extraction table for included studies with customizable domain columns and CSV/RIS/BibTeX/PRISMA-JSON export.",
  props: z.object({
    title: z.string().optional().describe("Extraction table heading"),
    extraColumns: z
      .array(z.string())
      .optional()
      .describe("Additional review-specific extraction column names to append dynamically"),
  }),
  component: function ExtractionMatrixComponent({ props }) {
    return (
      <ExtractionMatrixView
        title={props.title}
        extraColumns={Array.isArray(props.extraColumns) ? props.extraColumns : undefined}
      />
    );
  },
});

export const ForestPlot = defineComponent({
  name: "ForestPlot",
  description:
    "Interactive DerSimonian-Laird random-effects meta-analysis table and live SVG forest plot computing pooled Risk Ratio, 95% CI, Z-score, p-value, I^2, and tau^2 in-browser.",
  props: z.object({
    title: z.string().optional().describe("Forest plot heading"),
    outcomeLabel: z.string().optional().describe("Outcome measure description"),
  }),
  component: function ForestPlotComponent({ props }) {
    return <ForestPlotView title={props.title} outcomeLabel={props.outcomeLabel} />;
  },
});

export const srmaComponents = [
  PicoProtocolCard,
  ScreeningDeck,
  PrismaFlow,
  RobMatrix,
  ExtractionMatrix,
  ForestPlot,
];
