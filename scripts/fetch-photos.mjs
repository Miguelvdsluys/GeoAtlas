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
 *
 * It also downloads the hand-picked country photos of scripts/curated/country-photos.mjs straight from Wikimedia
 * Commons, with src/data/country-photos.json as the index.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { ARTICLE_FILES, COUNTRY_PHOTOS } from './curated/country-photos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public/photos');
const indexFile = join(root, 'src/data/photos.json');
const force = process.argv.includes('--force');
const UA = 'GeoAtlasPhotoFetcher/1.0 (https://github.com/Miguelvdsluys/GeoAtlas; geography quiz app)';
const WIDTH = 720;

const { SKYLINES } = await import(join(root, 'src/data/skylines.ts'));
const { PHOTO_SPOTS } = await import(join(root, 'src/data/photoSpots.ts'));
const { CULTURE } = await import(join(root, 'src/data/culture.ts'));
const { CITY_FACTS } = await import(join(root, 'src/data/cityFacts.ts'));
const countries = JSON.parse(readFileSync(join(root, 'public/data/countries.json'), 'utf8'));
const list = Array.isArray(countries) ? countries : countries.countries ?? Object.values(countries);

const titles = new Set([
  ...list.flatMap((c) => (c.landmarks ?? []).map((l) => l.wiki)),
  ...SKYLINES.map((s) => s.wiki),
  ...CITY_FACTS.map((c) => c.wiki),
  ...PHOTO_SPOTS.flatMap((s) => (s.wiki ? [s.wiki] : [])),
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
    await sleep(Math.max(2000 * (i + 1), 1000 * (Number(r.headers.get('retry-after')) || 0)));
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

/** A file on Wikimedia Commons: its 960px thumbnail, its original and its page (with maker and licence). */
function commonsFile(name) {
  const n = name.replace(/ /g, '_');
  const h = createHash('md5').update(n).digest('hex');
  const dir = `${h[0]}/${h.slice(0, 2)}/${encodeURIComponent(n)}`;
  const base = 'https://upload.wikimedia.org/wikipedia/commons';
  return { thumb: `${base}/thumb/${dir}/960px-${encodeURIComponent(n)}`, orig: `${base}/${dir}`, page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(n)}` };
}
const getCommons = (f) => get(f.thumb).catch(() => get(f.orig));

async function save(res, file) {
  const img = sharp(Buffer.from(await res.arrayBuffer())).rotate().resize({ width: WIDTH, height: 540, fit: 'inside', withoutEnlargement: true });
  await img.jpeg({ quality: 68, mozjpeg: true }).toFile(join(outDir, file));
}

const failed = [];
let added = 0;
for (const title of [...titles].sort()) {
  const file = `${slug(title)}.jpg`;
  const own = ARTICLE_FILES[title] && commonsFile(ARTICLE_FILES[title]);
  if (!force && index[title] && existsSync(join(outDir, index[title].f)) && (!own || index[title].page === own.page)) continue;
  try {
    if (own) {
      // a new file name, because browsers keep the old photo for a long time
      const f = `${slug(title)}-${slug(ARTICLE_FILES[title]).slice(0, 20)}.jpg`;
      await save(await getCommons(own), f);
      if (index[title] && index[title].f !== f) rmSync(join(outDir, index[title].f), { force: true });
      index[title] = { f, page: own.page };
      added++;
      console.log(`ok   ${title}`);
      continue;
    }
    const summary = await (await get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`)).json();
    // the thumbnails are the same files on both hosts, and this one is reachable everywhere
    const src = thumbUrl(summary)?.replace('thumb.wikimedia.org', 'upload.wikimedia.org');
    if (!src) throw new Error('no image');
    if (/\.svg($|\.png$)/i.test(src) || /\.svg$/i.test(summary.originalimage?.source ?? '')) throw new Error('only an SVG (map, flag or logo)');
    await save(await get(src), file);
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

// ---------------------------------------------------------------------------------------------- country photos
const countryIndexFile = join(root, 'src/data/country-photos.json');
const oldCountry = existsSync(countryIndexFile) ? JSON.parse(readFileSync(countryIndexFile, 'utf8')) : {};
const country = {};
for (const [id, name, nl, en] of COUNTRY_PHOTOS) {
  const src = commonsFile(name);
  const old = oldCountry[id];
  const f = `land-${id.toLowerCase()}-${slug(name).slice(0, 20)}.jpg`;
  if (force || !existsSync(join(outDir, f)) || old?.page !== src.page) {
    try {
      await save(await getCommons(src), f);
      if (old && old.f !== f) rmSync(join(outDir, old.f), { force: true });
      added++;
      console.log(`ok   ${id} ${name}`);
    } catch (e) {
      failed.push(`${id} ${name}: ${e.message}`);
      console.log(`FAIL ${id} ${name}: ${e.message}`);
      if (old) country[id] = old;
      continue;
    }
    await sleep(150);
  }
  country[id] = { f, page: src.page, nl, en };
}
writeFileSync(countryIndexFile, JSON.stringify(Object.fromEntries(Object.entries(country).sort()), null, 1) + '\n');
console.log(`${Object.keys(country).length} of ${COUNTRY_PHOTOS.length} country photos available`);

console.log(`\n${added} new, ${Object.keys(index).length} of ${titles.size} photos available, ${failed.length} failed`);
if (failed.length) {
  writeFileSync(join(root, 'photos-failed.txt'), failed.join('\n') + '\n');
  console.log(failed.map((f) => `  - ${f}`).join('\n'));
}
