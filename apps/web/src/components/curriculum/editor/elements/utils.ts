import { type PlateElementProps } from "platejs/react";
import { WIDGET_LABELS } from "./constants";

export function widgetDisplayName(widgetType: string): string {
  return WIDGET_LABELS[widgetType] ?? widgetType.replace(/-/g, " ");
}

export function readElementFields(element: PlateElementProps["element"]) {
  const el = element as Record<string, unknown>;
  return {
    stepNumber: typeof el.stepNumber === "number" ? el.stepNumber : 1,
    title: typeof el.title === "string" ? el.title : null,
    duration: typeof el.duration === "number" ? el.duration : undefined,
    widgetType: typeof el.widgetType === "string" ? el.widgetType : undefined,
  };
}

export function readToolFields(element: PlateElementProps["element"]) {
  const el = element as Record<string, unknown>;
  return {
    toolType: (typeof el.toolType === "string" ? el.toolType : "NONE") as string,
    label: typeof el.label === "string" ? el.label : null,
  };
}
