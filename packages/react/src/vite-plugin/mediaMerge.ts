// The engine wraps each responsive rule in its own `@media (min-width: …)`. For kbach.css, rules at
// the same width share one block. Other `@media` rules pass through.
const RESPONSIVE_MEDIA_RE = /^@media \(min-width: (\d+)px\) \{ (.+) \}$/;

export function mergeResponsiveMediaBlocks(rules: string[]): string[] {
  const byWidth = new Map<number, string[]>();
  const widthOrder: number[] = [];
  const unwrapped: string[] = [];

  for (const rule of rules) {
    const m = RESPONSIVE_MEDIA_RE.exec(rule);
    if (!m) {
      unwrapped.push(rule);
      continue;
    }
    const width = Number(m[1]);
    if (!byWidth.has(width)) {
      byWidth.set(width, []);
      widthOrder.push(width);
    }
    byWidth.get(width)!.push(m[2]!);
  }

  // Ascending min-width — mobile-first, matches how these breakpoints are
  // meant to cascade and reads predictably regardless of scan order.
  widthOrder.sort((a, b) => a - b);
  const merged = widthOrder.map((w) => `@media (min-width: ${w}px) { ${byWidth.get(w)!.join(' ')} }`);
  return [...unwrapped, ...merged];
}
