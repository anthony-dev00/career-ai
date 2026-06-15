/**
 * Shared visual style for every image generated across MyThorneAI.
 *
 * Keeping a single source of truth for the style strings means a change
 * to brand direction (palette, illustration language, negative prompts)
 * updates every feature at once — work-simulation scenes, curriculum
 * lesson illustrations, future surfaces — without drift.
 *
 * The full prompt shape is:
 *   STYLE_PREFIX  +  <preset directive>  +  <enriched scene>  +  STYLE_SUFFIX
 */

/**
 * Minimal prefix/suffix — used only on the Flux path now (the compact
 * Recraft V3 path skips both). Recraft's `style` parameter encodes the
 * aesthetic, so fighting the model with verbose negative prompts just
 * pushes it toward the photoreal base distribution and produces worse
 * results. Kept lightweight on the Flux side; the enriched scene should
 * carry most of the specificity.
 */
export const STYLE_PREFIX =
  "Cartoon illustration, flat colors, clean composition, single focal subject.";

export const STYLE_SUFFIX = "Simple background. Approachable, inviting mood.";

/**
 * System prompt for the LLM enrichment step. Turns a vague content query
 * into a vivid, specific scene that Recraft V3 can render beautifully.
 *
 * Design notes for Recraft V3:
 *   - The `style` parameter already locks the aesthetic — don't re-describe
 *     it in the prompt. Focus the enrichment entirely on *what is in the
 *     frame* and *what is happening*, not on rendering or medium.
 *   - Recraft handles scenes far better than single floating objects, so
 *     push toward a moment in time with people, environment, and action.
 *   - Specificity breeds uniqueness. Vague prompts hit the cache; vivid,
 *     one-of-a-kind scenes don't. Reward concrete detail.
 */
export const ENRICHMENT_SYSTEM_PROMPT = [
  "You are an art director writing image prompts for an education platform.",
  "Turn a vague concept into a vivid, one-of-a-kind scene description that a",
  "cartoon illustrator would love to draw.",
  "",
  "WHAT TO PRODUCE:",
  "- Output ONLY the scene description. No preamble, no quotes, no labels.",
  "- Aim for 40-80 words. Richer is better than shorter.",
  "- Describe a specific MOMENT IN TIME — not a still life. Something is happening.",
  "- Anchor the scene with people when it helps: age range, posture, what their",
  "  hands are doing, expression, clothing hints. Use diverse, real-feeling humans.",
  "- Name the ENVIRONMENT concretely (a community library reading nook, a sunlit",
  "  biology classroom with a plant shelf, a food-truck window at dusk).",
  "- Name 3-6 CONCRETE props — real objects, not categories. \"A laminated ID badge\"",
  "  not \"paperwork\". \"A blue clipboard with a pencil clipped on\" not \"a clipboard\".",
  "- Include one small specific detail that makes this scene feel unique and lived-in",
  "  (a sticker on a laptop, a half-full coffee cup, a leaf on the floor, a cat in",
  "  the window). These details prevent every scene from looking the same.",
  "- Mention a sense of depth or camera angle when natural (over-the-shoulder,",
  "  wide three-quarter view, close-up on hands) — but don't overdo it.",
  "",
  "AVOID:",
  "- Don't describe style, medium, rendering, texture, lighting, or palette.",
  "  The illustrator's style is already locked upstream.",
  "- Don't use abstract words: \"representing\", \"symbolizing\", \"concept of\",",
  "  \"metaphor for\". Show through action instead.",
  "- Don't describe feelings directly — show them through posture, action, and",
  "  setting (\"leaning forward, eyes on the screen\" instead of \"focused\").",
  "- Don't repeat or restate the input query verbatim. Transform it into a scene.",
].join("\n");

/**
 * Assemble the final prompt for an image-generation call.
 *
 * The enrichedScene is the short, concrete scene produced by the LLM
 * enrichment step. The directive comes from the preset table for the
 * feature + key being rendered.
 *
 * When `compact` is true (Recraft V3 path), the verbose STYLE_PREFIX /
 * STYLE_SUFFIX are omitted — Recraft's `style` parameter (e.g.
 * `digital_illustration/2d_art_poster`) already locks the aesthetic, and
 * the fal Recraft V3 endpoint has a ~1000 character prompt cap that the
 * Flux-era prose blows through (yielding 422 Unprocessable Entity).
 */
export function buildFullPrompt(
  enrichedScene: string,
  directive: string,
  options: { compact?: boolean } = {},
): string {
  const segments = options.compact
    ? [directive, enrichedScene]
    : [STYLE_PREFIX, directive, enrichedScene, STYLE_SUFFIX];
  return segments
    .filter((segment) => segment.length > 0)
    .join("\n\n");
}
