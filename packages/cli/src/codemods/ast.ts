import * as recast from 'recast';
import * as babelTsParser from 'recast/parsers/babel-ts';

/** What the config codemods share. recast keeps the parts of a file it doesn't change as written. */

export type PatchResult =
  | { ok: true; changed: boolean; code: string }
  | { ok: false; reason: string };

export const n = recast.types.namedTypes;
export const b = recast.types.builders;
export const visit = recast.types.visit;

/**
 * Parses `source`, runs `edit` on it and prints the result. `edit` returns whether it changed
 * something, or, for a shape it doesn't know, the reason: the caller then prints the snippet to
 * paste instead of guessing.
 */
export function patchSource(source: string, fileName: string, edit: (ast: any) => boolean | string): PatchResult {
  let ast: any;
  try {
    ast = recast.parse(source, { parser: babelTsParser });
  } catch (err) {
    return { ok: false, reason: `couldn't parse ${fileName}: ${(err as Error).message}` };
  }
  const result = edit(ast);
  if (typeof result === 'string') return { ok: false, reason: result };
  return { ok: true, changed: result, code: result ? recast.print(ast, { quote: 'single' }).code : source };
}

/** For `doctor`: a file that `patch` wouldn't change is already set up. */
export function isWired(patched: PatchResult): { ok: true; wired: boolean } | { ok: false; reason: string } {
  return patched.ok ? { ok: true, wired: !patched.changed } : patched;
}

/** Whether `node` is `module.exports`. */
export function isModuleExports(node: any): boolean {
  return n.MemberExpression.check(node) && n.Identifier.check(node.object) && node.object.name === 'module' && n.Identifier.check(node.property) && node.property.name === 'exports';
}

/** Whether `node` is the string `value`. */
export function isString(node: any, value: string): boolean {
  return (n.StringLiteral.check(node) || n.Literal.check(node)) && node.value === value;
}

export function isProperty(node: any): boolean {
  return n.ObjectProperty.check(node) || n.Property.check(node);
}

/** The `plugins` property of a config object, if it has one. */
export function pluginsProperty(object: any): any {
  return object.properties.find((p: any) => isProperty(p) && n.Identifier.check(p.key) && p.key.name === 'plugins');
}
