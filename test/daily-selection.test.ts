import { questions } from '@/data/questions';
import { baseWeight, dailyWeight, sampleWeighted } from '@/features/daily/daily-selection';
import {
  EMPTY_DAILY_STUDY,
  reviewDailyQuestion,
  startDailySession,
} from '@/features/daily/daily-challenge';
import { combineStats, recordAnswer } from '@/features/questions/answer-stats';
import { getQuestionCheckKey } from '@/features/questions/question-check-utils';
import { submission } from './practice-fixtures';

const pool = questions.filter((q) => q.multipleChoice);
const q = pool[0],
  key = getQuestionCheckKey(q);
function attempt(day: string, correct = true) {
  return recordAnswer({}, q, submission(q, 0, correct).submission.selected, day)[key];
}

it('keys raw questions uniquely and keeps a miss hot across modes until a later first-try success', () => {
  expect(new Set(pool.map(getQuestionCheckKey)).size).toBe(pool.length);
  let stats = combineStats();
  for (const [index, weight] of [100, 40, 25, 15, 15, 5, 5].entries()) {
    expect(baseWeight(stats)).toBe(weight);
    stats = combineStats(stats, attempt('2026-03-0' + (index + 1)));
  }
  const missed = attempt('2026-03-08', false);
  stats = combineStats(stats, missed, attempt('2026-03-08'), missed);
  expect(stats).toMatchObject({ correct: 8, incorrect: 2 });
  expect(stats.recent).toHaveLength(5);
  expect(dailyWeight(stats, '2026-03-09')).toBe(125);
  stats = combineStats(stats, attempt('2026-03-10', false));
  expect(dailyWeight(stats, '2026-04-12')).toBe(150);
  stats = combineStats(stats, attempt('2026-04-14'));
  expect(baseWeight(stats)).toBe(40);
  expect(dailyWeight(stats, '2026-04-15')).toBe(4);
});

it('uses calendar days across the March DST boundary and keeps mastered cards eligible', () => {
  expect(
    [7, 8, 9, 10, 11, 12, 13, 14].map((day) =>
      dailyWeight(attempt('2026-03-07'), '2026-03-' + String(day).padStart(2, '0')),
    ),
  ).toEqual([4, 4, 10, 20, 30, 30, 30, 40]);
});

it('counts only accepted daily submissions and preserves stats after finish', () => {
  const day = '2026-12-21';
  let data = startDailySession(
    { ...EMPTY_DAILY_STUDY, settings: { selectedCategories: [q.category], questionCount: 1 } },
    day,
  );
  const question = data.session!.questions[0];
  const miss = submission(question, 0, false);
  data = reviewDailyQuestion(data, day, miss);
  expect(reviewDailyQuestion(data, day, miss)).toBe(data);
  data = reviewDailyQuestion(data, day, { type: 'continue', turn: 0 });
  expect(reviewDailyQuestion(data, day, miss)).toBe(data);
  data = reviewDailyQuestion(data, day, submission(question, 1));
  data = reviewDailyQuestion(data, day, { type: 'finish', turn: 1 });
  expect(data.stats[getQuestionCheckKey(question)]).toEqual({
    correct: 1,
    incorrect: 1,
    recent: [{ day, missed: true }],
  });
});

it('uses other modes only for fresh draws and can draw the full pool', () => {
  const category = pool[0].category;
  const eligible = pool.filter((item) => item.category === category);
  const data = {
    ...EMPTY_DAILY_STUDY,
    settings: { selectedCategories: [category], questionCount: 1 },
  };
  const random = jest.spyOn(Math, 'random').mockReturnValue(0.5 / eligible.length);
  try {
    const day = '2026-03-08';
    expect(startDailySession(data, day).session!.questions[0]).toEqual(q);
    const drawn = startDailySession(data, day, [{ [key]: attempt(day) }]);
    expect(drawn.session!.questions[0]).toEqual(eligible[1]);
    expect(startDailySession(drawn, day)).toBe(drawn);
    expect(sampleWeighted([q], 1, () => 0.5)).toEqual([q]);
    expect(new Set(sampleWeighted(pool, pool.length, () => 0.5))).toEqual(new Set(pool));
  } finally {
    random.mockRestore();
  }
});

it('matches expected odds within five standard errors regardless of input order', () => {
  for (const weights of [
    [0.5, 40, 100, 150],
    [150, 100, 40, 0.5],
    [1, 1, 1, 1],
  ]) {
    let seed = 348152;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    const counts = weights.map(() => 0);
    const indices = weights.map((_, i) => i);
    const trials = 100000;
    for (let i = 0; i < trials; i++)
      counts[sampleWeighted(indices, 1, (index) => weights[index], random)[0]]++;
    const total = weights.reduce((a, b) => a + b);
    weights.forEach((w, i) => {
      const p = w / total;
      expect(Math.abs(counts[i] / trials - p)).toBeLessThan(5 * Math.sqrt((p * (1 - p)) / trials));
    });
  }
});
