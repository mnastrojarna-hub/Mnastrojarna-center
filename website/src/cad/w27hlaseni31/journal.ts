/**
 * Vlna 27: hotové části dlouhého výpočtu ve výstupní složce (`.mncad-prubeh.jsonl`) – dvojice kolizí pohybu po polohách a míry a
 * platnost dílů velké sestavy. Zapisuje se připisováním během výpočtu, takže i běh zabitý systémem (kód 137) nechá, co stihl,
 * a stejný příkaz se stejným `--out` pokračuje. Klíč vždy nese obsah dílu (a vzájemnou polohu), změněný díl se počítá znovu.
 * Jiná verze programu nebo jádra soubor zahodí; poškozený řádek se přeskočí; selhání zápisu výpočet nezastaví.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { noteBug } from "../w28hlaseni/quiet";

export const JOURNAL_FILE = ".mncad-prubeh.jsonl";
/** po kolika ms se nasbírané výsledky zapíší */
const FLUSH_MS = 2000;
/** víc se do souboru nepřipisuje */
const MAX_BYTES = 128 * 1048576;

const mark = (stamp: string, body: string) => createHash("sha256").update(`${stamp}|${body}`).digest("hex").slice(0, 16);

export type Journal = {
  /** výsledky dřívějších běhů s daným začátkem klíče (klíč bez něj) */
  load<T>(prefix: string): Record<string, T>;
  /** `keep: false` = hodnoty se v tomto běhu znovu nečtou (nedrží se v paměti) */
  add(prefix: string, values: Record<string, unknown>, keep?: boolean): void;
  flush(): void;
};

export function journalIn(dir: string, stamp: string, now: () => number = Date.now): Journal {
  const file = path.join(dir, JOURNAL_FILE);
  const head = JSON.stringify({ mncad: "prubeh", stamp });
  let all: Map<string, unknown> | null = null;
  let fresh = false;
  let wait: string[] = [];
  let last = now();
  let size = 0;
  const read = (): Map<string, unknown> => {
    if (all) return all;
    all = new Map();
    try {
      size = fs.statSync(file).size;
      const lines = size > 2 * MAX_BYTES ? [] : fs.readFileSync(file, "utf8").split("\n");
      if (lines[0] !== head) {
        fresh = true;
        size = 0;
        return all;
      }
      for (const l of lines.slice(1)) {
        const body = l.slice(17);
        if (!body || l[16] !== " " || mark(stamp, body) !== l.slice(0, 16)) continue;
        const [k, v] = JSON.parse(body) as [string, unknown];
        all.set(k, v);
      }
    } catch {
      fresh = !all.size;
    }
    return all;
  };
  const flush = () => {
    last = now();
    if (!wait.length) return;
    const text = wait.join("");
    wait = [];
    size += text.length;
    if (size > MAX_BYTES) return; // plný soubor zůstane, další výsledky se příště spočítají znovu
    try {
      fs.mkdirSync(dir, { recursive: true });
      if (fresh) fs.writeFileSync(file, `${head}\n`);
      fresh = false;
      // po zabití uprostřed zápisu může poslední řádek končit bez konce řádku – nový blok vždy začne na vlastním
      fs.appendFileSync(file, `\n${text}`);
    } catch (bug0) {
      noteBug(bug0, "journal.flush");
      /* jen urychlení příštího běhu */
    }
  };
  return {
    load<T>(prefix: string) {
      const out: Record<string, T> = {};
      for (const [k, v] of read()) if (k.startsWith(prefix)) out[k.slice(prefix.length)] = v as T;
      return out;
    },
    add(prefix, values, keep = true) {
      const m = read();
      for (const [k, v] of Object.entries(values)) {
        if (keep) m.set(prefix + k, v);
        const body = JSON.stringify([prefix + k, v]);
        wait.push(`${mark(stamp, body)} ${body}\n`);
      }
      if (now() - last >= FLUSH_MS) flush();
    },
    flush,
  };
}
