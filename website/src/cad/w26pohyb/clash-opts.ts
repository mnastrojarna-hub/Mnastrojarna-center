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
};
export type StatsLike = { pairs: number; undetermined: number; open?: OpenPair[]; openCount?: number };

/** kolik neurčených dvojic se posílá z jádra (počet je vždy celý) */
export const OPEN_MAX = 20_000;
