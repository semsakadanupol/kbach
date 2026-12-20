'use strict';

const path = require('path');
const fs = require('fs');
const template = require('@babel/template').default;

/**
 * Adds a `@jsxImportSource @kbach/react-native` comment to each app file, so Metro's JSX goes
 * through @kbach/react-native/jsx-runtime. Done per file, not as a global preset option, so
 * node_modules and React Native's own code keep the normal runtime.
 *
 * It also applies `kbach.config.js` when one exists, so apps don't call `applyKbachConfig` by hand.
 * A config change needs a dev-server restart.
 *
 * Plain CommonJS: it runs inside a Metro/Babel worker, which can't load TypeScript.
 */

// Config path per root: undefined = not checked yet, null = no file. Only the path is cached, never
// the AST (see `buildConfigStatement`).
const _configPathCache = new Map();

function resolveConfigPath(root) {
  if (_configPathCache.has(root)) return _configPathCache.get(root);
  const configPath = path.join(root, 'kbach.config.js');
  const resolved = fs.existsSync(configPath) ? configPath : null;
  _configPathCache.set(root, resolved);
  return resolved;
}

// Compares paths ignoring case and separators: Metro's filename may not match `path.join`'s
// spelling on Windows, and missing the config file here would make it require itself.
function samePath(a, b) {
  return !!a && !!b && path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
}

/**
 * Builds a new AST statement that applies `kbach.config.js`, or returns `null` if there's no file
 * at `root`. `root` is `process.cwd()` unless the plugin gets a `configRoot` option.
 *
 * Never cache or reuse the node: Babel changes a node while it transforms a file, and a shared node
 * breaks Metro with "Invalid call at line <unknown>".
 *
 * No try/catch around the require: a broken config should fail the bundle where people can see it.
 */
function buildConfigStatement(root) {
  const configPath = resolveConfigPath(root);
  if (configPath === null) return null;

  const buildStatement = template(
    `require('@kbach/react-native').applyKbachConfig(require(${JSON.stringify(configPath)}));`,
  );
  return buildStatement();
}

module.exports = function kbachReactNativeBabelPlugin(_babel, options) {
  const configRoot = (options && options.configRoot) || process.cwd();

  return {
    name: 'kbach-react-native',
    pre(file) {
      const filename = file.opts && file.opts.filename;
      if (filename && filename.indexOf('node_modules') !== -1) return;

      // Skip Metro's virtual modules (polyfills). Their IDs contain a NUL character, in the middle
      // of the filename because Metro puts the project root in front, so search the whole string.
      // They run before `require` exists, so adding a require there crashes the app at startup.
      if (filename && filename.indexOf(String.fromCharCode(0)) !== -1) return;

      const comments = file.ast.comments || (file.ast.comments = []);
      const alreadySet = comments.some((c) => /@jsxImportSource|@jsxRuntime/.test(c.value));
      if (!alreadySet) {
        comments.unshift({ type: 'CommentLine', value: ' @jsxImportSource @kbach/react-native' });
      }

      // Never add the statement to kbach.config.js itself; it would require itself.
      if (samePath(filename, resolveConfigPath(configRoot))) return;

      const configStatement = buildConfigStatement(configRoot);
      if (configStatement) {
        file.ast.program.body.unshift(configStatement);
      }
    },
    visitor: {},
  };
};

/** Exported for tests only — clears the per-root config-path cache between test cases. */
module.exports._resetForTests = function resetForTests() {
  _configPathCache.clear();
};
