/**
 * Průběh výpočtu pevnosti a tepla (ZV28-03): síť → sestavení soustavy → řešení. Dřív jeden krok na celou síť, takže velký díl
 * stál minuty bez posunu a hlídač ho popsal jako „přestavba modelu, 1/1“ (LT28-19, vnitřní válec podvozku).
 */
import { tr } from "../i18n";

export type Stage = "mesh" | "matrix" | "solve" | "modes" | "heat";
/** podíl z celého výpočtu 0–1 */
type Post = (part: number, stage: Stage) => void;
let post: Post | null = null;
let [from, to] = [0, 1];
let best = -1;

/** příjemce po dobu výpočtu; podíl nikdy neklesne */
export function withWork<T>(p: Post | undefined, f: () => T): T {
  const keep = [post, from, to, best] as const;
  [post, from, to, best] = [p ?? null, 0, 1, -1];
  try {
    return f();
  } finally {
    [post, from, to, best] = keep;
  }
}
/** následující hlášení patří do tohoto úseku celku */
export function span(a: number, b: number): void {
  [from, to] = [a, b];
}
/** hotový podíl fáze; síť je pětina úseku, soustava desetina, zbytek řešení */
const PART: Record<Stage, [number, number]> = { mesh: [0, 0.2], matrix: [0.2, 0.3], solve: [0.3, 1], modes: [0, 1], heat: [0, 1] };
export function tick(stage: Stage, part: number): void {
  if (!post) return;
  const [a, b] = PART[stage];
  const pct = Math.floor(100 * (from + (to - from) * (a + (b - a) * Math.max(0, Math.min(1, part)))));
  if (pct <= best) return;
  best = pct;
  post(pct / 100, stage);
}

/** věta pro okno, CLI i plugin; `pct` = hotová procenta */
export function workText(op: string, stage: string, pct: number): string {
  const what = stage === "mesh" ? tr("tvořím síť") : stage === "matrix" ? tr("sestavuji soustavu") : stage === "modes" ? tr("hledám vlastní kmity") : tr("řeším soustavu");
  return op === "heat" ? tr("Teplo: {0} ({1} %)", what, pct) : tr("Pevnost: {0} ({1} %)", what, pct);
}
