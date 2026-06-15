"use client";

interface CircularProgressProps {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
}

export function CircularProgress({
  value,
  max,
  size = 120,
  strokeWidth = 10,
}: CircularProgressProps) {
  const r = (size - strokeWidth) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const pct = max > 0 ? Math.min(value / max, 1) : 0;

  // Draw a 270° arc, starting at 135° (bottom-left) and going clockwise to 45° (bottom-right).
  // That leaves the bottom-center gap open, matching the gauge in the mockup.
  const startAngle = 135; // degrees
  const totalSpan = 270; // degrees

  function polarToXY(angleDeg: number) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function arcPath(fromDeg: number, toDeg: number) {
    const from = polarToXY(fromDeg);
    const to = polarToXY(toDeg);
    const span = toDeg - fromDeg;
    const large = span > 180 ? 1 : 0;
    return `M ${from.x} ${from.y} A ${r} ${r} 0 ${large} 1 ${to.x} ${to.y}`;
  }

  const endAngle = startAngle + totalSpan;
  const progressEnd = startAngle + totalSpan * pct;

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
      >
        {/* Track */}
        <path
          d={arcPath(startAngle, endAngle)}
          fill="none"
          stroke="#E5E7EB"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        {/* Progress */}
        {pct > 0 && (
          <path
            d={arcPath(startAngle, progressEnd)}
            fill="none"
            stroke="#00AC18"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        )}
        {/* Center label */}
        <text
          x={cx}
          y={cy - 6}
          textAnchor="middle"
          dominantBaseline="middle"
          style={{ fontSize: 20, fontWeight: 700, fill: "#111827", fontFamily: "inherit" }}
        >
          {value} of {max}
        </text>
        <text
          x={cx}
          y={cy + 14}
          textAnchor="middle"
          dominantBaseline="middle"
          style={{ fontSize: 11, fill: "#6B7280", fontFamily: "inherit" }}
        >
          completed
        </text>
      </svg>
    </div>
  );
}
