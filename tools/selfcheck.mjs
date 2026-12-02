import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const required = [
  'README.md',
  'package.json',
  'vite.config.js',
  'docs/CONTRACT.md',
  'docs/DEVELOPMENT_ROADMAP.md',
  'docs/PERFORMANCE_BASELINE.md',
  'docs/ASSET_MANIFEST.md',
  'src/main.js',
  'src/core/input.js',
  'src/game/player.js',
  'src/game/index.js',
  'src/vehicles/physics.js',
  'tools/phone-server.js',
];

const missing = required.filter((file) => !fs.existsSync(path.join(root, file)));
if (missing.length) {
  console.error(`Missing required files:\n${missing.map((file) => `- ${file}`).join('\n')}`);
  process.exit(1);
}

const jsFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== 'dist' && entry.name !== '.git') walk(file);
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) {
      jsFiles.push(file);
    }
  }
}

walk(path.join(root, 'src'));
walk(path.join(root, 'tools'));
for (const file of jsFiles) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
}

console.log(`Self-check passed: ${required.length} required files, ${jsFiles.length} JavaScript files syntax-checked.`);
