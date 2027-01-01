import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// element.test.ts asks for jsdom itself; the rest run in Node.
export default defineConfig({
  resolve: { alias: { 'react-native-svg': fileURLToPath(new URL('./test/react-native-svg.ts', import.meta.url)) } },
  // a test may go through every icon, which takes seconds on a busy computer
  test: { testTimeout: 30_000 },
});
