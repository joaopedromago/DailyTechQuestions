import { isDayKey, parseStats } from '@/features/questions/answer-stats';
import { newPractice, isPractice } from '@/features/questions/practice';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { questionCategories, questions, isQuestion, upgradeQuestion } from '@/data/questions';
import { getQuestionCheckKey } from '@/features/questions/question-check-utils';

import {
  DEFAULT_DAILY_SETTINGS,
  EMPTY_DAILY_STUDY,
  getDailyQuestionLimit,
  type DailyChallengeSettings,
  type DailyStudyData,
} from './daily-challenge';

const STORAGE_KEY = 'study-experience.daily-challenge';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseSession(
  value: unknown,
  version: number,
  settings: DailyChallengeSettings,
): DailyStudyData['session'] {
  if (value === null) return null;
  if (
    !isObject(value) ||
    !isDayKey(value.day) ||
    !Array.isArray(value.questions) ||
    !value.questions.length ||
    !value.questions.every(isQuestion) ||
    new Set(value.questions.map(getQuestionCheckKey)).size !== value.questions.length
  ) {
    throw new Error('Invalid daily challenge session.');
  }
  if (version >= 3) {
    if (
      !value.questions.every((q) => q.multipleChoice) ||
      !isPractice(value.questions, value.practice)
    )
      throw new Error('Invalid daily practice progress.');
    return { day: value.day, questions: value.questions, practice: value.practice };
  }
  const retained = value.questions.map(upgradeQuestion).filter((q) => q.multipleChoice);
  const keys = new Set(retained.map(getQuestionCheckKey));
  // Older snapshots record the sampled categories, but not the settings at start.
  const categories = new Set(value.questions.map((q) => q.category));
  const pool = questions.filter((q) => q.multipleChoice && !keys.has(getQuestionCheckKey(q)));
  const replacements = [
    ...pool.filter((q) => categories.has(q.category)),
    ...pool.filter(
      (q) => !categories.has(q.category) && settings.selectedCategories.includes(q.category),
    ),
  ];
  const upgraded = retained.concat(replacements.slice(0, value.questions.length - retained.length));
  return upgraded.length
    ? { day: value.day, questions: upgraded, practice: newPractice(upgraded) }
    : null;
}

function parseSettings(value: unknown): DailyChallengeSettings {
  if (!isObject(value) || !Array.isArray(value.selectedCategories)) return DEFAULT_DAILY_SETTINGS;

  const savedCategories = new Set(value.selectedCategories);
  const selectedCategories = questionCategories.filter((category) => savedCategories.has(category));
  if (!selectedCategories.length) return DEFAULT_DAILY_SETTINGS;

  const count =
    Number.isInteger(value.questionCount) && typeof value.questionCount === 'number'
      ? value.questionCount
      : DEFAULT_DAILY_SETTINGS.questionCount;
  return {
    selectedCategories,
    questionCount: Math.max(1, Math.min(count, getDailyQuestionLimit(selectedCategories))),
  };
}

function parseResult(value: unknown, completedDays: string[]): DailyStudyData['lastResult'] {
  if (!isObject(value) || !isDayKey(value.day) || !completedDays.includes(value.day)) return;
  const { day, total, correct, errors, firstTry } = value;
  if (
    typeof total !== 'number' ||
    !Number.isSafeInteger(total) ||
    total < 1 ||
    correct !== total ||
    typeof errors !== 'number' ||
    !Number.isSafeInteger(errors) ||
    errors < 0 ||
    (firstTry === null && errors === 0) ||
    (firstTry !== null &&
      (typeof firstTry !== 'number' ||
        !Number.isSafeInteger(firstTry) ||
        firstTry < 0 ||
        firstTry > total ||
        total - firstTry > errors ||
        (firstTry === total && errors > 0)))
  )
    return;
  return { day, total, correct, errors, firstTry };
}

export async function loadDailyStudy(): Promise<DailyStudyData> {
  const serialized = await AsyncStorage.getItem(STORAGE_KEY);
  if (!serialized) return EMPTY_DAILY_STUDY;

  const data: unknown = JSON.parse(serialized);
  if (
    !isObject(data) ||
    (data.version !== 1 && data.version !== 2 && data.version !== 3 && data.version !== 4) ||
    !Array.isArray(data.completedDays) ||
    !data.completedDays.every(isDayKey) ||
    typeof data.remindersEnabled !== 'boolean'
  ) {
    throw new Error('Invalid daily challenge data.');
  }

  const completedDays = [...new Set(data.completedDays)].sort();
  const settings = data.version === 1 ? DEFAULT_DAILY_SETTINGS : parseSettings(data.settings);
  const session = parseSession(data.session, data.version, settings);
  return {
    stats: data.version === 4 ? parseStats(data.stats) : {},
    completedDays,
    lastResult: parseResult(data.lastResult, completedDays),
    session: session && !completedDays.includes(session.day) ? session : null,
    remindersEnabled: data.remindersEnabled,
    settings,
  };
}

export function saveDailyStudy(data: DailyStudyData) {
  return AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 4, ...data }));
}

export function withDailyStudyLock<T>(work: () => Promise<T>): Promise<T> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(STORAGE_KEY, work);
  }
  return work();
}

export function watchDailyStudyChanges(onChange: () => void) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;

  const handleStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) onChange();
  };
  window.addEventListener('storage', handleStorage);
  return () => window.removeEventListener('storage', handleStorage);
}
