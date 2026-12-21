// Keep a failed operation for the next submission or draw. Independent queues
// prevent a Browse storage problem from blocking quiz progress (and vice versa).
function writeQueue(name: string) {
  const pending: (() => Promise<void>)[] = [];
  let tail = Promise.resolve();

  function flush() {
    tail = tail
      .catch(() => {})
      .then(async () => {
        while (pending.length) {
          const work = pending[0];
          if (typeof navigator !== 'undefined' && navigator.locks) {
            await navigator.locks.request(name, work);
          } else await work();
          pending.shift();
        }
      });
    return tail;
  }
  return {
    flush,
    enqueue(work: () => Promise<void>) {
      pending.push(work);
      return flush();
    },
  };
}

export const quizWrites = writeQueue('study-experience.quiz-history');
export const browseWrites = writeQueue('study-experience.browse-stats');

export async function flushStudyWrites() {
  // Optional history must not block the daily session. Failed writes stay queued.
  await Promise.allSettled([quizWrites.flush(), browseWrites.flush()]);
}
