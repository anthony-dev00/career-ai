"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { Volume2 } from "lucide-react";

import { wizardTokens } from "@/components/wizard/tokens";
import { cn } from "@/lib/utils";

const JAMIL_VOICE_PREVIEW_URL =
  "https://storage.googleapis.com/eleven-public-prod/database/user/user_1801kfh0pcjffcgt4hnavkgkq5dw/voices/IN0Qn4eo2nsu1Mnnp6tu/a381e737-46a0-4c81-a551-44d658a6f89f.mp3";
const JAMIL_NAME = "Jamil Thorne";
const JAMIL_TRAITS = ["Bold voice", "Energetic", "Formal", "Direct"] as const;

export function Step3MeetJamil() {
  const reduceMotion = useReducedMotion();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);

  const handlePlayVoice = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio(JAMIL_VOICE_PREVIEW_URL);
      audioRef.current.addEventListener("ended", () => setIsPlayingVoice(false));
    }

    if (isPlayingVoice) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      setIsPlayingVoice(false);
    } else {
      audioRef.current.play().catch(() => setIsPlayingVoice(false));
      setIsPlayingVoice(true);
    }
  };

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (audio) {
        audio.pause();
        audio.removeEventListener("ended", () => setIsPlayingVoice(false));
        audioRef.current = null;
      }
    };
  }, []);

  return (
    <div
      className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} p-5`}
    >
      {/* Avatar + Name */}
      <div className="mb-3 flex items-center gap-4">
        <div className="relative shrink-0">
          <div
            className={`absolute -inset-1 rounded-full ${wizardTokens.goldBgSoft} blur-md opacity-60`}
          />
          <Image
            src="/images/about/jamil-thorne.png"
            alt={JAMIL_NAME}
            width={48}
            height={48}
            className={`relative h-12 w-12 rounded-full border-2 ${wizardTokens.goldBorderSubtle} shadow-lg object-cover`}
          />
        </div>
        <div>
          <h3
            className={`text-[16px] font-bold leading-tight ${wizardTokens.textPrimary}`}
          >
            {JAMIL_NAME}
          </h3>
          <p className={`text-[12px] ${wizardTokens.textSecondary}`}>
            Your AI interviewer
          </p>
        </div>
      </div>

      {/* Trait Chips */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {JAMIL_TRAITS.map((trait, i) => (
          <motion.span
            key={trait}
            initial={reduceMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { duration: 0.3, delay: i * 0.08 }
            }
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${wizardTokens.goldBorderSubtle} ${wizardTokens.textPrimary}`}
          >
            {trait}
          </motion.span>
        ))}
      </div>

      {/* Voice Preview + Body */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handlePlayVoice}
          className={cn(
            `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-semibold transition-colors`,
            isPlayingVoice
              ? `${wizardTokens.goldBgSoft} ${wizardTokens.goldAccent}`
              : wizardTokens.secondaryCta,
          )}
        >
          <Volume2 className="h-3.5 w-3.5" />
          {isPlayingVoice ? "Playing..." : "Preview Voice"}
        </button>
        <p className={`text-[12px] leading-relaxed ${wizardTokens.textSecondary}`}>
          Jamil adapts his questions to the role you choose. He&apos;ll keep things conversational.
        </p>
      </div>
    </div>
  );
}
