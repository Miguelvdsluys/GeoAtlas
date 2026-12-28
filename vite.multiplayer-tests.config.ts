import { defineConfig } from 'vitest/config';
import path from 'node:path';
export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: {
    reporters: ['default', 'github-actions'],
    environment: 'node',
    include: ['src/test/multiplayer.rules.ts', 'src/test/challenge.rules.ts', 'src/test/playerNames.rules.ts', 'src/test/conquest.rules.ts'],
    testTimeout: 60000,
    hookTimeout: 60000,
    maxWorkers: 1,
    minWorkers: 1,
  },
});
