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

/**
 * Rozdělí jednotky práce na `of` podílů. Jednotky stejné dvojice dílů zůstávají pohromadě (tělesa a sítě se pak načtou jen
 * jednou); velká skupina se rozdělí. Každé jádro dojde ke stejnému rozdělení samo.
 */
export function shareOf(units: readonly { pair: string; unit: string }[], of: number): Map<string, number> {
  const groups = new Map<string, Set<string>>();
  for (const u of units) (groups.get(u.pair) ?? groups.set(u.pair, new Set()).get(u.pair)!).add(u.unit);
  const total = [...groups.values()].reduce((s, g) => s + g.size, 0);
  const max = Math.max(4, Math.ceil(total / (of * 3)));
  const lots: string[][] = [];
  for (const g of groups.values()) {
    const l = [...g];
    for (let i = 0; i < l.length; i += max) lots.push(l.slice(i, i + max));
  }
  lots.sort((a, b) => b.length - a.length || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const load = new Array<number>(of).fill(0);
  const out = new Map<string, number>();
  for (const l of lots) {
    const k = load.indexOf(Math.min(...load));
    load[k] += l.length;
    for (const u of l) out.set(u, k);
  }
  return out;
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

/** Spočítá otevřené dvojice na hlavním jádře a `helpers` pomocných; vrátí úplný výsledek hlavního jádra (při `stopped` částečný). */
export async function clashTogether(o: {
  main: ClashKernel;
  doc: CadDoc;
  parts: KnownPart[];
  helpers: number;
  make: () => ClashHelper;
  stopped: () => boolean;
  /** kolik dvojic zbývá ve všech podílech dohromady */
  onLeft?: (left: number) => void;
}): Promise<Found> {
  const of = o.helpers + 1;
  const pool: ClashHelper[] = [];
  const left = new Array<number>(of).fill(NaN);
  const seed: Record<string, PairRecord> = {};
  const work = async (k: ClashKernel, i: number) => {
    for (;;) {
      if (o.stopped()) return;
      const st = (await k.interference(o.doc, { ms: SLICE, share: { i, of }, ...(i ? { fresh: true } : {}) })).stats;
      if (st?.fresh) Object.assign(seed, st.fresh);
      left[i] = st?.openCount ?? 0;
      if (left.every((n) => !Number.isNaN(n))) o.onLeft?.(left.reduce((s, n) => s + n, 0));
      if (!left[i]) return;
    }
  };
  try {
    const jobs = [work(o.main, 0)];
    for (let i = 1; i < of; i++) {
      const k = o.make();
      pool.push(k);
      // spadne-li pomocné jádro (paměť), jeho dvojice dopočítá hlavní
      jobs.push(k.asmKnow(o.parts).then(() => work(k, i)).catch((bug0) => quiet(bug0, "clash-pool.helper", void (left[i] = 0))));
    }
    // „Přerušit“ nečeká na rozdělanou dávku pomocných jader
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = new Promise<void>((res) => (timer = setInterval(() => o.stopped() && res(), 100)));
    await Promise.race([Promise.all(jobs), Promise.all([jobs[0], stop])]).finally(() => clearInterval(timer));
  } finally {
    for (const k of pool) k.shutdown();
  }
  return o.main.interference(o.doc, { ms: SLICE, seed });
}
