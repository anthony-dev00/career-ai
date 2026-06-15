import type React from "react";
import { BRAND, BRAND_LIGHT, AT_RISK_TEXT } from "@/components/analytics/tokens";

export function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        borderLeft: `4px solid ${BRAND}`,
        paddingLeft: "10px",
        marginBottom: "16px",
        fontSize: "13px",
        fontWeight: 700,
        color: BRAND,
        letterSpacing: "0.02em",
      }}
    >
      {children}
    </div>
  );
}

export function ChartLabel({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: "10px",
        fontWeight: 600,
        color: "#64748b",
        textTransform: "uppercase",
        letterSpacing: "0.06em",
        marginBottom: "6px",
      }}
    >
      {children}
    </div>
  );
}

export function ChartBox({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        backgroundColor: "#f8fafc",
        border: "1px solid #e2e8f0",
        borderRadius: "6px",
        padding: "12px 16px",
        marginBottom: "20px",
      }}
    >
      {children}
    </div>
  );
}

type KpiRow = { label: string; value: string | number };

export function KpiGrid({ rows }: { rows: KpiRow[] }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gap: "12px",
        marginBottom: "24px",
      }}
    >
      {rows.map((r) => (
        <div
          key={r.label}
          style={{
            backgroundColor: BRAND_LIGHT,
            borderRadius: "6px",
            padding: "14px 16px",
            borderTop: `3px solid ${BRAND}`,
          }}
        >
          <div
            style={{
              fontSize: "10px",
              color: "#475569",
              textTransform: "uppercase",
              letterSpacing: "0.07em",
            }}
          >
            {r.label}
          </div>
          <div
            style={{
              fontSize: "26px",
              fontWeight: 700,
              color: BRAND,
              marginTop: "4px",
              lineHeight: 1,
            }}
          >
            {r.value}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Table({
  headers,
  children,
}: {
  headers: string[];
  children: React.ReactNode;
}) {
  return (
    <table
      style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}
    >
      <thead>
        <tr>
          {headers.map((h) => (
            <th
              key={h}
              style={{
                backgroundColor: BRAND,
                color: "#ffffff",
                padding: "8px 10px",
                textAlign: "left",
                fontWeight: 600,
                fontSize: "10px",
                letterSpacing: "0.04em",
                whiteSpace: "nowrap",
              }}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export function Td({
  children,
  center,
  highlight,
  bold,
}: {
  children: React.ReactNode;
  center?: boolean;
  highlight?: boolean;
  bold?: boolean;
}) {
  return (
    <td
      style={{
        padding: "7px 10px",
        borderBottom: "1px solid #e2e8f0",
        textAlign: center ? "center" : "left",
        color: highlight ? AT_RISK_TEXT : "#0f172a",
        fontWeight: bold ? 600 : 400,
      }}
    >
      {children}
    </td>
  );
}
