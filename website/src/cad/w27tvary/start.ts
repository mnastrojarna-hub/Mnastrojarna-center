/**
 * MG27-09: výchozí poloha základního tvaru přidaného z okna.
 *
 * Dřív se druhý tvar nabídl v počátku, tedy uvnitř prvního – se stejnými rozměry těleso vůbec nezměnil. Teď:
 *  - Přidat / Nové těleso: tvar stojí na vrchu dílu, uprostřed (koule a prstenec mají na vrchu střed);
 *  - Odebrat / Průnik: tvar je do vrchu dílu zapuštěný do poloviny výšky, takže je hned co odebrat.
 * Dokud uživatel polohu sám nezmění, přepnutí operace tvar přesadí. Textové příkazy se nemění (poloha se tam zapisuje).
 */
import type { Feature, Vec3 } from "../types";

type Box = readonly [Vec3, Vec3];
type Data = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const mm = (v: number) => Math.round(v * 1000) / 1000 || 0;

const PRIMS = new Set(["box", "cylinder", "sphere", "cone", "tube", "prim.prism", "prim.pyramid", "prim.wedge", "prim.torus"]);
const kindOf = (f: Feature) => (f.type === "ext" ? f.ext : f.type);
export const isShape = (f: Feature) => PRIMS.has(kindOf(f));
export const shapePos = (f: Feature): Vec3 | null => (!isShape(f) ? null : f.type === "ext" ? ((f.data?.at as Vec3) ?? [0, 0, 0]) : (f as Extract<Feature, { type: "box" }>).position);
const modeOf = (f: Feature) => String(f.type === "ext" ? f.data?.mode : (f as Extract<Feature, { type: "box" }>).mode);
const moved = (f: Feature, at: Vec3): Feature => (f.type === "ext" ? { ...f, data: { ...f.data, at } } : ({ ...f, position: at } as Feature));

/** výška tvaru nad jeho počátkem a posun počátku ze středu půdorysu (svislá osa) */
function sizeOf(f: Feature): { h: number; dx: number; dy: number; mid: boolean } {
  const d = (f.type === "ext" ? (f.data ?? {}) : f) as Data;
  const kind = kindOf(f);
  if (kind === "sphere" || kind === "prim.torus") return { h: 0, dx: 0, dy: 0, mid: true };
  if (kind === "box") {
    const s = d.size as Vec3;
    return d.centered ? { h: num(s[2]), dx: 0, dy: 0, mid: true } : { h: num(s[2]), dx: num(s[0]) / 2, dy: num(s[1]) / 2, mid: false };
  }
  if (kind === "prim.wedge") return { h: num(d.z), dx: num(d.x) / 2, dy: num(d.y) / 2, mid: false };
  return { h: num(d.height), dx: 0, dy: 0, mid: false };
}

/** poloha tvaru na vrchu obálky dílu; bez tělesa nebo u jiného prvku null */
export function startPos(f: Feature, box: Box | null | undefined): Vec3 | null {
  if (!isShape(f) || !box || ![...box[0], ...box[1]].every(Number.isFinite) || !(box[1][2] > box[0][2])) return null;
  const { h, dx, dy, mid } = sizeOf(f);
  const cut = modeOf(f) === "cut" || modeOf(f) === "intersect";
  const z = box[1][2] + (mid ? (cut ? 0 : h / 2) : cut ? -Math.min(h, box[1][2] - box[0][2]) / 2 : 0);
  return [mm((box[0][0] + box[1][0]) / 2 - dx), mm((box[0][1] + box[1][1]) / 2 - dy), mm(z)];
}

export type ShapeStart = { id: string; box: Box; at: Vec3 };
/** nový tvar na výchozím místě + záznam, podle kterého se při přepnutí operace přesadí */
export function startShape(f: Feature, box: Box | null | undefined): { f: Feature; start: ShapeStart | null } {
  const at = startPos(f, box);
  return at && box ? { f: moved(f, at), start: { id: f.id, box, at } } : { f, start: null };
}

/** po přepnutí operace: tvar, kterým uživatel ještě nehnul, se přesadí (Přidat = na vrch, Odebrat = zapustit) */
export function followMode(before: Feature, after: Feature, start: ShapeStart | null): Feature {
  if (!start || start.id !== after.id || !isShape(after) || modeOf(before) === modeOf(after)) return after;
  const [a, b] = [shapePos(before), shapePos(after)];
  // stejná poloha = uživatel ji nezměnil; výchozí místo před přepnutím platí pro rozměry, se kterými tvar vznikl i pro dnešní
  const own = a && b && a.every((v, i) => v === b[i]) && [start.at, startPos(before, start.box), startPos({ ...before, ...(before.type === "ext" ? { data: { ...before.data, mode: "add" } } : { mode: "add" }) } as Feature, start.box)].some((s) => s && s.every((v, i) => Math.abs(v - a[i]) < 1e-6));
  const at = own ? startPos(after, start.box) : null;
  return at ? moved(after, at) : after;
}
