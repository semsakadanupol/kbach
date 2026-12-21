import { b, isModuleExports, isString, isWired, n, patchSource, pluginsProperty, visit, type PatchResult } from './ast';

/**
 * The object a `babel.config.js` exports: Expo's `module.exports = function (api) { …; return {…}
 * }` (arrow functions too), or React Native CLI's `module.exports = {…}`. Anything else is null.
 */
function findExportedConfigObject(ast: any): any {
  let target: any = null;
  visit(ast, {
    visitAssignmentExpression(path: any) {
      const { left, right } = path.node;
      if (isModuleExports(left)) {
        const isFunction = n.FunctionExpression.check(right) || n.ArrowFunctionExpression.check(right);
        const value: any = isFunction ? right.body : right;
        if (n.ObjectExpression.check(value)) {
          target = value;
        } else if (n.BlockStatement.check(value)) {
          const returned: any = value.body.find((s: any) => n.ReturnStatement.check(s) && n.ObjectExpression.check(s.argument));
          if (returned) target = returned.argument;
        }
      }
      this.traverse(path);
    },
  });
  return target;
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
      config.properties.push(b.objectProperty(b.identifier('plugins'), b.arrayExpression([b.stringLiteral(pluginEntry)])));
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
