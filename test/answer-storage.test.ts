import AsyncStorage from '@react-native-async-storage/async-storage';
import { questions } from '@/data/questions';
import { getQuestionCheckKey } from '@/features/questions/question-check-utils';
import { loadBrowseStats, saveBrowseAnswer } from '@/features/questions/browse-storage';
import { flushStudyWrites } from '@/features/questions/study-writes';
import { newPractice } from '@/features/questions/practice';
import { loadQuizHistory, saveQuizHistory } from '@/features/quiz/session-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const question = questions.find((q) => q.multipleChoice)!;
const choices = question.multipleChoice!;

it('retries failed writes and retains concurrent Browse submissions', async () => {
  jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('unavailable'));
  await expect(saveBrowseAnswer(question, choices.correct)).rejects.toThrow('unavailable');
  await Promise.all([
    saveBrowseAnswer(question, choices.distractors[0]),
    saveBrowseAnswer(question, choices.correct),
    flushStudyWrites(),
  ]);
  expect((await loadBrowseStats())[getQuestionCheckKey(question)]).toMatchObject({
    correct: 2,
    incorrect: 1,
    recent: [{ missed: true }],
  });
});

it.each([1, 2])('migrates v%i quiz history without inventing answers', async (version) => {
  const session = {
    id: 'quiz',
    createdAt: '2026-12-21T12:00:00Z',
    questions: [question],
    currentPosition: 0,
    selectedCategories: [question.category],
  };
  const current = { ...session, practice: newPractice([question]) };
  await AsyncStorage.setItem(
    'study-experience.quiz-history',
    JSON.stringify({ version, history: [version === 1 ? session : current] }),
  );
  const loaded = await loadQuizHistory();
  expect(loaded).toEqual({ history: [current], stats: {} });
  await saveQuizHistory(loaded);
  expect(await loadQuizHistory()).toEqual(loaded);
});

it.each(['{invalid', '{"version":0}'])('recovers from damaged Browse data %s', async (raw) => {
  await AsyncStorage.setItem('study-experience.browse-stats', raw);
  expect(await loadBrowseStats()).toEqual({});
  await saveBrowseAnswer(question, choices.correct);
  expect((await loadBrowseStats())[getQuestionCheckKey(question)].correct).toBe(1);
});
