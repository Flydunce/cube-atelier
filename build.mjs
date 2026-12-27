import { build, context } from 'esbuild';
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(root, 'assets');
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

copyFileSync(resolve(root, 'src/styles.css'), resolve(outDir, 'style.css'));

const options = {
  entryPoints: [resolve(root, 'src/main.js')],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  outfile: resolve(outDir, 'game.js'),
  minify: true,
  legalComments: 'none',
  logLevel: 'info',
};

if (process.argv.includes('--watch')) {
  const ctx = await context(options);
  await ctx.watch();
  console.log('Watching for changes… (reload index.html after rebuild)');
} else {
  await build(options);
}
