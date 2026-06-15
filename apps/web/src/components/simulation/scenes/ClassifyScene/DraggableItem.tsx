import React from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ItemCard } from "./ItemCard";
import { Item } from "./types";

interface DraggableItemProps {
  item: Item;
  onSpeak?: (text: string) => void;
  feedbackState?: "correct" | "incorrect" | null;
  locked?: boolean;
}

export function DraggableItem(props: DraggableItemProps) {
  if (props.locked) {
    return <LockedItem {...props} />;
  }
  return <SortableItem {...props} />;
}

function LockedItem({ item, onSpeak, feedbackState }: DraggableItemProps) {
  return (
    <div className="pointer-events-auto">
      <ItemCard
        item={item}
        onSpeak={onSpeak}
        feedbackState={feedbackState}
        locked
      />
    </div>
  );
}

function SortableItem({ item, onSpeak, feedbackState }: DraggableItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: item.id,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    pointerEvents: isDragging ? ("none" as const) : ("auto" as const),
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
    >
      <ItemCard
        item={item}
        onSpeak={onSpeak}
        isDragging={isDragging}
        feedbackState={feedbackState}
      />
    </div>
  );
}
