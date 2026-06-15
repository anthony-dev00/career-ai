"use client";

import { useRef } from "react";
import { type PlateElementProps, PlateElement } from "platejs/react";
import {
  TableProvider,
  useTableElement,
  useTableSelectionDom,
  useSelectedCells,
  useTableColSizes,
  useTableCellElement,
  useTableCellElementResizable,
} from "@platejs/table/react";
import { ResizeHandle } from "@platejs/resizable";
import { cn } from "@/lib/utils";
import { BlockAiAffordance } from "./elements/BlockAiAffordance";

// ─── Headings ───────────────────────────────────────────────────

export function H2Element(props: PlateElementProps) {
  return (
    <PlateElement
      as="h2"
      className="group relative mt-8 mb-3 text-lg font-semibold tracking-tight text-foreground first:mt-0"
      {...props}
    >
      {props.children}
      <BlockAiAffordance element={props.element} elementType="h2" />
    </PlateElement>
  );
}

export function H3Element(props: PlateElementProps) {
  return (
    <PlateElement
      as="h3"
      className="group relative mt-6 mb-2 text-base font-semibold tracking-tight text-foreground"
      {...props}
    >
      {props.children}
      <BlockAiAffordance element={props.element} elementType="h3" />
    </PlateElement>
  );
}

export function H4Element(props: PlateElementProps) {
  return (
    <PlateElement
      as="h4"
      className="group relative mt-4 mb-2 text-sm font-semibold tracking-tight text-foreground"
      {...props}
    >
      {props.children}
      <BlockAiAffordance element={props.element} elementType="h4" />
    </PlateElement>
  );
}

// ─── Paragraph ──────────────────────────────────────────────────

export function ParagraphElement(props: PlateElementProps) {
  return (
    <PlateElement
      as="p"
      className="group relative mb-3 leading-7 text-foreground [&:last-child]:mb-0"
      {...props}
    >
      {props.children}
      <BlockAiAffordance element={props.element} elementType="paragraph" />
    </PlateElement>
  );
}

// ─── Blockquote ─────────────────────────────────────────────────

export function BlockquoteElement(props: PlateElementProps) {
  return (
    <PlateElement
      as="blockquote"
      className="group relative my-4 border-l-2 border-primary/30 pl-4 italic text-muted-foreground"
      {...props}
    >
      {props.children}
      <BlockAiAffordance element={props.element} elementType="blockquote" />
    </PlateElement>
  );
}

// ─── Lists (list-classic) ───────────────────────────────────────

export function BulletedListElement(props: PlateElementProps) {
  return (
    <PlateElement
      as="ul"
      className="my-3 ml-6 list-disc space-y-1 text-foreground [&_ul]:my-1 [&_ul]:ml-4 [&_ol]:my-1 [&_ol]:ml-4"
      {...props}
    />
  );
}

export function NumberedListElement(props: PlateElementProps) {
  return (
    <PlateElement
      as="ol"
      className="my-3 ml-6 list-decimal space-y-1 text-foreground [&_ul]:my-1 [&_ul]:ml-4 [&_ol]:my-1 [&_ol]:ml-4"
      {...props}
    />
  );
}

export function ListItemElement(props: PlateElementProps) {
  return (
    <PlateElement
      as="li"
      className="leading-7"
      {...props}
    />
  );
}

export function ListItemContentElement(props: PlateElementProps) {
  return <PlateElement as="div" {...props} />;
}

// ─── Horizontal Rule ────────────────────────────────────────────

export function HrElement(props: PlateElementProps) {
  return (
    <PlateElement {...props}>
      <hr className="my-6 border-border" />
      {props.children}
    </PlateElement>
  );
}

// ─── Table ──────────────────────────────────────────────────────

function TableElementInner(props: PlateElementProps) {
  const tableRef = useRef<HTMLTableElement>(null);
  const { marginLeft, props: tableProps } = useTableElement();
  useTableSelectionDom(tableRef);
  useSelectedCells();
  const colSizes = useTableColSizes();

  return (
    <PlateElement
      as="div"
      className="group relative my-5 overflow-x-auto"
      {...props}
    >
      <div style={{ paddingLeft: marginLeft ?? undefined }}>
        <table
          ref={tableRef}
          className="border-collapse text-sm"
          style={{ width: "100%", tableLayout: "fixed" }}
          {...tableProps}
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
      </div>
      <BlockAiAffordance element={props.element} elementType="table" />
    </PlateElement>
  );
}

export function TableElement(props: PlateElementProps) {
  return (
    <TableProvider>
      <TableElementInner {...props} />
    </TableProvider>
  );
}

export function TableRowElement(props: PlateElementProps) {
  return <PlateElement as="tr" {...props} />;
}

export function TableCellElement(props: PlateElementProps) {
  const { width, selected, colIndex, rowIndex, colSpan, minHeight } =
    useTableCellElement();
  const { leftProps, rightProps, bottomProps, hiddenLeft } =
    useTableCellElementResizable({ colIndex, colSpan, rowIndex });

  return (
    <PlateElement
      as="td"
      className={cn(
        "relative border border-border px-3 py-2 text-left align-top text-foreground [&>p]:mb-0",
        selected && "bg-primary/10",
      )}
      style={{ width: width || "auto", minWidth: 48, minHeight: minHeight ?? undefined }}
      {...props}
    >
      {!hiddenLeft && (
        <ResizeHandle
          {...leftProps}
          className="absolute left-0 top-0 z-20 h-full w-1 cursor-col-resize opacity-0 hover:opacity-100 hover:bg-primary/40 transition-opacity"
        />
      )}
      {props.children}
      <ResizeHandle
        {...rightProps}
        className="absolute right-[-2px] top-0 z-20 h-full w-1 cursor-col-resize opacity-0 hover:opacity-100 hover:bg-primary/40 transition-opacity"
      />
      <ResizeHandle
        {...bottomProps}
        className="absolute bottom-[-2px] left-0 z-20 h-1 w-full cursor-row-resize opacity-0 hover:opacity-100 hover:bg-primary/40 transition-opacity"
      />
    </PlateElement>
  );
}

export function TableCellHeaderElement(props: PlateElementProps) {
  const { width, selected, colIndex, rowIndex, colSpan, minHeight } =
    useTableCellElement();
  const { leftProps, rightProps, bottomProps, hiddenLeft } =
    useTableCellElementResizable({ colIndex, colSpan, rowIndex });

  return (
    <PlateElement
      as="th"
      className={cn(
        "relative border border-border bg-secondary/30 px-3 py-2 text-left align-top text-sm font-semibold text-foreground [&>p]:mb-0",
        selected && "bg-primary/10",
      )}
      style={{ width: width || "auto", minWidth: 48, minHeight: minHeight ?? undefined }}
      {...props}
    >
      {!hiddenLeft && (
        <ResizeHandle
          {...leftProps}
          className="absolute left-0 top-0 z-20 h-full w-1 cursor-col-resize opacity-0 hover:opacity-100 hover:bg-primary/40 transition-opacity"
        />
      )}
      {props.children}
      <ResizeHandle
        {...rightProps}
        className="absolute right-[-2px] top-0 z-20 h-full w-1 cursor-col-resize opacity-0 hover:opacity-100 hover:bg-primary/40 transition-opacity"
      />
      <ResizeHandle
        {...bottomProps}
        className="absolute bottom-[-2px] left-0 z-20 h-1 w-full cursor-row-resize opacity-0 hover:opacity-100 hover:bg-primary/40 transition-opacity"
      />
    </PlateElement>
  );
}

// ─── Link ───────────────────────────────────────────────────────

export function LinkElement(props: PlateElementProps) {
  return (
    <PlateElement
      as="a"
      className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
      {...props}
    />
  );
}

// Activity-step and tool-launch renderers live in `elements/` and are wired in
// `plate-config.ts` — do not duplicate them here.
