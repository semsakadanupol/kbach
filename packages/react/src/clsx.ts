/**
 * Joins strings, arrays and objects (with boolean values) into one className, skipping anything
 * falsy. The same API as the `clsx` package, with no dependency:
 *
 * ```ts
 * clsx("px-4 py-2", isActive && "bg-blue-6", { "opacity-50": disabled });
 * // "px-4 py-2 bg-blue-6" (when isActive is true and disabled is false)
 * ```
 *
 * The build's scanner reads the strings in `clsx(...)` calls. The same code as
 * @kbach/react-native's clsx.ts.
 */

/** Anything `clsx` accepts as one argument — recursively, for arrays. */
export type ClassValue = ClassArray | ClassDictionary | string | number | bigint | boolean | null | undefined;

/** A key is kept (as a literal class name) only when its value is truthy — `{ "opacity-50": disabled }`. */
export interface ClassDictionary {
  [className: string]: unknown;
}

export type ClassArray = ClassValue[];

/**
 * Joins every truthy piece with one space. Arrays are flattened to any depth; an object keeps the
 * keys whose value is truthy.
 */
export function clsx(...inputs: ClassValue[]): string {
  let out = '';
  for (const input of inputs) {
    const piece = resolveClassValue(input);
    if (piece) out = out ? `${out} ${piece}` : piece;
  }
  return out;
}

function resolveClassValue(value: ClassValue): string {
  // `false`, `null`, `undefined`, `0`, `""` and `NaN` add nothing. A string like "0" is truthy.
  if (!value) return '';

  const type = typeof value;
  if (type === 'string' || type === 'number' || type === 'bigint') return String(value);

  if (Array.isArray(value)) return clsx(...value);

  if (type === 'object') {
    let out = '';
    for (const key in value as ClassDictionary) {
      if (Object.prototype.hasOwnProperty.call(value, key) && (value as ClassDictionary)[key]) {
        out = out ? `${out} ${key}` : key;
      }
    }
    return out;
  }

  return '';
}
