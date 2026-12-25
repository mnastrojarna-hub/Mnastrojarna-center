/**
 * Vlna 26 N22-03: hotové dvojice kolizí ve výstupní složce CLI (`.mncad-kolize.json`). Klíč = obsah obou dílů + vzájemná poloha,
 * takže změněný díl nebo posunutá komponenta se počítá znovu. Běh ukončený limitem nebo pádem tak příště počítá jen zbytek.
 * Jiná verze jádra soubor zahodí. Selhání zápisu kontrolu nikdy nezastaví.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { PairStore } from "../engine/host";
import { KERNEL_ID } from "../w25step19/exact-cache";
import type { PairRecord } from "./clash-opts";

export const PAIR_FILE = ".mncad-kolize.json";
const MAX = 300_000;
/** otisk obsahu: poškozený nebo ručně upravený soubor se nepoužije (dvojice se spočítají znovu) */
const seal = (pairs: Record<string, PairRecord>) => createHash("sha256").update(`mncad-kolize|${KERNEL_ID}|${JSON.stringify(pairs)}`).digest("hex");

export function pairStoreIn(dir: string): PairStore {
  const file = path.join(dir, PAIR_FILE);
  let all: Record<string, PairRecord> | null = null;
  const load = () => {
    if (all) return all;
    try {
      const v = JSON.parse(fs.readFileSync(file, "utf8")) as { v?: string; h?: string; pairs?: Record<string, PairRecord> };
      all = v.v === KERNEL_ID && v.pairs && v.h === seal(v.pairs) ? v.pairs : {};
    } catch {
      all = {};
    }
    return all;
  };
  return {
    load,
    save(fresh) {
      const cur = { ...load(), ...fresh };
      const keys = Object.keys(cur);
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) delete cur[k];
      all = cur;
      try {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(`${file}.tmp`, JSON.stringify({ v: KERNEL_ID, h: seal(cur), pairs: cur }));
        fs.renameSync(`${file}.tmp`, file);
      } catch {
        /* jen urychlení příštího běhu */
      }
    },
  };
}
