import type { Question } from '@/data/questions';
import type { PracticeAction } from '@/features/questions/practice';

export function submission(
  question: Question,
  turn: number,
  correct = true,
): Extract<PracticeAction, { type: 'submit' }> {
  const choices = question.multipleChoice!;
  return {
    type: 'submit',
    turn,
    submission: {
      options: [choices.correct, ...choices.distractors],
      selected: correct ? choices.correct : choices.distractors[0],
    },
  };
}
