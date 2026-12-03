// Teams accepts long messages but the UI truncates around 28k chars. We leave a safety
// margin and split on paragraph boundaries so tables aren't cut in half.
export const TEAMS_MAX_MESSAGE_CHARS = 25_000;

export function splitAtParagraphs(text: string, maxLen: number): string[] {
  const chunks: string[] = [];
  let remaining = text;
  while (remaining.length > maxLen) {
    const window = remaining.slice(0, maxLen);
    const lastParagraph = window.lastIndexOf('\n\n');
    // Prefer paragraph break; fall back to line break; fall back to hard cut.
    const lastLine = window.lastIndexOf('\n');
    const cutAt =
      lastParagraph > maxLen / 2 ? lastParagraph : lastLine > maxLen / 2 ? lastLine : maxLen;
    chunks.push(remaining.slice(0, cutAt).trimEnd());
    remaining = remaining.slice(cutAt).trimStart();
  }
  if (remaining.length > 0) chunks.push(remaining);
  return chunks;
}
