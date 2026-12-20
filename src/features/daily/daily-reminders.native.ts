import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Platform } from 'react-native';

import { getReminderSlots, localDate, localDayKey, REMINDER_HOUR } from './daily-challenge';
import type { ReminderSyncStatus } from './daily-reminders';

const PREFIX = 'daily-study:';
const CHANNEL_ID = 'daily-study';
const NEAR_REMINDER_MS = 60_000;
const MIN_ANDROID_DELAY_SECONDS = 5;

function isDailyReminder(request: Notifications.NotificationRequest) {
  return request.identifier.startsWith(PREFIX);
}

async function canShowReminders(permissions: Notifications.NotificationPermissionsStatus) {
  if (Platform.OS === 'ios') {
    return permissions.ios?.status === IosAuthorizationStatus.AUTHORIZED;
  }
  if (permissions.status !== 'granted') return false;
  if (Number(Platform.Version) < 26) return true;
  const channel =
    (await Notifications.getNotificationChannelAsync(CHANNEL_ID)) ??
    (await createAndroidReminderChannel());
  return channel !== null && channel.importance !== AndroidImportance.NONE;
}

function createAndroidReminderChannel() {
  return Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Daily study reminder',
    importance: AndroidImportance.DEFAULT,
  });
}

export async function requestReminderPermission() {
  if (Platform.OS === 'android') {
    await createAndroidReminderChannel();
  }

  const current = await Notifications.getPermissionsAsync();
  if (await canShowReminders(current)) return true;
  if (!current.canAskAgain) return false;
  const requested = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: false },
  });
  return canShowReminders(requested);
}

export async function requestExactReminderPermission() {
  await Notifications.requestExactAlarmPermissionsAsync();
}

export async function syncDailyReminders(
  enabled: boolean,
  completedDays: readonly string[],
  isCurrent: () => boolean,
  restoreAndroidAlarms = false,
): Promise<ReminderSyncStatus> {
  const permitted = enabled && (await canShowReminders(await Notifications.getPermissionsAsync()));
  const android = Platform.OS === 'android';
  const exact =
    permitted && android && (await Notifications.getExactAlarmPermissionsAsync()).granted;
  const now = new Date();
  const today = localDayKey(now);
  const slots = permitted ? getReminderSlots(now, completedDays) : new Map<string, number>();
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const matchingAndroidAlarms = new Set<string>();
  const tonight = localDate(today, REMINDER_HOUR).getTime();

  if (
    permitted &&
    android &&
    tonight <= Date.now() &&
    !completedDays.includes(today) &&
    pending.some(
      (request) =>
        request.identifier === PREFIX + today &&
        request.content.data?.studyReminderTime === tonight,
    )
  ) {
    // Keep today's delayed alarm and leave its slot in the 30-reminder budget.
    if (!slots.has(today)) {
      const lastDay = [...slots.keys()].at(-1);
      if (lastDay) slots.delete(lastDay);
    }
    slots.set(today, tonight);
  }

  for (const request of pending.filter(isDailyReminder)) {
    if (!isCurrent()) return 'ready';

    const day = request.identifier.slice(PREFIX.length);
    const scheduledTime = request.content.data?.studyReminderTime;
    const expectedTime = slots.get(day);
    if (expectedTime === undefined || scheduledTime !== expectedTime) {
      await Notifications.cancelScheduledNotificationAsync(request.identifier);
      continue;
    }

    const wasExact = request.content.data?.studyReminderExact === true;
    if (!android || (wasExact === exact && !restoreAndroidAlarms)) {
      slots.delete(day);
    } else {
      matchingAndroidAlarms.add(day);
    }
  }

  for (const [day, time] of slots) {
    if (!isCurrent()) return 'ready';
    const remaining = time - Date.now();
    if (remaining <= 0) continue;
    // An imminent pending alarm may already be dispatching. Leave it in place.
    if (matchingAndroidAlarms.has(day) && remaining <= MIN_ANDROID_DELAY_SECONDS * 1000) continue;

    // For an imminent Android reminder, let native code compute a future date. An expired
    // absolute trigger could delete an existing alarm if the native call crosses 10 p.m.
    const trigger: Notifications.NotificationTriggerInput =
      android && remaining <= NEAR_REMINDER_MS
        ? {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: Math.max(MIN_ANDROID_DELAY_SECONDS, Math.ceil(remaining / 1000)),
            channelId: CHANNEL_ID,
          }
        : {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: time,
            channelId: android ? CHANNEL_ID : undefined,
          };

    await Notifications.scheduleNotificationAsync({
      identifier: PREFIX + day,
      content: {
        title: 'Daily Challenge',
        body: 'Your daily study challenge is still open.',
        data: { studyReminderTime: time, ...(android ? { studyReminderExact: exact } : {}) },
      },
      trigger,
    });
  }

  if (enabled && !permitted) return 'blocked';
  return permitted && android && !exact ? 'approximate' : 'ready';
}

export async function cancelDailyReminders(day?: string) {
  if (day) {
    await Notifications.cancelScheduledNotificationAsync(PREFIX + day);
    return;
  }
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    pending
      .filter(isDailyReminder)
      .map(({ identifier }) => Notifications.cancelScheduledNotificationAsync(identifier)),
  );
}

export function watchReminderTaps(onOpen: () => void) {
  let handledResponse: string | undefined;

  const handle = (response: Notifications.NotificationResponse) => {
    const key = response.notification.request.identifier + ':' + response.notification.date;
    if (
      key === handledResponse ||
      response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER ||
      !isDailyReminder(response.notification.request)
    ) {
      return;
    }
    handledResponse = key;
    Notifications.clearLastNotificationResponse();
    onOpen();
  };

  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  const last = Notifications.getLastNotificationResponse();
  if (last) handle(last);

  return () => subscription.remove();
}
