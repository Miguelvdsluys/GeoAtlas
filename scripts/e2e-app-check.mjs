// Drives the app's WebView over the raw DevTools protocol: every quiz mode, a few questions each,
// checking that maps are drawn (country paths visible inside the map box) and collecting errors.
import { writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const adb = (cmd) => { try { return execSync(`adb ${cmd}`, { encoding: 'utf8' }); } catch (e) { return String(e.stdout || e.message); } };
const appPid = () => adb('shell pidof com.geoatlas.game').trim();
let lastPid = appPid();
console.log('app pid', lastPid);

let id = 0;
let ws;
const waiting = new Map();
const errors = [];
function reforward() {
  const sock = (adb('shell cat /proc/net/unix').match(/webview_devtools_remote_\d+/) || [])[0];
  if (sock) { adb('forward --remove-all'); adb(`forward tcp:9222 localabstract:${sock}`); }
  return sock;
}
function explainLoss() {
  const pid = appPid();
  console.log(`   app pid was ${lastPid}, now ${pid || '(not running)'}${pid && pid !== lastPid ? ' -> the app process restarted' : ''}`);
  const log = adb('logcat -d -v brief');
  const lines = log.split('\n').filter((l) => /FATAL|AndroidRuntime|crash|Crash|renderer|Renderer|lowmemory|lmkd|Kill|kill|OutOfMemory|SIGSEGV|SIGABRT|ANR|chromium|cr_|WebView|Capacitor|ActivityManager: (Process|Start|Kill)|libc /.test(l));
  console.log('   --- logcat (relevant, last 120) ---\n' + lines.slice(-120).map((l) => '   ' + l.slice(0, 260)).join('\n'));
  lastPid = pid;
}
async function connect() {
  for (let tries = 0; tries < 10; tries++) {
    try {
      if (tries) reforward();
      const targets = await (await fetch('http://localhost:9222/json')).json();
      const target = targets.find((t) => t.type === 'page') ?? targets[0];
      if (target?.webSocketDebuggerUrl) {
        ws = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
        ws.onmessage = onMessage;
        ws.onclose = () => { errors.push('DEVTOOLS CONNECTION CLOSED (page crashed or reloaded?)'); for (const [, done] of waiting) done({}); waiting.clear(); };
        console.log('connected to', target.url);
        await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
        return true;
      }
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 2000));
  }
  return false;
}
function onMessage(ev) {
  const msg = JSON.parse(ev.data);
  if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); return; }
  if (msg.method === 'Runtime.exceptionThrown') errors.push(`exception ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`.slice(0, 300));
  if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) errors.push(`${msg.params.type} ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`.slice(0, 300));
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(`log ${msg.params.entry.text} ${msg.params.entry.url ?? ''}`.slice(0, 300));
  if (msg.method === 'Inspector.targetCrashed') errors.push('TARGET CRASHED');
}
const send = (method, params = {}) => new Promise((ok) => {
  if (!ws || ws.readyState !== 1) return ok({});
  const i = ++id;
  const timer = setTimeout(() => { if (waiting.has(i)) { waiting.delete(i); errors.push(`timeout on ${method}`); ok({ timeout: true }); } }, 15000);
  waiting.set(i, (m) => { clearTimeout(timer); ok(m); });
  ws.send(JSON.stringify({ id: i, method, params }));
});
const evaluate = async (fn, ...args) => {
  const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); if (r.result) writeFileSync(`e2e-shots/${name}.png`, Buffer.from(r.result.data, 'base64')); };
if (!(await connect())) { console.log('could not connect'); process.exit(1); }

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
  if (!ws || ws.readyState !== 1) { console.log(`!! lost the page before ${mode}`); explainLoss(); adb('shell am start -n com.geoatlas.game/.MainActivity'); await wait(8000); await connect(); await wait(3000); }
  await go(`/quizzes?start=1&mode=${mode}&region=world&difficulty=medium&game=untimed&count=6&input=choice`);
  for (let i = 0; i < 4; i++) {
    await wait(3000);
    const info = await mapInfo();
    if (info === undefined) { bad++; console.log(`DEAD   ${mode} q${i + 1}: page did not answer`); break; }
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
// New features on the dashboard and the daily page, and the home screen widget ("Land van de dag").
for (const [url, name, expect] of [['/', 'dashboard', /Weekcompetitie|Weekly league/], ['/daily', 'daily', /Warmer of kouder|Warmer or colder/], ['/atlas?layer=explore', 'explore', /landen ontdekt|countries discovered/]]) {
  await go(url); await wait(3500); await shot(`feature-${name}`);
  // textContent, not innerText: labels are upper-cased by CSS
  const ok = await evaluate((re) => new RegExp(re, 'i').test(document.body.textContent), expect.source);
  if (!ok) bad++;
  console.log(`${ok ? 'ok    ' : 'BROKEN'} feature ${name}`);
}
const widget = await evaluate(() => ({ plugin: !!window.Capacitor?.isPluginAvailable?.('GeoWidget') }));
await wait(1500);
const prefs = adb('shell run-as com.geoatlas.game cat shared_prefs/geoatlas_widget.xml');
const providers = adb('shell dumpsys appwidget');
const widgetOk = widget?.plugin && /(&quot;|")days(&quot;|")/.test(prefs) && /DailyWidget/.test(providers);
if (!widgetOk) bad++;
console.log(`${widgetOk ? 'ok    ' : 'BROKEN'} widget ${JSON.stringify(widget)} provider=${/DailyWidget/.test(providers)} prefs=${prefs.replace(/\s+/g, ' ').slice(0, 400)}`);
// In-app APK update: the native ApkInstaller plugin downloads the published APK and opens Android's installer.
const apk = await evaluate(async () => {
  const P = window.Capacitor?.Plugins?.ApkInstaller;
  if (!P) return { plugin: false };
  const can = await P.canInstall();
  const t0 = Date.now();
  try { await P.install({ url: 'https://github.com/Miguelvdsluys/GeoAtlas/releases/latest/download/GeoAtlas.apk' }); return { plugin: true, can, installer: 'opened', ms: Date.now() - t0 }; }
  catch (e) { return { plugin: true, can, error: String(e?.message || e) }; }
});
await wait(4000);
const top = adb('shell dumpsys activity activities').split('\n').find((l) => /topResumedActivity|mResumedActivity/.test(l))?.trim();
console.log('apk-install', JSON.stringify(apk), '| top:', top);
if (!apk.plugin || apk.error || !/packageinstaller|PackageInstaller/i.test(top ?? '')) { bad++; console.log('BROKEN apk-install'); }
console.log('\nerrors:\n' + [...new Set(errors)].slice(0, 80).join('\n'));
ws.close();
process.exit(bad ? 1 : 0);
