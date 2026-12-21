import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Question } from '@/data/questions';
import { localDayKey } from '@/features/daily/daily-challenge';
import { readStoredStats, recordAnswer, type StatsByQuestion } from './answer-stats';
import { browseWrites } from './study-writes';

const key = 'study-experience.browse-stats';

export async function loadBrowseStats(): Promise<StatsByQuestion> {
  const raw = await AsyncStorage.getItem(key);
  return readStoredStats(raw, 1);
}

export function saveBrowseAnswer(question: Question, selected: string) {
  const day = localDayKey(new Date());
  return browseWrites.enqueue(async () => {
    const stats = recordAnswer(await loadBrowseStats(), question, selected, day);
    await AsyncStorage.setItem(key, JSON.stringify({ version: 1, stats }));
  });
}
