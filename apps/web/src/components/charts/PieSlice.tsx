"use client";

import { Cell } from "recharts";

interface PieSliceProps {
  data: Array<{
    type: string;
    count: number;
    percentage: number;
    fill: string;
  }>;
}

export function PieSlice({ data }: PieSliceProps) {
  return (
    <>
      {data.map((entry, index) => (
        <Cell key={`cell-${index}`} fill={entry.fill} />
      ))}
    </>
  );
}
