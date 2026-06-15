import React from "react";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { Bin, Item } from "./types";
import { DraggableItem } from "./DraggableItem";

interface DroppableBinProps {
  bin: Bin;
  items: Item[];
  onSpeak?: (text: string) => void;
  isDragging?: boolean;
  isOriginBin?: boolean;
  onHoverChange?: (binId: string, isOver: boolean) => void;
  hoveredItemId?: string | null;
  feedbackByItemId?: Record<string, "correct" | "incorrect">;
}

export function DroppableBin({
  bin,
  items,
  onSpeak,
  isDragging = false,
  isOriginBin = false,
  onHoverChange,
  hoveredItemId,
  feedbackByItemId,
}: DroppableBinProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: bin.id,
  });
  React.useEffect(() => {
    onHoverChange?.(bin.id, isOver);
  }, [bin.id, isOver, onHoverChange]);
  // Item cards are now compact (small side-thumb + label, ~64px tall) so
  // the bin can pack more rows in the same space without ballooning.
  const estimatedItemHeight = 64;
  const baseMinHeight = Math.max(
    320,
    200 + items.length * (estimatedItemHeight + 12),
  );
  const showPlaceholder = isOver;
  const shouldEmphasizeOutline = isOver || (isDragging && !isOriginBin);
  const containerMinHeight =
    baseMinHeight + (showPlaceholder ? estimatedItemHeight * 0.6 : 0);
  const zIndex = shouldEmphasizeOutline ? 30 : 1;
  const placeholderIndex =
    showPlaceholder && hoveredItemId
      ? items.findIndex((item) => item.id === hoveredItemId)
      : -1;
  const renderPlaceholderAtEnd = showPlaceholder && placeholderIndex === -1;
  const renderPlaceholder = (keySuffix: string) => (
    <div
      key={`placeholder-${bin.id}-${keySuffix}`}
      className="flex h-20 items-center justify-center rounded-lg border-2 border-dashed border-slate-200 bg-slate-50/50 text-sm font-medium text-slate-400 transition-all duration-150"
      aria-hidden="true"
    >
      Release to add here
    </div>
  );
  return (
    <div
      ref={setNodeRef}
      className={`
        ${bin.bgColor ?? "bg-white"} ${bin.borderColor ?? "border-slate-200"}
        relative flex h-full flex-col rounded-md border p-4 transition-all duration-200
        ${
          shouldEmphasizeOutline
            ? "ring-2 ring-slate-900/5 border-slate-300 bg-slate-50/50"
            : "hover:border-slate-300"
        }
      `}
      style={{
        minHeight: containerMinHeight,
        transformOrigin: "center top",
        zIndex,
      }}
    >
      <div
        aria-hidden="true"
        className={`
          pointer-events-none absolute inset-3 rounded-lg transition-opacity duration-200
         
        `}
        //  ${shouldEmphasize ? "opacity-100" : "opacity-0"}
      />
      <div className="flex items-center justify-between mb-3">
        <h3
          className={`text-sm font-semibold ${bin.color ?? "text-slate-900"}`}
        >
          {bin.name}
        </h3>
        <span className="inline-flex items-center justify-center h-6 min-w-[1.5rem] px-2 text-xs font-medium text-slate-500 bg-slate-100 rounded-full">
          {items.length}
        </span>
      </div>
      <SortableContext
        items={items.map((item) => item.id)}
        strategy={verticalListSortingStrategy}
      >
        <div
          className="flex flex-1 flex-col pb-6 transition-all duration-200 ease-out"
          style={{
            minHeight:
              baseMinHeight * 0.55 +
              (showPlaceholder ? estimatedItemHeight * 0.6 : 0),
            paddingBottom: showPlaceholder ? estimatedItemHeight * 0.35 : 24,
            rowGap: showPlaceholder ? 24 : 12,
          }}
        >
          {items.length === 0 ? (
            <div className="flex h-full items-center justify-center rounded-lg border-2 border-dashed border-slate-300 py-12 text-center">
              <p className="text-sm text-slate-400">Drop items here</p>
            </div>
          ) : (
            <>
              {items.map((item, index) => (
                <React.Fragment key={item.id}>
                  {showPlaceholder &&
                    placeholderIndex === index &&
                    renderPlaceholder(`between-${index}`)}
                  <DraggableItem
                    item={item}
                    onSpeak={onSpeak}
                    feedbackState={feedbackByItemId?.[item.id] ?? null}
                    locked
                  />
                </React.Fragment>
              ))}
            </>
          )}
          {renderPlaceholderAtEnd && renderPlaceholder("end")}
        </div>
      </SortableContext>
    </div>
  );
}
