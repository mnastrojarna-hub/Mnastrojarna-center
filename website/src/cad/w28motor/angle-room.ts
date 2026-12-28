/** KT28-10: hodnota úhlu, přes kterou vede hrana nebo čára jiné kóty, si najde jiný poloměr oblouku nebo protější úhel (jen kóty umístěné programem). */
import { withAnnotations, type DrawingResult } from "../drawing";
import type { DrawingAnnotation } from "../types";
import { offSheetUnits } from "../drawing-outcheck";
import { overlapsAll } from "../w26vykres/frame-gap";

const STEPS = [4, -4, 8, -8, 12, 16, 20, 26];
/** oblouk daleko od vrcholu (rameno je krátká hrana na druhém konci dílu – oblouk pak vyjde až za list): zkusí se i u vrcholu */
const NEAR = [12, 18, 26, 36, 50];
const FAR = 60;

type Angle = Extract<DrawingAnnotation, { type: "dim"; kind: "angle" }> & { arms?: string[] };

/** táž kóta s myšleným ramenem („h“) z druhého konce šikmé hrany */
function otherCorner(a: Angle): Angle | null {
  const move = (o1: Angle["a"], o2: Angle["a"], h1: Angle["a"], h2: Angle["a"]): [Angle["a"], Angle["a"]] => {
    const far = Math.hypot(o1[0] - h1[0], o1[1] - h1[1]) > Math.hypot(o2[0] - h1[0], o2[1] - h1[1]) ? o1 : o2;
    return [[far[0], far[1]], [far[0] + h2[0] - h1[0], far[1] + h2[1] - h1[1]]];
  };
  if (a.arms?.[1] === "h") {
    const [a2, b2] = move(a.a, a.b, a.a2, a.b2);
    return { ...a, a2, b2 };
  }
  if (a.arms?.[0] === "h") {
    const [p, q] = move(a.a2, a.b2, a.a, a.b);
    return { ...a, a: p, b: q };
  }
  return null;
}

export function angleRoom(res: DrawingResult, anns0: readonly DrawingAnnotation[]): { anns: DrawingAnnotation[]; before: number; after: number } {
  let anns = [...anns0];
  // kóta za hranou listu není překryv, ale výstup ji odmítne – počítá se stejně
  const count = (a: DrawingAnnotation[]) => {
    const out = withAnnotations(res, a);
    return overlapsAll(out) + offSheetUnits(out).size;
  };
  const before = count(anns);
  let n = before;
  for (const a of anns0) {
    if (!n) break;
    if (a.type !== "dim" || a.kind !== "angle" || a.placed === "user") continue;
    const rest = count(anns.filter((x) => x.id !== a.id));
    if (rest >= n) continue; // kóta sama v žádném překryvu není
    // protější (vrcholový) úhel má tutéž hodnotu a často leží ve volném místě vně tvaru; myšlené rameno může vést i z druhého rohu
    const other = otherCorner(a as Angle);
    const tries = [a as Angle, ...(other ? [other] : [])].flatMap((x) => [0, 180].flatMap((turn) => [...[0, ...STEPS].map((d) => a.offset + d), ...(a.offset > FAR ? NEAR : [])].map((offset) => ({ x, turn, offset, jog: undefined as number | undefined }))));
    // poslední možnost: hodnota vedle šipky úzkého úhlu
    if (a.jog === undefined) tries.push(...tries.flatMap((t) => [8, -8, 12, -12].map((jog) => ({ ...t, jog }))));
    for (const t of tries) {
      if (t.offset < 6) continue;
      const next = anns.map((x) => (x.id === a.id ? ({ ...t.x, offset: t.offset, ...(t.jog ? { jog: t.jog } : {}), ang: ((a.ang + t.turn + 540) % 360) - 180 } as DrawingAnnotation) : x));
      const m = count(next);
      if (m < n) [anns, n] = [next, m];
      if (n <= rest) break;
    }
  }
  return { anns, before, after: n };
}
