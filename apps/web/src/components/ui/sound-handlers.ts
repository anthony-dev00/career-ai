"use client";

import { playToggle, playSwoosh, triggerUiClick } from "@/lib/sound";

/** Primary-button pointer down — immediate tap feedback. */
export function handleSoundPointerDown(
  event: React.PointerEvent<HTMLElement>,
  options?: { disabled?: boolean; skip?: boolean },
) {
  if (options?.skip || options?.disabled) return;
  if (event.button !== 0) return;
  triggerUiClick(event.currentTarget);
}

/** Dialog / sheet trigger — swoosh instead of click pop. */
export function handleSwooshPointerDown(
  event: React.PointerEvent<HTMLElement>,
  options?: { disabled?: boolean },
) {
  if (options?.disabled) return;
  if (event.button !== 0) return;
  playSwoosh();
}

/** Radix checked-state change — toggle feedback. */
export function handleSoundCheckedChange(
  checked: boolean,
  options?: { disabled?: boolean; suppressed?: boolean },
) {
  if (options?.suppressed || options?.disabled) return;
  playToggle(checked);
}
