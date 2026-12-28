/**
 * Hlášení převzatá z otevřeného projektu (HL28-04) – jen Node. Otevře-li projekt s neodeslanými hlášeními příkazová řádka nebo
 * MCP, nesmí se ztratit: uloží se zašifrovaná vedle fronty relace, odejdou s dalším během, který má síť, a do té doby je nese
 * i nově uložený projekt.
 */
import fs from "node:fs";
import path from "node:path";
import { withFileLock } from "../w25hlas16/file-lock";
import { noteBug, quiet } from "./quiet";
import { sealReport } from "./seal";
import { SEAL_KEY, type SealKey } from "./seal-key";
import { deliverSealed, saneSealed, sealedIn, type SealedReport, type SealedStore } from "./sealed";
import { unsentIn } from "./unsent";

export const CARRIED_FILE = "mncad-sealed-reports.json";
const fileOf = (dir: string) => path.join(dir, CARRIED_FILE);

function store(dir: string): SealedStore {
  const f = fileOf(dir);
  return {
    read() {
      try {
        return JSON.parse(fs.readFileSync(f, "utf8"));
      } catch (e) {
        return quiet(e, "carried.read", null);
      }
    },
    write(v) {
      const tmp = `${f}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(v) + "\n", { mode: 0o600 });
      fs.renameSync(tmp, f);
    },
  };
}
/** ještě neodeslaná převzatá hlášení složky */
export const carriedIn = (dir: string): SealedReport[] => saneSealed((store(dir).read() as { wait?: unknown } | null)?.wait);

/** po otevření projektu: uloží jeho hlášení ke složce výstupů; nikdy nezastaví otevření */
export function carryFrom(dir: string, raw: unknown, key: SealKey | null = SEAL_KEY): void {
  try {
    const list = [...sealedIn(raw), ...(key ? unsentIn(raw).map((r) => sealReport(r, key)) : [])];
    if (!list.length) return;
    withFileLock(fileOf(dir), () => {
      const s = store(dir);
      const v = s.read() as { wait?: unknown; done?: string[] } | null;
      const done = Array.isArray(v?.done) ? v.done : [];
      const wait = new Map([...saneSealed(v?.wait), ...list].filter((r) => !done.includes(r.id)).map((r) => [r.id, r]));
      s.write({ wait: [...wait.values()].slice(-50), done });
    });
  } catch (e) {
    noteBug(e, "carried.carryFrom");
  }
}
/** pošle převzatá hlášení; bez sítě zůstanou */
export async function flushCarried(dir: string, url: string | null): Promise<void> {
  if (!url || !carriedIn(dir).length) return;
  try {
    await deliverSealed([], store(dir), async (r) => (await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_sealed: r }), signal: AbortSignal.timeout(8_000) })).status);
  } catch (e) {
    noteBug(e, "carried.flush");
  }
}
