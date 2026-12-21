import { questions } from '@/data/questions';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  DEFAULT_DAILY_SETTINGS,
  EMPTY_DAILY_STUDY,
  startDailySession,
} from '@/features/daily/daily-challenge';
import { loadDailyStudy, saveDailyStudy } from '@/features/daily/daily-storage';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

const read = jest.mocked(AsyncStorage.getItem);
const write = jest.mocked(AsyncStorage.setItem);

it('loads version 1 progress and reminders with default categories and count', async () => {
  const day = '2026-11-23';
  const session = {
    day,
    questions: [questions[0], questions[188]].map(({ multipleChoice: _, ...q }) => q),
    reviewedCount: 1,
  };
  read.mockResolvedValueOnce(
    JSON.stringify({
      version: 1,
      session,
      remindersEnabled: true,
      completedDays: ['2026-11-22'],
    }),
  );

  const loaded = await loadDailyStudy();
  expect(loaded.session?.questions[0]).toEqual(questions[0]);
  expect(loaded.session?.questions.every((q) => q.multipleChoice)).toBe(true);
  expect(loaded).toMatchObject({
    session: { practice: { pending: [0, 1], feedback: null } },
    remindersEnabled: true,
    completedDays: ['2026-11-22'],
    settings: DEFAULT_DAILY_SETTINGS,
  });
});

it('saves and reloads settings and a variable-length challenge snapshot', async () => {
  const data = startDailySession(
    {
      ...EMPTY_DAILY_STUDY,
      settings: { selectedCategories: ['Node'], questionCount: 1 },
    },
    '2026-11-23',
  );
  await saveDailyStudy(data);
  const [, saved] = write.mock.calls.at(-1)!;
  expect(JSON.parse(saved).version).toBe(4);
  read.mockResolvedValueOnce(saved);

  expect(await loadDailyStudy()).toEqual(data);
});

it.each([2, 3])('upgrades v%i without inferring mastery or changing the set', async (version) => {
  const active = startDailySession(
    { ...EMPTY_DAILY_STUDY, completedDays: ['2026-11-21'] },
    '2026-11-23',
  );
  read.mockResolvedValueOnce(JSON.stringify({ ...active, version, stats: undefined }));
  const loaded = await loadDailyStudy();
  expect(loaded).toEqual(active);
  await saveDailyStudy(loaded);
  read.mockResolvedValueOnce(write.mock.calls.at(-1)![1]);
  expect(await loadDailyStudy()).toEqual(active);
});
