import { b, isModuleExports, isString, isWired, n, patchSource, pluginsProperty, visit, type PatchResult } from './ast';

/**
 * The object a `babel.config.js` exports: Expo's `module.exports = function (api) { …; return {…}
 * }` (arrow functions too), or the plain `module.exports = {…}`. Anything else is null.
 */
function findExportedConfigObject(ast: any): any {
  let config: any = null;
  visit(ast, {
    visitAssignmentExpression(path: any) {
      const { left, right } = path.node;
      if (isModuleExports(left)) config = configObjectIn(right) ?? config;
      this.traverse(path);
    },
  });
  return config;
}

/** The object `exported` is, or the one it returns. */
function configObjectIn(exported: any): any {
  const isFunction = n.FunctionExpression.check(exported) || n.ArrowFunctionExpression.check(exported);
  const value: any = isFunction ? exported.body : exported;
  if (n.ObjectExpression.check(value)) return value;
  if (!n.BlockStatement.check(value)) return null;

  const returnsObject = (s: any) => n.ReturnStatement.check(s) && n.ObjectExpression.check(s.argument);
  return (value.body.find(returnsObject) as any)?.argument ?? null;
}

/**
 * Adds `pluginEntry` to the config's `plugins`, creating the array if needed. Running it again
 * changes nothing.
 */
export function patchBabelConfigPlugin(source: string, pluginEntry: string): PatchResult {
  return patchSource(source, 'babel.config.js', (ast) => {
    const config = findExportedConfigObject(ast);
    if (!config) return "couldn't find a plain module.exports object or function returning one";

    const plugins = pluginsProperty(config);
    if (!plugins) {
      const onlyKbach = b.arrayExpression([b.stringLiteral(pluginEntry)]);
      config.properties.push(b.objectProperty(b.identifier('plugins'), onlyKbach));
      return true;
    }
    if (!n.ArrayExpression.check(plugins.value)) return '"plugins" exists but is not a plain array';

    // 'plugin', or ['plugin', { …options }]
    const isEntry = (el: any) => isString(n.ArrayExpression.check(el) ? el.elements[0] : el, pluginEntry);
    if (plugins.value.elements.some(isEntry)) return false;
    plugins.value.elements.push(b.stringLiteral(pluginEntry));
    return true;
  });
}

/** For `doctor`: whether the config already has the plugin. */
export const isBabelPluginWired = (source: string, pluginEntry: string) => isWired(patchBabelConfigPlugin(source, pluginEntry));
