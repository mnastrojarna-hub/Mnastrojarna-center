/**
 * Doplněná kóta, kterou po rozestoupení pohledů vygenerovaly i Chytré kóty: popis díry se napoprvé na list nevešel,
 * `výkres dokótovat` místo něj doplnil náhradu a s větším místem kolem pohledů vznikl i původní.
 */
import type { PlacedView } from "../drawing";
import { dimDuplicates } from "../drawing-dimdup";
import type { DrawingAnnotation, Vec2 } from "../types";

type Callout = Extract<DrawingAnnotation, { type: "callout" }>;
const autoOf = (a: DrawingAnnotation) => (a as { auto?: string }).auto;
/** „6× Ø10“ z popisu „6× Ø10 ↧22 rovnoměrně“ */
const headOf = (a: Callout) => /^\s*(\d+×\s*[^\s↧]+)/.exec(a.lines[0] ?? "")?.[1].replace(/\s+/g, "") ?? null;

/** střed kružnice pohledu, na kterou ukazuje šipka popisu */
function aim(v: PlacedView, a: Callout): Vec2 | null {
  const e = (v.ents ?? []).find((x) => x.t === "arc" && Math.abs(Math.hypot(a.tip[0] - x.c[0], a.tip[1] - x.c[1]) - x.r) < 0.02 + 0.01 * x.r);
  return e?.t === "arc" ? e.c : null;
}

/** id doplněných kót (`mine`), které list po novém rozmístění nese i jako vygenerované */
export function filledTwice(views: readonly PlacedView[], anns: readonly DrawingAnnotation[], mine: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  const own = (a: DrawingAnnotation) => mine.has(a.id) && !autoOf(a);
  for (const g of dimDuplicates(views, anns)) if (g.some(autoOf)) for (const a of g) if (own(a)) out.add(a.id);
  // popis pole děr smí ukazovat na kteroukoli z nich: týž počet a Ø na téže roztečné kružnici je týž popis
  const calls = anns.filter((a): a is Callout => a.type === "callout");
  for (const a of calls.filter(own)) {
    const v = views.find((x) => x.key === a.view);
    const [head, c] = [headOf(a), v && aim(v, a)];
    if (!v || !head || !c) continue;
    const on = (q: Vec2, p: Callout) => !!p.circle && Math.abs(Math.hypot(q[0] - p.circle.c[0], q[1] - p.circle.c[1]) - p.circle.r) < 0.02;
    for (const b of calls) {
      const d = autoOf(b) && b.view === a.view && headOf(b) === head ? aim(v, b) : null;
      if (d && calls.some((p) => p.view === a.view && autoOf(p)?.startsWith("pcd:") && on(c, p) && on(d, p))) out.add(a.id);
    }
  }
  return out;
}
