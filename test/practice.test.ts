import { questions } from '@/data/questions';
import {
  currentIndex,
  newPractice,
  updatePractice,
  practiceScore,
  isPractice,
} from '@/features/questions/practice';
import { submission } from './practice-fixtures';

it('rotates misses to the tail and restores submitted feedback without duplicate credit', () => {
  const pool = questions.slice(0, 3);
  let state = newPractice(pool);
  for (const [index, right] of [
    [0, false],
    [1, true],
    [2, true],
    [0, false],
    [0, true],
  ] as const) {
    expect(currentIndex(state)).toBe(index);
    const action = submission(pool[index], state.turn, right);
    state = updatePractice(pool, state, action);
    expect(updatePractice(pool, state, action)).toBe(state);
    const restored = JSON.parse(JSON.stringify(state));
    expect(isPractice(pool, restored)).toBe(true);
    expect(restored.feedback.selected).toBe(action.submission.selected);
    expect(restored.feedback.options).toEqual(action.submission.options);
    if (!right) expect(state.pending.at(-1)).toBe(index);
    if (state.pending.length) {
      expect(practiceScore(pool, state).canFinish).toBe(false);
      const next = { type: 'continue' as const, turn: state.turn };
      state = updatePractice(pool, restored, next);
      expect(updatePractice(pool, state, next)).toBe(state);
      expect(state.feedback).toBeNull();
    }
  }
  expect(practiceScore(pool, state)).toEqual({ total: 3, correct: 3, canFinish: true });
});

it('allows finishing with optional cards remaining, including an entirely open-ended quiz', () => {
  const open = questions.find((q) => !q.multipleChoice)!;
  const pool = [open, questions[0], open];
  let state = newPractice(pool);
  state = updatePractice(pool, state, { type: 'continue', turn: 0 });
  expect(updatePractice(pool, state, { type: 'continue', turn: 1 })).toBe(state);
  state = updatePractice(pool, state, submission(pool[1], 1));
  expect(state.pending).toEqual([2]);
  expect(practiceScore(pool, state).canFinish).toBe(true);
  expect(practiceScore([open], newPractice([open])).canFinish).toBe(true);
});

it('rejects a saved queue missing a question with no recorded attempt', () => {
  const pool = questions.slice(0, 2);
  expect(isPractice(pool, { ...newPractice(pool), pending: [1] })).toBe(false);
});
