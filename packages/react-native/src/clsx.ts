/**
 * Joins strings, arrays and objects into one className, skipping anything falsy. Same API as the
 * `clsx` npm package, written here so there's no dependency.
 *
 * ```ts
 * clsx("px-4 py-2", isActive && "bg-blue-6", { "opacity-50": disabled });
 * // "px-4 py-2 bg-blue-6" (when isActive is true and disabled is false)
 * ```
 *
 * The same file is in @kbach/react.
 */

/** Anything `clsx` accepts as one argument — recursively, for arrays. */
export type ClassValue = ClassArray | ClassDictionary | string | number | bigint | boolean | null | undefined;

/** A key is kept (as a literal class name) only when its value is truthy — `{ "opacity-50": disabled }`. */
export interface ClassDictionary {
  [className: string]: unknown;
}

export type ClassArray = ClassValue[];

/**
 * Joins every truthy piece with one space. Arrays are flattened at any depth; an object keeps the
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
  // Every falsy value adds nothing. The string "0" is truthy, so it's kept.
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
