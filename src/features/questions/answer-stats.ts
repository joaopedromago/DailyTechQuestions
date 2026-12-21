import type { Question } from '@/data/questions';
import { getQuestionCheckKey } from './question-check-utils';

type Outcome = { day: string; missed: boolean };
export type AnswerStats = { correct: number; incorrect: number; recent: Outcome[] };
export type StatsByQuestion = Record<string, AnswerStats>;

export function isDayKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(value);
}

export function parseStats(value: unknown): StatsByQuestion {
  if (!value || typeof value !== 'object') return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, stats]) =>
        stats &&
        Number.isSafeInteger(stats.correct) &&
        stats.correct >= 0 &&
        Number.isSafeInteger(stats.incorrect) &&
        stats.incorrect >= 0 &&
        Array.isArray(stats.recent) &&
        stats.recent.length <= 5 &&
        stats.recent.every(
          (item: Outcome) => item && isDayKey(item.day) && typeof item.missed === 'boolean',
        ),
    ),
  );
}

// A miss wins ties across modes. Five distinct dates cover the highest mastery tier.
export function combineStats(...sources: (AnswerStats | undefined)[]): AnswerStats {
  const days = new Map<string, boolean>();
  let correct = 0,
    incorrect = 0;
  for (const stats of sources) {
    if (!stats) continue;
    correct += stats.correct;
    incorrect += stats.incorrect;
    for (const { day, missed } of stats.recent) days.set(day, missed || days.get(day) === true);
  }
  const recent = [...days.keys()]
    .sort()
    .reverse()
    .slice(0, 5)
    .map((day) => ({ day, missed: days.get(day)! }));
  return { correct, incorrect, recent };
}

export function recordAnswer(
  stats: StatsByQuestion,
  question: Question,
  selected: string,
  day: string,
): StatsByQuestion {
  const key = getQuestionCheckKey(question);
  const missed = selected !== question.multipleChoice!.correct;
  return {
    ...stats,
    [key]: combineStats(stats[key], {
      correct: missed ? 0 : 1,
      incorrect: missed ? 1 : 0,
      recent: [{ day, missed }],
    }),
  };
}

export function readStoredStats(raw: string | null, version: number): StatsByQuestion {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw);
    return data?.version === version ? parseStats(data.stats) : {};
  } catch {
    // Corrupt optional history should not prevent starting a new challenge.
    return {};
  }
}
