/**
 * Vlna 26 N22-03: hotové dvojice kolizí ve výstupní složce CLI (`.mcad-kolize.json`). Klíč = obsah obou dílů + vzájemná poloha,
 * takže změněný díl nebo posunutá komponenta se počítá znovu. Běh ukončený limitem nebo pádem tak příště počítá jen zbytek.
 * Jiná verze jádra soubor zahodí. Selhání zápisu kontrolu nikdy nezastaví.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { PairStore } from "../engine/host";
import { JOURNAL_FILE, type Journal } from "../w27hlaseni31/journal";
import { KERNEL_ID } from "../w25step19/exact-cache";
import type { PairRecord } from "./clash-opts";
import { noteBug } from "../w28hlaseni/quiet";

export const PAIR_FILE = ".mcad-kolize.json";
const MAX = 300_000;
/** otisk obsahu: poškozený nebo ručně upravený soubor se nepoužije (dvojice se spočítají znovu) */
const seal = (pairs: Record<string, PairRecord>) => createHash("sha256").update(`mcad-kolize|${KERNEL_ID}|${JSON.stringify(pairs)}`).digest("hex");

/** `journal` = průběžně připisované dvojice pohybu (vlna 27); `version` = verze programu (jiná stavba dílů = jiný výsledek) */
export function pairStoreIn(dir: string, journal?: Journal, version = ""): PairStore {
  const stamp = version ? `${KERNEL_ID}|${version}` : KERNEL_ID;
  const file = path.join(dir, PAIR_FILE);
  let all: Record<string, PairRecord> | null = null;
  const load = () => {
    if (all) return all;
    try {
      const v = JSON.parse(fs.readFileSync(file, "utf8")) as { v?: string; h?: string; pairs?: Record<string, PairRecord> };
      all = v.v === stamp && v.pairs && v.h === seal(v.pairs) ? v.pairs : {};
    } catch {
      all = {};
    }
    if (journal) all = { ...all, ...journal.load<PairRecord>("p:") };
    return all;
  };
  return {
    load,
    ...(journal
      ? {
          append(fresh: Record<string, PairRecord>) {
            Object.assign(load(), fresh);
            journal.add("p:", fresh);
          },
          classes: { load: () => journal.load<unknown>("c:"), append: (v: Record<string, unknown>) => journal.add("c:", v) },
          clearance: { load: () => journal.load<unknown>("v:"), append: (v: Record<string, unknown>) => journal.add("v:", v, false) },
        }
      : {}),
    save(fresh) {
      const cur = { ...load(), ...fresh };
      const keys = Object.keys(cur);
      for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) delete cur[k];
      all = cur;
      try {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(`${file}.tmp`, JSON.stringify({ v: stamp, h: seal(cur), pairs: cur }));
        fs.renameSync(`${file}.tmp`, file);
      } catch (bug0) {
        noteBug(bug0, "pair-store.save");
        /* jen urychlení příštího běhu */
      }
    },
  };
}

/** KT28-21: pokračování relace v jiné výstupní složce převezme hotové dvojice ze složky relace (klíče ručí za obsah dílů i polohu) */
export function adoptPairs(from: string, to: string): void {
  try {
    if (path.resolve(from) === path.resolve(to)) return;
    for (const f of [PAIR_FILE, JOURNAL_FILE]) {
      if (!fs.existsSync(path.join(from, f)) || fs.existsSync(path.join(to, f))) continue;
      fs.mkdirSync(to, { recursive: true });
      fs.copyFileSync(path.join(from, f), path.join(to, f));
    }
  } catch (bug0) {
    noteBug(bug0, "pair-store.adopt");
    /* jen urychlení */
  }
}
