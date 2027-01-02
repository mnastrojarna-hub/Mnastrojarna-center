/**
 * Vlna 25 kolo 4 (stopa ux, nález cizího agenta T04): atomicita běhu vůči relaci `session.mcad-ws`.
 *
 * Přísný běh zastavený STOP dřív přesto uložil do relace stav i s řádkem, na kterém zastavil – další `--resume` pak
 * pokračoval z rozpracované (zamítnuté) změny. Teď: běh, který skončil STOP, relaci nemění – s `--resume` zůstane relace
 * ve stavu před během (ℹ `session.kept`), první běh bez relace ji nezapíše vůbec (ℹ `session.not-saved`). Běh bez STOP
 * (i s ✗ mimo přísný režim) relaci uloží jako dřív. Relace se zapisuje i při `--formats none` (main.ts) – jinak by další
 * `--resume` skončil ENOENT.
 *
 * Relace, která žije v paměti (`mcad mcp`, `mcad serve`), změny před STOP drží dál – řekne to ℹ `session.in-memory`.
 */
import type { ReportBuilder } from "../engine/protocol";
import { tr } from "../i18n";

export const SESSION_NAME = "session.mcad-ws";

/** relace k zápisu po běhu (undefined = nezapisovat) a záznam ℹ do protokolu */
export function sessionAfterRun(rb: Pick<ReportBuilder, "stopped" | "code" | "doneTo">, save: boolean, resume: Uint8Array | null | undefined, snapshot: () => Uint8Array, lives = false): Uint8Array | undefined {
  if (!save) return undefined;
  if (!rb.stopped) return snapshot();
  // AU28-17: vlákno `mcad mcp` a relace `mcad serve` běží dál – co běh stihl před STOP, v něm zůstává; tvrdit opak = zdvojené kroky
  if (lives) {
    const to = rb.doneTo;
    rb.code("session.in-memory", to ? { args: [to] } : { text: tr("běh skončil STOP dřív, než se provedl první řádek – relace je beze změny; oprav řádek a pošli skript znovu celý") });
  }
  if (resume) {
    if (lives) return resume;
    rb.code("session.kept", { args: [SESSION_NAME] });
    return resume;
  }
  if (!lives) rb.code("session.not-saved");
  return undefined;
}
