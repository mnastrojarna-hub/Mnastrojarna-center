/** TV27-02, 03, 05: prvky práce s hotovými tělesy – Vložený díl, Umístit k, Smazat těleso. Data a pravidla: insert.ts, place.ts. */
import * as r from "replicad";
import { asmShapeBuilder } from "../asm-shape-hook";
import { bodiesAt } from "../bodies";
import { registerExt, type ExtBuildCtx, type Shape } from "../ext/registry";
import { subShapes } from "../fastbox";
import { tr } from "../i18n";
import { refTarget, resolveRef, type ResolveCtx } from "../ref-resolve";
import type { Ref } from "../refs";
import type { CadDoc, Placement } from "../types";
import { INSERT, type InsertData } from "./insert";
import { placeGeoOf, placeRules, solvePlace, turnAxis, type PlaceData } from "./place";

export const PLACE = "body.place";
export const DROP = "body.delete";

/** otočí a posune kopii tělesa podle polohy (R = Rx·Ry·Rz jako u komponent sestavy) */
export function movedShape(s: Shape, p: Placement): Shape {
  let out = s.clone() as Shape;
  const [x, y, z] = p.rotation;
  if (z) out = out.rotate(z, [0, 0, 0], [0, 0, 1]) as Shape;
  if (y) out = out.rotate(y, [0, 0, 0], [0, 1, 0]) as Shape;
  if (x) out = out.rotate(x, [0, 0, 0], [1, 0, 0]) as Shape;
  if (p.position.some((v) => v)) out = out.translate(p.position) as Shape;
  return out;
}

registerExt({
  ext: INSERT,
  label: tr("Vložený díl"),
  icon: "body-insert",
  tone: "create",
  tab: "body",
  group: "Vložit",
  hidden: true, // vkládá se z nabídky „Vložit díl“ (otevřený díl, soubor, normálie) – samotné tlačítko nemá zdroj
  hint: tr("jiný díl jako další těleso tohoto dílu"),
  make: () => ({ title: "", from: "file", sig: "", place: { position: [0, 0, 0], rotation: [0, 0, 0] }, mode: "new" }),
  build: async (raw) => {
    const d = raw as unknown as InsertData;
    if (!d.doc?.features?.length) throw new Error(tr("Vložený díl nemá zdroj – vložte ho tlačítkem Vložit díl (karta Tělesa)."));
    const build = asmShapeBuilder();
    if (!build) throw new Error(tr("Vložený díl v tomto jádře postavit nejde."));
    const asm = { app: "mnastrojarna-cad", version: 2, name: d.title, material: d.doc.material, kind: "assembly", features: [], components: [{ id: "vlozeny", name: d.title, source: { kind: "part", doc: d.doc }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } }] } as unknown as CadDoc;
    const got = await build(asm);
    const solids = got ? subShapes(got, "SOLID") : [];
    if (!got || !solids.length) throw new Error(tr("Díl „{0}“ nemá objemové těleso – otevřete ho a opravte, pak ho vložte znovu.", d.title));
    const one = solids.length === 1 ? (r.cast(solids[0] as never) as Shape) : got;
    return movedShape(one, d.place ?? { position: [0, 0, 0], rotation: [0, 0, 0] });
  },
});

/** odkaz dvojice → rovina / osa; plocha nebo hrana, která po změně dílu není táž, je chyba, ne tichý posun jinam */
function geoOf(ctx: ResolveCtx, ref: Ref | null, side: string) {
  if (!ref || ((ref.kind === "face" || ref.kind === "edge") && ref.index < 0)) throw new Error(tr("Umístit k: chybí {0} – klikněte na ni v modelu.", side));
  try {
    if ((ref.kind === "face" || ref.kind === "edge") && ref.sig) {
      const { shape, index } = refTarget(ctx, ref);
      const now = ref.kind === "face" ? shape.faces[index]?.geomType : shape.edges[index]?.geomType;
      if (now !== ref.sig.t) throw new Error(tr("vybraná plocha nebo hrana se po změně dílu změnila"));
    }
    return placeGeoOf(resolveRef(ctx, ref), ref);
  } catch (e) {
    throw new Error(tr("Umístit k: {0} – {1}. Otevřete prvek a vyberte ji znovu.", side, (e instanceof Error ? e.message : String(e)).replace(/[.\s]+$/, "")));
  }
}

const shapeOf = (ctx: ExtBuildCtx, name: string): Shape => {
  const s = name === ctx.activeBody ? ctx.body : ctx.bodies?.get(name);
  if (!s) throw new Error(tr("Těleso „{0}“ v dílu není (tělesa: {1}).", name, [...(ctx.bodies?.keys() ?? [])].join(", ") || "—"));
  return s;
};

registerExt({
  ext: PLACE,
  label: tr("Umístit k"),
  icon: "body-place",
  tone: "pattern",
  tab: "body",
  group: "Umístit",
  big: true,
  order: 10,
  hint: tr("posadí těleso na jiné: plocha k ploše, osa do osy (čep do díry)"),
  make: (doc) => {
    const bs = bodiesAt(doc);
    return { body: bs.active, pairs: [{ a: null, b: null }] };
  },
  params: [{ key: "turn", label: tr("Natočit o"), kind: "number", unit: "°" }],
  build: (raw, ctx) => {
    const d = raw as unknown as PlaceData;
    const name = d.body || ctx.activeBody || "";
    const shape = shapeOf(ctx, name);
    const pairs = (d.pairs ?? []).filter((p, i) => i === 0 || p.a || p.b);
    if ((ctx.bodies?.size ?? 0) < 2) throw new Error(tr("Umístit k potřebuje dvě tělesa. Druhé vložíte tlačítkem Vložit díl, nebo tvarem s operací Nové těleso."));
    // odkazy se řeší na tělese, kterému patří; a = posouvané těleso
    const rc: ResolveCtx = { body: ctx.body, sketches: ctx.sketches, features: ctx.doc.features, bodies: [...(ctx.bodies ?? [])] };
    const own = (ref: Ref | null) => (ref && (ref.kind === "face" || ref.kind === "edge" || ref.kind === "vertex") ? (refTarget(rc, ref).body ?? ctx.activeBody ?? "") : "");
    const geo = pairs.map((p, i) => {
      const n = pairs.length > 1 ? ` ${i + 1}` : "";
      const g = { a: geoOf(rc, p.a, tr("plocha nebo osa posouvaného tělesa{0}", n)), b: geoOf(rc, p.b, tr("plocha nebo osa, ke které se umísťuje{0}", n)), offset: p.offset, flip: p.flip };
      if (own(p.a) !== name) throw new Error(tr("Umístit k: první plocha dvojice {0} nepatří tělesu „{1}“, které se posouvá – vyberte ji na něm.", i + 1, name));
      if (own(p.b) === name) throw new Error(tr("Umístit k: obě plochy dvojice {0} patří tělesu „{1}“ – druhou vyberte na jiném tělese.", i + 1, name));
      return g;
    });
    const rules = placeRules(geo);
    // odsazení u osy = posun po ose (u kružnic ho řeší dosednutí)
    const shift = geo.length && rules[0]?.m.type === "concentric" && !rules.some((q) => q.seat) ? (geo[rules[0].no - 1].offset ?? 0) : 0;
    let out = movedShape(shape, solvePlace(rules, { shift }));
    const ax = turnAxis(rules);
    if (d.turn) out = out.rotate(d.turn, ax.origin, ax.dir) as Shape;
    if (name === ctx.activeBody) return out;
    ctx.putBody!(name, out);
    return null;
  },
});

registerExt({
  ext: DROP,
  label: tr("Smazat těleso"),
  icon: "body-delete",
  tone: "cut",
  tab: "body",
  group: "Upravit těleso",
  order: 60,
  hint: tr("odstraní celé těleso z dílu, ostatní zůstanou"),
  make: (doc) => ({ body: bodiesAt(doc).names.find((n) => n !== bodiesAt(doc).active) ?? "" }),
  params: [{ key: "body", label: tr("Těleso"), kind: "text" }],
  build: (raw, ctx) => {
    const name = String(raw.body ?? "");
    shapeOf(ctx, name);
    if ((ctx.bodies?.size ?? 0) < 2) throw new Error(tr("Díl má jediné těleso – smažte prvky v historii, ze kterých vzniklo."));
    if (name === ctx.activeBody) throw new Error(tr("Těleso „{0}“ je právě aktivní – nejdřív klikněte na jiné těleso v seznamu, pak ho smažte.", name));
    ctx.dropBody!(name);
    return null;
  },
});
