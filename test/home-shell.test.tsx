import { loadBrowseStats } from '@/features/questions/browse-storage';
import { flushStudyWrites } from '@/features/questions/study-writes';
import { newPractice, updatePractice } from '@/features/questions/practice';
import { submission } from './practice-fixtures';
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { Appearance, BackHandler, Platform } from 'react-native';

import HomeScreen from '../src/app';
import {
  getCategoryLabel,
  questions,
  questionCategories,
  type Question,
} from '../src/data/questions';
import { getQuestionCheckKey } from '../src/features/questions/question-check-utils';
import QuestionBrowsingScreen from '../src/features/questions/question-browsing-screen';
import {
  handleQuestionSwipe,
  QuestionDetailView,
} from '../src/features/questions/question-detail-view';
import QuizSetupScreen from '../src/features/quiz/quiz-setup-screen';
import QuizPlayScreen from '../src/features/quiz/quiz-play-screen';
import QuizHistoryScreen from '../src/features/quiz/quiz-history-screen';
import { useQuizSession, type QuizHistoryEntry } from '../src/features/quiz/quiz-session';
import { useQuestionChecks } from '../src/features/questions/question-checks';
import { getQuestionsForCategories } from '../src/features/quiz/quiz-utils';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: jest.fn(),
  },
  usePreventRemove: jest.fn(() => jest.fn()),
  useLocalSearchParams: jest.fn(() => ({})),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');

  return {
    SafeAreaView: ({ className: _className, ...props }: Record<string, unknown>) =>
      jest.requireActual('react').createElement(View, props),
  };
});

jest.mock('@react-native-vector-icons/material-icons', () => {
  const React = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');

  return {
    MaterialIcons: ({ color, name, testID }: { color?: string; name: string; testID?: string }) =>
      React.createElement(Text, { color, testID }, name),
  };
});

jest.mock('@expo/ui', () => {
  const React = jest.requireActual('react');
  const { Pressable, Text, View } = jest.requireActual('react-native');

  const Picker: any = ({
    children,
    enabled = true,
    onValueChange,
    selectedValue,
    testID,
  }: Record<string, any>) =>
    React.createElement(
      View,
      { testID },
      React.Children.toArray(children).map((option: any) =>
        React.createElement(
          Pressable,
          {
            accessibilityLabel: option.props.label,
            accessibilityRole: 'button',
            accessibilityState: { selected: option.props.value === selectedValue },
            disabled: !enabled,
            key: option.props.value,
            onPress: () => onValueChange(option.props.value),
          },
          React.createElement(Text, null, option.props.label),
        ),
      ),
    );
  Picker.Item = () => null;

  return {
    Host: ({ children, ...props }: Record<string, unknown>) =>
      React.createElement(View, props, children),
    Picker,
  };
});

jest.mock('@/components/ui/box', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');

  return {
    Box: ({ className: _className, ...props }: Record<string, unknown>) =>
      React.createElement(View, props),
  };
});

jest.mock('@/components/ui/button', () => {
  const React = jest.requireActual('react');
  const { Pressable, Text } = jest.requireActual('react-native');

  return {
    Button: ({
      accessibilityLabel,
      accessibilityRole = 'button',
      role,
      accessibilityState,
      children,
      className: _className,
      isDisabled = false,
      onPress,
      size: _size,
      variant: _variant,
    }: Record<string, any>) =>
      React.createElement(
        Pressable,
        {
          accessibilityLabel,
          accessibilityRole: role ?? accessibilityRole,
          accessibilityState: { ...accessibilityState, disabled: isDisabled },
          disabled: isDisabled,
          onPress,
        },
        children,
      ),
    ButtonText: ({ children }: { children: React.ReactNode }) =>
      React.createElement(Text, null, children),
  };
});

jest.mock('@/components/shared/button', () => jest.requireMock('@/components/ui/button'));

jest.mock('@/components/ui/text', () => {
  const React = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');

  return {
    Text: ({ className: _className, ...props }: Record<string, unknown>) =>
      React.createElement(Text, props),
  };
});

jest.mock('@/components/shared/input', () => {
  const React = jest.requireActual('react');
  const { TextInput } = jest.requireActual('react-native');

  return {
    Input: ({ className: _className, ...props }: Record<string, unknown>) =>
      React.createElement(TextInput, props),
  };
});

jest.mock('@/components/external-link', () => {
  const React = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');

  return {
    ExternalLink: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, null, children),
  };
});

jest.mock('@/features/quiz/quiz-session', () => ({
  useQuizSession: jest.fn(),
}));
jest.mock('@/features/daily/daily-study', () => ({
  useDailyStudy: () => ({
    data: {
      completedDays: [],
      session: null,
      remindersEnabled: false,
      settings: { selectedCategories: [], questionCount: 5 },
    },
    today: '2026-11-23',
    loading: false,
    loadError: false,
  }),
}));
jest.mock('@/features/questions/question-checks', () => ({
  useQuestionChecks: jest.fn(),
}));

const mockUseQuizSession = jest.mocked(useQuizSession);
const mockUseQuestionChecks = jest.mocked(useQuestionChecks);
const mockUseLocalSearchParams = jest.mocked(useLocalSearchParams);
const mockUsePreventRemove = jest.mocked(usePreventRemove);
const startSession = jest.fn();
const answer = jest.fn();
const completeSession = jest.fn();
const disableRemovalPrevention = jest.fn();
const mockCheckedQuestionKeys = new Set<string>();
const mockToggleQuestion = jest.fn((question: Pick<Question, 'category' | 'question'>) => {
  const key = getQuestionCheckKey(question);
  if (mockCheckedQuestionKeys.has(key)) mockCheckedQuestionKeys.delete(key);
  else mockCheckedQuestionKeys.add(key);
});

function makeHistoryEntry(overrides: Partial<QuizHistoryEntry> = {}): QuizHistoryEntry {
  return {
    practice: newPractice(overrides.questions ?? [questions[0]], overrides.currentPosition),
    id: 'quiz-test',
    createdAt: '2026-10-27T10:00:00.000Z',
    selectedCategories: ['AI'],
    questions: [questions[0]],
    currentPosition: 0,
    ...overrides,
  };
}

function setMockHistory(history: QuizHistoryEntry[]) {
  mockUseQuizSession.mockReturnValue({
    isHydrated: true,
    history,
    session: history[history.length - 1] ?? null,
    persistenceError: false,
    startSession,
    answer,
    completeSession,
  });
}

describe('study screens', () => {
  afterEach(async () => {
    await cleanup();
    jest.restoreAllMocks();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockCheckedQuestionKeys.clear();
    mockUseQuestionChecks.mockReturnValue({
      isHydrated: true,
      loadError: false,
      persistenceError: false,
      checkedQuestionKeySet: mockCheckedQuestionKeys,
      isQuestionChecked: (question) => mockCheckedQuestionKeys.has(getQuestionCheckKey(question)),
      toggleQuestion: mockToggleQuestion,
    });
    mockUsePreventRemove.mockReturnValue(disableRemovalPrevention);
    mockUseLocalSearchParams.mockReturnValue({});
    startSession.mockReturnValue('quiz-new');
    setMockHistory([]);
  });

  it('shows the planned menu actions and enables Continue only with a restored session', async () => {
    const emptySessionView = await render(<HomeScreen />);

    expect(screen.getByRole('heading', { name: 'Daily Tech Questions' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start Random Quiz' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'View Questions' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'History' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' }).props.accessibilityState).toMatchObject(
      {
        disabled: true,
      },
    );
    await emptySessionView.unmount();

    setMockHistory([makeHistoryEntry({ selectedCategories: ['Javascript'] })]);
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));

    expect(router.push).toHaveBeenCalledWith('/quiz/play?quizId=quiz-test');
  });

  it('toggles the appearance and shows the matching icon', async () => {
    await render(<HomeScreen />);
    const setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});

    const appearanceButton = screen.getByRole('button', { name: 'Switch to dark mode' });
    expect(screen.getByText('dark-mode')).toBeTruthy();
    await fireEvent.press(appearanceButton);

    expect(setColorScheme).toHaveBeenCalledWith('dark');
  });

  it('navigates from the menu to quiz setup, question browsing, and history', async () => {
    await render(<HomeScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Start Random Quiz' }));
    await fireEvent.press(screen.getByRole('button', { name: 'View Questions' }));
    await fireEvent.press(screen.getByRole('button', { name: 'History' }));

    expect(router.push).toHaveBeenNthCalledWith(1, '/quiz/setup');
    expect(router.push).toHaveBeenNthCalledWith(2, '/questions');
    expect(router.push).toHaveBeenNthCalledWith(3, '/quiz/history');
  });

  it('filters browse results and keeps the search value when a result is opened', async () => {
    const target = questions[0];
    const searchTerm = target.question.split(' ')[0];
    await render(<QuestionBrowsingScreen />);

    const search = screen.getByLabelText('Search questions');
    await fireEvent.changeText(search, searchTerm);
    const result = screen.getByRole('button', {
      name: `${target.category}: ${target.question}`,
    });
    await fireEvent.press(result);

    expect(router.push).toHaveBeenCalledWith(`/questions/0`);
    expect(screen.getByLabelText('Search questions').props.value).toBe(searchTerm);
  });

  it('starts a shuffled quiz using the entered question count', async () => {
    await render(<QuizSetupScreen />);

    expect(screen.getAllByRole('checkbox')).toHaveLength(questionCategories.length);
    const countInput = screen.getByLabelText('Max questions');
    await waitFor(() => expect(countInput.props.value).toBe(String(questions.length)));
    await fireEvent.changeText(countInput, '2');
    await fireEvent.press(screen.getByRole('button', { name: 'Start quiz' }));

    const [selected, generated] = startSession.mock.calls[0] as [string[], Question[]];
    expect(selected).toEqual(questionCategories);
    expect(generated).toHaveLength(2);
    expect(generated.every((question) => selected.includes(question.category))).toBe(true);
    expect(router.replace).toHaveBeenCalledWith('/quiz/play?quizId=quiz-new');
  });

  it('filters the quiz pool by checked status and updates the maximum question count', async () => {
    const pool = getQuestionsForCategories(questionCategories);
    const checkedQuestions = [pool[0], pool[2]];
    for (const question of checkedQuestions) {
      mockCheckedQuestionKeys.add(getQuestionCheckKey(question));
    }

    await render(<QuizSetupScreen />);

    const countInput = screen.getByLabelText('Max questions');
    await waitFor(() => expect(countInput.props.value).toBe(String(questions.length)));
    await fireEvent.press(screen.getByRole('button', { name: 'Only checked' }));
    expect(countInput.props.value).toBe(String(checkedQuestions.length));

    await fireEvent.press(screen.getByRole('button', { name: 'Start quiz' }));

    const [, generated] = startSession.mock.calls[0] as [string[], Question[]];
    expect(generated.map(getQuestionCheckKey).sort()).toEqual(
      checkedQuestions.map(getQuestionCheckKey).sort(),
    );
  });

  it('disables quiz start and explains when a status filter has no matching questions', async () => {
    await render(<QuizSetupScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Only checked' }));

    expect(screen.getByText('Maximum: 0 questions across selected categories.')).toBeTruthy();
    expect(
      screen.getByText('No questions match the selected categories and question status.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Max questions').props.editable).toBe(false);
    expect(
      screen.getByRole('button', { name: 'Start quiz' }).props.accessibilityState,
    ).toMatchObject({
      disabled: true,
    });
  });

  it('cycles bulk selection labels, clamps the count, and disables setup with no categories', async () => {
    await render(<QuizSetupScreen />);

    const countInput = screen.getByLabelText('Max questions');
    await waitFor(() => expect(countInput.props.value).toBe(String(questions.length)));
    await fireEvent.changeText(countInput, '0');
    expect(countInput.props.value).toBe('1');
    await fireEvent.changeText(countInput, '999');
    expect(countInput.props.value).toBe(String(questions.length));

    await fireEvent.press(
      screen.getByRole('checkbox', {
        name: getCategoryLabel(questionCategories[0]),
      }),
    );
    expect(screen.getByRole('button', { name: 'Select remaining' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Select remaining' }));
    expect(screen.getByRole('button', { name: 'Unselect all' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Unselect all' }));
    expect(screen.getByRole('button', { name: 'Select all' })).toBeTruthy();
    expect(countInput.props.editable).toBe(false);
    expect(
      screen.getByRole('button', { name: 'Start quiz' }).props.accessibilityState,
    ).toMatchObject({
      disabled: true,
    });

    const selectedCategory = questionCategories[0];
    await fireEvent.press(
      screen.getByRole('checkbox', { name: getCategoryLabel(selectedCategory) }),
    );
    const expectedMaximum = getQuestionsForCategories([selectedCategory]).length;
    expect(screen.getByRole('button', { name: 'Select remaining' })).toBeTruthy();
    await waitFor(() => expect(countInput.props.value).toBe(String(expectedMaximum)));
    await fireEvent.press(screen.getByRole('button', { name: 'Select remaining' }));
    expect(screen.getByRole('button', { name: 'Unselect all' })).toBeTruthy();
  });

  it('shows results on completed history rows without expanding categories', async () => {
    const entry = makeHistoryEntry();
    const practice = updatePractice(entry.questions, entry.practice, submission(questions[0], 0));
    setMockHistory([
      { ...entry, practice, completedAt: entry.createdAt },
      makeHistoryEntry({ id: 'active', practice }),
    ]);
    const view = await render(<QuizHistoryScreen />);
    expect(view.getByText('1/1')).toBeTruthy();
    expect(view.getByText('First try')).toBeTruthy();
    expect(view.getByText('Errors')).toBeTruthy();
    expect(view.getByText('1 of 1 correct')).toBeTruthy();
  });

  it('lists histories with expandable category badges and opens a selected record', async () => {
    const older = makeHistoryEntry({
      id: 'quiz-older',
      createdAt: '2026-10-27T10:00:00.000Z',
      selectedCategories: ['AI'],
      questions: [questions[0], questions[1]],
    });
    const newer = makeHistoryEntry({
      id: 'quiz-newer',
      createdAt: '2026-10-28T10:00:00.000Z',
      selectedCategories: ['JavascriptCode'],
      questions: [questions[2]],
    });
    setMockHistory([older, newer]);
    const view = await render(<QuizHistoryScreen />);

    expect(view.getByText('0 of 1 correct')).toBeTruthy();
    expect(view.getByText('0 of 2 correct')).toBeTruthy();
    await fireEvent.press(view.getAllByRole('button', { name: /Show categories/ })[0]);
    expect(view.getByText('JavaScript Code')).toBeTruthy();

    const openRows = view
      .getAllByRole('button')
      .filter((button) => String(button.props.accessibilityLabel).startsWith('Open quiz created'));
    await fireEvent.press(openRows[1]);
    expect(router.push).toHaveBeenCalledWith('/quiz/play?quizId=quiz-older');
  });

  it('opens either explanation independently and lets standalone learners retry', async () => {
    const question = questions[0];
    const choices = question.multipleChoice!;
    const view = await render(
      <QuestionDetailView
        disclosureKey={0}
        mode="browse"
        question={question}
        onReturn={jest.fn()}
      />,
    );
    await fireEvent.press(view.getByText('See full answer'));
    expect(view.getByText(question.longAnswer)).toBeTruthy();
    expect(view.queryByText(question.shortAnswer)).toBeNull();
    await fireEvent.press(view.getByText('See answer'));
    expect(view.getByText(question.shortAnswer)).toBeTruthy();
    expect(view.getByRole('button', { name: 'Proceed' })).toBeDisabled();
    await fireEvent.press(view.getByRole('radio', { name: choices.distractors[0] }));
    await fireEvent.press(view.getByText('Proceed'));
    expect(view.getByText('Incorrect')).toBeTruthy();
    await fireEvent.press(view.getByText('Try again'));
    await fireEvent.press(view.getByRole('radio', { name: choices.correct }));
    await fireEvent.press(view.getByText('Proceed'));
    expect(view.getByText('Correct')).toBeTruthy();
    await flushStudyWrites();
    expect((await loadBrowseStats())[getQuestionCheckKey(question)]).toMatchObject({
      correct: 1,
      incorrect: 1,
      recent: [{ missed: true }],
    });
    expect(view.queryByText('Finish')).toBeNull();
  });

  it.each([
    ['written prompt', questions.find((question) => question.javascriptSnippet)!],
    ['legacy format', questions.find((question) => question.category === 'JavascriptCode')!],
  ] as const)('shows and copies raw code in the %s', async (format, question) => {
    const copy = jest.spyOn(Clipboard, 'setStringAsync').mockResolvedValue(true);
    const view = await render(
      <QuestionDetailView
        disclosureKey={0}
        mode="browse"
        question={question}
        onReturn={jest.fn()}
      />,
    );

    const prompt = format === 'written prompt' ? question.question : 'What this code do?';
    expect(view.getByRole('heading', { name: prompt })).toBeTruthy();
    expect(view.getByLabelText('JavaScript code')).toBeTruthy();
    expect(view.getAllByRole('radio')).toHaveLength(5);
    await fireEvent.press(view.getByRole('button', { name: 'Copy code' }));
    expect(copy).toHaveBeenCalledWith(question.javascriptSnippet ?? question.question);
  });

  it('opens the daily challenge from home', async () => {
    const home = await render(<HomeScreen />);
    await fireEvent.press(home.getByRole('button', { name: 'Open daily challenge' }));
    expect(router.push).toHaveBeenCalledWith('/daily');
  });

  it('shows and toggles the persisted check icon beside the quiz question counter only', async () => {
    const question = questions[0];
    const props = {
      disclosureKey: 'quiz-question',
      mode: 'quiz' as const,
      positionLabel: 'Question 1 of 1',
      question,
      onReturn: jest.fn(),
    };
    const view = await render(<QuestionDetailView {...props} />);

    expect(view.getByText('Question 1 of 1')).toBeTruthy();
    expect(view.getByRole('checkbox', { name: 'Mark question checked' })).toBeTruthy();
    expect(view.getByTestId('question-check-icon').props.children).toBe('check-box-outline-blank');

    await fireEvent.press(view.getByRole('checkbox', { name: 'Mark question checked' }));
    await view.rerender(<QuestionDetailView {...props} />);

    expect(
      view.getByRole('checkbox', { name: 'Mark question unchecked' }).props.accessibilityState,
    ).toMatchObject({
      checked: true,
    });
    expect(view.getByTestId('question-check-icon').props.children).toBe('check-box');

    await view.unmount();
    const browseView = await render(
      <QuestionDetailView {...props} mode="browse" positionLabel={undefined} />,
    );
    expect(browseView.queryByTestId('question-check-toggle')).toBeNull();
  });

  it('routes left and right horizontal swipes to quiz navigation', () => {
    const onPrevious = jest.fn();
    const onNext = jest.fn();
    const onReturn = jest.fn();

    handleQuestionSwipe(-80, 5, { onPrevious, onNext, onReturn });
    handleQuestionSwipe(80, 5, { onPrevious, onNext, onReturn });
    handleQuestionSwipe(10, 40, { onPrevious, onNext, onReturn });

    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onPrevious).toHaveBeenCalledTimes(1);
    expect(onReturn).not.toHaveBeenCalled();
  });

  it('guards direct completion routes and offers Finish after a correct submission', async () => {
    const entry = makeHistoryEntry();
    setMockHistory([entry]);
    mockUseLocalSearchParams.mockReturnValue({ completed: 'true' });
    const view = await render(<QuizPlayScreen />);
    expect(view.queryByText('Quiz complete')).toBeNull();
    await fireEvent.press(view.getByText('See full answer'));
    expect(view.queryByText('Finish')).toBeNull();
    const practice = updatePractice(
      entry.questions,
      entry.practice,
      submission(entry.questions[0], 0),
    );
    setMockHistory([{ ...entry, practice }]);
    await view.rerender(<QuizPlayScreen />);
    await fireEvent.press(view.getByText('Finish'));
    expect(completeSession).toHaveBeenCalledWith('quiz-test');
    setMockHistory([{ ...entry, practice, completedAt: '2026-12-03T12:00:00Z' }]);
    await view.rerender(<QuizPlayScreen />);
    expect(view.getByText('Quiz complete')).toBeTruthy();
    await fireEvent.press(view.getByText('Return to menu'));
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('preserves a draft and choice order when reviewing the preceding card on a retry', async () => {
    const pool = questions.slice(0, 2);
    let practice = updatePractice(pool, newPractice(pool), submission(pool[0], 0, false));
    practice = updatePractice(pool, practice, { type: 'continue', turn: 0 });
    practice = updatePractice(pool, practice, submission(pool[1], 1));
    practice = updatePractice(pool, practice, { type: 'continue', turn: 1 });
    setMockHistory([makeHistoryEntry({ questions: pool, currentPosition: 0, practice })]);
    const view = await render(<QuizPlayScreen />);
    const selected = pool[0].multipleChoice!.correct;
    const order = () => view.getAllByRole('radio').map((row) => row.props.accessibilityLabel);
    const initial = order();
    await fireEvent.press(view.getByRole('radio', { name: selected }));
    await fireEvent.press(view.getByText('Previous'));
    expect(view.getByText(pool[1].question)).toBeTruthy();
    await fireEvent.press(view.getByText('Continue'));
    expect(order()).toEqual(initial);
    expect(view.getByRole('radio', { name: selected })).toBeChecked();
  });

  it('uses mobile system back for previous question and menu return', async () => {
    type HardwareBackHandler = Parameters<typeof BackHandler.addEventListener>[1];
    type HardwareBackEvent = Parameters<HardwareBackHandler>[0];
    let backHandler: HardwareBackHandler | undefined;
    const subscription = { remove: jest.fn() };
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      backHandler = handler;
      return subscription;
    });

    setMockHistory([
      makeHistoryEntry({
        selectedCategories: ['AI'],
        questions: [questions[0], questions[1]],
        currentPosition: 1,
      }),
    ]);
    const laterQuestion = await render(<QuizPlayScreen />);
    await waitFor(() => expect(backHandler).toBeDefined());
    await act(async () => {
      expect(backHandler?.({} as HardwareBackEvent)).toBe(true);
    });
    expect(screen.getByText(questions[0].question)).toBeTruthy();
    await laterQuestion.unmount();

    backHandler = undefined;
    setMockHistory([makeHistoryEntry({ selectedCategories: ['AI'] })]);
    await render(<QuizPlayScreen />);
    await waitFor(() => expect(backHandler).toBeDefined());
    await act(async () => {
      expect(backHandler?.({} as HardwareBackEvent)).toBe(true);
    });
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('uses iOS swipe back for the previous question and allows an explicit menu return', async () => {
    const originalPlatformDescriptor = Object.getOwnPropertyDescriptor(Platform, 'OS');
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });

    try {
      setMockHistory([
        makeHistoryEntry({
          selectedCategories: ['AI'],
          questions: [questions[0], questions[1]],
          currentPosition: 1,
        }),
      ]);
      const view = await render(<QuizPlayScreen />);
      const [shouldPreventRemoval, onPreventedRemoval] =
        mockUsePreventRemove.mock.calls.at(-1) ?? [];

      expect(shouldPreventRemoval).toBe(true);
      await act(async () => {
        onPreventedRemoval?.({ data: { action: { type: 'GO_BACK' } }, repeat: jest.fn() });
      });
      expect(screen.getByText(questions[0].question)).toBeTruthy();

      await fireEvent.press(view.getByRole('button', { name: 'Return to menu' }));
      expect(mockUsePreventRemove.mock.calls.at(-1)?.[0]).toBe(false);
      expect(router.replace).toHaveBeenCalledWith('/');
    } finally {
      if (originalPlatformDescriptor) {
        Object.defineProperty(Platform, 'OS', originalPlatformDescriptor);
      } else {
        Reflect.deleteProperty(Platform, 'OS');
      }
    }
  });
});
