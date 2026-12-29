/**
 * Vlna 28 (VE28-09): kolize velké sestavy na víc jádrech procesoru. Celý motor (3 558 dílů) počítalo jediné výpočetní jádro přes
 * 5 minut a ostatní procesory stály. Dvojice se rozdělí (`shareOf`), pomocná jádra spočítají svůj podíl a hlavní jádro jejich
 * výsledky převezme jako dřívější výsledky (`seed`). Konečný seznam skládá vždy hlavní jádro, takže je stejný jako bez pomoci;
 * co pomocné jádro nestihlo nebo na čem spadlo, dopočítá samo.
 */
import { exactBox } from "../engine/file-ready";
import type { Interference, InterferenceStats } from "../asm-kernel";
import { flattenLeaves } from "../asm-flatten";
import type { BuildResult, CadDoc } from "../types";
import { quiet } from "../w28hlaseni/quiet";
import type { ClashOpts, PairRecord } from "../w26pohyb/clash-opts";
import { readyOf, type KnownPart } from "./ready-body";

type Found = Interference[] & { stats?: InterferenceStats };
/** co skupina potřebuje od jednoho výpočetního jádra */
export type ClashKernel = { interference(doc: CadDoc, o?: ClashOpts): Promise<Found> };
export type ClashHelper = ClashKernel & { asmKnow(parts: KnownPart[]): Promise<unknown>; shutdown(): void };

/** od kolika zbývajících dvojic se pomocná jádra vyplatí (start jednoho ~1 s) */
export const HELP_FROM = 60;
const SLICE = 1500;
/** dávek na jedno jádro: kdo je hotový, vezme další (dvojice jsou různě těžké, pevné půlky by nechaly jádra čekat) */
const LOTS = 12;
/** pomocné jádro se po této době ohlásí, ať ukazatel práce nestojí (ms) */
const HELPER_SLICE = 4000;
let jobs0 = 0;
/** jméno jedné kontroly pro `ClashOpts.job` */
export const clashJob = (): string => `k${++jobs0}`;

/**
 * Rozdělí jednotky práce na `of` dávek po sobě: nejdřív všechno kolem jednoho velkého dílu (skříň a její lopatky), pak kolem
 * dalšího. Sousední dávky tak potřebují stejná tělesa – načíst a zasíťovat velkou skříň stojí sekundy a každé jádro to dělá samo.
 * Každé jádro dojde ke stejnému rozdělení nezávisle na ostatních.
 */
export function shareOf(units: readonly { a: string; b: string; unit: string }[], of: number): Map<string, number> {
  const groups = new Map<string, { a: string; b: string; units: Set<string> }>();
  const near = new Map<string, Set<string>>();
  const meet = (x: string, y: string) => void (near.get(x) ?? near.set(x, new Set()).get(x)!).add(y);
  for (const u of units) {
    const k = `${u.a}|${u.b}`;
    (groups.get(k) ?? groups.set(k, { a: u.a, b: u.b, units: new Set() }).get(k)!).units.add(u.unit);
    meet(u.a, u.b);
    meet(u.b, u.a);
  }
  // hlavní díl dvojice = ten, který se potkává s víc jinými díly
  const order = [...groups.values()].map((g) => {
    const [na, nb] = [near.get(g.a)!.size, near.get(g.b)!.size];
    const first = na > nb || (na === nb && g.a < g.b);
    return { hub: first ? g.a : g.b, other: first ? g.b : g.a, units: g.units };
  });
  order.sort((x, y) => near.get(y.hub)!.size - near.get(x.hub)!.size || (x.hub < y.hub ? -1 : x.hub > y.hub ? 1 : x.other < y.other ? -1 : 1));
  const total = order.reduce((n, g) => n + g.units.size, 0);
  const out = new Map<string, number>();
  let at = 0;
  for (const g of order) for (const u of g.units) out.set(u, Math.floor((at++ * of) / total));
  return out;
}

/** další volná dávka: hned vedle poslední (stejná tělesa), jinak prostředek největšího volného úseku; −1 = nic nezbývá */
export function nextLot(free: readonly boolean[], last: number): number {
  if (free[last + 1]) return last + 1;
  let best = -1;
  let size = 0;
  for (let i = 0; i < free.length; ) {
    let j = i;
    while (free[j]) j++;
    if (j - i > size) {
      size = j - i;
      best = last < 0 && i === 0 ? 0 : i + Math.floor((j - i) / 2);
    }
    i = j + 1;
  }
  return best;
}

/** díly sestavy pro pomocné jádro: přesná obálka a hotové těleso, když jsou známé – jinak je postaví z postupu */
export function helperParts(doc: CadDoc, resultOf: (key: string) => BuildResult | null | undefined): KnownPart[] {
  const out = new Map<string, KnownPart>();
  for (const l of flattenLeaves(doc)) {
    if (l.hidden || out.has(l.key)) continue;
    const r = resultOf(l.key);
    const box = r ? exactBox(r) : undefined;
    const ready = r ? readyOf(r) : undefined;
    out.set(l.key, { key: l.key, source: l.comp.source, ...(box ? { box } : {}), ...(ready ? { ready } : {}) });
  }
  return [...out.values()];
}

/** pomocná jádra prohlížeče: kolik jich sestava dostane a jak se založí (textový režim v Node je nemá) */
export type ClashPool = { helpers: (doc: CadDoc) => number; make: () => ClashHelper };
let pool0: ClashPool | null = null;
export const setClashPool = (p: ClashPool | null): void => void (pool0 = p);

/**
 * Celá kontrola pro tlačítko i příkaz `kolize`: krátký úsek na hlavním jádře, a když zbývá hodně dvojic, pomocná jádra.
 * Vrátí null, když se pomoc nevyplatí nebo není – volající pokračuje jako dřív (hotové dvojice má jádro v paměti).
 */
export async function clashHelped(o: { main: ClashKernel; doc: CadDoc; resultOf: (key: string) => BuildResult | null | undefined; stopped?: () => boolean; onLeft?: (left: number) => void }): Promise<Found | null> {
  const helpers = pool0?.helpers(o.doc) ?? 0;
  if (!pool0 || !helpers) return null;
  const stopped = o.stopped ?? (() => false);
  const job = clashJob();
  const left = (await o.main.interference(o.doc, { ms: SLICE, job })).stats?.openCount ?? 0;
  if (left < HELP_FROM || stopped()) return null;
  o.onLeft?.(left);
  return clashTogether({ main: o.main, doc: o.doc, parts: helperParts(o.doc, o.resultOf), helpers, make: pool0.make, stopped, job, left, onLeft: (r) => o.onLeft?.(Math.round(left * r)) });
}

/** Spočítá otevřené dvojice na hlavním jádře a `helpers` pomocných; vrátí úplný výsledek hlavního jádra (při `stopped` částečný). */
export async function clashTogether(o: {
  main: ClashKernel;
  doc: CadDoc;
  parts: KnownPart[];
  helpers: number;
  make: () => ClashHelper;
  stopped: () => boolean;
  /** kolik dvojic na začátku zbývá (jen pro ukazatel) */
  left?: number;
  /** jaká část práce zbývá (1 … 0) */
  onLeft?: (rest: number) => void;
  job?: string;
}): Promise<Found> {
  const of = (o.helpers + 1) * LOTS;
  const job = o.job ?? clashJob();
  const pool: ClashHelper[] = [];
  const seed: Record<string, PairRecord> = {};
  const free = new Array<boolean>(of).fill(true);
  /** jaká část dávky zbývá */
  const rest = new Array<number>(of).fill(1);
  const size = (o.left ?? 0) / of;
  const tell = (i: number, x: number) => {
    if (!(x < rest[i])) return;
    rest[i] = x;
    o.onLeft?.(rest.reduce((a, v) => a + v, 0) / of);
  };
  const work = async (k: ClashKernel, helper: boolean) => {
    for (let i = nextLot(free, -1); i >= 0 && !o.stopped(); i = nextLot(free, i)) {
      free[i] = false;
      try {
        for (;;) {
          // hlavní jádro po krátkých úsecích, ať „Přerušit“ odpoví hned; pomocné se při přerušení prostě ukončí
          const st = (await k.interference(o.doc, { share: { i, of }, job, ms: helper ? HELPER_SLICE : SLICE, ...(helper ? { fresh: true } : {}) })).stats;
          if (st?.fresh) Object.assign(seed, st.fresh);
          if (!st?.openCount) break;
          if (size) tell(i, st.openCount / size);
          if (o.stopped()) return;
        }
      } catch (e) {
        free[i] = true; // rozdělanou dávku spadlého jádra vezme jiné
        throw e;
      }
      tell(i, 0);
    }
  };
  try {
    const jobs = [work(o.main, false)];
    for (let i = 0; i < o.helpers; i++) {
      const k = o.make();
      pool.push(k);
      jobs.push(k.asmKnow(o.parts).then(() => work(k, true)).catch((bug0) => quiet(bug0, "clash-pool.helper", undefined)));
    }
    // „Přerušit“ nečeká na rozdělanou dávku pomocných jader
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = new Promise<void>((res) => (timer = setInterval(() => o.stopped() && res(), 100)));
    await Promise.race([Promise.all(jobs), Promise.all([jobs[0], stop])]).finally(() => clearInterval(timer));
  } finally {
    for (const k of pool) k.shutdown();
  }
  return o.main.interference(o.doc, { ms: SLICE, seed, job });
}
