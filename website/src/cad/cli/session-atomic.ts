/**
 * Vlna 25 kolo 4 (stopa ux, nález cizího agenta T04): atomicita běhu vůči relaci `session.mncad-ws`.
 *
 * Přísný běh zastavený STOP dřív přesto uložil do relace stav i s řádkem, na kterém zastavil – další `--resume` pak
 * pokračoval z rozpracované (zamítnuté) změny. Teď: běh, který skončil STOP, relaci nemění – s `--resume` zůstane relace
 * ve stavu před během (ℹ `session.kept`), první běh bez relace ji nezapíše vůbec (ℹ `session.not-saved`). Běh bez STOP
 * (i s ✗ mimo přísný režim) relaci uloží jako dřív. Relace se zapisuje i při `--formats none` (main.ts) – jinak by další
 * `--resume` skončil ENOENT.
 */
import type { ReportBuilder } from "../engine/protocol";

export const SESSION_NAME = "session.mncad-ws";

/** relace k zápisu po běhu (undefined = nezapisovat) a záznam ℹ do protokolu */
export function sessionAfterRun(rb: Pick<ReportBuilder, "stopped" | "code">, save: boolean, resume: Uint8Array | null | undefined, snapshot: () => Uint8Array): Uint8Array | undefined {
  if (!save) return undefined;
  if (!rb.stopped) return snapshot();
  if (resume) {
    rb.code("session.kept", { args: [SESSION_NAME] });
    return resume;
  }
  rb.code("session.not-saved");
  return undefined;
}
