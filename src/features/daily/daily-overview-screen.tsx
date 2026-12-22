import { CompactPracticeSummary } from '@/features/questions/practice-summary';
import { practiceScore } from '@/features/questions/practice';
import { MaterialIcons } from '@react-native-vector-icons/material-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';
import { Platform, ScrollView, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ButtonText } from '@/components/shared/button';
import { Box } from '@/components/ui/box';
import { Text } from '@/components/ui/text';
import { getColorTokenHex } from '@/theme/color-tokens';

import { getDailySession, getDailyQuestionLimit } from './daily-challenge';
import { useDailyStudy } from './daily-study';
import { StreakCalendar } from './streak-calendar';

export default function DailyOverviewScreen() {
  const {
    data,
    today,
    busy,
    loading,
    loadError,
    saveError,
    reload,
    start,
    reminderStatus,
    setReminders,
    allowExactReminders,
  } = useDailyStudy();
  const systemTheme = useColorScheme();
  const webTheme =
    Platform.OS === 'web' && typeof document !== 'undefined'
      ? document.documentElement.dataset.theme
      : undefined;
  const theme = (webTheme ?? systemTheme) === 'dark' ? 'dark' : 'light';
  const focused = useRef(false);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      return () => {
        focused.current = false;
      };
    }, []),
  );
  const session = getDailySession(data, today);
  const completed = data.completedDays.includes(today);
  const summary = completed && data.lastResult?.day === today ? data.lastResult : null;
  const questionCount = session?.questions.length ?? data.settings.questionCount;
  const reviewed = session ? practiceScore(session.questions, session.practice).correct : 0;
  const emptyPool = !session && getDailyQuestionLimit(data.settings.selectedCategories) === 0;
  const progress = completed ? 100 : (100 * reviewed) / questionCount;
  const statusMessage = {
    ready: null,
    blocked: 'Allow study notifications in your device settings to receive reminders.',
    approximate: 'Android may deliver this reminder after 10 p.m.',
    error: 'Study reminders could not be updated. Tap retry to try again.',
  }[reminderStatus];

  return (
    <SafeAreaView className="flex-1 bg-background" style={{ flex: 1 }}>
      <ScrollView contentContainerClassName="px-5 py-6">
        <Box className="mx-auto w-full max-w-xl gap-5">
          <Button
            size="sm"
            variant="ghost"
            className="self-start"
            onPress={() => router.dismissTo('/')}
          >
            <ButtonText>Return to menu</ButtonText>
          </Button>
          <Box className="flex-row items-center justify-between gap-3">
            <Text role="heading" className="flex-1 text-3xl font-bold text-foreground">
              Daily Challenge
            </Text>
            <Button
              accessibilityLabel="Daily settings"
              className="min-h-11 min-w-11 shrink-0"
              size="icon"
              variant="outline"
              onPress={() => router.push('/daily/settings')}
            >
              <MaterialIcons
                name="settings"
                size={20}
                color={getColorTokenHex(theme, '--foreground')}
                aria-hidden
              />
            </Button>
          </Box>
          {loading || loadError ? (
            <Box className="gap-3">
              <Text role={loadError ? 'alert' : undefined} className="text-muted-foreground">
                {loading ? 'Loading daily progress…' : 'Saved daily progress could not be loaded.'}
              </Text>
              {loadError ? (
                <Button onPress={reload}>
                  <ButtonText>Retry</ButtonText>
                </Button>
              ) : null}
            </Box>
          ) : (
            <>
              <Box className="gap-1">
                <Text className="text-2xl font-bold text-foreground">
                  {data.completedDays.length + '-day streak'}
                </Text>
                <Text className="text-sm text-muted-foreground">
                  Missed days freeze your streak.
                </Text>
              </Box>
              <Box className="gap-3 rounded-2xl border border-border bg-card p-4">
                <Box className="flex-row flex-wrap items-center justify-between gap-2">
                  <Text className="text-base font-bold text-foreground">
                    {completed ? 'Completed today' : 'Today’s challenge'}
                  </Text>
                  {!completed && !emptyPool ? (
                    <Text className="text-sm text-muted-foreground">
                      {reviewed + ' of ' + questionCount + ' correct'}
                    </Text>
                  ) : null}
                </Box>
                {summary ? (
                  <CompactPracticeSummary result={summary} />
                ) : (
                  (!emptyPool || completed) && (
                    <Box className="h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
                      <Box
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${progress}%` }}
                      />
                    </Box>
                  )
                )}
                {!completed ? (
                  <Button
                    isDisabled={busy || emptyPool}
                    onPress={async () => {
                      if ((await start(today)) && focused.current) router.push('/daily/play');
                    }}
                  >
                    <ButtonText>{session ? 'Continue' : 'Start'}</ButtonText>
                  </Button>
                ) : null}
                {emptyPool && !completed ? (
                  <Text className="text-muted-foreground">
                    Choose a category with five-choice questions in Daily settings.
                  </Text>
                ) : null}
                {saveError ? (
                  <Text role="alert" className="text-sm text-destructive">
                    Your change could not be saved. Try again.
                  </Text>
                ) : null}
              </Box>
              <StreakCalendar today={today} completedDays={data.completedDays} />
              {Platform.OS !== 'web' ? (
                <Box className="gap-2">
                  <Button
                    variant="outline"
                    accessibilityLabel="10 p.m. study reminder"
                    role="switch"
                    accessibilityState={{ checked: data.remindersEnabled }}
                    isDisabled={busy}
                    onPress={() => void setReminders(!data.remindersEnabled)}
                  >
                    <ButtonText>
                      10 p.m. study reminder · {data.remindersEnabled ? 'On' : 'Off'}
                    </ButtonText>
                  </Button>
                  {statusMessage ? (
                    <Text
                      role={reminderStatus === 'approximate' ? undefined : 'alert'}
                      className="text-sm text-muted-foreground"
                    >
                      {statusMessage}
                    </Text>
                  ) : null}
                  {data.remindersEnabled && reminderStatus === 'approximate' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      isDisabled={busy}
                      onPress={() => void allowExactReminders()}
                    >
                      <ButtonText>Allow on-time reminders</ButtonText>
                    </Button>
                  ) : null}
                  {reminderStatus === 'error' ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      isDisabled={busy}
                      onPress={() => void setReminders(data.remindersEnabled)}
                    >
                      <ButtonText>Retry reminders</ButtonText>
                    </Button>
                  ) : null}
                </Box>
              ) : null}
            </>
          )}
        </Box>
      </ScrollView>
    </SafeAreaView>
  );
}
