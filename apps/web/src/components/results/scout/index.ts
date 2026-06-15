/**
 * Shared scout-report design system — module-neutral barrel.
 *
 * Re-exports the generic primitives that started life in cv/session/results/
 * cv-report so any results page (CV, Work Simulation, Speech, Interview,
 * Self-advocacy) can compose them without reaching into the CV module.
 *
 * Today this is a thin re-export. A future PR can physically move the source
 * files to live under this path; consumers will be unaffected because they
 * already import from here.
 *
 * Anything CV-specific (SectionStoplight, RobotTest, RewriteLab, CVXRay,
 * SectionCards, Scorecard, ScoutCard, FindingsTable, SECTION_META,
 * SECTION_ORDER, summarizeSection, gatherRecs, gatherAtsFlags,
 * sectionScoreOf) stays in cv-report and is NOT re-exported here.
 */

export {
  // Visual atoms
  Panel,
  FieldLabel,
  MiniBar,
  TrafficLight,
  FlagChip,
  TagChip,
  ListBlock,
  NotScored,
  ScoreGauge,
  RingDonut,
  HoverLift,
  ConfettiBurst,
  ScannerSweep,
  priorityChipClass,
  // Animation primitives
  useCountUp,
  useReducedMotion,
  // Zone reveal
  Zone,
  // Headline strip
  HeadlineStrip,
  // RecCard (uses RecRow which references SectionKey; safe to share — the
  // type is just a string union and any module can supply a key + label)
  RecCard,
  // Pure helpers
  categoryFromScore,
  toneHex,
  tremorColor,
  formatDate,
  pctText,
  priorityWeight,
  priorityClass,
  effortBucket,
  emojiForReaction,
  // Types
  type Category,
  type RecRow,
} from "@/components/cv/session/results/cv-report";
