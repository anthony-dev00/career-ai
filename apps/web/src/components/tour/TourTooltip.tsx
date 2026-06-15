"use client";

import React from "react";
import { Heading, Text, View } from "@instructure/ui";
import { ArrowLeft, Check, ChevronRight, Sparkles } from "lucide-react";
import type { TooltipRenderProps } from "./tour-types";

interface TourTooltipData {
  description?: string;
  action?: string;
  outcome?: string;
}

function getTooltipData(step: TooltipRenderProps["step"]): TourTooltipData {
  return (step.data ?? {}) as TourTooltipData;
}

export function TourTooltip({
  backProps,
  continuous,
  index,
  isLastStep,
  primaryProps,
  size,
  step,
  tooltipProps,
}: TooltipRenderProps) {
  const data = getTooltipData(step);
  const description = data.description ?? step.content;
  const progressLabel = `Step ${index + 1} of ${size}`;

  // NOTE: The outer <section> keeps its sizing classes
  // (max-h-[calc(100vh-40px)] / max-w-[min(92vw,430px)]) because joyride
  // depends on the tooltip's measured dimensions for positioning. Inner
  // chrome is swapped to Instructure UI primitives for visual parity
  // with the Canvas-styled curriculum and assessment surfaces.
  return (
    <section
      {...tooltipProps}
      className="flex max-h-[calc(100vh-40px)] max-w-[min(92vw,430px)] flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-2xl"
      data-testid="tour-tooltip"
    >
      <View
        as="div"
        background="secondary"
        borderWidth="0 0 small 0"
        borderColor="secondary"
        padding="medium"
        className="shrink-0"
      >
        <div className="mb-3 flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-2 rounded-full bg-background px-3 py-1 text-xs font-semibold text-muted-foreground shadow-sm">
            <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {progressLabel}
          </span>
        </div>
        {step.title ? (
          <Heading level="h3" as="h2" margin="0">
            {step.title}
          </Heading>
        ) : null}
      </View>

      <View
        as="div"
        padding="medium"
        className="min-h-0 flex-1 space-y-4 overflow-y-auto"
      >
        <Text size="small" color="secondary" as="p">
          {description}
        </Text>

        {data.action ? (
          <View
            as="div"
            background="brand"
            borderRadius="medium"
            padding="small medium"
          >
            <Text
              size="x-small"
              weight="bold"
              transform="uppercase"
              letterSpacing="expanded"
              color="primary-inverse"
              as="p"
            >
              Try this
            </Text>
            <Text size="small" color="primary-inverse" as="p">
              {data.action}
            </Text>
          </View>
        ) : null}

        {data.outcome ? (
          <View
            as="div"
            background="secondary"
            borderRadius="medium"
            padding="small medium"
          >
            <div className="flex gap-3">
              <Check
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <Text size="small" color="secondary" as="p">
                {data.outcome}
              </Text>
            </div>
          </View>
        ) : null}
      </View>

      <View
        as="div"
        borderWidth="small 0 0 0"
        borderColor="secondary"
        padding="small medium"
        className="shrink-0"
      >
        <div className="flex items-center justify-between gap-3">
          {/* Joyride wires its own onClick/aria via backProps / primaryProps,
              so the underlying tag must accept those raw HTML button props.
              Style-only swap keeps joyride wiring intact. */}
          <button
            type="button"
            {...backProps}
            className="inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"
            disabled={index === 0}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back
          </button>
          <button
            type="button"
            {...primaryProps}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isLastStep || !continuous ? "Finish" : "Next"}
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </View>
    </section>
  );
}
