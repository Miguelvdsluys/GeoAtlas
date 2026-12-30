import { describe, it, expect } from 'vitest';
import { loadTestAtlas, loadPhysGeoms } from './fixtures';
import { makeT } from '@/i18n';
import { nextQuestion, type GenContext } from '@/lib/quiz/engine';
import { MODE_META, type QuizConfig, type QuizModeId, type Question } from '@/lib/quiz/types';
import { seeded } from '@/lib/random';
import type { Difficulty } from '@/lib/xp';

const atlas = loadTestAtlas();
const physGeoms = loadPhysGeoms();
const tx = makeT('nl');
const DIFFS: Difficulty[] = ['beginner', 'medium', 'advanced', 'expert'];

function run(mode: QuizModeId, variant: string, difficulty: Difficulty, seed: string, n: number) {
  const cfg: QuizConfig = { mode, variant, region: 'world', difficulty, gameMode: 'normal', count: n, timeLimit: 90, input: 'choice' };
  const ctx: GenContext = { atlas, physGeoms, items: {}, mistakes: [], tx, rng: seeded(seed), cfg, used: new Set(), index: 0 };
  const qs: Question[] = [];
  for (let i = 0; i < n; i++) { const q = nextQuestion(ctx); ctx.index++; if (q) qs.push(q); }
  return qs;
}

describe('quiz audit: no duplicates (many questions per mode, variant and difficulty)', () => {
  const problems: string[] = [];
  for (const mode of Object.keys(MODE_META).filter((m) => m !== 'all-countries' && m !== 'master') as QuizModeId[]) {
    for (const variant of MODE_META[mode as keyof typeof MODE_META].variants) {
      for (const d of DIFFS) {
        it(`${mode}/${variant}/${d}`, () => {
          for (let s = 0; s < 3; s++) {
            const qs = run(mode, variant, d, `${mode}${variant}${d}${s}`, 15);
            // same question text twice in one quiz
            const titles = qs.map((q) => q.title + JSON.stringify((q as { prompt?: unknown }).prompt ?? (q as { photo?: unknown }).photo ?? ''));
            const dupT = titles.filter((t, i) => titles.indexOf(t) !== i);
            if (dupT.length && variant !== 'match' && !['flag-match', 'hot-cold', 'higher-lower', 'ranking', 'mystery', 'border', 'neighbors', 'blitz'].includes(mode)) problems.push(`${mode}/${variant}/${d}: herhaalde vraag ${dupT[0].slice(0, 80)}`);
            for (const q of qs) {
              // four answers, or six on the hard levels: never an odd number (higher-or-lower compares two countries)
              if (q.kind === 'choice' && mode !== 'higher-lower' && !(mode === 'blitz' && q.options.length === 2) && ![4, 6].includes(q.options.length)) problems.push(`${mode}/${variant}/${d}: maar ${q.options.length} opties`);
              if (/\b(de|het) (meer|eiland|berg|rivier|gebergte|zee|golf|zeestraat|woestijn) (\S+(meer|eiland|zee|golf|woestijn|gebergte)|Mount|Lake|Golf|Straat|Zee)\b/.test(q.title)) problems.push(`${mode}/${variant}/${d}: dubbel soortwoord in "${q.title}"`);
              if (/\bde (meer|eiland|gebergte)\b/.test(q.title)) problems.push(`${mode}/${variant}/${d}: verkeerd lidwoord in "${q.title}"`);
              if (mode === 'silhouettes' && variant === 'normal' && q.kind === 'choice' && q.prompt.type === 'silhouette' && q.prompt.rotate) problems.push('silhouettes/normal: gedraaide vorm');
              if (q.kind === 'choice') {
                const labels = q.options.map((o) => o.label.toLowerCase());
                if (new Set(labels).size !== labels.length) problems.push(`${mode}/${variant}/${d}: dubbele opties ${labels.join(' | ')}`);
              }
              if (q.kind === 'match') {
                const r = q.pairs.map((p) => p.right);
                if (new Set(r).size !== r.length) problems.push(`${mode}: dubbele hoofdsteden in koppelvraag`);
              }
            }
          }
          expect(true).toBe(true);
        });
      }
    }
  }
  it('report', () => {
    const uniq = [...new Set(problems)];
    expect(uniq, uniq.slice(0, 20).join('\n')).toEqual([]);
  });
  it('physical features with the same name and kind', () => {
    const seen = new Map<string, string[]>();
    for (const f of atlas.features) {
      const k = `${f.kind}:${f.name.nl.toLowerCase()}`;
      seen.set(k, [...(seen.get(k) ?? []), f.id]);
    }
    const dups = [...seen].filter(([, ids]) => ids.length > 1);
    expect(dups.map(([k, ids]) => `${k}: ${ids.join(', ')}`)).toEqual([]);
  });
});
