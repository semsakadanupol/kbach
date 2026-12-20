// Turns the engine's one-line rules into one declaration per line, for a readable kbach.css. A
// character scan is enough: an arbitrary value can't hold `{`, `}` or `;`, so every one is
// structure.
export function prettifyCSS(css: string): string {
  const out: string[] = [];
  let depth = 0;
  let current = '';

  for (const ch of css) {
    if (ch === '{') {
      const selector = current.trim();
      if (selector) out.push(`${'  '.repeat(depth)}${selector} {`);
      depth++;
      current = '';
    } else if (ch === '}') {
      const decl = current.trim();
      if (decl) out.push(`${'  '.repeat(depth)}${decl};`);
      depth = Math.max(0, depth - 1);
      out.push(`${'  '.repeat(depth)}}`);
      current = '';
    } else if (ch === ';') {
      const decl = current.trim();
      if (decl) out.push(`${'  '.repeat(depth)}${decl};`);
      current = '';
    } else {
      current += ch;
    }
  }
  const trailing = current.trim();
  if (trailing) out.push(trailing);

  return out.join('\n');
}
