/**
 * Středy rádiusů a oblouků na výkresu (vlna 24, kolo 3 – pravidlo R16, nález E3): „Střed každého rádiusu a oblouku je určen:
 * poloha středu ve dvou osách a skutečná značka středu nebo čerchované osy. Samotné R4 polohu neurčuje. Platí i pro oříznuté
 * oblouky, drážky z rotace a řezy.“ Čisté funkce bez jádra nad geometrií pohledů (`PlacedView.ents` – přesné oblouky
 * z projekce i oblouky proložené obrysem anuloidu):
 *
 * - **druh oblouku** (`viewArcs`): zaoblení mezi dvěma tečně navazujícími hranami (< 150°) má střed určený tečností a R –
 *   značku ani polohu nepotřebuje; koncový rádius (tečný, ≥ 150°) potřebuje značku středu; oříznutý / netečný oblouk
 *   (R250 mezi boky, profil drážky z rotace, oblouk v řezu) potřebuje značku a polohu středu v obou osách pohledu;
 * - **značka** (`centerMarkLines`): kříž čerchovaných os ve středu (rameno přes oblouk tam, kam oblouk sahá), u středu mimo
 *   rám listu nebo velmi velkého poloměru čerchovaná osa ve směru poloměru přes střed oblouku;
 * - **kontrola** (`centerCheck`): značka (automatické osy listu, ruční značka středu, osa přes střed) a poloha středu
 *   v každé ose pohledu – kóta do středu (konec délkové / souřadnicové kóty), vrchol oblouku na kraji pohledu nebo na konci
 *   kóty, soustředná kružnice (díra), střed na hraně pohledu kolmé k ose nebo na kótované kružnici, osa souměrnosti, tečnost,
 *   nebo poloměr s určenými krajními body (střed mimo díl). Tentýž oblouk
 *   v několika pohledech (drážka v předním i horním) stačí určit v jednom. Nález `drawing.arc-center`: list agenta ✗
 *   a export odmítnut, člověk ⚠ (GUI nic nezakazuje).
 */
import type { DrawingOptions, PlacedView, ViewEnt } from "./drawing";
import type { DrawingIssue } from "./drawing-issues";
import { EQS_RE } from "./dim-brep";
import { sheetTextsOf } from "./dim-freeform";
import { CodedError } from "./engine/codes";
import { tr } from "./i18n";
import type { DrawingAnnotation, DrawingDoc, Vec2, Vec3 } from "./types";

type ArcEnt = Extract<ViewEnt, { t: "arc" }>;
const TWO_PI = 2 * Math.PI;

/** oblouk pohledu a co potřebuje (souřadnice pohledu – mm modelu, y dolů) */
export type CenterArc = {
  c: Vec2;
  r: number;
  a0: number;
  da: number;
  /** konce navazují tečně (začátek, konec) */
  tan: [boolean, boolean];
  /** souřadnice středu určené tečností: tečna k vodorovné hraně určuje y, ke svislé x */
  fixed: { x: boolean; y: boolean };
  /** fillet = zaoblení (střed určen tečností), end = koncový rádius, trim = oříznutý / netečný oblouk */
  kind: "fillet" | "end" | "trim";
};

const near = (a: Vec2, b: Vec2, t: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= t;
const arcPt = (e: { c: Vec2; r: number }, t: number): Vec2 => [e.c[0] + e.r * Math.cos(t), e.c[1] + e.r * Math.sin(t)];
/** oblouk prochází úhlem `t` (i krajním bodem) */
export function arcSpans(e: { a0: number; da: number }, t: number, eps = 1e-6): boolean {
  if (Math.abs(e.da) >= TWO_PI - 1e-9) return true;
  const rel = ((((e.da > 0 ? t - e.a0 : e.a0 - t) % TWO_PI) + TWO_PI) % TWO_PI);
  return rel <= Math.abs(e.da) + eps || rel >= TWO_PI - eps;
}

/** v bodě P končí úsečka nebo kruhový (neproložený) oblouk pohledu */
function onEdgeEnd(vis: readonly ViewEnt[], self: ArcEnt, P: Vec2): boolean {
  const pt = Math.max(1e-3, 1e-4 * self.r, 0.01);
  return vis.some((x) => x !== self && (x.t === "line" ? near(x.a, P, pt) || near(x.b, P, pt) : !x.fit && Math.abs(x.da) < TWO_PI - 1e-6 && (near(arcPt(x, x.a0), P, pt) || near(arcPt(x, x.a0 + x.da), P, pt))));
}

/**
 * Oblouky pohledu, které nejsou celou kružnicí (díry a válce kreslí osy samy), s druhem podle tečnosti konců. Oblouky téže
 * kružnice, které dohromady dají ≥ 300° (kružnice přerušená jinou dírou), se počítají jako kružnice. `minR` = nejmenší
 * poloměr [mm modelu] (menší oblouky se nekreslí ani nekontrolují – značka by byla větší než oblouk).
 */
/** kolik stupňů kružnice pokrývají oblouky (sjednocení, krok 1°) */
function coverDeg(arcs: readonly { a0: number; da: number }[]): number {
  // součet oblouků (každý trefí nejvýš o jeden stupeň víc) je horní mez – pod 300° na něm rozhodnutí nezávisí
  const most = arcs.reduce((n, x) => n + (Math.abs(x.da) * 180) / Math.PI + 2, 0);
  if (most < 300) return most;
  let n = 0;
  for (let i = 0; i < 360; i++) if (arcs.some((x) => arcSpans(x, ((i + 0.5) * Math.PI) / 180, 1e-3))) n++;
  return n;
}
/** MO28-35: rozmisťování kót se ptá na tytéž oblouky stokrát (disk se 72 drážkami má tisíce hran) – počítají se jednou */
const arcsSeen = new WeakMap<readonly ViewEnt[], Map<string, CenterArc[]>>();
export function viewArcs(ents: readonly ViewEnt[], minR = 0, noFit = false): CenterArc[] {
  if (ents.length < 200) return arcsOf(ents, minR, noFit);
  // příznaky hran (skrytá, proložená, volný tvar) se doplňují do téhož seznamu dodatečně
  let marks = 0;
  for (const e of ents) marks += (e.hidden ? 1 : 0) + (e.t === "arc" ? (e.fit ? 1e4 : 0) + (e.free ? 1e8 : 0) : 0);
  const by = arcsSeen.get(ents) ?? new Map<string, CenterArc[]>();
  arcsSeen.set(ents, by);
  const k = `${ents.length}|${marks}|${minR}|${noFit}`;
  let r = by.get(k);
  if (!r) by.set(k, (r = arcsOf(ents, minR, noFit)));
  return [...r];
}
function arcsOf(ents: readonly ViewEnt[], minR: number, noFit: boolean): CenterArc[] {
  const vis = ents.filter((e) => !e.hidden && !(noFit && e.t === "arc" && e.fit));
  // vlna 25 (A15-R16): proložený oblouk obrysu plochy volného tvaru (`free`) není oblouk dílu – tvar určuje 3D model (R21)
  const arcs = vis.filter((e): e is ArcEnt => e.t === "arc" && Math.abs(e.da) < TWO_PI - 1e-6 && e.r >= minR && !e.free);
  const full = vis.filter((e): e is ArcEnt => e.t === "arc" && Math.abs(e.da) >= TWO_PI - 1e-6);
  const out: CenterArc[] = [];
  for (const e of arcs) {
    const tol = Math.max(2e-3, 2e-4 * e.r);
    // kružnice rozdělená švem na dvě půlky (zahloubení v kruhovém poli – REG4-2-7): průmět natočené kopie dá půlky se středy
    // posunutými o setiny mm (0,015 mm u R9) – na sjednocení se bere volnější shoda středu a poloměru (3 ‰ R, aspoň 0,02 mm)
    const tolM = Math.max(0.02, 3e-3 * e.r);
    const same = arcs.filter((x) => Math.abs(x.r - e.r) <= tolM && near(x.c, e.c, tolM));
    // přerušená kružnice (díra): oblouky téhož středu a poloměru POKRÝVAJÍ aspoň 300° – sjednocení úhlů, ne součet (konec drážky
    // pro pero: horní hrana na válci a hrana dna se v pohledu shora kryjí – 2 × 180° je pořád jen půlkruh, OPP1-14)
    if (coverDeg(same) >= 300) continue;
    if (full.some((x) => Math.abs(x.r - e.r) <= tol && near(x.c, e.c, tol))) continue;
    const ends: [number, number] = [e.a0, e.a0 + e.da];
    // oblouk proložený obrysem křivky (anuloid, zaoblení) jen tam, kde oba konce navazují na hranu nebo kruhový oblouk –
    // kousky obecných ploch (boky zubů šnekového kola, šroubovice), které na kružnici leží jen náhodou, nejsou oblouk výkresu
    if (e.fit && !ends.every((t) => onEdgeEnd(vis, e, arcPt(e, t)))) continue;
    const fixed = { x: false, y: false };
    // konec je tečný, když z něj tečně POKRAČUJE hrana obrysu – odchází z bodu dál ve směru oblouku (G1), ne zpět podél něj.
    // Drážka z rotace: oblouk končí kolmo na obrysu válce a svislé okraje drážky jsou sice rovnoběžné s tečnou, ale vedou zpět
    // na stranu oblouku (bod vratu) → konec je roh, oblouk oříznutý. Tvářený prvek plechu (prolis, lem díry – OPP1-20): oblouk
    // R2,5 navazuje na bok tečně, v témž bodě průmětu končí i hrany čela prolisu z jiné hloubky – tečnost to neruší (dřív „roh“).
    // Hrana, která bodem jen prochází (líc plechu za prolisem), nabízí oba směry.
    const tan = ends.map((t, j) => {
      const P = arcPt(e, t);
      const sg = e.da >= 0 ? 1 : -1;
      // směr, kterým musí tečná hrana z konce odcházet: na začátku proti směru oblouku, na konci po něm
      const o: Vec2 = j === 0 ? [sg * Math.sin(t), -sg * Math.cos(t)] : [-sg * Math.sin(t), sg * Math.cos(t)];
      const pt = Math.max(1e-3, 1e-4 * e.r, 0.01);
      const fwd = (d: Vec2) => Math.abs(d[0] * o[1] - d[1] * o[0]) < 0.035 && d[0] * o[0] + d[1] * o[1] > 0;
      let tangent: Vec2 | null = null;
      for (const x of vis) {
        if (x === e) continue;
        if (x.t === "line") {
          const L = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]);
          if (L < 1e-9) continue;
          const d: Vec2 = [(x.b[0] - x.a[0]) / L, (x.b[1] - x.a[1]) / L];
          const dirs: Vec2[] = near(x.a, P, pt) ? [d] : near(x.b, P, pt) ? [[-d[0], -d[1]]] : (() => {
            // bod uvnitř úsečky (vzdálenost od přímky a průmět mezi konci)
            const w: Vec2 = [P[0] - x.a[0], P[1] - x.a[1]];
            const u = w[0] * d[0] + w[1] * d[1];
            return u > pt && u < L - pt && Math.abs(w[0] * d[1] - w[1] * d[0]) <= pt ? [d, [-d[0], -d[1]] as Vec2] : [];
          })();
          for (const q of dirs) if (fwd(q)) tangent = tangent ?? q;
        } else if (Math.abs(x.da) < TWO_PI - 1e-6) {
          const s2 = x.da >= 0 ? 1 : -1;
          const u0 = x.a0;
          const u1 = x.a0 + x.da;
          if (near(arcPt(x, u0), P, pt)) {
            const q: Vec2 = [-s2 * Math.sin(u0), s2 * Math.cos(u0)];
            if (fwd(q)) tangent = tangent ?? q;
          }
          if (near(arcPt(x, u1), P, pt)) {
            const q: Vec2 = [s2 * Math.sin(u1), -s2 * Math.cos(u1)];
            if (fwd(q)) tangent = tangent ?? q;
          }
        }
      }
      if (!tangent) return false;
      if (Math.abs(tangent[1]) < 0.035) fixed.y = true;
      if (Math.abs(tangent[0]) < 0.035) fixed.x = true;
      return true;
    }) as [boolean, boolean];
    const both = tan[0] && tan[1];
    const kind = both ? (Math.abs(e.da) < (150 * Math.PI) / 180 ? "fillet" : "end") : "trim";
    // zaoblení mezi dvěma tečnými hranami: střed určen tečností a poloměrem; koncový rádius (drážka, ucho): tečné rovnoběžné
    // hrany určují jen souřadnici napříč (šířka), podél je třeba kóta ke středu nebo k vrcholu
    if (kind === "fillet") {
      fixed.x = true;
      fixed.y = true;
    } else if (kind === "trim") {
      fixed.x = false;
      fixed.y = false;
    }
    out.push({ c: e.c, r: e.r, a0: e.a0, da: e.da, tan, fixed, kind });
  }
  return out;
}

/** oblouky, které potřebují značku středu (koncové a oříznuté), bez opakování téže kružnice */
/** nejmenší počet stejných oblouků kolem společného středu, který je opakovaný profil (ozubení, drážkování, rýhování) */
const PATTERN_MIN = 8;

/**
 * Oblouky opakovaného profilu: aspoň 8 oblouků stejného poloměru se středy na společné kružnici kolem jednoho bodu (zuby
 * ozubeného kola, drážkování hřídele, rýhování). Profil zubu určuje tabulka ozubení / norma, ne značky středu – takové oblouky
 * se neoznačují ani nekontrolují (výpis „nezkontrolováno: opakovaný profil“).
 */
export function patternArcs<T extends { c: Vec2; r: number }>(arcs: readonly T[]): Set<T> {
  const out = new Set<T>();
  const left = [...arcs];
  while (left.length) {
    const a = left.shift()!;
    const tolR = Math.max(0.01, 0.01 * a.r);
    const grp = [a, ...left.filter((b) => Math.abs(b.r - a.r) <= tolR)];
    for (const b of grp) if (b !== a) left.splice(left.indexOf(b), 1);
    if (grp.length < PATTERN_MIN) continue;
    // REG4-2-7: aspoň 8 RŮZNÝCH středů (zuby) – půlky kružnic děr / zahloubení kruhového pole (4 díry × 2 oblouky) vzor nejsou
    const centers: Vec2[] = [];
    for (const b of grp) if (!centers.some((c) => near(c, b.c, tolR))) centers.push(b.c);
    if (centers.length < PATTERN_MIN) continue;
    const cx = grp.reduce((m, b) => m + b.c[0], 0) / grp.length;
    const cy = grp.reduce((m, b) => m + b.c[1], 0) / grp.length;
    const d = grp.map((b) => Math.hypot(b.c[0] - cx, b.c[1] - cy));
    const R = Math.max(...d);
    // středy na kružnici kolem těžiště (celý věnec zubů); oblouky se společným středem (kusy jedné kružnice) vzorem nejsou
    if (R > 0.05 && R - Math.min(...d) <= Math.max(0.05, 0.02 * R)) for (const b of grp) out.add(b);
  }
  return out;
}

/**
 * Oblouky, které na sebe přejdou otočením o 360°/n kolem středu celé kružnice pohledu, když list v tomto pohledu píše
 * „n× … rovnoměrně“ (EQS / gleichmäßig).
 */
function ringOrbitsOf<T extends { view: PlacedView; a: CenterArc }>(insts: readonly T[], anns: readonly DrawingAnnotation[]): Set<T>[] {
  const out: Set<T>[] = [];
  const re = new RegExp(`(\\d+)\\s*[×x](?=[^\\n]*(?:${EQS_RE().source}))`, "gi");
  for (const view of new Set(insts.map((i) => i.view))) {
    const counts = [...new Set(sheetTextsOf(anns.filter((a) => a.view === view.key)).flatMap((t) => [...t.matchAll(re)].map((m) => Number(m[1]))))].filter((n) => n >= 3 && n <= 360).sort((a, b) => b - a);
    if (!counts.length) continue;
    const hubs = (view.ents ?? []).filter((e): e is ArcEnt => e.t === "arc" && Math.abs(e.da) >= TWO_PI - 1e-6).map((e) => e.c).filter((c, i, l) => l.findIndex((q) => near(q, c, 0.01)) === i);
    const left = new Set(insts.filter((i) => i.view === view && i.a.kind !== "fillet"));
    for (const n of counts)
      for (const c of hubs)
        for (const i of [...left]) {
          if (!left.has(i) || near(i.a.c, c, 0.05)) continue;
          const tol = Math.max(0.05, 2e-3 * i.a.r);
          const orbit = new Set<T>();
          for (let k = 0; k < n; k++) {
            const [s, q] = [Math.sin((TWO_PI * k) / n), Math.cos((TWO_PI * k) / n)];
            const [x, y] = [i.a.c[0] - c[0], i.a.c[1] - c[1]];
            const P: Vec2 = [c[0] + q * x - s * y, c[1] + s * x + q * y];
            for (const j of left) if (Math.abs(j.a.r - i.a.r) <= tol && near(j.a.c, P, tol)) orbit.add(j);
          }
          if (orbit.size < 2) continue;
          for (const j of orbit) left.delete(j);
          out.push(orbit);
        }
  }
  return out;
}

/** výseč: oba konce oblouku spojují se středem rovné hrany – střed je roh obrysu, osa ani kříž k němu nepatří */
function sectorTip(ents: readonly ViewEnt[], a: CenterArc, tol: number): boolean {
  if (Math.abs(a.da) >= Math.PI - 1e-3) return false;
  const rim = (t: number): Vec2 => [a.c[0] + a.r * Math.cos(t), a.c[1] + a.r * Math.sin(t)];
  return [rim(a.a0), rim(a.a0 + a.da)].every((e) => ents.some((l) => l.t === "line" && !l.hidden && ((near(l.a, a.c, tol) && near(l.b, e, tol)) || (near(l.b, a.c, tol) && near(l.a, e, tol)))));
}

/** `weld` = oblouky svarového kovu pohledu (převýšení housenky – `PlacedView.weld`): určuje je značka svaru, ne značka středu */
export function markedArcs(ents: readonly ViewEnt[], minR = 0, noFit = false, weld: readonly { c: Vec2; r: number }[] = []): CenterArc[] {
  const out: CenterArc[] = [];
  const all = viewArcs(ents, minR, noFit).filter((a) => a.kind !== "fillet");
  const pat = patternArcs(all);
  for (const a of all) {
    if (pat.has(a)) continue;
    const tol = Math.max(2e-3, 2e-4 * a.r);
    if (sectorTip(ents, a, tol)) continue;
    if (weld.some((w) => Math.abs(w.r - a.r) <= tol && near(w.c, a.c, tol))) continue;
    if (out.some((x) => Math.abs(x.r - a.r) <= tol && near(x.c, a.c, tol))) continue;
    out.push(a);
  }
  return out;
}

/** poloměr na listu, nad kterým se místo kříže ve středu kreslí osa ve směru poloměru (střed by byl daleko od oblouku) */
const FAR_R = 60;
/** přesah os za oblouk [mm listu] */
const EXT = 2.5;

/**
 * Čáry značky středu na listu (y dolů): `C` = střed, `R` = poloměr [mm listu], `a0` / `da` = oblouk, `frame` = vnitřní rám listu.
 * Střed v rámu → kříž os (rameno přes oblouk tam, kam oblouk sahá, jinak krátké); střed mimo rám nebo poloměr nad 60 mm
 * listu → osa ve směru poloměru středem oblouku (přes oblouk dovnitř, ven o přesah). `sym` = pohled je souměrný podle
 * svislé (x: rozsah pohledu y0…y1 na listu) / vodorovné (y: x0…x1) přímky středem – ta osa se protáhne přes celý pohled
 * (osa souměrnosti, která polohu středu určuje).
 */
export function centerMarkLines(C: Vec2, R: number, a0: number, da: number, frame?: { x: number; y: number; w: number; h: number }, sym: { x?: [number, number]; y?: [number, number] } = {}): Vec2[][] {
  const inFrame = !frame || (C[0] >= frame.x && C[0] <= frame.x + frame.w && C[1] >= frame.y && C[1] <= frame.y + frame.h);
  if (!inFrame || R > FAR_R) {
    const tm = a0 + da / 2;
    const u: Vec2 = [Math.cos(tm), Math.sin(tm)];
    const P: Vec2 = [C[0] + u[0] * R, C[1] + u[1] * R];
    const inner = Math.min(R, 15);
    const line: Vec2[] = [[P[0] + u[0] * EXT, P[1] + u[1] * EXT], [P[0] - u[0] * inner, P[1] - u[1] * inner]];
    // osa souměrnosti ve směru poloměru: přes celý pohled
    const span = Math.abs(u[0]) < 1e-3 ? sym.x : Math.abs(u[1]) < 1e-3 ? sym.y : undefined;
    if (span) {
      const k = Math.abs(u[0]) < 1e-3 ? 1 : 0;
      const far = u[k] > 0 ? Math.min(span[0], P[k]) - EXT : Math.max(span[1], P[k]) + EXT;
      line[1] = k === 1 ? [P[0], far] : [far, P[1]];
    }
    return [line];
  }
  const short = Math.min(EXT + 0.5, R + EXT);
  const arm = (t: number) => (arcSpans({ a0, da }, t, 1e-3) ? R + EXT : short);
  const h: Vec2[] = [[C[0] - arm(Math.PI), C[1]], [C[0] + arm(0), C[1]]];
  const v: Vec2[] = [[C[0], C[1] - arm(-Math.PI / 2)], [C[0], C[1] + arm(Math.PI / 2)]];
  if (sym.y) h.splice(0, 2, [Math.min(h[0][0], sym.y[0] - EXT), C[1]], [Math.max(h[1][0], sym.y[1] + EXT), C[1]]);
  if (sym.x) v.splice(0, 2, [C[0], Math.min(v[0][1], sym.x[0] - EXT)], [C[0], Math.max(v[1][1], sym.x[1] + EXT)]);
  return [h, v];
}

/**
 * Je viditelná geometrie pohledu souměrná podle přímky `x = c` (k = 0) / `y = c` (k = 1)? Každá hrana a oblouk má zrcadlový
 * protějšek (do `tol`). Pohledy s více než 600 entitami se neověřují (false).
 */
export function symmetricAbout(ents: readonly ViewEnt[], k: 0 | 1, c: number, tol: number): boolean {
  const vis = ents.filter((e) => !e.hidden);
  if (!vis.length || vis.length > 600) return false;
  const m = (p: Vec2): Vec2 => (k === 0 ? [2 * c - p[0], p[1]] : [p[0], 2 * c - p[1]]);
  const ptsOf = (e: ViewEnt): Vec2[] => (e.t === "line" ? [e.a, e.b] : [arcPt(e, e.a0), arcPt(e, e.a0 + e.da), arcPt(e, e.a0 + e.da / 2)]);
  return vis.every((e) => {
    const mp = ptsOf(e).map(m);
    return vis.some((f) => {
      if (f.t !== e.t) return false;
      if (e.t === "arc" && f.t === "arc" && (Math.abs(f.r - e.r) > tol || !near(f.c, m(e.c), tol))) return false;
      const fp = ptsOf(f);
      if (e.t === "line") return (near(fp[0], mp[0], tol) && near(fp[1], mp[1], tol)) || (near(fp[0], mp[1], tol) && near(fp[1], mp[0], tol));
      return (Math.abs(e.da) >= TWO_PI - 1e-6 || (((near(fp[0], mp[0], tol) && near(fp[1], mp[1], tol)) || (near(fp[0], mp[1], tol) && near(fp[1], mp[0], tol))) && near(fp[2], mp[2], tol)));
    });
  });
}

// ---------------------------------------------------------------- kontrola R16

/** položka kontroly: oblouk v pohledu, co chybí */
export type CenterItem = {
  view: string;
  /** střed v souřadnicích agenta (mm modelu v rovině pohledu, y nahoru) */
  c: Vec2;
  r: number;
  kind: CenterArc["kind"];
  /** chybí značka středu / poloha ve vodorovném (x) / svislém (y) směru pohledu */
  missing: ("mark" | "x" | "y")[];
};
export type CenterCheck = { total: number; ok: number; items: CenterItem[]; /** oblouky opakovaného profilu (ozubení…), které se nekontrolují */ pattern?: number; /** proložené oblouky obrysu ploch volného tvaru (vlna 25), které se nekontrolují – tvar určuje 3D model */ free?: number; /** vlna 25 kolo 6: proložené oblouky průsečnic analytických ploch (w25replay/curve-arcs.ts), které se nekontrolují */ xcurve?: number; /** oblouky pružiny (očka, háky – určuje tabulka pružiny), které se nekontrolují (REG4-2-2) */ spring?: number };

type DimLike = Extract<DrawingAnnotation, { type: "dim" }>;
const isRadial = (a: DimLike): a is Extract<DimLike, { kind: "diameter" | "radius" }> => a.kind === "diameter" || a.kind === "radius";

/** nejmenší poloměr oblouku na listu, který se kreslí a kontroluje [mm listu] */
export const MIN_MARK_R = 1;

const axisIdx = (v: Vec3): { k: number; s: number } | null => {
  const k = [0, 1, 2].reduce((m, i) => (Math.abs(v[i]) > Math.abs(v[m]) ? i : m), 0);
  return Math.abs(v[k]) > 0.999 ? { k, s: v[k] > 0 ? 1 : -1 } : null;
};
const upOf = (c: { d: Vec3; x: Vec3 }): Vec3 => [c.d[1] * c.x[2] - c.d[2] * c.x[1], c.d[2] * c.x[0] - c.d[0] * c.x[2], c.d[0] * c.x[1] - c.d[1] * c.x[0]];

type LineEnt = Extract<ViewEnt, { t: "line" }>;
/**
 * Co chybí k poloze krajního bodu oblouku (vlna 27): bod je určený, když jsou určené obě jeho souřadnice (konec kóty, kraj
 * pohledu), nebo jedna souřadnice a rovná hrana, která bodem prochází a není na ni kolmá (polohu a sklon hran hlídá kontrola
 * úplnosti kót). Vrací osy, z nichž stačí okótovat první; prázdné = bod je určený.
 */
function endNeeds(P: Vec2, lines: readonly LineEnt[], ends: readonly [number[], number[]], ext: { x0: number; x1: number; y0: number; y1: number }, tol: number): (0 | 1)[] {
  const known = ([0, 1] as const).map((k) => ends[k].some((x) => Math.abs(x - P[k]) <= tol) || (k === 0 ? [ext.x0, ext.x1] : [ext.y0, ext.y1]).some((e) => Math.abs(e - P[k]) <= tol));
  if (known[0] && known[1]) return [];
  const pt = Math.max(0.01, tol / 4);
  const thru = lines.filter((l) => near(l.a, P, pt) || near(l.b, P, pt)).map((l) => {
    const L = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) || 1;
    return [Math.abs(l.b[0] - l.a[0]) / L, Math.abs(l.b[1] - l.a[1]) / L];
  });
  // hrana bodem + známá souřadnice k: průsečík je jeden, když hrana není kolmá na osu k (u svislé hrany x nic nového neřekne)
  const useful = ([0, 1] as const).filter((k) => thru.some((d) => d[k] > 0.05));
  if (useful.some((k) => known[k])) return [];
  if (useful.length) return [...useful].sort((p, q) => Math.max(...thru.map((d) => d[q])) - Math.max(...thru.map((d) => d[p])));
  return ([0, 1] as const).filter((k) => !known[k]).slice(0, 1);
}
/** list nese poloměr oblouku: kóta R / Ø, nebo popis „4× R1,28“ */
const radiusShown = (anns: readonly DrawingAnnotation[], r: number): boolean =>
  anns.some((a) =>
    a.type === "dim"
      ? isRadial(a) && Math.abs(a.r - r) < 0.01
      : a.type === "callout" && ((!!a.circle && Math.abs(a.circle.r - r) < 0.01) || a.lines.some((l) => [...l.matchAll(/([RØ⌀])\s*(\d+(?:[.,]\d+)?)/g)].some((m) => Math.abs(Number(m[2].replace(",", ".")) / (m[1] === "R" ? 1 : 2) - r) < 0.006))),
  );
/** střed oblouku určený jeho poloměrem a krajními body: oba konce určené; nebo jeden konec a tečnost v něm; nebo jeden konec a jedna souřadnice středu */
function centerByEnds(a: CenterArc, lines: readonly LineEnt[], ends: readonly [number[], number[]], ext: { x0: number; x1: number; y0: number; y1: number }, tol: number, known: { x: boolean; y: boolean }): boolean {
  const P: Vec2[] = [arcPt(a, a.a0), arcPt(a, a.a0 + a.da)];
  // konce blízko sebe (skoro celá kružnice, plochý oblouk) střed neurčí
  if (near(P[0], P[1], Math.max(4 * tol, 0.02 * a.r))) return false;
  const ok = P.map((p) => !endNeeds(p, lines, ends, ext, tol).length);
  return (ok[0] && ok[1]) || ok.some((o, i) => o && (a.tan[i] || known.x || known.y));
}
/**
 * Body, které stačí okótovat, aby byl střed oblouku určen krajními body (vlna 27, `výkres dokótovat`): dvojice (osa, bod) ve
 * výkresových souřadnicích pohledu. Prázdné = oblouk v pohledu není, nebo konce nic nového neurčí.
 */
export function arcEndDims(view: PlacedView, anns: readonly DrawingAnnotation[], it: CenterItem): { k: 0 | 1; p: Vec2 }[] {
  const s = view.s || 1;
  const tol = Math.max(0.01, 0.2 / s);
  const c: Vec2 = [it.c[0], -it.c[1]];
  const a = markedArcs(view.ents ?? [], MIN_MARK_R / s, !!view.teeth, view.weld).find((x) => Math.abs(x.r - it.r) <= tol && near(x.c, c, tol));
  if (!a) return [];
  const lines = (view.ents ?? []).filter((e): e is LineEnt => e.t === "line" && !e.hidden);
  const ends = dimEndsOf(view.key, anns);
  const ext = { x0: view.x0, x1: view.x0 + view.w, y0: view.y0, y1: view.y0 + view.h };
  const out: { k: 0 | 1; p: Vec2 }[] = [];
  for (const t of [a.a0, a.a0 + a.da]) {
    const p = arcPt(a, t);
    const own: [number[], number[]] = [[...ends[0], ...out.filter((x) => x.k === 0).map((x) => x.p[0])], [...ends[1], ...out.filter((x) => x.k === 1).map((x) => x.p[1])]];
    // osa navíc jen u bodu, kterým žádná hrana neprochází (určí se obě souřadnice)
    for (let g = 0; g < 2; g++) {
      const need = endNeeds(p, lines, own, ext, tol);
      if (!need.length) break;
      out.push({ k: need[0], p });
      own[need[0]].push(p[need[0]]);
    }
  }
  return out;
}
/** konce délkových kót pohledu ve směru os x a y pohledu */
function dimEndsOf(view: string, anns: readonly DrawingAnnotation[]): [number[], number[]] {
  const dims = anns.filter((a): a is DimLike => a.view === view && a.type === "dim" && !isRadial(a) && a.kind !== "angle") as Extract<DimLike, { a: Vec2; b: Vec2; kind: "aligned" | "horizontal" | "vertical" }>[];
  const of = (k: 0 | 1): number[] =>
    dims.flatMap((d) => {
      const dx = Math.abs(d.b[0] - d.a[0]);
      const dy = Math.abs(d.b[1] - d.a[1]);
      const along = d.kind === "horizontal" ? 0 : d.kind === "vertical" ? 1 : dy < 1e-6 ? 0 : dx < 1e-6 ? 1 : -1;
      if (d.ord) return along === k || d.kind === "aligned" ? [d.a[k], d.b[k]] : [];
      if (along !== k) return [];
      // LT28-29: „31× 25 (=775)“ určuje všechny středy řady, ne jen první dva
      const n = d.text ? 1 : Number(/^(\d+)×\s*$/.exec(d.prefix ?? "")?.[1] ?? 1);
      const row = n > 1 && /^\s*\(=/.test(d.suffix ?? "") ? Math.min(n, 500) : 1;
      return Array.from({ length: row + 1 }, (_, i) => d.a[k] + i * (d.b[k] - d.a[k]));
    });
  return [of(0), of(1)];
}

/** konce vodorovných a svislých kót všech pohledů jako souřadnice na ose modelu `k` */
function modelEnds(views: readonly PlacedView[], anns: readonly DrawingAnnotation[]): { view: string; k: number; at: number }[] {
  return views.flatMap((v) => {
    if (!v.cam || v.key.startsWith("m:")) return [];
    const [x, u] = [axisIdx(v.cam.x), axisIdx(upOf(v.cam))];
    const e = dimEndsOf(v.key, anns);
    return [...(x ? e[0].map((p) => ({ view: v.key, k: x.k, at: p * x.s })) : []), ...(u ? e[1].map((p) => ({ view: v.key, k: u.k, at: -p * u.s })) : [])];
  });
}

/**
 * Kontrola R16 listu: každý oblouk, který střed určit potřebuje (oříznutý, koncový), má značku středu a polohu středu v obou
 * osách pohledu. `views` = pohledy listu (s geometrií `ents`), `anns` = kóty a značky listu, `opts.centerLines` = automatické
 * osy listu (kreslí značky všech takových oblouků). Pohledy přerušené a další modely se přeskočí.
 */
export function centerCheck(views: readonly PlacedView[], anns: readonly DrawingAnnotation[], opts: Pick<Partial<DrawingOptions>, "centerLines">): CenterCheck {
  type Inst = { view: PlacedView; a: CenterArc; ok: boolean; missing: CenterItem["missing"]; model: Map<number, number> };
  const insts: Inst[] = [];
  let axisEnds: ReturnType<typeof modelEnds> | null = null;
  let pattern = 0;
  let spring = 0;
  let free = 0;
  let xcurve = 0;
  for (const v0 of views) {
    if (v0.brk?.length || v0.key.startsWith("m:") || !v0.ents?.length) continue;
    // díl s pružinou: očka a háky jsou proložené oblouky ploch tažených po šroubovici (`free`), ale určuje je tabulka pružiny –
    // počítají se jako oblouky pružiny (REG4-2-2), ne jako obrys plochy volného tvaru
    const ents0: ViewEnt[] = v0.ents;
    const v = { ...v0, ents: v0.spring ? ents0.map((e) => (e.t === "arc" && e.free ? { ...e, free: undefined } : e)) : ents0 };
    if (!v0.spring) free = Math.max(free, v.ents.filter((e) => e.t === "arc" && e.free && !e.xcurve && !e.hidden && Math.abs(e.da) < TWO_PI - 1e-6 && e.r >= MIN_MARK_R / (v.s || 1)).length);
    const s = v.s || 1;
    // vlna 25 kolo 6: průsečnice ploch (w25replay/curve-arcs.ts) – počet těch, které by jinak byly položkou kontroly
    if (!v0.spring && v.ents.some((e) => e.t === "arc" && e.xcurve)) {
      const chk = (ee: readonly ViewEnt[]) => viewArcs(ee, MIN_MARK_R / s).filter((a) => a.kind !== "fillet").length;
      xcurve = Math.max(xcurve, chk(v.ents.map((e) => (e.t === "arc" && e.xcurve ? { ...e, free: undefined } : e))) - chk(v.ents));
    }
    // díl s ozubeným kolem: oblouky proložené obrysem (boky zubů, obrys věnce) se neberou – profil zubů určuje tabulka ozubení
    const noFit = !!v.teeth;
    const fitSkipped = noFit ? viewArcs(v.ents, MIN_MARK_R / s).filter((a) => a.kind !== "fillet").length - viewArcs(v.ents, MIN_MARK_R / s, true).filter((a) => a.kind !== "fillet").length : 0;
    pattern = Math.max(pattern, patternArcs(viewArcs(v.ents, MIN_MARK_R / s, noFit).filter((a) => a.kind !== "fillet")).size + fitSkipped);
    const tol = Math.max(0.01, 0.2 / s);
    const ents = v.ents;
    const lines = ents.filter((e): e is Extract<ViewEnt, { t: "line" }> => e.t === "line" && !e.hidden);
    const fulls = ents.filter((e): e is ArcEnt => e.t === "arc" && Math.abs(e.da) >= TWO_PI - 1e-6);
    const own = anns.filter((a) => a.view === v.key);
    const cls = own.filter((a): a is Extract<DrawingAnnotation, { type: "centerline" }> => a.type === "centerline");
    /** konce kót ve směru osy k (0 = x pohledu, 1 = y pohledu) */
    const ends = dimEndsOf(v.key, anns);
    const ext = { x0: v.x0, x1: v.x0 + v.w, y0: v.y0, y1: v.y0 + v.h };
    const cam = v.cam;
    const ax = cam ? axisIdx(cam.x) : null;
    const up = cam ? axisIdx(upOf(cam)) : null;
    // vlna 24 kolo 4 (OPP1-19 × R16): u kola se hlavová a patní kružnice rozpadnou na oblouky mezi zuby (týž střed a poloměr,
    // ≥ 3 kusy) – průměry dₐ / d_f a střed určuje tabulka ozubení, ne značka středu (kolo s perem bez náboje nemá celou kružnici)
    const ring = (a: CenterArc): boolean => noFit && ents.filter((e) => e.t === "arc" && Math.abs(e.da) < TWO_PI - 1e-6 && Math.abs(e.r - a.r) <= Math.max(2e-3, 2e-4 * a.r) && near(e.c, a.c, Math.max(2e-3, 2e-4 * a.r))).length >= 3;
    for (const a of markedArcs(ents, MIN_MARK_R / s, noFit, v.weld)) {
      if (ring(a)) continue;
      // díl s pružinou (REG4-2-2): očka a háky (i poloviční očko) určuje tabulka pružiny EN ISO 2162-2 (druh a poloha očka), ne
      // značka středu a kóty – jako ozubení se nekontrolují (výpis „nezkontrolováno: oblouky pružiny“)
      if (v.spring) {
        spring++;
        continue;
      }
      const missing: CenterItem["missing"] = [];
      // značka: automatické osy listu, ruční značka středu tohoto oblouku nebo osa přes střed
      const marked =
        opts.centerLines !== false ||
        cls.some((x) => {
          if (x.mark) return Math.abs(x.mark.r - a.r) <= Math.max(tol, 1e-3 * a.r) && near(x.mark.c, a.c, tol);
          const L = Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]);
          if (L < 1e-9) return false;
          return Math.abs((x.b[0] - x.a[0]) * (a.c[1] - x.a[1]) - (x.b[1] - x.a[1]) * (a.c[0] - x.a[0])) / L <= tol;
        });
      if (!marked) missing.push("mark");
      if (a.kind !== "fillet") {
        const concentric = fulls.some((f) => near(f.c, a.c, tol));
        for (const k of [0, 1] as const) {
          if ((k === 0 ? a.fixed.x : a.fixed.y) || concentric) continue;
          const c = a.c[k];
          const eq = (x: number) => Math.abs(x - c) <= tol;
          // kóta do středu (i v jiném pohledu na téže ose modelu – druhá kóta téže polohy by byla duplicitní, ISO 129-1)
          if (ends[k].some(eq)) continue;
          const mk = k === 0 ? ax : up;
          if (mk && (axisEnds ??= modelEnds(views, anns)).some((e) => e.view !== v.key && e.k === mk.k && eq((k === 0 ? 1 : -1) * mk.s * e.at))) continue;
          // vrchol oblouku ve směru osy na kraji pohledu (celkový rozměr) nebo na konci kóty
          const apex = (k === 0 ? [0, Math.PI] : [-Math.PI / 2, Math.PI / 2]).filter((t) => arcSpans(a, t, 1e-3)).map((t) => arcPt(a, t)[k]);
          const edges = k === 0 ? [ext.x0, ext.x1] : [ext.y0, ext.y1];
          if (apex.some((p) => edges.some((e) => Math.abs(e - p) <= tol) || ends[k].some((x) => Math.abs(x - p) <= tol))) continue;
          // střed na hraně kolmé k ose (drážka z rotace se středem na povrchu) nebo na ose souměrnosti
          const onEdge = lines.some((l) => Math.abs(l.a[1 - k] - l.b[1 - k]) > 1e-9 && Math.abs(l.a[k] - l.b[k]) <= 1e-6 && eq(l.a[k]));
          const onAxis = cls.some((x) => !x.mark && Math.abs(x.a[k] - x.b[k]) <= 1e-6 && eq(x.a[k]));
          if (onEdge || onAxis) continue;
          // pohled souměrný podle přímky středem (deska s obloukem mezi boky, drážka uprostřed čepu): značka středu (automatická
          // i ruční) ji protáhne přes celý pohled jako osu souměrnosti, poloha středu je určena souměrností a celkovým rozměrem
          if (marked && symmetricAbout(ents, k, c, tol)) continue;
          missing.push(k === 0 ? "x" : "y");
        }
        // vlna 27: střed na jiné kruhové hraně pohledu (půlkulaté zářezy v obvodu kotouče) – jedna souřadnice určená kótou, osou
        // nebo souměrností a kružnice, jejíž Ø / R list kótuje, dávají i druhou (jako střed na rovné hraně výš)
        const posMiss = missing.filter((m) => m !== "mark");
        if (posMiss.length === 1 && ents.some((e) => e.t === "arc" && !e.hidden && !e.fit && (Math.abs(e.r - a.r) > tol || !near(e.c, a.c, tol)) && !near(e.c, a.c, tol) && Math.abs(Math.hypot(e.c[0] - a.c[0], e.c[1] - a.c[1]) - e.r) <= tol)) missing.splice(missing.indexOf(posMiss[0]), 1);
        // vlna 27: poloměr + krajní body oblouku, jejichž polohu list určuje, dávají střed jednoznačně – velký oblouk se středem
        // daleko mimo díl se tak kótuje běžně (R a konce oblouku), kóta do středu mimo papír se nevyžaduje
        else if (posMiss.length && radiusShown(anns, a.r) && centerByEnds(a, lines, ends, ext, tol, { x: !missing.includes("x"), y: !missing.includes("y") })) for (const m of posMiss) missing.splice(missing.indexOf(m), 1);
      }
      const model = new Map<number, number>();
      if (ax) model.set(ax.k, a.c[0] * ax.s);
      if (up) model.set(up.k, -a.c[1] * up.s);
      insts.push({ view: v, a, ok: !missing.length, missing, model });
    }
  }
  // tentýž oblouk v několika pohledech (stejný poloměr, shodné společné souřadnice modelu) stačí určit v jednom
  const groups: Inst[][] = [];
  for (const it of insts) {
    const g = groups.find((gr) =>
      gr.some((o) => {
        if (o.view === it.view || Math.abs(o.a.r - it.a.r) > Math.max(0.01, 1e-3 * it.a.r)) return false;
        const shared = [...it.model.keys()].filter((k) => o.model.has(k));
        return shared.length > 0 && shared.every((k) => Math.abs(o.model.get(k)! - it.model.get(k)!) <= 0.01);
      }),
    );
    if (g) g.push(it);
    else groups.push([it]);
  }
  // vlna 27: výskyty kruhového pole, které list popisuje „6× … rovnoměrně“ (lopatky kola) – stačí určit střed na jednom výskytu
  const orbits = ringOrbitsOf(insts, anns);
  const orbitOf = (g: Inst[]) => orbits.find((o) => g.some((x) => o.has(x)));
  const askedOrbit = new Set<Set<Inst>>();
  const items: CenterItem[] = [];
  let ok = 0;
  for (const g of groups) {
    const orbit = orbitOf(g);
    if (g.some((x) => x.ok) || (orbit && ([...orbit].some((x) => x.ok) || askedOrbit.has(orbit)))) {
      ok++;
      continue;
    }
    if (orbit) askedOrbit.add(orbit);
    const best = g.reduce((m, x) => (x.missing.length < m.missing.length ? x : m));
    items.push({ view: best.view.key, c: [best.a.c[0], -best.a.c[1] || 0], r: best.a.r, kind: best.a.kind, missing: best.missing });
  }
  return { total: groups.length, ok, items, ...(pattern ? { pattern } : {}), ...(spring ? { spring } : {}), ...(free ? { free } : {}), ...(xcurve ? { xcurve } : {}) };
}

/** v některém pohledu je kolem bodu dílu `p` (promítnutého) oblouk a střed všech takových oblouků je určený */
export function centerFixed(r: CenterCheck, views: readonly PlacedView[], p: readonly [number, number, number]): boolean {
  const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return views.some((v) => {
    if (!v.cam || v.brk?.length || v.key.startsWith("m:")) return false;
    const c: Vec2 = [dot(p, v.cam.x), dot(p, upOf(v.cam))]; // y nahoru jako CenterItem.c
    const at = (e: ViewEnt) => e.t === "arc" && !e.hidden && !e.fit && Math.abs(e.c[0] - c[0]) < 0.01 && Math.abs(-e.c[1] - c[1]) < 0.01;
    // LT28-29: celá kružnice (i složená z více oblouků) v kontrole středů není – její poloha je položka díry. Dřív stačila
    // kružnice příčné díry v řezu a list bez jediné kóty polohy děr prošel jako úplný.
    const arcs = (v.ents ?? []).filter((e): e is ArcEnt => e.t === "arc" && at(e));
    const open = arcs.some((e) => arcs.reduce((sum, x) => sum + (Math.abs(x.r - e.r) < 0.01 ? Math.abs(x.da) : 0), 0) < TWO_PI - 1e-3);
    return open && !r.items.some((q) => q.view === v.key && Math.abs(q.c[0] - c[0]) < 0.01 && Math.abs(q.c[1] - c[1]) < 0.01);
  });
}

const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString().replace(".", ",").replace(/^-/, "−");
const VIEW_CS: Record<string, string> = { front: "přední", back: "zadní", top: "horní", bottom: "spodní", left: "levý", right: "pravý", section: "řez A–A" };
export const viewName = (k: string) => tr(VIEW_CS[k] ?? k.replace(/^(aux|cut|detail):/, ""));

/** text položky: „R250 [pohled horní, střed 40; −216,78]: chybí poloha středu ve vodorovném směru“ */
export function centerItemText(q: CenterItem): string {
  const miss = q.missing.map((m) => (m === "mark" ? tr("značka středu") : m === "x" ? tr("poloha středu vodorovně") : tr("poloha středu svisle"))).join(", ");
  return tr("R{0} [pohled {1}, střed {2}; {3}]: chybí {4}", fmt(q.r), viewName(q.view), fmt(q.c[0]), fmt(q.c[1]), miss);
}

/** řádek `výkres stav`: „Středy oblouků (R16): 2/3 určeno – …“ */
export function centerLine(r: CenterCheck): string | null {
  const pat =
    (r.pattern ? tr(" · nezkontrolováno: opakovaný profil (ozubení, drážkování) – {0} oblouků, určuje ho tabulka / norma", r.pattern) : "") +
    (r.spring ? tr(" · nezkontrolováno: oblouky pružiny (očka, háky) – {0}, určuje je tabulka pružiny (EN ISO 2162-2)", r.spring) : "") +
    (r.free ? tr(" · nezkontrolováno: oblouky obrysu ploch volného tvaru – {0}, nejsou to oblouky dílu (tvar určuje 3D model)", r.free) : "") +
    (r.xcurve ? tr(" · nezkontrolováno: průsečnice ploch (díra × kužel …) – {0}, nejsou to oblouky dílu (určují je kóty prvků)", r.xcurve) : "");
  if (!r.total) return pat ? tr("Středy oblouků (R16): žádný oblouk ke kontrole") + pat : null;
  if (!r.items.length) return tr("Středy oblouků (R16): {0}/{0} určeno (značka středu a poloha ve dvou osách)", r.total) + pat;
  return tr("Středy oblouků (R16): {0}/{1} určeno – {2}", r.ok, r.total, r.items.slice(0, 6).map(centerItemText).join("; ") + (r.items.length > 6 ? tr("; a dalších {0}", r.items.length - 6) : "")) + pat;
}

/** rada k doplnění */
const HOW = (items: readonly CenterItem[]) => {
  // AU28-23: příkaz zkopírovaný z hlášení musí fungovat – první chybějící značka má souřadnice rovnou v něm
  const q = items.find((x) => x.missing.includes("mark") && VIEW_CS[x.view] && x.view !== "section");
  const n = (v: number) => String(Math.round(v * 1000) / 1000);
  return tr("výkres dokótovat, nebo ručně: značka (výkres osy ano, {0}) a kóta do středu nebo k vrcholu oblouku; u středu mimo díl stačí poloměr a poloha obou konců oblouku (výkres kóta vodorovně|svisle …)", q ? `výkres značka středu pohled ${VIEW_CS[q.view]} střed ${n(q.c[0])} ${n(q.c[1])} r ${n(q.r)}` : tr("výkres značka středu pohled <p> střed x y [r R]"));
};

/** hlášení kontroly R16: list agenta ✗, člověk ⚠ (kód drawing.arc-center) */
export function centerIssues(r: CenterCheck | null, o: { sheetId?: string; sheetName?: string; agent?: boolean } = {}): DrawingIssue[] {
  if (!r?.items.length) return [];
  const text = tr("střed oblouku neurčen (R16) – {0}/{1} určeno: {2}; {3}", r.ok, r.total, r.items.slice(0, 6).map(centerItemText).join("; ") + (r.items.length > 6 ? tr("; a dalších {0}", r.items.length - 6) : ""), HOW(r.items));
  return [{ level: o.agent ? "error" : "warn", code: "drawing.arc-center", kind: "other", text, data: { total: r.total, ok: r.ok, items: r.items, agent: !!o.agent, ...(o.sheetName ? { sheetName: o.sheetName } : {}) }, ...(o.sheetId ? { sheetId: o.sheetId } : {}) }];
}

/**
 * Brána exportu (R16, všechny cesty agenta – stejné místo jako kontrola kót R8): list agenta s neurčeným středem oblouku se
 * neexportuje. List člověka / ze souboru projde (⚠ v hlášení listu).
 */
export function centerGate(s: Pick<DrawingDoc, "by"> | undefined, sheetName: string, r: CenterCheck | null): void {
  // „loaded“ (otevřít / --open / HTTP open) = list agenta jako u brány R8 (OPP1-15)
  if (!r?.items.length || !(!s || s.by === "agent" || s.by === "loaded")) return;
  throw new CodedError("drawing.arc-center", [sheetName, tr("export odmítnut – výkres agenta musí mít určený střed každého oblouku (R16): {0}; {1}", r.items.slice(0, 6).map(centerItemText).join("; "), HOW(r.items))], undefined, "error");
}
