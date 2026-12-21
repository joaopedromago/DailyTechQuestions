import { useId, useRef, useState, useSyncExternalStore } from 'react';
import { MaterialIcons } from '@react-native-vector-icons/material-icons';

import { Box } from '@/components/ui/box';
import { Button, ButtonText } from '@/components/shared/button';
import { Text } from '@/components/ui/text';
import type { MultipleChoice } from '@/data/questions';
import { shuffleQuestions } from '@/features/quiz/quiz-utils';
import { ChoiceRow } from './choice-row';
import type { Submission } from './practice';

type Props = {
  choices: MultipleChoice;
  feedback?: Submission | null;
  busy?: boolean;
  onSubmit?: (submission: Submission) => void;
  onNext?: () => void;
  onFinish?: () => void;
  standalone: boolean;
  dark: boolean;
};

// Server-rendered browse links must hydrate before the first random draw.
const subscribeToHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function ChoicePractice(props: Props) {
  const hydrated = useSyncExternalStore(subscribeToHydration, clientReady, serverReady);
  return hydrated ? <ChoiceAttempt {...props} /> : null;
}

function ChoiceAttempt({
  choices,
  feedback,
  busy,
  onSubmit,
  onNext,
  onFinish,
  standalone,
  dark,
}: Props) {
  const group = useId();
  const browseSubmitted = useRef(false);
  const shuffle = () => shuffleQuestions([choices.correct, ...choices.distractors]);
  const [order, setOrder] = useState(shuffle);
  const [selected, setSelected] = useState<string | null>(null);
  const [localFeedback, setLocalFeedback] = useState<Submission | null>(null);
  const submitted = standalone ? localFeedback : feedback;
  const active = submitted?.selected ?? selected;
  const correct = submitted?.selected === choices.correct;
  const locked = !!submitted || busy;
  const foreground = dark ? '#f4f4f5' : '#27272a';
  const success = dark ? '#86efac' : '#166534';

  return (
    <Box className="gap-3">
      <Box role="radiogroup" aria-label="Answer choices" className="gap-2">
        {(submitted?.options ?? order).map((option) => {
          const chosen = option === active;
          const good = chosen && correct;
          return (
            <ChoiceRow
              key={option}
              name={group}
              label={option}
              checked={chosen}
              disabled={!!locked}
              onSelect={() => setSelected(option)}
              style={
                good
                  ? { backgroundColor: dark ? '#143324' : '#dcfce7', borderColor: success }
                  : chosen
                    ? { borderColor: foreground, borderWidth: 2 }
                    : {}
              }
            >
              <MaterialIcons
                accessible={false}
                name={
                  good ? 'check-circle' : chosen ? 'radio-button-checked' : 'radio-button-unchecked'
                }
                size={20}
                color={good ? success : foreground}
              />
              <Text
                className="flex-1 text-base text-foreground"
                style={good ? { color: success } : undefined}
              >
                {option}
              </Text>
            </ChoiceRow>
          );
        })}
      </Box>
      {submitted ? (
        <>
          <Text
            role="alert"
            aria-live="polite"
            className={correct ? 'font-bold' : 'font-bold text-destructive'}
            style={correct ? { color: success } : undefined}
          >
            {correct ? 'Correct' : 'Incorrect'}
          </Text>
          {standalone && !correct ? (
            <Button
              onPress={() => {
                browseSubmitted.current = false;
                setLocalFeedback(null);
                setSelected(null);
                setOrder(shuffle());
              }}
            >
              <ButtonText>Try again</ButtonText>
            </Button>
          ) : null}
          {onNext ? (
            <Button variant={onFinish ? 'outline' : 'default'} isDisabled={busy} onPress={onNext}>
              <ButtonText>Continue</ButtonText>
            </Button>
          ) : null}
          {onFinish ? (
            <Button isDisabled={busy} onPress={onFinish}>
              <ButtonText>Finish</ButtonText>
            </Button>
          ) : null}
        </>
      ) : (
        <Button
          isDisabled={!selected || busy}
          onPress={() => {
            if (!selected || locked) return;
            const submission = { selected, options: order };
            if (standalone) {
              if (browseSubmitted.current) return;
              browseSubmitted.current = true;
              setLocalFeedback(submission);
            }
            onSubmit?.(submission);
          }}
        >
          <ButtonText>Proceed</ButtonText>
        </Button>
      )}
    </Box>
  );
}
