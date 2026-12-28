/** Kontrola a popis nápisu na dílu (prvek Text): jeden popis „text „MNCAD 01“ výška 12 · hloubka 1“. */
import type { CheckView, DimReq, DimSuggestion } from "../dim-complete";
import type { GText } from "../drawing-dims-geom";
import { tr } from "../i18n";
import type { Vec2, Vec3 } from "../types";

const num = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");
/** řádky popisu: nápis (delší po slovech, řádek nejvýš 40 znaků – drawing.note-style) a pod ním výška a hloubka */
function linesOf(t: GText): string[] {
  const out: string[] = [];
  for (const w of tr("text „{0}“", t.text).split(/\s+/)) {
    if (out.length && (out[out.length - 1] + " " + w).length <= 38) out[out.length - 1] += ` ${w}`;
    else out.push(w);
  }
  return [...out, t.cut ? tr("výška {0} · hloubka {1}", num(t.height), num(t.depth)) : tr("výška {0} · vystouplý {1}", num(t.height), num(t.depth))];
}
const label = (t: GText) => (t.cut ? tr("text „{0}“ výška {1} · hloubka {2}", t.text, num(t.height), num(t.depth)) : tr("text „{0}“ výška {1} · vystouplý {2}", t.text, num(t.height), num(t.depth)));
const flat = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim();

export const textReq = (t: GText): DimReq => ({ id: `brep:text:${t.id}`, kind: "size", label: label(t), source: t.name, dim: "lin", value: t.height, byValue: true, textMark: t, status: "missing" });

/** nápis je určený, když je na listu jeho text a u něj výška písma i hloubka */
export function textMatch(reqs: DimReq[], texts: readonly string[]): void {
  for (const q of reqs) {
    const t = q.textMark;
    if (!t) continue;
    const ok = texts.some((s) => {
      const f = flat(s);
      const i = f.indexOf(flat(t.text));
      if (i < 0) return false;
      const nums = ((f.slice(0, i) + " " + f.slice(i + flat(t.text).length)).match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(",", ".")));
      return [t.height, t.depth].every((v) => nums.some((x) => Math.abs(x - v) < 0.005));
    });
    q.status = ok ? "ok" : "missing";
  }
}

/** popis s odkazem na konec nápisu v pohledu, který ho vidí zepředu */
export function textCallout(q: DimReq, views: readonly CheckView[]): DimSuggestion | null {
  const t = q.textMark!;
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const v = views.filter((x) => x.cam && !x.brk && Math.abs(dot(x.cam.d, t.n)) > 0.5).sort((a, b) => Math.abs(dot(b.cam!.d, t.n)) - Math.abs(dot(a.cam!.d, t.n)))[0];
  if (!v?.cam) return null;
  const { d, x } = v.cam;
  const up: Vec3 = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]];
  const w: Vec3 = [t.n[1] * t.u[2] - t.n[2] * t.u[1], t.n[2] * t.u[0] - t.n[0] * t.u[2], t.n[0] * t.u[1] - t.n[1] * t.u[0]];
  const pt = (a: number, b: number): Vec2 => {
    const p = [0, 1, 2].map((k) => t.c[k] + t.u[k] * a * t.half[0] + w[k] * b * t.half[1]) as Vec3;
    return [dot(p, x), -dot(p, up)];
  };
  const tip = [pt(0.6, 1), pt(-0.6, 1), pt(0.6, -1), pt(-0.6, -1)].sort((a, b) => a[1] - b[1] || b[0] - a[0])[0];
  // vývod nad obrys pohledu – číslo nesmí ležet v písmenech
  const at: Vec2 = [tip[0] + 6, Math.min(tip[1], v.y0) - 6];
  return { kind: "callout", view: v.key, tip, at, lines: linesOf(t) };
}
