"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  rectIntersection,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
  DragOverEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { Alert, ScreenReaderContent, SimpleSelect } from "@instructure/ui";
import { Check } from "lucide-react";
import { DraggableItem } from "./DraggableItem";
import { DroppableBin } from "./DroppableBin";
import { ItemCard } from "./ItemCard";
import { Item, Bin } from "./types";
import type { SceneScoreDescriptor } from "@/components/simulation/state/SimulationProvider";
import { useReward } from "react-rewards";
import { useReducedMotion } from "framer-motion";
import type { ClassifyScoreResponse } from "@/lib/scoring/client";

interface ClassifySceneProps {
  items?: Item[];
  bins?: Bin[];
  onClassificationChange?: (items: Item[]) => void;
  onSubmit?: (items: Item[]) => void;
  onComplete?: (items: Item[]) => Promise<void> | void;
  onStateCommit?: (
    items: Item[],
    options?: {
      completed?: boolean;
      previousPlacements?: Record<string, string | null>;
    },
  ) => Promise<void> | void;
  onScoreRequest?: () => Promise<ClassifyScoreResponse | void> | void;
  labels?: {
    itemsHeading?: string;
    submitTitle?: string;
    emptyStateMessage?: string;
  };
  helpTip?: string;
  nextScenePath?: string;
  scoreResult?: ClassifyScoreResponse | null;
  score?: SceneScoreDescriptor;
  initiallyCompleted?: boolean;
  "data-id"?: string;
}

const defaultSubmit = (_payload: Item[]) => {
};

const defaultLabels = {
  itemsHeading: "Items",
  submitTitle: "Complete",
  emptyStateMessage: "All sorted — ready to complete",
};

export function ClassifyScene({
  items: initialItems = [],
  bins = [],
  onClassificationChange,
  onSubmit,
  onComplete,
  onStateCommit,
  onScoreRequest,
  labels,
  scoreResult = null,
  score,
  initiallyCompleted = false,
  "data-id": dataId,
}: ClassifySceneProps) {
  const prefersReducedMotion = useReducedMotion();
  const [items, setItems] = useState<Item[]>(initialItems);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isDraggingItem, setIsDraggingItem] = useState(false);
  const [hoveredBinId, setHoveredBinId] = useState<string | null>(null);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [completionCommitted, setCompletionCommitted] =
    useState(initiallyCompleted);
  // Announcer string for screen readers — updated whenever an item is placed.
  const [placementAnnouncement, setPlacementAnnouncement] = useState("");
  const autoScoreRequestedRef = useRef(false);
  const lastPlacedItemIdRef = useRef<string | null>(null);
  const latestItemsRef = useRef(items);
  useEffect(() => {
    latestItemsRef.current = items;
  }, [items]);
  useEffect(() => {
    setItems(initialItems);
  }, [initialItems]);
  useEffect(() => {
    setCompletionCommitted(initiallyCompleted);
    if (!initiallyCompleted) {
      autoScoreRequestedRef.current = false;
    }
  }, [initiallyCompleted]);
  const itemPlacementMap = useMemo(() => {
    return items.reduce<Record<string, string | null>>((acc, item) => {
      acc[item.id] = item.binId ?? null;
      return acc;
    }, {});
  }, [items]);
  const classifyBreakdown = useMemo(() => {
    if (scoreResult) {
      return {
        type: "classify",
        items: scoreResult.items.map((item) => ({
          itemId: item.itemId,
          assignedBinId: null,
          correctBinId: null,
          accurate: item.correct,
        })),
      };
    }
    if (!score || score.status !== "completed") {
      return null;
    }
    const breakdown = score.breakdown as {
      type?: string;
      items?: Array<{
        itemId: string;
        assignedBinId: string | null;
        correctBinId: string | null;
        accurate: boolean;
      }>;
    } | null;
    if (!breakdown || breakdown.type !== "classify") {
      return null;
    }
    return breakdown;
  }, [score, scoreResult]);
  const hasTriggeredScoreConfettiRef = useRef(false);
  useEffect(() => {
    if (scoreResult) {
      setScoreError(null);
    }
  }, [scoreResult]);
  const fallbackFeedback = useMemo(() => {
    // Don't show any color feedback until we have actual scored results
    return {} as Record<string, "correct" | "incorrect">;
  }, []);
  const feedbackByItemId = useMemo(() => {
    if (scoreResult) {
      return scoreResult.items.reduce<Record<string, "correct" | "incorrect">>(
        (acc, item) => {
          const assigned = itemPlacementMap[item.itemId];
          if (assigned === null || typeof assigned === "undefined") {
            return acc;
          }
          acc[item.itemId] = item.correct ? "correct" : "incorrect";
          return acc;
        },
        {},
      );
    }
    if (!classifyBreakdown?.items) {
      return fallbackFeedback;
    }
    const summary: Record<string, "correct" | "incorrect"> = {};
    classifyBreakdown.items.forEach((entry) => {
      if (entry.assignedBinId === null) {
        return;
      }
      summary[entry.itemId] = entry.accurate ? "correct" : "incorrect";
    });
    return summary;
  }, [classifyBreakdown, fallbackFeedback, itemPlacementMap, scoreResult]);
  const submitHandler = onSubmit ?? defaultSubmit;
  const text = { ...defaultLabels, ...labels };
  const itemLabelIndex = useMemo(() => {
    return items.reduce<Record<string, string>>((acc, item) => {
      acc[item.id] = item.name;
      return acc;
    }, {});
  }, [items]);
  const speak = useCallback((message: string) => {
    if (typeof window === "undefined" || !message) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(message));
  }, []);
  const confettiAnchorId = useMemo(() => {
    const sanitized = (dataId ?? "classify").replace(/[^a-zA-Z0-9_-]/g, "-");
    return `classify-confetti-${sanitized}`;
  }, [dataId]);
  const { reward: triggerClassifyConfetti } = useReward(
    confettiAnchorId,
    "confetti",
    {
      angle: 40,
      spread: 150,
      startVelocity: 45,
      decay: 0.95,
      elementCount: 80,
      lifetime: 300,
      elementSize: 8,
    },
  );
  useEffect(() => {
    if (scoreResult && !hasTriggeredScoreConfettiRef.current) {
      const placedId = lastPlacedItemIdRef.current;
      // Only fire confetti when the *just-placed* item is correct, not any other.
      // For auto-score on completion (no specific item), check if any new correct item exists.
      const justPlacedIsCorrect = placedId
        ? feedbackByItemId[placedId] === "correct"
        : Object.values(feedbackByItemId).some((s) => s === "correct");
      if (justPlacedIsCorrect) {
        hasTriggeredScoreConfettiRef.current = true;
        // Honor prefers-reduced-motion — skip confetti animation.
        if (!prefersReducedMotion) {
          triggerClassifyConfetti();
        }
      }
    }
  }, [
    scoreResult,
    feedbackByItemId,
    triggerClassifyConfetti,
    prefersReducedMotion,
  ]);
  const warnedItemsRef = useRef(new Set<string>());
  const celebratedItemsRef = useRef(new Set<string>());
  const interactedItemsRef = useRef(new Set<string>());

  useEffect(() => {
    interactedItemsRef.current.clear();
    warnedItemsRef.current.clear();
    celebratedItemsRef.current.clear();
    hasTriggeredScoreConfettiRef.current = false;
    lastPlacedItemIdRef.current = null;
  }, [dataId]);
  useEffect(() => {
    const evaluationItems = scoreResult
      ? scoreResult.items.map((entry) => ({
          itemId: entry.itemId,
          accurate: entry.correct,
          hasPlacement: Boolean(itemPlacementMap[entry.itemId]),
        }))
      : (classifyBreakdown?.items?.map((entry) => ({
          itemId: entry.itemId,
          accurate: entry.accurate,
          hasPlacement: entry.assignedBinId !== null,
        })) ?? []);

    if (!evaluationItems.length || interactedItemsRef.current.size === 0) {
      warnedItemsRef.current.clear();
      celebratedItemsRef.current.clear();
      return;
    }

    evaluationItems.forEach((entry) => {
      if (!interactedItemsRef.current.has(entry.itemId)) {
        return;
      }
      if (!entry.hasPlacement) {
        warnedItemsRef.current.delete(entry.itemId);
        celebratedItemsRef.current.delete(entry.itemId);
        return;
      }
      if (!entry.accurate) {
        if (!warnedItemsRef.current.has(entry.itemId)) {
          warnedItemsRef.current.add(entry.itemId);
        }
        celebratedItemsRef.current.delete(entry.itemId);
      } else {
        warnedItemsRef.current.delete(entry.itemId);
        if (!celebratedItemsRef.current.has(entry.itemId)) {
          celebratedItemsRef.current.add(entry.itemId);
        }
      }
    });
  }, [
    classifyBreakdown,
    celebratedItemsRef,
    itemLabelIndex,
    itemPlacementMap,
    scoreResult,
  ]);
  useEffect(() => {
    if (!completionCommitted) {
      return;
    }
    if (!onScoreRequest) {
      return;
    }
    if (autoScoreRequestedRef.current) {
      return;
    }
    const hasServerFeedback =
      Boolean(scoreResult) ||
      (score?.status === "completed" &&
        Boolean(classifyBreakdown?.items?.length));
    if (hasServerFeedback) {
      autoScoreRequestedRef.current = true;
      return;
    }
    const scoreInFlight =
      score?.status === "running" || score?.status === "pending";
    if (scoreInFlight) {
      return;
    }
    autoScoreRequestedRef.current = true;
    setScoreError(null);
    hasTriggeredScoreConfettiRef.current = false;
    void (async () => {
      try {
        await onScoreRequest();
      } catch (error) {
        setScoreError(
          error instanceof Error
            ? error.message
            : "We couldn't score that placement.",
        );
        autoScoreRequestedRef.current = false;
      }
    })();
  }, [
    classifyBreakdown?.items?.length,
    completionCommitted,
    onScoreRequest,
    score?.status,
    scoreResult,
  ]);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const persistAndScore = useCallback(
    async (
      nextItems: Item[],
      options?: {
        completed?: boolean;
        previousPlacements?: Record<string, string | null>;
      },
    ) => {
      try {
        if (onStateCommit) {
          await onStateCommit(nextItems, options);
        }
      } catch {
      }

      if (onScoreRequest) {
        setScoreError(null);
        hasTriggeredScoreConfettiRef.current = false;
        try {
          await onScoreRequest();
        } catch (error) {
          setScoreError(
            error instanceof Error
              ? error.message
              : "We couldn't score that placement.",
          );
        }
      }
    },
    [onScoreRequest, onStateCommit],
  );
  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(event.active.id as string);
    setIsDraggingItem(true);
  };
  const getSortableContainerId = (over: DragEndEvent["over"]) => {
    if (!over) return undefined;
    const data = over.data?.current as
      | {
          sortable?: {
            containerId?: string;
          };
        }
      | undefined;
    return data?.sortable?.containerId;
  };
  const handleBinHoverChange = useCallback((binId: string, isOver: boolean) => {
    setHoveredBinId((prev) => {
      if (isOver) {
        return binId;
      }
      if (prev === binId) {
        return null;
      }
      return prev;
    });
  }, []);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    const activeItemId = active.id as string;
    const overId = over?.id as string | undefined;
    const overContainerId = getSortableContainerId(over);
    const previousPlacementsSnapshot = itemPlacementMap;
    const movingItem = items.find((item) => item.id === activeItemId);

    // Check if dropped on a bin
    const targetBinId =
      bins.find((b) => b.id === overId || b.id === overContainerId)?.id ??
      hoveredBinId ??
      undefined;

    const targetIsUnclassified =
      overId === "unclassified" ||
      overContainerId === "unclassified" ||
      hoveredBinId === "unclassified";

    setActiveId(null);
    setIsDraggingItem(false);
    setHoveredBinId(null);
    setHoveredItemId(null);

    if (!movingItem) {
      return;
    }
    if (!over && !targetBinId && !targetIsUnclassified) {
      return;
    }
    if (targetBinId) {
      if (movingItem.binId === targetBinId) {
        return;
      }
      interactedItemsRef.current.add(movingItem.id);
      lastPlacedItemIdRef.current = movingItem.id;
      // Dropped into a bin
      const updatedItems = items.map((item) =>
        item.id === activeItemId
          ? {
              ...item,
              binId: targetBinId,
            }
          : item,
      );
      const targetBin = bins.find((b) => b.id === targetBinId);
      setPlacementAnnouncement(
        `${movingItem.name} moved to ${targetBin?.name ?? "bin"}.`,
      );
      setItems(updatedItems);
      onClassificationChange?.(updatedItems);
      void persistAndScore(updatedItems, {
        previousPlacements: previousPlacementsSnapshot,
      });
      // No confetti on drop — only after scoring
    } else if (targetIsUnclassified) {
      if (!movingItem.binId) {
        return;
      }
      lastPlacedItemIdRef.current = null;
      // Dropped back into unclassified area
      const updatedItems = items.map((item) =>
        item.id === activeItemId
          ? {
              ...item,
              binId: undefined,
            }
          : item,
      );
      setPlacementAnnouncement(
        `${movingItem.name} returned to the unsorted area.`,
      );
      setItems(updatedItems);
      onClassificationChange?.(updatedItems);
      void persistAndScore(updatedItems, {
        previousPlacements: previousPlacementsSnapshot,
      });
    }
  };

  /** Keyboard-friendly placement — same persistence path as drag. */
  const handleKeyboardAssign = useCallback(
    (itemId: string, targetBinId: string) => {
      const movingItem = items.find((it) => it.id === itemId);
      if (!movingItem) return;
      if (movingItem.binId === targetBinId) return;
      const previousPlacementsSnapshot = itemPlacementMap;
      interactedItemsRef.current.add(itemId);
      lastPlacedItemIdRef.current = itemId;
      const updatedItems = items.map((item) =>
        item.id === itemId ? { ...item, binId: targetBinId } : item,
      );
      const targetBin = bins.find((b) => b.id === targetBinId);
      setPlacementAnnouncement(
        `${movingItem.name} sorted into ${targetBin?.name ?? "bin"} using the keyboard.`,
      );
      setItems(updatedItems);
      onClassificationChange?.(updatedItems);
      void persistAndScore(updatedItems, {
        previousPlacements: previousPlacementsSnapshot,
      });
    },
    [bins, itemPlacementMap, items, onClassificationChange, persistAndScore],
  );
  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      const { over } = event;
      if (!over) {
        setHoveredItemId(null);
        setHoveredBinId(null);
        return;
      }
      const overId = over.id as string;
      const containerId = getSortableContainerId(over);
      if (overId === "unclassified" || containerId === "unclassified") {
        setHoveredItemId(null);
        setHoveredBinId("unclassified");
        return;
      }
      if (containerId && bins.some((bin) => bin.id === containerId)) {
        setHoveredBinId(containerId);
        if (overId !== containerId) {
          setHoveredItemId(overId);
        } else {
          setHoveredItemId(null);
        }
        return;
      }
      if (bins.some((bin) => bin.id === overId)) {
        setHoveredBinId(overId);
        setHoveredItemId(null);
      } else {
        setHoveredItemId(null);
        setHoveredBinId(null);
      }
    },
    [bins],
  );
  const unclassifiedItems = items.filter((item) => !item.binId);
  const activeItem = items.find((item) => item.id === activeId);
  const isComplete = unclassifiedItems.length === 0;
  useEffect(() => {
    if (isComplete && !completionCommitted) {
      setCompletionCommitted(true);
      const finalItems = latestItemsRef.current;
      void (async () => {
        try {
          await persistAndScore(finalItems, {
            completed: true,
            previousPlacements: itemPlacementMap,
          });
          submitHandler(finalItems);
          if (onComplete) {
            await onComplete(finalItems);
          }
        } catch {
        }
      })();
    }
  }, [
    completionCommitted,
    isComplete,
    itemPlacementMap,
    onComplete,
    persistAndScore,
    submitHandler,
  ]);
  const unclassifiedHasItems = unclassifiedItems.length > 0;
  // Cards are now compact (small side-thumb + label), so ~4 fit per row
  // and each row is ~68px tall. Cap the strip at 240px so the bins
  // below get the room they need to be a comfortable drop target.
  const estimatedColumns = 4;
  const unclassifiedRows = Math.max(
    1,
    Math.ceil(unclassifiedItems.length / estimatedColumns),
  );
  const unclassifiedHeight = Math.min(80 + (unclassifiedRows - 1) * 64, 240);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={rectIntersection}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragOver={handleDragOver}
    >
      <div
        className="relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden bg-white p-3 sm:p-4 md:p-6"
        data-id={dataId}
      >
        <span
          id={confettiAnchorId}
          className="pointer-events-none absolute inset-0 block h-full w-full"
          aria-hidden="true"
        />
        {/* aria-live announcer for placement state — invisible to sighted users */}
        <ScreenReaderContent>
          <span aria-live="polite">{placementAnnouncement}</span>
        </ScreenReaderContent>
        <div className="flex h-full min-h-0 w-full flex-1 flex-col gap-4 overflow-hidden max-w-7xl mx-auto">
          {scoreError ? (
            <p className="text-center text-sm text-rose-600">{scoreError}</p>
          ) : null}
          <div className="flex flex-1 min-h-0 flex-col gap-4 overflow-y-auto pr-1">
            {isComplete ? (
              // When every item is classified, the items strip is dead
              // space — swap it for a compact success banner that tells
              // the kid "you're done; submit to score" instead of a faded
              // grey checkmark floating in nothing.
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-3 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-emerald-900"
              >
                <span
                  className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white"
                  aria-hidden
                >
                  <Check className="size-4" />
                </span>
                <div className="flex flex-1 flex-wrap items-baseline justify-between gap-2 min-w-0">
                  <p className="text-sm font-semibold">
                    {text.emptyStateMessage}
                  </p>
                  <p className="text-xs text-emerald-700">
                    Use the bins below to make changes, or continue to score.
                  </p>
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900">
                    {text.itemsHeading}
                  </h2>
                  <span className="text-sm font-medium text-slate-500">
                    {unclassifiedItems.length} remaining
                  </span>
                </div>
                <SortableContext
                  items={unclassifiedItems.map((item) => item.id)}
                  strategy={horizontalListSortingStrategy}
                >
                  <div
                    id="unclassified"
                    className={`flex flex-col items-stretch gap-3 rounded-md border border-dashed border-slate-200 bg-slate-50/50 p-2 transition-all sm:flex-row sm:flex-wrap sm:p-3 ${
                      unclassifiedHasItems ? "overflow-y-auto" : ""
                    } ${
                      isDraggingItem
                        ? "ring-2 ring-offset-2 ring-slate-900/5 border-slate-300 bg-slate-50"
                        : ""
                    }`}
                    style={{
                      minHeight: Math.max(
                        unclassifiedHeight,
                        isDraggingItem ? 160 : 0,
                      ),
                      maxHeight: unclassifiedHasItems
                        ? Math.max(unclassifiedHeight, isDraggingItem ? 280 : 200)
                        : unclassifiedHeight,
                    }}
                  >
                    {unclassifiedItems.map((item) => (
                      <DraggableItem
                        key={item.id}
                        item={item}
                        onSpeak={speak}
                        feedbackState={feedbackByItemId[item.id] ?? null}
                      />
                    ))}
                  </div>
                </SortableContext>
              </div>
            )}
            {/* Keyboard parallel — folded behind a details so sighted users
                see drag-and-drop first; keyboard users get the Select list. */}
            {unclassifiedItems.length > 0 && bins.length > 0 ? (
              <details className="rounded-md border border-[#E8EAEC] bg-[#F8F9FA]">
                <summary className="cursor-pointer px-4 py-3 text-[13px] font-semibold text-slate-700 hover:bg-slate-100">
                  Sort with the keyboard
                  <span className="ml-2 text-[12px] font-normal text-slate-500">
                    — pick a bin for each item using a dropdown
                  </span>
                </summary>
                <div className="space-y-2 border-t border-[#E8EAEC] p-3">
                  <Alert variant="info" margin="0 0 small 0">
                    Drag-and-drop also works. This dropdown list is for
                    keyboard users.
                  </Alert>
                  <ul className="space-y-2">
                    {unclassifiedItems.map((item) => (
                      <li
                        key={`kb-${item.id}`}
                        className="flex flex-wrap items-center gap-3 rounded-md bg-white p-2.5"
                      >
                        <span className="min-w-0 flex-1 truncate text-[14px] text-slate-800">
                          {item.name}
                        </span>
                        <div className="shrink-0">
                          <SimpleSelect
                            renderLabel={
                              <ScreenReaderContent>
                                {`Choose a bin for ${item.name}`}
                              </ScreenReaderContent>
                            }
                            assistiveText={`Choose a bin for ${item.name}`}
                            value=""
                            onChange={(_event, data) => {
                              const value =
                                typeof data?.value === "string"
                                  ? data.value
                                  : "";
                              if (!value) return;
                              handleKeyboardAssign(item.id, value);
                            }}
                          >
                            <SimpleSelect.Option id="placeholder" value="">
                              Send to…
                            </SimpleSelect.Option>
                            {bins.map((bin) => (
                              <SimpleSelect.Option
                                id={`bin-${bin.id}`}
                                value={bin.id}
                                key={bin.id}
                              >
                                {bin.name}
                              </SimpleSelect.Option>
                            ))}
                          </SimpleSelect>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            ) : null}
            <div className="flex flex-1 min-h-0 flex-col gap-4 md:flex-row md:flex-wrap md:items-stretch md:overflow-auto md:pr-1">
              <SortableContext items={bins.map((bin) => bin.id)}>
                <div className="grid w-full flex-1 grid-cols-1 gap-4 sm:grid-cols-2 md:flex md:flex-row md:flex-wrap md:gap-4">
                  {bins.map((bin) => {
                    const binItems = items.filter(
                      (item) => item.binId === bin.id,
                    );
                    return (
                      <div key={bin.id} className="flex-1 min-w-0">
                        <DroppableBin
                          bin={bin}
                          items={binItems}
                          onSpeak={speak}
                          isDragging={isDraggingItem}
                          isOriginBin={activeItem?.binId === bin.id}
                          onHoverChange={handleBinHoverChange}
                          hoveredItemId={hoveredItemId}
                          feedbackByItemId={feedbackByItemId}
                        />
                      </div>
                    );
                  })}
                </div>
              </SortableContext>
            </div>
          </div>
        </div>
      </div>
      <DragOverlay
        dropAnimation={{
          duration: 250,
          easing: "cubic-bezier(0.18, 0.67, 0.6, 1.22)",
        }}
      >
        {activeItem ? <ItemCard item={activeItem} isDragging /> : null}
      </DragOverlay>
    </DndContext>
  );
}
