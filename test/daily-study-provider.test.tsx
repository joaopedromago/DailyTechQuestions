import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveBrowseAnswer, loadBrowseStats } from '@/features/questions/browse-storage';
import { flushStudyWrites } from '@/features/questions/study-writes';
import { questions } from '@/data/questions';
import { submission } from './practice-fixtures';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { EMPTY_DAILY_STUDY, startDailySession } from '@/features/daily/daily-challenge';
import { requestReminderPermission, syncDailyReminders } from '@/features/daily/daily-reminders';
import { loadDailyStudy, saveDailyStudy } from '@/features/daily/daily-storage';
import { DailyStudyProvider, useDailyStudy } from '@/features/daily/daily-study';

jest.mock('@/features/daily/daily-storage', () => ({
  loadDailyStudy: jest.fn(),
  saveDailyStudy: jest.fn(),
  watchDailyStudyChanges: jest.fn(),
  withDailyStudyLock: (work: () => Promise<unknown>) => work(),
}));
jest.mock('@/features/daily/daily-reminders', () => ({
  cancelDailyReminders: jest.fn().mockResolvedValue(undefined),
  syncDailyReminders: jest.fn().mockResolvedValue('ready'),
  requestReminderPermission: jest.fn().mockResolvedValue(true),
  watchReminderTaps: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({}));

const load = jest.mocked(loadDailyStudy);
const save = jest.mocked(saveDailyStudy);
const day = '2026-11-23';
const tomorrow = '2026-11-24';

function wrapper({ children }: { children: ReactNode }) {
  return <DailyStudyProvider>{children}</DailyStudyProvider>;
}

async function setup() {
  const view = await renderHook(useDailyStudy, { wrapper });
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 23, 23, 59, 55));
  load.mockResolvedValue(EMPTY_DAILY_STUDY);
  save.mockReset().mockResolvedValue(undefined);
});

afterEach(() => jest.useRealTimers());

it('keeps a denied Android opt-in and resyncs it on return from device settings', async () => {
  const platform = jest.replaceProperty(Platform, 'OS', 'android');
  const appState = jest.mocked(AppState.addEventListener);
  const sync = jest.mocked(syncDailyReminders);
  try {
    jest.mocked(requestReminderPermission).mockResolvedValueOnce(false);
    const { result } = await setup();
    sync.mockResolvedValueOnce('blocked');
    await act(async () => result.current.setReminders(true));

    expect(save).toHaveBeenCalledWith(expect.objectContaining({ remindersEnabled: true }));
    expect(result.current.data.remindersEnabled).toBe(true);
    expect(result.current.reminderStatus).toBe('blocked');

    const [, onAppStateChange] = appState.mock.calls.at(-1)!;
    await act(async () => onAppStateChange('active'));

    expect(sync).toHaveBeenLastCalledWith(true, [], expect.any(Function), true);
    expect(result.current.reminderStatus).toBe('ready');
  } finally {
    platform.restore();
  }
});

it('shows only durably saved progress and can retry failed writes without awarding the day twice', async () => {
  const { result } = await setup();
  await act(async () => {
    expect(await result.current.start(day)).toBe(true);
  });
  expect(result.current.data.session?.practice.turn).toBe(0);
  for (let position = 0; position < 4; position += 1) {
    await act(async () => {
      expect(
        await result.current.review(
          day,
          submission(result.current.data.session!.questions[position], position),
        ),
      ).toBe(true);
      expect(await result.current.review(day, { type: 'continue', turn: position })).toBe(true);
    });
  }

  await act(async () => {
    expect(
      await result.current.review(day, submission(result.current.data.session!.questions[4], 4)),
    ).toBe(true);
  });
  save.mockRejectedValueOnce(new Error('write failed'));
  await act(async () => {
    expect(await result.current.review(day, { type: 'finish', turn: 4 })).toBe(false);
  });
  expect(result.current.saveError).toBe(true);
  expect(result.current.data.session?.practice.turn).toBe(4);
  expect(result.current.data.completedDays).toEqual([]);

  await act(async () => {
    const review = result.current.review;
    expect(
      await Promise.all([
        review(day, { type: 'finish', turn: 4 }),
        review(day, { type: 'finish', turn: 4 }),
      ]),
    ).toEqual([true, false]);
  });
  expect(result.current.saveError).toBe(false);
  expect(result.current.data.completedDays).toEqual([day]);
});

it('refreshes at midnight while open and rejects actions for the expired challenge', async () => {
  const { result } = await setup();
  await act(async () => {
    expect(await result.current.start(day)).toBe(true);
    jest.advanceTimersByTime(5_000);
  });
  expect(result.current.today).toBe(tomorrow);
  await act(async () => {
    expect(await result.current.review(day, { type: 'continue', turn: 0 })).toBe(false);
    expect(await result.current.start(tomorrow)).toBe(true);
  });
  expect(result.current.data.session).toMatchObject({ day: tomorrow, practice: { turn: 0 } });
});

it('opens on the current date after spending midnight closed', async () => {
  load.mockResolvedValue(startDailySession(EMPTY_DAILY_STUDY, day));
  jest.setSystemTime(new Date(2026, 10, 24, 8));
  const { result } = await setup();
  expect(result.current.today).toBe(tomorrow);
  await act(async () => {
    expect(await result.current.start(tomorrow)).toBe(true);
  });
  expect(result.current.data.session).toMatchObject({ day: tomorrow, practice: { turn: 0 } });
});

it('can still start while other modes are unavailable and retry pending history later', async () => {
  const { result } = await setup();
  const original = AsyncStorage.setItem;
  AsyncStorage.setItem = jest.fn().mockRejectedValue(new Error('full'));
  try {
    await expect(
      saveBrowseAnswer(questions[0], questions[0].multipleChoice!.correct),
    ).rejects.toThrow('full');
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('read failed'));
    await act(async () => {
      expect(await result.current.start(day)).toBe(true);
    });
  } finally {
    AsyncStorage.setItem = original;
  }
  await flushStudyWrites();
  expect(Object.values(await loadBrowseStats())).toEqual([expect.objectContaining({ correct: 1 })]);
});
