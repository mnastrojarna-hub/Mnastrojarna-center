/**
 * Vlna 26 (V26-04): které pohledy strojařský list potřebuje – čistá úvaha nad výtahem tělesa (PartGeom), bez výpočtu listu.
 *
 * * Rotační díl: hlavní pohled osou vodorovně (poloha při soustružení); dutý se kreslí rovnou v řezu, plný bez řezu (plný
 *   hřídel se podélně neřeže). Pohled ve směru osy jen u prvků mimo osu (roztečné díry, plošky, ozubení).
 * * Hranolový díl: nárys + pohled ve směru děr, druhý z nich v řezu dírou se zahloubením, závitem nebo dutinou – řez místo
 *   skrytých hran. Dlouhý díl leží na listu podélně (AU26-12). Třetí pohled jen, když kótám dva nestačí (auto.ts).
 */
import { sectionAt } from "../drawing-section";
import { camOf, type DrawingOptions, type ViewKey, type ViewRotation } from "../drawing";
import { gearAxis, turnedAxis } from "../drawing-dims";
import { wholeBall, type GCyl, type PartGeom } from "../drawing-dims-geom";
import type { PlaneName, Vec3 } from "../types";

export type ViewPlan = { views: ViewKey[]; rotation: ViewRotation; section: DrawingOptions["section"]; sectionIn?: ViewKey };
export type PartKind = "turned" | "prismatic" | "assembly";
export type Plans = { kind: PartKind; /** od nejúspornějšího */ list: ViewPlan[]; /** hlavní rozměr dílu [mm] */ size: number };

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const axisOf = (v: Vec3): 0 | 1 | 2 | null => {
  const k = [0, 1, 2].find((i) => Math.abs(v[i]) > 0.9999);
  return k === undefined ? null : (k as 0 | 1 | 2);
};
const dist = (a: { dir: Vec3; p: Vec3 }, q: Vec3) => {
  const d: Vec3 = [q[0] - a.p[0], q[1] - a.p[1], q[2] - a.p[2]];
  const t = dot(d, a.dir);
  return Math.hypot(d[0] - t * a.dir[0], d[1] - t * a.dir[1], d[2] - t * a.dir[2]);
};
const coaxial = (a: { dir: Vec3; p: Vec3 }, b: { dir: Vec3; p: Vec3 }, tol: number) => Math.abs(dot(a.dir, b.dir)) > 0.9999 && dist(a, b.p) < tol;
/** plná válcová díra (ne zaoblení rohu kapsy) */
const isHole = (c: GCyl) => !c.ext && ((c as { sweep?: number }).sweep ?? 0) > 5.8;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
/** rovina řezu podle osy na ni kolmé */
const PLANE: PlaneName[] = ["YZ", "XZ", "XY"];

/** natočení hlavního pohledu, při kterém osa modelu `k` leží na listu vodorovně */
export const lying = (k: number): ViewRotation => (k === 2 ? 90 : k === 1 ? 1000 : 0);

/**
 * Ústí slepých děr a zahloubení rovnoběžných s osou modelu `k`: součet poloměrů děr otevřených ke kladnému (`up`) a zápornému
 * (`down`) konci osy; průchozí se nepočítají. Ústí i do osazení pod vrchem dílu: rovina s normálou ven z díry (dno má dovnitř).
 */
function blindMouths(g: PartGeom, holes: readonly GCyl[], k: 0 | 1 | 2, tol: number): { up: number; down: number } {
  const r = { up: 0, down: 0 };
  for (const c of holes) {
    const [lo, hi] = [Math.min(c.t0, c.t1), Math.max(c.t0, c.t1)];
    const face = (at: number, s: number) => g.planes.some((p) => p.n[k] * s > 0.9999 && Math.abs(p.c[k] - at) < tol);
    // sražené ústí (1×45° u závitu): válec končí pod čelem, k čelu vede kužel – bez něj se díra nebrala a pohled mířil na druhou stranu
    const beyond = (at: number): number => {
      const q = g.cones.find((x) => !x.ext && coaxial(c, x, tol) && Math.min(Math.abs(Math.min(x.t0, x.t1) - at), Math.abs(Math.max(x.t0, x.t1) - at)) < tol);
      return q ? (Math.abs(Math.min(q.t0, q.t1) - at) < tol ? Math.max(q.t0, q.t1) : Math.min(q.t0, q.t1)) : at;
    };
    const [up, dn] = [beyond(hi), beyond(lo)];
    const top = up > g.bbox[1][k] - tol || face(up, 1);
    const bot = dn < g.bbox[0][k] + tol || face(dn, -1);
    if (top !== bot) r[top ? "up" : "down"] += c.r;
  }
  return r;
}

/** plochy uvnitř obálky kolmé na osu `k` (dna kapes, osazení): plocha viditelná od kladného (`up`) a záporného (`down`) konce osy */
function recessFloors(g: PartGeom, k: 0 | 1 | 2, tol: number): { up: number; down: number } {
  const r = { up: 0, down: 0 };
  for (const p of g.planes) {
    if (Math.abs(p.n[k]) < 0.9999 || p.c[k] > g.bbox[1][k] - tol || p.c[k] < g.bbox[0][k] + tol) continue;
    r[p.n[k] > 0 ? "up" : "down"] += p.area;
  }
  return r;
}

const OPPOSITE: Partial<Record<ViewKey, ViewKey>> = { front: "back", back: "front", top: "bottom", bottom: "top", left: "right", right: "left" };

/** `tips` = poloměry hlavových kružnic ozubení dílu (dim-brep.ts featureNames().teeth) */
export function planViews(g: PartGeom, tips: readonly number[] = []): Plans {
  const ext = [0, 1, 2].map((i) => g.bbox[1][i] - g.bbox[0][i]);
  const size = Math.max(...ext);
  const tol = 1e-4 * size + 1e-3;
  /** osa modelu ve směru pohledu `key` */
  const look = (key: ViewKey, rot: ViewRotation) => axisOf(camOf(key, rot).d) ?? 1;
  if (wholeBall(g)) return { kind: "turned", size, list: [{ views: ["front"], rotation: 0, section: null }] };
  const t = turnedAxis(g) ?? gearAxis(g, tips);
  if (t) {
    const k = axisOf(t.ax.dir)!;
    const on = (x: { dir: Vec3; p: Vec3 }) => coaxial(t.ax, x, tol);
    const hollow = g.cyls.some((c) => !c.ext && on(c)) || g.cones.some((c) => !c.ext && on(c) && c.t1 - c.t0 > 0.05 * size);
    // prvky mimo osu: díry a válce s jinou osou, roviny nekolmé na osu (plošky, drážky, boky zubů)
    const holes = g.cyls.filter((c) => !c.ext && !on(c));
    const offAxis = g.cyls.some((c) => !on(c)) || g.planes.some((p) => Math.abs(Math.abs(dot(p.n, t.ax.dir)) - 1) > 1e-3) || (g.others?.length ?? 0) > 0;
    const rotation = lying(k);
    const n = look("front", rotation); // rovina řezu osou dílu = rovina hlavního pohledu
    const cutHoles = holes.some((c) => Math.abs(dot(c.dir, t.ax.dir)) > 0.9999 || Math.abs(c.dir[n]) < 1e-3);
    const section = hollow || cutHoles ? sectionAt(PLANE[n], r3(t.ax.p[n])) : null;
    const base = { rotation, section, ...(section ? { sectionIn: "front" as const } : {}) };
    // pohled ve směru osy; druhý podélný pohled (drážka pera, příčná díra) kolmo na hlavní
    // slepé díry na roztečné kružnici musí být vidět: ústí na odvrácené straně → pohled zprava; z obou stran → oba (disk se
    // zavrtanými děrami zprava jinak dostal místo Ø roztečné kružnice výšku každé díry zvlášť)
    const mouths = blindMouths(g, holes.filter((c) => isHole(c) && Math.abs(dot(c.dir, t.ax.dir)) > 0.9999), k, tol);
    const eye = Math.sign(camOf("left", rotation).d[k]);
    const [seen, away] = eye > 0 ? [mouths.up, mouths.down] : [mouths.down, mouths.up];
    const end: ViewKey = away > seen ? "right" : "left";
    const both: ViewKey[][] = away > 0 && seen > 0 ? [["front", "left", "right"]] : [];
    const sets: ViewKey[][] = offAxis ? [["front", end], ...both, ["front", "top"], ["front", end, "top"]] : [["front"], ["front", "left"]];
    // vlna 26 (V26-07): šikmá díra v rovině kolmé k hlavnímu pohledu je vidět v půdorysu – řez její osou vede tam
    const m = look("top", rotation);
    const tilted = section ? [] : holes.filter((c) => (c.sweep ?? 0) > 4 && axisOf(c.dir) === null && Math.abs(c.dir[m]) < 1e-3 && Math.abs(c.p[m] - t.ax.p[m]) < tol);
    if (tilted.length) {
      const inTop = { rotation, section: sectionAt(PLANE[m], r3(t.ax.p[m])), sectionIn: "top" as const };
      return { kind: "turned", size, list: [{ views: ["front", "top"], ...inTop }, { views: ["front", "left", "top"], ...inTop }] };
    }
    // KT28-10: příčné vrtání se zápichy (píst s okem pro čep) míří k hlavnímu pohledu a ten ho ukáže jen shora – není-li sada
    // výš úplná, zkusí se řez osou dílu i vrtání v půdorysu
    const across = holes.some((c) => Math.abs(c.dir[n]) > 0.9999 && Math.abs(c.p[m] - t.ax.p[m]) < tol);
    const inTop = across ? [{ views: ["front", "top"] as ViewKey[], rotation, section: sectionAt(PLANE[m], r3(t.ax.p[m])), sectionIn: "top" as const }] : [];
    return { kind: "turned", size, list: [...sets.map((views) => ({ views, ...base })), ...inTop] };
  }
  const holes = g.cyls.filter((c) => isHole(c) && axisOf(c.dir) !== null);
  const dirCount = [0, 1, 2].map((k) => holes.filter((c) => axisOf(c.dir) === k).length);
  // hlavní směr děr; při shodě (i bez děr) nejmenší rozměr – pohled na největší plochu dílu nese obrys
  const thin = ext.indexOf(Math.min(...ext));
  const top = Math.max(...dirCount);
  const main = (top && dirCount[2] === top ? 2 : top ? dirCount.indexOf(top) : thin) as 0 | 1 | 2;
  // dlouhý díl podélně na list
  const long = ext.indexOf(size);
  const rotation: ViewRotation = [0, 1, 2].every((i) => i === long || size >= 1.4 * ext[i]) ? lying(long) : 0;
  const keys: ViewKey[] = ["front", "top", "left"];
  const near = keys.find((q) => look(q, rotation) === main)!;
  // slepé díry a zahloubení musí být vidět: ústí na odvrácené straně → opačný pohled (zprava, zespodu)
  const eye = Math.sign(camOf(near, rotation).d[main]);
  const mouths = blindMouths(g, holes.filter((c) => axisOf(c.dir) === main), main, tol);
  // kapsa zespodu desky (dno hledí dolů) není v pohledu shora vidět, kóty by v něm končily v prázdnu – bez slepých děr rozhodnou dna
  const floors = recessFloors(g, main, tol);
  const opens = mouths.up - mouths.down || (floors.up > 0 !== floors.down > 0 ? floors.up - floors.down : 0);
  const along: ViewKey = opens * eye < 0 ? ({ front: "front", top: "bottom", left: "right" } as Record<string, ViewKey>)[near] : near;
  // LT28-19: dlouhá dutina napříč dírám (vahadlo, trubka s náboji) – krátký řez z boku by z ní ukázal jen kolečko, její délku
  // a tloušťku stěny ukáže řez podél ní; leží-li v jeho rovině i osy děr, ukáže je všechny
  const cross: ViewKey = along === "front" ? "top" : "front";
  const deep = holes.find((c) => {
    const k = axisOf(c.dir);
    return k !== null && k !== main && k === long && Math.abs(c.t1 - c.t0) > 0.2 * size && k !== look(cross, rotation);
  });
  const second: ViewKey = along === "front" ? (deep ? "top" : "left") : "front";
  let section: DrawingOptions["section"] = null;
  const group = holes.filter((c) => axisOf(c.dir) === main);
  if (group.length) {
    // rovina rovnoběžná s osou děr v pohledu `second`: řada, která ukáže nejvíc – zahloubení, závit (dva poloměry na ose), dno
    const across = look(second, rotation);
    const rows = new Map<number, number>();
    for (const c of group) {
      const same = group.filter((q) => coaxial(c, q, tol));
      const radii = new Set(same.map((q) => Math.round(q.r * 100)));
      const s = Math.min(...same.map((q) => Math.min(q.t0, q.t1)));
      const e = Math.max(...same.map((q) => Math.max(q.t0, q.t1)));
      const blind = s > g.bbox[0][main] + tol || e < g.bbox[1][main] - tol;
      const q = r3(c.p[across]);
      rows.set(q, (rows.get(q) ?? 0) + 1 + (radii.size > 1 ? 4 : 0) + (blind ? 3 : 0) + c.r / size);
    }
    if (deep) rows.set(r3(deep.p[across]), (rows.get(r3(deep.p[across])) ?? 0) + 10);
    const best = [...rows].sort((a, b) => b[1] - a[1])[0];
    if (best) section = sectionAt(PLANE[across], best[0]);
  }
  // Q26-01: díl jen se šikmou dírou – řez rovinou její osy (jinak na listu není osa, od které se úhel kótuje)
  let secIn: ViewKey = second;
  if (!section) {
    const skew = g.cyls.filter((c) => isHole(c) && axisOf(c.dir) === null).sort((a, b) => b.r - a.r);
    for (const c of skew) {
      const host = [second, along].find((q) => Math.abs(c.dir[look(q, rotation)]) < 1e-3);
      if (!host) continue;
      section = sectionAt(PLANE[look(host, rotation)], r3(c.p[look(host, rotation)]));
      secIn = host;
      break;
    }
  }
  const plan = (views: ViewKey[]): ViewPlan => ({ views, rotation, section: section && views.includes(secIn) ? section : null, ...(section && views.includes(secIn) ? { sectionIn: secIn } : {}) });
  const third = keys.find((q) => q !== along && q !== second)!;
  return { kind: "prismatic", size, list: [plan([second, along]), plan([second, third]), plan([second, along, third]),
    // slepé díry z obou protilehlých čel (závity v čelech nábojů vahadla): popis v jednom pohledu platí jen pro jeho stranu,
    // druhé čelo ukáže protější pohled – řez podél dílu přitom zůstane
    ...((mouths.up > 0 && mouths.down > 0) || (floors.up > 0 && floors.down > 0) ? [plan([second, along, OPPOSITE[along]!])] : []),
    // MO28-33: díry ve stěně na zadní straně (skříň) přední pohled neukáže – poslední možnost je pohled zezadu
    ...(near === "front" && holes.some((c) => axisOf(c.dir) === main && (eye > 0 ? Math.max(c.t0, c.t1) < g.bbox[1][main] - tol : Math.min(c.t0, c.t1) > g.bbox[0][main] + tol)) ? [plan([second, third, "back"]), plan([second, along, third, "back"])] : [])] };
}

/**
 * Sestava: nárys v řezu středem (je vidět, jak díly do sebe zapadají) a půdorys; sestava se neotáčí – kreslí se v pracovní
 * poloze. Stojí-li plochá sestava (příčka, panel, dveře) hranou k nárysu, místo půdorysu se kreslí bokorys – jinak by její
 * největší plocha byla jen ve 3D náhledu (MG27-12). `views` = přední a horní pohled spočítaného listu (z nich obálka sestavy).
 */
export function planAssembly(views: readonly { key: string; x0: number; y0: number; w: number; h: number }[]): Plans {
  const f = views.find((v) => v.key === "front");
  const t = views.find((v) => v.key === "top");
  const size = Math.max(f?.w ?? 0, f?.h ?? 0, t?.h ?? 0);
  const section = t ? sectionAt("XZ", r3(-(t.y0 + t.h / 2))) : null;
  const thin = !!f && !!t && t.h >= 2 * f.w && f.h >= 2 * f.w;
  const views2: ViewKey[] = thin ? ["front", "left"] : ["front", "top"];
  const cut: ViewPlan = { views: views2, rotation: 0, section, ...(section ? { sectionIn: "front" as const } : {}) };
  return { kind: "assembly", size, list: [cut, { views: views2, rotation: 0, section: null }] };
}

/** sady pohledů s řezem středem dílu v jednom z nich – pro díl, jehož vnitřní plochy žádný pohled zvenku neukáže */
export function cavitySections(g: PartGeom, list: readonly ViewPlan[]): ViewPlan[] {
  const out: ViewPlan[] = [];
  for (const p of list.slice(0, 2)) for (const key of p.views) {
    const k = axisOf(camOf(key, p.rotation).d);
    if (k === null || p.section) continue;
    // jen osa, podél níž dutina někde končí: dna proti sobě uvnitř obálky
    const f = recessFloors(g, k, 1e-3 * (g.bbox[1][k] - g.bbox[0][k]) + 1e-3);
    if (f.up > 0 && f.down > 0) out.push({ ...p, section: sectionAt(PLANE[k], r3((g.bbox[0][k] + g.bbox[1][k]) / 2)), sectionIn: key });
  }
  return out;
}

/** rovina řezu kolmá na šikmou plochu uvnitř dílu, kterou žádný pohled zvenku neukáže (KT28-10) – řez nahradí pohled ve směru osy */
export function innerSection(ang: { p: Vec3; n: Vec3 }, plan: ViewPlan): ViewPlan | null {
  const k = ang.n.findIndex((x) => Math.abs(x) < 1e-6);
  if (k < 0 || plan.section) return null;
  const key = plan.views.find((v) => axisOf(camOf(v, plan.rotation).d) === k);
  return key ? { ...plan, section: sectionAt((["YZ", "XZ", "XY"] as const)[k], Math.round(ang.p[k] * 1000) / 1000), sectionIn: key } : null;
}
