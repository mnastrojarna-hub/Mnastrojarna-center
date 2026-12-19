/**
 * Kotvy prvků v pohledech výkresu (vlna 24 kolo 6, R15b – VER4-vp-R15b / VER-R15b / REG-2-1).
 *
 * Ruční kóta, jejíž bod leží na středu díry (nebo válce), se váže na PRVEK modelu, ne jen na souřadnice pohledu. Dřív se
 * po posunutí díry (`upravit "Díra 1" position=…`) bod kóty v nynější geometrii nenašel – kóta byla „osiřelá, geometrie
 * zanikla“ a přepočet hlásil „kóty sedí na geometrii (žádná nová hodnota)“, i když se rozměr změnil (20 → 35).
 *
 * * **Kotva** = bod prvku v souřadnicích pohledu (střed díry / válce promítnutý kamerou pohledu). Jádro výkresu je připojí ke
 *   každému pohledu (`withAnchors` – kernel-ops, drawing-dims-harness) z dokumentu (`featureAnchors`).
 * * **Vazba bodu kóty** `fref[i] = { f, d }` (bod a / b délkové kóty, střed kóty průměru / poloměru): id kotvy a posun bodu
 *   od ní. Zapíše ji vložení kóty (`bindAnchors` – textová cesta `výkres kóta …` i výběr myší v okně výkresu) a zůstává
 *   i po přepočtu (posun od prvku se nemění).
 * * **Dohledání** (`followAnchors`, volá ho `resolveDim`): bod vázaný na prvek jde s kotvou; druhý bod délkové kóty na hraně
 *   kolmé ke směru měření se posune po své hraně (stejná hodnota, kóta zůstane rovná). Kóta pak dostane nynější hodnotu
 *   („moved“ → `výkres přepočítat` ji uloží), ne stav „osiřelá“. Prvek smazaný / potlačený = kotva chybí = kóta osiřelá
 *   jako dřív (nikdy tiše nesmazaná).
 *
 * Čisté funkce bez jádra; z cad/drawing.ts jen typy (žádný cyklus importů za běhu).
 */
import type { Cam, DimAnn, NewDim, PlacedView, ViewEnt } from "./drawing";
import type { CadDoc, Vec2, Vec3 } from "./types";

/** kotva prvku v souřadnicích modelu (id = id prvku, u díry s více body `id:i`) */
export type Anchor3 = { id: string; p: Vec3 };
/** kotva prvku v souřadnicích pohledu */
export type ViewAnchor = { id: string; p: Vec2 };
/** pohled s kotvami prvků */
export type AnchorView = PlacedView & { anchors?: ViewAnchor[] };
/** vazba bodu kóty na kotvu prvku: id kotvy a posun bodu od ní (souřadnice pohledu) */
export type DimFRef = { f: string; d: Vec2 };
type WithFRef = { fref?: (DimFRef | null)[] };

/** tolerance shody bodu s kotvou [mm modelu] – jako dohledání kót (drawing.ts REF_TOL) */
const TOL = 0.01;
const near = (a: Vec2, b: Vec2, t = TOL) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= t;
const dot3 = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const r5 = (x: number) => Math.round(x * 1e5) / 1e5;
/** promítnutí bodu modelu do pohledu – stejně jako drawing.ts `proj` (y dolů) */
const projQ = (c: Cam, p: Vec3): Vec2 => [r5(dot3(p, c.x)), r5(-dot3(p, cross3(c.d, c.x)))];

/** vazba bodů kóty na prvky (null = kóta bez vazby) */
export const frefOf = (a: DimAnn | NewDim): (DimFRef | null)[] | undefined => (a as WithFRef).fref;

/** kotvy prvků dílu: středy děr (bod vrtání) a válců / kuželů / trubek zadaných čísly */
export function featureAnchors(doc: Pick<CadDoc, "kind" | "features">): Anchor3[] {
  if (doc.kind === "assembly" || doc.kind === "draft") return [];
  const out: Anchor3[] = [];
  for (const f of doc.features ?? []) {
    if (f.suppressed) continue;
    if (f.type === "hole") {
      if (f.points?.length) {
        f.points.forEach((r, i) => {
          const p = (r as { kind?: string; p?: Vec3 }).kind === "xyz" ? (r as { p: Vec3 }).p : null;
          if (p) out.push({ id: `${f.id}:${i}`, p: [...p] as Vec3 });
        });
      } else out.push({ id: f.id, p: [...f.position] as Vec3 });
    } else if ((f.type === "cylinder" || f.type === "cone" || f.type === "tube") && !f.positionRef) out.push({ id: f.id, p: [...f.position] as Vec3 });
  }
  return out;
}

/** pohledy výkresu s kotvami prvků (pohled bez kamery kotvy nedostane) */
export function withAnchors<V extends PlacedView>(views: V[], anchors: readonly Anchor3[] | undefined): (V & { anchors?: ViewAnchor[] })[] {
  // vlna 25 kolo 14 (drw5): i prázdný seznam kotev se zapíše – kóta vázaná na smazaný prvek je pak poznat (žádná kotva)
  if (!anchors) return views;
  return views.map((v) => (v.cam ? { ...v, anchors: anchors.map((a) => ({ id: a.id, p: projQ(v.cam!, a.p) })) } : v));
}

const anchorsOf = (v: PlacedView | undefined): ViewAnchor[] => (v as AnchorView | undefined)?.anchors ?? [];

/** vazba jednoho bodu: bod na kotvě, nebo na kružnici se středem na kotvě (kvadrant díry) */
function refOf(v: PlacedView, p: Vec2): DimFRef | null {
  const an = anchorsOf(v);
  const hit = an.find((x) => near(x.p, p));
  if (hit) return { f: hit.id, d: [0, 0] };
  for (const e of v.ents ?? []) {
    if (e.t !== "arc" || Math.abs(Math.hypot(p[0] - e.c[0], p[1] - e.c[1]) - e.r) > 2 * TOL) continue;
    const c = an.find((x) => near(x.p, e.c));
    if (c) return { f: c.id, d: [r5(p[0] - c.p[0]), r5(p[1] - c.p[1])] };
  }
  return null;
}

/**
 * Vazba nové kóty na prvky modelu (vložení kóty – text i výběr myší): body na středu díry / válce dostanou `fref`.
 * Kóta hrany a úhlová kóta se váží na hrany (drawing.ts resolveLine) – beze změny; kóta listu / bez kotev beze změny.
 */
export function bindAnchors<T extends DimAnn | NewDim>(views: readonly PlacedView[], a: T): T {
  if (a.view === "sheet") return a;
  const v = views.find((x) => x.key === a.view);
  if (!v || !anchorsOf(v).length) return a;
  let refs: (DimFRef | null)[] | null = null;
  if (a.kind === "diameter" || a.kind === "radius") {
    const c = (a as Extract<DimAnn, { c: Vec2 }>).c;
    const hit = anchorsOf(v).find((x) => near(x.p, c));
    refs = hit ? [{ f: hit.id, d: [0, 0] }] : null;
  } else if (a.kind !== "angle" && "a" in a && !("edge" in a && a.edge)) {
    const r = [refOf(v, a.a), refOf(v, a.b)];
    refs = r.some(Boolean) ? r : null;
  }
  if (!refs) {
    if (!frefOf(a)) return a;
    const { fref: _drop, ...rest } = a as T & WithFRef;
    void _drop;
    return rest as T;
  }
  return { ...a, fref: refs } as T;
}

/** hrana pohledu (úsečka), na které bod leží: jednotkový směr a konce */
function lineAt(ents: readonly ViewEnt[], p: Vec2): { u: Vec2; a: Vec2; b: Vec2 } | null {
  for (const e of ents) {
    if (e.t !== "line") continue;
    const L = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]);
    if (L < 1e-9) continue;
    const u: Vec2 = [(e.b[0] - e.a[0]) / L, (e.b[1] - e.a[1]) / L];
    const w: Vec2 = [p[0] - e.a[0], p[1] - e.a[1]];
    const t = u[0] * w[0] + u[1] * w[1];
    if (t < -TOL || t > L + TOL || Math.abs(u[0] * w[1] - u[1] * w[0]) > TOL) continue;
    return { u, a: e.a, b: e.b };
  }
  return null;
}
const onSeg = (l: { a: Vec2; b: Vec2 }, p: Vec2) => {
  const L = Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
  const t = ((p[0] - l.a[0]) * (l.b[0] - l.a[0]) + (p[1] - l.a[1]) * (l.b[1] - l.a[1])) / (L || 1);
  return t >= -TOL && t <= L + TOL;
};

/**
 * Kóta s body vázanými na prvky přenesenými na nynější polohu kotev (volá `resolveDim`). Kotva, která v pohledu není
 * (prvek smazaný, potlačený), bod nepřenese – kóta se pak hodnotí jako dřív (osiřelá). Beze změny = tentýž objekt.
 */
export function followAnchors(v: PlacedView, a: DimAnn): DimAnn {
  const fr = frefOf(a);
  const an = anchorsOf(v);
  if (!fr?.length || !an.length) return a;
  const at = (r: DimFRef | null | undefined): Vec2 | null => {
    const x = r ? an.find((q) => q.id === r.f) : null;
    return x && r ? [r5(x.p[0] + r.d[0]), r5(x.p[1] + r.d[1])] : null;
  };
  if (a.kind === "diameter" || a.kind === "radius") {
    const c = at(fr[0]);
    return c && !near(c, a.c) ? { ...a, c } : a;
  }
  if (a.kind === "angle" || !("a" in a) || a.edge) return a;
  const pts: [Vec2, Vec2] = [a.a, a.b];
  const now = pts.map((p, i) => at(fr[i]));
  const shift = now.map((q, i) => (q ? ([q[0] - pts[i][0], q[1] - pts[i][1]] as Vec2) : null));
  const D = shift.find((s) => s && Math.hypot(s[0], s[1]) > TOL);
  if (!D) return a;
  // směr měření: vodorovná / svislá kóta pevně, šikmá podle bodů
  const m: Vec2 | null = a.kind === "horizontal" ? [1, 0] : a.kind === "vertical" ? [0, 1] : null;
  const out = pts.map((p, i): Vec2 => {
    if (now[i]) return now[i]!;
    // nevázaný bod na hraně kolmé ke směru měření: posun po hraně o průmět posunu prvku (hodnota se tím nemění)
    const l = m ? lineAt(v.ents ?? [], p) : null;
    if (!l || !m || Math.abs(l.u[0] * m[0] + l.u[1] * m[1]) > 1e-3) return p;
    const k = D[0] * l.u[0] + D[1] * l.u[1];
    const q: Vec2 = [r5(p[0] + k * l.u[0]), r5(p[1] + k * l.u[1])];
    return Math.abs(k) > TOL && onSeg(l, q) ? q : p;
  });
  return { ...a, a: out[0], b: out[1] };
}
