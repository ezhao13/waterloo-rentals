/**
 * Bundles the server into self-contained ESM files (no node_modules needed at
 * runtime): dist/server.mjs (local/Docker), dist/vercel.mjs (Vercel function),
 * dist/migrate.mjs. SQL migrations are copied next to them.
 */
import { cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { build } from 'esbuild';

const root = fileURLToPath(new URL('.', import.meta.url));
const outdir = `${root}dist`;

await rm(outdir, { recursive: true, force: true });
await build({
  absWorkingDir: root,
  entryPoints: {
    server: 'src/index.ts',
    vercel: 'src/vercel.ts',
    migrate: 'src/db/migrate-cli.ts',
  },
  outdir,
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  outExtension: { '.js': '.mjs' },
  sourcemap: true,
  legalComments: 'none',
  // Development-only pretty printer, loaded by pino as a transport.
  external: ['pino-pretty'],
  // CommonJS dependencies bundled into ESM still call require() for builtins.
  banner: {
    js: "import { createRequire as __wrCreateRequire } from 'node:module'; const require = __wrCreateRequire(import.meta.url);",
  },
  logLevel: 'warning',
});
await cp(`${root}src/db/migrations`, `${outdir}/migrations`, { recursive: true });
console.log('server bundle written to apps/server/dist');
