"use client";

import { type PlateElementProps, PlateElement } from "platejs/react";
import {
  TableProvider,
  useTableColSizes,
  useTableCellElement,
} from "@platejs/table/react";
import { Heading, Link as InstLink, Text, View } from "@instructure/ui";
import { Clock } from "lucide-react";
import { useCurriculumLessonViewer } from "@/components/curriculum/editor/curriculum-lesson-viewer-context";


// Canvas LMS–aligned tokens (student read path; matches LessonViewClient canvasPrimary).
// Vivid Canvas link blue — picked to match the reference screenshots' link
// color (deep blue, not muted teal). Used by `StudentLinkElement` AND by the
// generic CurriculumViewer-level `[&_a]` rule below.
const CANVAS_LINK = "#0070D2";
const CANVAS_BORDER = "#C7CDD1";
const CANVAS_CELL_SELECTED_BG = "rgba(0, 112, 210, 0.08)";

// ─── Headings ───────────────────────────────────────────────────────────────
// PlateElement renders as a neutral <div> so we avoid a double-heading in DOM
// (e.g. <h2><h2>). InstUI's Heading provides the Canvas-native font scale.

export function StudentH2Element(props: PlateElementProps) {
  const ctx = useCurriculumLessonViewer();
  const mins = ctx?.perSectionMinutes ?? 5;
  // The numbered bubble + accent bar are added by the parent body via CSS
  // counter (see `CurriculumViewer` `studentCanvasBody`). Here we just render
  // the heading + a soft clock chip that floats to the right so each section
  // matches the reference Canvas layout (e.g. "1. Introduction ⏱ 5 min").
  return (
    <PlateElement as="h2" {...props}>
      <span style={{ flex: 1 }}>{props.children}</span>
      <span
        contentEditable={false}
        aria-label={`Estimated reading time: ${mins} minutes`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          background: "#F3F4F6",
          border: "1px solid #E5E7EB",
          borderRadius: 999,
          padding: "3px 10px",
          fontSize: 12,
          color: "#6B7280",
          flexShrink: 0,
          marginLeft: 8,
          fontWeight: 500,
          userSelect: "none",
        }}
      >
        <Clock size={12} aria-hidden />
        {mins} min
      </span>
    </PlateElement>
  );
}

export function StudentH3Element(props: PlateElementProps) {
  return (
    <PlateElement as="div" {...props}>
      <Heading level="h3" margin="medium 0 x-small 0">
        {props.children}
      </Heading>
    </PlateElement>
  );
}

export function StudentH4Element(props: PlateElementProps) {
  return (
    <PlateElement as="div" {...props}>
      <Heading level="h4" margin="small 0 x-small 0">
        {props.children}
      </Heading>
    </PlateElement>
  );
}

// ─── Paragraph ──────────────────────────────────────────────────────────────

export function StudentParagraphElement(props: PlateElementProps) {
  return (
    <PlateElement as="div" {...props}>
      <Text as="p" style={{ lineHeight: 1.75, margin: "0 0 1rem 0" }}>
        {props.children}
      </Text>
    </PlateElement>
  );
}

// ─── Blockquote ─────────────────────────────────────────────────────────────

export function StudentBlockquoteElement(props: PlateElementProps) {
  return (
    <PlateElement as="div" {...props}>
      <View
        as="blockquote"
        borderWidth="0 0 0 large"
        borderColor="brand"
        padding="small medium"
        margin="medium 0"
      >
        <div style={{ fontStyle: "italic" }}>
          <Text color="secondary">{props.children}</Text>
        </div>
      </View>
    </PlateElement>
  );
}

// ─── Lists ──────────────────────────────────────────────────────────────────
// PlateJS list-classic produces ul > li > lic (list item content div).
// We style the native HTML elements directly since InstUI's List component
// doesn't compose cleanly with the nested Plate element tree.

export function StudentBulletedListElement(props: PlateElementProps) {
  return (
    <PlateElement
      as="ul"
      style={{ paddingLeft: 28, marginBottom: 20, marginTop: 4, listStyleType: "disc" }}
      {...props}
    />
  );
}

export function StudentNumberedListElement(props: PlateElementProps) {
  return (
    <PlateElement
      as="ol"
      style={{ paddingLeft: 28, marginBottom: 20, marginTop: 4, listStyleType: "decimal" }}
      {...props}
    />
  );
}

export function StudentListItemElement(props: PlateElementProps) {
  return (
    <PlateElement
      as="li"
      style={{ marginBottom: 8, lineHeight: 1.7 }}
      {...props}
    />
  );
}

export function StudentListItemContentElement(props: PlateElementProps) {
  return <PlateElement as="div" {...props} />;
}

// ─── Horizontal Rule ────────────────────────────────────────────────────────

export function StudentHrElement(props: PlateElementProps) {
  return (
    <PlateElement {...props}>
      <hr
        style={{
          border: "none",
          borderTop: `1px solid ${CANVAS_BORDER}`,
          margin: "28px 0",
        }}
      />
      {props.children}
    </PlateElement>
  );
}

// ─── Table (read-only — no resize handles) ──────────────────────────────────
// Keeps TableProvider + useTableColSizes so authored column widths are
// respected, but drops all ResizeHandle affordances since this is view-only.

function StudentTableElementInner(props: PlateElementProps) {
  const colSizes = useTableColSizes();

  return (
    <PlateElement
      as="div"
      style={{
        overflowX: "auto",
        margin: "24px 0",
        borderRadius: 12,
        border: `1px solid ${CANVAS_BORDER}`,
        boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
        background: "#fff",
      }}
      {...props}
    >
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: 15,
          lineHeight: 1.55,
          tableLayout: "fixed",
        }}
      >
        {colSizes.length > 0 && colSizes.some((s) => s > 0) && (
          <colgroup>
            {colSizes.map((width, i) => (
              <col key={i} style={{ width }} />
            ))}
          </colgroup>
        )}
        <tbody>{props.children}</tbody>
      </table>
    </PlateElement>
  );
}

export function StudentTableElement(props: PlateElementProps) {
  return (
    <TableProvider>
      <StudentTableElementInner {...props} />
    </TableProvider>
  );
}

export function StudentTableRowElement(props: PlateElementProps) {
  return <PlateElement as="tr" {...props} />;
}

export function StudentTableCellElement(props: PlateElementProps) {
  const { width, selected } = useTableCellElement();

  return (
    <PlateElement
      as="td"
      style={{
        border: `1px solid ${CANVAS_BORDER}`,
        padding: "12px 14px",
        verticalAlign: "top",
        textAlign: "left",
        width: width || "auto",
        backgroundColor: selected ? CANVAS_CELL_SELECTED_BG : "#FFFFFF",
      }}
      {...props}
    />
  );
}

export function StudentTableCellHeaderElement(props: PlateElementProps) {
  const { width, selected } = useTableCellElement();

  return (
    <PlateElement
      as="th"
      style={{
        border: `1px solid ${CANVAS_BORDER}`,
        padding: "12px 14px",
        verticalAlign: "top",
        textAlign: "left",
        fontWeight: 600,
        fontSize: 13,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        color: "#2D3B45",
        backgroundColor: selected ? CANVAS_CELL_SELECTED_BG : "#F0F3F4",
        width: width || "auto",
      }}
      {...props}
    />
  );
}

// ─── Link ───────────────────────────────────────────────────────────────────
// Render as a styled <a> so PlateElement's "as" prop works; visually matches
// InstUI's Link via the Canvas link token.
// (InstUI <Link> wraps children in extra DOM that conflicts with Slate's selection.)

export function StudentLinkElement(props: PlateElementProps) {
  return (
    <PlateElement
      as="a"
      style={{ color: CANVAS_LINK, textDecoration: "underline" }}
      {...props}
    />
  );
}

// Keep InstLink imported so the symbol is referenced (helpful for future re-styling).
void InstLink;

// ─── Image (student read-path: float right, constrained width) ──────────────

export function StudentCurriculumImageElement(props: PlateElementProps) {
  const { element } = props;
  const el = element as unknown as {
    url?: string;
    alt?: Array<{ text?: string }>;
    caption?: string;
  };
  const url = el.url ?? "";
  const altText = (el.alt ?? []).map((n) => n.text ?? "").join("");

  return (
    <PlateElement
      as="figure"
      style={{
        float: "right",
        margin: "4px 0 16px 28px",
        // Reference Canvas pages show a friendlier, more prominent
        // illustration. Bumped from 220 → 260 with a soft rounded frame so the
        // hero feels intentional next to the section ribbon.
        maxWidth: 260,
        clear: "right",
        padding: 8,
        background: "#F7FAFD",
        border: "1px solid #E5EEF6",
        borderRadius: 16,
        boxShadow: "0 1px 3px rgba(15, 23, 42, 0.06)",
      }}
      {...props}
    >
      {url && (
        // InstUI `<Img>` wraps in a span that bypassed this <figure>'s
        // `maxWidth: 220`, causing the float to overflow the lesson card.
        // Plate elements need predictable DOM, so we render the raw <img>
        // here with the same Canvas border-radius token that <Img> would apply.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={altText}
          style={{
            width: "100%",
            height: "auto",
            maxHeight: 220,
            borderRadius: 8,
            objectFit: "cover",
            display: "block",
          }}
        />
      )}
      {el.caption && (
        <figcaption
          style={{
            marginTop: 4,
            textAlign: "center",
            fontSize: 11,
            color: "#6B7280",
          }}
        >
          {el.caption}
        </figcaption>
      )}
      {props.children}
    </PlateElement>
  );
}
