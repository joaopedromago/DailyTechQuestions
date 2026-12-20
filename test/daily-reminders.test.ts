import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import {
  cancelDailyReminders,
  requestExactReminderPermission,
  requestReminderPermission,
  syncDailyReminders,
  watchReminderTaps,
} from '@/features/daily/daily-reminders.native';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3, NONE: 0 },
  IosAuthorizationStatus: { AUTHORIZED: 2 },
  SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
  DEFAULT_ACTION_IDENTIFIER: 'default',
  getNotificationChannelAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExactAlarmPermissionsAsync: jest.fn(),
  requestExactAlarmPermissionsAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(),
  getLastNotificationResponse: jest.fn(),
  clearLastNotificationResponse: jest.fn(),
}));

const permissions = jest.mocked(Notifications.getPermissionsAsync);
const requestPermissions = jest.mocked(Notifications.requestPermissionsAsync);
const exactPermissions = jest.mocked(Notifications.getExactAlarmPermissionsAsync);
const requestExactPermissions = jest.mocked(Notifications.requestExactAlarmPermissionsAsync);
const getChannel = jest.mocked(Notifications.getNotificationChannelAsync);
const setChannel = jest.mocked(Notifications.setNotificationChannelAsync);
const getPending = jest.mocked(Notifications.getAllScheduledNotificationsAsync);
const schedule = jest.mocked(Notifications.scheduleNotificationAsync);
const cancel = jest.mocked(Notifications.cancelScheduledNotificationAsync);
const subscribe = jest.mocked(Notifications.addNotificationResponseReceivedListener);
const getLastResponse = jest.mocked(Notifications.getLastNotificationResponse);
const isCurrent = () => true;
const day = '2026-11-23';
const tonight = new Date(2026, 10, 23, 22);
const todayId = 'daily-study:' + day;
const platform = Platform.OS;
const channel = {
  importance: Notifications.AndroidImportance.DEFAULT,
} as Notifications.NotificationChannel;

function pending(id: string, time: number, exact?: boolean) {
  return {
    identifier: id,
    content: { data: { studyReminderTime: time, studyReminderExact: exact } },
    trigger: null,
  } as unknown as Notifications.NotificationRequest;
}

function permission(
  granted: boolean,
  canAskAgain = true,
): Notifications.NotificationPermissionsStatus {
  return {
    granted,
    canAskAgain,
    status: granted ? 'granted' : 'denied',
    expires: 'never',
    ios: { status: granted ? 2 : 1 },
  } as Notifications.NotificationPermissionsStatus;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 10, 23, 12));
  Platform.OS = 'android';
  permissions.mockResolvedValue(permission(true));
  exactPermissions.mockResolvedValue(permission(false));
  getChannel.mockResolvedValue(channel);
  setChannel.mockResolvedValue(channel);
  getPending.mockResolvedValue([]);
});

afterEach(() => {
  Platform.OS = platform;
  jest.useRealTimers();
});

it('creates the Android channel before prompting and reports denied permission', async () => {
  permissions.mockResolvedValue(permission(false));
  requestPermissions.mockResolvedValue(permission(false, false));
  expect(await requestReminderPermission()).toBe(false);
  expect(Notifications.setNotificationChannelAsync).toHaveBeenCalledWith('daily-study', {
    name: 'Daily study reminder',
    importance: 3,
  });
  expect(requestPermissions).toHaveBeenCalledTimes(1);
  expect(await syncDailyReminders(true, [], isCurrent)).toBe('blocked');
  expect(exactPermissions).not.toHaveBeenCalled();
  expect(schedule).not.toHaveBeenCalled();
});

it('recreates a missing study channel before scheduling reminders for a stored opt-in', async () => {
  getChannel.mockResolvedValue(null);

  expect(await syncDailyReminders(true, [], isCurrent)).toBe('approximate');
  expect(setChannel).toHaveBeenCalledWith('daily-study', {
    name: 'Daily study reminder',
    importance: 3,
  });
  expect(setChannel.mock.invocationCallOrder[0]).toBeLessThan(schedule.mock.invocationCallOrder[0]);
});

it('schedules on Android versions that do not support notification channels', async () => {
  const version = jest.spyOn(Platform, 'Version', 'get').mockReturnValue(25);
  try {
    expect(await syncDailyReminders(true, [], isCurrent)).toBe('approximate');
    expect(getChannel).not.toHaveBeenCalled();
    expect(schedule).toHaveBeenCalledTimes(30);
  } finally {
    version.mockRestore();
  }
});

it('does not schedule when Android reports notifications disabled despite a granted permission', async () => {
  permissions.mockResolvedValue({
    ...permission(true),
    status: 'denied',
  } as Notifications.NotificationPermissionsStatus);

  expect(await syncDailyReminders(true, [], isCurrent)).toBe('blocked');
  expect(schedule).not.toHaveBeenCalled();
});

it('schedules 30 local requests and reconciles the same queue without duplicates', async () => {
  expect(await syncDailyReminders(true, [], isCurrent)).toBe('approximate');
  expect(schedule).toHaveBeenCalledTimes(30);
  expect(schedule).toHaveBeenCalledWith(
    expect.objectContaining({
      identifier: todayId,
      trigger: { type: 'date', date: tonight.getTime(), channelId: 'daily-study' },
    }),
  );

  const scheduled = schedule.mock.calls.map(([item]) =>
    pending(item.identifier!, item.content.data!.studyReminderTime as number),
  );
  getPending.mockResolvedValue(scheduled);
  schedule.mockClear();
  await syncDailyReminders(true, [], isCurrent);
  expect(schedule).not.toHaveBeenCalled();
  expect(cancel).not.toHaveBeenCalled();

  await syncDailyReminders(true, [day], isCurrent);
  expect(cancel).toHaveBeenCalledWith(todayId);
  expect(schedule).toHaveBeenCalledTimes(1);
  expect(schedule.mock.calls[0][0].identifier).not.toBe(todayId);
});

it('reschedules existing future reminders when Android alarm access is granted or revoked', async () => {
  getPending.mockResolvedValue([pending(todayId, tonight.getTime())]);
  requestExactPermissions.mockResolvedValue(permission(true));
  await requestExactReminderPermission();
  expect(requestExactPermissions).toHaveBeenCalledTimes(1);
  exactPermissions.mockResolvedValue(permission(true));

  expect(await syncDailyReminders(true, [], isCurrent)).toBe('ready');
  expect(cancel).not.toHaveBeenCalled();
  expect(schedule.mock.calls[0][0].content.data?.studyReminderExact).toBe(true);

  getPending.mockResolvedValue([pending(todayId, tonight.getTime(), true)]);
  exactPermissions.mockResolvedValue(permission(false));
  cancel.mockClear();
  schedule.mockClear();
  expect(await syncDailyReminders(true, [], isCurrent)).toBe('approximate');
  expect(cancel).not.toHaveBeenCalled();
  expect(schedule.mock.calls[0][0].content.data?.studyReminderExact).toBe(false);
});

it('keeps a pending delayed reminder after 10 p.m. when timing access changes', async () => {
  jest.setSystemTime(new Date(2026, 10, 23, 22, 10));
  getPending.mockResolvedValue([pending(todayId, tonight.getTime())]);
  exactPermissions.mockResolvedValue(permission(true));

  expect(await syncDailyReminders(true, [], isCurrent)).toBe('ready');
  expect(cancel).not.toHaveBeenCalled();
  expect(schedule).toHaveBeenCalledTimes(29);
  expect(schedule.mock.calls.every(([request]) => request.identifier !== todayId)).toBe(true);
});

it('keeps the existing alarm if reading the queue crosses the 10 p.m. deadline', async () => {
  jest.setSystemTime(new Date(tonight.getTime() - 1));
  exactPermissions.mockResolvedValue(permission(true));
  getPending.mockImplementationOnce(async () => {
    jest.setSystemTime(new Date(tonight.getTime() + 1));
    return [pending(todayId, tonight.getTime())];
  });

  await syncDailyReminders(true, [], isCurrent, true);
  expect(cancel).not.toHaveBeenCalled();
  expect(schedule).toHaveBeenCalledTimes(29);
  expect(schedule.mock.calls.every(([request]) => request.identifier !== todayId)).toBe(true);
});

it.each([true, false])(
  'replaces a near-deadline Android alarm with a future native interval when exact access is %s',
  async (exact) => {
    jest.setSystemTime(new Date(tonight.getTime() - 30_000));
    getPending.mockResolvedValue([pending(todayId, tonight.getTime(), !exact)]);
    exactPermissions.mockResolvedValue(permission(exact));

    await syncDailyReminders(true, [], isCurrent, true);
    expect(cancel).not.toHaveBeenCalled();
    expect(schedule).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: todayId,
        trigger: { type: 'timeInterval', seconds: 30, channelId: 'daily-study' },
      }),
    );
  },
);

it('keeps a matching Android alarm that is only seconds away from delivery', async () => {
  jest.setSystemTime(new Date(tonight.getTime() - 300));
  getPending.mockResolvedValue([pending(todayId, tonight.getTime(), true)]);
  exactPermissions.mockResolvedValue(permission(true));

  await syncDailyReminders(true, [], isCurrent, true);
  expect(cancel).not.toHaveBeenCalled();
  expect(schedule.mock.calls.every(([request]) => request.identifier !== todayId)).toBe(true);
});

it.each([true, false])(
  'restores future Android alarms if stored exact access is %s',
  async (exact) => {
    getPending.mockResolvedValue([pending(todayId, tonight.getTime(), exact)]);
    exactPermissions.mockResolvedValue(permission(exact));

    await syncDailyReminders(true, [], isCurrent, true);
    expect(cancel).not.toHaveBeenCalled();
    expect(schedule).toHaveBeenCalledWith(expect.objectContaining({ identifier: todayId }));
  },
);

it('keeps iOS schedules independent of Android alarm access', async () => {
  Platform.OS = 'ios';
  getPending.mockResolvedValue([pending(todayId, tonight.getTime())]);

  expect(await syncDailyReminders(true, [], isCurrent)).toBe('ready');
  expect(exactPermissions).not.toHaveBeenCalled();
  expect(cancel).not.toHaveBeenCalled();
  expect(schedule).toHaveBeenCalledTimes(29);
});

it('cancels only the targeted challenge reminders', async () => {
  const followingId = 'daily-study:2026-11-24';
  getPending.mockResolvedValue([
    pending(todayId, tonight.getTime()),
    pending(followingId, 1),
    pending('unrelated-reminder', 2),
  ]);

  await cancelDailyReminders(day);
  expect(cancel.mock.calls).toEqual([[todayId]]);
  cancel.mockClear();
  await cancelDailyReminders();
  expect(cancel.mock.calls).toEqual([[todayId], [followingId]]);
});

it('opens the daily challenge on a cold reminder tap and ignores unrelated responses', () => {
  const response = {
    actionIdentifier: 'default',
    notification: { request: pending(todayId, tonight.getTime()) },
  } as Notifications.NotificationResponse;
  const remove = jest.fn();
  subscribe.mockReturnValue({ remove });
  getLastResponse.mockReturnValue(response);
  const open = jest.fn();
  const cleanup = watchReminderTaps(open);
  const callback = subscribe.mock.calls[0][0];
  callback(response);
  callback({
    ...response,
    notification: { ...response.notification, request: pending('unrelated', 2) },
  });

  expect(open).toHaveBeenCalledTimes(1);
  expect(Notifications.clearLastNotificationResponse).toHaveBeenCalledTimes(1);
  cleanup();
  expect(remove).toHaveBeenCalledTimes(1);
});
