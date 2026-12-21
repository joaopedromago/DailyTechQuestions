import {
  readStoredStats,
  parseStats,
  type StatsByQuestion,
} from '@/features/questions/answer-stats';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { isQuestion, upgradeQuestion } from '@/data/questions';
import { isPractice, newPractice, currentIndex } from '@/features/questions/practice';

import type { QuizHistoryEntry } from './quiz-session';

const QUIZ_HISTORY_KEY = 'study-experience.quiz-history';
const LEGACY_QUIZ_SESSION_KEY = 'study-experience.quiz-session';

function isQuizSession(
  value: unknown,
): value is Omit<QuizHistoryEntry, 'id' | 'createdAt' | 'completedAt' | 'practice'> {
  if (!value || typeof value !== 'object') return false;
  const session = value as Record<string, unknown>;

  return (
    Array.isArray(session.selectedCategories) &&
    session.selectedCategories.every((category) => typeof category === 'string') &&
    Array.isArray(session.questions) &&
    session.questions.length > 0 &&
    session.questions.every(isQuestion) &&
    Number.isInteger(session.currentPosition) &&
    (session.currentPosition as number) >= 0 &&
    (session.currentPosition as number) < session.questions.length
  );
}

function isHistoryEntry(value: unknown): value is Omit<QuizHistoryEntry, 'practice'> {
  if (!isQuizSession(value)) return false;
  const entry = value as Record<string, unknown>;

  return (
    typeof entry.id === 'string' &&
    entry.id.length > 0 &&
    typeof entry.createdAt === 'string' &&
    !Number.isNaN(Date.parse(entry.createdAt)) &&
    (entry.completedAt === undefined ||
      (typeof entry.completedAt === 'string' && !Number.isNaN(Date.parse(entry.completedAt))))
  );
}

function createMigratedSessionId(timestamp: number) {
  return timestamp.toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}

function migrate<T extends Pick<QuizHistoryEntry, 'questions' | 'currentPosition' | 'completedAt'>>(
  entry: T,
) {
  const questions = entry.completedAt ? entry.questions : entry.questions.map(upgradeQuestion);
  return { ...entry, questions, practice: newPractice(questions, entry.currentPosition) };
}

export type QuizData = { history: QuizHistoryEntry[]; stats: StatsByQuestion };
// Daily selection only needs the summary. Avoid migrating or rewriting quiz sessions here.
export async function loadQuizStats(): Promise<StatsByQuestion> {
  const raw = await AsyncStorage.getItem(QUIZ_HISTORY_KEY);
  return readStoredStats(raw, 3);
}

export async function loadQuizHistory(): Promise<QuizData> {
  let stats: StatsByQuestion = {};
  let history: QuizHistoryEntry[] | null = null;
  const serializedHistory = await AsyncStorage.getItem(QUIZ_HISTORY_KEY);

  if (serializedHistory) {
    try {
      const stored: unknown = JSON.parse(serializedHistory);
      if (
        stored &&
        typeof stored === 'object' &&
        [1, 2, 3].includes((stored as Record<string, unknown>).version as number) &&
        Array.isArray((stored as Record<string, unknown>).history)
      ) {
        if ('version' in stored && stored.version === 3 && 'stats' in stored)
          stats = parseStats(stored.stats);
        const entries = (stored as { history: unknown[] }).history.filter(isHistoryEntry);
        if ((stored as { version: number }).version === 1) history = entries.map(migrate);
        else
          history = entries.filter(
            (entry): entry is QuizHistoryEntry =>
              'practice' in entry &&
              isPractice(entry.questions, entry.practice) &&
              currentIndex(entry.practice) === entry.currentPosition,
          );
      } else {
        await AsyncStorage.removeItem(QUIZ_HISTORY_KEY);
      }
    } catch {
      await AsyncStorage.removeItem(QUIZ_HISTORY_KEY);
    }
  }

  const serializedLegacySession = await AsyncStorage.getItem(LEGACY_QUIZ_SESSION_KEY);
  if (!serializedLegacySession) return { history: history ?? [], stats };

  if (history && history.length > 0) {
    await AsyncStorage.removeItem(LEGACY_QUIZ_SESSION_KEY).catch(() => {});
    return { history, stats };
  }

  let legacySession: unknown;
  try {
    legacySession = JSON.parse(serializedLegacySession);
  } catch {
    // Treat malformed legacy data like an absent session.
  }

  if (isQuizSession(legacySession)) {
    const now = new Date();
    const migratedSession: QuizHistoryEntry = {
      ...migrate(legacySession),
      id: createMigratedSessionId(now.getTime()),
      createdAt: now.toISOString(),
    };
    const migratedHistory = [...(history ?? []), migratedSession];
    await saveQuizHistory({ history: migratedHistory, stats });
    await AsyncStorage.removeItem(LEGACY_QUIZ_SESSION_KEY).catch(() => {});
    return { history: migratedHistory, stats };
  }

  await AsyncStorage.removeItem(LEGACY_QUIZ_SESSION_KEY).catch(() => {});
  return { history: history ?? [], stats };
}

export function saveQuizHistory({ history, stats }: QuizData) {
  return AsyncStorage.setItem(QUIZ_HISTORY_KEY, JSON.stringify({ version: 3, history, stats }));
}
