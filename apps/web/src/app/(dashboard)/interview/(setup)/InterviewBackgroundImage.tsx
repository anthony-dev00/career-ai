"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";

// Scopes the decorative interview-room background image to the Overview tab
// only so /interview/new and /interview/history keep the plain dashboard surface.
export function InterviewBackgroundImage() {
  const pathname = usePathname();
  if (pathname !== "/interview/overview") return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      <Image
        src="/images/interview/overview-bg.png"
        alt=""
        fill
        sizes="100vw"
        quality={80}
        className="object-cover object-center"
      />
      {/* Soft wash so content above the cards stays readable without hiding the room */}
      <div className="absolute inset-0 bg-(--dashboard-surface)/55" />
    </div>
  );
}
