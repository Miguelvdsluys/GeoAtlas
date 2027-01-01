// Adds days to the plan of the daily challenge (src/data/daily-plan.json), up to and including the given date:
//   npm run daily:plan -- 2030-12-31
// Days that are already in the plan never change: players on different versions of the app share them.
import fs from 'node:fs';
import { createServer } from 'vite';

const FILE = 'src/data/daily-plan.json';
const until = process.argv[2];
if (!/^\d{4}-\d\d-\d\d$/.test(until ?? '')) { console.error('usage: npm run daily:plan -- YYYY-MM-DD'); process.exit(1); }
const plan = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { from: '2027-01-01', days: [] };

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
try {
  const load = (f) => server.ssrLoadModule(f);
  const { loadTestAtlas, loadPhysGeoms } = await load('/src/test/fixtures.ts');
  const { dailyConfig } = await load('/src/lib/quiz/daily.ts');
  const { nextQuestion } = await load('/src/lib/quiz/engine.ts');
  const { planLine } = await load('/src/lib/quiz/planItem.ts');
  const { addDays, seeded } = await load('/src/lib/random.ts');
  const { makeT } = await load('/src/i18n/index.ts');
  const atlas = loadTestAtlas(), physGeoms = loadPhysGeoms(), tx = makeT('nl');
  for (let day = addDays(plan.from, plan.days.length); day <= until; day = addDays(day, 1)) {
    const cfg = dailyConfig(day);
    const ctx = { atlas, physGeoms, items: {}, mistakes: [], tx, rng: seeded(cfg.seed), cfg, used: new Set(), index: 0 };
    const lines = [];
    for (; ctx.index < cfg.count; ctx.index++) lines.push(planLine(nextQuestion(ctx)));
    plan.days.push(lines);
  }
  fs.writeFileSync(FILE, `{"from":"${plan.from}","days":[\n${plan.days.map((d) => JSON.stringify(d)).join(',\n')}\n]}\n`);
  console.log(`${plan.days.length} days, up to ${addDays(plan.from, plan.days.length - 1)}`);
} finally { await server.close(); }
