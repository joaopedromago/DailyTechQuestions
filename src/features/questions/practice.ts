import { type Question } from '@/data/questions';

export type Submission = { selected: string; options: string[] };
export type Practice = {
  pending: number[];
  previous: number[];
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
    if (action.submission.selected !== question.multipleChoice!.correct) pending.push(index);
    return { ...state, pending, feedback: { index, ...action.submission } };
  }
  if (!state.feedback && question.multipleChoice) return state;
  const pending = state.feedback ? state.pending : state.pending.slice(1);
  if (!pending.length) return state;
  const previous = [...state.previous.filter((item) => item !== index), index];
  return { pending, previous, feedback: null, turn: state.turn + 1 };
}

export function isPractice(questions: Question[], value: unknown): value is Practice {
  if (!value || typeof value !== 'object') return false;
  const { pending, previous, feedback, turn } = value as Practice;
  const validIndex = (i: number) => Number.isInteger(i) && i >= 0 && i < questions.length;
  if (
    !Number.isSafeInteger(turn) ||
    turn < 0 ||
    !Array.isArray(previous) ||
    !previous.every(validIndex) ||
    new Set(previous).size !== previous.length ||
    !Array.isArray(pending) ||
    !pending.every(validIndex) ||
    new Set(pending).size !== pending.length
  )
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
    : pending.at(-1) === feedback.index;
}
