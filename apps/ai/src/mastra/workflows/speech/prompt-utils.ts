export function formatWordChunks(
  words: Array<{ word: string; start: number; end: number }>,
  groupSize = 25,
  wordLimit = 5000,
): string {
  if (!words.length) return "No timestamped words provided.";

  const limited = words.slice(0, wordLimit);
  const chunks: string[] = [];

  for (let i = 0; i < limited.length; i += groupSize) {
    const chunk = limited.slice(i, i + groupSize);
    const start = chunk[0].start;
    const end = chunk[chunk.length - 1].end;
    const text = chunk.map((w) => w.word).join(" ");
    chunks.push(`${start.toFixed(2)}-${end.toFixed(2)}: ${text}`);
  }

  if (words.length > wordLimit) {
    chunks.push(`...truncated ${words.length - wordLimit} words to keep prompt concise`);
  }

  return chunks.join("\n");
}
