import { currentIndex, practiceScore } from '@/features/questions/practice';
import { router } from 'expo-router';
import { useState } from 'react';

import { Button, ButtonText } from '@/components/shared/button';
import { Box } from '@/components/ui/box';
import { Text } from '@/components/ui/text';
import { PracticeSummary } from '@/features/questions/practice-summary';
import { QuestionDetailView } from '@/features/questions/question-detail-view';

import { getDailySession } from './daily-challenge';
import { useDailyStudy } from './daily-study';

export default function DailyPlayScreen() {
  const { data, today, loading, loadError, saveError, busy, reminderStatus, review } =
    useDailyStudy();
  const session = getDailySession(data, today);
  const completed = data.completedDays.includes(today);
  const [openedOn] = useState(today);
  const summary = data.lastResult?.day === today ? data.lastResult : null;
  const goBack = () => router.dismissTo('/daily');

  if (loading || !session || completed || openedOn !== today) {
    const heading = loading
      ? 'Loading daily progress…'
      : loadError
        ? 'Daily progress unavailable'
        : openedOn !== today
          ? 'A new challenge is ready'
          : completed
            ? 'Completed today'
            : 'Start today’s challenge';

    return (
      <Box className="flex-1 justify-center gap-4 bg-background px-6" style={{ flex: 1 }}>
        <Text role="heading" className="text-3xl font-bold text-foreground">
          {heading}
        </Text>
        {completed && openedOn === today ? (
          <Text className="text-muted-foreground">{data.completedDays.length + '-day streak'}</Text>
        ) : null}
        {completed && openedOn === today && summary ? <PracticeSummary result={summary} /> : null}
        {completed && reminderStatus === 'error' ? (
          <Text role="alert" className="text-sm text-destructive">
            Study reminders could not be updated. You can retry from the challenge overview.
          </Text>
        ) : null}
        {!loading ? (
          <Button onPress={goBack}>
            <ButtonText>Back to challenge</ButtonText>
          </Button>
        ) : null}
      </Box>
    );
  }

  const { practice, questions, day } = session;
  const score = practiceScore(questions, practice);
  const { turn, feedback } = practice;
  const attemptKey = day + '-' + turn;
  return (
    <QuestionDetailView
      key={attemptKey}
      disclosureKey={attemptKey}
      mode="daily"
      positionLabel={score.correct + ' of ' + score.total + ' correct'}
      question={questions[currentIndex(practice)]}
      feedback={feedback}
      isAdvancing={busy}
      progressSaveError={saveError}
      onSubmit={(submission) => void review(day, { type: 'submit', turn, submission })}
      onNext={
        feedback && !score.canFinish
          ? () => void review(day, { type: 'continue', turn })
          : undefined
      }
      onFinish={score.canFinish ? () => void review(day, { type: 'finish', turn }) : undefined}
      onReturn={goBack}
    />
  );
}
