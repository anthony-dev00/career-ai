"use client";

import { motion } from "framer-motion";
import * as React from "react";

type AvatarVariant = "cv" | "pitch" | "interview" | "speech";

export function CuteAvatar({
  variant = "cv",
  size = 96,
  className,
}: {
  variant?: AvatarVariant;
  size?: number;
  className?: string;
}) {
  const faceColor = "#ffd66b"; // soft gold
  const outline = "#d4af37";
  const eye = "#0b1220";
  const mouth = "#0b1220";

  const pulseAnimate = {
    y: [0, -4, 0] as number[],
    rotate: [0, 2, 0, -2, 0] as number[],
  };
  const pulseTransition = {
    duration: 3,
    repeat: Infinity,
    ease: "easeInOut",
  } as const;

  const blinkAnimate = { scaleY: [1, 1, 0.1, 1] as number[] };
  const blinkTransition = {
    duration: 2.6,
    repeat: Infinity,
    ease: "easeInOut",
  } as const;

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      animate={pulseAnimate}
      transition={pulseTransition}
    >
      <defs>
        {/* scanning line for CV variant */}
        <linearGradient id="scan" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor="rgba(212,175,55,0)" />
          <stop offset="50%" stopColor="rgba(212,175,55,0.6)" />
          <stop offset="100%" stopColor="rgba(212,175,55,0)" />
        </linearGradient>
      </defs>

      {/* face */}
      <circle
        cx="50"
        cy="50"
        r="36"
        fill={faceColor}
        stroke={outline}
        strokeWidth="3"
      />

      {/* eyes */}
      <motion.ellipse
        cx="38"
        cy="46"
        rx="4"
        ry="6"
        fill={eye}
        animate={blinkAnimate}
        transition={blinkTransition}
      />
      <motion.ellipse
        cx="62"
        cy="46"
        rx="4"
        ry="6"
        fill={eye}
        animate={blinkAnimate}
        transition={{ duration: 2.2, repeat: Infinity }}
      />

      {/* mouth */}
      <motion.path
        d="M35 63 Q50 75 65 63"
        stroke={mouth}
        strokeWidth="3"
        fill="transparent"
        animate={{
          d: [
            "M35 63 Q50 75 65 63",
            "M35 62 Q50 72 65 62",
            "M35 63 Q50 75 65 63",
          ],
        }}
        transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
      />

      {/* accessories per variant */}
      {variant === "cv" && (
        <>
          <rect
            x="26"
            y="18"
            width="48"
            height="64"
            rx="6"
            ry="6"
            fill="none"
            stroke={outline}
            strokeWidth="2"
          />
          <motion.rect
            x="26"
            y="18"
            width="48"
            height="64"
            fill="url(#scan)"
            animate={{ y: [18, 82, 18] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: "linear" }}
            rx="6"
          />
        </>
      )}
      {variant === "pitch" && (
        <motion.g
          animate={{ x: [0, 2, -2, 0] }}
          transition={{ repeat: Infinity, duration: 2 }}
        >
          <circle cx="78" cy="30" r="6" fill="#e2be52" />
          <path d="M78 30 L86 24 L86 36 Z" fill="#e2be52" />
        </motion.g>
      )}
      {variant === "interview" && (
        <motion.g
          animate={{ y: [0, -3, 0] }}
          transition={{ repeat: Infinity, duration: 1.8 }}
        >
          <rect x="46" y="72" width="8" height="18" rx="2" fill="#e2be52" />
          <circle cx="50" cy="70" r="6" fill="#e2be52" />
        </motion.g>
      )}
      {variant === "speech" && (
        <motion.g
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ repeat: Infinity, duration: 2.2 }}
        >
          <path
            d="M28 30 C28 20 72 20 72 30 C72 40 60 46 50 46 C40 46 28 40 28 30 Z"
            fill="#e2be52"
            opacity="0.3"
          />
          <path
            d="M32 32 C32 25 68 25 68 32 C68 39 58 43 50 43 C42 43 32 39 32 32 Z"
            fill="#e2be52"
            opacity="0.4"
          />
        </motion.g>
      )}
    </motion.svg>
  );
}
