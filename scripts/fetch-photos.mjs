#!/usr/bin/env node
/**
 * Downloads the photos the quizzes use (landmarks, skylines, culture clues) from Wikipedia once, shrinks them and
 * stores them in public/photos, with src/data/photos.json as the index. The app then serves them from its own
 * hosting, so the photo quizzes never depend on Wikipedia while playing.
 *
 *   node --experimental-strip-types scripts/fetch-photos.mjs [--force]
 *
 * Runs in the "Photos" GitHub workflow (the dev container cannot reach Wikipedia). Already downloaded photos are
 * kept unless --force is given.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public/photos');
const indexFile = join(root, 'src/data/photos.json');
const force = process.argv.includes('--force');
const UA = 'GeoAtlasPhotoFetcher/1.0 (https://github.com/Miguelvdsluys/GeoAtlas; geography quiz app)';
const WIDTH = 720;

const { SKYLINES } = await import(join(root, 'src/data/skylines.ts'));
const { CULTURE } = await import(join(root, 'src/data/culture.ts'));
const countries = JSON.parse(readFileSync(join(root, 'public/data/countries.json'), 'utf8'));
const list = Array.isArray(countries) ? countries : countries.countries ?? Object.values(countries);

const titles = new Set([
  ...list.flatMap((c) => (c.landmarks ?? []).map((l) => l.wiki)),
  ...SKYLINES.map((s) => s.wiki),
  ...CULTURE.filter((c) => c.wiki).map((c) => c.wiki),
]);

const slug = (t) => t.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const index = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, 'utf8')) : {};
mkdirSync(outDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, tries = 4) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
    if (r.ok) return r;
    if (i >= tries || (r.status !== 429 && r.status < 500)) throw new Error(`${r.status} ${url}`);
    await sleep(2000 * (i + 1));
  }
}

/** Wikimedia only serves a fixed set of thumbnail widths; 960 is one of them. */
function thumbUrl(summary) {
  const orig = summary.originalimage;
  const thumb = summary.thumbnail?.source;
  if (orig && orig.width <= 1280) return orig.source;
  if (thumb && /\/\d+px-/.test(thumb)) return thumb.replace(/\/\d+px-/, '/960px-');
  return orig?.source ?? thumb;
}

const failed = [];
let added = 0;
for (const title of [...titles].sort()) {
  const file = `${slug(title)}.jpg`;
  if (!force && index[title] && existsSync(join(outDir, index[title].f))) continue;
  try {
    const summary = await (await get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`)).json();
    const src = thumbUrl(summary);
    if (!src) throw new Error('no image');
    if (/\.svg($|\.png$)/i.test(src) || /\.svg$/i.test(summary.originalimage?.source ?? '')) throw new Error('only an SVG (map, flag or logo)');
    const buf = Buffer.from(await (await get(src)).arrayBuffer());
    const img = sharp(buf).rotate().resize({ width: WIDTH, height: 540, fit: 'inside', withoutEnlargement: true });
    await img.jpeg({ quality: 68, mozjpeg: true }).toFile(join(outDir, file));
    index[title] = { f: file, page: summary.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}` };
    added++;
    console.log(`ok   ${title}`);
  } catch (e) {
    failed.push(`${title}: ${e.message}`);
    console.log(`FAIL ${title}: ${e.message}`);
  }
  await sleep(150);
}

// drop photos that are no longer used
for (const t of Object.keys(index)) if (!titles.has(t)) delete index[t];
writeFileSync(indexFile, JSON.stringify(Object.fromEntries(Object.entries(index).sort()), null, 1) + '\n');
console.log(`\n${added} new, ${Object.keys(index).length} of ${titles.size} photos available, ${failed.length} failed`);
if (failed.length) {
  writeFileSync(join(root, 'photos-failed.txt'), failed.join('\n') + '\n');
  console.log(failed.map((f) => `  - ${f}`).join('\n'));
}
