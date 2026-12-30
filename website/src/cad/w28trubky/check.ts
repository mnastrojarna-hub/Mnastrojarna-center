/**
 * TR28-03 – jde trubka ohnout? Čistý výpočet; každý nález má radu a zdroj hodnoty. Meze jsou nastavitelné v údajích prvku.
 *
 * Zdroje mezí (texty norem se nekopírují):
 * - R ≥ 3·D: NASA PD-ED-1224 „Design considerations for fluid tubing systems“, https://extapps.ksc.nasa.gov/Reliability/Documents/Preferred_Practices/1224.pdf ;
 *   Machine Design „A quick course in bending tubes“, https://www.machinedesign.com/archive/article/21818735/a-quick-course-in-bending-tubes
 * - rovný kus mezi ohyby: Lister Tube, Tube Bending Size Guide – aspoň R, https://www.listertube.com/links/tube-bending-size-guide ;
 *   The Fabricator, Tips on designing tubular parts for bending – 2 až 3× D (ověřeno jen z výtahu vyhledávače)
 * - ovalita nejvýš 8 %: PFI ES-24 (ověřeno jen z výtahu vyhledávače); předpis zakázky může chtít méně
 * - stěna před ohybem 1,06 / 1,08 / 1,14 / 1,25 × potřebná pro R = 6 / 5 / 4 / 3 D: UFGS tab. 5-4 a PFI ES-24, https://ufgscriteria.tpub.com/4_159_01/4_159_010224.htm
 * - ztenčení: viz bender.ts. Hranici D/s, od které je nutný trn, se ověřit nepodařilo – MCAD ji nevymýšlí a jen ji připomene.
 */
import { fmt } from "../agent-asm";
import { tr } from "../i18n";
import type { MassSource } from "../mass-model";
import type { Vec3 } from "../types";
import { benderOf, setAngle, wallAt, type Bender } from "./bender";
import { endUse } from "./ends";
import { spin, tubePath } from "./path";
import { toXyz, type Lra } from "./lra";
import type { TubeSpec } from "./spec";

export type Level = "bad" | "warn" | "info";
export type TubeFinding = { id: string; level: Level; what: string; why: string; fix: string; src: string };
export const SRC = {
  radius: () => "NASA PD-ED-1224; Machine Design",
  straight: () => "Lister Tube; The Fabricator",
  oval: () => "PFI ES-24",
  wall: () => "UFGS 5-4 / PFI ES-24",
  thin: () => tr("Tube Form Solutions – odhad"),
  own: () => tr("nastaveno v údajích trubky"),
  geom: () => tr("výpočet z tvaru"),
};

/** potřebné zesílení stěny před ohybem podle R/D (mezi hodnotami přímkou, pod 3 D neznámé) */
export function wallFactor(rd: number): number | null {
  const T: [number, number][] = [[3, 1.25], [4, 1.14], [5, 1.08], [6, 1.06]];
  if (rd < 3 - 1e-9) return null;
  if (rd >= 6) return 1.06;
  const i = T.findIndex((x) => rd <= x[0]);
  if (i <= 0) return T[0][1];
  const [a, b] = [T[i - 1], T[i]];
  return a[1] + ((b[1] - a[1]) * (rd - a[0])) / (b[0] - a[0]);
}
/** rozměr průřezu v rovině ohybu podél směru `n` (šířka obrysu ve směru od osy ohybu) */
function depthOf(spec: TubeSpec, turn: number): number {
  if (spec.sec.kind === "round") return spec.sec.w;
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const q = spec.sec.outer.flatMap((g) => [g.a, ...(g.kind === "arc" ? [g.m] : [])]).map((p) => p[1] * c - p[0] * s);
  return Math.max(...q) - Math.min(...q);
}
const R2 = (v: number) => fmt(Math.round(v * 100) / 100);

export function checkTube(spec: TubeSpec, mat: MassSource): { findings: TubeFinding[]; bender: Bender } {
  const b = benderOf(spec, mat);
  const out: TubeFinding[] = [];
  const add = (level: Level, id: string, what: string, why: string, fix: string, src: string) => void out.push({ id, level, what, why, fix, src });
  const { mach, sec } = spec;
  const rows = b.lra.rows;
  // natočení průřezu proti rovině ohybu se sčítá z tabulky ohybů
  let turn = (-spec.roll * Math.PI) / 180;
  const depth = rows.map((r) => {
    turn += (r.r * Math.PI) / 180;
    return { d: depthOf(spec, turn), skew: Math.abs(Math.sin(2 * turn)) };
  });
  rows.forEach((r, i) => {
    const D = depth[i].d;
    const rd = r.R / D;
    const n = i + 1;
    if (r.R <= D / 2 + 1e-9) add("bad", "radius", tr("Ohyb {0}: poloměr {1} je menší než polovina trubky ({2})", n, R2(r.R), R2(D / 2)), tr("trubka by na vnitřní straně prošla sama sebou"), tr("zvětšit poloměr aspoň na {0}", R2(mach.minRD * D)), SRC.geom());
    else if (rd < mach.minRD - 1e-9) add(rd < 1.5 ? "bad" : "warn", "radius", tr("Ohyb {0}: R{1} je jen {2}× rozměr trubky", n, R2(r.R), R2(rd)), tr("pod {0}× se trubka bez zvláštních nástrojů zplošťuje a zvlní", R2(mach.minRD)), tr("zvětšit poloměr aspoň na R{0}, nebo potvrdit u ohýbačky trn a změnit mez v údajích trubky", R2(mach.minRD * D)), mach.minRD === 3 ? SRC.radius() : SRC.own());
    if (sec.kind !== "round" && depth[i].skew > 0.02) add("bad", "skew", tr("Ohyb {0}: hranatý průřez se ohýbá přes roh", n), tr("segment i čelist drží jen rovné strany, průřez by se zkroutil"), tr("natočení roviny ohybu změnit na násobek 90°"), SRC.geom());
    if (sec.t > 0 && r.R > D / 2) {
      const w = wallAt(D, sec.t, r.R);
      if (mach.tMin > 0) {
        if (w.out < mach.tMin - 1e-9) add("bad", "thin", tr("Ohyb {0}: vnější stěna se ztenčí asi na {1} mm, potřeba je {2}", n, R2(w.out), R2(mach.tMin)), tr("protažení vnější strany asi {0} % (odhad)", R2(100 * w.elong)), tr("vzít stěnu aspoň {0} mm, nebo zvětšit poloměr na R{1}", R2(mach.tMin * (1 + D / (2 * r.R))), sec.t > mach.tMin ? R2(D / 2 / (sec.t / mach.tMin - 1)) : "–"), SRC.thin());
        const k = wallFactor(rd);
        if (k && sec.t < k * mach.tMin - 1e-9 && w.out >= mach.tMin - 1e-9) add("warn", "wall", tr("Ohyb {0}: stěna {1} mm je pod doporučením {2} mm", n, R2(sec.t), R2(k * mach.tMin)), tr("pro R = {0}·D se doporučuje polotovar {1}× silnější než potřebná stěna", R2(rd), R2(k)), tr("vzít silnější stěnu, nebo větší poloměr"), SRC.wall());
      }
    }
  });
  // rovné kusy pro čelist
  if (rows.length) {
    const need = (i: number) => (mach.clamp > 0 ? mach.clamp : Math.max(2 * depth[i].d, rows[i].R));
    const src = mach.clamp > 0 ? SRC.own() : SRC.straight();
    rows.forEach((r, i) => {
      if (i === 0) return;
      const nd = need(i);
      if (r.l < nd - 1e-6) add("bad", "straight", tr("Mezi ohyby {0} a {1} je rovný kus jen {2} mm", i, i + 1, R2(r.l)), tr("čelist ohýbačky potřebuje chytit aspoň {0} mm", R2(nd)), rows[i - 1].R === r.R && r.l < 1e-6 ? tr("spojit oba ohyby v jeden, oddálit je, nebo použít vícepatrové nástroje") : tr("oddálit ohyby o {0} mm, nebo zapsat skutečnou délku čelisti", R2(nd - r.l)), src);
    });
    // první kus chytá čelist, za posledním ohybem musí zbýt kus na dotažení
    const first = b.feed.rows[0].l;
    if (first < need(0) - 1e-6) add("warn", "clamp", tr("Začátek trubky má rovně jen {0} mm", R2(first)), tr("čelist potřebuje chytit aspoň {0} mm", R2(need(0))), tr("přidat přídavek na začátku {0} mm a po ohnutí ho odříznout", R2(need(0) - first + mach.allowA)), src);
    const lastNeed = depth[rows.length - 1].d;
    if (b.feed.last < lastNeed - 1e-6) add("warn", "clamp", tr("Konec trubky má za posledním ohybem jen {0} mm", R2(b.feed.last)), tr("bez rovného kusu délky aspoň jedné trubky ({0} mm) ohyb nejde dotáhnout do konce", R2(lastNeed)), tr("přidat přídavek na konci {0} mm a po ohnutí ho odříznout", R2(lastNeed - b.feed.last + mach.allowB)), tr("odhad MCADu, závisí na stroji"));
  }
  // konce nesmí do ohybu
  for (const s of ["a", "b"] as const) {
    const seg = spec.path.segs[s === "a" ? 0 : spec.path.segs.length - 1];
    const free = seg.kind === "line" ? seg.len : 0;
    const use = endUse(spec, s);
    if (use > free + 1e-6) add("bad", "end", tr("{0}: úprava konce zasahuje do ohybu", s === "a" ? tr("Začátek") : tr("Konec")), tr("potřebuje {0} mm rovně, je tam {1} mm", R2(use), R2(free)), tr("prodloužit rovný konec o {0} mm", R2(use - free)), SRC.geom());
  }
  // díry v ohybu
  let at = 0;
  let n = 0;
  for (const s of spec.path.segs) {
    if (s.kind === "bend") {
      n++;
      spec.holes.forEach((h, i) => {
        if (h.at + h.d / 2 > at - 1e-9 && h.at - h.d / 2 < at + s.len + 1e-9) add("warn", "hole", tr("Díra {0} (Ø{1}) leží v ohybu {2}", i + 1, R2(h.d), n), tr("díra vrtaná před ohnutím se protáhne a trubka se v ní zlomí"), tr("vrtat až po ohnutí podle polohy ve výpisu, nebo ji posunout do rovného kusu"), SRC.geom());
      });
    }
    at += s.len;
  }
  // ovalita: bez zkoušky se neodhaduje
  if (mach.ovTest > mach.ovMax + 1e-9) add("bad", "oval", tr("Naměřená ovalita {0} % je nad mezí {1} %", R2(mach.ovTest), R2(mach.ovMax)), tr("ovalita = (největší − nejmenší průměr) / průměr"), tr("použít trn, větší poloměr nebo silnější stěnu"), mach.ovMax === 8 ? SRC.oval() : SRC.own());
  // délka tyče
  if (mach.stock > 0 && b.blank > mach.stock + 1e-6) add("bad", "stock", tr("Polotovar {0} mm je delší než tyč {1} mm", R2(b.blank), R2(mach.stock)), tr("z jedné tyče trubku neohnete"), tr("rozdělit trubku a svařit v rovném kusu, nebo zadat delší tyč"), SRC.own());
  const hit = selfHit(spec);
  if (hit) add("bad", "self", tr("Trubka narazí sama do sebe: {0} mm a {1} mm od začátku", R2(hit.a), R2(hit.b)), tr("osy jsou od sebe jen {0} mm, potřeba je víc než {1}", R2(hit.d), R2(hit.need)), tr("body dráhy posunout aspoň o {0} mm od sebe", R2(hit.need - hit.d)), SRC.geom());
  if (mach.floor > 0 || mach.bed > 0) {
    const h = machineHit(spec, b);
    if (h) add("bad", "machine", h.what === "floor" ? tr("Při ohybu {0} narazí ohnutý konec do podlahy", h.bend) : tr("Při ohybu {0} narazí ohnutý konec do stroje", h.bend), h.what === "floor" ? tr("konec klesne {0} mm pod osu ohýbačky, volno je {1} mm", R2(h.v), R2(mach.floor)) : tr("konec zasáhne do pruhu ± {0} mm kolem osy stroje za ohýbací hlavou", R2(mach.bed)), tr("začít ohýbat z druhého konce, zkrátit rovný kus, nebo trubku rozdělit"), SRC.own());
  }
  // co kontrola neví
  if (sec.t > 0 && sec.kind === "round" && rows.length) add("info", "mandrel", tr("D/s = {0}, nejmenší R/D = {1}", R2(sec.w / sec.t), R2(Math.min(...rows.map((r, i) => r.R / depth[i].d)))), tr("podle těchto dvou čísel volí dodavatel nástrojů trn; obecnou mez MCAD ověřenou nemá"), tr("poslat obě čísla ohýbačce"), "The Fabricator");
  if (rows.length && !(mach.floor > 0 || mach.bed > 0)) add("info", "machine", tr("Kolize s ohýbačkou se nehlídá"), tr("nejsou zadané rozměry stroje"), tr("doplnit výšku osy nad podlahou a poloviční šířku stroje"), SRC.own());
  if (rows.length && !mach.ovTest) add("info", "oval", tr("Ovalita se neodhaduje"), tr("závisí na nástroji a trnu"), tr("změřit zkušební kus a zapsat naměřenou hodnotu, mez je {0} %", R2(mach.ovMax)), mach.ovMax === 8 ? SRC.oval() : SRC.own());
  const rank = { bad: 0, warn: 1, info: 2 };
  return { findings: out.sort((x, y) => rank[x.level] - rank[y.level]), bender: b };
}

type P = { p: Vec3; at: number };
/** body osy po dílcích nejvýš `step` */
function axisPoints(path: TubeSpec["path"], step: number): P[] {
  const out: P[] = [];
  let l = 0;
  for (const s of path.segs) {
    const n = Math.max(1, Math.ceil(s.len / step));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      out.push({ at: l + s.len * t, p: s.kind === "line" ? (s.from.map((x, k) => x + s.dir[k] * s.len * t) as Vec3) : (spin(s.at.map((x, k) => x - s.center[k]) as Vec3, s.axis, s.angle * t).map((x, k) => x + s.center[k]) as Vec3) });
    }
    l += s.len;
  }
  const e = path.segs[path.segs.length - 1];
  out.push({ at: l, p: e.kind === "line" ? (e.from.map((x, k) => x + e.dir[k] * e.len) as Vec3) : (spin(e.at.map((x, k) => x - e.center[k]) as Vec3, e.axis, e.angle).map((x, k) => x + e.center[k]) as Vec3) });
  return out;
}
/** nejmenší vzdálenost dvou úseček */
function segDist(a: Vec3, b: Vec3, c: Vec3, d: Vec3): number {
  const S = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const D = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const [u, v, w] = [S(b, a), S(d, c), S(a, c)];
  const [A, B, C, E, F] = [D(u, u), D(u, v), D(v, v), D(u, w), D(v, w)];
  const cl = (x: number) => Math.min(1, Math.max(0, x));
  const den = A * C - B * B;
  let s = den > 1e-12 ? cl((B * F - C * E) / den) : 0;
  const t = cl(C > 0 ? (B * s + F) / C : 0);
  s = cl(A > 0 ? (B * t - E) / A : 0);
  return Math.hypot(...[0, 1, 2].map((k) => w[k] + s * u[k] - t * v[k]));
}
/** kolize se sebou: dvě místa dál než obchvat po ose, přesto blíž než tloušťka trubky */
function selfHit(spec: TubeSpec): { a: number; b: number; d: number; need: number } | null {
  const need = spec.sec.kind === "round" ? spec.sec.w : Math.min(spec.sec.w, spec.sec.h);
  const pts = axisPoints(spec.path, Math.max(need / 4, spec.path.length / 800));
  // sousední místa jsou blízko vždy: hledá se jen za úsekem, po kterém se dráha mohla otočit zpět
  const skip = Math.PI * need * 0.5 + need;
  let best: { a: number; b: number; d: number; need: number } | null = null;
  for (let i = 0; i + 1 < pts.length; i++)
    for (let j = i + 1; j + 1 < pts.length; j++) {
      if (pts[j].at - pts[i + 1].at < skip) continue;
      const d = segDist(pts[i].p, pts[i + 1].p, pts[j].p, pts[j + 1].p);
      if (d < need - 1e-6 && (!best || d < best.d)) best = { a: pts[i].at, b: pts[j].at, d, need };
    }
  return best;
}
/**
 * Průběh ohýbání: polotovar leží podél −X, ohýbací segment u počátku, rovina ohybu vodorovná. Ohnutá část jde dopředu a při
 * ohybu se otočí o jeho úhel. Hlídá se podlaha (výška osy) a pruh stroje za hlavou (|y| < polovina šířky, x < −R).
 */
function machineHit(spec: TubeSpec, b: Bender): { bend: number; what: "floor" | "bed"; v: number } | null {
  const rows = b.feed.rows;
  const { floor, bed } = spec.mach;
  const r = Math.max(spec.sec.w, spec.sec.h) / 2;
  for (let i = 0; i < rows.length; i++) {
    // hotová část před ohybem i: ohyby 0…i−1 čtené pozpátku od místa ohybu dopředu
    const rev: Lra = { rows: [], last: rows[0].l };
    for (let k = i - 1; k >= 0; k--) rev.rows.push({ l: rows[k + 1].l, r: k === i - 1 ? 0 : rows[k + 1].r, a: rows[k].a, R: rows[k].R });
    // osa předchozího ohybu je proti rovině ohybu i natočená o R(i)
    const axis = spin([0, 0, 1], [1, 0, 0], rev.rows.length ? (rows[i].r * Math.PI) / 180 : 0);
    const pts = rev.rows.length ? axisPoints(tubePath(toXyz(rev, { p: [0, 0, 0], d: [1, 0, 0], axis }), 1e9, 0), Math.max(5, r)).map((q) => q.p) : ([[0, 0, 0], [rev.last, 0, 0]] as Vec3[]);
    const R = rows[i].R;
    const steps = Math.max(2, Math.ceil(setAngle(b.spring, rows[i]) / 5));
    for (let k = 0; k <= steps; k++) {
      const a = (setAngle(b.spring, rows[i]) * Math.PI * k) / 180 / steps;
      for (const p of pts) {
        // otočení hotové části kolem středu segmentu [0, R]
        const q: Vec3 = [R * Math.sin(a) + p[0] * Math.cos(a) - p[1] * Math.sin(a), R - R * Math.cos(a) + p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
        if (floor > 0 && -q[2] + r > floor) return { bend: i + 1, what: "floor", v: -q[2] + r };
        if (bed > 0 && q[0] < -R && Math.abs(q[1]) < bed + r && q[2] < r * 2) return { bend: i + 1, what: "bed", v: q[1] };
      }
    }
  }
  return null;
}
