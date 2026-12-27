/**
 * Přerušení kóty při křížení (DIMBREAK): kótovací a vynášecí čáry se v místě křížení s jinou kótou, odkazem nebo zvoleným prvkem
 * přeruší mezerou. Kóta si pamatuje, s čím se kříží; po posunu se mezery přepočítají samy.
 */
import { tr } from "../../i18n";
import { kw, registerCommand, registerModelSync, type CmdGen } from "../commands";
import { cIntersect, type Curve } from "../curves";
import { dist } from "../geom";
import { entityCurves, type KindCtx } from "../kinds";
import type { DraftEntity, DraftModel, Vec2 } from "../model";
import type { DDimension } from "../annot/types";
import { dimSizes } from "../annot/dimgeom";
import { pickObjects, unlocked } from "../edit/shared";

const whole = (d: DDimension): DDimension => {
  const { brk: _b, ...r } = d;
  return r as DDimension;
};
/** místa, kde rovné čáry kóty protínají ostatní prvky */
export function crossings(d: DDimension, others: readonly DraftEntity[], ctx: KindCtx): { pts: Vec2[]; ids: string[] } {
  const own = entityCurves(whole(d) as DraftEntity, ctx).filter((c) => c.k === "line") as (Curve & { a: Vec2; b: Vec2 })[];
  const pts: Vec2[] = [];
  const ids: string[] = [];
  for (const o of others) {
    if (o.id === d.id) continue;
    const cs = entityCurves((o.type === "dimension" ? whole(o as DDimension) : o) as DraftEntity, ctx);
    let hit = false;
    for (const c of own)
      for (const k of cs)
        for (const q of cIntersect(c, k)) {
          // začátek a konec čáry (dotyk šipky, společná vynášecí čára) není křížení
          const tol = 1e-3 * dist(c.a, c.b);
          if (dist(q, c.a) < tol || dist(q, c.b) < tol) continue;
          if (!pts.some((x) => dist(x, q) < 1e-6)) pts.push(q);
          hit = true;
        }
    if (hit) ids.push(o.id);
  }
  return { pts, ids };
}

/** po změně kóty nebo toho, co ji kříží, se mezery přepočítají */
registerModelSync((prev, next, changed) => {
  if (prev.entities === next.entities || (changed && !changed.length)) return next;
  if (!next.entities.some((e) => e.type === "dimension" && e.brk)) return next;
  const before = new Map(prev.entities.map((e) => [e.id, e]));
  const now = new Map(next.entities.map((e) => [e.id, e]));
  let hit = false;
  const entities = next.entities.map((e) => {
    if (e.type !== "dimension" || !e.brk) return e;
    if (before.get(e.id) === e && e.brk.ids.every((id) => before.get(id) === now.get(id))) return e;
    const src = e.brk.ids.map((id) => now.get(id)).filter((x): x is DraftEntity => !!x);
    const pts = crossings(e, src, { model: next }).pts;
    if (src.length === e.brk.ids.length && pts.length === e.brk.pts.length && pts.every((p, i) => dist(p, e.brk!.pts[i]) < 1e-9)) return e;
    hit = true;
    return (src.length ? { ...e, brk: { ...e.brk, ids: src.map((x) => x.id), pts } } : whole(e)) as DraftEntity;
  });
  return hit ? ({ ...next, entities } as DraftModel) : next;
});

const OBJ = kw("object", "Prvek", "Object", "Objekt");
const OFF = kw("remove", "Zrušit-přerušení", "Remove", "Aufheben");

registerCommand({
  id: "DIMBREAK",
  names: { cs: ["přerušit-kótu"], en: ["dimbreak"], de: ["massbruch", "maßbruch"] },
  group: "annotate",
  desc: () => tr("přeruší čáry kóty tam, kde je kříží jiná kóta nebo odkaz (volba Prvek: i čára výkresu); mezera drží i po posunutí"),
  usage: () => tr("přerušit-kótu e5 | přerušit-kótu e5 e6 | přerušit-kótu e5 prvek e2 | přerušit-kótu e5 zrušit-přerušení"),
  run: function* (c): CmdGen {
    const ids = unlocked(c, yield* pickObjects(c, tr("Vyberte kóty, které se mají přerušit"), (e) => e.type === "dimension"));
    if (!ids.length) return;
    let src: DraftEntity[] | null = null;
    if (c.interactive || c.moreInput?.()) {
      const k = yield { k: "kw", msg: tr("Potvrzením se přeruší u ostatních kót a odkazů"), kw: [OBJ, OFF], none: true };
      if (k.k === "kw" && k.id === "remove") {
        for (const id of ids) c.tx.put(whole(c.tx.get(id) as DDimension) as DraftEntity);
        return c.log(tr("✓ přerušení zrušeno u kót: {0}", ids.length));
      }
      if (k.k === "kw") {
        const e = yield { k: "entity", msg: tr("Klikněte na prvek, který kótu kříží") };
        if (e.k !== "ent") return;
        src = [c.tx.get(e.id)!];
      }
    }
    const others = src ?? c.tx.entities.filter((e) => e.type === "dimension" || e.type === "leader");
    let n = 0;
    for (const id of ids) {
      const d = c.tx.get(id) as DDimension;
      // přidat k dřívějšímu přerušení
      const keep = src ? (d.brk?.ids ?? []).map((x) => c.tx.get(x)).filter((x): x is DraftEntity => !!x) : [];
      const x = crossings(d, [...keep, ...others.filter((o) => !keep.includes(o))], c.kctx());
      if (!x.pts.length) continue;
      n += x.pts.length;
      c.tx.put({ ...d, brk: { ...x, r: dimSizes(d, c.kctx()).txt * 0.5 } } as DraftEntity);
    }
    if (!n) return c.reject(tr("vybranou kótu nic nekříží"));
    c.log(tr("✓ přerušeno míst: {0}", n));
  },
});
