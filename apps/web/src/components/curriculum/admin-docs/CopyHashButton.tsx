"use client";

import { useState } from "react";

interface CopyHashButtonProps {
  value: string;
  label?: string;
}

/**
 * Small client island to copy a content hash (or any short value)
 * to the clipboard with visual confirmation.
 */
export function CopyHashButton({ value, label }: CopyHashButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // swallow — clipboard may be unavailable in some contexts
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex items-center gap-1 rounded border border-border/70 bg-background px-2 py-0.5 font-mono text-xs hover:bg-accent hover:text-accent-foreground"
      title={label ? `${label}: ${value}` : value}
    >
      <span>{copied ? "copied!" : (label ?? "copy")}</span>
    </button>
  );
}
