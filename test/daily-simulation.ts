// npm test -- --runInBand --testMatch '**/daily-simulation.ts'
import { questions } from '@/data/questions';
import { baseWeight, dailyWeight, sampleWeighted } from '@/features/daily/daily-selection';
import { combineStats, type AnswerStats } from '@/features/questions/answer-stats';
import { shuffleQuestions } from '@/features/quiz/quiz-utils';

const days = Array.from({ length: 30 }, (_, i) => '2026-04-' + String(i + 1).padStart(2, '0'));
const learners = 1000;
function simulate(size: number, mixed: boolean, mode: 'shuffle' | 'weighted' | 'cooldown') {
  const pool = Array.from({ length: size }, (_, i) => i);
  let distinct = 0,
    successes = 0,
    repeats = 0,
    hot = 0,
    hotReturns = 0,
    mastered = 0,
    masteredReturns = 0;
  for (let learner = 0; learner < learners; learner++) {
    let seed = 12345 + learner;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    const stats: AnswerStats[] = pool.map(() => combineStats());
    let previous = new Set<number>();
    for (const [index, day] of days.entries()) {
      const selected =
        mode === 'shuffle'
          ? shuffleQuestions(pool, random).slice(0, 5)
          : sampleWeighted(
              pool,
              5,
              (i) => (mode === 'weighted' ? baseWeight(stats[i]) : dailyWeight(stats[i], day)),
              random,
            );
      const current = new Set(selected);
      for (const i of previous) {
        if (!stats[i].recent[0].missed) {
          successes++;
          if (current.has(i)) repeats++;
        }
      }
      for (const i of pool) {
        if (stats[i].recent[0]?.missed) {
          hot++;
          if (current.has(i)) hotReturns++;
        } else if (baseWeight(stats[i]) === 5) {
          mastered++;
          if (current.has(i)) masteredReturns++;
        }
      }
      for (const i of selected) {
        // Same learner, card and day always yield the same first attempt. Retries succeed.
        const missed = mixed && (learner * 17 + index * 13 + i * 7) % 5 === 0;
        stats[i] = combineStats(stats[i], {
          correct: 1,
          incorrect: Number(missed),
          recent: [{ day, missed }],
        });
      }
      previous = current;
    }
    distinct += stats.filter((s) => s.correct).length;
  }
  return {
    mode,
    distinct: distinct / learners,
    repeat: repeats / successes,
    hot: hot ? hotReturns / hot : null,
    mastered: mastered ? masteredReturns / mastered : null,
  };
}

it('reduces next-day repetition and favors missed questions when alternatives exist', () => {
  for (const size of [questions.filter((q) => q.multipleChoice).length, 10]) {
    for (const mixed of [false, true]) {
      const results = (['shuffle', 'weighted', 'cooldown'] as const).map((mode) =>
        simulate(size, mixed, mode),
      );
      console.log(JSON.stringify({ size, mixed, results }));
      expect(results[2].repeat).toBeLessThan(results[1].repeat);
      if (mixed && size === 10) expect(results[2].hot!).toBeGreaterThan(results[2].mastered!);
    }
  }
}, 120000);
