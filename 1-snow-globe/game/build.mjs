// Tiny zero-dependency build step: inlines src/style.css and src/*.js into a single portable index.html.
// Usage: node build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, 'src');
const css = fs.readFileSync(path.join(src, 'style.css'), 'utf8');
const jsFiles = fs.readdirSync(src).filter((f) => /^\d+_.*\.js$/.test(f)).sort();
const js = jsFiles.map((f) => `// ───────────────────────── ${f} ─────────────────────────\n` + fs.readFileSync(path.join(src, f), 'utf8')).join('\n\n');
const head = fs.readFileSync(path.join(src, 'shell_head.html'), 'utf8');
const out = head.replace('/*__CSS__*/', () => css.trim()).replace('/*__JS__*/', () => js.trim());
fs.writeFileSync(path.join(root, 'index.html'), out, 'utf8');
console.log(`Built index.html (${(out.length / 1024).toFixed(1)} KB) from ${jsFiles.length} JS chunks: ${jsFiles.join(', ')}`);
