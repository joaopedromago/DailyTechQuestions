import { practiceScore, practiceSummary } from '@/features/questions/practice';
import { router, useLocalSearchParams, usePreventRemove, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, Platform } from 'react-native';

import { Box } from '@/components/ui/box';
import { Button, ButtonText } from '@/components/shared/button';
import { Text } from '@/components/ui/text';
import { PracticeSummary } from '@/features/questions/practice-summary';
import { QuestionDetailView } from '@/features/questions/question-detail-view';

import { useQuizSession } from './quiz-session';

export default function QuizPlayScreen() {
  const { quizId, completed } = useLocalSearchParams<{ quizId?: string; completed?: string }>();
  const {
    isHydrated,
    persistenceError,
    history,
    session: latestSession,
    answer,
    completeSession,
  } = useQuizSession();
  const session = quizId ? (history.find((item) => item.id === quizId) ?? null) : latestSession;
  const sessionId = session?.id;
  const [isReturning, setIsReturning] = useState(false);
  const isComplete = completed === 'true' && !!session?.completedAt;
  const [preview, setPreview] = useState<number | null>(null);
  const cursor =
    preview ??
    (session?.completedAt ? session.currentPosition : session?.practice.previous.length) ??
    0;
  const currentPosition = session?.completedAt
    ? cursor
    : (session?.practice.previous[cursor] ?? session?.currentPosition ?? 0);
  const preventRemove =
    Platform.OS === 'ios' && !isComplete && !isReturning && Boolean(session) && cursor > 0;
  const disableRemovalPrevention = usePreventRemove(preventRemove, () => {
    if (sessionId && cursor > 0) setPreview(cursor - 1);
  });

  const returnToMenu = () => {
    if (preventRemove) {
      setIsReturning(true);
      disableRemovalPrevention();
    }
    router.replace('/');
  };

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isComplete) {
        router.replace('/');
        return true;
      }
      if (!session) {
        router.replace('/');
        return true;
      }
      if (cursor > 0) {
        setPreview(cursor - 1);
        return true;
      }

      router.replace('/');
      return true;
    });

    return () => subscription.remove();
  }, [cursor, isComplete, session]);

  if (!isHydrated) {
    return (
      <Box className="flex-1 items-center justify-center bg-background px-6" style={{ flex: 1 }}>
        <Text className="text-base text-muted-foreground">Loading quiz…</Text>
      </Box>
    );
  }

  if (isComplete && session) {
    const summary = practiceSummary(session.questions, session.practice);
    return (
      <Box className="flex-1 justify-center gap-5 bg-background px-6" style={{ flex: 1 }}>
        <Text role="heading" className="text-3xl font-bold text-foreground">
          Quiz complete
        </Text>
        {summary ? <PracticeSummary result={summary} /> : null}
        {persistenceError ? (
          <Text accessibilityRole="alert" className="text-sm text-destructive">
            Completed quiz history could not be saved.
          </Text>
        ) : null}
        <Button accessibilityLabel="Return to menu" onPress={returnToMenu}>
          <ButtonText>Return to menu</ButtonText>
        </Button>
      </Box>
    );
  }

  if (!session) {
    return (
      <Box className="flex-1 justify-center gap-5 bg-background px-6" style={{ flex: 1 }}>
        <Text role="heading" className="text-2xl font-bold text-foreground">
          {quizId ? 'Quiz not found' : 'No quiz to continue'}
        </Text>
        <Button onPress={() => router.replace((quizId ? '/quiz/history' : '/') as Href)}>
          <ButtonText>{quizId ? 'Return to history' : 'Return to menu'}</ButtonText>
        </Button>
      </Box>
    );
  }

  const { practice } = session;
  const { turn, feedback } = practice;
  const active = session.questions[session.currentPosition];
  const score = practiceScore(session.questions, practice);
  const reviewing = !!session.completedAt || cursor < practice.previous.length;
  const key = session.id + '-' + turn;
  const back = cursor > 0 ? () => setPreview(cursor - 1) : undefined;
  const canContinue = feedback
    ? practice.pending.length > 0
    : !active.multipleChoice && practice.pending.length > 1;
  const progressLabel = score.correct + ' of ' + score.total + ' correct';
  return (
    <>
      {persistenceError ? (
        <Box className="bg-background px-5 pt-2">
          <Text accessibilityRole="alert" className="text-sm text-destructive">
            Quiz progress is available in this session but could not be saved.
          </Text>
        </Box>
      ) : null}
      {!session.completedAt ? (
        <Box style={{ flex: 1, display: reviewing ? 'none' : 'flex' }} aria-hidden={reviewing}>
          <QuestionDetailView
            key={key}
            disclosureKey={key}
            mode="quiz"
            question={active}
            feedback={feedback}
            positionLabel={progressLabel}
            onSubmit={(submission) => answer(session.id, { type: 'submit', submission, turn })}
            onFinish={
              score.canFinish
                ? () => {
                    completeSession(session.id);
                    router.setParams({ completed: 'true' });
                  }
                : undefined
            }
            onNext={
              canContinue
                ? () => {
                    setPreview(null);
                    answer(session.id, { type: 'continue', turn });
                  }
                : undefined
            }
            onPrevious={back}
            onReturn={returnToMenu}
          />
        </Box>
      ) : null}
      {reviewing ? (
        <QuestionDetailView
          key={'review-' + session.id + '-' + cursor}
          disclosureKey={cursor}
          mode="quiz"
          reviewing
          question={session.questions[currentPosition]}
          positionLabel={
            session.completedAt
              ? 'Question ' + (currentPosition + 1) + ' of ' + session.questions.length
              : progressLabel
          }
          onPrevious={back}
          onNext={
            session.completedAt
              ? cursor + 1 < session.questions.length
                ? () => setPreview(cursor + 1)
                : undefined
              : () => setPreview(cursor + 1 === practice.previous.length ? null : cursor + 1)
          }
          onReturn={returnToMenu}
        />
      ) : null}
    </>
  );
}
