/**
 * Assembles a Vercel Build Output API v3 directory (.vercel/output) from the two builds:
 *
 *   static/              apps/web/dist, without source maps
 *   functions/api.func/  apps/server/dist/vercel.mjs — one Node function serves every /api/* path
 *   config.json          routes: immutable caching for hashed assets, the API's security headers
 *                        on every page, /api/* to the function, files, then the SPA fallback
 *
 * vercel.json makes this the project's build command; CI runs it too. Pass --skip-build to reuse
 * existing apps/web/dist and apps/server/dist.
 */
import { execSync } from 'node:child_process';
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Node 24 strips the types itself; the module has no imports, so it loads as-is.
import { securityHeaders } from '../apps/server/src/http/security-headers.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = path.join(root, '.vercel', 'output');
const webDist = path.join(root, 'apps', 'web', 'dist');
const serverDist = path.join(root, 'apps', 'server', 'dist');

if (!process.argv.includes('--skip-build')) {
  execSync('npm run build', { cwd: root, stdio: 'inherit' });
}

async function writeJson(file, value) {
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
}

await rm(out, { recursive: true, force: true });

await cp(webDist, path.join(out, 'static'), {
  recursive: true,
  filter: (source) => !source.endsWith('.map'),
});

const fn = path.join(out, 'functions', 'api.func');
await mkdir(fn, { recursive: true });
// Keep the bundle's own file name: its sourceMappingURL comment points at vercel.mjs.map.
for (const file of ['vercel.mjs', 'vercel.mjs.map']) {
  await cp(path.join(serverDist, file), path.join(fn, file));
}
await writeJson(path.join(fn, '.vc-config.json'), {
  runtime: 'nodejs24.x',
  handler: 'vercel.mjs',
  launcherType: 'Nodejs',
  // Express gets the plain Node request; body parsing stays ours (webhooks need the raw body).
  shouldAddHelpers: false,
  shouldAddSourcemapSupport: true,
  supportsResponseStreaming: true,
  maxDuration: 30,
  environment: { NODE_ENV: 'production' },
});

await writeJson(path.join(out, 'config.json'), {
  version: 3,
  routes: [
    {
      src: '^/assets/(.*)$',
      headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
      continue: true,
    },
    // The SPA gets the same headers Express sets on API responses (one definition for both).
    { src: '^/(?!api(?:/|$)).*$', headers: securityHeaders({ secure: true }), continue: true },
    { src: '^/api(?:/.*)?$', dest: '/api' },
    { handle: 'filesystem' },
    // A missing hashed asset is a 404, not the SPA (which would answer with HTML).
    { src: '^/assets/.*$', status: 404 },
    // Client-side routes have no file extension; anything else that is missing is a 404.
    { src: '^/[^.]*$', dest: '/index.html' },
  ],
});

console.log(`Vercel output written to ${path.relative(root, out)}`);
