// Strip common markdown noise so bot replies read cleanly in a mono font.
export function cleanBotText(text: string): string {
  if (!text) return "";
  let t = text;
  // Remove code fences but keep code content
  t = t.replace(/```[a-zA-Z0-9]*\n?/g, "");
  t = t.replace(/```/g, "");
  // Bold / italics
  t = t.replace(/\*\*([^*]+)\*\*/g, "$1");
  t = t.replace(/\*(?!\s)([^*\n]+?)\*/g, "$1");
  t = t.replace(/__([^_]+)__/g, "$1");
  // Markdown headings
  t = t.replace(/^#{1,6}\s*/gm, "");
  // Inline backticks
  t = t.replace(/`([^`]+)`/g, "$1");
  // Horizontal rules
  t = t.replace(/^\s*[-*_]{3,}\s*$/gm, "");
  return t;
}
