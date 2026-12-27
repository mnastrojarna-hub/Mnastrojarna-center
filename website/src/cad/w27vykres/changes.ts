/**
 * Vlna 27 (VM27-08): co na listu změnila změna modelu – kóta s jinou hodnotou, nová kóta (přidaná díra), zaniklá kóta (smazaný
 * prvek). Chytré kóty se po změně modelu přegenerují samy, proto se rozdíl zapíše při jejich sloučení; ruční kóty při přepočtu.
 * Seznam drží list (`DrawingDoc.changes`), dokud ho člověk nevezme na vědomí (`výkres změny hotovo`). Na výkres se netiskne.
 */
import type { PlacedView } from "../drawing";
import { annLabel, annViewName } from "../drawing-marks";
import { tr } from "../i18n";
import type { DrawingAnnotation, SheetChange } from "../types";
import { viewOf } from "./view-changes";

const counts = (a: DrawingAnnotation) => a.type !== "centerline" && a.type !== "text";
/** rozdíl poznámek listu před a po přegenerování z jiného modelu */
export function diffAnns(views: PlacedView[], before: readonly DrawingAnnotation[], after: readonly DrawingAnnotation[]): SheetChange[] {
  const old = new Map(before.filter(counts).map((a) => [a.id, a]));
  const out: SheetChange[] = [];
  for (const b of after.filter(counts)) {
    const a = old.get(b.id);
    old.delete(b.id);
    const now = annLabel(views, b);
    if (!a) out.push({ id: b.id, kind: "new", now });
    else {
      const was = annLabel(views, a);
      if (was !== now) out.push({ id: b.id, kind: "value", was, now });
    }
  }
  // přejmenovaná vygenerovaná kóta (jiný klíč, týž text) není změna
  const gone = [...old.values()].map((a) => ({ id: a.id, kind: "gone" as const, was: annLabel(views, a) }));
  for (const g of gone) {
    const i = out.findIndex((x) => x.kind === "new" && x.now === g.was);
    if (i >= 0) out.splice(i, 1);
    else out.push(g);
  }
  return out;
}
/** připojí další změny: hodnota před první změnou zůstává, návrat k ní změnu zruší */
export function addChanges(cur: readonly SheetChange[] | undefined, more: readonly SheetChange[]): SheetChange[] | undefined {
  const m = new Map((cur ?? []).map((c) => [c.id, c]));
  for (const c of more) {
    const p = m.get(c.id);
    if (p && c.kind === "view") {
      const was = p.was || c.was;
      if (was && was === c.now) m.delete(c.id);
      else m.set(c.id, { ...c, was, now: c.now || p.now });
    } else if (!p) m.set(c.id, c);
    else if (c.kind === "gone") {
      if (p.kind === "new") m.delete(c.id);
      else m.set(c.id, { ...c, was: p.was });
    } else if (p.kind === "new") m.set(c.id, { ...p, now: c.now });
    else if (p.was === c.now) m.delete(c.id);
    else m.set(c.id, { id: c.id, kind: "value", was: p.was, now: c.now });
  }
  return m.size ? [...m.values()] : undefined;
}
export const changeText = (c: SheetChange, ref = ""): string => {
  const r = ref ? `${ref} ` : "";
  const one = (s?: string) => (s ?? "").replace(/\n/g, " ");
  if (c.kind === "view") return c.was ? tr("pohled {0}: {1} → {2}", annViewName(viewOf(c)!), c.was, c.now ?? "") : tr("pohled {0}: změněný obrys", annViewName(viewOf(c)!));
  return c.kind === "value" ? `${r}${one(c.was)} → ${one(c.now)}` : c.kind === "new" ? tr("{0} nová", `${r}${one(c.now)}`) : tr("{0} zanikla", `${r}${one(c.was)}`);
};
