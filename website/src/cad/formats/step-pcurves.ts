/**
 * Zpřesnění p-křivek před zápisem STEP (vlna 24 kolo 4, x2 – QA3-B26, TV-049, DA-008, GEAR-09, PAIR-08).
 *
 * Proč: čtečka STEP (OCCT 7.8/7.9) tolerance hran ze souboru nebere – po načtení je odhadne z 23 bodů hrany
 * (ShapeFix_Edge::FixSameParameter: největší odchylka 3D křivky od plochy přes p-křivku ×1,00001, nejméně 1e-7 mm).
 * Přesná kontrola (GeomLib_CheckCurveOnSurface) pak najde skutečné maximum mezi body a soubor je neplatný, i když
 * geometrie sedí: 3D křivka leží na ploše s chybou do ~6e-8 mm, jen p-křivka (u,v)(t) jde v parametru o 2e-7…7e-7 mm
 * vedle (závit šroubovicí, šnekové kolo, průnik kopule). Deklarovaná přesnost souboru (UNCERTAINTY) na to vliv nemá
 * (zkoušeno: write.precision.mode 0/1/2 – tolerance po načtení beze změny) a jádro ve wasm nemá ShapeFix_Edge,
 * BRep_Builder ani ShapeBuild_ReShape, kterými by se p-křivka vyměnila.
 *
 * Co se dělá: hrany s tolerancí nad výchozí 1e-7 mm (do kola 8 vlny 24 nad 1,5e-7), jejichž p-křivka se od 3D křivky odchyluje víc než 7e-8 mm, dostanou
 * novou p-křivku = průmět 3D křivky na plochu (Gauss–Newton v (u,v) od staré p-křivky) jako kvintický Hermitův B-splajn
 * v parametru 3D křivky, zjemňovaný, dokud se od průmětu neliší o víc než 5e-9 mm. Nová p-křivka se vloží do textu
 * BREP (sekce Curve2ds + index v záznamu hrany), tolerance hrany se sníží na skutečnou odchylku (nejméně 1e-7 mm) a
 * z textu se načte nový tvar, který jde do STEP. Plochy, 3D křivky a topologie se nemění.
 * Kde 3D křivka od plochy leží dál než 9,5e-8 mm (geometrická mezera – průsečnice booleovské operace s tolerancí), p-křivka
 * nepomůže: hrana dvou ploch dostane novou 3D křivku i obě p-křivky z přesných bodů průsečnice (interFits). Kde průsečnice
 * neexistuje (plochy se jen dotýkají s mezerou – záplata rohu setbacku tečná k zaoblením), hrana se nechá.
 * Při čemkoli nečekaném (nesedí pořadí hran, p-křivka se v záznamu nenajde, text se nenačte) se vrátí null a zapíše se
 * původní tvar. Díly bez této vady (kvádr, díry, zaoblení, plech…) mají tolerance hran 1e-7 → nic se nedělá.
 */
import * as r from "replicad";
import { noteBug } from "../w28hlaseni/quiet";
import { xyzReader } from "../w28motor/fast-xyz";
import { slimBrep } from "../w28rychlost/slim-brep";

/**
 * hrany s tolerancí do této meze se nezkoumají – jen výchozí tolerance 1e-7 (čtečka dá nejméně 1e-7, p-křivka v ní projde
 * i mezi vzorky). Vlna 24 kolo 8 (xa, RES7-XV-TV034): dřív 1,5e-7 – hrany průniku kužele s koulí mají toleranci 1,23e-7
 * a odchylku p-křivky na kouli ~1,2e-7; čtečka ji z 23 vzorků odhadne menší a přesná kontrola mezi vzorky najde víc
 * (3 ze 7 ploch vadné) – takové hrany se teď zpřesní také (stejně kvádr ∩ koule, koule rozříznutá přes šev, otvor
 * v plášti válce přes šev).
 */
const TOL_SKIP = 1.0001e-7;
/** p-křivka s odchylkou do této meze se nemění (čtečka dá nejméně 1e-7 – projde i mezi vzorky; díly už ✓ zůstanou beze změny) */
const DEV_MIN = 7e-8;
/**
 * KT28-10: průsečnice s výchozí tolerancí se zkoumá taky – uzel tří trubek má odchylku 9,6e-8 mm ve vzorcích a přes 1e-7 mezi
 * nimi, takže přesná kontrola příjemce plochu odmítla. Mění se až nad touto mezí, díly dosud ✓ tak zůstanou beze změny.
 */
const DEV_SOFT = 8.5e-8;
/** nejvíc průsečnic s výchozí tolerancí na díl (doba exportu obřích dílů) */
const MAX_SOFT = 4000;
/** cílová chyba aproximace průmětu (mm, ve 3D) */
const TARGET = 5e-9;
/** nová p-křivka se přijme jen s odchylkou pod touto mezí (čtečka ji pak ověří s tolerancí 1e-7; hustá kontrola 6 bodů na úsek) */
const ACCEPT = 9.5e-8;
/**
 * VE28-10: dovolená odchylka při zjednodušení nových průsečnic (mm). Úseky po TARGET mají u velkého dílu statisíce řídicích
 * bodů (skříň s okny 28 MB STEP z tělesa o 4,6 MB); 3D křivka od plochy zůstane do 6e-8, tedy pod DEV_MIN i tolerancí čtečky.
 */
const SLIM_TOL = 3e-8;
/**
 * MT28-18: zaoblení, které na plochu dosedá tečně, od ní leží i přes 1e-7 mm – společná křivka neexistuje a p-křivka mezeru nespraví.
 * Do téhle mezery [mm] se hrana položí na jednu plochu a p-křivka na druhé se uprostřed hrany nepatrně posune PODÉL hrany (tvar zůstane):
 * největší odchylka pak leží v bodě, ze kterého příjemce toleranci odhaduje, a soubor projde i přesnou kontrolou.
 */
const TOUCH_GAP = 1e-5;
/** nejvíc úseků B-splajnu na p-křivku */
const MAX_SEG = 4000;

export type PcurveRefine = {
  shape: r.AnyShape;
  /** zpřesněné hrany / p-křivky */
  edges: number;
  pcurves: number;
  /** největší odchylka 3D křivky od plochy přes p-křivku před a po (mm) */
  devBefore: number;
  devAfter: number;
  /** hrany s odchylkou, které zpřesnit nešlo (geometrická mezera, singulární plocha…) */
  failed: number;
  /** nové 3D křivky průsečnic (hrany s geometrickou mezerou mezi dvěma plochami) */
  curves3d: number;
  ms: number;
};

type V3 = [number, number, number];
type UV = [number, number];
type Proj = { u: number; v: number; d: UV; a: UV; gap: number; g: V3 };

const TS_TYPES = new Set(["Ve", "Ed", "Wi", "Fa", "Sh", "So", "CS", "Co"]);

/** Záznamy sekce Curve2ds (formát GeomTools_Curve2dSet) – rozdělení na jednotlivé křivky podle počtu čísel. */
export function splitCurve2ds(tokens: string[], count: number): string[] | null {
  let i = 0;
  const num = () => Number(tokens[i++]);
  const one = (): boolean => {
    switch (num()) {
      case 1: // přímka
        i += 4;
        return true;
      case 2: // kružnice
      case 4: // parabola
        i += 7;
        return true;
      case 3: // elipsa
      case 5: // hyperbola
        i += 8;
        return true;
      case 6: {
        // Bézier
        const rat = num();
        const deg = num();
        i += (deg + 1) * (rat ? 3 : 2);
        return true;
      }
      case 7: {
        // B-splajn
        const rat = num();
        num();
        num();
        const np = num();
        const nk = num();
        i += np * (rat ? 3 : 2) + nk * 2;
        return true;
      }
      case 8: // oříznutá
        i += 2;
        return one();
      case 9: // ekvidistanta
        i += 1;
        return one();
      default:
        return false;
    }
  };
  const out: string[] = [];
  for (let k = 0; k < count; k++) {
    const s = i;
    if (!one() || i > tokens.length) return null;
    out.push(tokens.slice(s, i).join(" "));
  }
  return i === tokens.length ? out : null;
}

type EdRec = { header: number; reps: number[] };

/** Záznamy hran (Ed) sekce TShapes v pořadí zápisu – řádek hlavičky (tolerance) a řádky reprezentací. */
export function edRecords(lines: string[], from: number): EdRec[] | null {
  const out: EdRec[] = [];
  let i = from;
  while (i < lines.length) {
    const t = lines[i].trim();
    if (!t) {
      i++;
      continue;
    }
    if (!TS_TYPES.has(t)) {
      // za záznamy následuje odkaz na kořenový tvar („+N 0“) – konec sekce
      if (/^[+-]\d+\s+\d+$/.test(t)) break;
      return null;
    }
    const start = i;
    let end = i + 1;
    while (end < lines.length && !lines[end].trimEnd().endsWith("*")) end++;
    if (end >= lines.length) return null;
    if (t === "Ed") {
      const reps: number[] = [];
      let k = start + 2;
      while (k < end && lines[k].trim() !== "0") reps.push(k++);
      if (k >= end) return null;
      out.push({ header: start + 1, reps });
    }
    i = end + 1;
  }
  return out;
}

const dist = (p: V3, q: V3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
/** krok iterace je pod přesností bodu a už neklesá – zbývá jen zaokrouhlení */
const stuck = (last: number, was: number) => last < 1e-11 && last > 0.25 * was;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** soustava 4 × 4 (Gaussova eliminace s výběrem hlavního prvku); null = singulární */
function solve4(A: number[][], y: number[]): number[] | null {
  const M = A.map((row, i) => [...row, y[i]]);
  for (let c = 0; c < 4; c++) {
    let p = c;
    for (let r2 = c + 1; r2 < 4; r2++) if (Math.abs(M[r2][c]) > Math.abs(M[p][c])) p = r2;
    if (!(Math.abs(M[p][c]) > 1e-300)) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r2 = c + 1; r2 < 4; r2++) {
      const f = M[r2][c] / M[c][c];
      for (let k = c; k < 5; k++) M[r2][k] -= f * M[c][k];
    }
  }
  const x = [0, 0, 0, 0];
  for (let c = 3; c >= 0; c--) {
    let v = M[c][4];
    for (let k = c + 1; k < 4; k++) v -= M[c][k] * x[k];
    x[c] = v / M[c][c];
  }
  return x.every(Number.isFinite) ? x : null;
}

/** Bézierovy póly kvintického Hermitova úseku libovolné dimenze (hodnota, 1. a 2. derivace na koncích, délka h) */
export function hermPoles(p0: number[], d0: number[], a0: number[], p1: number[], d1: number[], a1: number[], h: number): number[][] {
  const q = (p: number[], d: number[], dd: number[], c1: number, c2: number) => p.map((x, i) => x + c1 * d[i] + c2 * dd[i]);
  return [p0, q(p0, d0, a0, h / 5, 0), q(p0, d0, a0, (2 * h) / 5, (h * h) / 20), q(p1, d1, a1, (-2 * h) / 5, (h * h) / 20), q(p1, d1, a1, -h / 5, 0), p1];
}
export function bezAt(B: number[][], s: number): number[] {
  const z = 1 - s;
  const w = [z ** 5, 5 * s * z ** 4, 10 * s * s * z ** 3, 10 * s ** 3 * z * z, 5 * s ** 4 * z, s ** 5];
  return B[0].map((_, i) => w.reduce((x, wi, j) => x + wi * B[j][i], 0));
}
/** text záznamu B-splajnu stupně 5 (formát GeomTools: 3D křivka v sekci Curves, 2D v Curve2ds) z Bézierových úseků */
export function bsplineText(segs: number[][][], knots: number[]): string {
  const poles: number[][] = [];
  segs.forEach((B, i) => poles.push(...B.slice(i === 0 ? 0 : 1)));
  const mults = knots.map((_, i) => (i === 0 || i === knots.length - 1 ? 6 : 5));
  return [`7 0 0 5 ${poles.length} ${knots.length}`, ...poles.map((p) => p.map(String).join(" ")), ...knots.map((k, i) => `${k} ${mults[i]}`)].join(" ");
}

type XFit = { edge: number; c3: string; dev0: number; dev1: number; /** tečný dotyk s mezerou (`TOUCH_GAP`) */ touch?: true; pcs: { text: string; at: number[]; uv: UV[]; /** rovina: hrana v ní p-křivku zapsanou mít nemusí (jádro si ji promítne) */ plane: boolean }[] };

/**
 * Průsečnice: hrany (z `retry`) se dvěma plochami, jejichž 3D křivka leží od ploch dál, než p-křivka spraví. Bod průsečnice
 * pro parametr t = Newton v (u1, v1, u2, v2): S1 = S2 a (S1 − C(t))·T(t) = 0 (normálová rovina staré křivky – parametrizace
 * i koncové body zůstanou). Derivace podle t z derivací ploch (1. a 2. řád).
 */
function interFits(retry: Set<number>, uses: Map<number, { face: any; edge: any }[]>, edges: any[], keep: <T>(x: T) => T, dbg: ((m: string) => void) | undefined, touchGap: number): XFit[] {
  const o = r.getOC() as any;
  const out: XFit[] = [];
  // MO28-43: díl vložený v sestavě – hrana i obě plochy se stejným umístěním se počítají v souřadnicích dílu (tam patří záznam
  // křivky); různé umístění uvnitř dílu = přeskočit
  const home = keep(new o.TopLoc_Location());
  const local = (k: number): { edge: any; us: { face: any; edge: any }[] } | null => {
    try {
      const at = keep(edges[k].Location());
      const same = (x: any): boolean => {
        const l = x.Location();
        try {
          return l.IsEqual(at) as boolean;
        } finally {
          l.delete();
        }
      };
      const us = uses.get(k) ?? [];
      if (us.some((x) => !same(x.face) || !same(x.edge))) return null;
      const off = (x: any): any => keep(x.Located(home, false));
      return at.IsIdentity() ? { edge: edges[k], us } : { edge: keep(o.TopoDS.Edge(off(edges[k]))), us: us.map((x) => ({ face: keep(o.TopoDS.Face(off(x.face))), edge: keep(o.TopoDS.Edge(off(x.edge))) })) };
    } catch (bug0) {
      noteBug(bug0, "step-pcurves.local");
      return null;
    }
  };
  const P = keep(new o.gp_Pnt(0, 0, 0));
  const V = keep(new o.gp_Vec(0, 0, 0));
  const W = keep(new o.gp_Vec(0, 0, 0));
  const S = keep(new o.gp_Pnt(0, 0, 0));
  const Su = keep(new o.gp_Vec(0, 0, 0));
  const Sv = keep(new o.gp_Vec(0, 0, 0));
  const Suu = keep(new o.gp_Vec(0, 0, 0));
  const Svv = keep(new o.gp_Vec(0, 0, 0));
  const Suv = keep(new o.gp_Vec(0, 0, 0));
  const P2 = keep(new o.gp_Pnt2d(0, 0));
  const xyz = xyzReader() as (p: any) => V3;
  const C2 = o.GeomAbs_Shape.GeomAbs_C2;
  for (const k of retry) {
    const loc = local(k);
    const us = loc?.us ?? [];
    if (!loc || us.length !== 2 || us[0].face.IsSame(us[1].face)) {
      dbg?.(`e${k}: průsečnice – přeskočeno (výskytů ${uses.get(k)?.length ?? 0}, umístění)`);
      continue;
    }
    const c3 = keep(new o.BRepAdaptor_Curve(loc.edge));
    const sf = us.map((x) => keep(new o.BRepAdaptor_Surface(x.face, false)));
    const pc = us.map((x) => keep(new o.BRepAdaptor_Curve2d(x.edge, x.face)));
    const a = c3.FirstParameter() as number;
    const b = c3.LastParameter() as number;
    if (!(b > a) || pc.some((c) => Math.abs(c.FirstParameter() - a) > 1e-9 * (1 + Math.abs(a)) || Math.abs(c.LastParameter() - b) > 1e-9 * (1 + Math.abs(b)))) continue;
    const old = (j: number, t: number): UV => (pc[j].D0(t, P2), [P2.X(), P2.Y()]);
    type Ch = { p: number[]; dl: number[]; dr: number[]; al: number[]; ar: number[] };
    type XN = { t: number; ch: Ch[]; g: [V3, V3]; gap: number };
    type PT = { ch: { p: number[]; d: number[]; a: number[] }[]; g: [V3, V3]; gap: number };
    /** bod průsečnice + derivace; kanály: 0 = 3D bod, 1 a 2 = (u, v) na plochách */
    const ptX = (t: number, gA: UV, gB: UV, side = 0): PT | null => {
      c3.D2(side ? t + side * 1e-11 * (b - a) : t, P, V, W);
      if (side) c3.D0(t, P); // derivace z jedné strany zlomu, bod přesně v něm (u |C'| 540 mm byl posun 5e-9 a půlení neskončilo, MO28-27)
      const c = xyz(P);
      const c1 = xyz(V);
      const c2 = xyz(W);
      const L = Math.hypot(...c1);
      if (!(L > 0)) return null;
      const T: V3 = [c1[0] / L, c1[1] / L, c1[2] / L];
      const cT = dot(c2, T);
      const Tp: V3 = [(c2[0] - cT * T[0]) / L, (c2[1] - cT * T[1]) / L, (c2[2] - cT * T[2]) / L];
      let x = [gA[0], gA[1], gB[0], gB[1]];
      let last = Infinity;
      const ev = (j: number, u: number, v: number) => {
        sf[j].D1(u, v, S, Su, Sv);
        return { s: xyz(S), su: xyz(Su), sv: xyz(Sv) };
      };
      // u velkých souřadnic (skříň Ø1300) se krok pod 1e-13 mm nikdy nedostane a běželo všech 40 kroků: jakmile je bod přesný
      // a krok už neklesá, dál se nic nezlepší (VE28-13)
      for (let it = 0, was = Infinity; it < 40 && !(last < 1e-13) && !stuck(last, was); it++) {
        was = last;
        const A = ev(0, x[0], x[1]);
        const B = ev(1, x[2], x[3]);
        const J = [0, 1, 2].map((i) => [A.su[i], A.sv[i], -B.su[i], -B.sv[i]]);
        J.push([dot(A.su, T), dot(A.sv, T), 0, 0]);
        const F = [0, 1, 2].map((i) => A.s[i] - B.s[i]);
        F.push(dot([A.s[0] - c[0], A.s[1] - c[1], A.s[2] - c[2]], T));
        const dx = solve4(J, F.map((f) => -f));
        if (!dx) return null;
        x = x.map((xi, i) => xi + dx[i]);
        last = Math.abs(dx[0]) * Math.hypot(...A.su) + Math.abs(dx[1]) * Math.hypot(...A.sv) + Math.abs(dx[2]) * Math.hypot(...B.su) + Math.abs(dx[3]) * Math.hypot(...B.sv);
      }
      if (!(last < 1e-10)) return null;
      const D = [0, 1].map((j) => {
        sf[j].D2(x[2 * j], x[2 * j + 1], S, Su, Sv, Suu, Svv, Suv);
        return { s: xyz(S), su: xyz(Su), sv: xyz(Sv), suu: xyz(Suu), svv: xyz(Svv), suv: xyz(Suv) };
      });
      const J = [0, 1, 2].map((i) => [D[0].su[i], D[0].sv[i], -D[1].su[i], -D[1].sv[i]]);
      J.push([dot(D[0].su, T), dot(D[0].sv, T), 0, 0]);
      const rel: V3 = [D[0].s[0] - c[0], D[0].s[1] - c[1], D[0].s[2] - c[2]];
      const x1 = solve4(J, [0, 0, 0, L - dot(rel, Tp)]);
      if (!x1) return null;
      const K = (d: (typeof D)[number], u1: number, v1: number): V3 => [0, 1, 2].map((i) => d.suu[i] * u1 * u1 + 2 * d.suv[i] * u1 * v1 + d.svv[i] * v1 * v1) as V3;
      const K1 = K(D[0], x1[0], x1[1]);
      const K2 = K(D[1], x1[2], x1[3]);
      const q1: V3 = [0, 1, 2].map((i) => D[0].su[i] * x1[0] + D[0].sv[i] * x1[1]) as V3;
      const x2 = solve4(J, [...[0, 1, 2].map((i) => -K1[i] + K2[i]), cT - 2 * dot([q1[0] - c1[0], q1[1] - c1[1], q1[2] - c1[2]], Tp) - dot(K1, T)]);
      if (!x2) return null;
      const q2 = [0, 1, 2].map((i) => D[0].su[i] * x2[0] + D[0].sv[i] * x2[1] + K1[i]);
      const g = D.map((d) => [dot(d.su, d.su), dot(d.su, d.sv), dot(d.sv, d.sv)] as V3) as [V3, V3];
      return {
        ch: [
          { p: D[0].s, d: q1, a: q2 },
          { p: [x[0], x[1]], d: [x1[0], x1[1]], a: [x2[0], x2[1]] },
          { p: [x[2], x[3]], d: [x1[2], x1[3]], a: [x2[2], x2[3]] },
        ],
        g,
        gap: dist(D[0].s as V3, c),
      };
    };
    /**
     * Vlna 24 kolo 9 (xc, RES8-XA-K1): tečný dotyk – plochy se podél hrany jen dotýkají (zaoblení dosedá na kouli), Jacobián
     * průsečnice je singulární a Newton nekonverguje. Bod hrany = průmět staré 3D křivky na bližší plochu (`base`), p-křivka
     * na druhé ploše = průmět tohoto bodu; derivace řetězově z derivací průmětu. Chyba je 2. řádu ve vzdálenosti od dotyku
     * (zbytek ověří hustá kontrola proti oběma plochám – nad ACCEPT se hrana nechá).
     */
    const foot = (j: number, p: V3, d1: V3, d2: V3, guess: UV) => {
      let [u, v] = guess;
      let last = Infinity;
      for (let it = 0, was = Infinity; it < 40 && !(last < 1e-12) && !stuck(last, was); it++) {
        was = last;
        sf[j].D1(u, v, S, Su, Sv);
        const s = xyz(S);
        const su = xyz(Su);
        const sv = xyz(Sv);
        const rr: V3 = [p[0] - s[0], p[1] - s[1], p[2] - s[2]];
        const g11 = dot(su, su);
        const g12 = dot(su, sv);
        const g22 = dot(sv, sv);
        const det = g11 * g22 - g12 * g12;
        if (!(g11 > 0) || !(g22 > 0) || !(det > 1e-20 * g11 * g22)) return null;
        const b1 = dot(su, rr);
        const b2 = dot(sv, rr);
        const du = (g22 * b1 - g12 * b2) / det;
        const dv = (g11 * b2 - g12 * b1) / det;
        u += du;
        v += dv;
        last = Math.abs(du) * Math.sqrt(g11) + Math.abs(dv) * Math.sqrt(g22);
      }
      if (!(last < 1e-10)) return null;
      sf[j].D2(u, v, S, Su, Sv, Suu, Svv, Suv);
      const s = xyz(S);
      const su = xyz(Su);
      const sv = xyz(Sv);
      const suu = xyz(Suu);
      const svv = xyz(Svv);
      const suv = xyz(Suv);
      const g: V3 = [dot(su, su), dot(su, sv), dot(sv, sv)];
      const det = g[0] * g[2] - g[1] * g[1];
      const solve = (w: V3): UV => {
        const b1 = dot(su, w);
        const b2 = dot(sv, w);
        return [(g[2] * b1 - g[1] * b2) / det, (g[0] * b2 - g[1] * b1) / det];
      };
      const d = solve(d1);
      const k2: V3 = [0, 1, 2].map((i) => suu[i] * d[0] * d[0] + 2 * suv[i] * d[0] * d[1] + svv[i] * d[1] * d[1]) as V3;
      const a2 = solve([0, 1, 2].map((i) => d2[i] - k2[i]) as V3);
      const n: V3 = [su[1] * sv[2] - su[2] * sv[1], su[2] * sv[0] - su[0] * sv[2], su[0] * sv[1] - su[1] * sv[0]];
      const nl = Math.hypot(...n);
      return {
        uv: [u, v] as UV,
        d,
        a: a2,
        s,
        q1: [0, 1, 2].map((i) => su[i] * d[0] + sv[i] * d[1]) as V3,
        q2: [0, 1, 2].map((i) => k2[i] + su[i] * a2[0] + sv[i] * a2[1]) as V3,
        g,
        n: [n[0] / nl, n[1] / nl, n[2] / nl] as V3,
      };
    };
    let base = -1;
    const ptT = (t: number, gA: UV, gB: UV, side = 0): PT | null => {
      c3.D2(side ? t + side * 1e-11 * (b - a) : t, P, V, W);
      if (side) c3.D0(t, P); // derivace z jedné strany zlomu, bod přesně v něm (u |C'| 540 mm byl posun 5e-9 a půlení neskončilo, MO28-27)
      const c = xyz(P);
      const gs = [gA, gB];
      const f1 = foot(base, c, xyz(V), xyz(W), gs[base]);
      const f2 = f1 && foot(1 - base, f1.s, f1.q1, f1.q2, gs[1 - base]);
      if (!f1 || !f2) return null;
      const f = base === 0 ? [f1, f2] : [f2, f1];
      return { ch: [{ p: f1.s, d: f1.q1, a: f1.q2 }, ...f.map((x) => ({ p: x.uv, d: x.d, a: x.a }))], g: [f[0].g, f[1].g], gap: dist(f1.s, c) };
    };
    const pt = (t: number, gA: UV, gB: UV, side = 0): PT | null => (base < 0 ? ptX : ptT)(t, gA, gB, side);
    /** tečný dotyk: v 9 bodech hrany normály obou ploch (v průmětech staré 3D křivky) rovnoběžné do 1e-2 rad; základ = bližší plocha */
    const tangentBase = (): number => {
      const far = [0, 0];
      for (let i = 0; i <= 8; i++) {
        const t = a + ((b - a) * (i + 0.5)) / 9.5;
        c3.D2(t, P, V, W);
        const c = xyz(P);
        const fs = [0, 1].map((j) => foot(j, c, xyz(V), xyz(W), old(j, t)));
        const [f0, f1] = fs;
        if (!f0 || !f1) return -1;
        const [n1, n2] = [f0.n, f1.n];
        const cr: V3 = [n1[1] * n2[2] - n1[2] * n2[1], n1[2] * n2[0] - n1[0] * n2[2], n1[0] * n2[1] - n1[1] * n2[0]];
        if (!(Math.hypot(...cr) < 1e-2)) return -1;
        far[0] = Math.max(far[0], dist(f0.s, c));
        far[1] = Math.max(far[1], dist(f1.s, c));
      }
      return far[0] <= far[1] ? 0 : 1;
    };
    const node = (t: number, c0: boolean, gA: UV, gB: UV): XN | null => {
      if (!c0) {
        const q = pt(t, gA, gB, t === a ? 1 : t === b ? -1 : 0);
        return q && { t, ch: q.ch.map((c) => ({ p: c.p, dl: c.d, dr: c.d, al: c.a, ar: c.a })), g: q.g, gap: q.gap };
      }
      const ql = pt(t, gA, gB, -1);
      const qr = ql && pt(t, gA, gB, 1);
      return ql && qr && { t, ch: ql.ch.map((c, i) => ({ p: c.p, dl: c.d, dr: qr.ch[i].d, al: c.a, ar: qr.ch[i].a })), g: ql.g, gap: ql.gap };
    };
    const seg = (n0: XN, n1: XN, i: number) => hermPoles(n0.ch[i].p, n0.ch[i].dr, n0.ch[i].ar, n1.ch[i].p, n1.ch[i].dl, n1.ch[i].al, n1.t - n0.t);
    // zlomy: intervaly C2 staré 3D křivky a obou p-křivek
    const brk = new Set<number>([a, b]);
    for (const cur of [c3, ...pc]) {
      const n = cur.NbIntervals(C2) as number;
      if (n > 1 && n < 2000) {
        const arr = keep(new o.NCollection_Array1_double(1, n + 1));
        cur.Intervals(arr, C2);
        for (let i = 2; i <= n; i++) brk.add(arr.Value(i));
      }
    }
    const breaks = [...brk].filter((t) => t >= a && t <= b).sort((x, y) => x - y).filter((t, i, s2) => i === 0 || t - s2[i - 1] > 1e-9 * (b - a));
    breaks[breaks.length - 1] = b;
    let why = "";
    let nodes: XN[] = [];
    /** uzly (zlomy a půlky intervalů) a adaptivní půlení úseků, dokud se Hermite od bodů průsečnice neliší o víc než TARGET */
    const build = () => {
      why = "";
      nodes = [];
      for (let i = 0; i < breaks.length && !why; i++) {
        const t = breaks[i];
        if (i > 0) {
          const tj = (breaks[i - 1] + t) / 2;
          const n = node(tj, false, old(0, tj), old(1, tj));
          if (n) nodes.push(n);
          else why = "průsečík nenalezen";
        }
        const n = !why && node(t, i > 0 && i < breaks.length - 1, old(0, t), old(1, t));
        if (n) nodes.push(n);
        else why ||= "průsečík nenalezen";
      }
      /** úseky, které už vyhověly (koncový uzel → počáteční) – v dalším kole se znovu neměří */
      const good = new Map<XN, XN>();
      for (let round = 0; !why; round++) {
        const next: XN[] = [nodes[0]];
        let split = 0;
        for (let i = 1; i < nodes.length && !why; i++) {
          const n0 = nodes[i - 1];
          const n1 = nodes[i];
          if (good.get(n1) === n0) {
            next.push(n1);
            continue;
          }
          const B = [0, 1, 2].map((c) => seg(n0, n1, c));
          let err = 0;
          for (const sx of [0.25, 0.5, 0.75]) {
            const h = B.map((Bc) => bezAt(Bc, sx));
            const q = pt(n0.t + (n1.t - n0.t) * sx, h[1] as UV, h[2] as UV);
            if (!q) {
              why = "průsečík nenalezen";
              break;
            }
            err = Math.max(err, dist(h[0] as V3, q.ch[0].p as V3));
            for (const j of [1, 2]) {
              const du = h[j][0] - q.ch[j].p[0];
              const dv = h[j][1] - q.ch[j].p[1];
              const g = q.g[j - 1];
              err = Math.max(err, Math.sqrt(Math.max(0, du * du * g[0] + 2 * du * dv * g[1] + dv * dv * g[2])));
            }
          }
          if (!why && err > TARGET) {
            const hm = B.map((Bc) => bezAt(Bc, 0.5));
            const nm = node((n0.t + n1.t) / 2, false, hm[1] as UV, hm[2] as UV);
            if (nm) {
              next.push(nm);
              split++;
            } else why = "průsečík nenalezen";
          } else good.set(n1, n0);
          next.push(n1);
        }
        if (why) break;
        nodes = next;
        if (!split) break;
        if (nodes.length > MAX_SEG || round > 40) why = `úseků ${nodes.length}`;
      }
    };
    build();
    if (why === "průsečík nenalezen") {
      base = tangentBase();
      if (base >= 0) {
        dbg?.(`e${k}: průsečnice – tečný dotyk, průmět na plochu ${base + 1}`);
        build();
      }
    }
    if (why) {
      dbg?.(`e${k}: průsečnice – ${why}`);
      continue;
    }
    const dev0 = Math.max(0, ...nodes.map((n) => n.gap));
    let segs: number[][][][] = [];
    let knots: number[] = [];
    // ověření hustě: 3D křivka proti oběma plochám přes nové p-křivky (bodů na úsek)
    const measure = (per: number): number => {
      segs = [0, 1, 2].map((c) => nodes.slice(1).map((n1, i) => seg(nodes[i], n1, c)));
      knots = nodes.map((n) => n.t);
      let d = 0;
      for (let i = 0; i < segs[0].length; i++)
        for (let j = 0; j <= per; j++) {
          const sx = j / per;
          const q = bezAt(segs[0][i], sx) as V3;
          for (const c of [1, 2]) {
            const [u, v] = bezAt(segs[c][i], sx);
            sf[c - 1].D0(u, v, S);
            d = Math.max(d, dist(q, xyz(S)));
          }
        }
      return d;
    };
    let dev1 = measure(6);
    let touch = false;
    if (!(dev1 < ACCEPT) && base >= 0 && dev1 < touchGap) {
      const mid = (a + b) / 2;
      let i = nodes.findIndex((n) => Math.abs(n.t - mid) <= 1e-12 * (1 + Math.abs(mid)));
      if (i < 0) {
        const n = node(mid, false, old(0, mid), old(1, mid));
        if (n) nodes.splice((i = nodes.findIndex((x) => x.t > mid)), 0, n);
      }
      const n = i > 0 && i < nodes.length - 1 ? nodes[i] : null;
      const c = 2 - base; // kanál plochy, na které hrana neleží
      const speed = n ? Math.hypot(...n.ch[0].dl) : 0;
      if (n && speed > 0) {
        const shift = (2 * dev1) / speed;
        const ch = n.ch[c];
        const [hl, hr] = [mid - nodes[i - 1].t, nodes[i + 1].t - mid];
        nodes[i] = { ...n, ch: n.ch.map((x, k2) => (k2 === c ? { ...ch, p: ch.p.map((v, q) => v + ch.dl[q] * shift), dl: ch.dl.map((v) => v * (1 + (1.5 * shift) / hl)), dr: ch.dr.map((v) => v * (1 - (1.5 * shift) / hr)) } : x)) };
        const all = measure(40);
        sf[c - 1].D0(nodes[i].ch[c].p[0], nodes[i].ch[c].p[1], S);
        const peak = dist(nodes[i].ch[0].p as V3, xyz(S));
        touch = all <= peak * (1 + 1e-9);
        dbg?.(`e${k}: tečný dotyk s mezerou ${dev1.toExponential(2)} → největší odchylka uprostřed ${peak.toExponential(2)} (jinde nejvýš ${all.toExponential(2)}) mm`);
        dev1 = peak;
      }
    }
    if (!touch && !(dev1 < ACCEPT)) {
      dbg?.(`e${k}: průsečnice po zpřesnění ${dev1.toExponential(2)} mm`);
      continue;
    }
    dbg?.(`e${k}: průsečnice – úseků ${nodes.length - 1}; mezera ${dev0.toExponential(2)} → ${dev1.toExponential(2)} mm`);
    const probe = [0.13, 0.3, 0.5, 0.71, 0.89].map((x) => a + (b - a) * x);
    out.push({
      edge: k,
      c3: bsplineText(segs[0], knots),
      dev0,
      dev1,
      ...(touch ? { touch: true as const } : {}),
      pcs: [0, 1].map((j) => ({ text: bsplineText(segs[j + 1], knots), at: probe, uv: probe.map((t) => old(j, t)), plane: sf[j].GetType() === o.GeomAbs_SurfaceType.GeomAbs_Plane })),
    });
  }
  return out;
}

/**
 * Nový tvar se zpřesněnými p-křivkami, nebo null (není co zpřesnit / nejde to bezpečně). Vstupní tvar se nemění;
 * vrácený tvar (`shape`) patří volajícímu (uvolnit `delete()`).
 */
export function refinePcurves(shape: r.AnyShape, dbg?: (m: string) => void, opt?: { tolSkip?: number; /** zápis STEP: tečné dotyky s mezerou (`TOUCH_GAP`) */ touch?: boolean }): PcurveRefine | null {
  // x3a: `tolSkip` – mez tolerance kandidátů (stavba záplaty setbacku zkoumá všechny hrany: sešití nechá u hrany toleranci
  // 1,48e-7, i když se její p-křivka od 3D křivky odchyluje o 7e-5 mm)
  const tolSkip = opt?.tolSkip ?? TOL_SKIP;
  const t0 = Date.now();
  const o = r.getOC() as any;
  const trash: { delete: () => void }[] = [];
  const keep = <T>(x: T): T => (trash.push(x as unknown as { delete: () => void }), x);
  try {
    const SE = o.TopAbs_ShapeEnum;
    const identity = keep(new o.TopLoc_Location());
    const hashOf = (s: any): number => o.ReplicadShapeHasher.HashCode(s.Located(identity, false), 2147483647);
    // unikátní hrany podle TShape (tak je čísluje zápis BREP) v pořadí průzkumníka = pořadí záznamů Ed
    const edges: any[] = [];
    const edgeIdx = new Map<number, number[]>();
    const findEdge = (e: any): number => {
      for (const k of edgeIdx.get(hashOf(e)) ?? []) if (edges[k].IsPartner(e)) return k;
      return -1;
    };
    {
      const ex = keep(new o.TopExp_Explorer());
      ex.Init(shape.wrapped, SE.TopAbs_EDGE, SE.TopAbs_SHAPE);
      for (; ex.More(); ex.Next()) {
        const e = ex.Current();
        if (findEdge(e) >= 0) continue;
        const h = hashOf(e);
        edgeIdx.set(h, [...(edgeIdx.get(h) ?? []), edges.length]);
        edges.push(keep(o.TopoDS.Edge(e)));
      }
    }
    const tols = edges.map((e) => o.BRep_Tool.Tolerance(e) as number);
    const cand = new Set<number>();
    tols.forEach((t, k) => {
      if (t > tolSkip && !o.BRep_Tool.Degenerated(edges[k])) cand.add(k);
    });
    const soft = new Set<number>();
    if (tolSkip === TOL_SKIP)
      for (let k = 0; k < edges.length && soft.size < MAX_SOFT; k++) {
        if (cand.has(k) || o.BRep_Tool.Degenerated(edges[k])) continue;
        const c = new o.BRepAdaptor_Curve(edges[k]);
        if (c.GetType() === o.GeomAbs_CurveType.GeomAbs_BSplineCurve) soft.add(k);
        c.delete();
      }
    for (const k of soft) cand.add(k);
    if (!cand.size) return null;
    // výskyty kandidátů v plochách (hrana tak, jak leží v ploše – orientace určuje p-křivku švu)
    const uses = new Map<number, { face: any; edge: any }[]>();
    {
      const fx = keep(new o.TopExp_Explorer());
      const seenF: any[] = [];
      fx.Init(shape.wrapped, SE.TopAbs_FACE, SE.TopAbs_SHAPE);
      for (; fx.More(); fx.Next()) {
        const fc = fx.Current();
        if (seenF.some((x) => x.IsPartner(fc))) continue;
        seenF.push(fc);
        const face = keep(o.TopoDS.Face(fc));
        const ex = keep(new o.TopExp_Explorer());
        ex.Init(face, SE.TopAbs_EDGE, SE.TopAbs_SHAPE);
        const local: { k: number; e: any }[] = [];
        for (; ex.More(); ex.Next()) {
          const e = ex.Current();
          const k = findEdge(e);
          if (k < 0 || !cand.has(k) || local.some((x) => x.k === k && x.e.IsEqual(e))) continue;
          local.push({ k, e: keep(o.TopoDS.Edge(e)) });
        }
        for (const { k, e } of local) uses.set(k, [...(uses.get(k) ?? []), { face, edge: e }]);
      }
    }
    // pomocné objekty pro vyhodnocení (bez alokace v cyklech)
    const P = keep(new o.gp_Pnt(0, 0, 0));
    const S = keep(new o.gp_Pnt(0, 0, 0));
    const V = keep(new o.gp_Vec(0, 0, 0));
    const Su = keep(new o.gp_Vec(0, 0, 0));
    const Sv = keep(new o.gp_Vec(0, 0, 0));
    const W = keep(new o.gp_Vec(0, 0, 0));
    const Suu = keep(new o.gp_Vec(0, 0, 0));
    const Svv = keep(new o.gp_Vec(0, 0, 0));
    const Suv = keep(new o.gp_Vec(0, 0, 0));
    const P2 = keep(new o.gp_Pnt2d(0, 0));
    const xyz = xyzReader() as (p: any) => V3;
    const C2 = o.GeomAbs_Shape.GeomAbs_C2;

    type Fit = { text: string; dev1: number; edge: number; at: number[]; uv: UV[] };
    const fits: Fit[] = [];
    let devBefore = 0;
    const edgeFail = new Set<number>();
    const failed = { add: (k: number) => void (soft.has(k) || edgeFail.add(k)) }; // výchozí tolerance: co nejde zlepšit, zůstává
    for (const k of cand) {
      for (const use of uses.get(k) ?? []) {
        const c3 = keep(new o.BRepAdaptor_Curve(edges[k]));
        const sa = keep(new o.BRepAdaptor_Surface(use.face, false));
        const c2 = keep(new o.BRepAdaptor_Curve2d(use.edge, use.face));
        const a = c3.FirstParameter() as number;
        const b = c3.LastParameter() as number;
        if (!(b > a) || Math.abs(c2.FirstParameter() - a) > 1e-9 * (1 + Math.abs(a)) || Math.abs(c2.LastParameter() - b) > 1e-9 * (1 + Math.abs(b))) {
          dbg?.(`e${k}: rozsah 3D ${a}..${b} ≠ p-křivka ${c2.FirstParameter()}..${c2.LastParameter()}`);
          failed.add(k);
          continue;
        }
        const C = (t: number): V3 => (c3.D0(t, P), xyz(P));
        const SF = (u: number, v: number): V3 => (sa.D0(u, v, S), xyz(S));
        const old = (t: number): UV => (c2.D0(t, P2), [P2.X(), P2.Y()]);
        let dev0 = 0;
        // špička odchylky bývá úzká (1 % délky hrany u konce) – průsečnice se vzorkuje podle počtu uzlů, ne jen 96 body
        const spline = c3.GetType() === o.GeomAbs_CurveType.GeomAbs_BSplineCurve;
        for (let i = 0, n = spline ? Math.min(2000, Math.max(96, 24 * (c3.NbKnots() as number))) : 96; i <= n; i++) {
          const t = a + ((b - a) * i) / n;
          const [u, v] = old(t);
          dev0 = Math.max(dev0, dist(C(t), SF(u, v)));
        }
        if (dev0 <= (soft.has(k) ? DEV_SOFT : DEV_MIN)) continue;
        devBefore = Math.max(devBefore, dev0);
        /**
         * průmět C(t) na plochu (Gauss–Newton od odhadu) + 1. a 2. derivace (u,v) podle t z C'(t), C''(t)
         * (C' = Su·u' + Sv·v', C'' = Suu·u'² + 2·Suv·u'·v' + Svv·v'² + Su·u'' + Sv·v''); `side` = jednostranné derivace
         */
        const proj = (t: number, guess: UV, side = 0): Proj | null => {
          const pt = C(t);
          let [u, v] = guess;
          let last = Infinity;
          for (let it = 0, was = Infinity; it < 40 && !(last < 1e-12) && !stuck(last, was); it++) {
            was = last;
            sa.D1(u, v, S, Su, Sv);
            const s = xyz(S);
            const su = xyz(Su);
            const sv = xyz(Sv);
            const rr: V3 = [pt[0] - s[0], pt[1] - s[1], pt[2] - s[2]];
            const a11 = dot(su, su);
            const a12 = dot(su, sv);
            const a22 = dot(sv, sv);
            const det = a11 * a22 - a12 * a12;
            if (!(a11 > 0) || !(a22 > 0) || !(det > 1e-20 * a11 * a22)) return null; // singulární místo plochy
            const b1 = dot(su, rr);
            const b2 = dot(sv, rr);
            const du = (a22 * b1 - a12 * b2) / det;
            const dv = (a11 * b2 - a12 * b1) / det;
            u += du;
            v += dv;
            last = Math.abs(du) * Math.sqrt(a11) + Math.abs(dv) * Math.sqrt(a22);
          }
          if (!(last < 1e-10)) return null;
          sa.D2(u, v, S, Su, Sv, Suu, Svv, Suv);
          const s = xyz(S);
          const su = xyz(Su);
          const sv = xyz(Sv);
          const suu = xyz(Suu);
          const svv = xyz(Svv);
          const suv = xyz(Suv);
          c3.D2(side ? t + side * 1e-11 * (b - a) : t, P, V, W);
          const c1 = xyz(V);
          const c2v = xyz(W);
          const a11 = dot(su, su);
          const a12 = dot(su, sv);
          const a22 = dot(sv, sv);
          const det = a11 * a22 - a12 * a12;
          const solve = (w: V3): UV => {
            const b1 = dot(su, w);
            const b2 = dot(sv, w);
            return [(a22 * b1 - a12 * b2) / det, (a11 * b2 - a12 * b1) / det];
          };
          const [du, dv] = solve(c1);
          const rest: V3 = [0, 1, 2].map((i) => c2v[i] - suu[i] * du * du - 2 * suv[i] * du * dv - svv[i] * dv * dv) as V3;
          const [au, av] = solve(rest);
          return { u, v, d: [du, dv], a: [au, av], gap: dist(pt, s), g: [a11, a12, a22] };
        };
        // zlomy: intervaly spojitosti C2 3D křivky a staré p-křivky – tam uzel C0 (jednostranné derivace)
        const brk = new Set<number>([a, b]);
        for (const cur of [c3, c2]) {
          const n = cur.NbIntervals(C2) as number;
          if (n > 1 && n < 2000) {
            const arr = keep(new o.NCollection_Array1_double(1, n + 1));
            cur.Intervals(arr, C2);
            for (let i = 2; i <= n; i++) brk.add(arr.Value(i));
          }
        }
        const breaks = [...brk].filter((t) => t >= a && t <= b).sort((x, y) => x - y).filter((t, i, s) => i === 0 || t - s[i - 1] > 1e-9 * (b - a));
        breaks[breaks.length - 1] = b;
        type Node = { t: number; u: number; v: number; dl: UV; dr: UV; al: UV; ar: UV; c0: boolean; gap: number };
        const node = (t: number, c0: boolean, guess: UV): Node | null => {
          if (!c0) {
            const q = proj(t, guess, t === a ? 1 : t === b ? -1 : 0);
            return q && { t, u: q.u, v: q.v, dl: q.d, dr: q.d, al: q.a, ar: q.a, c0, gap: q.gap };
          }
          const ql = proj(t, guess, -1);
          const qr = ql && proj(t, [ql.u, ql.v], 1);
          return ql && qr && { t, u: ql.u, v: ql.v, dl: ql.d, dr: qr.d, al: ql.a, ar: qr.a, c0, gap: ql.gap };
        };
        /** Bézierovy póly kvintického Hermitova úseku (hodnota, 1. a 2. derivace na obou koncích) */
        const bez = (n0: Node, n1: Node): UV[] => {
          const h = n1.t - n0.t;
          const q = (p: [number, number], d: UV, dd: UV, c1: number, c2: number): UV => [p[0] + c1 * d[0] + c2 * dd[0], p[1] + c1 * d[1] + c2 * dd[1]];
          const p0: UV = [n0.u, n0.v];
          const p1: UV = [n1.u, n1.v];
          return [p0, q(p0, n0.dr, n0.ar, h / 5, 0), q(p0, n0.dr, n0.ar, (2 * h) / 5, (h * h) / 20), q(p1, n1.dl, n1.al, (-2 * h) / 5, (h * h) / 20), q(p1, n1.dl, n1.al, -h / 5, 0), p1];
        };
        const herm = (n0: Node, n1: Node, s: number): UV => {
          const B = bez(n0, n1);
          const z = 1 - s;
          const w = [z ** 5, 5 * s * z ** 4, 10 * s * s * z ** 3, 10 * s ** 3 * z * z, 5 * s ** 4 * z, s ** 5];
          return [w.reduce((x, wi, i) => x + wi * B[i][0], 0), w.reduce((x, wi, i) => x + wi * B[i][1], 0)];
        };
        // uzly: zlomy a půlky intervalů, zbytek dodá půlení; geometrická mezera nad ACCEPT = p-křivka nepomůže (setback)
        let why = "";
        let nodes: Node[] = [];
        for (let i = 0; i < breaks.length && !why; i++) {
          const t = breaks[i];
          if (i > 0) {
            const t1 = breaks[i - 1];
            const tj = (t1 + t) / 2;
            const n = node(tj, false, old(tj));
            if (n) nodes.push(n);
            else why = "průmět";
          }
          const n = !why && node(t, i > 0 && i < breaks.length - 1, old(t));
          if (n) nodes.push(n);
          else why ||= "průmět";
        }
        const gap = Math.max(0, ...nodes.map((n) => n.gap));
        if (!why && gap > ACCEPT) why = `mezera 3D křivka–plocha ${gap.toExponential(2)} mm`;
        // adaptivní půlení úseků, dokud se Hermite od průmětu neliší o víc než TARGET
        const good = new Map<Node, Node>(); // úseky, které už vyhověly – znovu se neměří
        for (let round = 0; !why; round++) {
          const next: Node[] = [nodes[0]];
          let split = 0;
          for (let i = 1; i < nodes.length && !why; i++) {
            const n0 = nodes[i - 1];
            const n1 = nodes[i];
            if (good.get(n1) === n0) {
              next.push(n1);
              continue;
            }
            let err = 0;
            for (const s of [0.25, 0.5, 0.75]) {
              const [hu, hv] = herm(n0, n1, s);
              const q = proj(n0.t + (n1.t - n0.t) * s, [hu, hv]);
              if (!q) {
                why = "průmět";
                break;
              }
              const du = hu - q.u;
              const dv = hv - q.v;
              err = Math.max(err, Math.sqrt(Math.max(0, du * du * q.g[0] + 2 * du * dv * q.g[1] + dv * dv * q.g[2])));
            }
            if (!why && err > TARGET) {
              const nm = node((n0.t + n1.t) / 2, false, herm(n0, n1, 0.5));
              if (nm) {
                next.push(nm);
                split++;
              } else why = "průmět";
            } else good.set(n1, n0);
            next.push(n1);
          }
          if (why) break;
          nodes = next;
          if (!split) break;
          if (nodes.length > MAX_SEG || round > 40) why = `úseků ${nodes.length}`;
        }
        if (why) {
          dbg?.(`e${k}: ${why} (odchylka ${dev0.toExponential(2)} mm)`);
          failed.add(k);
          continue;
        }
        // B-splajn stupně 5 z Bézierových úseků: vnitřní uzly násobnosti 5 (úseky navazují v hodnotě; derivace 1. a 2. řádu
        // sedí z Hermitových dat – mimo zlomy 3D křivky je tedy křivka C2), krajní 6
        const poles: UV[] = [];
        const knots: number[] = nodes.map((n) => n.t);
        const mults: number[] = nodes.map((_, i) => (i === 0 || i === nodes.length - 1 ? 6 : 5));
        for (let i = 1; i < nodes.length; i++) poles.push(...bez(nodes[i - 1], nodes[i]).slice(i === 1 ? 0 : 1));
        const pa = keep(new o.NCollection_Array1_gp_Pnt2d(1, poles.length));
        poles.forEach(([u, v], i) => {
          const p = new o.gp_Pnt2d(u, v);
          pa.SetValue(i + 1, p);
          p.delete();
        });
        const ka = keep(new o.NCollection_Array1_double(1, knots.length));
        knots.forEach((x, i) => ka.SetValue(i + 1, x));
        const ma = keep(new o.NCollection_Array1_int(1, mults.length));
        mults.forEach((x, i) => ma.SetValue(i + 1, x));
        const bs = keep(new o.Geom2d_BSplineCurve(pa, ka, ma, 5, false));
        // ověření hustě (6 bodů na úsek): odchylka 3D křivky od plochy přes novou p-křivku
        let dev1 = 0;
        const at = (t: number) => (bs.D0(t, P2), dist(C(t), SF(P2.X(), P2.Y())));
        for (let i = 1; i < nodes.length; i++) for (let j = 0; j < 6; j++) dev1 = Math.max(dev1, at(nodes[i - 1].t + ((nodes[i].t - nodes[i - 1].t) * j) / 6));
        dev1 = Math.max(dev1, at(b));
        if (!(dev1 < ACCEPT) || !(dev1 < dev0)) {
          dbg?.(`e${k}: po zpřesnění ${dev1.toExponential(2)} mm (před ${dev0.toExponential(2)})`);
          failed.add(k);
          continue;
        }
        dbg?.(`e${k}: úseků ${nodes.length - 1}, zlomů ${breaks.length - 2}; odchylka ${dev0.toExponential(2)} → ${dev1.toExponential(2)} mm`);
        const probe = [0.13, 0.3, 0.5, 0.71, 0.89].map((x) => a + (b - a) * x);
        fits.push({ text: o.GeomToolsWrapper.Write(bs), dev1, edge: k, at: probe, uv: probe.map(old) });
      }
    }
    // --- průsečnice: hrana dvou ploch s geometrickou mezerou nad ACCEPT (3D křivka booleovské operace leží od ploch
    // dál než 1e-7) – nová 3D křivka i obě p-křivky z přesných bodů průsečnice (Newton na obou plochách v normálové rovině
    // staré 3D křivky; 1. a 2. derivace z derivací ploch), kvintický Hermite, adaptivně do TARGET ---
    const xfits = interFits(edgeFail, uses, edges, keep, dbg, opt?.touch ? TOUCH_GAP : 0);
    for (const x of xfits) {
      for (let i = fits.length - 1; i >= 0; i--) if (fits[i].edge === x.edge) fits.splice(i, 1);
      devBefore = Math.max(devBefore, x.dev0);
    }
    if (!fits.length && !xfits.length) return null;
    // --- úprava textu BREP ---
    const lines = (o.BRepToolsWrapper.Write(shape.wrapped) as string).split("\n");
    const iC2 = lines.findIndex((l) => /^Curve2ds \d+\s*$/.test(l));
    const iC3 = lines.findIndex((l) => /^Curves \d+\s*$/.test(l));
    const iTS = lines.findIndex((l) => /^TShapes \d+\s*$/.test(l));
    if (iC2 < 0 || iC3 < iC2 || iTS < iC3) return null;
    const n2 = Number(lines[iC2].trim().split(/\s+/)[1]);
    const entries = splitCurve2ds(lines.slice(iC2 + 1, iC3).join(" ").split(/\s+/).filter(Boolean), n2);
    const eds = entries && edRecords(lines, iTS + 1);
    if (!entries || !eds || eds.length !== edges.length) {
      dbg?.(`text BREP: záznamů hran ${eds?.length ?? "?"} × hran ${edges.length}`);
      return null;
    }
    // pořadí záznamů = pořadí hran: tolerance v hlavičce záznamu musí sedět
    for (const k of new Set(fits.map((f) => f.edge))) {
      const tol = Number(lines[eds[k].header].trim().split(/\s+/)[0]);
      if (!(Math.abs(tol - tols[k]) <= 1e-12 + 1e-9 * tols[k])) return null;
    }
    const curveCache = new Map<number, any>();
    const curveOf = (idx: number): any => {
      if (!curveCache.has(idx)) curveCache.set(idx, keep(o.GeomToolsWrapper.Read(entries[idx - 1] + " \n")));
      return curveCache.get(idx);
    };
    const added: string[] = [];
    const newTol = new Map<number, number>();
    const iP3 = lines.findIndex((l) => /^Polygon3D \d+\s*$/.test(l));
    const n3 = Number(lines[iC3].trim().split(/\s+/)[1]);
    const added3: string[] = [];
    const xok = new Set<number>();
    for (const x of iP3 > iC3 && iTS > iP3 ? xfits : []) {
      // 3D křivka hrany (řádek „1 c3 loc f l“ bez vlastního umístění) a obě p-křivky (shoda v 5 bodech) – vše, nebo nic
      const reps = eds[x.edge].reps;
      const r3 = reps.filter((li) => lines[li].trim().split(/\s+/)[0] === "1");
      if (r3.length !== 1 || lines[r3[0]].trim().split(/\s+/)[2] !== "0") {
        dbg?.(`e${x.edge}: 3D křivka v záznamu nenalezena`);
        continue;
      }
      const hitsAll = x.pcs.map((pc) => {
        const hits: { line: number; slot: number }[] = [];
        for (const li of reps) {
          const tk = lines[li].trim().split(/\s+/);
          if (tk[0] !== "2") continue;
          const idx = parseInt(tk[1], 10);
          if (!(idx >= 1 && idx <= n2)) continue;
          const c = curveOf(idx);
          if (pc.at.every((t, j) => (c.D0(t, P2), Math.hypot(P2.X() - pc.uv[j][0], P2.Y() - pc.uv[j][1]) <= 1e-9 * (1 + Math.hypot(pc.uv[j][0], pc.uv[j][1]))))) hits.push({ line: li, slot: 1 });
        }
        return hits;
      });
      if (hitsAll.some((h, j) => !h.length && !x.pcs[j].plane) || new Set(hitsAll.flat().map((h) => h.line)).size !== hitsAll.flat().length) {
        dbg?.(`e${x.edge}: p-křivky průsečnice v záznamu nenalezeny`);
        continue;
      }
      const tk3 = lines[r3[0]].trim().split(/\s+/);
      tk3[1] = String(n3 + added3.length + 1);
      lines[r3[0]] = `${tk3[0]}  ${tk3.slice(1).join(" ")}`;
      added3.push(x.c3);
      x.pcs.forEach((pc, j) => {
        if (!hitsAll[j].length) return; // rovina bez zápisu – promítne se nová 3D křivka
        const idx = n2 + added.length + 1;
        added.push(pc.text.trimEnd());
        for (const h of hitsAll[j]) {
          const tk = lines[h.line].trim().split(/\s+/);
          tk[h.slot] = String(idx);
          lines[h.line] = `${tk[0]}  ${tk.slice(1).join(" ")}`;
        }
      });
      newTol.set(x.edge, x.dev1);
      xok.add(x.edge);
      edgeFail.delete(x.edge);
    }
    for (const f of fits) {
      // reprezentace hrany se starou p-křivkou (shoda v 5 bodech); může jich být víc – táž křivka na geometricky téže
      // ploše (zbytek po booleovské operaci), pak dostanou novou všechny
      const hits: { line: number; slot: number }[] = [];
      for (const li of eds[f.edge].reps) {
        const tk = lines[li].trim().split(/\s+/);
        for (const slot of tk[0] === "2" ? [1] : tk[0] === "3" ? [1, 2] : []) {
          const idx = parseInt(tk[slot], 10);
          if (!(idx >= 1 && idx <= n2)) continue;
          const c = curveOf(idx);
          const same = f.at.every((t, j) => {
            c.D0(t, P2);
            const [u, v] = f.uv[j];
            return Math.hypot(P2.X() - u, P2.Y() - v) <= 1e-9 * (1 + Math.hypot(u, v));
          });
          if (same) hits.push({ line: li, slot });
        }
      }
      if (!hits.length) {
        dbg?.(`e${f.edge}: p-křivka v záznamu nenalezena`);
        edgeFail.add(f.edge);
        continue;
      }
      const idx = n2 + added.length + 1;
      added.push(f.text.trimEnd());
      for (const h of hits) {
        const tk = lines[h.line].trim().split(/\s+/);
        tk[h.slot] = tk[h.slot].replace(/^\d+/, String(idx));
        lines[h.line] = `${tk[0]}  ${tk.slice(1).join(" ")}`;
      }
      newTol.set(f.edge, Math.max(newTol.get(f.edge) ?? 0, f.dev1));
    }
    if (!added.length) return null;
    if (added3.length) lines[iC3] = `Curves ${n3 + added3.length}`;
    // tolerance zpřesněných hran: skutečná odchylka ×1,5 (nejméně 1e-7), jen u hran, kde se zpřesnilo vše
    for (const [k, d] of newTol) {
      const tl = Math.max(1e-7, d * 1.5);
      if (edgeFail.has(k) || tl >= tols[k]) continue;
      const tk = lines[eds[k].header].trim().split(/\s+/);
      tk[0] = String(tl);
      lines[eds[k].header] = ` ${tk.join(" ")}`;
    }
    lines[iC2] = `Curve2ds ${n2 + added.length}`;
    const text = [...lines.slice(0, iC3), ...added, ...lines.slice(iC3, added3.length ? iP3 : lines.length), ...added3, ...(added3.length ? lines.slice(iP3) : [])].join("\n");
    // zjednodušení by posun uprostřed hrany (TOUCH_GAP) vyhladilo
    const slim = xfits.some((x) => x.touch) ? null : slimBrep(text, SLIM_TOL);
    if (slim) dbg?.(`zjednodušeno hran ${slim.edges}: řídicích bodů ${slim.before} → ${slim.after}`);
    let raw: any = slim?.edges ? readValid(o, slim.text) : null;
    const slimmed = raw !== null;
    try {
      raw ??= o.BRepToolsWrapper.Read(text);
    } catch {
      raw = null;
    }
    if (!raw || raw.IsNull()) return null;
    const devAfter = Math.max(slimmed ? 2 * SLIM_TOL : 0, ...fits.map((f) => f.dev1), ...xfits.filter((x) => xok.has(x.edge)).map((x) => x.dev1));
    return { shape: r.cast(raw) as r.AnyShape, edges: newTol.size, pcurves: added.length, curves3d: added3.length, devBefore, devAfter, failed: edgeFail.size, ms: Date.now() - t0 };
  } catch (e) {
    dbg?.(String(e));
    return null;
  } finally {
    for (const x of trash) {
      try {
        x.delete();
      } catch (bug0) {
        noteBug(bug0, "step-pcurves.refinePcurves");
        /* už uvolněno */
      }
    }
  }
}

/** tvar z textu BREP, jen když se načte a je platný */
function readValid(o: any, text: string): any {
  let raw: any = null;
  let ok = false;
  try {
    raw = o.BRepToolsWrapper.Read(text);
    if (raw.IsNull()) return null;
    const check = new o.BRepCheck_Analyzer(raw, true, false);
    try {
      ok = check.IsValid();
    } finally {
      check.delete();
    }
  } catch (bug0) {
    noteBug(bug0, "step-pcurves.readValid");
  }
  if (ok) return raw;
  raw?.delete();
  return null;
}

/** Značka zpřesnění v hlavičce STEP (FILE_DESCRIPTION) – strojově čitelná, kontrola exportu ji přečte zpět. */
const TAG = "MCAD pcurve-refine";

/** Přidá do FILE_DESCRIPTION záznam o zpřesnění p-křivek (hrany, p-křivky, odchylka před/po v mm). */
export function markStepRefine(bytes: Uint8Array, ref: Pick<PcurveRefine, "edges" | "pcurves" | "devBefore" | "devAfter"> & { curves3d?: number }): Uint8Array {
  const head = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 4096)));
  const m = /FILE_DESCRIPTION\(\('((?:[^']|'')*)'\)/.exec(head);
  if (!m) return bytes;
  const note = `${TAG} edges=${ref.edges} pcurves=${ref.pcurves} dev-before=${ref.devBefore.toExponential(2)} dev-after=${ref.devAfter.toExponential(2)} mm${ref.curves3d ? ` curves3d=${ref.curves3d}` : ""}`;
  const at = m.index + m[0].length - 1; // před „)“ seznamu popisů
  const enc = new TextEncoder();
  const pre = enc.encode(head.slice(0, at));
  const ins = enc.encode(`,'${note}'`);
  const out = new Uint8Array(bytes.length + ins.length);
  out.set(bytes.subarray(0, pre.length), 0);
  out.set(ins, pre.length);
  out.set(bytes.subarray(pre.length), pre.length + ins.length);
  return out;
}

export type StepRefineNote = { edges: number; pcurves: number; devBefore: number; devAfter: number; curves3d: number };

/** Záznam o zpřesnění p-křivek z hlavičky STEP (markStepRefine), nebo null. */
export function readStepRefine(bytes: Uint8Array): StepRefineNote | null {
  const head = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 4096)));
  const m = /MCAD pcurve-refine edges=(\d+) pcurves=(\d+) dev-before=([0-9.eE+-]+) dev-after=([0-9.eE+-]+) mm(?: curves3d=(\d+))?/.exec(head);
  return m ? { edges: Number(m[1]), pcurves: Number(m[2]), devBefore: Number(m[3]), devAfter: Number(m[4]), curves3d: Number(m[5] ?? 0) } : null;
}

/** Přesnost uvedená v souboru STEP (UNCERTAINTY_MEASURE_WITH_UNIT v mm), nebo null. */
export function readStepUncertainty(bytes: Uint8Array): number | null {
  const re = /UNCERTAINTY_MEASURE_WITH_UNIT\(\s*LENGTH_MEASURE\(\s*([0-9.eE+-]+)\s*\)/g;
  const tail = new TextDecoder().decode(bytes.subarray(Math.max(0, bytes.length - 65536)));
  const text = re.test(tail) ? tail : new TextDecoder().decode(bytes);
  re.lastIndex = 0;
  // sestava: kontext na každé těleso – rozhoduje největší
  let max: number | null = null;
  for (const m of text.matchAll(re)) {
    const v = Number(m[1]);
    if (Number.isFinite(v)) max = Math.max(max ?? 0, v);
  }
  return max;
}
