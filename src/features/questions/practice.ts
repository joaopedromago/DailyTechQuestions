import { type Question } from '@/data/questions';

export type Submission = { selected: string; options: string[] };
export type Practice = {
  pending: number[];
  previous: number[];
  missed?: number[];
  turn: number;
  feedback: (Submission & { index: number }) | null;
};
export type PracticeAction =
  { type: 'submit'; turn: number; submission: Submission } | { type: 'continue'; turn: number };

export function newPractice(questions: readonly Question[], start = 0): Practice {
  const indices = questions.map((_, index) => index);
  return {
    pending: [...indices.slice(start), ...indices.slice(0, start)],
    previous: indices.slice(0, start),
    missed: [],
    turn: 0,
    feedback: null,
  };
}

export function currentIndex(practice: Practice) {
  return practice.feedback?.index ?? practice.pending[0];
}

export function practiceScore(questions: readonly Question[], practice: Practice) {
  const total = questions.filter((q) => q.multipleChoice).length;
  const remaining = practice.pending.filter((index) => questions[index].multipleChoice).length;
  return { total, correct: total - remaining, canFinish: remaining === 0 };
}

// Each turn consumes one card unless a miss put it back in the queue.
// Submitted feedback counts immediately, before Continue increments the turn.
function errorCount(size: number, practice: Practice) {
  return practice.turn + Number(!!practice.feedback) - (size - practice.pending.length);
}

export function practiceSummary(questions: readonly Question[], practice: Practice) {
  const { total, correct, canFinish } = practiceScore(questions, practice);
  if (!canFinish || !total) return null;
  const errors = errorCount(questions.length, practice);
  // Older sessions recorded turns but not which questions needed retries.
  const firstTry = practice.missed ? correct - practice.missed.length : errors ? null : correct;
  return { total, correct, firstTry, errors };
}

function validSubmission(question: Question, value: unknown): value is Submission {
  if (!question.multipleChoice || !value || typeof value !== 'object') return false;
  const { options, selected } = value as Submission;
  const { correct, distractors } = question.multipleChoice;
  return (
    Array.isArray(options) &&
    options.length === 5 &&
    [correct, ...distractors].every((option) => options.includes(option)) &&
    options.includes(selected)
  );
}

export function updatePractice(
  questions: readonly Question[],
  state: Practice,
  action: PracticeAction,
): Practice {
  if (action.turn !== state.turn) return state;
  const index = currentIndex(state);
  const question = questions[index];
  if (!question) return state;
  if (action.type === 'submit') {
    if (state.feedback || !validSubmission(question, action.submission)) return state;
    const pending = state.pending.slice(1);
    if (action.submission.selected !== question.multipleChoice!.correct) {
      pending.push(index);
      const missed = state.missed ?? (errorCount(questions.length, state) === 0 ? [] : undefined);
      if (missed && !missed.includes(index)) {
        return {
          ...state,
          missed: [...missed, index],
          pending,
          feedback: { index, ...action.submission },
        };
      }
    }
    return { ...state, pending, feedback: { index, ...action.submission } };
  }
  if (!state.feedback && question.multipleChoice) return state;
  const pending = state.feedback ? state.pending : state.pending.slice(1);
  if (!pending.length) return state;
  const previous = [...state.previous.filter((item) => item !== index), index];
  return { ...state, pending, previous, feedback: null, turn: state.turn + 1 };
}

export function isPractice(questions: Question[], value: unknown): value is Practice {
  if (!value || typeof value !== 'object') return false;
  const { pending, previous, feedback, turn, missed } = value as Practice;
  const validIndex = (i: number) => Number.isInteger(i) && i >= 0 && i < questions.length;
  if (
    !Number.isSafeInteger(turn) ||
    turn < 0 ||
    (missed !== undefined &&
      (!Array.isArray(missed) ||
        !missed.every((i) => validIndex(i) && questions[i].multipleChoice) ||
        new Set(missed).size !== missed.length)) ||
    !Array.isArray(previous) ||
    !previous.every(validIndex) ||
    new Set(previous).size !== previous.length ||
    !Array.isArray(pending) ||
    !pending.every(validIndex) ||
    new Set(pending).size !== pending.length
  )
    return false;
  const errors = errorCount(questions.length, value as Practice);
  if (errors < 0 || (missed && (missed.length > errors || (!missed.length && errors > 0))))
    return false;
  const accountedFor = new Set([...pending, ...previous]);
  if (feedback && validIndex(feedback.index)) accountedFor.add(feedback.index);
  if (accountedFor.size !== questions.length) return false;
  if (feedback === null) return pending.length > 0;
  if (
    !feedback ||
    !validIndex(feedback.index) ||
    !validSubmission(questions[feedback.index], feedback)
  )
    return false;
  return feedback.selected === questions[feedback.index].multipleChoice!.correct
    ? !pending.includes(feedback.index)
    : pending.at(-1) === feedback.index && (!missed || missed.includes(feedback.index));
}
