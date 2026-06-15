"use client";

interface ProgressRingProps {
  /** 0-100 */
  percent: number;
  /** Outer size in pixels. Defaults to 96. */
  size?: number;
  /** Stroke width in pixels. Defaults to 8. */
  stroke?: number;
  /** Caption rendered below the ring. */
  caption?: string;
  /** Aria label override. */
  label?: string;
}

export function ProgressRing({
  percent,
  size = 96,
  stroke = 8,
  caption,
  label,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div
      className="flex flex-col items-center gap-2"
      role="img"
      aria-label={label ?? `${clamped} percent complete`}
    >
      <div
        className="relative"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#E8EAEC"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#0E68B3"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference.toFixed(1)}
            strokeDashoffset={offset.toFixed(1)}
            className="transition-[stroke-dashoffset] duration-400 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-[1px]">
          <strong className="text-[22px] font-bold leading-none text-[#2B3B45]">
            {clamped}%
          </strong>
          <small className="text-[10px] font-bold uppercase tracking-[0.06em] text-neutral-500">
            complete
          </small>
        </div>
      </div>
      {caption ? (
        <p className="max-w-32 text-center text-[11px] leading-snug text-neutral-500">
          {caption}
        </p>
      ) : null}
    </div>
  );
}
