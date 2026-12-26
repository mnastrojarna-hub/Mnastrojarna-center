/** Co pro textový příkaz `mezipaměť` umí prostředí (okno programu / CLI) – vlna 26, C1. */
import type { BuildResult, CadDoc } from "../types";

export type CloudHost = {
  /** smí se do cloudu ukládat bez dotazu: web = zapnuté „ukládat bez ptaní“, CLI = přepínač --cloud */
  allowed(): boolean;
  /** platnost ve dnech, když ji příkaz neuvede */
  days(): number;
  /** zeptá se člověka v okně (CLI nemá koho) */
  ask?(): void;
  /** už načtená síť dílu; bez ní se díly načtou jádrem */
  resultOf?(key: string): BuildResult | undefined;
  /** uloží sestavu do tohoto počítače */
  local?(doc: CadDoc): Promise<void>;
  localOn?(): boolean;
  /** kolik je v tomto počítači uložené a kolik je místa */
  localRoom?(): Promise<{ count: number; bytes: number; free: number | null }>;
  /** smaže z tohoto počítače všechny uložené sestavy; vrací, kolik jich bylo */
  wipeLocal?(): Promise<{ count: number; bytes: number }>;
};
let host: CloudHost | null = null;
export const setCloudHost = (h: CloudHost | null) => void (host = h);
export const cloudHost = () => host;
