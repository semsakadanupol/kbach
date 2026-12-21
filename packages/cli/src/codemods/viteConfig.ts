import { b, isWired, n, patchSource, pluginsProperty, visit, type PatchResult } from './ast';

const isCallTo = (node: any, name: string): boolean => n.CallExpression.check(node) && n.Identifier.check(node.callee) && node.callee.name === name;

/**
 * Adds `kbach()` to `vite.config`, before `react()`. Running it again changes nothing.
 *
 * Only the shape the docs show is handled: `export default defineConfig({ plugins: [...] })`.
 */
export function patchViteConfig(source: string): PatchResult {
  return patchSource(source, 'vite.config', (ast) => {
    let plugins: any = null;
    let defineConfigFound = false;
    let localName = 'kbach';
    let hasImport = false;
    visit(ast, {
      visitCallExpression(path: any) {
        if (isCallTo(path.node, 'defineConfig')) {
          defineConfigFound = true;
          const config = path.node.arguments[0];
          const value = n.ObjectExpression.check(config) ? pluginsProperty(config)?.value : null;
          if (n.ArrayExpression.check(value)) plugins = value;
        }
        this.traverse(path);
      },
      visitImportDeclaration(path: any) {
        if (path.node.source.value === '@kbach/react/vite') {
          hasImport = true;
          const spec = (path.node.specifiers ?? []).find((s: any) => n.ImportSpecifier.check(s) && s.imported.name === 'kbach');
          if (spec) localName = spec.local.name;
        }
        this.traverse(path);
      },
    });
    if (!defineConfigFound) return 'no defineConfig(...) call found';
    if (!plugins) return "defineConfig(...)'s argument isn't a plain object with a \"plugins\" array";

    const hasPlugin = plugins.elements.some((el: any) => isCallTo(el, localName));
    if (!hasImport) {
      const body = ast.program.body;
      const lastImport = body.findLastIndex((node: any) => n.ImportDeclaration.check(node));
      body.splice(lastImport + 1, 0, b.importDeclaration([b.importSpecifier(b.identifier('kbach'))], b.stringLiteral('@kbach/react/vite')));
    }
    if (!hasPlugin) {
      const react = plugins.elements.findIndex((el: any) => isCallTo(el, 'react'));
      plugins.elements.splice(Math.max(react, 0), 0, b.callExpression(b.identifier(localName), []));
    }
    return !hasImport || !hasPlugin;
  });
}

/** For `doctor`: whether `vite.config` already has `kbach()`. */
export const isViteConfigWired = (source: string) => isWired(patchViteConfig(source));
