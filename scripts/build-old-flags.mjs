/**
 * Makes public/old-flags/<id>.webp from svg files of Wikimedia Commons (only files in the public domain or CC0).
 * Save every file as <id>.svg (ids in src/data/oldFlags.ts) in one folder, then:
 *   node scripts/build-old-flags.mjs <folder>
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const dir = process.argv[2];
if (!dir) throw new Error('usage: node scripts/build-old-flags.mjs <folder with svg files>');
const out = new URL('../public/old-flags/', import.meta.url);
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.svg'))) {
  await sharp(path.join(dir, f), { density: 200 }).resize({ width: 600 }).webp({ quality: 82 }).toFile(new URL(f.replace('.svg', '.webp'), out).pathname);
}
