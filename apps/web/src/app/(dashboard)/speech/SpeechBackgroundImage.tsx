"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";

// Scopes the decorative speech-coach background image to the Overview tab only
// so /speech/new, /speech/history, and /speech/coach keep the plain dashboard surface.
export function SpeechBackgroundImage() {
  const pathname = usePathname();
  if (pathname !== "/speech/overview") return null;

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      <Image
        src="/images/speech-coach-bg.png"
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
