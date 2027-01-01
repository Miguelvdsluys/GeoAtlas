/**
 * The questions of the daily challenge, laid down per day. Drawing them on the phone gave other questions as soon as
 * two players had different versions of the app: any change to the generators or the data changes what a seed draws.
 *
 * Days in src/data/daily-plan.json are final: never change or reorder them, only add days at the end
 * (`npm run daily:plan`). Apart from Daily.tsx nothing needs this file, so it stays out of the start of the app.
 */
import PLAN from '@/data/daily-plan.json';
import { daysBetween } from '@/lib/random';
import { dailyConfig } from './daily';
import type { QuizConfig } from './types';

/** The day's challenge as it is played. A day without a plan (before 2027, or after the last one) is drawn by its seed. */
export function plannedDaily(day: string): QuizConfig {
  const plan = (PLAN.days as string[][])[daysBetween(PLAN.from, day)];
  const cfg = dailyConfig(day);
  return plan ? { ...cfg, plan, count: plan.length } : cfg;
}
