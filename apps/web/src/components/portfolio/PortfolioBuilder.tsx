"use client";

import { useState, useTransition, useCallback, useEffect, useRef } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragStartEvent,
  DragCancelEvent,
  DragOverlay,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Pill, Tabs, Flex, Text } from "@instructure/ui";
import { ListOrdered, Sparkles } from "lucide-react";
import { removePortfolioItem, toggleFeatured, reorderPortfolioItems } from "@/lib/portfolio/actions";
import { PortfolioItemCard } from "./PortfolioItemCard";
import { AutoSuggestPanel } from "./AutoSuggestPanel";
import type { PortfolioItem, PortfolioSuggestion } from "@/lib/portfolio/types";
import { toast } from "sonner";

// ─── Sortable item wrapper ─────────────────────────────────

function SortablePortfolioItem({
  item,
  onRemove,
  onToggleFeatured,
}: {
  item: PortfolioItem;
  onRemove: (id: string) => void;
  onToggleFeatured: (id: string, featured: boolean) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <PortfolioItemCard
        item={item}
        isDragging={isDragging}
        dragHandleProps={{ ...attributes, ...listeners }}
        onRemove={onRemove}
        onToggleFeatured={onToggleFeatured}
      />
    </div>
  );
}

// ─── Builder ──────────────────────────────────────────────

interface PortfolioBuilderProps {
  items: PortfolioItem[];
  suggestions: PortfolioSuggestion[];
  onItemsChange: (items: PortfolioItem[]) => void;
}

export function PortfolioBuilder({ items, suggestions, onItemsChange }: PortfolioBuilderProps) {
  const [localItems, setLocalItems] = useState<PortfolioItem[]>(items);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"all" | "featured">("all");
  const [, startTransition] = useTransition();
  const mutationQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    setLocalItems(items);
  }, [items]);

  const updateItems = useCallback(
    (updated: PortfolioItem[]) => {
      setLocalItems(updated);
      onItemsChange(updated);
    },
    [onItemsChange]
  );

  const enqueue = useCallback(
    (fn: () => Promise<void>) => {
      mutationQueue.current = mutationQueue.current.then(fn).catch(() => {});
    },
    []
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveId(event.active.id as string);
  }, []);

  const clearActiveId = useCallback(() => setActiveId(null), []);

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      clearActiveId();
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const oldIndex = localItems.findIndex((i) => i.id === active.id);
      const newIndex = localItems.findIndex((i) => i.id === over.id);
      const reordered = arrayMove(localItems, oldIndex, newIndex);

      updateItems(reordered);

      enqueue(async () => {
        const result = await reorderPortfolioItems(reordered.map((i) => i.id));
        if (!result.ok) {
          toast.error("Failed to save order");
          startTransition(async () => {});
        }
      });
    },
    [localItems, updateItems, enqueue, clearActiveId, startTransition]
  );

  const handleRemove = useCallback(
    (id: string) => {
      updateItems(localItems.filter((i) => i.id !== id));

      enqueue(async () => {
        try {
          const result = await removePortfolioItem(id);
          if (!result.ok) {
            toast.error("Failed to remove item");
            setLocalItems((current) => {
              if (current.find((i) => i.id === id)) return current;
              const original = localItems.find((i) => i.id === id);
              if (!original) return current;
              const originalIndex = localItems.findIndex((i) => i.id === id);
              const next = [...current];
              next.splice(originalIndex, 0, original);
              onItemsChange(next);
              return next;
            });
          } else {
            toast.success("Item removed");
          }
        } catch {
          toast.error("Failed to remove item");
        }
      });
    },
    [localItems, updateItems, enqueue, onItemsChange]
  );

  const handleToggleFeatured = useCallback(
    (id: string, featured: boolean) => {
      updateItems(localItems.map((i) => (i.id === id ? { ...i, featured } : i)));

      enqueue(async () => {
        try {
          const result = await toggleFeatured(id, featured);
          if (!result.ok) {
            toast.error("Failed to update item");
            setLocalItems((current) => {
              const next = current.map((i) => (i.id === id ? { ...i, featured: !featured } : i));
              onItemsChange(next);
              return next;
            });
          }
        } catch {
          toast.error("Failed to update item");
          setLocalItems((current) => {
            const next = current.map((i) => (i.id === id ? { ...i, featured: !featured } : i));
            onItemsChange(next);
            return next;
          });
        }
      });
    },
    [localItems, updateItems, enqueue, onItemsChange]
  );

  const activeItem = localItems.find((i) => i.id === activeId);
  const featured = localItems.filter((i) => i.featured);

  return (
    <div className="space-y-4">
      <AutoSuggestPanel suggestions={suggestions} />

      <Tabs
        onRequestTabChange={(_e, { id }) =>
          setActiveTab((id ?? "all") as "all" | "featured")
        }
      >
        <Tabs.Panel
          id="all"
          isSelected={activeTab === "all"}
          renderTitle={
            <Flex gap="x-small" alignItems="center" display="inline-flex">
              <Flex.Item>
                <ListOrdered style={{ width: 14, height: 14 }} />
              </Flex.Item>
              <Flex.Item>All</Flex.Item>
              <Flex.Item>
                <Pill>{String(localItems.length)}</Pill>
              </Flex.Item>
            </Flex>
          }
        >
          {localItems.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-slate-400 text-sm">
              No items yet. Use the suggestions above or add items from your work.
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onDragCancel={clearActiveId as (event: DragCancelEvent) => void}
            >
              <SortableContext
                items={localItems.map((i) => i.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="h-[480px] overflow-y-auto pr-3">
                  <div className="space-y-2">
                    {localItems.map((item) => (
                      <SortablePortfolioItem
                        key={item.id}
                        item={item}
                        onRemove={handleRemove}
                        onToggleFeatured={handleToggleFeatured}
                      />
                    ))}
                  </div>
                </div>
              </SortableContext>

              <DragOverlay>
                {activeItem && <PortfolioItemCard item={activeItem} isDragging readOnly />}
              </DragOverlay>
            </DndContext>
          )}
        </Tabs.Panel>

        <Tabs.Panel
          id="featured"
          isSelected={activeTab === "featured"}
          renderTitle={
            <Flex gap="x-small" alignItems="center" display="inline-flex">
              <Flex.Item>
                <Sparkles style={{ width: 14, height: 14 }} />
              </Flex.Item>
              <Flex.Item>Featured</Flex.Item>
              <Flex.Item>
                <Pill>{String(featured.length)}</Pill>
              </Flex.Item>
            </Flex>
          }
        >
          {featured.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-slate-400 text-sm">
              No featured items. Mark items as featured to highlight them here.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2">
              {featured.map((item) => (
                <PortfolioItemCard
                  key={item.id}
                  item={item}
                  onRemove={handleRemove}
                  onToggleFeatured={handleToggleFeatured}
                />
              ))}
            </div>
          )}
        </Tabs.Panel>
      </Tabs>

      <div className="text-right">
        <Text size="x-small" color="secondary">Drag to reorder</Text>
      </div>
    </div>
  );
}
