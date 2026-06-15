/**
 * Shared visual tokens for the wizard kit.
 *
 * All tokens reference semantic CSS variables defined in
 * `apps/web/src/app/globals.css` (e.g. `--color-blue-primary`,
 * `--color-gold-primary`, `--primary`, `--accent`) or neutral Tailwind
 * utilities. Never introduce raw hex values here — the project's
 * CONTRIBUTING.md forbids it.
 */
export const wizardTokens = {
  // Surfaces
  pageBg: "bg-white",
  cardBg: "bg-white",
  cardBorder: "border border-neutral-200",
  cardRadius: "rounded-xl",
  cardShadow: "shadow-[0_1px_2px_rgba(15,23,42,0.04)]",

  // Type
  textPrimary: "text-neutral-900",
  textSecondary: "text-neutral-600",
  textHint: "text-neutral-500",

  // Accents (semantic tokens from globals.css)
  blueAccent: "text-[var(--color-blue-700)]",
  blueRingActive: "ring-2 ring-[var(--color-blue-700)] ring-offset-2",
  goldAccent: "text-[var(--color-gold-primary)]",
  goldBgSoft: "bg-[var(--color-gold-light)]",
  goldBorderSubtle: "border-[var(--color-gold-light)]",

  // CTAs
  primaryCta:
    "bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95",
  secondaryCta:
    "bg-white text-neutral-900 border border-neutral-300 hover:bg-neutral-50",

  // Step number badge — outline blue, filled when active
  stepBadgeIdle: "border border-neutral-300 text-neutral-500 bg-white",
  stepBadgeActive: "bg-[var(--color-blue-700)] text-white",
  stepBadgeDone: "bg-[var(--color-gold-primary)] text-neutral-900",
} as const;

export type WizardTokens = typeof wizardTokens;
