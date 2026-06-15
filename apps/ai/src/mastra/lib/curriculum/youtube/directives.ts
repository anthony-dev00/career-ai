export interface VideoDirective {
  /** The literal `<!-- VIDEO: ... -->` substring as it appeared in source. */
  raw: string;
  /**
   * Exact text that `tokenizeMarkdown` will replace with this directive's
   * token. Equals `raw` when the LLM didn't pair the directive with the
   * required reflection `:::activity-step` block, OR the directive line +
   * the immediately-following `:::activity-step{...}\n...\n:::` block when
   * the LLM emitted both (the normal case). Swallowing the paired step
   * here means `buildVideoReplacement` is the single source of the
   * reflection step in the stitched output — no duplicates.
   */
  consumeText: string;
  query: string;
  purpose: "concept" | "realWorld" | "activity";
  placement: "key-concepts" | "activity" | "real-world";
  maxDurationMin: number;
  reflection: string;
  token: string; // unique placeholder for stitch step
  lineNumber: number; // 1-based
}

const VIDEO_RE = /<!--\s*VIDEO:\s*([\s\S]+?)\s*-->/g;

function attr(s: string, name: string): string | null {
  // Value regex stops at the first literal `"`. The lesson prompt
  // instructs the LLM to escape quotes as `&quot;` so a reflection
  // prompt or query containing `"` doesn't truncate at parse time —
  // decode them back here. (We only handle `&quot;`; the MEDIA_EMBED
  // post-processor has its own richer parser for marker comments that
  // need full HTML-entity tolerance.)
  const m = new RegExp(`${name}="([^"]*)"`).exec(s);
  return m ? m[1].replace(/&quot;/g, '"') : null;
}

function attrInt(s: string, name: string, fallback: number): number {
  const m =
    new RegExp(`${name}=(\\d+)`).exec(s) ??
    new RegExp(`${name}="(\\d+)"`).exec(s);
  return m ? parseInt(m[1], 10) : fallback;
}

export function parseVideoDirectives(markdown: string): VideoDirective[] {
  const out: VideoDirective[] = [];
  const lines = markdown.split("\n");
  let counter = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!/<!--\s*VIDEO:/.test(line)) continue;
    const inner = line.match(VIDEO_RE)?.[0] ?? "";
    const query = attr(inner, "query") ?? "";
    const purpose = (attr(inner, "purpose") ??
      "concept") as VideoDirective["purpose"];
    const placement = (attr(inner, "placement") ??
      "key-concepts") as VideoDirective["placement"];
    const maxDurationMin = attrInt(inner, "maxDurationMin", 8);
    const reflection = attr(inner, "reflection") ?? "";
    if (!query || !reflection) continue;

    // The lesson prompt requires the LLM to follow every VIDEO directive
    // with a paired `:::activity-step{widget="journal"}` reflection block.
    // We swallow that block too — `buildVideoReplacement` emits its own
    // canonical reflection step using attributes from the directive, so
    // keeping the LLM-authored one would produce two identical reflection
    // tabs per video (and two `activity-step` Plate nodes).
    //
    // Walk forward from the directive line through any blank lines, then
    // — only if the very next non-blank line opens a `:::activity-step`
    // fence — capture every line through the matching `:::` close.
    // Anything else (a paragraph, a heading, EOF) means the LLM skipped
    // the paired step; we leave `raw` alone and trust the replacement to
    // supply the reflection step on its own.
    let consumeText = inner;
    let j = i + 1;
    while (j < lines.length && lines[j].trim() === "") j++;
    if (j < lines.length && /^:::activity-step\{/.test(lines[j])) {
      let k = j + 1;
      while (k < lines.length && lines[k].trim() !== ":::") k++;
      if (k < lines.length) {
        // Include the closing `:::` line in the swallowed range.
        consumeText = lines.slice(i, k + 1).join("\n");
      }
    }

    out.push({
      raw: inner,
      consumeText,
      query,
      purpose,
      placement,
      maxDurationMin,
      reflection,
      token: `__VIDEO_TOKEN_${counter++}__`,
      lineNumber: i + 1,
    });
  }
  return out;
}

export function tokenizeMarkdown(
  markdown: string,
  directives: VideoDirective[],
): string {
  // Replace each directive's `consumeText` (the directive comment + its
  // paired reflection `:::activity-step` block, if present) with the
  // directive's token in source order. Use indexOf with a moving cursor
  // so duplicate consume-strings get distinct tokens.
  let out = "";
  let cursor = 0;
  for (const d of directives) {
    const idx = markdown.indexOf(d.consumeText, cursor);
    if (idx === -1) continue; // shouldn't happen if directives came from parseVideoDirectives(markdown)
    out += markdown.slice(cursor, idx) + d.token;
    cursor = idx + d.consumeText.length;
  }
  out += markdown.slice(cursor);
  return out;
}

export interface StitchResult {
  token: string;
  replacement: string | null;
}

export function stitchVideos(
  tokenized: string,
  results: StitchResult[],
): string {
  let out = tokenized;
  for (const r of results) {
    const replacement = r.replacement ?? "";
    // `String.prototype.replace` still processes `$&`, `$'`, `` $` ``,
    // and `$$` in the *replacement string* as special patterns even when
    // the search value is a plain string — so a video title or LLM
    // reflection containing a literal `$` (financial content is the
    // common case) can splice the matched token, surrounding lesson
    // markdown, or a doubled `$` back into the output. Pass a function
    // instead: function replacements bypass `$` expansion entirely.
    out = out.replace(r.token, () => replacement);
  }
  return out;
}
