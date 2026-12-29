/** Práce hlavního vlákna po krátkých kouscích (vlna 26, A6) – mezi kousky prohlížeč stihne vstup, animaci a vykreslení. */

/** pustí ke slovu prohlížeč; `scheduler.yield` vrátí řízení před ostatní čekající úlohy, jinak zpráva kanálem (bez 4 ms prodlevy časovače) */
export const yieldMain = (): Promise<void> => {
  const s = (globalThis as unknown as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (s?.yield) return s.yield();
  if (typeof MessageChannel === "undefined") return new Promise((r) => setTimeout(r, 0));
  return new Promise((r) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => {
      c.port1.close();
      r();
    };
    c.port2.postMessage(0);
  });
};

/** provede `fn` nad všemi položkami, nejdéle `ms` v kuse */
export async function runSliced<T>(list: readonly T[], fn: (x: T) => unknown, ms = 12, now: () => number = () => performance.now()): Promise<void> {
  let t = now();
  for (const x of list) {
    fn(x);
    if (now() - t >= ms) {
      await yieldMain();
      t = now();
    }
  }
}
