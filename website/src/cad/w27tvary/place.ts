/**
 * TV27-03 „Umístit k“: hotové těleso se posadí na jiné těleso – plocha k ploše, osa k ose (díra, čep, kruhová hrana). Prvek
 * v historii, takže po změně rozměru se při stavbě spočítá znovu. Poloha se počítá TOUTÉŽ matematikou jako vazby sestavy
 * (mates.ts `solveOne`, `residual`), odkazy jsou stejné jako u ostatních prvků (refs.ts, ref-resolve.ts). Bez druhého řešiče.
 */
import { kinCtx, residual, solveOne, worldGeo, type FaceGeo } from "../mates";
import { kinResidual, placementOf, poseOf, solvePoses } from "../mates-kin";
import { tr } from "../i18n";
import type { Geo, Ref } from "../refs";
import type { Mate, Placement, Vec3 } from "../types";

/** jedna dvojice: `a` na posouvaném tělese, `b` na druhém; `offset` = mezera mezi plochami, u osy posun po ose */
export type PlacePair = { a: Ref | null; b: Ref | null; offset?: number; flip?: boolean };
export type PlaceData = { body: string; pairs: PlacePair[]; turn?: number };

/** co odkaz nabízí: rovinu, osu, nebo obojí (kruhová hrana = osa i rovina kružnice – dosedne jedním párem) */
export type PlaceGeo = { plane?: FaceGeo; axis?: FaceGeo; label: "plocha" | "osa" | "kružnice" };

export function placeGeoOf(g: Geo, ref: Ref): PlaceGeo {
  const planar = g.kindLabel === tr("rovinná plocha") || g.kindLabel === tr("pomocná rovina") || ref.kind === "csys" || ref.kind === "datum";
  if (ref.kind === "edge" && g.plane && g.radius !== undefined) {
    const geo = { origin: g.plane.origin, normal: g.plane.normal };
    return { plane: { kind: "plane", ...geo }, axis: { kind: "cylinder", ...geo, radius: g.radius }, label: "kružnice" };
  }
  if (ref.kind === "face" && planar && g.plane) return { plane: { kind: "plane", origin: g.plane.origin, normal: g.plane.normal }, label: "plocha" };
  if ((ref.kind === "csys" || ref.kind === "datum") && g.plane) return { plane: { kind: "plane", origin: g.plane.origin, normal: g.plane.normal }, label: "plocha" };
  if (g.point && g.dir && ((ref.kind === "face" && g.radius !== undefined) || ref.kind === "edge" || ref.kind === "datumAxis" || (ref.kind === "face" && g.kindLabel === tr("kuželová plocha")))) return { axis: { kind: "cylinder", origin: g.point, normal: g.dir, radius: g.radius }, label: "osa" };
  throw new Error(tr("Umístit k: tohle nemá ani rovinu, ani osu – klikněte na rovnou plochu, válcovou plochu (díra, čep), rovnou hranu nebo kružnici."));
}

const mate = (type: Mate["type"], flip?: boolean, value?: number): Mate => ({ id: "umistit", type, a: { compId: "a", face: 0 }, b: { compId: "b", face: 0 }, ...(flip ? { flip } : {}), ...(value !== undefined ? { value } : {}) }) as unknown as Mate;

/** `seat` = kružnice na kružnici: smysl roviny se bere podle toho, jak už leží osy */
type Rule = { m: Mate; a: FaceGeo; b: FaceGeo; no: number; seat?: boolean };
/** dvojice → vazby; plocha s osou dohromady nejde */
export function placeRules(pairs: { a: PlaceGeo; b: PlaceGeo; offset?: number; flip?: boolean }[]): Rule[] {
  return pairs.flatMap((p, i): Rule[] => {
    const both = p.a.label === "kružnice" && p.b.label === "kružnice";
    const no = i + 1;
    if (p.a.axis && p.b.axis && (both || !(p.a.plane && p.b.plane))) {
      const axis: Rule = { m: mate("concentric", p.flip), a: p.a.axis, b: p.b.axis, no };
      // kružnice na kružnici: osy i roviny – díl rovnou dosedne (jako vazba „vložit“)
      return both ? [axis, { m: mate("distance", undefined, p.offset ?? 0), a: p.a.plane!, b: p.b.plane!, no, seat: true }] : [axis];
    }
    if (p.a.plane && p.b.plane) return [{ m: mate("distance", p.flip, p.offset ?? 0), a: p.a.plane, b: p.b.plane, no }];
    throw new Error(tr("Umístit k, dvojice {0}: na jednom tělese je plocha a na druhém osa. Vyberte plochu k ploše, nebo osu k ose.", no));
  });
}
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** poloha posouvaného tělesa (výchozí = kde právě je); druhá dvojice odporuje první → chyba s číslem dvojice */
export function solvePlace(rules: Rule[], o: { shift?: number } = {}): Placement {
  let p: Placement = { position: [0, 0, 0], rotation: [0, 0, 0] };
  const at = (r: Rule): Mate => (r.seat ? { ...r.m, flip: dot(worldGeo(p, r.a).normal, r.b.normal) >= 0 } : r.m);
  const left = (r: Rule) => residual(at(r), worldGeo(p, r.a), r.b);
  const done = () => rules.every((r) => left(r) < 1e-5);
  // „obráceně“ u osy = otočit vůči nejbližšímu smyslu, tedy jen v prvním průchodu
  for (let k = 0; k < 6 && (!k || !done()); k++) for (const r of rules) p = solveOne(k && r.m.type === "concentric" ? { ...r.m, flip: false } : at(r), p, r.a, r.b);
  if (!done() && rules.length > 1) {
    // víc dvojic najednou (dvě díry na dva kolíky): společný řešič vazeb sestavy, posouvané a pevné těleso jako dva díly
    const geo = (q: Mate["a"]) => (q.compId === "a" ? rules[q.face].a : rules[q.face].b);
    const mates = rules.map((r, i): Mate => ({ ...at(r), ...(r.m.type === "concentric" ? { flip: false } : {}), id: `u${i}`, a: { compId: "a", face: i }, b: { compId: "b", face: i } }));
    const poses = new Map([["a", poseOf(p)], ["b", poseOf({ position: [0, 0, 0], rotation: [0, 0, 0] })]]);
    const ctx = kinCtx(poses, geo);
    solvePoses(poses, [{ id: "a", pivot: worldGeo(p, rules[0].a).origin }], () => mates.flatMap((m) => kinResidual(m, ctx) ?? []), { maxIter: 80 });
    p = placementOf(poses.get("a")!);
  }
  // vazby sestavy zaokrouhlují polohu na 1e-6 mm; styk ploch pro sloučení a odečtení potřebuje víc – dorovná se zbytek posunu
  for (const r of rules) {
    const w = worldGeo(p, r.a);
    const d = [0, 1, 2].map((i) => r.b.origin[i] - w.origin[i]) as Vec3;
    const k = dot(d, r.b.normal);
    const fix = r.m.type === "concentric" ? d.map((v, i) => v - r.b.normal[i] * k) : r.b.normal.map((v) => v * (k + (r.m.value ?? 0)));
    if (Math.hypot(...fix) < 1e-4) p = { ...p, position: p.position.map((v, i) => v + fix[i]) as Vec3 };
  }
  const bad = rules.find((r) => left(r) > 1e-3);
  if (bad)
    throw new Error(
      rules.length > 1
        ? tr("Umístit k: dvojice {0} odporuje té předchozí – obě najednou splnit nejde. Dvojici {0} smažte, nebo vyberte jinou plochu či osu.", Math.max(2, bad.no))
        : tr("Umístit k: tuhle dvojici splnit nejde – vyberte jinou plochu nebo osu."),
    );
  // posun po ose první osové dvojice
  const lead = rules.find((r) => r.m.type === "concentric") ?? rules[0];
  const n = lead.b.normal;
  if (o.shift) p = { ...p, position: [0, 1, 2].map((i) => p.position[i] + n[i] * o.shift!) as Vec3 };
  return p;
}

/** osa, kolem které se těleso natáčí */
export const turnAxis = (rules: Rule[]): { origin: Vec3; dir: Vec3 } => {
  const lead = rules.find((r) => r.m.type === "concentric") ?? rules[0];
  return { origin: lead.b.origin, dir: lead.b.normal };
};
