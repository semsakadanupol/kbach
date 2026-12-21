'use strict';

const path = require('path');
const fs = require('fs');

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

// Compares paths ignoring case and separators: Metro's filename may not match `path.join`'s
// spelling on Windows, and missing the config file here would make it require itself.
function samePath(a, b) {
  return !!a && path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
}

/**
 * A new AST statement that applies the config file.
 *
 * Never cache or reuse the node: Babel changes a node while it transforms a file, and a shared node
 * breaks Metro with "Invalid call at line <unknown>".
 *
 * No try/catch around the require: a broken config should fail the bundle where people can see it.
 */
function buildConfigStatement(template, configPath) {
  return template(`require('@kbach/react-native').applyKbachConfig(require(${JSON.stringify(configPath)}));`)();
}

/** `configRoot` (an option) is where `kbach.config.js` is: the folder Metro runs in by default. */
module.exports = function kbachReactNativeBabelPlugin({ template }, options) {
  const configPath = path.join((options && options.configRoot) || process.cwd(), 'kbach.config.js');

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
      if (!fs.existsSync(configPath) || samePath(filename, configPath)) return;
      file.ast.program.body.unshift(buildConfigStatement(template, configPath));
    },
    visitor: {},
  };
};

