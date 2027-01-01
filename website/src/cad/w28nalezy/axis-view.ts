/** Vlna 28 (MT28-15): oblouk nebo díra, kterou na listu není kde okótovat – který pohled nebo řez přidat. */
import { isMissing, type DimReq } from "../dim-complete";
import type { DrawingOptions, PlacedView, ViewKey } from "../drawing";
import type { CutSectionOpt } from "../drawing-views";
import { nextViewLetter } from "../drawing-views-agent";
import type { ViewPlan } from "../w26vykres/plan";
import type { Vec2, Vec3 } from "../types";

const PAIRS: [ViewKey, ViewKey][] = [["front", "back"], ["top", "bottom"], ["left", "right"]];
const PRE = "w28-osa";
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
type Try = { plan: ViewPlan; cuts?: CutSectionOpt[] };

/**
 * Co vyzkoušet pro chybějící kruhové prvky, od nejúspornějšího:
 *  1. řez kreslený místo pohledu ukazuje jen část dílu za rovinou (kyvka: díra napínáku leží před ní) → pohled celý a řez zvlášť,
 *  2. chybějící pohled ve směru osy,
 *  3. prvek uvnitř dutiny není vidět zvenku → řez kolmo na osu v polovině jeho délky.
 */
export function axisTries(items: readonly DimReq[], views: readonly PlacedView[], plan: ViewPlan, o: Partial<DrawingOptions>): Try[] {
  const keys = new Set<ViewKey>();
  const at: { dir: Vec3; t: number }[] = [];
  let whole = false;
  for (const q of items) {
    const c = isMissing(q) ? q.brepGeom?.cyls?.[0] : undefined;
    // stejné díry ve dvou stěnách (shora a zepředu) jsou jedna položka s více směry – pohled musí mít každý z nich
    const dirs = [...(q.holes?.dirs ?? []), ...[q.holes?.dir ?? c?.dir]].filter((d, i, l): d is Vec3 => !!d && l.findIndex((x) => !!x && Math.abs(dot(x, d)) > 0.999) === i);
    if (!isMissing(q)) continue;
    // šikmá díra mimo rovinu hlavního řezu: úhel osy je skutečně vidět jen v řezu rovinou, ve které osa leží
    if (q.ang?.kind === "axis") {
      const { dir, pts } = q.ang;
      const k = dir.findIndex((x) => Math.abs(x) < 1e-6);
      if (k >= 0 && dir.filter((x) => Math.abs(x) < 1e-6).length === 1) at.push({ dir: [0, 1, 2].map((i) => (i === k ? 1 : 0)) as Vec3, t: pts[0][k] });
    }
    for (const dir of dirs) {
      const seen = views.filter((v) => v.cam && Math.abs(dot(v.cam.d, dir)) > 0.999);
      if (plan.section && plan.sectionIn && seen.some((v) => v.key === plan.sectionIn)) whole = true;
      const pair = PAIRS.find((p) => seen.some((v) => p.includes(v.key as ViewKey))) ?? PAIRS.find((p) => !p.some((k) => plan.views.includes(k)));
      const add = pair?.find((k) => !plan.views.includes(k));
      if (add) keys.add(add);
      if (c && !c.ext && dir.some((x) => Math.abs(x) > 0.999)) at.push({ dir, t: (c.t0 + c.t1) / 2 });
    }
  }
  const out: Try[] = [];
  if (whole) out.push({ plan: { ...plan, sectionIn: undefined } });
  for (const k of [...keys].slice(0, 2)) out.push({ plan: { ...plan, views: [...plan.views, k] } });
  for (const a of at.slice(0, 2)) {
    const cut = cutAt(views, a.dir, a.t, nextViewLetter({ ...o, section: plan.section } as DrawingOptions));
    if (cut) out.push({ plan, cuts: [cut] });
  }
  return out;
}

/** přímý řez kolmo na hlavní osu `dir` ve vzdálenosti `t` v pohledu, kde osa leží v rovině papíru */
export function cutAt(views: readonly PlacedView[], dir: Vec3, t: number, label: string): CutSectionOpt | null {
  const k = dir.findIndex((x) => Math.abs(x) > 0.999);
  const at = t * Math.sign(dir[k]);
  // klec v podélném řezu: jediný pohled z boku je sám řezem – příčný řez se do něj zakreslí taky, jinak okna nemá kde být vidět
  const side = (["front", "top", "left", "right"] as const).map((key) => views.find((x) => x.key === key)).filter((x) => x?.cam && !x.brk?.length && Math.abs(x.cam.d[k]) < 1e-6);
  const v = side.find((x) => !x!.sec) ?? side[0];
  if (!v?.cam) return null;
  const { d, x } = v.cam;
  const up: Vec3 = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]];
  const pts: Vec2[] = Math.abs(x[k]) > 0.999 ? [[at * x[k], v.y0], [at * x[k], v.y0 + v.h]] : [[v.x0, -at * up[k]], [v.x0 + v.w, -at * up[k]]];
  return { id: `${PRE}${label}`, label, parent: v.key, kind: "stepped", pts };
}
/** řezy, které přidal předchozí `výkres auto`, se volí znovu */
export const ownCuts = (l: readonly CutSectionOpt[] | undefined): CutSectionOpt[] | undefined => l?.filter((c) => !c.id.startsWith(PRE));
