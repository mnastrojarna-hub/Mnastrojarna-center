/**
 * Vlna 28 (MT28-21): zesílení plochy se ověří hned. Jádro odsadí každou stěnu po její normále; na ostré hraně mezi stěnami se odsazené
 * stěny nepotkají a mezeru schová do tolerance hran – těleso projde i přesnou kontrolou, ale má špatný tvar a objem (ohyb 90°, tloušťka
 * 2,5 mm: −10 %) a vada vyjde najevo až u dalšího prvku nebo v souboru STEP. Stejně skončí plocha ohnutá víc, než je tloušťka.
 */
import * as r from "replicad";
import { cadLocale, tr } from "../i18n";
import { faceSurface, normalCurvature, surfD2, surfNormal } from "../surf-geom";
import { noteBug } from "../w28hlaseni/quiet";

type Oc = any;
const oc = () => r.getOC() as unknown as Oc;

const fmt = (v: number) => v.toLocaleString(cadLocale(), { useGrouping: false, maximumFractionDigits: 3 });

/** mezera v rozích, která ještě není vadou tvaru: 2 % tloušťky, nejmíň 0,02 mm */
export const gapLimit = (thickness: number) => Math.max(0.02, 0.02 * Math.abs(thickness));
/** body na stěně v každém směru pro hledání nejmenšího poloměru */
const N = 9;

/** největší tolerance hran a vrcholů [mm] */
export function edgeTolerance(s: r.AnyShape): number {
  const o = oc();
  const E = o.TopAbs_ShapeEnum;
  return Math.max(o.BRep_Tool.MaxTolerance(s.wrapped, E.TopAbs_EDGE) as number, o.BRep_Tool.MaxTolerance(s.wrapped, E.TopAbs_VERTEX) as number);
}

/** nejmenší poloměr ohnutí na straně, kam se tloušťka přidává [mm] (∞ = rovná nebo vypuklá plocha) */
export function innerRadius(faces: readonly r.Face[], thickness: number): number {
  let k = 0;
  for (const f of faces) {
    if (f.geomType === "PLANE") continue;
    const { surf, u0, u1, v0, v1, reversed } = faceSurface(f);
    const side = (reversed ? -1 : 1) * Math.sign(thickness);
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        // kraje stěny vynechat: mohou být degenerované (špička)
        const d = surfD2(surf, u0 + ((i + 0.5) / N) * (u1 - u0), v0 + ((j + 0.5) / N) * (v1 - v0));
        const n = surfNormal(d);
        const a = normalCurvature(d, d.du, n);
        const t: typeof n = [n[1] * d.du[2] - n[2] * d.du[1], n[2] * d.du[0] - n[0] * d.du[2], n[0] * d.du[1] - n[1] * d.du[0]];
        const b = normalCurvature(d, t, n);
        const m: typeof n = [d.du[0] / len(d.du) + t[0] / len(t), d.du[1] / len(d.du) + t[1] / len(t), d.du[2] / len(d.du) + t[2] / len(t)];
        const c = normalCurvature(d, m, n) - (a + b) / 2; // smíšený člen druhé formy
        const mid = ((a + b) / 2) * side;
        const top = mid + Math.hypot((a - b) / 2, c);
        if (Number.isFinite(top)) k = Math.max(k, top);
      }
    }
  }
  return k > 1e-9 ? 1 / k : Infinity;
}
const len = (v: readonly number[]) => Math.hypot(v[0], v[1], v[2]) || 1;

const advice = () => tr("Co udělat: postav vnější a vnitřní těleso ze dvou sad profilů (vnitřní posunuté o tloušťku) a vnitřní od vnějšího odečti, nebo ostrou hranu v profilech nahraď obloukem a zmenši tloušťku.");

/**
 * Vyhodí srozumitelnou chybu, když zesílené těleso neodpovídá ploše a tloušťce. `before` = tolerance hran plochy před zesílením (jádro
 * mezeru zapíše i do sdílených hran původní plochy).
 */
export function assertThickened(shell: r.AnyShape, before: number, faces: readonly r.Face[], solid: r.Shape3D, thickness: number): void {
  const t = Math.abs(thickness);
  const gap = edgeTolerance(solid) - before;
  if (gap > gapLimit(t)) throw new Error(`${tr("Plochu nelze zesílit na {0} mm: má ostrou hranu a odsazené stěny se na ní nepotkají (mezera {1} mm) – těleso by mělo špatný tvar.", fmt(t), fmt(gap))} ${advice()}`);
  let radius = Infinity;
  try {
    radius = innerRadius(faces, thickness);
  } catch (bug0) {
    noteBug(bug0, "thicken-check.radius");
  }
  if (radius < t * 0.999) throw new Error(`${tr("Plochu nelze zesílit na {0} mm: na straně tloušťky je ohnutá na poloměr {1} mm a stěna by protnula sama sebe.", fmt(t), fmt(radius))} ${advice()}`);
  const volume = r.measureVolume(solid);
  const flat = r.measureArea(shell as r.Shape3D) * t;
  if (!(volume > 0.2 * flat)) throw new Error(`${tr("Zesílení dalo vadné těleso (objem {0} mm³, plocha × tloušťka {1} mm³).", fmt(Math.round(volume)), fmt(Math.round(flat)))} ${advice()}`);
}
