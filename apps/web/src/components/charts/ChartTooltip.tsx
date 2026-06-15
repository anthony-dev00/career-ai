"use client";

interface IssueTypeData {
  type: string;
  count: number;
  percentage: number;
  color: string;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: IssueTypeData; value: number; name: string }>;
  label?: string | number;
}

export function ChartTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const data = payload[0];
  const { value, payload: itemData } = data;
  return (
    <div
      style={{
        backgroundColor: "#fff",
        border: "1px solid #e0e0e0",
        borderRadius: "8px",
        boxShadow: "0 4px 6px rgba(0, 0, 0, 0.1)",
        padding: "8px 12px",
      }}
    >
      <div style={{ fontWeight: "500", marginBottom: "4px" }}>
        {itemData?.type ?? "Unknown"}
      </div>
      <div style={{ color: "#666", fontSize: "14px" }}>
        {value} issues ({itemData?.percentage ?? 0}%)
      </div>
    </div>
  );
}
