import {
  newPractice,
  updatePractice,
  practiceSummary,
  type Practice,
  type PracticeAction,
} from '@/features/questions/practice';
import { questionCategories, questions, type Question } from '@/data/questions';
import { recordAnswer, type StatsByQuestion } from '@/features/questions/answer-stats';
import { drawDaily } from './daily-selection';
import { getQuestionsForCategories } from '@/features/quiz/quiz-utils';

export const REMINDER_HOUR = 22;

export type DailyChallengeSettings = {
  selectedCategories: readonly string[];
  questionCount: number;
};

export const DEFAULT_DAILY_SETTINGS: DailyChallengeSettings = {
  selectedCategories: questionCategories,
  questionCount: 5,
};

export type DailySession = {
  day: string;
  questions: Question[];
  practice: Practice;
};

export type DailyStudyData = {
  stats: StatsByQuestion;
  completedDays: string[];
  lastResult?: { day: string } & NonNullable<ReturnType<typeof practiceSummary>>;
  session: DailySession | null;
  remindersEnabled: boolean;
  settings: DailyChallengeSettings;
};

export const EMPTY_DAILY_STUDY: DailyStudyData = {
  stats: {},
  completedDays: [],
  session: null,
  remindersEnabled: false,
  settings: DEFAULT_DAILY_SETTINGS,
};

export function getDailyQuestionLimit(categories: readonly string[]) {
  const selected = new Set(categories);
  return questions.filter((q) => q.multipleChoice && selected.has(q.category)).length;
}

export function areDailySettingsValid({
  selectedCategories,
  questionCount,
}: DailyChallengeSettings) {
  return (
    selectedCategories.length > 0 &&
    selectedCategories.every((category) => questionCategories.includes(category)) &&
    Number.isInteger(questionCount) &&
    questionCount >= 1 &&
    questionCount <= getDailyQuestionLimit(selectedCategories)
  );
}

export function localDayKey(date: Date) {
  return [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function localDate(day: string, hour = 12) {
  const [year, month, date] = day.split('-').map(Number);
  const result = new Date(0);
  result.setFullYear(year, month - 1, date);
  result.setHours(hour, 0, 0, 0);
  return result;
}

export function nextLocalMidnight(now: Date) {
  const midnight = new Date(now);
  midnight.setDate(now.getDate() + 1);
  midnight.setHours(0, 0, 0, 0);
  return midnight;
}

export function getDailySession(data: DailyStudyData, day: string) {
  return data.session?.day === day ? data.session : null;
}

export function startDailySession(
  data: DailyStudyData,
  day: string,
  otherStats: StatsByQuestion[] = [],
): DailyStudyData {
  if (data.completedDays.includes(day) || getDailySession(data, day)) return data;

  const { selectedCategories, questionCount } = data.settings;
  const pool = getQuestionsForCategories(selectedCategories, { choicesOnly: true });
  const questions = drawDaily(pool, questionCount, day, [data.stats, ...otherStats]);
  if (!questions.length) return data;
  return { ...data, session: { day, questions, practice: newPractice(questions) } };
}

export function reviewDailyQuestion(
  data: DailyStudyData,
  day: string,
  action: PracticeAction | { type: 'finish'; turn: number },
): DailyStudyData {
  const session = getDailySession(data, day);
  if (!session || data.completedDays.includes(day) || action.turn !== session.practice.turn)
    return data;
  if (action.type === 'finish') {
    const result = practiceSummary(session.questions, session.practice);
    if (!result) return data;
    return {
      ...data,
      lastResult: { day, ...result },
      session: null,
      completedDays: [...data.completedDays, day].sort(),
    };
  }
  const practice = updatePractice(session.questions, session.practice, action);
  if (practice === session.practice) return data;
  const stats = practice.feedback
    ? recordAnswer(
        data.stats,
        session.questions[practice.feedback.index],
        practice.feedback.selected,
        day,
      )
    : data.stats;
  return { ...data, stats, session: { ...session, practice } };
}

export function buildCalendarMonth(year: number, month: number) {
  const first = new Date(year, month, 1);
  const firstWeekday = first.getDay();
  const days = new Date(year, month + 1, 0).getDate();
  const cellCount = Math.ceil((firstWeekday + days) / 7) * 7;

  return Array.from({ length: cellCount }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day < 1 || day > days ? null : new Date(year, month, day, 12);
  });
}

export function getCalendarDayStatus(
  day: string,
  today: string,
  completedDays: ReadonlySet<string>,
  firstCompletion: string | undefined,
) {
  if (completedDays.has(day)) return 'completed';
  if (day === today) return 'today';
  if (firstCompletion && day > firstCompletion && day < today) return 'frozen';
  return 'neutral';
}

export function getReminderSlots(now: Date, completedDays: readonly string[]) {
  const slots = new Map<string, number>();
  const evening = localDate(localDayKey(now), REMINDER_HOUR);

  while (slots.size < 30) {
    const day = localDayKey(evening);
    if (evening > now && !completedDays.includes(day)) {
      slots.set(day, evening.getTime());
    }
    evening.setDate(evening.getDate() + 1);
    evening.setHours(REMINDER_HOUR, 0, 0, 0);
  }

  return slots;
}
