import { b, isModuleExports, isNamed, isProperty, isString, isWired, n, patchSource, pluginsProperty, visit, type PatchResult } from './ast';

const PLUGIN_ENTRY = 'kbach-react/postcss';

/**
 * The object a PostCSS config exports: `module.exports = {…}`, `export default {…}`, or `const
 * config = {…}; export default config;` (create-next-app's). Anything else is null.
 */
function findExportedConfigObject(ast: any): any {
  let target: any = null;
  function use(value: any): void {
    if (n.ObjectExpression.check(value)) target = value;
    else if (n.Identifier.check(value)) target = objectInVariable(ast, value.name);
  }

  visit(ast, {
    visitAssignmentExpression(path: any) {
      if (isModuleExports(path.node.left)) use(path.node.right);
      this.traverse(path);
    },
    visitExportDefaultDeclaration(path: any) {
      use(path.node.declaration);
      this.traverse(path);
    },
  });
  return target;
}

/** The object a variable is declared with, or null. */
function objectInVariable(ast: any, name: string): any {
  let found: any = null;
  visit(ast, {
    visitVariableDeclarator(path: any) {
      const { id, init } = path.node;
      if (isNamed(id, name) && n.ObjectExpression.check(init)) found = init;
      this.traverse(path);
    },
  });
  return found;
}

/**
 * Adds `'kbach-react/postcss': {}` to `plugins`, as an object or an array, whichever the config
 * uses (an object when there's none). Running it again changes nothing.
 */
export function patchPostcssConfig(source: string): PatchResult {
  return patchSource(source, 'postcss config', (ast) => {
    const config = findExportedConfigObject(ast);
    if (!config) return "couldn't find a plain module.exports/export default object";

    const entry = b.objectProperty(b.stringLiteral(PLUGIN_ENTRY), b.objectExpression([]));
    const plugins = pluginsProperty(config)?.value;
    if (!plugins) {
      config.properties.push(b.objectProperty(b.identifier('plugins'), b.objectExpression([entry])));
      return true;
    }
    if (n.ObjectExpression.check(plugins)) {
      if (plugins.properties.some((p: any) => isProperty(p) && isString(p.key, PLUGIN_ENTRY))) return false;
      plugins.properties.push(entry);
      return true;
    }
    if (n.ArrayExpression.check(plugins)) {
      if (plugins.elements.some((el: any) => isString(el, PLUGIN_ENTRY))) return false;
      plugins.elements.push(b.stringLiteral(PLUGIN_ENTRY));
      return true;
    }
    return '"plugins" exists but is neither a plain object nor an array';
  });
}

/** For `doctor`: whether the config already has the plugin. */
export const isPostcssConfigWired = (source: string) => isWired(patchPostcssConfig(source));
