/**
 * LT28-07 – popis draku: trup z řezů, nosné plochy po úsecích, kormidla a klapky s osou, gondoly, podvozek a zadané hmoty.
 * Z téhož popisu se staví model (solids.ts) i počítají součinitele (vlm.ts). Délky mm, hmotnosti kg, úhly stupně.
 *
 * Osy: X dozadu od přídě, Y doprava (po směru letu), Z nahoru; počátek na přídi ve výšce osy trupu.
 */
import { tr } from "../i18n";
import type { Detail } from "./frame-body";
import type { CadDoc } from "../types";
import { at, cosSpace, naca4, type Foil } from "./foil";

export type V3 = [number, number, number];
export type V2 = [number, number];
export type SurfKind = "wing" | "htail" | "vtail";
/** úsek od předchozího řezu: délka po rozpětí, tětiva na konci, šíp náběžné hrany, vzepětí, kroucení na konci (+ = náběžná hrana nahoru) */
export type Seg = { len: number; chord: number; sweep: number; dihedral: number; twist: number; foil: string };
/**
 * Nosná kostra plochy: přední a zadní nosník v % hloubky, stojina, pásnice u kořene a na konci (šířka × tloušťka, kolmo k nosníku),
 * žebra po rozteči. Podélníky se do modelu nekreslí, jen se s nimi počítá (rozteč a plocha jednoho).
 */
export type Box = { front: number; rear: number; web: number; cap: [number, number]; tip: [number, number]; rib: { pitch: number; t: number }; str?: { pitch: number; A: number } };
export type Surf = { box?: Box; kind: SurfKind; at: V3; chord: number; foil: string; twist: number; skin: number; segs: Seg[] };
export type CtrlKind = "flap" | "aileron" | "elevator" | "rudder";
/** od–do v procentech délky plochy, hloubka v procentech tětivy, výchylka + = odtoková hrana dolů (směrovka doleva) */
export type Ctrl = { id: string; kind: CtrlKind; on: SurfKind; from: number; to: number; depth: number; defl: number; min: number; max: number; /** stěna; 0 = poloviční proti ploše, na které je */ skin: number };
export type Ring = { x: number; w: number; h: number; z: number };
/** `shape` = trup zadaný rozměry (jinak vlastní řezy) */
export type Body = { rings: Ring[]; skin: number; shape?: { len: number; w: number; h: number; nose: number; tail: number } };
/** změřená sestava motoru: obrys shora (poloměr po délce od začátku gondoly) a posun začátku vůči počátku sestavy */
export type RealEngine = { doc: CadDoc; x0: number; len: number; d: number; kg: number; n: number; top: [x: number, r: number][] };
/** `asm` = místo gondoly a náhradního motoru se vloží otevřená sestava toho jména; rozměry a hmotnost se z ní změří (`real`) */
export type Pod = { id: string; at: V3; d: number; len: number; skin: number; engine: number; asm?: string; real?: RealEngine };
export type Gear = { id: string; at: V3; n: number; d: number; w: number; wheelKg: number; leg: number; up: boolean; legKg: number };
export type Mass = { id: string; kg: number; at: V3; pair: boolean };
export type Craft = { name: string; foils: Record<string, Foil>; body?: Body; surfs: Surf[]; ctrls: Ctrl[]; pods: Pod[]; gears: Gear[]; masses: Mass[]; material: string; text: string; /** motory z oběhu: zadání jako za `stroj motor` a návrhový průtok kg/s */ engines?: { text: string; flow: number }; /** nakreslit hydrauliku a elektřinu */ systems?: boolean; /** nakreslit pilotní kabinu */ cabin?: boolean; /** konstrukce po skutečných dílech (frame-body.ts) místo jedné stěny */ detail?: Detail };

/** název části, jak se ukáže: části ukázky mají překlad, vlastní názvy zůstanou, jak jsou */
export const nameOf = (id: string): string => tr(id);

export const RAD = Math.PI / 180;
/** mezera mezi pohyblivou a pevnou částí a mezi díly, které na sebe navazují [mm] */
export const GAP = 20;
export const FIT = 4;

/** řez plochy: poloha po délce, náběžná hrana (pravá strana), tětiva, kroucení, profil */
export type Station = { s: number; le: V3; chord: number; twist: number; foil: Foil };

export function stations(c: Craft, f: Surf): Station[] {
  let le: V3 = [...f.at];
  const out: Station[] = [{ s: 0, le, chord: f.chord, twist: f.twist, foil: foilOf(c, f.foil) }];
  let s = 0;
  for (const g of f.segs) {
    s += g.len;
    const dx = g.len * Math.tan(g.sweep * RAD);
    const rise = g.len * Math.tan(g.dihedral * RAD);
    le = f.kind === "vtail" ? [le[0] + dx, le[1], le[2] + g.len] : [le[0] + dx, le[1] + g.len, le[2] + rise];
    out.push({ s, le, chord: g.chord, twist: f.twist + g.twist, foil: foilOf(c, g.foil) });
  }
  return out;
}

export function foilOf(c: Pick<Craft, "foils">, id: string): Foil {
  return (c.foils[id] ??= /^\d{4}$/.test(id) ? naca4(id) : missing(id));
}
const missing = (id: string): never => {
  throw new Error(tr("profil „{0}“ není zadaný; napiš třeba: profil {0} body 1 0 0,7 0,06 … nebo použij čtyři číslice 2412", id));
};

/** bod profilu v rovině řezu (x dozadu, n = směr tloušťky) po natočení kolem čtvrtiny tětivy */
function raw(st: Station, x: number, upper: boolean): V2 {
  const a = st.twist * RAD;
  const z = at(upper ? st.foil.up : st.foil.lo, x);
  const u = (x - 0.25) * Math.cos(a) + z * Math.sin(a);
  const w = -(x - 0.25) * Math.sin(a) + z * Math.cos(a);
  return [(u + 0.25) * st.chord, w * st.chord];
}

/** místo po délce plochy: mezi řezy je povrch přímkový, proto se prokládají odpovídající body */
export type Cut = { s: number; le: V3; chord: number; twist: number; p: (x: number, upper: boolean) => V2; a: Station; b: Station; t: number };
export function cutAt(sts: Station[], s: number, seg?: number): Cut {
  let i = seg ?? 0;
  if (seg === undefined) while (i < sts.length - 2 && s > sts[i + 1].s + 1e-6) i++;
  const [a, b] = [sts[i], sts[i + 1]];
  const t = (s - a.s) / (b.s - a.s);
  const mix = (p: number, q: number) => p + (q - p) * t;
  return {
    s, a, b, t,
    le: [0, 1, 2].map((k) => mix(a.le[k], b.le[k])) as V3,
    chord: mix(a.chord, b.chord),
    twist: mix(a.twist, b.twist),
    p: (x, upper) => {
      const p = raw(a, x, upper);
      const q = raw(b, x, upper);
      return [mix(p[0], q[0]), mix(p[1], q[1])];
    },
  };
}

export const spanOf = (f: Surf): number => f.segs.reduce((v, g) => v + g.len, 0);

/** tvarové údaje plochy; u křídla a vodorovné plochy za obě strany */
export function planform(c: Craft, f: Surf): { area: number; span: number; mac: number; macLe: V3; ar: number } {
  const st = stations(c, f);
  let area = 0;
  let cc = 0;
  const m: V3 = [0, 0, 0];
  for (let i = 1; i < st.length; i++) {
    const N = 40;
    const h = (st[i].s - st[i - 1].s) / N;
    for (let k = 0; k < N; k++) {
      const q = cutAt(st, st[i - 1].s + (k + 0.5) * h, i - 1);
      area += q.chord * h;
      cc += q.chord * q.chord * h;
      for (let j = 0; j < 3; j++) m[j] += q.le[j] * q.chord * h;
    }
  }
  const two = f.kind === "vtail" ? 1 : 2;
  const macLe = m.map((v) => v / area) as V3;
  const reach = f.kind === "vtail" ? spanOf(f) : f.at[1] + spanOf(f);
  // křídlo se do vztažné plochy počítá i skrz trup (kořenová tětiva až k ose)
  const inner = f.kind === "vtail" ? 0 : f.at[1] * f.chord;
  const A = (area + inner) * two;
  const span = reach * two;
  return { area: A, span, mac: (cc + inner * f.chord) / (area + inner), macLe: f.kind === "vtail" ? macLe : ([0, 1, 2].map((k) => (macLe[k] * area + [f.at[0], f.at[1] / 2, f.at[2]][k] * inner) / (area + inner)) as V3), ar: (span * span) / A };
}

/** obrys trupu v místě x */
export function ringAt(b: Body, x: number): Ring {
  const r = b.rings;
  if (x <= r[0].x) return r[0];
  let i = 1;
  while (i < r.length - 1 && r[i].x < x) i++;
  const [p, q] = [r[i - 1], r[i]];
  const t = Math.min(1, (x - p.x) / (q.x - p.x));
  return { x, w: p.w + (q.w - p.w) * t, h: p.h + (q.h - p.h) * t, z: p.z + (q.z - p.z) * t };
}

/** trup z délky a průměru: zaoblená příď (elipsoid), rovná střední část, záď zvednutá tak, aby hřbet zůstal rovný */
export function rings(len: number, w: number, h: number, nose: number, tail: number): Ring[] {
  const out: Ring[] = [];
  for (const s of [0.012, 0.05, 0.12, 0.22, 0.36, 0.53, 0.75, 1]) {
    const k = Math.sqrt(1 - (1 - s) ** 2);
    out.push({ x: s === 0.012 ? 0 : nose * s, w: w * k, h: h * k, z: -0.16 * h * (1 - s) ** 2 });
  }
  const t0 = len - tail;
  for (const s of [0, 0.15, 0.32, 0.5, 0.68, 0.85, 1]) {
    const k = 1 - 0.86 * s ** 1.7;
    out.push({ x: t0 + tail * s, w: w * k, h: h * k, z: (h / 2) * (1 - k) * 0.9 });
  }
  return out;
}
export { cosSpace };
