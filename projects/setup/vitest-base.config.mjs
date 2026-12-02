import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Vitest base config for the Angular unit-test builder. A workspace uses it with a one-line
 * `vitest-base.config.ts` in its root that re-exports this file (the builder only looks for that name).
 */
export default defineConfig({
  test: {
    // Reusing the module graph between spec files is ~2x faster. Specs must not rely on per-file
    // `vi.mock` of modules that other specs also import, or on leftover global state.
    isolate: false,
    globalSetup: fileURLToPath(new URL('./test-globals.mjs', import.meta.url)),
  },
});
