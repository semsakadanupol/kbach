import { b, isCallTo, isWired, n, patchSource, pluginsProperty, visit, type PatchResult } from './ast';

const PACKAGE = 'kbach-react/vite';

/** What a vite.config already has. */
interface Found {
  defineConfig: boolean;
  /** the `plugins` array, when it's written as one */
  plugins: any;
  /** what the file calls `kbach`, when it imports it */
  importedAs: string | null;
}

function look(ast: any): Found {
  const found: Found = { defineConfig: false, plugins: null, importedAs: null };
  visit(ast, {
    visitCallExpression(path: any) {
      if (isCallTo(path.node, 'defineConfig')) {
        found.defineConfig = true;
        const config = path.node.arguments[0];
        const plugins = n.ObjectExpression.check(config) ? pluginsProperty(config)?.value : null;
        if (n.ArrayExpression.check(plugins)) found.plugins = plugins;
      }
      this.traverse(path);
    },
    visitImportDeclaration(path: any) {
      if (path.node.source.value === PACKAGE) {
        const names = path.node.specifiers ?? [];
        const kbach = names.find((s: any) => n.ImportSpecifier.check(s) && s.imported.name === 'kbach');
        found.importedAs = kbach?.local.name ?? found.importedAs ?? 'kbach';
      }
      this.traverse(path);
    },
  });
  return found;
}

/** Adds the import after the file's last one. */
function addImport(ast: any): void {
  const { body } = ast.program;
  const lastImport = body.findLastIndex((node: any) => n.ImportDeclaration.check(node));
  const kbach = b.importSpecifier(b.identifier('kbach'));
  body.splice(lastImport + 1, 0, b.importDeclaration([kbach], b.stringLiteral(PACKAGE)));
}

/**
 * Adds `kbach()` to `vite.config`, before `react()`. Running it again changes nothing.
 *
 * Only the shape the docs show is handled: `export default defineConfig({ plugins: [...] })`.
 */
export function patchViteConfig(source: string): PatchResult {
  return patchSource(source, 'vite.config', (ast) => {
    const { defineConfig, plugins, importedAs } = look(ast);
    if (!defineConfig) return 'no defineConfig(...) call found';
    if (!plugins) return "defineConfig(...)'s argument isn't a plain object with a \"plugins\" array";

    const name = importedAs ?? 'kbach';
    const hasPlugin = plugins.elements.some((el: any) => isCallTo(el, name));
    if (importedAs && hasPlugin) return false;

    if (!importedAs) addImport(ast);
    if (!hasPlugin) {
      const react = plugins.elements.findIndex((el: any) => isCallTo(el, 'react'));
      plugins.elements.splice(Math.max(react, 0), 0, b.callExpression(b.identifier(name), []));
    }
    return true;
  });
}

/** For `doctor`: whether `vite.config` already has `kbach()`. */
export const isViteConfigWired = (source: string) => isWired(patchViteConfig(source));
