"use client";

import { ResponsiveContainer } from "recharts";

interface ChartContainerProps {
  children: React.ReactElement;
  height: number;
}

export function ChartContainer({ children, height }: ChartContainerProps) {
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>{children}</ResponsiveContainer>
    </div>
  );
}
