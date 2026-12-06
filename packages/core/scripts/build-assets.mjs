import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgRoot = resolve(__dirname, '..');
const outDir = resolve(pkgRoot, 'dist/assets');

mkdirSync(outDir, { recursive: true });

// 1. Bundle admin.js (HTMX + Alpine + helper)
const jsOut = resolve(outDir, 'admin.js');
await build({
  entryPoints: [resolve(pkgRoot, 'assets/admin.entry.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['es2020'],
  outfile: jsOut,
});

// 2. Compile Tailwind CSS v4 -> admin.css
const cssIn = resolve(pkgRoot, 'assets/admin.css');
const cssOut = resolve(outDir, 'admin.css');
const twBin = resolve(pkgRoot, 'node_modules/.bin/tailwindcss');

execFileSync(twBin, ['-i', cssIn, '-o', cssOut, '--minify'], {
  cwd: pkgRoot,
  stdio: 'inherit',
});

const jsGz = gzipSync(readFileSync(jsOut)).length;
const cssGz = gzipSync(readFileSync(cssOut)).length;
const totalGzKb = ((jsGz + cssGz) / 1024).toFixed(2);

console.log(
  `[nestadmin/core] Assets built: admin.js (${(statSync(jsOut).size / 1024).toFixed(1)}KB / ${(jsGz / 1024).toFixed(1)}KB gz), ` +
    `admin.css (${(statSync(cssOut).size / 1024).toFixed(1)}KB / ${(cssGz / 1024).toFixed(1)}KB gz), ` +
    `total gzipped = ${totalGzKb}KB`,
);
