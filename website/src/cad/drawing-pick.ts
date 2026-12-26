/**
 * Kandidáti výběru nástroje Kóta pod kurzorem (vlna 24, B07a/b/c, Q-U12c) – čisté funkce bez DOM.
 *
 * `pickViewEnt` (drawing.ts) vrací jediného „nejlepšího“ kandidáta; u soustředných kružnic (Ø85 vedle Ø90) nebo hrany vedle
 * vrcholu pak klik vezme sousední entitu. Tady je SEŘAZENÝ seznam všech entit v dosahu (bod / hrana / kružnice), aby šlo
 * mezi nimi přepínat (Tab, Alt + kolečko) a předzvýraznit vybraného kandidáta s popisem:
 * - **střed kružnice / oblouku** má vlastní druh („střed“) a přednost před ostatními body (B07b);
 * - vrchol (konec hrany) má přednost před hranou, když je kurzor u něj (výběr hrany místo vrcholu dával 112 místo 120 – Q-U12c);
 * - viditelná entita před skrytou, bližší před vzdálenější.
 */
import { arcCoverage, type DimPick, type ViewEnt } from "./drawing";
import { tr } from "./i18n";
import type { Vec2 } from "./types";

const TWO_PI = 2 * Math.PI;
const dist = (a: Vec2, b: Vec2) => Math.hypot(b[0] - a[0], b[1] - a[1]);
type Arc = Extract<ViewEnt, { t: "arc" }>;
const full = (e: Arc) => Math.abs(e.da) >= TWO_PI - 1e-9;
const arcPos = (e: Arc, phi: number) => (((e.da > 0 ? phi - e.a0 : e.a0 - phi) % TWO_PI) + TWO_PI) % TWO_PI;
const arcPoint = (e: Arc, t: number): Vec2 => [e.c[0] + e.r * Math.cos(e.a0 + e.da * t), e.c[1] + e.r * Math.sin(e.a0 + e.da * t)];

/** kandidát výběru: entita + druh bodu (střed / vrchol) + vzdálenost od kurzoru (souřadnice pohledu) */
export type PickCand = { pick: DimPick; what: "center" | "vertex" | "edge" | "circle" | "arc"; d: number; hidden: boolean };

/**
 * Všichni kandidáti v dosahu `tol` (souřadnice pohledu), seřazení: střed kružnice, vrchol, kružnice / oblouk, hrana – v rámci
 * druhu podle vzdálenosti; viditelné před skrytými. `want` jako pickViewEnt (point = jen body, line = jen hrany).
 */
export function pickCandidates(ents: readonly ViewEnt[], q: Vec2, tol: number, want: "any" | "point" | "line" = "any"): PickCand[] {
  const curveTol = 0.6 * tol;
  const out: PickCand[] = [];
  const seenP = new Set<string>();
  const addPoint = (p: Vec2, what: "center" | "vertex", hidden: boolean) => {
    const d = dist(p, q);
    if (d > tol) return;
    const k = `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
    if (seenP.has(k)) return;
    seenP.add(k);
    out.push({ pick: { kind: "point", p }, what, d, hidden });
  };
  const seenC = new Set<string>();
  for (const e of ents) {
    if (e.t === "line") {
      if (want !== "line") {
        addPoint(e.a, "vertex", !!e.hidden);
        addPoint(e.b, "vertex", !!e.hidden);
      }
      if (want === "point") continue;
      const L = dist(e.a, e.b);
      if (L < 1e-9) continue;
      const ux = (e.b[0] - e.a[0]) / L;
      const uy = (e.b[1] - e.a[1]) / L;
      const t = ux * (q[0] - e.a[0]) + uy * (q[1] - e.a[1]);
      if (t < 0 || t > L) continue;
      const d = Math.abs(ux * (q[1] - e.a[1]) - uy * (q[0] - e.a[0]));
      if (d <= curveTol) out.push({ pick: { kind: "line", a: e.a, b: e.b }, what: "edge", d, hidden: !!e.hidden });
    } else {
      if (want !== "line") {
        addPoint(e.c, "center", !!e.hidden);
        if (!full(e)) {
          addPoint(arcPoint(e, 0), "vertex", !!e.hidden);
          addPoint(arcPoint(e, 1), "vertex", !!e.hidden);
        }
      }
      if (want !== "any") continue;
      const d = Math.abs(dist(q, e.c) - e.r);
      if (d > curveTol) continue;
      if (!full(e) && arcPos(e, Math.atan2(q[1] - e.c[1], q[0] - e.c[0])) > Math.abs(e.da)) continue;
      const k = `${e.c[0].toFixed(4)},${e.c[1].toFixed(4)},${e.r.toFixed(4)}`;
      if (seenC.has(k)) continue;
      seenC.add(k);
      const fl = arcCoverage(ents as ViewEnt[], e.c, e.r) > Math.PI + 1e-6;
      out.push({ pick: { kind: "circle", c: e.c, r: e.r, full: fl }, what: fl ? "circle" : "arc", d, hidden: !!e.hidden });
    }
  }
  const rank = (c: PickCand) => (c.what === "center" ? 0 : c.what === "vertex" ? 1 : c.what === "circle" || c.what === "arc" ? 2 : 3);
  // vrchol / střed jen když je kurzor opravdu u něj (do 60 % dosahu); jinak má přednost křivka pod kurzorem
  const near = (c: PickCand) => c.pick.kind !== "point" || c.d <= 0.6 * tol;
  return out.sort((a, b) => Number(!near(a)) - Number(!near(b)) || Number(a.hidden) - Number(b.hidden) || rank(a) - rank(b) || a.d - b.d);
}

const fmt = (n: number) => (Math.round(n * 1000) / 1000).toString().replace(".", ",");

/** popis kandidáta pro předzvýraznění („kružnice Ø85“, „střed kružnice“, „vrchol“, „hrana 120“) */
export function candLabel(c: PickCand): string {
  const p = c.pick;
  const hid = c.hidden ? tr(" (skrytá)") : "";
  if (p.kind === "circle") return (c.what === "circle" ? tr("kružnice Ø{0}", fmt(2 * p.r)) : tr("oblouk R{0}", fmt(p.r))) + hid;
  if (p.kind === "line") return tr("hrana {0}", fmt(dist(p.a, p.b))) + hid;
  return (c.what === "center" ? tr("střed kružnice") : tr("vrchol")) + hid;
}

/**
 * C11 (vlna 24): značka drsnosti se přichytí na obrys (viditelná hrana) nebo na odkaz / pomocnou čáru kóty – nejbližší bod
 * na čáře v dosahu `tol` (mm listu). null = v dosahu není obrys ani odkaz (do volné plochy, třeba dovnitř díry, se nevkládá).
 */
export function snapToOutline(polys: readonly { layer: string; pts: Vec2[]; fill?: boolean }[], q: Vec2, tol: number): Vec2 | null {
  let best: Vec2 | null = null;
  let bd = tol;
  for (const p of polys) {
    if (p.fill || (p.layer !== "visible" && p.layer !== "dim")) continue;
    for (let i = 1; i < p.pts.length; i++) {
      const a = p.pts[i - 1];
      const b = p.pts[i];
      const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
      const t = L2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / L2));
      const c: Vec2 = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
      const d = dist(c, q);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
  }
  return best;
}
