// Packages the site for Vercel (run by `npm run build:vercel` after `npm run build`), in
// Vercel's Build Output API layout:
//   .vercel/output/static/            the React site from dist/
//   .vercel/output/functions/api.func the Express API (server/vercel.ts) bundled into one file
//   .vercel/output/config.json        routes: /api/* to the function, every other page to the site
import { cp, rm, writeFile } from 'node:fs/promises';
import { build } from 'vite';

const OUT = '.vercel/output';
const FN = `${OUT}/functions/api.func`;
const SECURITY_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY' };

await rm(OUT, { recursive: true, force: true });
await cp('dist', `${OUT}/static`, { recursive: true });

await build({
  configFile: false,
  logLevel: 'warn',
  ssr: { noExternal: true, target: 'node' },
  build: {
    ssr: 'server/vercel.ts',
    outDir: FN,
    emptyOutDir: false,
    copyPublicDir: false,
    target: 'node22',
    minify: false,
    rolldownOptions: { output: { format: 'esm', entryFileNames: 'index.mjs' } },
  },
});

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

await writeFile(`${FN}/.vc-config.json`, json({
  runtime: 'nodejs24.x',
  handler: 'index.mjs',
  launcherType: 'Nodejs',
  shouldAddHelpers: false,
  supportsResponseStreaming: true,
  maxDuration: 60,
}));

await writeFile(`${OUT}/config.json`, json({
  version: 3,
  routes: [
    // The API sets its own headers.
    { src: '^/(?!api(?:/|$)).*$', headers: SECURITY_HEADERS, continue: true },
    { src: '^/assets/.*$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
    { handle: 'filesystem' },
    { src: '^/api(?:/(.*))?$', dest: '/api?__path=$1' },
    // Page addresses such as /loans or /admin/customers are handled by the React app.
    { src: '^/(.*)$', dest: '/index.html' },
  ],
}));

console.log(`Vercel output written to ${OUT}`);
