/**
 * Vlna 27: denní souhrny jednou za stroj, ne za výstupní složku. Relace CLI = soubor ve složce `--out`, takže agent, který
 * pouští desítky běhů do různých složek, poslal tentýž souhrn (stavy verdiktu, výsledky kontrol) za každou z nich. Kniha dne
 * drží jen otisk souhrnu (verze + den) a potvrzené ID z fronty – žádný obsah zakázky. Jen Node (CLI); chyba zápisu nevadí,
 * souhrn pak odejde znovu a příjem ho započítá pod stejným otiskem.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { DayLedger } from "../auto-report";
import { noteBug } from "../w28hlaseni/quiet";

const KEEP = 40;
type Row = { fp: string; id: string };

export const defaultLedgerFile = (env: Record<string, string | undefined>, home = os.homedir()): string => path.join(env.XDG_CONFIG_HOME && path.isAbsolute(env.XDG_CONFIG_HOME) ? env.XDG_CONFIG_HOME : path.join(home, ".config"), "mncad", "report-days.json");

export function fileLedger(file: string): DayLedger {
  const read = (): Row[] => {
    try {
      const j: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
      return Array.isArray(j) ? j.filter((x): x is Row => !!x && typeof x.fp === "string" && typeof x.id === "string") : [];
    } catch (bug0) {
      noteBug(bug0, "day-ledger.read");
      return [];
    }
  };
  return {
    get: (fp) => read().find((x) => x.fp === fp)?.id ?? null,
    set(fp, id) {
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
        const tmp = `${file}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify([...read().filter((x) => x.fp !== fp), { fp, id }].slice(-KEEP)) + "\n", { mode: 0o600 });
        fs.renameSync(tmp, file);
      } catch (bug0) {
        noteBug(bug0, "day-ledger.set");
        // jen pro čtení nebo plný disk: souhrn se příště pošle znovu
      }
    },
  };
}
