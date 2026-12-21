import type { Question } from '@/data/questions';
import {
  combineStats,
  type StatsByQuestion,
  type AnswerStats,
} from '@/features/questions/answer-stats';
import { getQuestionCheckKey } from '@/features/questions/question-check-utils';

export function baseWeight({ recent }: AnswerStats) {
  if (!recent.length) return 100;
  if (recent[0].missed) return recent[1]?.missed ? 150 : 125;
  const firstMiss = recent.findIndex((entry) => entry.missed);
  const streak = firstMiss < 0 ? recent.length : firstMiss;
  return [40, 25, 15, 15, 5][streak - 1];
}

export function dailyWeight(stats: AnswerStats, today: string) {
  const weight = baseWeight(stats);
  const latest = stats.recent[0];
  if (!latest || latest.missed) return weight;
  // ISO dates parsed as UTC midnights measure calendar days even across DST.
  const age = Math.max(0, (Date.parse(today) - Date.parse(latest.day)) / 86400000);
  return weight * ([0.1, 0.1, 0.25, 0.5, 0.75, 0.75, 0.75][age] ?? 1);
}

export function sampleWeighted<T>(
  pool: readonly T[],
  count: number,
  weight: (item: T) => number,
  random = Math.random,
) {
  const remaining = pool.map((item) => ({ item, weight: weight(item) }));
  let total = remaining.reduce((sum, entry) => sum + entry.weight, 0);
  const selected: T[] = [];
  while (remaining.length && selected.length < count) {
    let ticket = random() * total;
    let index = 0;
    while (index < remaining.length - 1 && ticket >= remaining[index].weight) {
      ticket -= remaining[index++].weight;
    }
    const [picked] = remaining.splice(index, 1);
    selected.push(picked.item);
    total -= picked.weight;
  }
  return selected;
}

export function drawDaily(
  pool: Question[],
  count: number,
  day: string,
  sources: StatsByQuestion[],
) {
  return sampleWeighted(pool, count, (q) => {
    const key = getQuestionCheckKey(q);
    return dailyWeight(combineStats(...sources.map((stats) => stats[key])), day);
  });
}
