/**
 * Classes in one string that fight over the same CSS: `p-4 … p-6`, `flex … grid`, or one class
 * written twice. One of them does nothing.
 *
 * They conflict when they set exactly the same properties under the same selector and at-rules.
 * Classes that share only some properties are meant to combine (`text-lg leading-7`) and aren't
 * flagged, as in Tailwind CSS IntelliSense. Only within one string: across `clsx()` arguments an
 * override is usually on purpose.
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
 * A class's CSS reduced to its shape: each rule with the class's selector as `&` and only property
 * names. Rules that don't name the class (an animation's `@keyframes`) are left out.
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

/**
 * The conflicts among `classes` (one class string's), each class's rules from `resolve`.
 *
 * `webOnly`, in a React Native project: a class that works only on the web never conflicts
 * with one that also works on a phone. `text-4xl text-fluid-6xl` is the phone's size and the
 * web's, on purpose. Two web-only classes, or two that both work on a phone, still do.
 */
export function findConflicts(classes: string[], resolve: (cls: string) => Rule[], webOnly?: (cls: string) => boolean): Conflict[] {
  const web = classes.map((cls) => webOnly?.(cls) ?? false);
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
      const others = indexes.filter((j) => j !== index && web[j] === web[index]);
      if (!others.length) continue;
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
