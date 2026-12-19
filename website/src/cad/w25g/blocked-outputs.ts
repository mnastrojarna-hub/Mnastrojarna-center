/**
 * Vlna 25 kolo 7 (stopa qr, nález cizího agenta T05 a ver6 P3): BLOKOVÁNO = žádné předávací výstupy. Dřív `předat
 * blokováno "…"` v CLI s výchozím `--formats auto` přesto zapsal na konci běhu STEP a PDF (`F … run=fail`) – vedle
 * protokolu BLOKOVÁNO ležel výkres a model, který vypadal jako předaný. Rozhodnutí (jednotně pro CLI, MCP i `předat`):
 * předání, které v běhu skončilo BLOKOVÁNO, nebo zakázka trvale blokovaná (`předat blokováno`), zapíše ze závěru běhu
 * (`--formats …`) jen `.mncad` a relaci (poslední platná revize se neztratí); STEP / PDF / DXF / … ne, ani výslovné
 * `--formats step,pdf`, a řekne to ℹ `out.handover-blocked`. Výstupy z `předat … pdf step` v blokovaném stavu nevznikají
 * vůbec (handover-outputs.ts).
 */
import type { CadDoc } from "../types";
import type { Entry } from "../engine/protocol-types";
import type { Formats } from "../cli/args";
import { activeJob } from "../job";
import { blockedOf } from "../w25replay/blocked-state";

const FINAL = new Set(["handover.blocked", "handover.ready", "handover.pending", "handover.unsourced"]);

/** stav posledního předání v běhu: blokovano / jiný / null (běh bez předat) */
export function lastHandoverBlocked(entries: readonly Entry[]): boolean | null {
  for (let i = entries.length - 1; i >= 0; i--) {
    const c = entries[i].code;
    if (c && FINAL.has(c)) return c === "handover.blocked";
  }
  return null;
}

/** formáty závěru běhu při BLOKOVÁNO: jen .mncad (`blocked: true`), jinak beze změny */
export function blockedFormats(main: CadDoc | null | undefined, formats: Formats, entries: readonly Entry[]): { formats: Formats; blocked: boolean } {
  if (formats === "none" || !main || main.kind === "draft" || !activeJob(main)) return { formats, blocked: false };
  const last = lastHandoverBlocked(entries);
  const blocked = last === true || (last === null && !!blockedOf(main));
  if (!blocked) return { formats, blocked: false };
  if (Array.isArray(formats) && formats.every((f) => f === "mncad")) return { formats, blocked: false };
  return { formats: ["mncad"], blocked: true };
}
