#!/usr/bin/env node
/**
 * Generates the Google Play store graphics in store/: the 512×512 app icon, the 1024×500 feature graphic and
 * phone screenshots (1080×1920) of the app with sample progress.
 * Usage: npm run build && npx vite preview --port 4173 & node scripts/store-assets.mjs [nl|en]
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.STORE_BASE_URL || 'http://localhost:4173';
const lang = process.argv[2] || 'nl';
const out = path.resolve('store');
fs.mkdirSync(path.join(out, 'screenshots', lang), { recursive: true });

const NAVY = '#0b1b2b';
const globe = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}">
  <defs><radialGradient id="o" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#1d6f8f"/><stop offset="1" stop-color="#0b2a44"/></radialGradient></defs>
  <circle cx="32" cy="32" r="21" fill="url(#o)"/>
  <path d="M22 22c4-3 9-2 11 1 2 3-1 5 2 7s7 0 8 3-3 7-7 7c-3 0-4 3-7 2s-2-5-5-6-5-3-4-7 1-5 2-7z" fill="#2bb58a"/>
  <path d="M40 18c3 1 6 4 7 7-2 0-4-1-5-3s-3-2-2-4z" fill="#2bb58a"/>
  <g fill="none" stroke="#e9d8b4" stroke-opacity=".55" stroke-width="1.2"><ellipse cx="32" cy="32" rx="9" ry="21"/><path d="M11 32h42M14 22h36M14 42h36"/></g>
  <circle cx="32" cy="32" r="21" fill="none" stroke="#e9d8b4" stroke-width="2"/>
</svg>`;

/** Sample progress so the screenshots show a used app (same shape as the persisted zustand store). */
async function sampleProgress() {
  const data = JSON.parse(fs.readFileSync('public/data/countries.json', 'utf8'));
  const ids = data.countries.filter((c) => c.sovereign).map((c) => c.id);
  const items = {};
  const now = Date.now();
  ids.slice(0, 150).forEach((id, i) => ['loc', 'cap', 'flag', 'shape', 'nb'].forEach((s, j) => {
    if ((i + j) % 4 === 0) return;
    const n = 3 + ((i * 7 + j) % 6);
    const c = Math.min(n, Math.round(n * (0.5 + ((i * 13 + j * 5) % 50) / 100)));
    items[`${s}:${id}`] = { n, c, w: n - c, h: 0, ms: n * 3800, last: now - i * 3600e3, hist: Array.from({ length: n }, (_, k) => (k < c ? 1 : 0)), ef: 2.5, reps: 2, due: 0, iv: 3 };
  }));
  const activity = {}, quizzes = [];
  const modes = ['find-country', 'capitals', 'flags', 'silhouettes', 'neighbors', 'blitz', 'trivia'];
  for (let d = 0; d < 70; d++) {
    if (d % 5 === 4) continue;
    const dt = new Date(now - d * 86400e3);
    const key = dt.toISOString().slice(0, 10);
    const ans = 14 + (d * 7) % 36;
    activity[key] = { xp: ans * 10, answers: ans, correct: Math.round(ans * 0.78), ms: ans * 3900, quizzes: 2, minutes: 10 + (d % 9) };
    for (let q = 0; q < 2; q++) {
      const ts = new Date(dt).setHours([8, 13, 16, 19, 21][(d + q) % 5], 15);
      quizzes.push({ id: `${d}-${q}`, mode: modes[(d + q) % modes.length], region: 'world', difficulty: 'medium', gameMode: 'classic', ts, day: key, questions: 10, correct: 8, score: 0.6 + ((d * 3 + q * 11) % 38) / 100, points: 8, xp: 90, durationMs: 95000, mistakes: [] });
    }
  }
  const today = new Date(now).toISOString().slice(0, 10);
  return { state: { version: 1, xp: 18600, items, quizzes, activity, streak: { current: 12, best: 23, lastDay: today }, records: {}, daily: {}, achievements: {}, mistakes: [], goals: [], journey: {}, session: null, counters: { quizzes: 132, perfect: 14 }, updatedAt: now }, version: 1 };
}

const browser = await chromium.launch();

// App icon: full square (Google Play rounds the corners itself).
{
  const p = await browser.newPage({ viewport: { width: 512, height: 512 } });
  await p.setContent(`<body style="margin:0;background:${NAVY};height:512px;overflow:hidden">${globe(512)}</body>`);
  await p.screenshot({ path: path.join(out, 'icon-512.png'), omitBackground: false });
  await p.close();
}

// Feature graphic 1024×500.
{
  const title = lang === 'nl' ? 'Leer de wereld kennen' : 'Get to know the world';
  const sub = lang === 'nl' ? 'Landen, hoofdsteden, vlaggen en meer — met kaarten, quizzen en vrienden' : 'Countries, capitals, flags and more — with maps, quizzes and friends';
  const p = await browser.newPage({ viewport: { width: 1024, height: 500 } });
  await p.setContent(`<!doctype html><html><head><link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&family=Inter:wght@500&display=swap" rel="stylesheet"></head>
  <body style="margin:0;width:1024px;height:500px;overflow:hidden;background:radial-gradient(circle at 78% 50%,#14405e 0,#0b1b2b 62%);font-family:Inter,system-ui,sans-serif;color:#fff;position:relative">
    <div style="position:absolute;left:64px;top:0;bottom:0;width:520px;display:flex;flex-direction:column;justify-content:center;gap:18px">
      <div style="font:600 30px Fraunces,serif;color:#e9d8b4;letter-spacing:.5px">GeoAtlas</div>
      <div style="font:600 58px/1.05 Fraunces,serif">${title}</div>
      <div style="font-size:22px;line-height:1.4;color:rgba(255,255,255,.72)">${sub}</div>
    </div>
    <div style="position:absolute;right:40px;top:30px">${globe(440)}</div>
  </body></html>`, { waitUntil: 'networkidle' }).catch(() => {});
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(out, `feature-graphic-${lang}.png`) });
  await p.close();
}

// Phone screenshots: 360×640 CSS pixels at 3× = 1080×1920.
const state = JSON.stringify(await sampleProgress());
const shots = [
  ['1-dashboard', '/'],
  ['2-quiz-map', '/quizzes?mode=find-country&region=europe&start=1'],
  ['3-flags', '/quizzes?mode=flags&region=world&start=1'],
  ['4-atlas', '/atlas'],
  ['5-progress', '/progress'],
  ['6-insights', '/progress#insights'],
  ['7-quizzes', '/quizzes'],
];
const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, locale: lang === 'nl' ? 'nl-NL' : 'en-GB' });
await ctx.addInitScript(([s, l]) => {
  try {
    localStorage.setItem('geoatlas-progress', s);
    const cur = JSON.parse(localStorage.getItem('geoatlas-settings') || '{"state":{},"version":0}');
    cur.state = { ...cur.state, lang: l, theme: 'light' };
    localStorage.setItem('geoatlas-settings', JSON.stringify(cur));
  } catch { /* ignore */ }
}, [state, lang]);
for (const [name, url] of shots) {
  const p = await ctx.newPage();
  await p.goto(BASE + url);
  await p.waitForTimeout(3500);
  if (url.endsWith('#insights')) await p.evaluate(() => document.getElementById('insights-title')?.scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(out, 'screenshots', lang, `${name}.png`) });
  await p.close();
}
await browser.close();
console.log(`Store graphics written to ${out}`);
