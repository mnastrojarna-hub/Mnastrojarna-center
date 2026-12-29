/**
 * Hromadné zarovnání délkových kót: `row` = všechny na jednu řadu (tu nejdál od pohledu), `spread` = řady nad sebou po stejném
 * rozestupu. Počítá se na listu, takže jdou zarovnat i kóty dvou pohledů vedle sebe. Měřená místa se nemění.
 */
import type { PlacedView } from "../drawing";
import { tr } from "../i18n";
import type { DrawingAnnotation, Vec2 } from "../types";
import { rowScale } from "./rows-outside";

type Lin = Extract<DrawingAnnotation, { type: "dim" }> & { kind: "horizontal" | "vertical" | "aligned"; a: Vec2; b: Vec2; offset: number };
export const isRowDim = (a: DrawingAnnotation): a is Lin => a.type === "dim" && (a.kind === "horizontal" || a.kind === "vertical" || a.kind === "aligned") && !a.ord;
export type AlignMode = "row" | "spread";

type Row = { i: number; a: Lin; /** směr kótovací čáry a kolmo k ní */ u: Vec2; n: Vec2; /** poloha řady podél n */ pos: number; /** směr od měřeného místa */ side: 1 | -1; from: number; to: number; /** o kolik se změní offset při posunu řady o 1 */ k: number };

function rowOf(views: readonly PlacedView[], a: Lin, i: number): Row | null {
  const v = views.find((x) => x.key === a.view);
  if (!v && a.view !== "sheet") return null;
  const S = (q: Vec2): Vec2 => (v ? [v.px + (q[0] - v.x0) * v.s, v.py + (q[1] - v.y0) * v.s] : q);
  const [A, B] = [S(a.a), S(a.b)];
  let u: Vec2 = a.kind === "horizontal" ? [1, 0] : a.kind === "vertical" ? [0, 1] : [B[0] - A[0], B[1] - A[1]];
  const L = Math.hypot(u[0], u[1]);
  if (L < 1e-6) return null;
  u = [u[0] / L, u[1] / L];
  // kolmice, podle které drawing.ts bere odsazení: vodorovná kóta dolů, svislá vpravo, šikmá vlevo od směru a → b
  const m: Vec2 = a.kind === "horizontal" ? [0, 1] : a.kind === "vertical" ? [1, 0] : [-u[1], u[0]];
  // společný směr pro všechny kóty skupiny: kladná složka
  const s = m[1] > 1e-6 || (Math.abs(m[1]) <= 1e-6 && m[0] > 0) ? 1 : -1;
  const n: Vec2 = [m[0] * s, m[1] * s];
  const t: Vec2 = [n[1], -n[0]];
  const [x, y] = [A[0] * t[0] + A[1] * t[1], B[0] * t[0] + B[1] * t[1]];
  return { i, a, u: t, n, pos: A[0] * n[0] + A[1] * n[1] + a.offset * s, side: (a.offset * s < 0 ? -1 : 1) as 1 | -1, from: Math.min(x, y), to: Math.max(x, y), k: s };
}

const r2 = (x: number) => Math.round(x * 100) / 100;
/** `name` = jak se kóta jmenuje v hlášce; vyhodí chybu, když kóty zarovnat nejde */
export function alignDims(views: readonly PlacedView[], anns: readonly DrawingAnnotation[], ids: readonly string[], mode: AlignMode, name: (a: DrawingAnnotation) => string, step = 7 * rowScale()): { anns: DrawingAnnotation[]; moved: string[] } {
  const pick = ids.flatMap((id) => {
    const i = anns.findIndex((a) => a.id === id);
    return i < 0 ? [] : [{ a: anns[i], i }];
  });
  const odd = pick.filter((x) => !isRowDim(x.a));
  if (odd.length) throw new Error(tr("zarovnat jdou jen délkové kóty, ne {0}", odd.map((x) => name(x.a)).join(", ")));
  if (pick.length < 2) throw new Error(tr("zarovnání potřebuje aspoň dvě délkové kóty"));
  if (!(step >= 3 && step <= 50)) throw new Error(tr("rozestup řad: 3 až 50 mm listu"));
  const rows = pick.flatMap((x) => rowOf(views, x.a as Lin, x.i) ?? []);
  const r0 = rows[0];
  const other = rows.find((r) => Math.abs(r.n[0] * r0.n[1] - r.n[1] * r0.n[0]) > 1e-3);
  if (other) throw new Error(tr("kóty {0} a {1} mají jiný směr – zarovnejte je zvlášť", name(r0.a), name(other.a)));
  const flip = rows.find((r) => r.side !== r0.side);
  if (flip) throw new Error(tr("kóty {0} a {1} leží na opačných stranách – zarovnejte je zvlášť", name(r0.a), name(flip.a)));
  const to = new Map<number, number>();
  if (mode === "row") {
    const s = [...rows].sort((p, q) => p.from - q.from);
    for (let i = 1; i < s.length; i++) if (s[i].from < s[i - 1].to - 0.5) throw new Error(tr("kóty {0} a {1} by se v jedné řadě překryly – použijte rozestup řad", name(s[i - 1].a), name(s[i].a)));
    const pos = r0.side > 0 ? Math.max(...rows.map((r) => r.pos)) : Math.min(...rows.map((r) => r.pos));
    for (const r of rows) to.set(r.i, pos);
  } else {
    // menší rozměr blíž k dílu (čáry se nekříží); první řada zůstane tam, kde je nejbližší z vybraných
    const s = [...rows].sort((p, q) => p.to - p.from - (q.to - q.from) || p.side * (p.pos - q.pos));
    const first = r0.side > 0 ? Math.min(...rows.map((r) => r.pos)) : Math.max(...rows.map((r) => r.pos));
    const lines: Row[][] = [];
    // kóty, které se nepřekrývají, smějí stát v téže řadě (řetězec)
    for (const r of s) {
      const l = lines.find((x, i) => i >= lines.length - 1 && x.every((q) => r.from >= q.to - 0.5 || r.to <= q.from + 0.5));
      if (l) l.push(r);
      else lines.push([r]);
    }
    lines.forEach((l, i) => l.forEach((r) => to.set(r.i, first + r0.side * i * step)));
  }
  const moved: string[] = [];
  const out = anns.map((a, i) => {
    const r = rows.find((x) => x.i === i);
    const d = r ? (to.get(i)! - r.pos) * r.k : 0;
    if (!r || Math.abs(d) < 0.01) return a;
    moved.push(a.id);
    return { ...r.a, offset: r2(r.a.offset + d), ...(a.auto || a.filled ? { placed: "user" as const } : {}) } as DrawingAnnotation;
  });
  return { anns: out, moved };
}
