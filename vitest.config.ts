import { defineConfig } from 'vitest/config';

/**
 * graphql ships ESM (`module`) and CJS (`main`) builds without an exports map.
 * Node (tsx, the esbuild bundle) always loads the CJS build, but Vite would hand
 * our source the ESM one while Yoga and graphql-tools load CJS, and two copies
 * break `instanceof GraphQLError`. Pin tests to the build production uses.
 */
const serverResolve = { alias: [{ find: /^graphql$/, replacement: 'graphql/index.js' }] };

export default defineConfig({
  test: {
    projects: [
      {
        resolve: serverResolve,
        test: {
          name: 'unit',
          environment: 'node',
          include: [
            'packages/*/src/**/*.test.ts',
            'apps/server/src/**/*.test.ts',
            'e2e/fakes/**/*.test.ts',
          ],
        },
      },
      // React component tests: config (jsdom, React plugin) lives with the app.
      'apps/web',
      {
        resolve: serverResolve,
        test: {
          name: 'integration',
          environment: 'node',
          include: ['apps/server/test/integration/**/*.int.test.ts'],
          globalSetup: ['apps/server/test/integration/global-setup.ts'],
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['apps/server/src/**/*.ts', 'packages/shared/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/generated/**', '**/*-cli.ts', 'apps/server/src/index.ts'],
      reporter: ['text-summary', 'html'],
    },
  },
});
