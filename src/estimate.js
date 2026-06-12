// Heuristic character→token estimate for content that has no exact usage
// numbers attached (tool results, prompts, markdown files).
//
// Anthropic tokenizers average roughly 3.5–4.2 characters per token on mixed
// English text and code. We use chars/4, which slightly UNDER-estimates —
// estimates in reports are deliberately conservative. Every number derived
// from this function is labeled "≈" in the UI. Exact numbers always come
// from the `usage` fields in the session log instead.

export function estimateTokens(textOrChars) {
  const chars =
    typeof textOrChars === 'number' ? textOrChars : String(textOrChars).length;
  if (chars <= 0) return 0;
  return Math.ceil(chars / 4);
}
