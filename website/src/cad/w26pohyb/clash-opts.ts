/** Vlna 26 N22-03: typy a meze kontroly kolizí po částech – bez závislostí (jádro, protokol workeru, panel). */
export type OpenPair = { aPath: string[]; bPath: string[]; why: "time" | "kernel" };
/** výsledek dvojice pro uložení mezi běhy (klíč = obsah dílů + vzájemná poloha) */
export type PairRecord = { v: number | null; c?: [number, number, number]; b?: [[number, number, number], [number, number, number]]; d?: number; mesh?: true };
export type ClashOpts = {
  /** čas na jedno volání [ms]; po něm jádro vrátí částečný výsledek (chybí = bez limitu) */
  ms?: number;
  /** výsledky dvojic z dřívějšího běhu */
  seed?: Record<string, PairRecord>;
  /** vrátit nově spočtené dvojice (`stats.fresh`) pro uložení */
  fresh?: boolean;
  /** VE28-09: spočítat jen `i`-tý díl práce z `of` (w28rychlost/clash-pool.ts); dvojice ostatních podílů výsledek neuvádí */
  share?: { i: number; of: number };
  /** kontrola po částech: stejné `job` = tatáž sestava, příprava dvojic (0,8 s u 3 558 dílů) se udělá jen poprvé */
  job?: string;
  /** KT28-18: v pohybu se články řetězu a řemen kontrolují jen proti okolí – ne mezi sebou a ne s vlastními koly (leží v zubech) */
  chainsOut?: boolean;
};
export type StatsLike = { pairs: number; undetermined: number; open?: OpenPair[]; openCount?: number };

/** AU28-16: dvojice uložené kontroly, na které nedošlo (0 = kontrola je hotová) */
export const openPairs = (entry: { res: unknown } | null | undefined): number => (entry?.res as { stats?: StatsLike } | undefined)?.stats?.openCount ?? 0;

/** kolik neurčených dvojic se posílá z jádra (počet je vždy celý) */
export const OPEN_MAX = 20_000;
