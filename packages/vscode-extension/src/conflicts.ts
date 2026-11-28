/**
 * Classes in one class string that fight over the same CSS (2026-11-29): `p-4 … p-6`,
 * `hover:bg-red-6 … hover:(bg-blue-6)`, `flex … grid`, or the same class written twice.
 *
 * Two classes conflict when they set exactly the same properties, under the same selector and
 * the same at-rules (media query, `!important`): whichever the stylesheet puts last wins, so one
 * of them does nothing. Classes that only share SOME properties are meant to combine and aren't
 * flagged: `text-lg leading-7` (font-size + line-height, then line-height), `shadow-lg ring-2`
 * (each writes its own `--kb-*` and the same box-shadow). That's Tailwind CSS IntelliSense's
 * `cssConflict` rule, on the engine's own output.
 *
 * Only within ONE string: `clsx('p-4', big && 'p-6')` overrides on purpose.
 */

export interface Rule {
  rule: string;
}

export interface Conflict {
  /** index (into the classes given) of the class this is about */
  index: number;
  /** the classes it conflicts with (indexes), in order */
  with: number[];
  /** the same class written twice, rather than two classes setting the same CSS */
  duplicate: boolean;
  /** the properties they share, `--kb-*` helpers left out (for the message) */
  properties: string[];
}

/** How the engine escapes a class in its selector: `hover\:bg-blue-7`, `\32 xl\:p-4`. */
export function escapeClass(cls: string): string {
  let out = '';
  for (let i = 0; i < cls.length; i++) {
    const ch = cls[i]!;
    if (i === 0 && /[0-9]/.test(ch)) out += `\\${ch.charCodeAt(0).toString(16)} `;
    else if (/[a-zA-Z0-9_-]/.test(ch) || ch.charCodeAt(0) > 127) out += ch;
    else out += `\\${ch}`;
  }
  return out;
}

/**
 * The shape of a class's CSS: each of its rules with the class's own selector replaced by `&` and
 * its declarations reduced to their property names. Rules that don't name the class (a
 * `@keyframes` an `animate-*` brings) are left out. Null when no rule names it.
 */
export function cssShape(cls: string, rules: Rule[]): { key: string; properties: string[] } | null {
  const selector = `.${escapeClass(cls)}`;
  const parts: string[] = [];
  const properties = new Set<string>();
  for (const { rule } of rules) {
    const at = rule.indexOf(selector);
    if (at < 0) continue;
    const open = rule.indexOf('{', at);
    const close = rule.indexOf('}', open);
    if (open < 0 || close < 0) continue;
    const names = rule
      .slice(open + 1, close)
      .split(';')
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const name = d.slice(0, d.indexOf(':')).trim();
        return /!important\s*$/.test(d) ? `${name}!` : name;
      })
      .sort();
    for (const n of names) properties.add(n.replace(/!$/, ''));
    parts.push(`${rule.slice(0, at)}&${rule.slice(at + selector.length, open)}{${names.join(';')}}${rule.slice(close + 1)}`);
  }
  if (parts.length === 0) return null;
  const shown = [...properties].filter((p) => !p.startsWith('--'));
  return { key: parts.sort().join('\n'), properties: shown.length ? shown : [...properties] };
}

/** The conflicts among `classes` (one class string's), each class's rules from `resolve`. */
export function findConflicts(classes: string[], resolve: (cls: string) => Rule[]): Conflict[] {
  const shapes = classes.map((cls) => cssShape(cls, resolve(cls)));
  const byKey = new Map<string, number[]>();
  shapes.forEach((shape, i) => {
    if (!shape) return;
    const list = byKey.get(shape.key) ?? [];
    list.push(i);
    byKey.set(shape.key, list);
  });
  const out: Conflict[] = [];
  for (const indexes of byKey.values()) {
    if (indexes.length < 2) continue;
    for (const index of indexes) {
      const others = indexes.filter((j) => j !== index);
      out.push({
        index,
        with: others,
        duplicate: others.every((j) => classes[j] === classes[index]),
        properties: shapes[index]!.properties,
      });
    }
  }
  return out.sort((a, b) => a.index - b.index);
}

/** The diagnostic's text for one conflict. */
export function conflictMessage(classes: string[], c: Conflict): string {
  const cls = classes[c.index]!;
  if (c.duplicate) return `"${cls}" is written more than once in this class list.`;
  const others = [...new Set(c.with.map((j) => classes[j]!).filter((o) => o !== cls))].map((o) => `"${o}"`).join(', ');
  return `"${cls}" and ${others} set the same CSS (${c.properties.join(', ')}), so only one of them applies.`;
}
