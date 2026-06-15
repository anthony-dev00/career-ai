import Image from "next/image";

import type { ToolSetupHeroProps } from "./types";

export function ToolSetupHero({
  assistant,
  description,
  eyebrow,
  metrics,
  title,
}: ToolSetupHeroProps) {
  return (
    <section className="overflow-hidden rounded-[8px] bg-linear-to-br from-blue-800 via-blue-700 to-indigo-600 px-5 py-6 text-white shadow-sm md:px-6">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-blue-50">
            <span className="size-2 rounded-full bg-emerald-400 ring-4 ring-white/10" />
            {eyebrow}
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-bold leading-tight md:text-3xl">
              {title}
            </h1>
            <p className="max-w-xl text-sm leading-6 text-blue-50 md:text-base">
              {description}
            </p>
          </div>

          <dl className="grid max-w-xl grid-cols-2 gap-4 sm:grid-cols-4">
            {metrics.map((metric) => (
              <div key={metric.label}>
                <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-blue-100">
                  {metric.label}
                </dt>
                <dd className="text-lg font-extrabold leading-tight text-amber-200">
                  {metric.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <aside
          aria-label={assistant.label}
          className="flex w-full items-center gap-4 rounded-[8px] border border-white/20 bg-white/10 px-4 py-3 shadow-sm sm:w-auto sm:min-w-64"
        >
          <div className="relative size-14 shrink-0 overflow-hidden rounded-full bg-amber-400 ring-2 ring-white/45">
            <Image
              src={assistant.imageSrc}
              alt={assistant.imageAlt}
              fill
              sizes="56px"
              className="object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-blue-100">
              {assistant.label}
            </p>
            <p className="truncate text-base font-bold text-white">
              {assistant.name}
            </p>
            <p className="truncate text-xs text-blue-50">
              {assistant.subtitle}
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
