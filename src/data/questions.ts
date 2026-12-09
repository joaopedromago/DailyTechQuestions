import questionData from './db.json';

export type MultipleChoice = { correct: string; distractors: string[] };

export type Question = {
  question: string;
  shortAnswer: string;
  longAnswer: string;
  category: string;
  referenceUrls: string[];
  javascriptSnippet?: string;
  multipleChoice?: MultipleChoice;
};

export const JAVASCRIPT_CODE_CATEGORY = 'JavascriptCode';
export const JAVASCRIPT_CODE_PROMPT = 'What this code do?';

export const questions = questionData as Question[];

export const questionCategories = [...new Set(questions.map(({ category }) => category))];

export function getJavascriptSnippet(
  question: Pick<Question, 'category' | 'question' | 'javascriptSnippet'>,
) {
  return question.category === JAVASCRIPT_CODE_CATEGORY
    ? question.question
    : question.javascriptSnippet;
}

export function getQuestionPrompt(question: Pick<Question, 'category' | 'question'>) {
  return question.category === JAVASCRIPT_CODE_CATEGORY
    ? JAVASCRIPT_CODE_PROMPT
    : question.question;
}

export function getCategoryLabel(category: string) {
  switch (category) {
    case 'ComputerScience':
      return 'Computer Science';
    case 'AI':
      return 'AI Tools';
    case 'SystemDesign':
      return 'System Design';
    case JAVASCRIPT_CODE_CATEGORY:
      return 'JavaScript Code';
    default:
      return category;
  }
}

export function isQuestion(value: unknown): value is Question {
  if (!value || typeof value !== 'object') return false;
  const q = value as Question;
  if (
    ![q.question, q.category, q.shortAnswer, q.longAnswer].every(
      (item) => typeof item === 'string',
    ) ||
    !Array.isArray(q.referenceUrls) ||
    !q.referenceUrls.every((url) => typeof url === 'string') ||
    (q.javascriptSnippet !== undefined &&
      (q.category === JAVASCRIPT_CODE_CATEGORY ||
        typeof q.javascriptSnippet !== 'string' ||
        !q.javascriptSnippet.trim()))
  )
    return false;
  if (q.multipleChoice === undefined) return true;
  if (
    !q.multipleChoice ||
    !Array.isArray(q.multipleChoice.distractors) ||
    q.multipleChoice.distractors.length !== 4
  )
    return false;
  const choices = [q.multipleChoice.correct, ...q.multipleChoice.distractors];
  return (
    choices.every((item) => typeof item === 'string' && item.trim()) && new Set(choices).size === 5
  );
}

export function upgradeQuestion(q: Question): Question {
  const match = questions.find(
    (item) => item.category === q.category && item.question === q.question,
  );
  return match?.multipleChoice ? { ...q, multipleChoice: match.multipleChoice } : q;
}
