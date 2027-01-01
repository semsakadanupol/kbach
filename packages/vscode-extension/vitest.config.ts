import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// "vscode" exists only inside the editor: extension.test.ts runs against a stand-in.
export default defineConfig({
  resolve: { alias: { vscode: fileURLToPath(new URL('./test/fakeVscode.ts', import.meta.url)) } },
});
