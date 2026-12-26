/**
 * Vlna 25 kolo 8 (stopa r24s, R24 – pevná struktura): předávací zpráva i v prohlížeči (konzole Textové příkazy a
 * `window.mncad.run`). Soubor se v prohlížeči nezapisuje – zpráva stojí na konci textu běhu mezi značkami, stejně jako
 * na stdout CLI. Bez `předat` v běhu nic.
 */
import { tr } from "../i18n";
import type { RunReport } from "../engine/protocol-types";
import { handoverDataOf, handoverMessage, messageBlock } from "./handover-message";

/** blok předávací zprávy pro konec textu běhu v prohlížeči ("" bez `předat`) */
export function browserHandoverTail(r: RunReport): string {
  const d = handoverDataOf(r);
  if (!d) return "";
  const where = tr("konzole MNCADu");
  const j = r.agent?.header?.[0] ?? null;
  return `\n${messageBlock(handoverMessage(d, r.files, { j, file: where, entries: r.entries }), where)}`;
}
