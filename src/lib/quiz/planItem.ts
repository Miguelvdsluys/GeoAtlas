/**
 * One question of the daily challenge as a line of text: `mode|variant|ids|options`. It holds what is asked and which
 * answers stand there in which order, not how it reads, so it gives the same question in every language and version.
 *
 * ids: the countries it is about (physical: the feature, and the right country unless you click it on the map).
 * variant: the metric, the kind of flag or capital question, or the photo of a landscape.
 */
import type { Question, QuizModeId } from './types';

export interface PlanItem { mode: QuizModeId; variant: string; ids: string[]; options: string[] }

const list = (s: string) => (s ? s.split(',') : []);
export function parsePlanItem(line: string): PlanItem {
  const [mode, variant, ids, options] = line.split('|');
  return { mode: mode as QuizModeId, variant, ids: list(ids), options: list(options) };
}

/** The line for a question the daily challenge drew. */
export function planLine(q: Question): string {
  const line = (mode: QuizModeId, variant: string, ids: string[], options: string[] = []) => [mode, variant, ids.join(), options.join()].join('|');
  const about = q.items[0].split(':').slice(1).join(':');
  const options = q.kind === 'choice' ? q.options.map((o) => o.id) : [];
  switch (q.kind) {
    case 'map-click': return line('find-country', 'default', [q.target]);
    case 'neighbors': return line('neighbors', 'default', [q.country]);
    case 'mystery': return line('mystery', 'default', [q.country]);
    case 'border': return line('border', 'default', [q.from, q.to]);
    case 'order': return line('ranking', q.metric, q.items.map((k) => k.split(':')[1]), q.ids);
    case 'map-point': return q.skill === 'cap' ? line('capitals', 'click', [about]) : line('physical', 'click', [q.items[0].slice('phys:'.length)]);
    case 'choice':
      if (q.compare) return line('higher-lower', q.compare.metric, options, options);
      if (q.prompt.type === 'image') return line('landscape', q.prompt.wiki, [q.answer], options);
      if (q.skill === 'flag') return line('flags', q.optionStyle === 'flag' ? 'country-to-flag' : 'flag-to-country', [about], options);
      if (q.skill === 'cap') return line('capitals', q.optionStyle === 'text' ? 'capital-of' : 'country-of', [about], options);
      if (q.skill === 'shape') return line('silhouettes', 'default', [about], options);
      if (q.skill === 'phys') return line('physical', 'feature', [q.items[0].slice('phys:'.length), q.answer], options);
      if (q.skill === 'fact') return line('physical', q.prompt.type === 'map' ? 'climate' : 'highest', [about], options);
  }
  throw new Error(`no plan line for ${q.kind} ${q.id}`);
}
