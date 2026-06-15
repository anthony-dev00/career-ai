type PlateNode = { type: string; children?: unknown[]; [k: string]: unknown };

export interface SectionedAdditions {
  /**
   * Keyed by the EXACT h2 heading text in the existing plate (any text, not
   * a canonical list). Special key `"__APPEND__"` lands at the end of the
   * document — useful when the LLM emitted unanchored content or when a
   * section name didn't match any heading in the current plate.
   */
  [section: string]: PlateNode[];
}

const APPEND_KEY = "__APPEND__";

function h2Text(node: PlateNode): string | null {
  if (node.type !== "h2") return null;
  const text =
    (node.children as { text?: string }[] | undefined)?.[0]?.text ?? "";
  return text.trim();
}

/**
 * List the h2 heading texts present in a plate, in order. The extender uses
 * this to tell the LLM which exact section names to anchor against.
 */
export function listSectionHeadings(plate: PlateNode[]): string[] {
  if (!Array.isArray(plate)) return [];
  const out: string[] = [];
  for (const node of plate) {
    const text = h2Text(node);
    if (text) out.push(text);
  }
  return out;
}

/**
 * Splice additions into the plate AFTER the h2 whose text matches each
 * additions key, just before the next h2 (or end of plate). Any additions
 * keyed `__APPEND__` (or keyed against a heading that doesn't exist in the
 * current plate) are appended at the very end of the document.
 *
 * Existing nodes pass through BY REFERENCE — an identity assertion confirms
 * the original sequence is preserved with no drops, reorders, or duplicates.
 */
export function mergePlateAdditions(
  currentPlate: PlateNode[],
  additions: SectionedAdditions,
): PlateNode[] {
  const knownHeadings = new Set(listSectionHeadings(currentPlate));
  // Anything keyed against a heading the current plate doesn't have falls
  // back to the trailing append bucket. This keeps additions from silently
  // disappearing when the LLM picks a section name that doesn't exist.
  const trailingAppends: PlateNode[] = [];
  if (additions[APPEND_KEY]) trailingAppends.push(...additions[APPEND_KEY]);
  for (const [key, nodes] of Object.entries(additions)) {
    if (key === APPEND_KEY) continue;
    if (!knownHeadings.has(key)) trailingAppends.push(...nodes);
  }

  const merged: PlateNode[] = [];
  let activeSection: string | null = null;

  for (let i = 0; i < currentPlate.length; i++) {
    const node = currentPlate[i];
    const heading = h2Text(node);
    if (heading) {
      // Flush previous section's additions before entering the next.
      if (
        activeSection &&
        knownHeadings.has(activeSection) &&
        additions[activeSection]
      ) {
        merged.push(...additions[activeSection]);
      }
      activeSection = heading;
    }
    merged.push(node);
  }
  // Trailing additions inside the last section.
  if (
    activeSection &&
    knownHeadings.has(activeSection) &&
    additions[activeSection]
  ) {
    merged.push(...additions[activeSection]);
  }
  // Document-level appends (unknown sections + explicit __APPEND__).
  merged.push(...trailingAppends);

  // Identity assertion: every node from currentPlate must be present in merged
  // by reference (same object identity), in original order.
  const existingSet = new Set(currentPlate);
  let prevIdx = -1;
  for (let i = 0; i < currentPlate.length; i++) {
    const idx = merged.indexOf(currentPlate[i]);
    if (idx < 0)
      throw new Error(
        `mergePlateAdditions dropped existing node at index ${i}`,
      );
    if (idx <= prevIdx)
      throw new Error(
        `mergePlateAdditions reordered existing nodes at index ${i}`,
      );
    prevIdx = idx;
  }
  if (
    merged.filter((n) => existingSet.has(n)).length !== currentPlate.length
  ) {
    throw new Error("mergePlateAdditions duplicated existing nodes");
  }

  return merged;
}
