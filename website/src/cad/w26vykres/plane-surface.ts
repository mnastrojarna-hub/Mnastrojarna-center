/**
 * Vlna 27 (V26-05): vlastní drsnost dosedací a těsnicí plochy. MCAD ji navrhne jen tam, kde to říká model: rovina označená jako
 * základna nebo funkční plocha, a plocha, u které popis nebo technická podmínka píše, že dosedá či těsní. Z tvaru samotného to
 * spolehlivě nejde (drážka O-kroužku vypadá jako zápich, dotyk dvou dílů v sestavě nemusí být dosedací plocha), proto se nehádá.
 */
import { annToSheet, type DrawingResult } from "../drawing";
import type { CadDoc, DrawingAnnotation, FunctionalMark, Vec2, Vec3 } from "../types";
import { facesOf } from "../w26vyroba/tech-faces";
import { tr } from "../i18n";

export type PlaneNeed = { id: string; label: string; n: Vec3; c: Vec3; ra: number };

const SEAL = /(?<!\p{L})těsn|(?<!\p{L})seal|dicht/iu;
const SEAT = /dosed|dosad|(?<!\p{L})seat|mating|auflage|anlage/iu;
const HAS_RA = /(?<!\p{L})R[az]\s*\d/u;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** proč plocha drsnost potřebuje; null = model o ní nic neříká, nebo drsnost sám předepisuje */
function reason(m: FunctionalMark): string | null {
  if (m.kind === "datum") return tr("základna {0}", m.label ?? "?");
  if (m.kind === "functional") return tr("funkční plocha");
  if (m.kind === "spec") return m.seat && !m.ra ? tr("dosedací plocha") : null;
  if (m.kind !== "note" && m.kind !== "condition") return null;
  const t = `${m.text ?? ""} ${m.place ?? ""}`;
  return HAS_RA.test(t) ? null : SEAL.test(t) ? tr("těsnicí plocha") : SEAT.test(t) ? tr("dosedací plocha") : null;
}

/** roviny modelu, které mají mít vlastní drsnost (každá jednou); obecná drsnost 1,6 a jemnější stačí */
export function planeNeeds(doc: Pick<CadDoc, "functional" | "kind">, general?: string): PlaneNeed[] {
  if (doc.kind === "assembly" || doc.kind === "draft") return [];
  const all = Number(/R[az]?\s*(\d+(?:[.,]\d+)?)/i.exec(general ?? "")?.[1]?.replace(",", ".") ?? Infinity);
  const list = doc.functional ?? [];
  // plocha, u které drsnost už někdo předepsal slovy, návrh nedostane
  const given = new Set(list.filter((m) => m.ra || HAS_RA.test(m.text ?? "")).flatMap((m) => facesOf(m).map((f) => f.face!.index)));
  const out = new Map<number, PlaneNeed>();
  for (const m of list) {
    const why = reason(m);
    if (!why || all <= 1.6) continue;
    for (const f of facesOf(m)) {
      if (f.geom?.t !== "plane" || given.has(f.face!.index) || out.has(f.face!.index)) continue;
      out.set(f.face!.index, { id: `${m.id}-F${f.face!.index + 1}`, label: why, n: f.geom.n, c: f.geom.c, ra: 1.6 });
    }
  }
  return [...out.values()];
}

/** `on` = značka smí stát přímo na hraně (materiál je pod ní nebo vpravo od ní – ISO 21920-1: značka stojí vně materiálu) */
export type PlaneEdge = { res: DrawingResult; ann: DrawingAnnotation; on: boolean };

/**
 * Hrana, kterou je rovina v pohledu vidět zboku, jako pomocná kóta pro umístění značky (na list se nekreslí), a výsledek jen
 * s touto hranou – jiná plocha ve stejné výšce tak značku nedostane.
 */
/** končí na úsečce (uvnitř) aspoň jedna šrafovací čára listu? */
function hatched(res: DrawingResult, view: string, e: { a: Vec2; b: Vec2 }): boolean {
  const a = annToSheet(res.views, view, e.a);
  const b = annToSheet(res.views, view, e.b);
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 0.5) return false;
  return res.polys.some(
    (p) =>
      p.layer === "hatch" &&
      p.pts.some((q) => {
        const t = ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / L;
        return t > 0.1 && t < L - 0.1 && Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / L < 0.05;
      }),
  );
}
export function planeEdges(res: DrawingResult, need: PlaneNeed): PlaneEdge[] {
  const out: PlaneEdge[] = [];
  for (const v of res.views) {
    if (!v.cam || !v.ents || v.brk?.length) continue;
    const X = v.cam.x;
    const Y = cross(v.cam.d, v.cam.x).map((q) => -q) as Vec3;
    const L = Math.hypot(...need.n) || 1;
    const k: 0 | 1 | null = Math.abs(dot(need.n, X)) / L > 0.9999 ? 0 : Math.abs(dot(need.n, Y)) / L > 0.9999 ? 1 : null;
    if (k === null) continue;
    const p: Vec2 = [dot(need.c, X), dot(need.c, Y)];
    const on = v.ents.filter((e) => e.t === "line" && !e.hidden && Math.abs(e.a[k] - p[k]) < 2e-3 && Math.abs(e.b[k] - p[k]) < 2e-3);
    // hrana musí jít přes střed plochy (dělená hrana téže roviny stačí kterýmkoli dílem u středu)
    const span = on.filter((e) => e.t === "line" && Math.min(e.a[1 - k], e.b[1 - k]) <= p[1 - k] + 1e-3 && Math.max(e.a[1 - k], e.b[1 - k]) >= p[1 - k] - 1e-3);
    if (!span.length) continue;
    // celá hrana i přes díru (v řezu má tři úseky); úsek nad dírou, kde plocha není, značku nedostane
    const ends = (e: (typeof on)[number]) => (e.t === "line" ? [Math.min(e.a[1 - k], e.b[1 - k]), Math.max(e.a[1 - k], e.b[1 - k])] : [0, 0]);
    const chain = new Set(span);
    for (let grew = true; grew; ) {
      grew = false;
      for (const e of on) if (!chain.has(e) && [...chain].some((q) => ends(q)[0] <= ends(e)[1] + 1e-3 && ends(e)[0] <= ends(q)[1] + 1e-3)) grew = !!chain.add(e);
    }
    const parts = [...chain].filter((e) => !span.includes(e));
    // v řezu rozhodují šrafy: úsek, kterého se dotýkají, má pod sebou materiál, ústí díry ne
    const solid = [...chain].filter((e) => hatched(res, v.key, e as { a: Vec2; b: Vec2 }));
    const edge = solid.length ? solid : v.sec && parts.length ? parts : [...chain];
    const at: Vec2 = k === 0 ? [p[0], 0] : [0, p[1]];
    out.push({
      res: { ...res, views: res.views.map((x) => (x === v ? { ...x, ents: edge } : x)) },
      ann: { id: need.id, type: "dim", view: v.key, kind: k === 1 ? "vertical" : "horizontal", a: at, b: at, offset: 8 } as DrawingAnnotation,
      on: dot(need.n, k === 0 ? X : Y) < 0,
    });
  }
  return out;
}
