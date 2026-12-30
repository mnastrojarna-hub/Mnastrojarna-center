/** pauzy mezi pokusy; stejné má zavaděč částí (scripts/opakuj-casti.mjs) */
const CHUNK_WAITS = [300, 1_000, 3_000, 8_000];
/** po téhle době se výpadek přizná: části ve vlákně se opakují samy (asi 12 s), obojí dohromady dělalo 75 s točícího se kolečka */
const GIVE_UP = 20_000;

type Link = { post: (m: unknown) => void; terminate: () => void };
type On<M> = { message: (m: M) => void; error: (text: string) => void };

/**
 * Vlákno, které se napoprvé nenačetlo (výpadek sítě), se potichu pustí znovu a dostane zprávy, které na něj čekaly. Dřív se
 * ohlásil pád jádra s radou, že model je poškozený. Po první odpovědi už platí každá chyba jako skutečný pád.
 */
export function startWithRetry<M>(spawn: (on: On<M>) => Link, on: On<M>, waits: number[] = CHUNK_WAITS, later: (f: () => void, ms: number) => void = (f, ms) => void setTimeout(f, ms), now: () => number = Date.now): Link {
  let link: Link | null = null;
  let waiting: unknown[] | null = [];
  let tries = 0;
  let over = false;
  const from = now();
  const start = () => {
    if (over) return;
    let failed = false;
    const l = spawn({
      message: (m) => {
        if (over || failed) return;
        waiting = null;
        on.message(m);
      },
      error: (text) => {
        if (over || failed) return;
        if (!waiting || tries >= waits.length || now() - from > GIVE_UP) return on.error(text);
        failed = true;
        link = null;
        l.terminate();
        later(start, waits[tries++]);
      },
    });
    link = l;
    waiting?.forEach((m) => l.post(m));
  };
  start();
  return {
    post: (m) => {
      waiting?.push(m);
      link?.post(m);
    },
    terminate: () => {
      over = true;
      link?.terminate();
    },
  };
}
