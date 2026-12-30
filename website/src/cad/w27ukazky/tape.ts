/**
 * Vlna 27 (UK27-08): záznam geometrie výkresu velké ukázky. Vše, co výkres čte z těles (průměty, řez, kružnice, viditelnost
 * součástí pro pozice), se při výrobě ukázky zapíše pod klíčem a při otevření se jen přehraje – list se rozvrhne bez jádra
 * a bez stavby těles. Chybí-li záznamu cokoli, co list chce, přehrání se zahodí a výkres spočítá jádro.
 */
export type TapeData = Record<string, unknown>;
type Tape = { data: TapeData; rec: boolean; missed: string[] };

const tapes = new WeakMap<object, Tape>();
/** záznam, do kterého jádro právě zapisuje (jen při výrobě ukázky): hlavní model "" a další modely listu podle id */
let recording: Record<string, TapeData> | null = null;
export const recordTapes = (to: Record<string, TapeData> | null): void => void (recording = to);
export const tapeRecording = (): boolean => !!recording;
/** těleso listu při výrobě ukázky: co z něj výkres přečte, se zapíše */
export function tapeBody(shape: object, id = ""): void {
  if (recording && !tapes.has(shape)) tapes.set(shape, { data: (recording[id] ??= {}), rec: true, missed: [] });
}

/** Zástupce tělesa pro přehrání: nemá žádnou geometrii, každé čtení mimo záznam se poznamená jako chybějící. */
export function tapeShape<T extends object>(data: TapeData): T {
  const t: Tape = { data, rec: false, missed: [] };
  const p = new Proxy({}, {
    get(_, k) {
      if (typeof k === "symbol" || k === "then") return undefined;
      t.missed.push(`.${k}`);
      throw new Error(`tape: ${k}`);
    },
  });
  tapes.set(p, t);
  return p as T;
}
/** přehrává se list ze záznamu (těleso není)? */
export const tapeReplay = (shape: object): boolean => tapes.get(shape)?.rec === false;
/** starší záznam výtah `key` nemá – list se dá nakreslit i bez něj (záznam kvůli němu nezahazovat) */
export const tapeLacks = (shape: object, key: string): boolean => ((t) => !!t && !t.rec && !(key in t.data))(tapes.get(shape));
export const tapeMissed = (shape: object): string[] => tapes.get(shape)?.missed ?? [];

/** otisk dlouhého klíče (FNV-1a, 2 × 32 bitů) */
export function short(s: string): string {
  let [a, b] = [0x811c9dc5, 0x1000193];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995) + (b >>> 15);
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

/** Výtah z tělesa: bez záznamu se počítá jako vždy; při výrobě se zapíše; při přehrání se vezme ze záznamu. */
export function taped<T>(shape: object, key: string, f: () => T): T {
  const t = tapes.get(shape);
  if (!t) return f();
  if (t.rec) {
    const v = f();
    if (!(key in t.data)) t.data[key] = v === undefined ? null : structuredClone(v);
    return v;
  }
  if (!(key in t.data)) {
    t.missed.push(key);
    throw new Error(`tape: ${key}`);
  }
  return structuredClone(t.data[key]) as T;
}
