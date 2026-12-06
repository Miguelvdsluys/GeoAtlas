// Drives the app's WebView over the raw DevTools protocol: every quiz mode, a few questions each,
// checking that maps are drawn (country paths visible inside the map box) and collecting errors.
import { writeFileSync } from 'node:fs';

const targets = await (await fetch('http://localhost:9222/json')).json();
const target = targets.find((t) => t.type === 'page') ?? targets[0];
console.log('target:', target.url);
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
let id = 0;
const waiting = new Map();
const errors = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); return; }
  if (msg.method === 'Runtime.exceptionThrown') errors.push(`exception ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`.slice(0, 300));
  if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) errors.push(`${msg.params.type} ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 300));
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(`log ${msg.params.entry.text} ${msg.params.entry.url ?? ''}`.slice(0, 300));
};
const send = (method, params = {}) => new Promise((ok) => { const i = ++id; waiting.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (fn, ...args) => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); if (r.result) writeFileSync(`e2e-shots/${name}.png`, Buffer.from(r.result.data, 'base64')); };
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');

const go = (url) => evaluate((u) => { history.pushState({}, '', u); dispatchEvent(new PopStateEvent('popstate')); }, url);
const mapInfo = () => evaluate(() => {
  const q = document.querySelector('.quiz-question') || document.querySelector('.all-countries-game');
  const box = q?.querySelector('.quiz-map, .all-countries-map, .worldmap');
  const kind = q?.getAttribute('data-kind') || (q ? 'all' : null);
  if (!box) return { kind, map: false, text: document.querySelector('main')?.innerText.slice(0, 120) };
  const r = box.getBoundingClientRect();
  const svg = box.querySelector('svg');
  let visible = 0;
  svg?.querySelectorAll('path').forEach((p) => { const b = p.getBoundingClientRect(); if (b.width > 1 && b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom) visible++; });
  return { kind, map: true, svg: !!svg, paths: svg?.querySelectorAll('path').length ?? 0, visible, w: Math.round(r.width), h: Math.round(r.height), vw: innerWidth, vh: innerHeight };
});
const answer = () => evaluate(() => {
  const opt = document.querySelector('.quiz-option:not([disabled])');
  if (opt) { opt.click(); return 'option'; }
  const btns = [...document.querySelectorAll('.quiz-question button')];
  const give = btns.find((b) => /Klaar|Ik weet het niet|Geef op|Overslaan/.test(b.textContent));
  if (give) { give.click(); return 'giveup'; }
  return 'none';
});
const next = () => evaluate(() => { const n = document.querySelector('[data-testid="quiz-next"]'); if (n) { n.click(); return true; } return false; });

const modes = ['find-country', 'name-country', 'neighbors', 'pinpoint', 'physical', 'border', 'master', 'all-countries', 'capitals', 'silhouettes', 'higher-lower', 'mystery', 'ranking', 'flags', 'landscape'];
let bad = 0;
await wait(3000);
console.log('start page:', JSON.stringify(await evaluate(() => ({ url: location.href, text: document.body.innerText.slice(0, 80) }))));
for (const mode of modes) {
  await go(`/quizzes?start=1&mode=${mode}&region=world&difficulty=medium&game=untimed&count=6&input=choice`);
  for (let i = 0; i < 4; i++) {
    await wait(3000);
    const info = await mapInfo();
    const broken = info?.map && (!info.svg || info.visible < 3 || info.h < 80);
    if (broken) bad++;
    console.log(`${broken ? 'BROKEN' : 'ok    '} ${mode} q${i + 1} ${JSON.stringify(info)}`);
    await shot(`${mode}-${i + 1}`);
    if (mode === 'all-countries' || !info?.kind) break;
    const how = await answer();
    await wait(1200);
    if (!(await next())) { console.log(`  (could not continue ${mode}: ${how})`); break; }
  }
}
await go('/atlas'); await wait(3000); await shot('atlas');
console.log('atlas', JSON.stringify(await evaluate(() => { const s = document.querySelector('main svg'); return { paths: s?.querySelectorAll('path').length ?? 0 }; })));
console.log('\nerrors:\n' + [...new Set(errors)].slice(0, 80).join('\n'));
ws.close();
process.exit(bad ? 1 : 0);
