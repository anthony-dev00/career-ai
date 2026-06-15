"use client";

interface ChartLegendProps {
  entry: {
    color: string;
    payload: {
      type: string;
    };
  };
}

export function ChartLegend({ entry }: ChartLegendProps) {
  const color = entry.color || "#000";
  const type = entry.payload.type || "Unknown";
  const fontSize = 12;

  return <span style={{ color: color, fontSize: fontSize }}>{type}</span>;
}
