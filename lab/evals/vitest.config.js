import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
// Prompt evals (docs/core/claude.md → Evals): real API calls, so they live outside `pnpm test`.
// `pnpm eval <tool>` runs evals/<tool>/*.eval.ts with the learner's key in ANTHROPIC_API_KEY.
export default defineConfig({
    test: {
        root: resolve(__dirname, '..'),
        include: ['evals/**/*.eval.ts'],
        environment: 'node',
        setupFiles: ['src/test-setup.ts'],
        testTimeout: 20 * 60_000,
        hookTimeout: 60_000,
        fileParallelism: false,
    },
});
