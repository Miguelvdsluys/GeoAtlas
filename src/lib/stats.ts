import type { AtlasData, Continent } from '@/data/types';
import type { ProgressData } from '@/state/progress';
import { countryMastery, itemKey, strength, COUNTRY_SKILLS, type Skill } from './srs';
import { addDays, dayKey, seeded, pick } from './random';
import type { QuizConfig, QuizModeId } from './quiz/types';
import { FACTS } from '@/data/curated';

export const CONTINENTS: Continent[] = ['europe', 'asia', 'africa', 'north-america', 'south-america', 'oceania'];

export function itemMastered(p: ProgressData, key: string): boolean {
  const s = p.items[key];
  return !!s && s.n >= 2 && strength(s) >= 0.6;
}

export function computeStats(p: ProgressData, atlas: AtlasData) {
  const per = atlas.playable.map((c) => ({ c, m: countryMastery(p.items, c.id) }));
  const knowledge = per.reduce((a, x) => a + x.m.value, 0) / per.length;
  const masteredCountries = per.filter((x) => x.m.level >= 3).length;
  const practised = per.filter((x) => x.m.attempts > 0).length;
  const masteredCapitals = atlas.playable.filter((c) => itemMastered(p, itemKey('cap', c.id))).length;
  const masteredFlags = atlas.playable.filter((c) => itemMastered(p, itemKey('flag', c.id))).length;
  const masteredShapes = atlas.playable.filter((c) => itemMastered(p, itemKey('shape', c.id))).length;
  const masteredLoc = atlas.playable.filter((c) => itemMastered(p, itemKey('loc', c.id))).length;
  const physItems = Object.entries(p.items).filter(([k]) => k.startsWith('phys:') || k.startsWith('pin:'));
  const physKnowledge = physItems.length ? physItems.reduce((a, [, s]) => a + strength(s), 0) / physItems.length : 0;
  let answers = 0, correct = 0, ms = 0;
  for (const d of Object.values(p.activity)) { answers += d.answers; correct += d.correct; ms += d.ms; }
  const continents = CONTINENTS.map((cont) => {
    const list = per.filter((x) => x.c.continent === cont);
    return { id: cont, value: list.reduce((a, x) => a + x.m.value, 0) / list.length, mastered: list.filter((x) => x.m.level >= 3).length, total: list.length };
  });
  const skills = (['loc', 'cap', 'flag', 'shape', 'nb', 'fact', 'phys', 'pin'] as Skill[]).map((s) => {
    const entries = Object.entries(p.items).filter(([k]) => k.startsWith(`${s}:`));
    const n = entries.reduce((a, [, v]) => a + v.n, 0);
    const c = entries.reduce((a, [, v]) => a + v.c, 0);
    const avgStrength = entries.length ? entries.reduce((a, [, v]) => a + strength(v), 0) / entries.length : 0;
    const avgMs = n ? entries.reduce((a, [, v]) => a + v.ms, 0) / n : 0;
    return { skill: s, items: entries.length, attempts: n, accuracy: n ? c / n : 0, strength: avgStrength, avgMs };
  });
  return {
    knowledge, masteredCountries, practised, masteredCapitals, masteredFlags, masteredShapes, masteredLoc, physKnowledge,
    answers, correct, accuracy: answers ? correct / answers : 0, avgMs: answers ? ms / answers : 0,
    continents, skills, per,
  };
}

/** XP per day for the last n days (oldest first). */
export function lastDays(p: ProgressData, n: number, today = dayKey()) {
  return Array.from({ length: n }, (_, i) => {
    const d = addDays(today, i - (n - 1));
    const a = p.activity[d];
    return { day: d, xp: a?.xp ?? 0, answers: a?.answers ?? 0, correct: a?.correct ?? 0, minutes: a?.minutes ?? 0 };
  });
}

/** Suggest a quiz targeting the user's weakest area, based on real results. */
export function recommendQuiz(p: ProgressData, atlas: AtlasData): { cfg: Partial<QuizConfig> & { mode: QuizModeId }; reason: 'start' | 'skill' | 'continent' | 'mistakes'; skill?: string; continent?: Continent } {
  const stats = computeStats(p, atlas);
  if (stats.answers < 10) return { cfg: { mode: 'find-country', region: 'europe', difficulty: 'beginner', count: 10 }, reason: 'start' };
  if (p.mistakes.length >= 8) return { cfg: { mode: 'master', gameMode: 'mistakes', region: 'world', count: 10, difficulty: 'medium' }, reason: 'mistakes' };
  const skillMode: Record<string, QuizModeId> = { loc: 'find-country', cap: 'capitals', flag: 'flags', shape: 'silhouettes', nb: 'neighbors', phys: 'physical' };
  const weakSkill = stats.skills.filter((s) => skillMode[s.skill] && s.attempts >= 5).sort((a, b) => a.strength - b.strength)[0];
  const weakCont = stats.continents.slice().sort((a, b) => a.value - b.value)[0];
  if (weakSkill && weakSkill.strength < 0.6) {
    return { cfg: { mode: skillMode[weakSkill.skill], region: 'weak', difficulty: 'adaptive', count: 10 }, reason: 'skill', skill: weakSkill.skill };
  }
  const untried = Object.keys(skillMode).find((s) => !stats.skills.find((x) => x.skill === s)?.attempts);
  if (untried) return { cfg: { mode: skillMode[untried], region: weakCont.id as never, difficulty: 'medium', count: 10 }, reason: 'skill', skill: untried };
  return { cfg: { mode: 'find-country', region: weakCont.id as never, difficulty: 'adaptive', count: 10 }, reason: 'continent', continent: weakCont.id };
}

export function countryOfDay(atlas: AtlasData, day = dayKey()) {
  return pick(atlas.playable, seeded(`cod:${day}`));
}
export function factOfDay(day = dayKey()) {
  return pick(FACTS, seeded(`fact:${day}`));
}

export { COUNTRY_SKILLS };
