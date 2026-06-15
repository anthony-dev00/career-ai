"use client";

/**
 * Markdoc component map for the simulation Description scene.
 *
 * Rewritten on Canvas (Instructure UI). Every container that used to wrap
 * shadcn `Card`/`Badge`/`Avatar` now uses InstUI primitives — `View`,
 * `Heading`, `Text`, `List`, `Pill`, `Avatar`, `Alert` — so the briefing
 * inherits the canvas type scale, spacing tokens, focus styles, and AA
 * contrast guarantees automatically.
 *
 * Component API is unchanged — same prop shapes, same exported map name
 * (`descriptionMarkdocComponents`), same registered tags — so the Markdoc
 * runtime keeps working without changes anywhere else in the app.
 *
 * Educational cards (RoleSnapshot, DayFlow, ScenarioWalkthrough,
 * TermCards, DoDont, Checkpoint) keep their per-card accent color but as a
 * tinted left border + light tinted background instead of full gradients —
 * easier on the eyes, consistent rhythm card-to-card, and AA on canvas
 * neutral text.
 */

import clsx from "clsx";
import hljs from "highlight.js/lib/common";
import React from "react";
import {
  Alert,
  Flex,
  Heading as InstUIHeading,
  List as InstUIList,
  Pill,
  Text,
  View,
} from "@instructure/ui";
import {
  User,
  Clock,
  Search,
  BookOpen,
  CheckCircle2,
  Brain,
  BarChart3,
  Play,
  Video,
} from "lucide-react";

type WithChildren<T = Record<string, never>> = React.PropsWithChildren<T>;
type HeadingTagName = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
type DialogueMatch = { speaker: string; message: string };

/* ────────────────────────────────────────────────────────────────────
   Theme tokens for callouts + accented cards. We pick a small set of
   tones (info/sky, success/emerald, warning/amber, danger/rose, plus
   the educational tones indigo/violet/emerald/sky/amber). Each tone
   carries a border, soft background, and icon background so cards
   feel different without using gradients.
   ──────────────────────────────────────────────────────────────────── */

type Tone =
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "indigo"
  | "violet"
  | "amber"
  | "sky"
  | "emerald"
  | "slate";

const TONE: Record<
  Tone,
  { border: string; bg: string; iconBg: string; iconFg: string; pill: string }
> = {
  info: {
    border: "#9CC5E6",
    bg: "#EDF5FC",
    iconBg: "#9CC5E6",
    iconFg: "#0F5A99",
    pill: "primary",
  },
  success: {
    border: "#A8DFB4",
    bg: "#E4F2E8",
    iconBg: "#A8DFB4",
    iconFg: "#0B7B3E",
    pill: "success",
  },
  warning: {
    border: "#F8D9BB",
    bg: "#FFEDDA",
    iconBg: "#F8D9BB",
    iconFg: "#7A5A18",
    pill: "warning",
  },
  danger: {
    border: "#F4C4C7",
    bg: "#FCE4E5",
    iconBg: "#F4C4C7",
    iconFg: "#A8323F",
    pill: "danger",
  },
  indigo: {
    border: "#C7D2FE",
    bg: "#EEF2FF",
    iconBg: "#6366F1",
    iconFg: "#FFFFFF",
    pill: "primary",
  },
  violet: {
    border: "#DDD6FE",
    bg: "#F5F3FF",
    iconBg: "#8B5CF6",
    iconFg: "#FFFFFF",
    pill: "primary",
  },
  amber: {
    border: "#FDE68A",
    bg: "#FFFBEB",
    iconBg: "#F59E0B",
    iconFg: "#FFFFFF",
    pill: "warning",
  },
  sky: {
    border: "#BAE6FD",
    bg: "#F0F9FF",
    iconBg: "#0EA5E9",
    iconFg: "#FFFFFF",
    pill: "primary",
  },
  emerald: {
    border: "#A7F3D0",
    bg: "#ECFDF5",
    iconBg: "#10B981",
    iconFg: "#FFFFFF",
    pill: "success",
  },
  slate: {
    border: "#E2E8F0",
    bg: "#F8FAFC",
    iconBg: "#475569",
    iconFg: "#FFFFFF",
    pill: "primary",
  },
};

const TREND_SYMBOL: Record<string, string> = {
  up: "▲",
  down: "▼",
  neutral: "◆",
};

const DIALOGUE_NON_SPEAKER_WORDS = new Set([
  "goal",
  "goals",
  "task",
  "tasks",
  "note",
  "notes",
  "tip",
  "tips",
  "step",
  "steps",
  "owner",
  "owners",
  "tool",
  "tools",
  "phase",
  "action",
  "actions",
  "when",
  "where",
  "why",
]);

/* ─── Helpers ───────────────────────────────────────────────────── */

const flattenChildren = (children: React.ReactNode): string => {
  if (
    children === null ||
    children === undefined ||
    typeof children === "boolean"
  ) {
    return "";
  }
  if (typeof children === "string") return children;
  if (typeof children === "number") return String(children);
  if (Array.isArray(children)) {
    return children.map(flattenChildren).join("\n");
  }
  if (React.isValidElement(children)) {
    const element = children as React.ReactElement<{
      children?: React.ReactNode;
    }>;
    return flattenChildren(element.props.children);
  }
  return "";
};

const CHECKLIST_PATTERN = /^\s*\[( |x|X)\]\s+(.+)$/;
const CHECKLIST_EMOJI_DONE_PATTERN = /^\s*(?:✅|☑️|☑|✔️|✓)\s+(.+)$/;
const CHECKLIST_EMOJI_PENDING_PATTERN = /^\s*(?:⬜|◻️|☐)\s+(.+)$/;

function detectDialogueLine(text: string): DialogueMatch | null {
  const normalized = text.replace(/\s+/g, " ").trim();
  const match = normalized.match(
    /^([A-Za-z][A-Za-z0-9.'&/-]*(?:\s+[A-Za-z0-9.'&/-]+){0,2})\s*:\s+(.+)$/,
  );
  if (!match) return null;

  const speaker = match[1].trim();
  if (DIALOGUE_NON_SPEAKER_WORDS.has(speaker.toLowerCase())) {
    return null;
  }

  return { speaker, message: match[2].trim() };
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

function highlight(value: string, language?: string | null) {
  try {
    if (language && hljs.getLanguage(language)) {
      return hljs.highlight(value, { language }).value;
    }
    return hljs.highlightAuto(value).value;
  } catch {
    return escapeHtml(value);
  }
}

/* ─── Shared accented-card chrome ───────────────────────────────── */

function AccentCard({
  tone,
  icon,
  title,
  subtitle,
  children,
  dashed = false,
}: WithChildren<{
  tone: Tone;
  icon?: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  dashed?: boolean;
}>) {
  const t = TONE[tone];
  return (
    <View
      as="section"
      display="block"
      borderRadius="medium"
      padding="0"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      // Tone-accented left edge. No shadow — Document's gap owns the
      // visual rhythm between cards.
      style={{
        borderLeftWidth: dashed ? 0 : 3,
        borderLeftColor: t.border,
        borderLeftStyle: dashed ? undefined : "solid",
        ...(dashed
          ? { borderStyle: "dashed", borderColor: t.border }
          : {}),
      }}
    >
      {title ? (
        <View
          as="header"
          display="block"
          padding="x-small medium"
          borderWidth="0 0 small 0"
          borderColor="primary"
          style={{ background: t.bg }}
        >
          <Flex alignItems="center" gap="small">
            {icon ? (
              <Flex.Item shouldShrink={false}>
                <span
                  className="flex size-7 items-center justify-center rounded-md"
                  style={{ background: t.iconBg, color: t.iconFg }}
                  aria-hidden
                >
                  {icon}
                </span>
              </Flex.Item>
            ) : null}
            <Flex.Item shouldGrow shouldShrink>
              <InstUIHeading level="h3" variant="titleCardMini">
                {title}
              </InstUIHeading>
              {subtitle ? (
                <Text size="small" color="secondary">
                  {subtitle}
                </Text>
              ) : null}
            </Flex.Item>
          </Flex>
        </View>
      ) : null}
      <View as="div" display="block" padding="small medium">
        {children}
      </View>
    </View>
  );
}

/* ─── Block-level Markdoc components ────────────────────────────── */

function Document({ children }: WithChildren) {
  // InstUI Flex owns the document's vertical rhythm — every direct child
  // sits at the same gap regardless of element type. No more competing
  // `space-y` + per-block `my-*` + `margin="medium 0"` stacking that
  // produced uneven gutters between paragraphs/headings/cards.
  const items = React.Children.toArray(children).filter(
    (child) => child !== null && child !== undefined,
  );
  return (
    <View as="article" display="block">
      <Flex direction="column" gap="medium" alignItems="stretch">
        {items.map((child, index) => (
          <Flex.Item key={index} overflowY="visible" overflowX="visible">
            {child}
          </Flex.Item>
        ))}
      </Flex>
    </View>
  );
}

function Paragraph({ children }: WithChildren) {
  // If the paragraph contains block children (lists, tables, cards), it
  // can't be wrapped in a <p> — that breaks HTML validity. Either way,
  // no per-block margin: Document's Flex gap owns rhythm.
  if (hasBlockChildren(children)) {
    return (
      <Text as="div" size="medium" lineHeight="default">
        {children}
      </Text>
    );
  }
  return (
    <Text as="p" size="medium" lineHeight="default">
      {children}
    </Text>
  );
}

function Heading({
  level,
  children,
}: WithChildren<{ level: number; id?: string }>) {
  const safe = Math.min(Math.max(level, 1), 6);
  // Map Markdoc H1–H6 to InstUI Heading variants so type scale lives in
  // the canvas theme, not in this file. No wrapper margin — Document's
  // Flex gap handles spacing.
  const variant =
    safe === 1
      ? "titlePageDesktop"
      : safe === 2
        ? "titleSection"
        : safe === 3
          ? "titleCardLarge"
          : safe === 4
            ? "titleCardSection"
            : safe === 5
              ? "titleCardMini"
              : "label";
  const Tag = `h${safe}` as HeadingTagName;
  return (
    <InstUIHeading level={Tag} variant={variant}>
      {children}
    </InstUIHeading>
  );
}

function List({ ordered, children }: WithChildren<{ ordered?: boolean }>) {
  // No outer margin — Document Flex gap owns spacing.
  return (
    <InstUIList
      as={ordered ? "ol" : "ul"}
      size="medium"
      isUnstyled={false}
      margin="0 0 0 medium"
    >
      {children}
    </InstUIList>
  );
}

function ListItem({ children }: WithChildren) {
  const flattened = flattenChildren(children).replace(/\s+/g, " ").trim();
  const checklistBracket = flattened.match(CHECKLIST_PATTERN);
  const checklistEmojiDone = flattened.match(CHECKLIST_EMOJI_DONE_PATTERN);
  const checklistEmojiPending = flattened.match(
    CHECKLIST_EMOJI_PENDING_PATTERN,
  );

  // Checklist items render as a checkbox-tile (still a <li> with list-style:none).
  if (checklistBracket || checklistEmojiDone || checklistEmojiPending) {
    const isChecked =
      checklistBracket?.[1]?.toLowerCase() === "x" ||
      Boolean(checklistEmojiDone);
    const label =
      checklistBracket?.[2] ??
      checklistEmojiDone?.[1] ??
      checklistEmojiPending?.[1] ??
      flattened;
    return (
      <InstUIList.Item>
        <View
          as="div"
          display="block"
          borderWidth="small"
          borderColor="primary"
          borderRadius="medium"
          padding="x-small small"
          background="secondary"
        >
          <Flex alignItems="start" gap="x-small">
            <Flex.Item shouldShrink={false}>
              <span
                aria-hidden
                className={clsx(
                  "mt-0.5 inline-flex size-5 items-center justify-center rounded-md border text-[0.7rem] font-bold",
                  isChecked
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : "border-slate-300 bg-white text-transparent",
                )}
              >
                {isChecked ? "✓" : ""}
              </span>
            </Flex.Item>
            <Flex.Item shouldGrow shouldShrink>
              <Text size="medium">{label}</Text>
            </Flex.Item>
          </Flex>
        </View>
      </InstUIList.Item>
    );
  }

  // Dialogue items render as a small Pill + message inside an InstUI View.
  const dialogue = detectDialogueLine(flattened);
  if (dialogue) {
    return (
      <InstUIList.Item>
        <View
          as="div"
          display="block"
          borderWidth="small"
          borderColor="primary"
          borderRadius="medium"
          padding="x-small small"
          background="primary"
        >
          <Flex direction="column" gap="xx-small">
            <Flex.Item>
              <Pill color="success">{dialogue.speaker}</Pill>
            </Flex.Item>
            <Flex.Item>
              <Text size="medium">{dialogue.message}</Text>
            </Flex.Item>
          </Flex>
        </View>
      </InstUIList.Item>
    );
  }

  return (
    <InstUIList.Item>
      <Text size="medium">{children}</Text>
    </InstUIList.Item>
  );
}

function PullQuote({ children }: WithChildren) {
  const flattened = flattenChildren(children).trim();
  const dialogue = detectDialogueLine(flattened);
  if (dialogue) {
    return (
      <AccentCard tone="emerald">
        <div className="flex flex-col gap-1">
          <Pill color="success">{dialogue.speaker}</Pill>
          <Text size="medium">{dialogue.message}</Text>
        </div>
      </AccentCard>
    );
  }
  return (
    <View
      as="blockquote"
      display="block"
      borderRadius="medium"
      borderWidth="0 0 0 large"
      borderColor="brand"
      padding="small medium"
      background="secondary"
    >
      <Text size="medium">
        <em>{children}</em>
      </Text>
    </View>
  );
}

function Divider() {
  return (
    <View
      as="div"
      display="block"
      borderWidth="small 0 0 0"
      borderColor="primary"
    />
  );
}

function Link({
  href,
  title,
  children,
}: WithChildren<{ href: string; title?: string }>) {
  const isAnchor = href.startsWith("#");
  // Render an <a> with canvas brand colour. InstUI's Link wraps a router
  // link; here we want plain anchors with target=_blank semantics for
  // external URLs.
  return (
    <a
      href={href}
      title={title}
      className="font-semibold text-[#0056D2] underline decoration-[0.08em] underline-offset-4 transition hover:text-[#003E9C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0056D2]/40"
      target={isAnchor ? undefined : "_blank"}
      rel={isAnchor ? undefined : "noreferrer"}
    >
      {children}
    </a>
  );
}

type ImageAlign = "left" | "right" | "center" | "full" | "side";

const IMAGE_ALIGN_STYLES: Record<ImageAlign, string> = {
  left: "float-left mr-5 mb-5 mt-2 w-full max-w-[19rem] sm:max-w-[21rem]",
  right: "float-right ml-5 mb-5 mt-2 w-full max-w-[19rem] sm:max-w-[21rem]",
  side: "float-right ml-5 mb-5 mt-2 w-full max-w-[19rem] sm:max-w-[21rem]",
  center: "mx-auto my-6 w-full max-w-2xl clear-both",
  full: "my-6 w-full clear-both",
};

function Image({
  src,
  alt,
  title,
  align = "full",
}: {
  src: string;
  alt?: string;
  title?: string;
  align?: ImageAlign;
}) {
  const layoutClass = IMAGE_ALIGN_STYLES[align] ?? IMAGE_ALIGN_STYLES.center;
  return (
    <View
      as="figure"
      display="block"
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      background="primary"
      // Tailwind float utilities for image alignment — InstUI doesn't
      // expose float, so we delegate to the wrapper.
      elementRef={undefined}
    >
      <div className={layoutClass}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt ?? ""}
          className="h-auto max-h-96 w-full rounded-t-[6px] object-cover"
        />
        {title ? (
          <View
            as="figcaption"
            display="block"
            padding="x-small medium"
            borderWidth="small 0 0 0"
            borderColor="primary"
          >
            <Text size="small" color="secondary">
              {title}
            </Text>
          </View>
        ) : null}
      </div>
    </View>
  );
}

function InlineCode({ children }: WithChildren) {
  return (
    <code className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[0.92em] text-slate-900 dark:bg-slate-800 dark:text-slate-100">
      {children}
    </code>
  );
}

function Fence({ children, language }: WithChildren<{ language?: string }>) {
  const raw = flattenChildren(children);
  const highlighted = highlight(raw, language);
  return (
    <View
      as="div"
      display="block"
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      background="secondary"
      overflowX="auto"
    >
      <pre className="px-5 py-4 text-[0.9rem] leading-relaxed">
        <code dangerouslySetInnerHTML={{ __html: highlighted }} />
      </pre>
    </View>
  );
}

function Table({ children }: WithChildren) {
  return (
    <View
      as="div"
      display="block"
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      background="primary"
      overflowX="auto"
    >
      <table className="min-w-full divide-y divide-[#E8EAEC] text-left text-[14px] leading-relaxed">
        {children}
      </table>
    </View>
  );
}

function TableHead({ children }: WithChildren) {
  return (
    <thead className="bg-[#F8F9FA] text-left text-[12px] font-semibold uppercase tracking-wider text-[#6B7780]">
      {children}
    </thead>
  );
}

function TableBody({ children }: WithChildren) {
  return (
    <tbody className="divide-y divide-[#E8EAEC] text-[14px] text-[#2D3B45]">
      {children}
    </tbody>
  );
}

function TableRow({ children }: WithChildren) {
  return (
    <tr className="transition-colors hover:bg-[#F8F9FA]/60">{children}</tr>
  );
}

function TableHeaderCell({ children }: WithChildren) {
  return (
    <th className="px-5 py-3 text-[12px] font-semibold tracking-wide text-[#6B7780]">
      {children}
    </th>
  );
}

function TableCell({ children }: WithChildren) {
  return <td className="px-5 py-3 text-[#2D3B45]">{children}</td>;
}

function Strong({ children }: WithChildren) {
  return (
    <Text weight="bold" color="primary">
      {children}
    </Text>
  );
}

function Emphasis({ children }: WithChildren) {
  return <em className="font-medium">{children}</em>;
}

/* ─── Rich content cards ────────────────────────────────────────── */

function Callout({
  type = "info",
  title,
  children,
}: WithChildren<{ type?: string; title?: string }>) {
  // For type=info/success/warning/danger we can lean on InstUI Alert which
  // handles colour, screen-reader role, and dismiss affordances. For other
  // types (mostly unused) fall back to the accented card.
  const variant =
    type === "success"
      ? "success"
      : type === "warning"
        ? "warning"
        : type === "danger"
          ? "error"
          : "info";
  return (
    <Alert
      variant={variant as "info" | "success" | "warning" | "error"}
      margin="0"
      renderCloseButtonLabel={undefined}
    >
      {title ? (
        <View as="div" display="block" margin="0 0 xx-small 0">
          <Text weight="bold">{title}</Text>
        </View>
      ) : null}
      <Flex direction="column" gap="xx-small" alignItems="stretch">
        {React.Children.toArray(children)
          .filter((c) => c !== null && c !== undefined)
          .map((c, i) => (
            <Flex.Item key={i}>{c}</Flex.Item>
          ))}
      </Flex>
    </Alert>
  );
}

function AudioPlayer({ src, title }: { src: string; title?: string }) {
  return (
    <AccentCard
      tone="slate"
      icon={<Play className="h-5 w-5" />}
      title={title}
    >
      <audio controls src={src} className="w-full" preload="none">
        Your browser does not support the audio element.
      </audio>
    </AccentCard>
  );
}

function VideoPlayer({
  src,
  title,
  caption,
  poster,
}: {
  src: string;
  title?: string;
  caption?: string;
  poster?: string;
}) {
  return (
    <AccentCard
      tone="slate"
      icon={<Video className="h-5 w-5" />}
      title={title}
    >
      <video
        controls
        poster={poster}
        className="w-full rounded-md border border-[#E8EAEC]"
      >
        <source src={src} />
        Your browser does not support the video tag.
      </video>
      {caption ? (
        <div className="mt-3">
          <Text size="small" color="secondary">
            {caption}
          </Text>
        </div>
      ) : null}
    </AccentCard>
  );
}

function StatBlock({
  label,
  value,
  change,
  trend = "neutral",
}: {
  label: string;
  value: string;
  change?: string;
  trend?: string;
}) {
  return (
    <AccentCard
      tone="slate"
      icon={<BarChart3 className="h-5 w-5" />}
      title={label}
    >
      <Text size="x-large" weight="bold">
        {value}
      </Text>
      {change ? (
        <div className="mt-2 flex items-center gap-1.5">
          <span className="font-mono text-emerald-500">
            {TREND_SYMBOL[trend] ?? TREND_SYMBOL.neutral}
          </span>
          <Text size="small" color="secondary">
            {change}
          </Text>
        </div>
      ) : null}
    </AccentCard>
  );
}

function CtaPanel({
  children,
}: WithChildren<{
  href?: string;
  label?: string;
  subtext?: string;
}>) {
  // Intentionally renders nothing — the CTA panel is redundant in the
  // description scene because the user navigates via the sidebar / scene
  // controls, not inline links.
  void children;
  return null;
}

function SpotlightCard({
  eyebrow,
  title,
  meta,
  children,
}: WithChildren<{ eyebrow?: string; title: string; meta?: string }>) {
  return (
    <AccentCard
      tone="emerald"
      title={
        <div className="space-y-1">
          {eyebrow ? <Pill color="success">{eyebrow}</Pill> : null}
          <span>{title}</span>
        </div>
      }
      subtitle={meta}
    >
      {children}
    </AccentCard>
  );
}

/* ─── Educational custom tags ───────────────────────────────────── */

function RoleSnapshot({
  title,
  role,
  purpose,
  children,
}: WithChildren<{ title?: string; role?: string; purpose?: string }>) {
  return (
    <AccentCard
      tone="indigo"
      icon={<User className="h-5 w-5" />}
      title={title ?? "Your Role"}
      subtitle={role}
    >
      <Flex direction="column" gap="x-small" alignItems="stretch">
        {purpose ? (
          <Flex.Item>
            <View
              as="div"
              display="block"
              borderRadius="medium"
              padding="x-small small"
              style={{ background: TONE.indigo.bg }}
            >
              <Flex direction="column" gap="xx-small">
                <Flex.Item>
                  <Pill color="primary">Purpose</Pill>
                </Flex.Item>
                <Flex.Item>
                  <Text size="medium">{purpose}</Text>
                </Flex.Item>
              </Flex>
            </View>
          </Flex.Item>
        ) : null}
        <Flex.Item>
          <Text size="medium">{children}</Text>
        </Flex.Item>
      </Flex>
    </AccentCard>
  );
}

function DayFlow({ title, children }: WithChildren<{ title?: string }>) {
  return (
    <AccentCard
      tone="amber"
      icon={<Clock className="h-5 w-5" />}
      title={title ?? "A Typical Planning Flow"}
    >
      <Text size="medium">{children}</Text>
    </AccentCard>
  );
}

function ScenarioWalkthrough({
  title,
  scenario,
  children,
}: WithChildren<{ title?: string; scenario?: string }>) {
  return (
    <AccentCard
      tone="emerald"
      icon={<Search className="h-5 w-5" />}
      title={title ?? "Scenario Walkthrough"}
      subtitle={scenario}
    >
      <Text size="medium">{children}</Text>
    </AccentCard>
  );
}

function TermCards({ title, children }: WithChildren<{ title?: string }>) {
  // Two-column grid was halving every line — card width inside a 48rem
  // article minus sidebar leaves ~280px per col, which wraps text every
  // ~4 words. Single column gives terms their full measure; long lists
  // are still scannable thanks to the bolded term prefix in each entry.
  return (
    <AccentCard
      tone="violet"
      icon={<BookOpen className="h-5 w-5" />}
      title={title ?? "Key Terms"}
    >
      <Flex direction="column" gap="x-small" alignItems="stretch">
        {React.Children.toArray(children).map((c, i) => (
          <Flex.Item key={i}>{c}</Flex.Item>
        ))}
      </Flex>
    </AccentCard>
  );
}

function DoDont({ title, children }: WithChildren<{ title?: string }>) {
  return (
    <AccentCard
      tone="slate"
      icon={<CheckCircle2 className="h-5 w-5" />}
      title={title ?? "Do & Don’t"}
    >
      <div className="divide-y divide-[#E8EAEC]">{children}</div>
    </AccentCard>
  );
}

function Checkpoint({
  title,
  prompt,
  children,
}: WithChildren<{ title?: string; prompt?: string }>) {
  return (
    <AccentCard
      tone="sky"
      icon={<Brain className="h-5 w-5" />}
      title={title ?? "Quick Check"}
      dashed
    >
      <Flex direction="column" gap="x-small" alignItems="stretch">
        {prompt ? (
          <Flex.Item>
            <View
              as="div"
              display="block"
              borderRadius="medium"
              padding="x-small small"
              style={{ background: TONE.sky.bg }}
            >
              <Text size="medium">
                <em>&ldquo;{prompt}&rdquo;</em>
              </Text>
            </View>
          </Flex.Item>
        ) : null}
        <Flex.Item>
          <Text size="medium">{children}</Text>
        </Flex.Item>
      </Flex>
    </AccentCard>
  );
}

/* ─── Exports + block-detection ─────────────────────────────────── */

export const descriptionMarkdocComponents = {
  Document,
  Paragraph,
  Heading,
  List,
  ListItem,
  PullQuote,
  Divider,
  Link,
  Image,
  InlineCode,
  Fence,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableHeaderCell,
  TableCell,
  Strong,
  Emphasis,
  Callout,
  AudioPlayer,
  VideoPlayer,
  StatBlock,
  CtaPanel,
  SpotlightCard,
  RoleSnapshot,
  DayFlow,
  ScenarioWalkthrough,
  TermCards,
  DoDont,
  Checkpoint,
};

type BlockComponent = React.ComponentType<unknown>;

const blockChildComponents: BlockComponent[] = [
  Image as BlockComponent,
  Table as BlockComponent,
  Fence as BlockComponent,
  List as BlockComponent,
  ListItem as BlockComponent,
  PullQuote as BlockComponent,
  Divider as BlockComponent,
  Callout as BlockComponent,
  AudioPlayer as BlockComponent,
  VideoPlayer as BlockComponent,
  StatBlock as BlockComponent,
  CtaPanel as BlockComponent,
  SpotlightCard as BlockComponent,
  RoleSnapshot as BlockComponent,
  DayFlow as BlockComponent,
  ScenarioWalkthrough as BlockComponent,
  TermCards as BlockComponent,
  DoDont as BlockComponent,
  Checkpoint as BlockComponent,
];

const BLOCK_CHILD_COMPONENTS = new Set<BlockComponent>(blockChildComponents);

const BLOCK_CHILD_NATIVE_TAGS = new Set([
  "div",
  "figure",
  "table",
  "ul",
  "ol",
  "pre",
  "video",
  "audio",
  "blockquote",
]);

function hasBlockChildren(children: React.ReactNode): boolean {
  return React.Children.toArray(children).some((child) => {
    if (child === null || child === undefined) {
      return false;
    }

    if (React.isValidElement(child)) {
      const element = child as React.ReactElement<{
        children?: React.ReactNode;
      }>;

      if (element.type === React.Fragment) {
        return hasBlockChildren(element.props.children);
      }

      if (typeof element.type === "string") {
        return BLOCK_CHILD_NATIVE_TAGS.has(element.type);
      }

      return BLOCK_CHILD_COMPONENTS.has(element.type as BlockComponent);
    }

    return false;
  });
}
