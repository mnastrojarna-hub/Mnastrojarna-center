/**
 * Vlna 27 (MG27-06): pozice na listu × kusovník × model. Každá pozice na listu musí být řádkem kusovníku a obráceně a počet kusů
 * řádku musí být počtem výskytů v modelu (díl podsestavy se počítá tolikrát, kolikrát je podsestava ve vyšší sestavě).
 */
import type { DrawingExtras } from "../drawing-agent";
import type { BalloonItem, BomItem, DrawingOptions, DrawingResult } from "../drawing";
import { rangesText } from "../drawing-balloons";
import { tr } from "../i18n";
import type { CadDoc } from "../types";
import { levelExtras } from "../w26podsestavy/bom-level";

export type PosCheck = {
  rows: number;
  /** řádek kusovníku bez pozice na listu */
  missing: number[];
  /** pozice na listu, kterou kusovník nemá */
  extra: number[];
  /** jiný počet kusů než výskytů v modelu */
  counts: { pos: number; name: string; qty: number; model: number }[];
  /** kusů celkem podle kusovníku */
  qty: number;
};

export function posCheck(bom: readonly BomItem[], items: readonly Pick<BalloonItem, "pos" | "name" | "boxes">[], onSheet: readonly number[], off: readonly string[] = []): PosCheck {
  const hid = new Set(off.filter((k) => k.startsWith("pos:")).map((k) => Number(k.slice(4).split("#")[0])));
  const sheet = new Set(onSheet);
  const rows = new Set(bom.map((b) => b.pos));
  const model = new Map<number, number>();
  for (const i of items) model.set(i.pos, (model.get(i.pos) ?? 0) + (i.boxes?.length ?? 1));
  return {
    rows: rows.size,
    missing: [...rows].filter((p) => !sheet.has(p) && !hid.has(p)),
    extra: [...sheet].filter((p) => !rows.has(p)),
    counts: bom.flatMap((b) => (model.has(b.pos) && model.get(b.pos) !== b.qty ? [{ pos: b.pos, name: b.name, qty: b.qty, model: model.get(b.pos)! }] : [])),
    qty: bom.reduce((n, b) => n + b.qty, 0),
  };
}

const anyHidden = (doc: Pick<CadDoc, "components">): boolean => !!doc.components?.some((c) => c.hidden || (c.source.kind === "asm" && anyHidden(c.source.doc)));

/** řádek protokolu pro list sestavy; null = list bez pozic nebo bez kusovníku. Skryté komponenty v modelu nejsou vidět – počty se pak neporovnají. */
export function posCheckLine(doc: CadDoc, o: Partial<DrawingOptions>, res: Pick<DrawingResult, "balloons">, x: DrawingExtras | undefined): { ok: boolean; line: string } | null {
  if (doc.kind !== "assembly" || !o.balloons || o.bomTable === false) return null;
  const { bom, balloons } = levelExtras(x, o);
  if (!bom?.length || !balloons?.length) return null;
  const c = posCheck(bom, balloons, (res.balloons ?? []).map((b) => b.pos), o.genEdit?.off);
  const counts = anyHidden(doc) ? [] : c.counts;
  if (!c.missing.length && !c.extra.length && !counts.length) return { ok: true, line: tr("  pozice a kusovník souhlasí: řádků {0}, kusů {1}", c.rows, c.qty) };
  const why = [
    c.missing.length ? tr("bez pozice na listu {0}", rangesText(c.missing)) : "",
    c.extra.length ? tr("bez řádku v kusovníku {0}", rangesText(c.extra)) : "",
    counts.length ? tr("jiný počet než v modelu {0}", counts.slice(0, 6).map((q) => `${q.pos} (${q.qty} × ${q.model})`).join(", ")) : "",
  ].filter(Boolean);
  return { ok: false, line: tr("! pozice a kusovník nesouhlasí: {0}", why.join("; ")) };
}
