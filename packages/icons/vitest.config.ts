import { defineConfig } from 'vitest/config';

// element.test.ts asks for jsdom itself; the rest run in Node.
export default defineConfig({ test: {} });
