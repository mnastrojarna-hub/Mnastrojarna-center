/**
 * Vlna 25 kolo 6 (stopa replay): deterministický tvar příkazu výkresu, jehož výsledek závisí na stavu mimo dokument
 * (w25replay/replay-class.ts `drawingClass` = `external`):
 *
 *  - `výkres qr` bez adresy (QR posledního odkazu BĚHU – stav procesu) → `výkres qr … odkaz "https://…"` s adresou,
 *    kterou list po příkazu skutečně nese;
 *  - `výkres revize X "…"` / `výkres vydat` bez data (dnešní datum) → tentýž řádek s `datum "…"`, které list nese.
 *
 * Výsledek se zapíše do záznamů běhu (w25replay/replay-record.ts) a deník ho uloží jako `rec`; přehrání deníku pak
 * nezávisí na procesu, úložišti ani na dni přehrání. Řádek s více příkazy se nepřepisuje (zůstane `external` = přeskočen).
 */
import type { DrawingCmd } from "../agent-drawing";
import type { CadDoc } from "../types";
import type { DrawingMeta } from "../drawing";
import type { Entry } from "../engine/protocol-types";
import { recordReplay } from "./replay-record";

const q = (s: string) => `"${s.replace(/"/g, "'")}"`;

/** vyřešený tvar řádku `src` po úspěšném příkazu `cmd` nad listem `sheetIdx` dokumentu `doc`; null = není co řešit */
export function resolveDrawingLine(cmd: DrawingCmd, src: string, doc: CadDoc, sheetIdx: number): string | null {
  const text = src.replace(/(^|\s)(#|\/\/).*$/, "").trim();
  if (!text || text.includes(";")) return null;
  const s = doc.drawings?.[sheetIdx];
  const meta = (s?.meta ?? {}) as Partial<DrawingMeta> & { qr?: { url?: string } };
  if (cmd.k === "qr" && !cmd.url && !cmd.off) {
    const url = meta.qr?.url;
    return url ? `${text} odkaz ${q(url)}` : null;
  }
  if (cmd.k === "rev" && cmd.op !== "delete" && !cmd.date) {
    const d = meta.revisions?.find((r) => r.rev.toUpperCase() === cmd.rev)?.date;
    return d ? `${text} datum ${q(d)}` : null;
  }
  if (cmd.k === "issue" && cmd.op !== "withdraw" && !cmd.date) {
    // vydání všech listů má jedno datum (issueSheet téhož běhu) – stačí aktivní list
    const rev = s?.issued?.rev;
    const d = rev ? meta.revisions?.find((r) => r.rev.toUpperCase() === rev.toUpperCase())?.date : undefined;
    return d ? `${text} datum ${q(d)}` : null;
  }
  return null;
}

/** hák z engine/ops/drawing-cmd.ts: zapíše vyřešený tvar řádku do záznamů běhu */
export function recordDrawingLine(entries: readonly Entry[], line: number, cmd: DrawingCmd, src: string, doc: CadDoc, sheetIdx: number): void {
  const t = resolveDrawingLine(cmd, src, doc, sheetIdx);
  if (t) recordReplay(entries, line, t);
}
