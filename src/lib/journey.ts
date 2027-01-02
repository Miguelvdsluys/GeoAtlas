import type { QuizConfig, RegionId } from './quiz/types';
import { quizUrl } from './quiz/url';

export interface JourneyStage { id: string; type: 'lesson' | 'locate' | 'capitals' | 'flags' | 'shapes' | 'challenge'; pass: number; config: Partial<QuizConfig> }
export interface JourneyChapter { region: RegionId; stages: JourneyStage[] }

const chapter = (region: RegionId): JourneyChapter => ({
  region,
  stages: [
    { id: `${region}:lesson`, type: 'lesson', pass: 0, config: {} },
    { id: `${region}:locate`, type: 'locate', pass: 0.8, config: { mode: 'find-country', variant: 'default', count: 10 } },
    { id: `${region}:capitals`, type: 'capitals', pass: 0.8, config: { mode: 'capitals', variant: 'capital-of', count: 10 } },
    { id: `${region}:flags`, type: 'flags', pass: 0.8, config: { mode: 'flags', variant: 'flag-to-country', count: 10 } },
    { id: `${region}:shapes`, type: 'shapes', pass: 0.7, config: { mode: 'silhouettes', variant: 'normal', count: 8 } },
    { id: `${region}:challenge`, type: 'challenge', pass: 0.75, config: { mode: 'master', variant: 'default', count: 15 } },
  ],
});

export const JOURNEY: JourneyChapter[] = (['europe', 'africa', 'asia', 'north-america', 'south-america', 'oceania', 'world'] as RegionId[]).map(chapter);

export function stageUnlocked(journey: Record<string, { done: boolean }>, chapterIdx: number, stageIdx: number): boolean {
  if (chapterIdx === 0 && stageIdx === 0) return true;
  if (stageIdx === 0) {
    const prev = JOURNEY[chapterIdx - 1];
    return !!journey[prev.stages[prev.stages.length - 1].id]?.done;
  }
  return !!journey[JOURNEY[chapterIdx].stages[stageIdx - 1].id]?.done;
}

/** Where a stage is played. */
export const stageUrl = (ch: JourneyChapter, s: JourneyStage): string =>
  s.type === 'lesson' ? `/learn?tab=cards&region=${ch.region}&journey=${encodeURIComponent(s.id)}` : quizUrl({ ...s.config, mode: s.config.mode!, region: ch.region, difficulty: 'medium', journey: s.id });
