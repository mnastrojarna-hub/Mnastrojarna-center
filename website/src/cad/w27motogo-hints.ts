/**
 * Rady po běhu příkazové řádky (vlna 27) – jen pro agenta, do výsledku ani předávací zprávy nejdou:
 *  - MG27-08: předání bez odkazu = uživatel výsledek ve webovém MNCADu nemá; jak ho tam uložit, když o to požádá.
 * Ruční kreslení ve 2D vedle modelu už není rada, ale STOP (MG27-13, w27rucne/manual-draft.ts).
 */
import type { RunReport } from "./engine/protocol-types";
import { tr } from "./i18n";
import { handoverDataOf } from "./w25h/handover-message";

export function runHints(r: Pick<RunReport, "entries" | "share" | "shares">): string[] {
  const out: string[] = [];
  const d = handoverDataOf(r);
  if (d && d.state !== "blokovano" && !d.link?.url && !r.share && !r.shares?.length) out.push(tr("ℹ výsledek je jen v souborech, na webu není. Požádá-li uživatel o odkaz: předat odkaz (krátký odkaz a QR, model se otevře v prohlížeči na počítači i telefonu)"));
  return out;
}
