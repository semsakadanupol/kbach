import * as recast from 'recast';
import * as babelTsParser from 'recast/parsers/babel-ts';

export type PatchResult =
  | { ok: true; changed: boolean; code: string }
  | { ok: false; reason: string };

/**
 * Adds `kbach()` to `vite.config`, before `react()`. recast keeps the rest of the file as it was
 * written, and running it again changes nothing.
 *
 * Only the shape the docs show is handled: `export default defineConfig({ plugins: [...] })`.
 * Anything else is reported as not patchable, and the caller prints the snippet to paste.
 */
export function patchViteConfig(source: string): PatchResult {
  let ast: any;
  try {
    ast = recast.parse(source, { parser: babelTsParser });
  } catch (err) {
    return { ok: false, reason: `couldn't parse vite.config: ${(err as Error).message}` };
  }

  const b = recast.types.builders;
  const n = recast.types.namedTypes;
  let pluginsArray: any = null;
  let defineConfigCallFound = false;

  recast.types.visit(ast, {
    visitCallExpression(path: any) {
      const callee = path.node.callee;
      if (n.Identifier.check(callee) && callee.name === 'defineConfig') {
        defineConfigCallFound = true;
        const arg = path.node.arguments[0];
        if (arg && n.ObjectExpression.check(arg)) {
          const pluginsProp: any = arg.properties.find(
            (prop: any) =>
              (n.ObjectProperty.check(prop) || n.Property.check(prop)) &&
              n.Identifier.check(prop.key) &&
              prop.key.name === 'plugins',
          );
          if (pluginsProp && n.ArrayExpression.check(pluginsProp.value)) {
            pluginsArray = pluginsProp.value;
          }
        }
      }
      this.traverse(path);
    },
  });

  if (!defineConfigCallFound) {
    return { ok: false, reason: 'no defineConfig(...) call found' };
  }
  if (!pluginsArray) {
    return {
      ok: false,
      reason: "defineConfig(...)'s argument isn't a plain object with a \"plugins\" array",
    };
  }

  let localName = 'kbach';
  let hasImport = false;
  recast.types.visit(ast, {
    visitImportDeclaration(path: any) {
      if (path.node.source.value === '@kbach/react/vite') {
        hasImport = true;
        const spec = (path.node.specifiers ?? []).find(
          (s: any) => n.ImportSpecifier.check(s) && s.imported.name === 'kbach',
        );
        if (spec) localName = spec.local.name;
      }
      this.traverse(path);
    },
  });

  const alreadyWired = pluginsArray.elements.some(
    (el: any) => el && n.CallExpression.check(el) && n.Identifier.check(el.callee) && el.callee.name === localName,
  );

  let changed = false;

  if (!hasImport) {
    const importDecl = b.importDeclaration(
      [b.importSpecifier(b.identifier('kbach'))],
      b.stringLiteral('@kbach/react/vite'),
    );
    const bodyList = ast.program.body;
    let lastImportIdx = -1;
    bodyList.forEach((node: any, i: number) => {
      if (n.ImportDeclaration.check(node)) lastImportIdx = i;
    });
    bodyList.splice(lastImportIdx + 1, 0, importDecl);
    changed = true;
  }

  if (!alreadyWired) {
    const callExpr = b.callExpression(b.identifier(localName), []);
    const reactIdx = pluginsArray.elements.findIndex(
      (el: any) => el && n.CallExpression.check(el) && n.Identifier.check(el.callee) && el.callee.name === 'react',
    );
    if (reactIdx >= 0) pluginsArray.elements.splice(reactIdx, 0, callExpr);
    else pluginsArray.elements.unshift(callExpr);
    changed = true;
  }

  if (!changed) return { ok: true, changed: false, code: source };
  return { ok: true, changed: true, code: recast.print(ast, { quote: 'single' }).code };
}

/** For `doctor`: whether `vite.config` already has `kbach()`, without writing anything. */
export function isViteConfigWired(source: string): { ok: true; wired: boolean } | { ok: false; reason: string } {
  const result = patchViteConfig(source);
  if (!result.ok) return result;
  return { ok: true, wired: !result.changed };
}
