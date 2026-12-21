import {
  newPractice,
  updatePractice,
  currentIndex,
  practiceScore,
  type Practice,
  type PracticeAction,
} from '@/features/questions/practice';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

import type { Question } from '@/data/questions';

import { recordAnswer } from '@/features/questions/answer-stats';
import { localDayKey } from '@/features/daily/daily-challenge';
import { quizWrites } from '@/features/questions/study-writes';
import { loadQuizHistory, saveQuizHistory, type QuizData } from './session-storage';

export type QuizHistoryEntry = {
  id: string;
  createdAt: string;
  completedAt?: string;
  selectedCategories: string[];
  questions: Question[];
  currentPosition: number;
  practice: Practice;
};

type SessionState = QuizData & {
  isHydrated: boolean;
  writable: boolean;
};

type SessionAction =
  | { type: 'start'; session: QuizHistoryEntry }
  | { type: 'practice'; sessionId: string; action: PracticeAction; day: string }
  | { type: 'complete'; sessionId: string; completedAt: string };

function reducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'start':
      if (state.history.some((entry) => entry.id === action.session.id)) return state;
      return {
        ...state,
        history: [...state.history, action.session].sort(
          (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
        ),
      };
    case 'practice': {
      const index = state.history.findIndex((entry) => entry.id === action.sessionId);
      const entry = state.history[index];
      if (!entry || entry.completedAt) return state;
      const practice = updatePractice(entry.questions, entry.practice, action.action);
      if (practice === entry.practice) return state;
      const history = [...state.history];
      history[index] = { ...entry, practice, currentPosition: currentIndex(practice) };
      const stats = practice.feedback
        ? recordAnswer(
            state.stats,
            entry.questions[practice.feedback.index],
            practice.feedback.selected,
            action.day,
          )
        : state.stats;
      return { ...state, history, stats };
    }
    case 'complete': {
      const index = state.history.findIndex(({ id }) => id === action.sessionId);
      const entry = state.history[index];
      if (!entry || entry.completedAt || !practiceScore(entry.questions, entry.practice).canFinish)
        return state;

      const history = [...state.history];
      history[index] = { ...history[index], completedAt: action.completedAt };
      return { ...state, history };
    }
  }
}

type QuizSessionContextValue = Pick<SessionState, 'isHydrated' | 'history'> & {
  session: QuizHistoryEntry | null;
  persistenceError: boolean;
  startSession: (categories: string[], questions: Question[]) => string;
  answer: (sessionId: string, action: PracticeAction) => void;
  completeSession: (sessionId: string) => void;
};

const QuizSessionContext = createContext<QuizSessionContextValue | null>(null);

const initialState: SessionState = { isHydrated: false, history: [], stats: {}, writable: false };

function createSessionId(timestamp: number) {
  return timestamp.toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}

export function QuizSessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(initialState);
  // A submit and Continue may arrive together before React renders the feedback.
  const latest = useRef(initialState);
  const show = useCallback((next: SessionState) => {
    latest.current = next;
    setState(next);
  }, []);
  const [persistenceError, setPersistenceError] = useState(false);
  useEffect(() => {
    let isMounted = true;

    quizWrites
      .flush()
      .then(() => loadQuizHistory())
      .then((data) => {
        if (isMounted) {
          show({ ...data, isHydrated: true, writable: true });
        }
      })
      .catch(() => {
        if (isMounted) {
          setPersistenceError(true);
          show({ ...initialState, isHydrated: true });
        }
      });

    return () => {
      isMounted = false;
    };
  }, [show]);

  const apply = useCallback(
    (action: SessionAction) => {
      const before = latest.current;
      const optimistic = reducer(before, action);
      if (optimistic === before) return;
      show(optimistic);
      if (!before.writable) return;
      // Only replay an action against the attempt the learner actually saw.
      const sessionId = action.type === 'start' ? null : action.sessionId;
      const expected = before.history.find((entry) => entry.id === sessionId)?.practice;
      quizWrites
        .enqueue(async () => {
          const current = {
            ...initialState,
            ...(await loadQuizHistory()),
            isHydrated: true,
            writable: true,
          };
          const saved = current.history.find((entry) => entry.id === sessionId)?.practice;
          const next =
            JSON.stringify(expected) === JSON.stringify(saved) ? reducer(current, action) : current;
          if (next !== current) await saveQuizHistory(next);
          // Reconcile even when another tab already submitted or advanced this turn.
          if (latest.current === optimistic) {
            show(next);
            setPersistenceError(false);
          }
        })
        .catch(() => setPersistenceError(true));
    },
    [show],
  );

  const startSession = useCallback(
    (categories: string[], questions: Question[]) => {
      const now = new Date();
      const session: QuizHistoryEntry = {
        id: createSessionId(now.getTime()),
        createdAt: now.toISOString(),
        selectedCategories: [...categories],
        questions,
        currentPosition: 0,
        practice: newPractice(questions),
      };
      apply({ type: 'start', session });
      return session.id;
    },
    [apply],
  );

  const answer = useCallback(
    (sessionId: string, action: PracticeAction) => {
      apply({ type: 'practice', sessionId, action, day: localDayKey(new Date()) });
    },
    [apply],
  );

  const completeSession = useCallback(
    (sessionId: string) => {
      apply({ type: 'complete', sessionId, completedAt: new Date().toISOString() });
    },
    [apply],
  );

  const session = state.history[state.history.length - 1] ?? null;

  return (
    <QuizSessionContext.Provider
      value={{
        isHydrated: state.isHydrated,
        history: state.history,
        session,
        persistenceError,
        startSession,
        answer,
        completeSession,
      }}
    >
      {children}
    </QuizSessionContext.Provider>
  );
}

export function useQuizSession() {
  const context = useContext(QuizSessionContext);
  if (!context) throw new Error('useQuizSession must be used within QuizSessionProvider');
  return context;
}
