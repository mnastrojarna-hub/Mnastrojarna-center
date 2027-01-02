/**
 * Vůle a spojitá kontrola kolizí v pohybové studii (vlna 22, bod 6 zprávy majitele – „Bez kolizí“ není kontrola provozní vůle).
 *
 * Dřív se kolize kontrolovaly jen v polohách kroků: nůž tloušťky 1 mm projel kolíkem Ø2 mezi kroky 5 mm od sebe a studie hlásila
 * „Kolize: žádné ve všech krocích“. Tento modul (čistý, jádro dodá `ClearanceEnv.clearance` – cad/clearance-kernel.ts) dělá pro
 * každý úsek mezi dvěma polohami:
 *
 *  1. **výběr dvojic**: komponenty nejvyšší úrovně se vzájemným pohybem v úseku, jejichž obálky dráhy (polohy na koncích a v půlce
 *     úseku, zvětšené o průhyb oblouku při natáčení) se mohou dotknout; sledované dvojice vůle (`MotionStudy.clearance.pairs`) vždy;
 *  2. **mez posunu** (konzervativní postup): bod B se vůči A posune nejvýš o δ = |Δ středu obálky B| · (oblouk / tětiva) + θ · r_B
 *     (přes polovinu úseku, je-li k dispozici); je-li δ < d(začátek) + d(konec), dvojice se v úseku dotknout nemůže a vzdálenost
 *     v úseku je nejméně (d₁ + d₂ − δ) / 2 – spojitě dokázáno bez dalších výpočtů;
 *  3. **čistý posuv** (stejné vzájemné natočení na koncích i v půlce, půlka na úsečce): jádro spočítá přesnou nejmenší vzdálenost od
 *     dráhy B (hranoly ploch) – průchod tenkého dílu mezi polohami se tím najde vždy;
 *  4. **jinak půlení**: mezipoloha z řešiče (kinematika; v dynamice zaznamenaný snímek), do hloubky `depth` a v rozpočtu poloh;
 *     co se nepotvrdí, je výslovně „nepotvrzeno“ (výsledek nikdy neříká „spojitě“, když to neplatí). Bez pevné meze ve studii
 *     (vlna 24, kolo 11 – RES10-XD-SPOJITE) se půlí **automaticky podle meze posunu**: úsek se dělí, dokud mez posunu bodů
 *     (z bodů obálky dílu – vrcholy sítí hrubé fáze, jinak rohy kvádrů) není menší než dolní mez vzdálenosti ze sítí, nejvýš
 *     do hloubky 20 a časového limitu; co se nestihne, je poctivě nepotvrzeno (⚠ clash.uncertain s důvodem);
 *  5. **kontakt mezi polohami**: první mezipoloha s průnikem se zkontroluje kolizemi (`collide` – třída a místo jako v krocích) a jde
 *     do `between` (⚠ v souhrnu „mezi kroky 17 a 18“).
 *
 * Sledovaná vůle: vzdálenost dvojice v každé poloze, zjemnění tam, kde by mezi polohami mohla být menší (rychlý pokles, přehození
 * stran), nejmenší hodnota s místem (body), krokem / polohou, časem a motory, polohy pod limitem.
 */
import type { SpinAxis, SpinRange } from "./w28pohyb/spin-proof";
import { SlideProofs, slideShift, slideSpan } from "./w27hlaseni31/slide";
import { addOpen, mergeResume, retryable, type OpenSeg } from "./w26pohyb/motion-open";
import { rotMatrix } from "./assembly";
import type { ClrDist, ClrLocal, ClrPose, ClrReq, ClrRes, ClrRevolve } from "./clearance-types";
import type { MotionClashes, MotionCollision, MotionResult, MotionStep } from "./motion";
import type { CadDoc, MotionClearance, MotionStudy, Placement, Vec3 } from "./types";

/* ───────────────────────── typy výsledku ───────────────────────── */

/** nejmenší vůle dvojice: vzdálenost, poloha (krok, u zjemnění zlomek kroku), čas, motory, nejbližší body ve světě, cesty listů */
export type ClearanceMin = {
  d: number;
  exact: boolean;
  /** poloha v krocích (17,5 = v půlce mezi kroky 17 a 18) */
  pos: number;
  t: number;
  motors: number[];
  p1?: Vec3;
  p2?: Vec3;
  aPath?: string[];
  bPath?: string[];
  /** minimum leží mezi dvěma kroky (zjemnění / dráha posuvu) */
  between?: [number, number];
  /** polohy komponent v mezipoloze minima (QA3-U144 – panel ji ukáže jako dočasný krok); jen u `between` s dohledanou polohou */
  place?: Record<string, Placement>;
  /** z dráhy posuvu (přesné minimum po přímé dráze) */
  sweep?: boolean;
  /** poloha minima na přímé dráze dohledána (`pos`, `t`, `motors` a body v té poloze – kolo 6); bez toho jen „mezi kroky“ */
  located?: true;
  /**
   * `pos` / `t` / `motors` jen lineárně interpolované podílem dráhy (řešič polohu nepotvrdil: bez řešiče, posuv nerovnoměrný
   * v čase – klika, vačka – a řešič čas nedohledal): vzdálenost a body jsou přesné, poloha v úseku přibližná („přibližně“)
   */
  approxAt?: true;
};
export type ClearancePair = {
  a: string;
  b: string;
  min: ClearanceMin | null;
  /** vzdálenost v krocích (index = krok; null = nepočítáno – dvojice se v kroku nepohnula / mimo dosah) */
  series: (number | null)[];
  /** nejbližší body v krocích (úsečka vůle ve 3D) */
  pts: ([Vec3, Vec3] | null)[];
  /** kroky pod limitem (jen polohy kroků – vůle v krocích) */
  below: number[];
  /**
   * úseky mezi kroky [k0, k1], ve kterých vůle klesla pod limit, i když v krocích samotných ne (dráha posuvu / zjemnění) – vypisují se
   * zvlášť „mezi kroky 17 a 18“ (kolo 6: dřív se úsek započítal jako krok 18 do „pod limitem v 1 z 37 poloh (kroky 18)“, krok 18
   * přitom měl 1,25 mm)
   */
  belowBetween?: [number, number][];
  /** kroky, kde je hodnota řady jen dolní mez z obálek (jádro dvojici přesně nezměřilo) – anotace píše „nejméně …“ */
  lower?: number[];
  /** průnik v některé poloze (vzdálenost 0) */
  contact?: boolean;
  /** úseky, kde zjemnění nepotvrdilo, že vůle mezi polohami neklesne pod nalezené minimum (mez hloubky / rozpočtu) */
  unproven: number;
};
export type ClearanceResult = {
  /** limit [mm]; null = jen nejmenší vůle bez limitu */
  limit: number | null;
  /** „moving“ = pohyblivé vůči ostatním (dvojice blíž než limit + rezerva) */
  moving: boolean;
  pairs: ClearancePair[];
  /** kontrolované polohy (kroky / snímky) a polohy navíc ze zjemnění */
  poses: number;
  refined: number;
  /** vzdálenost, do které se dvojice „pohyblivých“ počítaly přesně (dál = vůle nejméně tolik) */
  reach?: number;
};
/** spojitost kontroly kolizí: continuous = všechny úseky dokázány; partial = některé nepotvrzeny; discrete = jen v polohách */
export type SweepInfo = {
  mode: "continuous" | "partial" | "discrete";
  /** Neřešitelné polohy, které nebylo možné zkontrolovat. */
  invalid?: number;
  /** proč diskrétně: vypnuto (`kolize diskrétně`), jádro bez operace */
  why?: "off" | "no-kernel";
  /** kontrolované polohy (kroky / snímky s kontrolou) a polohy navíc ze zjemnění */
  poses: number;
  refined: number;
  /** úseky: dokázané mezí posunu, dráhou posuvu, s nalezeným kontaktem, s průnikem hlášeným už v kroku, nepotvrzené */
  bounded: number;
  swept: number;
  contacts: number;
  covered: number;
  unproven: number;
  /** nepotvrzené úseky: kvůli dotyku v poloze (posuvné vedení v dotyku), mezi zjemnění / rozpočtu */
  unprovenContact: number;
  /** první nepotvrzené úseky (začátek úseku) */
  unprovenAt: number[];
  /** vlna 26 (N22-03): nepotvrzené úseky dvojic s časem, nejmenší změřenou mezerou a důvodem (tabulka, pokračování) */
  open?: OpenSeg[];
  /** největší posun komponenty mezi sousedními polohami [mm] a natočení [°] */
  maxStep: number;
  maxTurn: number;
  /** mezipolohy: řešič (kinematika) / zaznamenané snímky (dynamika) / jen konce úseku */
  between: "solver" | "frames" | "none";
  /** rozpočet zjemnění vyčerpán */
  budget?: boolean;
  /**
   * Q-P1 (w24r4): úseky nepotvrzené kvůli mezi zjemnění – použitá hloubka a rozpočet mezipoloh (nastavení studie).
   * RES10-XD-SPOJITE (w24r11): `auto` = zjemnění automaticky podle meze posunu (studie bez pevné meze); `time` = vyčerpán
   * časový limit automatického zjemnění [s] (jinak úsek potřeboval víc než nejvyšší hloubku – díly téměř v dotyku)
   */
  limits?: { depth: number; budget: number; auto?: true; time?: number };
  /** Q-P1: úseky dokázané předběžným testem obálek bez přesného výpočtu vzdálenosti (započtené i v `bounded`) */
  boxed?: number;
};
/** kontakt nalezený mezi polohami: úsek, poloha (zlomek kroku), čas, motory, dvojice a zařazené kolize v té poloze */
export type BetweenHit = { k0: number; k1: number; pos: number; t: number; motors: number[]; a: string; b: string; p?: Vec3; clashes: MotionCollision[]; /** polohy komponent v mezipoloze nálezu (QA3-U144) */ place?: Record<string, Placement> };
/** rozšíření výsledku studie (motion.ts `MotionResult` se nemění – pole přidává tento modul) */
export type ClearanceExt = { clearance?: ClearanceResult; sweep?: SweepInfo; between?: BetweenHit[] };
export type MotionResultC = MotionResult & ClearanceExt;
export const clearanceOf = (res: MotionResult | null | undefined): ClearanceExt => (res ?? {}) as ClearanceExt;

/** bod grafu vůle: poloha v krocích (`pos`, u zjemnění zlomek kroku), čas, hodnota; `between` = zjemněné minimum mezi kroky */
export type ClearancePoint = { pos: number; t: number; v: number; between?: [number, number] };
/**
 * Body grafu vůle dvojice (REG4-3-2 / AS-526): hodnoty v krocích a navíc zjemněné minimum mezi kroky – dřív graf (text
 * `pohyb graf vůle` i graf v panelu) kreslil jen hodnoty kroků (40; 10; 110), zatímco souhrn téhož běhu hlásil „nejmenší 0 mm mezi
 * kroky 0 a 1“. Jedno místo pro text i panel, seřazeno podle polohy.
 */
export function clearancePoints(p: ClearancePair, steps: readonly { t: number }[]): ClearancePoint[] {
  const out: ClearancePoint[] = [];
  steps.forEach((s, k) => {
    const v = p.series[k];
    if (v !== null && v !== undefined && Number.isFinite(v)) out.push({ pos: k, t: s.t, v });
  });
  const m = p.min;
  if (m?.between && Number.isFinite(m.d) && Number.isFinite(m.pos) && !out.some((x) => Math.abs(x.pos - m.pos) < 1e-9)) out.push({ pos: m.pos, t: m.t, v: m.d, between: [m.between[0], m.between[1]] });
  return out.sort((a, b) => a.pos - b.pos);
}

/** jádro a kolize pro kontrolu (AsmEnv) */
export type ClearanceEnv = { clearance?: (req: ClrReq) => Promise<ClrRes>; collide?: (d: CadDoc) => Promise<MotionClashes> };
/** mezipoloha úseku v čase t: řešič vazeb (kinematika) nebo zaznamenaný snímek (dynamika); null = nejde */
export type PoseAt = (t: number) => { place: Record<string, Placement>; motors: number[]; t?: number } | null;

/* ───────────────────────── geometrie polohy ───────────────────────── */

type Rt = { R: number[]; t: Vec3 };
const rtOfPl = (p: Placement): Rt => ({ R: rotMatrix(p.rotation) as unknown as number[], t: [p.position[0], p.position[1], p.position[2]] });
const apR = (R: number[], v: Vec3): Vec3 => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
const apRT = (R: number[], v: Vec3): Vec3 => [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]];
/** A⁻¹∘B */
function relRt(A: Rt, B: Rt): Rt {
  const R = new Array<number>(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = A.R[i] * B.R[j] + A.R[3 + i] * B.R[3 + j] + A.R[6 + i] * B.R[6 + j];
  return { R, t: apRT(A.R, [B.t[0] - A.t[0], B.t[1] - A.t[1], B.t[2] - A.t[2]]) };
}
/** úhel mezi dvěma natočeními [rad] */
function angleBetween(A: number[], B: number[]): number {
  let tr = 0;
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) tr += A[k * 3 + i] * B[k * 3 + i];
  return Math.acos(Math.max(-1, Math.min(1, (tr - 1) / 2)));
}
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
type Box = [Vec3, Vec3];
function worldBox([lo, hi]: Box, m: Rt): Box {
  const out: Box = [
    [Infinity, Infinity, Infinity],
    [-Infinity, -Infinity, -Infinity],
  ];
  for (let c = 0; c < 8; c++) {
    const v = apR(m.R, [c & 1 ? hi[0] : lo[0], c & 2 ? hi[1] : lo[1], c & 4 ? hi[2] : lo[2]]);
    for (let i = 0; i < 3; i++) {
      const w = v[i] + m.t[i];
      if (w < out[0][i]) out[0][i] = w;
      if (w > out[1][i]) out[1][i] = w;
    }
  }
  return out;
}
const growBox = (a: Box, b: Box): Box => [
  [Math.min(a[0][0], b[0][0]), Math.min(a[0][1], b[0][1]), Math.min(a[0][2], b[0][2])],
  [Math.max(a[1][0], b[1][0]), Math.max(a[1][1], b[1][1]), Math.max(a[1][2], b[1][2])],
];
const padBox = (b: Box, e: number): Box => [
  [b[0][0] - e, b[0][1] - e, b[0][2] - e],
  [b[1][0] + e, b[1][1] + e, b[1][2] + e],
];
function boxGap(a: Box, b: Box): number {
  let s = 0;
  for (let i = 0; i < 3; i++) {
    const g = Math.max(0, a[0][i] - b[1][i], b[0][i] - a[1][i]);
    s += g * g;
  }
  return Math.sqrt(s);
}

/**
 * Mez posunu bodů B vůči A mezi dvěma vzájemnými polohami (`r0` → `r1`, B v souřadnicích A): posun středu obálky B (tětiva ×
 * poměr oblouku k tětivě při natočení θ) + θ · r (oblouk bodu na obálce). Pro přímý posuv přesná, pro natáčení horní mez za
 * předpokladu, že se pohyb mezi polohami nevrací (proto se úseky měří přes polovinu).
 */
export function moveBound(r0: Rt, r1: Rt, sphere: { c: Vec3; r: number }): number {
  const th = angleBetween(r0.R, r1.R);
  const c0 = apR(r0.R, sphere.c);
  const c1 = apR(r1.R, sphere.c);
  const chord = len([c1[0] + r1.t[0] - c0[0] - r0.t[0], c1[1] + r1.t[1] - c0[1] - r0.t[1], c1[2] + r1.t[2] - c0[2] - r0.t[2]]);
  const arc = th > 1e-9 ? th / 2 / Math.sin(th / 2) : 1;
  return chord * arc + th * sphere.r;
}

/**
 * Body obálky komponenty pro mez posunu (vlna 24, kolo 11 – RES10-XD-SPOJITE): tělesa komponenty leží v konvexním obalu bodů
 * `pts` (x, y, z ve vlastních souřadnicích komponenty) zvětšeném o `pad` – vrcholy sítí hrubé fáze s mezí odchylky, nebo rohy
 * kvádrů (pad 0). Strom koulí nad body (střed, poloměr, rozsah bodů) – maximum posunu se najde větvením a ořezáváním.
 */
export type PointHull = { pts: Float64Array; pad: number; nc: Float64Array; nr: Float64Array; ns: Int32Array; nn: Int32Array; left: Int32Array; right: Int32Array; nodes: number };

/** strom koulí nad body (dělení podle mediánu v nejdelší ose; list ≤ 16 bodů) */
export function pointHull(pts: ArrayLike<number>, pad: number): PointHull {
  const n = Math.floor(pts.length / 3);
  const ord = Array.from({ length: n }, (_, i) => i);
  const src = Float64Array.from(pts);
  const cap = Math.max(1, 2 * Math.ceil(n / 8));
  const nc = new Float64Array(cap * 3);
  const nr = new Float64Array(cap);
  const ns = new Int32Array(cap);
  const nn = new Int32Array(cap);
  const left = new Int32Array(cap).fill(-1);
  const right = new Int32Array(cap).fill(-1);
  let nodes = 0;
  const build = (s: number, e: number): number => {
    const id = nodes++;
    let lo0 = Infinity, lo1 = Infinity, lo2 = Infinity, hi0 = -Infinity, hi1 = -Infinity, hi2 = -Infinity; // prettier-ignore
    for (let i = s; i < e; i++) {
      const k = ord[i] * 3;
      lo0 = Math.min(lo0, src[k]);
      hi0 = Math.max(hi0, src[k]);
      lo1 = Math.min(lo1, src[k + 1]);
      hi1 = Math.max(hi1, src[k + 1]);
      lo2 = Math.min(lo2, src[k + 2]);
      hi2 = Math.max(hi2, src[k + 2]);
    }
    const c: Vec3 = [(lo0 + hi0) / 2, (lo1 + hi1) / 2, (lo2 + hi2) / 2];
    let r = 0;
    for (let i = s; i < e; i++) {
      const k = ord[i] * 3;
      r = Math.max(r, Math.hypot(src[k] - c[0], src[k + 1] - c[1], src[k + 2] - c[2]));
    }
    nc.set(c, id * 3);
    nr[id] = r * (1 + 1e-12) + 1e-12;
    ns[id] = s;
    nn[id] = e - s;
    if (e - s > 16) {
      const ax = hi0 - lo0 >= hi1 - lo1 && hi0 - lo0 >= hi2 - lo2 ? 0 : hi1 - lo1 >= hi2 - lo2 ? 1 : 2;
      const part = ord.slice(s, e).sort((x, y) => src[x * 3 + ax] - src[y * 3 + ax]);
      for (let i = s; i < e; i++) ord[i] = part[i - s];
      const mid = (s + e) >> 1;
      left[id] = build(s, mid);
      right[id] = build(mid, e);
    }
    return id;
  };
  if (n) build(0, n);
  const out = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) out.set(src.subarray(ord[i] * 3, ord[i] * 3 + 3), i * 3);
  return { pts: out, pad, nc: nc.slice(0, nodes * 3), nr: nr.slice(0, nodes), ns: ns.slice(0, nodes), nn: nn.slice(0, nodes), left: left.slice(0, nodes), right: right.slice(0, nodes), nodes };
}

/**
 * Mez posunu bodů B vůči A z bodů obálky B (`h`): největší tětiva bodu max |(R₁ − R₀)·p + t₁ − t₀| přes body obálky (funkce je
 * konvexní – na konvexním obalu má maximum ve vrcholu), + ‖R₁ − R₀‖ · pad (= 2 sin(θ/2) · pad), × poměr oblouku k tětivě při
 * natočení θ. Stejný model pohybu jako `moveBound` (šroubový pohyb mezi polohami, úsek přes polovinu), jen místo opsané koule
 * skutečný tvar dílu: u šneku v záběru s kolem 1,7–1,8 mm místo 2,6 mm na krok – o třetinu méně mezipoloh.
 */
export function pointsBound(r0: Rt, r1: Rt, h: PointHull): number {
  if (!h.nodes) return 0;
  const th = angleBetween(r0.R, r1.R);
  const M = r1.R.map((v, i) => v - r0.R[i]);
  const b0 = r1.t[0] - r0.t[0];
  const b1 = r1.t[1] - r0.t[1];
  const b2 = r1.t[2] - r0.t[2];
  const norm = 2 * Math.sin(Math.min(Math.PI, th) / 2) * (1 + 1e-12) + 1e-15;
  const f2 = (P: Float64Array, k: number) => {
    const x = M[0] * P[k] + M[1] * P[k + 1] + M[2] * P[k + 2] + b0;
    const y = M[3] * P[k] + M[4] * P[k + 1] + M[5] * P[k + 2] + b1;
    const z = M[6] * P[k] + M[7] * P[k + 1] + M[8] * P[k + 2] + b2;
    return x * x + y * y + z * z;
  };
  let best = 0;
  const stack = [0];
  while (stack.length) {
    const i = stack.pop()!;
    const ub = Math.sqrt(f2(h.nc, i * 3)) + norm * h.nr[i];
    if (ub <= best) continue;
    const l = h.left[i];
    if (l < 0) {
      const e = (h.ns[i] + h.nn[i]) * 3;
      for (let k = h.ns[i] * 3; k < e; k += 3) {
        const v = f2(h.pts, k);
        if (v > best * best) best = Math.sqrt(v);
      }
      continue;
    }
    const r = h.right[i];
    // bližší (s větším středem) naposled = zpracuje se první
    if (f2(h.nc, l * 3) > f2(h.nc, r * 3)) stack.push(r, l);
    else stack.push(l, r);
  }
  const arc = th > 1e-9 ? th / 2 / Math.sin(th / 2) : 1;
  return (best * (1 + 1e-12) + norm * h.pad) * arc;
}

/* ───────────────────────── vzorek (poloha) ───────────────────────── */

/** poloha studie: krok nebo mezipoloha (`pos` = zlomek kroku), umístění komponent, motory, změřené vzdálenosti dvojic */
type Sample = { pos: number; t: number; place: Record<string, Placement>; motors: number[]; dist: Map<string, ClrDist>; /** dvojice s kolizí zjištěnou kontrolou kroku (průnik je už hlášen) */ clash?: Set<string>; rt?: Map<string, Rt> };
const pairKey = (a: string, b: string) => `${a}\u0000${b}`;

/** největší posun a natočení komponenty mezi dvěma polohami (popis „diskrétně po 5 mm“) */
export function stepTravel(a: Record<string, Placement>, b: Record<string, Placement>): { d: number; turn: number } {
  let d = 0;
  let turn = 0;
  for (const id of Object.keys(b)) {
    const p = a[id];
    const q = b[id];
    if (!p || !q) continue;
    d = Math.max(d, len(sub(q.position, p.position)));
    turn = Math.max(turn, (angleBetween(rotMatrix(p.rotation) as unknown as number[], rotMatrix(q.rotation) as unknown as number[]) * 180) / Math.PI);
  }
  return { d, turn };
}

/* ───────────────────────── kontrola ───────────────────────── */

/** kontrola mezi polohami: úsek končící polohou `k` z `n`, počty úseků dosud a neprokázané úseky */
export type RefineProgress = { k: number; n: number; refined: number; proven: number; unproven: number; contacts: number; open: readonly OpenSeg[]; /** čas zjemňování dosud a nejvýš celkem [ms] (∞ = bez časové meze) */ ms: number; maxMs: number };

export type ClearanceOptions = {
  /** kontrolovat kolize spojitě mezi polohami (studie s kolizemi) */
  collisions: boolean;
  cancel?: () => boolean;
  /** nejvyšší hloubka půlení úseku (pevná mez; bez ní a bez meze ve studii automaticky podle meze posunu) */
  depth?: number;
  /** nejvýš tolik mezipoloh za studii (pevná mez; výchozí pevné meze max(64, 4 × kroků)) */
  budget?: number;
  /** automatické zjemnění: časový limit zjemnění za studii [ms] (výchozí `REFINE_AUTO.ms`) */
  timeMs?: number;
  /** počet kroků studie (rozpočet) */
  steps?: number;
  /** vlna 26 (N22-03): pokračovat jen v neurčených úsecích dřívějšího výsledku (ostatní se převezmou) */
  resume?: ClearanceExt;
  /** N22-04: kolize mezi polohami jen mezi těmito komponentami (null = všechny) */
  group?: ReadonlySet<string> | null;
  /** průběh zjemňování (vlna 27) – volá se při každém zkoumaném úseku */
  onProgress?: (p: RefineProgress) => void;
  /** Q-P1: předběžný test obálek před přesnou vzdáleností (výchozí zapnutý; vypnutí jen pro porovnání v testech) */
  prefilter?: boolean;
};

/** Q-P1: rozsah mezí zjemnění v nastavení studie (hloubka půlení, mezipolohy celkem) */
export const REFINE_DEPTH = { min: 1, max: 20, def: 6 } as const;
export const REFINE_BUDGET = { min: 16, max: 20000 } as const;
export const refineBudgetDefault = (steps: number | undefined): number => Math.max(64, 4 * (steps ?? 36));
/**
 * RES10-XD-SPOJITE (w24r11): automatické zjemnění (studie bez pevné meze `depth` / `budget`) – půlí se, dokud mez posunu
 * nedokáže úsek; nejvýš do hloubky `depth`, `budget` mezipoloh a `ms` času zjemnění za studii. Do hloubky `free` (= dřívější
 * výchozí pevná mez) se půlí vždy (hledání kontaktu mezi kroky jako dřív), hlouběji jen úsek, kterému mez posunu může stačit
 * (potřebná hloubka log₂(δ / (d₀ + d₁)) se vejde do zbývající) – díly téměř v dotyku hned nepotvrzeno, ne až po limitu.
 */
export const REFINE_AUTO = { depth: REFINE_DEPTH.max, budget: REFINE_BUDGET.max, ms: 40_000, free: REFINE_DEPTH.def } as const;
const okInt = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;
/** studie zjemňuje automaticky – v nastavení není platná pevná mez (hloubka ani mezipolohy); GUI i sledovač stejně */
export const refineAuto = (cfg: Pick<MotionClearance, "depth" | "budget"> | undefined): boolean => !okInt(cfg?.depth, REFINE_DEPTH.min, REFINE_DEPTH.max) && !okInt(cfg?.budget, REFINE_BUDGET.min, REFINE_BUDGET.max);

/** sledovače studie: `step` po každém kroku (kinematika – mezipolohy z řešiče), `finish` připojí výsledek */
export type ClearanceTracker = {
  /** krok `row` (předchozí `prev`); `poseAt` = mezipoloha úseku (prev, row) */
  step(row: MotionStep, prev: MotionStep | null, poseAt?: PoseAt): Promise<void>;
  /** výsledek studie s poli `clearance`, `sweep`, `between` */
  finish<R extends MotionResult>(res: R): R & ClearanceExt;
  /** číslo poslední polohy (průběh) */
  total?(n: number): void;
};

/**
 * Sledovač vůle a spojité kontroly pro jednu studii; null = nic ke kontrole (bez sledované vůle a bez kolizí). Bez jádra
 * s operací `clearance` nebo s `refine: false` se kolize kontrolují jen v polohách a výsledek to výslovně uvede (`sweep.mode`).
 */
export function clearanceTracker(doc: CadDoc, study: Pick<MotionStudy, "clearance" | "steps">, env: ClearanceEnv, o: ClearanceOptions): ClearanceTracker | null {
  const cfg = study.clearance ?? {};
  const refine = cfg.refine !== false;
  const kernel = env.clearance;
  const wantClr = !!cfg.pairs && (cfg.pairs === "moving" || cfg.pairs.length > 0);
  const wantCC = o.collisions;
  if (!wantClr && !wantCC) return null;
  const limit = cfg.limit !== undefined && cfg.limit >= 0 ? cfg.limit : null;
  // Q-P1: mez zjemnění z nastavení studie (hloubka, mezipolohy); volby volajícího mají přednost. Bez pevné meze (w24r11):
  // automaticky podle meze posunu s časovým limitem
  const okDepth = okInt(cfg.depth, REFINE_DEPTH.min, REFINE_DEPTH.max);
  const okBudget = okInt(cfg.budget, REFINE_BUDGET.min, REFINE_BUDGET.max);
  const auto = o.depth === undefined && o.budget === undefined && refineAuto(cfg);
  const depthMax = auto || o.resume ? REFINE_AUTO.depth : (o.depth ?? (okDepth ? cfg.depth! : REFINE_DEPTH.def));
  let budget = auto || o.resume ? REFINE_AUTO.budget : (o.budget ?? (okBudget ? cfg.budget! : refineBudgetDefault(o.steps ?? study.steps)));
  const budget0 = budget;
  const timeMs = auto || o.resume ? (o.timeMs ?? REFINE_AUTO.ms) : Infinity;
  // N22-03: pokračování – jen úseky, kterým víc času / hlubší půlení pomůže (klouzání s natáčením a mez posunu ne)
  const again = o.resume?.sweep?.open ? retryable(o.resume.sweep.open) : null;
  /** čas zjemnění dosud [ms] (úseky dřívějších kroků) a začátek úseku právě zjemňovaného; časový limit vyčerpán */
  let refineMs = 0;
  let refineT0 = Date.now();
  let timeUp = false;
  const outOfTime = () => {
    if (!timeUp && (auto || again) && refineMs + (Date.now() - refineT0) > timeMs) timeUp = true;
    return timeUp;
  };
  /** úseky nepotvrzené na mezi zjemnění: mez do výsledku (hloubka, rozpočet; automaticky – časový limit) */
  const hitLimits = () => {
    info.limits = { depth: depthMax, budget: budget0, ...(auto ? { auto: true as const } : {}), ...(timeUp ? { time: timeMs / 1000 } : {}) };
  };
  let lastK = o.steps ?? study.steps;
  const comps = (doc.components ?? []).filter((c) => !c.hidden);
  /** pružiny mění tvar s polohou – spojitě se nekontrolují (jen v polohách), sledovat je jako dvojici vůle lze */
  const springs = new Set(comps.filter((c) => c.spring).map((c) => c.id));
  const docPl = new Map(comps.map((c) => [c.id, c.placement] as const));
  const ids = comps.map((c) => c.id);
  /** pořadí dvojice „pohyblivé“ podle pořadí komponent v sestavě (id jsou náhodná – pořadí podle id se lišilo mezi během v Node
   *  a v prohlížeči: „Střižník × Vodítko“ vs „Vodítko × Střižník“) */
  const order = new Map(ids.map((id, i) => [id, i] as const));
  const explicit = Array.isArray(cfg.pairs) ? cfg.pairs.filter((p) => docPl.has(p.a) && docPl.has(p.b) && p.a !== p.b) : [];
  const moving = cfg.pairs === "moving";
  /** „pohyblivé“: přesně do limitu + rezervy, dál stačí dolní mez z obálek */
  const reach = moving ? Math.max(1, (limit ?? 0) * 2 + 1) : Infinity;
  const tolC = Math.max(1e-4, 0.01 * (limit ?? 0.1));
  const local = new Map<string, ClrLocal>();
  const pairs = new Map<string, ClearancePair>();
  for (const p of explicit) pairs.set(pairKey(p.a, p.b), { a: p.a, b: p.b, min: null, series: [], pts: [], below: [], unproven: 0 });
  const between: BetweenHit[] = [];
  const info: SweepInfo = { mode: "continuous", poses: 0, refined: 0, bounded: 0, swept: 0, contacts: 0, covered: 0, unproven: 0, unprovenContact: 0, unprovenAt: [], maxStep: 0, maxTurn: 0, between: "none" };
  if (!refine) Object.assign(info, { mode: "discrete", why: "off" } satisfies Partial<SweepInfo>);
  else if (!kernel) Object.assign(info, { mode: "discrete", why: "no-kernel" } satisfies Partial<SweepInfo>);
  const cc = wantCC && refine && !!kernel;
  let prevSample: Sample | null = null;
  /** „pohyblivé“: polohy kroků dosud (doplnění řady nově zjištěné dvojice od kroku 0) a dvojice už zjištěné */
  const stepSamples: { s: Sample; i: number }[] = [];
  const known = new Map<string, { a: string; b: string }>();
  let clrPoses = 0;
  let clrRefined = 0;

  const plOf = (s: Sample, id: string): Placement => s.place[id] ?? docPl.get(id)!;
  const rtAt = (s: Sample, id: string): Rt => {
    const m = (s.rt ??= new Map());
    let v = m.get(id);
    if (!v) m.set(id, (v = rtOfPl(plOf(s, id))));
    return v;
  };
  const rel = (s: Sample, a: string, b: string): Rt => relRt(rtAt(s, a), rtAt(s, b));
  const sphere = (id: string) => local.get(id) ?? null;
  /** body obálky komponent (w24r11): z jádra (vrcholy sítí hrubé fáze) – jinak rohy místního kvádru; null = jádro nic nedalo */
  const hulls = new Map<string, PointHull | null>();
  const corners = new Map<string, PointHull>();
  const hullOf = (id: string, l: NonNullable<ClrLocal>): PointHull => {
    const h = hulls.get(id);
    if (h) return h;
    let c = corners.get(id);
    if (!c) {
      const [lo, hi] = l.box;
      const pts: number[] = [];
      for (let k = 0; k < 8; k++) pts.push(k & 1 ? hi[0] : lo[0], k & 2 ? hi[1] : lo[1], k & 4 ? hi[2] : lo[2]);
      corners.set(id, (c = pointHull(pts, 0)));
    }
    return c;
  };
  /** body obálky z jádra pro komponenty, které je ještě nemají (jednou; sítě hrubé fáze jsou po změření dvojice v mezipaměti) */
  const fetchHulls = async (want: string[]): Promise<void> => {
    const need = [...new Set(want)].filter((id) => !hulls.has(id));
    if (!need.length) return;
    for (const id of need) hulls.set(id, null);
    const res = await kernel!({ doc: prevSample ? { ...doc, components: (doc.components ?? []).map((c) => (prevSample!.place[c.id] ? { ...c, placement: prevSample!.place[c.id] } : c)) } : doc, hull: need });
    for (const id of need) {
      const h = res.hull?.[id];
      if (h && h.pts.length >= 3) hulls.set(id, pointHull(h.pts, h.pad));
    }
  };
  /**
   * mez posunu B vůči A z `s0` do `s1` (menší z obou pohledů – obě jsou platné); každý pohled menší z opsané koule a bodů
   * obálky (rohy kvádru jsou vždy nejvýš tolik co koule, vrcholy sítě skoro přesně tvar dílu)
   */
  const bound = (s0: Sample, s1: Sample, a: string, b: string): number => {
    const la = sphere(a);
    const lb = sphere(b);
    if (!la || !lb) return Infinity;
    const r0 = rel(s0, a, b);
    const r1 = rel(s1, a, b);
    const q0 = rel(s0, b, a);
    const q1 = rel(s1, b, a);
    const ab = Math.min(moveBound(r0, r1, lb), pointsBound(r0, r1, hullOf(b, lb)));
    const ba = Math.min(moveBound(q0, q1, la), pointsBound(q0, q1, hullOf(a, la)));
    return Math.min(ab, ba);
  };
  const boxAt = (s: Sample, id: string): Box | null => {
    const l = sphere(id);
    return l ? worldBox(l.box, rtAt(s, id)) : null;
  };
  /** Q-P1: mezera obálek (kvádrů) dvojice ve vzorku – dolní mez vzdálenosti těles; bez místních obálek 0 (nic se nedokazuje) */
  const gapOf = (s: Sample, a: string, b: string): number => {
    const ba = boxAt(s, a);
    const bb = boxAt(s, b);
    return ba && bb ? boxGap(ba, bb) : 0;
  };
  /** obálka dráhy komponenty přes polohy (zvětšená o průhyb oblouku při natočení) */
  const pathBox = (ss: Sample[], id: string): Box | null => {
    const l = sphere(id);
    if (!l) return null;
    let out: Box | null = null;
    for (let i = 0; i < ss.length; i++) {
      const b = boxAt(ss[i], id)!;
      out = out ? growBox(out, b) : b;
      if (i > 0) {
        const th = angleBetween(rtAt(ss[i - 1], id).R, rtAt(ss[i], id).R);
        if (th > 1e-9) out = padBox(out, l.r * (1 - Math.cos(Math.min(Math.PI, th) / 2)) + 1e-9);
      }
    }
    return out;
  };
  const moved = (s0: Sample, s1: Sample, a: string, b: string): boolean => {
    const r0 = rel(s0, a, b);
    const r1 = rel(s1, a, b);
    return len(sub(r1.t, r0.t)) > 1e-9 || angleBetween(r0.R, r1.R) > 1e-9;
  };

  /** dotaz do jádra: vzdálenosti dvojic ve vzorcích (dávkou), místní obálky napoprvé */
  const measure = async (want: { s: Sample; a: string; b: string; cutoff: number }[]): Promise<void> => {
    const need = want.filter((w) => !w.s.dist.has(pairKey(w.a, w.b)));
    const first = local.size === 0;
    if (!need.length && !first) return;
    // vzorky jako polohy požadavku: první = dokument požadavku (poloha 0), ostatní = `poses`
    const samples: Sample[] = [];
    for (const w of need) if (!samples.includes(w.s)) samples.push(w.s);
    const base = samples[0] ?? prevSample;
    const req: ClrReq = {
      doc: base ? { ...doc, components: (doc.components ?? []).map((c) => (base.place[c.id] ? { ...c, placement: base.place[c.id] } : c)) } : doc,
      poses: samples.slice(1).map((s) => s.place as ClrPose),
      ...(first ? { local: ids } : {}),
      dist: need.map((w) => ({ a: w.a, b: w.b, pose: Math.max(0, samples.indexOf(w.s)), cutoff: w.cutoff })),
    };
    const res = await kernel!(req);
    if (res.local) for (const [id, l] of Object.entries(res.local)) local.set(id, l);
    need.forEach((w, i) => {
      const d = res.dist?.[i];
      if (d) w.s.dist.set(pairKey(w.a, w.b), d);
    });
  };
  const sweepOf = async (s0: Sample, s1: Sample, a: string, b: string, cutoff: number, touch: boolean, locate = false) => {
    const req: ClrReq = {
      doc: { ...doc, components: (doc.components ?? []).map((c) => (s0.place[c.id] ? { ...c, placement: s0.place[c.id] } : c)) },
      poses: [s1.place],
      sweep: [{ a, b, from: 0, to: 1, cutoff, ...(touch ? { touch: true } : {}), ...(locate ? { locate: true } : {}) }],
    };
    return (await kernel!(req)).sweep?.[0] ?? null;
  };
  const sampleOf = (r: { i: number; t: number; place: Record<string, Placement>; motors: readonly number[]; clashes?: readonly MotionCollision[] }): Sample => ({
    pos: r.i,
    t: r.t,
    place: r.place,
    motors: [...r.motors],
    dist: new Map(),
    ...(r.clashes?.length ? { clash: new Set(r.clashes.flatMap((c) => [pairKey(c.a, c.b), pairKey(c.b, c.a)])) } : {}),
  });
  /** mezipoloha z řešiče / snímku (v podílu `f` úseku – výchozí půlka); null = mimo rozpočet / nejde */
  const midOf = (s0: Sample, s1: Sample, poseAt: PoseAt | undefined, at = 0.5): Sample | null => {
    if (!poseAt || budget <= 0 || o.cancel?.() || outOfTime()) return null;
    const t = s0.t + (s1.t - s0.t) * at;
    const m = poseAt(t);
    if (!m) return null;
    budget--;
    info.refined++;
    const tt = m.t ?? t;
    const f = s1.t > s0.t ? (tt - s0.t) / (s1.t - s0.t) : 0.5;
    return { pos: s0.pos + (s1.pos - s0.pos) * f, t: tt, place: m.place, motors: m.motors, dist: new Map() };
  };

  /** mezipoloha po vyčerpání zjemnění (jen pro klouzání v dotyku – vlna 27); jednou na úsek */
  const lateMid = new WeakMap<Sample, { s1: Sample; m: Sample | null }>();
  const freeMid = (s0: Sample, s1: Sample, poseAt: PoseAt): Sample | null => {
    const hit = lateMid.get(s0);
    if (hit?.s1 === s1) return hit.m;
    const p = o.cancel?.() ? null : poseAt((s0.t + s1.t) / 2);
    const f = p && s1.t > s0.t ? ((p.t ?? (s0.t + s1.t) / 2) - s0.t) / (s1.t - s0.t) : 0.5;
    const m: Sample | null = p ? { pos: s0.pos + (s1.pos - s0.pos) * f, t: s0.t + (s1.t - s0.t) * f, place: p.place, motors: p.motors, dist: new Map() } : null;
    lateMid.set(s0, { s1, m });
    return m;
  };

  /**
   * čas v úseku s0 → s1, ve kterém relativní posun dvojice (a, b) leží v podílu `f` přímé dráhy t0 → t1 (řešič mezipolohy,
   * půlení času; posun po dráze se v úseku bere jako monotónní – přímost úseku ověřila mezipoloha). null = bez řešiče /
   * nedohledáno v toleranci → poloha jen interpolovaná (`approxAt`).
   */
  const locateOnPath = (s0: Sample, s1: Sample, t0: Vec3, t1: Vec3, f: number, a: string, b: string, poseAt: PoseAt | undefined): { pos: number; t: number; motors: number[]; place: Record<string, Placement> } | null => {
    if (!poseAt || !(s1.t > s0.t)) return null;
    const dir = sub(t1, t0);
    const L = len(dir);
    if (L < 1e-12) return null;
    const tol = Math.max(1e-6, 1e-4 * L);
    const frac = (m: { place: Record<string, Placement> }) => {
      const r = rel({ pos: 0, t: 0, place: { ...s0.place, ...m.place }, motors: [], dist: new Map() }, a, b);
      const w = sub(r.t, t0);
      return (w[0] * dir[0] + w[1] * dir[1] + w[2] * dir[2]) / (L * L);
    };
    let lo = s0.t;
    let hi = s1.t;
    let t = s0.t + (s1.t - s0.t) * f; // první odhad = lineární (u rovnoměrného posuvu hned přesný)
    for (let it = 0; it < 32; it++) {
      const m = poseAt(t);
      if (!m) return null;
      const tt = m.t ?? t;
      const g = frac(m) - f;
      if (Math.abs(g) * L <= tol) {
        const u = (tt - s0.t) / (s1.t - s0.t);
        return { pos: s0.pos + (s1.pos - s0.pos) * u, t: tt, motors: [...m.motors], place: { ...s0.place, ...m.place } };
      }
      if (g < 0) lo = tt;
      else hi = tt;
      if (!(hi > lo)) return null;
      t = (lo + hi) / 2;
    }
    return null;
  };

  /**
   * VER6-VULE-MINIMUM (vlna 24, kolo 10): místo minima vůle v úseku, když jádro zlomek dráhy nevrátí (`locate` ho dává jen pro
   * vzdálenost > 0 – dotyk a průnik po dráze zlomek nemají). Dřív se minimum položilo do STŘEDU úseku (t = 1 s u úseku 0–2 s),
   * kde je skutečná vůle 10 mm, a graf i `pohyb přejít minimum` ukázaly špatné místo. Dohledání: vzorky řešičem v čase (7 uvnitř
   * úseku), nejmenší vzdálenost z jádra; je-li to dotyk (≤ 0), půlením k prvnímu dotyku. Vrací skutečnou mezipolohu a její změřenou
   * vzdálenost – nikdy střed úseku; null = bez řešiče mezipoloh / nic změřeno.
   */
  const locateBetween = async (s0: Sample, s1: Sample, a: string, b: string, poseAt: PoseAt | undefined, cutoff: number): Promise<Sample | null> => {
    if (!poseAt || !(s1.t > s0.t) || o.cancel?.()) return null;
    const pk = pairKey(a, b);
    const at = (t: number): Sample | null => {
      const m = poseAt(t);
      if (!m) return null;
      const tt = m.t ?? t;
      const u = (tt - s0.t) / (s1.t - s0.t);
      return { pos: s0.pos + (s1.pos - s0.pos) * u, t: tt, place: { ...s0.place, ...m.place }, motors: [...m.motors], dist: new Map() };
    };
    const N = 8;
    const inner: Sample[] = [];
    for (let j = 1; j < N; j++) {
      const x = at(s0.t + ((s1.t - s0.t) * j) / N);
      if (x) inner.push(x);
    }
    if (!inner.length) return null;
    await measure(inner.map((x) => ({ s: x, a, b, cutoff })));
    const row = [s0, ...inner, s1].filter((x) => x.dist.get(pk));
    if (!row.length) return null;
    const dOf = (x: Sample) => x.dist.get(pk)!.d;
    // první dotyk (≤ 0), jinak nejmenší vzdálenost
    let k = row.findIndex((x) => dOf(x) <= 1e-9);
    if (k < 0) k = row.reduce((bi, x, i) => (dOf(x) < dOf(row[bi]) ? i : bi), 0);
    let best = row[k];
    if (dOf(best) <= 1e-9 && k > 0) {
      let lo = row[k - 1];
      let hi = best;
      for (let it = 0; it < 30 && hi.t - lo.t > 1e-7 * (s1.t - s0.t); it++) {
        const m = at((lo.t + hi.t) / 2);
        if (!m) break;
        await measure([{ s: m, a, b, cutoff }]);
        if (!m.dist.get(pk)) break;
        if (dOf(m) <= 1e-9) hi = m;
        else lo = m;
      }
      best = hi;
    }
    return best === s0 || best === s1 ? null : best;
  };

  /* ── vlna 27: klouzání v dotyku rozhodnuté přesně (w27hlaseni31/slide.ts) ── */
  const proofs = new SlideProofs();
  const revs = new Map<string, ClrRevolve>();
  /** po časovém limitu zjemnění mají dvojice v dotyku ještě vlastní čas – bez něj by z vedení zbyly stovky neurčených úseků */
  const SLIDE_MS = 2 * REFINE_AUTO.ms;
  let slideMs = 0;
  const slideLeft = () => !timeUp || slideMs < SLIDE_MS;
  const revolveOf = async (id: string): Promise<ClrRevolve> => {
    if (!revs.has(id)) revs.set(id, (await kernel!({ doc, revolve: [id] })).revolve?.[id] ?? null);
    return revs.get(id)!;
  };
  /**
   * Úsek jako čistý posuv dvojice (i s proměnnou rychlostí, obratem a natočením rotačního dílu kolem jeho osy). "ok" = tělesa se
   * po celé dráze neprotnou, "pass" = dráha tělesem prochází (hledat polohu půlením), null = není to čistý posuv / nejde spočítat.
   */
  const slide = async (s0: Sample, s1: Sample, m: Sample | null, a: string, b: string, touch: boolean): Promise<"ok" | "pass" | null> => {
    if (springs.has(a) || springs.has(b)) return null;
    const t = Date.now();
    try {
      // [pevný, pohyblivý]: natočení smí být jen u dílu, kterému tvar nemění
      const turned = angleBetween(rel(s0, a, b).R, rel(s1, a, b).R) >= 1e-9 || (!!m && angleBetween(rel(s0, a, b).R, rel(m, a, b).R) >= 1e-9);
      for (const [p, q] of turned ? [[a, b], [b, a]] : [[a, b]]) {
        const rev = turned ? await revolveOf(q) : null;
        if (turned && !rev) continue;
        const r0 = rel(s0, p, q);
        const t1 = slideShift(r0, rel(s1, p, q), rev);
        const tm = m ? slideShift(r0, rel(m, p, q), rev) : null;
        if (!t1 || (m && !tm)) continue;
        const span = slideSpan(r0.t, t1, m && tm ? { t: tm, f: s1.t > s0.t ? (m.t - s0.t) / (s1.t - s0.t) : 0.5 } : null);
        if (!span) continue;
        if (len(sub(span.to, span.from)) < 1e-9) return "ok"; // tvar se vůči druhému dílu nepohnul a krok kontrolu kolizí má
        const pk = `${pairKey(p, q)}|${touch ? 1 : 0}`;
        if (proofs.has(pk, r0.R, span.from, span.to)) return "ok";
        const P = rtAt(s0, p);
        const at = (v: Vec3): Sample => {
          const w = apR(P.R, v);
          return { ...s0, rt: undefined, place: { ...s0.place, [p]: plOf(s0, p), [q]: { position: [w[0] + P.t[0], w[1] + P.t[1], w[2] + P.t[2]], rotation: plOf(s0, q).rotation } } };
        };
        const e0 = at(span.from);
        const e1 = at(span.to);
        const through = (x: { d: number; pen?: number }) => x.d <= 1e-9 && (x.pen ?? Infinity) > 1e-3;
        let sw = await sweepOf(e0, e1, a, b, 1e-6, touch);
        // zmenšené duté těleso „zajede“ i při klouzání – stejně platí obrácené pořadí (viz níže u dráhy posuvu)
        if (touch && (!sw?.ok || through(sw))) {
          const rv = await sweepOf(e0, e1, b, a, 1e-6, true);
          if (rv?.ok && Number.isFinite(rv.d) && (!sw?.ok || !through(rv))) sw = rv;
        }
        if (!sw?.ok || !Number.isFinite(sw.d)) return null;
        if (through(sw)) return "pass";
        proofs.add(pk, r0.R, span.from, span.to);
        return "ok";
      }
      return null;
    } finally {
      if (timeUp) slideMs += Date.now() - t;
    }
  };

  /** osy dvojic a rozsah natočení, ve kterém do sebe díly nezajedou (null = nezaručeno) – počítá se jednou, ne pro každý úsek */
  const spins = new Map<string, { ax: SpinAxis; at: number; free: SpinRange | null }[]>();
  const spinFrom = new Map<string, Rt>();
  /** natočení mimo volný rozsah: úsek se půlí nejvýš tolikrát (osmina úseku), pak zůstane nepotvrzený */
  const SPIN_DEPTH = 3;
  /** posun pod touto mezí [mm] je zaokrouhlení poloh z řešiče, ne pohyb (díly držené k sobě vazbami) */
  const STILL = 1e-4;
  /**
   * Úsek jako otáčení dvojice kolem stálé osy (čep v díře, klika v rámu) nebo žádný vzájemný pohyb: true = díly do sebe
   * v celém úseku natočení nezajedou (w28pohyb/spin-proof.ts), false = tímhle se rozhodnout nedá, "out" = úsek vyjede z volného rozsahu natočení
   * (díl možná něco míjí – hledat polohu půlením).
   */
  const spun = async (s0: Sample, s1: Sample, m: Sample | null, a: string, b: string): Promise<boolean | "out"> => {
    if (springs.has(a) || springs.has(b)) return false;
    if ((m ? bound(s0, m, a, b) + bound(m, s1, a, b) : bound(s0, s1, a, b)) < STILL) return true;
    const { nearTurn, onAxis, spinAngleOf, spinAxis } = await import("./w28pohyb/spin-proof"); // až s kontrolou pohybu, ne se stránkou
    const pk = pairKey(a, b);
    const reach = (sphere(a)?.r ?? 0) + (sphere(b)?.r ?? 0);
    const at = [s0, ...(m ? [m] : []), s1].map((s) => rel(s, a, b));
    const fits = (ax: SpinAxis) => at.every((r) => onAxis(ax, r, reach));
    const list = spins.get(pk) ?? spins.set(pk, []).get(pk)!;
    const within = (x: { ax: SpinAxis; free: SpinRange | null }): boolean => {
      if (!x.free) return false;
      let was = (Math.max(x.free[0], -1e6) + Math.min(x.free[1], 1e6)) / 2;
      return at.every((r) => (was = nearTurn(spinAngleOf(x.ax, r), was)) >= x.free![0] && was <= x.free![1]);
    };
    const known = list.filter((x) => fits(x.ax));
    if (known.some(within)) return true;
    // osu určí nejpřesněji největší natočení – i vůči první poloze dvojice (v obratu ojnice se úsek sám skoro nenatočí)
    const first = spinFrom.get(pk) ?? spinFrom.set(pk, at[0]).get(pk)!;
    const ax = [first, ...at.slice(0, -1)]
      .flatMap((r0) => at.map((r1) => spinAxis(r0, r1)))
      .filter((x): x is SpinAxis => !!x && fits(x))
      .sort((x, y) => y.sin - x.sin)[0];
    if (!ax) return false;
    const a0 = spinAngleOf(ax, at[0]);
    const out = known.some((x) => x.free) ? "out" : false;
    // tatáž osa u téhož natočení už rozhodnutá (nepřesnější osa se zkusí znovu)
    if (list.length > 40 || known.some((x) => x.ax.sin >= ax.sin / 2 && Math.abs(nearTurn(x.at, a0) - a0) < 0.05)) return out;
    const free = (await kernel!({ doc, spin: [{ a, b, axis: ax, at: a0 }] })).spin?.[0]?.free ?? null;
    const x = { ax, at: a0, free };
    list.push(x);
    return within(x) || (free ? "out" : out);
  };

  const addBelowBetween = (p: ClearancePair, seg: [number, number]) => {
    const list = (p.belowBetween ??= []);
    if (!list.some((x) => x[0] === seg[0] && x[1] === seg[1])) list.push([seg[0], seg[1]]);
  };
  /** zaznamená vzdálenost sledované dvojice ve vzorku (krok: řada a limit; mezipoloha: jen minimum) */
  const recordPair = (pk: string, s: Sample, step: number | null, between?: [number, number]) => {
    const p = pairs.get(pk);
    const d = s.dist.get(pk);
    if (!p || !d) return;
    if (step !== null && p.series[step] === undefined) {
      p.series[step] = d.d;
      p.pts[step] = d.p1 && d.p2 ? [d.p1, d.p2] : null;
      if (!d.exact) (p.lower ??= []).push(step);
      else if (p.lower?.includes(step)) p.lower = p.lower.filter((k) => k !== step);
      if (limit !== null && d.d < limit) p.below.push(step);
    }
    if (step === null && between && limit !== null && d.d < limit) addBelowBetween(p, between);
    if (d.d <= 0) p.contact = true;
    if (!p.min || d.d < p.min.d - 1e-12 || (Math.abs(d.d - p.min.d) <= 1e-12 && !d.exact && p.min.exact === false))
      p.min = { d: d.d, exact: d.exact, pos: s.pos, t: s.t, motors: s.motors, ...(d.p1 ? { p1: d.p1 } : {}), ...(d.p2 ? { p2: d.p2 } : {}), ...(d.aPath ? { aPath: d.aPath } : {}), ...(d.bPath ? { bPath: d.bPath } : {}), ...(between ? { between, place: s.place } : {}) };
  };

  /**
   * kontakt mezi polohami: kolize ve vzorku (třída, místo) → `between`; true = zapsáno (průnik s objemem), false = jen dotyk
   * bez objemu (průnik je jinde v úseku – půlí se dál)
   */
  const contactAt = async (s: Sample, k0: number, k1: number, a: string, b: string): Promise<boolean> => {
    if (between.some((h) => h.k0 === k0 && ((h.a === a && h.b === b) || (h.a === b && h.b === a)))) return true;
    const d = s.dist.get(pairKey(a, b));
    let clashes: MotionCollision[] = [];
    if (env.collide) {
      const all = await env.collide({ ...doc, components: (doc.components ?? []).map((c) => (s.place[c.id] ? { ...c, placement: s.place[c.id] } : c)) });
      s.clash = new Set(all.flatMap((c) => [pairKey(c.a, c.b), pairKey(c.b, c.a)]));
      clashes = all.filter((c) => (c.a === a && c.b === b) || (c.a === b && c.b === a)).map((c) => ({ ...c }));
      if (!clashes.length) return false;
    }
    between.push({ k0, k1, pos: s.pos, t: s.t, motors: s.motors, a, b, ...(d?.p1 ? { p: d.p1 } : {}), clashes, place: s.place });
    info.contacts++;
    return true;
  };
  const unprovenCC = (k0: number, contact: boolean, at: { s0: Sample; s1: Sample; k1: number; a: string; b: string; why: OpenSeg["why"] }) => {
    const pk = pairKey(at.a, at.b);
    const g = Math.min(at.s0.dist.get(pk)?.d ?? Infinity, at.s1.dist.get(pk)?.d ?? Infinity);
    addOpen((info.open ??= []), { a: at.a, b: at.b, k0, k1: at.k1, t0: at.s0.t, t1: at.s1.t, p0: at.s0.pos, p1: at.s1.pos, ...(Number.isFinite(g) ? { gap: g } : {}), why: at.why });
    info.unproven++;
    if (contact) info.unprovenContact++;
    if (info.unprovenAt.length < 8 && !info.unprovenAt.includes(k0)) info.unprovenAt.push(k0);
  };

  /**
   * Úsek s0 → s1 pro dvojice `list`: dokázat (mez posunu / dráha posuvu), nebo půlit. `cc` = hledá se kontakt (kolize),
   * jinak jen menší vůle mezi polohami. Vrací počet nepotvrzených dvojic.
   */
  const interval = async (s0: Sample, s1: Sample, list: { a: string; b: string; cc: boolean; clr: boolean }[], poseAt: PoseAt | undefined, depth: number, k0: number, k1: number): Promise<void> => {
    if (!list.length || o.cancel?.()) return;
    o.onProgress?.({ k: k1, n: lastK, refined: info.refined, proven: info.bounded + info.swept + info.covered, unproven: info.unproven, contacts: info.contacts, open: info.open ?? [], ms: refineMs + Date.now() - refineT0, maxMs: timeMs + SLIDE_MS });
    const cut = (x: { a: string; b: string; clr: boolean }) => (x.clr && !moving ? Infinity : x.clr ? reach : 1e-6);
    // mezipoloha (jednou pro úsek): mez posunu přes ni (pohyb tam a zpět v úseku), přímost posuvu
    let mid: Sample | null | undefined;
    const getMid = () => (mid === undefined ? (mid = midOf(s0, s1, poseAt)) : mid);
    // Q-P1: předběžný test obálek – mezera kvádrů obálek v obou koncích úseku je dolní mez vzdálenosti; stačí-li i s mezí
    // posunu, úsek je dokázaný bez přesného výpočtu vzdálenosti v jádře (jen kolize; sledovaná vůle potřebuje přesnou hodnotu)
    if (o.prefilter !== false) {
      const keep: typeof list = [];
      for (const x of list) {
        const pk = pairKey(x.a, x.b);
        // konec už změřený přesně → přesná hodnota, jinak mezera obálek (dolní mez); oba změřené = rozhodne přesný výpočet níže
        const e0 = s0.dist.get(pk);
        const e1 = s1.dist.get(pk);
        if (x.cc && !x.clr && (!e0 || !e1)) {
          const g0 = e0 ? e0.d : gapOf(s0, x.a, x.b);
          const g1 = e1 ? e1.d : gapOf(s1, x.a, x.b);
          if (g0 > 1e-9 && g1 > 1e-9) {
            const m = getMid();
            const delta = m ? bound(s0, m, x.a, x.b) + bound(m, s1, x.a, x.b) : bound(s0, s1, x.a, x.b) * 1.05;
            if ((g0 + g1 - delta) / 2 > 1e-9) {
              info.bounded++;
              info.boxed = (info.boxed ?? 0) + 1;
              continue;
            }
          }
        }
        keep.push(x);
      }
      list = keep;
      if (!list.length) return;
    }
    await measure(list.flatMap((x) => [{ s: s0, a: x.a, b: x.b, cutoff: cut(x) }, { s: s1, a: x.a, b: x.b, cutoff: cut(x) }]));
    let split: typeof list = [];
    const needOf = new Map<string, number>();
    for (const x of list) {
      const pk = pairKey(x.a, x.b);
      const d0 = s0.dist.get(pk);
      const d1 = s1.dist.get(pk);
      if (!d0 || !d1) continue;
      const touch0 = d0.d <= 1e-9;
      const touch1 = d1.d <= 1e-9;
      // průnik na konci úseku, který kontrola kroku našla (dvojice je už hlášena – třída, místo): mezi polohami nic nového
      if (x.cc && ((touch0 && s0.clash?.has(pk)) || (touch1 && s1.clash?.has(pk)))) {
        info.covered++;
        continue;
      }
      // dotyk bez objemu na konci úseku (díl klouže po ploše, posuvné vedení v dotyku): mez posunu nepomůže – jen dráha posuvu
      const touching = x.cc && (touch0 || touch1);
      const m = getMid();
      let slid: "ok" | "pass" | null = null;
      let late = false; // chyběl čas na mezipolohu – neurčeno kvůli limitu, ne kvůli dotyku
      if (touching) {
        const mm = m ?? (poseAt && slideLeft() ? freeMid(s0, s1, poseAt) : null);
        late = !mm && !!poseAt;
        if (mm || !poseAt) {
          const sp = await spun(s0, s1, mm, x.a, x.b);
          slid = sp === true ? "ok" : ((await slide(s0, s1, mm, x.a, x.b, true)) ?? (sp && depth < SPIN_DEPTH ? "pass" : null));
        }
        if (slid === "ok") {
          info.swept++;
          // sledovaná dvojice: menší vůle než 0 na kraji úseku už být nemůže
          const p = x.clr && limit !== null && limit > 0 ? pairs.get(pk) : undefined;
          if (p) addBelowBetween(p, [k0, k1]);
          continue;
        }
      }
      if (!touching) {
        const deltaOf = (): number => (m ? bound(s0, m, x.a, x.b) + bound(m, s1, x.a, x.b) : bound(s0, s1, x.a, x.b) * 1.05);
        let delta = deltaOf();
        const best = pairs.get(pk)?.min?.d ?? Infinity;
        const proven = () => {
          const lower = (d0.d + d1.d - delta) / 2;
          return !(x.cc && lower <= 1e-9) && !(x.clr && lower < Math.min(d0.d, d1.d, best) - tolC);
        };
        // w24r11: mez z rohů kvádrů nestačí → body obálky z jádra (vrcholy sítí hrubé fáze) a znovu
        if (!proven() && (!hulls.has(x.a) || !hulls.has(x.b))) {
          await fetchHulls([x.a, x.b]);
          delta = deltaOf();
        }
        if (proven()) {
          if (x.cc) info.bounded++;
          continue;
        }
        // vlna 27: těsně u sebe – posuv nebo otáčení rotačního dílu rozhodne dráha hned, bez půlení
        if (x.cc && !x.clr && (m || !poseAt) && (slid = (await spun(s0, s1, m, x.a, x.b)) === true ? "ok" : await slide(s0, s1, m, x.a, x.b, false)) === "ok") {
          info.swept++;
          continue;
        }
        // kolikrát je mez posunu větší než součet vzdáleností na koncích (automatické zjemnění dělí úsek rovnou na tolik dílů)
        needOf.set(pk, d0.d + d1.d > 1e-12 ? delta / (d0.d + d1.d) : Infinity);
        // automatické zjemnění: hlouběji než dřívější pevná mez jen úsek, kterému mez posunu může stačit – potřebné půlení
        // log₂(δ / (d₀ + d₁)) se musí vejít do zbývající hloubky (jinak hned nepotvrzeno, ne až po časovém limitu)
        if (auto && depth >= REFINE_AUTO.free && x.cc && !x.clr && Number.isFinite(delta)) {
          const sum = d0.d + d1.d;
          const levels = sum > 1e-12 ? Math.ceil(Math.log2(delta / sum)) : Infinity;
          if (depth + levels > depthMax) {
            unprovenCC(k0, false, { s0, s1, k1, a: x.a, b: x.b, why: "bound" });
            hitLimits();
            continue;
          }
        }
      }
      // čistý posuv (stejné natočení na koncích a v půlce, půlka na úsečce) → přesná dráha z jádra
      const r0 = rel(s0, x.a, x.b);
      const r1 = rel(s1, x.a, x.b);
      let straight = !springs.has(x.a) && !springs.has(x.b) && angleBetween(r0.R, r1.R) < 1e-9;
      if (straight && m) {
        const rm = rel(m, x.a, x.b);
        const f = s1.t > s0.t ? (m.t - s0.t) / (s1.t - s0.t) : 0.5;
        const on: Vec3 = [r0.t[0] + (r1.t[0] - r0.t[0]) * f, r0.t[1] + (r1.t[1] - r0.t[1]) * f, r0.t[2] + (r1.t[2] - r0.t[2]) * f];
        // poloha v půlce musí ležet na úsečce (jinak jde o posuv po oblouku – rovnoběžník)
        const dev = len(sub(rm.t, on));
        straight = angleBetween(r0.R, rm.R) < 1e-9 && dev <= Math.max(1e-6, 1e-4 * len(sub(r1.t, r0.t)));
      } else if (straight && !m && poseAt) straight = false; // přímost nejde ověřit – půlit
      if (straight) {
        const swCut = x.clr && !moving ? Infinity : x.clr ? reach : 1e-6;
        let sw = await sweepOf(s0, s1, x.a, x.b, swCut, touching, x.clr && !touching);
        // Konce v dotyku: dráhu počítá jádro pro B zmenšené k středu obálky. U dutého B (pouzdro na sloupku, deska s dírou)
        // zmenšení zúží díru a dráha „zajede“ do A i při čistém klouzání. Stejně platný důkaz klouzání je dráha zmenšeného A
        // vůči B (obrácené pořadí dvojice) – stačí jeden z obou; skutečný průchod tělesem najdou oba. Bez toho výsledek závisel na
        // pořadí id komponent (náhodné) a zbytečné půlení vyčerpalo rozpočet zjemnění (clash.uncertain v syntetickém nástroji).
        if (touching && x.cc && sw?.ok && sw.d <= 1e-9 && (sw.pen ?? Infinity) > 1e-3) {
          const rv = await sweepOf(s0, s1, x.b, x.a, swCut, true);
          if (rv?.ok && Number.isFinite(rv.d) && !(rv.d <= 1e-9 && (rv.pen ?? Infinity) > 1e-3)) {
            // body a cesty listů zpět do pořadí dvojice (a, b)
            const { p1, p2, aPath, bPath, ...rest } = rv;
            sw = { ...rest, ...(p2 ? { p1: p2 } : {}), ...(p1 ? { p2: p1 } : {}), ...(bPath ? { aPath: bPath } : {}), ...(aPath ? { bPath: aPath } : {}) };
          }
        }
        if (sw?.ok && Number.isFinite(sw.d)) {
          if (x.clr && sw.exact && sw.d < Math.min(d0.d, d1.d) - tolC) {
            // menší vůle uvnitř úseku (po přímé dráze): přesná hodnota; poloha na dráze (zlomek `s`) a body A, B v ní z jádra
            // (kolo 6) – bez ní jen „mezi kroky k0 a k1“ (střed úseku, body na dráze)
            const p = pairs.get(pk);
            const f = sw.s;
            const lerp = (u: number, v: number) => (f === undefined ? (u + v) / 2 : u + (v - u) * f);
            if (p && (!p.min || sw.d < p.min.d)) {
              // podíl dráhy `f` → čas a motory: lineární interpolace platí jen pro posuv rovnoměrný v čase; řešičem se dohledá čas,
              // ve kterém relativní posun dvojice leží v podílu `f` (oponent kola 6: klika – hodnoty na 3 místa jen přibližné);
              // bez `f` (dotyk / průnik po dráze) místo dohledá řešič se vzorky vzdálenosti (VER6-VULE-MINIMUM) – ne střed úseku
              const found = f === undefined ? await locateBetween(s0, s1, x.a, x.b, poseAt, swCut) : null;
              const fd = found?.dist.get(pk);
              const at = found ? { pos: found.pos, t: found.t, motors: found.motors, place: found.place } : f === undefined ? null : locateOnPath(s0, s1, r0.t, r1.t, f, x.a, x.b, poseAt);
              p.min = {
                d: sw.d,
                exact: true,
                pos: at ? at.pos : lerp(s0.pos, s1.pos),
                t: at ? at.t : lerp(s0.t, s1.t),
                motors: at ? at.motors : s0.motors.map((v, i) => lerp(v, s1.motors[i] ?? v)),
                // body: z dohledané mezipolohy (VER6-VULE-MINIMUM), jinak z dráhy / dohledané polohy jádra
                ...(fd?.p1 ? { p1: fd.p1 } : sw.p1 ? { p1: sw.p1 } : {}),
                ...(fd?.p2 ? { p2: fd.p2 } : sw.p2 ? { p2: sw.p2 } : {}),
                ...(sw.aPath ? { aPath: sw.aPath } : {}),
                ...(sw.bPath ? { bPath: sw.bPath } : {}),
                between: [k0, k1],
                // polohy v mezipoloze: dohledané, jinak řešičem v (interpolovaném) čase minima – panel je ukáže místo kroku k0
                ...(() => {
                  if (at) return { place: at.place };
                  const m = poseAt?.(lerp(s0.t, s1.t));
                  return m ? { place: { ...s0.place, ...m.place } } : {};
                })(),
                sweep: true,
                ...(f !== undefined || found ? { located: true as const } : {}),
                ...(f !== undefined && !at ? { approxAt: true as const } : {}),
              };
            }
            // pod limitem jen MEZI kroky: zvlášť (dřív se úsek započítal jako krok k1 – „pod limitem v 1 z 37 poloh (kroky 18)“)
            if (p && limit !== null && sw.d < limit) addBelowBetween(p, [k0, k1]);
          }
          // bez dotyku dráhy, nebo dotyk bez objemu (klouzání po ploše) = dokázáno; průchod tělesem → najít polohu půlením
          const pass = sw.d <= 1e-9 && (sw.pen ?? Infinity) > 1e-3;
          if (!x.cc || !pass) {
            if (x.cc) info.swept++;
            continue;
          }
        }
      }
      if (touching && !straight && slid !== "pass") {
        // klouzání s natáčením: průnik mezi polohami nejde vyloučit ani potvrdit (jen v polohách)
        unprovenCC(k0, !late, { s0, s1, k1, a: x.a, b: x.b, why: late ? "time" : "contact" });
        if (late) hitLimits();
        if (!x.clr) continue;
      }
      split.push(x);
    }
    if (!split.length) return;
    const m = getMid();
    // w24r11: automatické zjemnění platí pro kontrolu kolizí; jen sledovaná vůle (bez kolizí dvojice) půlí do dřívější
    // výchozí hloubky jako dřív (nejmenší vůle s přesností 1/64 kroku, čas studie se nemění)
    const capOf = (x: (typeof split)[number]): number => (auto && x.clr && !x.cc ? REFINE_AUTO.free : depthMax);
    const stop = split.filter((x) => !m || depth >= capOf(x));
    if (stop.length) {
      for (const x of stop.filter((y) => y.cc)) unprovenCC(k0, false, { s0, s1, k1, a: x.a, b: x.b, why: timeUp ? "time" : budget <= 0 ? "budget" : m ? "depth" : "pose" });
      if (stop.some((y) => y.cc) && (m || budget <= 0 || timeUp)) hitLimits();
      for (const x of stop.filter((y) => y.clr)) {
        const p = pairs.get(pairKey(x.a, x.b));
        if (p) p.unproven++;
      }
      if (!m && budget <= 0) info.budget = true;
      if (stop.length === split.length || !m) return;
      split = split.filter((x) => !stop.includes(x));
    }
    // bez mezipolohy skončí všechny dvojice v `stop` výše (tady jen pro typy)
    if (!m) return;
    clrRefined++;
    // w24r11: automatické zjemnění (jen kolize, bez sledované vůle) dělí úsek rovnou na k dílů podle potřeby meze posunu
    // (δ / (d₀ + d₁) × rezerva; k sudé – půlka je mezipoloha `m`): u zubů soukolí ~50 dílů místo 64 z půlení na 1/64.
    // Potřebuje-li úsek málo dílů (pod 8), půlí se jako dřív – první mezipoloha s průnikem (hlášené místo) se nemění.
    let ks = 2;
    if (auto && split.every((x) => x.cc && !x.clr)) {
      const need = Math.max(...split.map((x) => needOf.get(pairKey(x.a, x.b)) ?? 2));
      if (Number.isFinite(need)) ks = Math.min(64, Math.max(2, 2 * Math.ceil((need * 1.15) / 2)));
      if (ks < 8) ks = 2;
      while (ks > 2 && depth + Math.ceil(Math.log2(ks)) > depthMax) ks -= 2;
    }
    const inner: Sample[] = ks === 2 ? [m] : [];
    for (let i = 1; ks > 2 && i < ks; i++) {
      const q = 2 * i === ks ? m : midOf(s0, s1, poseAt, i / ks);
      if (q && q.t > (inner[inner.length - 1] ?? s0).t && q.t < s1.t) inner.push(q);
    }
    // Q-P1: v mezipoloze přesně jen dvojice, jejichž obálky se tam překrývají (možný kontakt) nebo se sleduje vůle; ostatní
    // změří až podúsek, pokud je předběžný test obálek nedokáže
    await measure(inner.flatMap((q) => split.filter((x) => o.prefilter === false || x.clr || gapOf(q, x.a, x.b) <= 1e-9).map((x) => ({ s: q, a: x.a, b: x.b, cutoff: cut(x) }))));
    const left: typeof split = [];
    for (const x of split) {
      const pk = pairKey(x.a, x.b);
      let hit = false;
      for (const q of inner) {
        const dm = q.dist.get(pk);
        if (x.clr) recordPair(pk, q, null, [k0, k1]);
        // průnik v mezipoloze: kolize mezi kroky (jen dotyk bez objemu → půlí se dál, průnik je jinde v úseku)
        if (x.cc && dm && dm.d <= 1e-9 && (await contactAt(q, k0, k1, x.a, x.b)) && !x.clr) {
          hit = true;
          break;
        }
      }
      if (!hit) left.push(x);
    }
    const ends = [s0, ...inner, s1];
    const step = inner.length > 1 ? Math.ceil(Math.log2(inner.length + 1)) : 1;
    for (let i = 0; i + 1 < ends.length; i++) await interval(ends[i], ends[i + 1], left, poseAt, depth + step, k0, k1);
  };

  /** dvojice úseku: sledované + (u kolizí) všechny se vzájemným pohybem, jejichž obálky dráhy se mohou dotknout */
  const candidates = (s0: Sample, s1: Sample, mid: Sample | null): { a: string; b: string; cc: boolean; clr: boolean }[] => {
    const out = new Map<string, { a: string; b: string; cc: boolean; clr: boolean }>();
    for (const p of explicit) if (moved(s0, s1, p.a, p.b) || (mid && moved(s0, mid, p.a, p.b))) out.set(pairKey(p.a, p.b), { a: p.a, b: p.b, cc: false, clr: true });
    if (!cc && !moving) return [...out.values()];
    const path = new Map<string, Box | null>();
    const ss = mid ? [s0, mid, s1] : [s0, s1];
    const pb = (id: string) => {
      if (!path.has(id)) path.set(id, pathBox(ss, id));
      return path.get(id)!;
    };
    const inGroup = o.group ? ids.filter((id) => o.group!.has(id)) : ids;
    const movedIds = inGroup.filter((id) => {
      const a = plOf(s0, id);
      const b = plOf(s1, id);
      const m = mid ? plOf(mid, id) : b;
      return a.position.some((v, i) => Math.abs(v - b.position[i]) > 1e-9 || Math.abs(v - m.position[i]) > 1e-9) || a.rotation.some((v, i) => Math.abs(v - b.rotation[i]) > 1e-9 || Math.abs(v - m.rotation[i]) > 1e-9);
    });
    if (!movedIds.length) return [...out.values()];
    const movedSet = new Set(movedIds);
    for (const a of movedIds)
      for (const b of inGroup) {
        if (a === b || (movedSet.has(b) && order.get(b)! < order.get(a)!)) continue;
        if (!moved(s0, s1, a, b) && !(mid && moved(s0, mid, a, b))) continue;
        const ba = pb(a);
        const bb = pb(b);
        if (!ba || !bb) continue;
        const g = boxGap(ba, bb);
        const wantCc = cc && !springs.has(a) && !springs.has(b) && g <= 1e-6;
        const wantMv = moving && g <= reach;
        if (!wantCc && !wantMv) continue;
        const [x, y] = order.get(a)! < order.get(b)! ? [a, b] : [b, a];
        const pk = pairKey(x, y);
        const cur = out.get(pk) ?? out.get(pairKey(y, x));
        if (cur) {
          cur.cc ||= wantCc;
          continue;
        }
        out.set(pk, { a: x, b: y, cc: wantCc, clr: wantMv });
        if (wantMv && !pairs.has(pk)) pairs.set(pk, { a: x, b: y, min: null, series: [], pts: [], below: [], unproven: 0 });
      }
    return [...out.values()];
  };

  return {
    total: (n) => void (lastK = n),
    async step(row, prev, poseAt) {
      if (o.cancel?.() || row.status === "invalid") return;
      if (prev?.status === "invalid") prev = null;
      const s1 = sampleOf(row);
      info.poses++;
      clrPoses++;
      if (poseAt && info.between === "none") info.between = "solver";
      if (prev) {
        const tv = stepTravel(prev.place, row.place);
        info.maxStep = Math.max(info.maxStep, tv.d);
        info.maxTurn = Math.max(info.maxTurn, tv.turn);
      }
      if (!kernel) return;
      if (again) {
        // N22-03: jen neurčené úseky dřívějšího výsledku; polohy na jejich krajích dá řešič
        const segs = again.filter((x) => x.k0 === prev?.i && x.k1 === row.i);
        if (!segs.length || !prev) return;
        refineT0 = Date.now();
        const at = (t: number, pos: number): Sample | null => {
          if (Math.abs(t - prev!.t) < 1e-12) return sampleOf(prev!);
          if (Math.abs(t - row.t) < 1e-12) return s1;
          const m = poseAt?.(t);
          return m ? { pos, t: m.t ?? t, place: m.place, motors: m.motors, dist: new Map() } : null;
        };
        for (const x of segs) {
          const q0 = at(x.t0, x.p0);
          const q1 = at(x.t1, x.p1);
          if (q0 && q1 && !outOfTime()) await interval(q0, q1, [{ a: x.a, b: x.b, cc: true, clr: false }], poseAt, 0, x.k0, x.k1);
          else addOpen((info.open ??= []), { ...x, ...(q0 && q1 ? { why: "time" as const } : {}) }), info.unproven++;
        }
        refineMs += Date.now() - refineT0;
        return;
      }
      // sledované dvojice: vzdálenost v každé poloze (přesně)
      if (explicit.length) {
        await measure(explicit.map((p) => ({ s: s1, a: p.a, b: p.b, cutoff: Infinity })));
        for (const p of explicit) recordPair(pairKey(p.a, p.b), s1, row.i);
      } else if (local.size === 0) await measure([]);
      if (prev && (cc || moving || (explicit.length && refine))) {
        const s0 = prevSample && prevSample.pos === prev.i ? prevSample : sampleOf(prev);
        // w24r11: čas zjemnění úseku (časový limit automatického zjemnění platí pro součet úseků studie)
        refineT0 = Date.now();
        // mezipoloha jednou na úsek (obálka dráhy přes ni – pohyb tam a zpět v úseku); dvojice podle obálek dráhy
        const pre = cc ? midOf(s0, s1, poseAt) : null;
        const list = candidates(s0, s1, pre);
        if (list.length && refine) {
          const pa: PoseAt | undefined = pre ? (t) => (Math.abs(t - pre.t) < 1e-12 ? { place: pre.place, motors: pre.motors, t: pre.t } : (poseAt?.(t) ?? null)) : poseAt;
          if (pre) {
            // mezipoloha už spočítaná – neplatit ji v rozpočtu dvakrát
            budget++;
            info.refined--;
          }
          await interval(s0, s1, list, pa, 0, prev.i, row.i);
        }
        refineMs += Date.now() - refineT0;
        // „pohyblivé“ (i bez zjemnění – dřív se dvojice zjišťovaly jen ve větvi zjemnění a „bez zjemnění“ hlásilo „žádná dvojice“
        // při vůli 0,01 mm): nově zjištěná dvojice se doplní ve všech dosavadních polohách od kroku 0, známé dvojice v každém kroku
        if (moving) {
          const fresh = list.filter((x) => x.clr && !known.has(pairKey(x.a, x.b)));
          for (const x of fresh) known.set(pairKey(x.a, x.b), { a: x.a, b: x.b });
          if (fresh.length && stepSamples.length) {
            await measure(stepSamples.flatMap(({ s }) => fresh.map((x) => ({ s, a: x.a, b: x.b, cutoff: reach }))));
            for (const { s, i } of stepSamples) for (const x of fresh) recordPair(pairKey(x.a, x.b), s, i);
          }
        }
      }
      if (moving && known.size) {
        await measure([...known.values()].map((x) => ({ s: s1, a: x.a, b: x.b, cutoff: reach })));
        for (const pk of known.keys()) recordPair(pk, s1, row.i);
      }
      if (moving) stepSamples.push({ s: s1, i: row.i });
      prevSample = s1;
    },
    finish(res) {
      if (o.resume?.sweep) mergeResume(info, o.resume.sweep, again ?? []);
      if (info.mode === "continuous" && info.unproven) info.mode = "partial";
      // VER6-VULE-MINIMUM: nulová vůle (dotyk / průnik) mezi kroky, kde kontrola kolizí našla kontakt téže dvojice → minimum v MÍSTĚ
      // KONTAKTU z hlášení kolize (`clash.real … zjemněno: poloha 0,25, t = 0,5 s`): graf, `pohyb přejít minimum` i text ukážou
      // tutéž mezipolohu jako kolize, ne jiné místo úseku
      for (const p of pairs.values()) {
        const m = p.min;
        if (!m?.between || m.d > 1e-9) continue;
        const hit = between.filter((h) => h.k0 === m.between![0] && ((h.a === p.a && h.b === p.b) || (h.a === p.b && h.b === p.a))).sort((x, y) => x.t - y.t)[0];
        if (!hit?.place) continue;
        // body jen z téže mezipolohy (bod kontaktu z kontroly), body jiné polohy úseku se nepřenesou
        const { p1: _p1, p2: _p2, approxAt: _ax, ...rest } = m;
        p.min = { ...rest, pos: hit.pos, t: hit.t, motors: [...hit.motors], place: hit.place, located: true, ...(hit.p ? { p1: hit.p, p2: hit.p } : {}) };
      }
      const out = res as typeof res & ClearanceExt;
      if (wantCC) out.sweep = info;
      if (wantClr)
        out.clearance = {
          limit,
          moving,
          pairs: [...pairs.values()].filter((p) => p.min || p.series.some((v) => v !== null && v !== undefined)).sort((x, y) => (x.min?.d ?? Infinity) - (y.min?.d ?? Infinity)),
          poses: clrPoses,
          refined: clrRefined,
          ...(moving ? { reach } : {}),
        };
      if (o.resume?.between) between.push(...o.resume.between);
      if (o.resume?.clearance) out.clearance = o.resume.clearance;
      if (between.length) out.between = between.sort((x, y) => x.pos - y.pos);
      return out;
    },
  };
}

/**
 * Dynamika (cad/motion-dynamic.ts) nemá řešič mezipoloh: kontrola po doběhnutí nad zaznamenanými snímky – úseky mezi snímky
 * s kontrolou kolizí (každý k-tý), mezipolohy = zaznamenané snímky uvnitř úseku. Mezi sousedními snímky jen mez posunu / dráha posuvu.
 */
export async function clearancePost<R extends MotionResult>(res: R, tracker: ClearanceTracker): Promise<R & ClearanceExt> {
  const steps = res.steps;
  const checked = steps.filter((s) => s.clashes !== undefined || !res.collisionsChecked);
  let prev: MotionStep | null = null;
  tracker.total?.(steps[steps.length - 1]?.i ?? 0);
  for (const s of checked.length ? checked : steps) {
    const p = prev;
    const inside = p ? steps.filter((x) => x.t > p.t && x.t < s.t) : [];
    const poseAt: PoseAt | undefined = inside.length
      ? (t) => {
          const f = inside.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
          return { place: f.place, motors: f.motors, t: f.t };
        }
      : undefined;
    // Přes neřešitelný snímek nelze ověřit souvislou dráhu ani interpolací okolních snímků.
    const gap = inside.some((f) => f.status === "invalid");
    await tracker.step(s, gap ? null : p, gap ? undefined : poseAt);
    prev = s;
  }
  const out = tracker.finish(res);
  if (out.sweep) out.sweep.between = steps.length > checked.length ? "frames" : "none";
  return out;
}
