// Drives the app's WebView over the DevTools protocol: every quiz mode, a few questions each,
// checking that maps are drawn (country paths visible inside the map box) and collecting errors.
import { chromium } from 'playwright-core';

const modes = ['find-country', 'name-country', 'neighbors', 'pinpoint', 'physical', 'border', 'master', 'all-countries', 'capitals', 'silhouettes', 'higher-lower', 'mystery', 'ranking', 'flags', 'landscape'];
const browser = await chromium.connectOverCDP('http://localhost:9222');
const page = browser.contexts()[0].pages()[0];
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror ${e.message}`));
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(`${m.type()} ${m.text()}`); });
const go = (url) => page.evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')); }, url);
const mapInfo = () => page.evaluate(() => {
  const q = document.querySelector('.quiz-question') || document.querySelector('.all-countries-game');
  const box = q?.querySelector('.quiz-map, .all-countries-map, .worldmap');
  const kind = q?.getAttribute('data-kind') || (q ? 'all' : null);
  if (!box) return { kind, map: false, text: document.querySelector('main')?.innerText.slice(0, 120) };
  const r = box.getBoundingClientRect();
  const svg = box.querySelector('svg');
  let visible = 0;
  svg?.querySelectorAll('path').forEach((p) => { const b = p.getBoundingClientRect(); if (b.width > 1 && b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom) visible++; });
  return { kind, map: true, svg: !!svg, paths: svg?.querySelectorAll('path').length ?? 0, visible, w: Math.round(r.width), h: Math.round(r.height) };
});
let bad = 0;
for (const mode of modes) {
  await go(`/quizzes?start=1&mode=${mode}&region=world&difficulty=medium&game=untimed&count=6&input=choice`);
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(2500);
    const info = await mapInfo();
    const broken = info.map && (!info.svg || info.visible < 3 || info.h < 80);
    if (broken) bad++;
    console.log(`${broken ? 'BROKEN' : 'ok    '} ${mode} q${i + 1} ${JSON.stringify(info)}`);
    await page.screenshot({ path: `e2e-shots/${mode}-${i + 1}.png` });
    if (mode === 'all-countries') break;
    const opt = page.locator('.quiz-option:not([disabled])').first();
    if (await opt.count()) await opt.click();
    else {
      const giveUp = page.locator('.quiz-question button', { hasText: /Klaar|Ik weet het niet|Geef op|Overslaan/ }).first();
      if (await giveUp.count()) await giveUp.click();
      else { const svg = page.locator('.quiz-question svg').first(); if (await svg.count()) { const b = await svg.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); } }
      const confirm = page.locator('.quiz-question button', { hasText: /Bevestig|Controleer/ }).first();
      if (await confirm.count()) await confirm.click().catch(() => {});
    }
    const next = page.getByTestId('quiz-next');
    try { await next.waitFor({ timeout: 5000 }); await next.click(); } catch { console.log(`  (could not continue ${mode})`); break; }
  }
}
console.log('\nerrors:\n' + [...new Set(errors)].slice(0, 80).join('\n'));
await browser.close();
process.exit(bad ? 1 : 0);
