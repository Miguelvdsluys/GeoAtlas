/**
 * Works out which colours of a flag can be left out for "Kleur de vlag": per country the colours that cover enough of
 * the flag, with the fills in public/flags/<code>.svg that paint them. Run again after changing the flags:
 *   node scripts/build-flag-fills.mjs
 */
import fs from 'node:fs';
import sharp from 'sharp';

const root = new URL('../', import.meta.url);
const countries = JSON.parse(fs.readFileSync(new URL('public/data/countries.json', root), 'utf8'));
const list = (Array.isArray(countries) ? countries : countries.countries).filter((c) => c.sovereign);
const NAMED = { red: '#ff0000', white: '#ffffff', black: '#000000', gold: '#ffd700', green: '#008000', blue: '#0000ff', gray: '#808080', yellow: '#ffff00' };
const FILL = /((?:fill|stroke|stop-color)=")(#[0-9a-f]{3,6}|[a-z]+)(")/gi;
const MIN_SHARE = 0.1;

const rgb = (token) => {
  let h = NAMED[token.toLowerCase()] ?? token;
  if (!/^#/.test(h)) return null;
  if (h.length === 4) h = '#' + [...h.slice(1)].map((x) => x + x).join('');
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
};
/** The everyday name of a colour (the same names as flagColors in countries.json). */
function nameOf([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 510;
  if (l < 0.1 || (d < 25 && l < 0.2)) return 'black';
  if (l > 0.93) return 'white';
  if (d < 25) return null;
  const h = (60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4)) % 360;
  // in between two names (the orange-red of Bhutan, the orange-yellow of Armenia): nobody could say which one is right
  if ((h > 12 && h < 17) || (h >= 38 && h < 43)) return null;
  if (h < 17 || h >= 335) return 'red';
  if (h < 38) return 'orange';
  if (h < 68) return 'yellow';
  if (h < 175) return 'green';
  if (h < 270) return h < 212 && l > 0.4 ? 'lightblue' : 'blue';
  return null;
}
const W = 160, H = 120;
const pixels = (svg) => sharp(Buffer.from(svg)).resize(W, H, { fit: 'fill' }).flatten({ background: '#fff' }).raw().toBuffer();

const out = {};
for (const c of list) {
  const svg = fs.readFileSync(new URL(`public/flags/${c.cca2.toLowerCase()}.svg`, root), 'utf8');
  if (svg.length > 60_000) continue; // coats of arms with hundreds of shades
  const groups = {};
  for (const [, , token] of svg.matchAll(FILL)) {
    const v = rgb(token);
    const n = v && nameOf(v);
    if (n) (groups[n] ??= new Set()).add(token);
  }
  const real = await pixels(svg);
  const parts = [];
  for (const [name, tokens] of Object.entries(groups)) {
    if (!c.flagColors.includes(name)) continue;
    const a = await pixels(svg.replace(FILL, (m, x, t, y) => (tokens.has(t) ? `${x}#ff00ff${y}` : m)));
    const by = {};
    let n = 0;
    for (let i = 0; i < a.length; i += 3) {
      if (Math.abs(a[i] - real[i]) + Math.abs(a[i + 1] - real[i + 1]) + Math.abs(a[i + 2] - real[i + 2]) < 60) continue;
      n++;
      const k = '#' + [real[i], real[i + 1], real[i + 2]].map((x) => x.toString(16).padStart(2, '0')).join('');
      by[k] = (by[k] || 0) + 1;
    }
    // pixels of this colour that are painted some other way (no fill of its own) would give the answer away
    let left = 0;
    for (let i = 0; i < real.length; i += 3) if (nameOf([real[i], real[i + 1], real[i + 2]]) === name && a[i] === real[i] && a[i + 1] === real[i + 1] && a[i + 2] === real[i + 2]) left++;
    if (n / (W * H) < MIN_SHARE || left / (W * H) > 0.004) continue;
    const hex = Object.entries(by).sort((x, y) => y[1] - x[1])[0][0];
    parts.push([name, hex, [...tokens]]);
  }
  // with only one colour left over there is nothing to recognise the flag by
  if (parts.length && Object.keys(groups).length > 1) out[c.id] = parts;
}
const lines = Object.entries(out).sort().map(([id, p]) => `  ${JSON.stringify(id)}: ${JSON.stringify(p)}`);
fs.writeFileSync(new URL('src/data/flagFills.json', root), `{\n${lines.join(',\n')}\n}\n`);
console.log(`${lines.length} of ${list.length} flags; missing: ${list.filter((c) => !out[c.id]).map((c) => c.id).join(' ')}`);
