"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";

// Scopes the decorative CV analysis background image to the Overview tab only
// so /cv/new, /cv/history, and /cv/templates keep the plain dashboard surface.
export function CVBackgroundImage() {
  const pathname = usePathname();
  if (pathname !== "/cv/overview") return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      <Image
        src="/images/cv-analysis-bg.png"
        alt=""
        fill
        sizes="100vw"
        quality={80}
        className="object-cover object-center"
      />
      {/* Soft wash so content above the cards stays readable without hiding the scene */}
      <div className="absolute inset-0 bg-(--dashboard-surface)/55" />
    </div>
  );
}
