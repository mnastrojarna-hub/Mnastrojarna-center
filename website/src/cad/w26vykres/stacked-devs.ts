/**
 * Vlna 26 (nález A4): mezní úchylky nad sebou („Ø28 H7“ a malým písmem +0,021 / 0) jsou v PDF tři samostatné texty. Výtah
 * předlohy je přiřadí zpět k popisu („20 +0,1 -0,05“; u „Ø28 H7“ je určuje uložení) – jinak by „0“ četl jako další kótu a toleranci ztratil.
 */
import type { TextItem } from "../reference/geom";

const DEV = /^[+\-−]?\d+(?:[.,]\d+)?$/;
const signed = (s: string) => /^[+\-−]/.test(s) && /[1-9]/.test(s);

export function joinStackedDevs(texts: readonly TextItem[]): TextItem[] {
  const small = texts.filter((t) => DEV.test(t.s.trim()));
  const drop = new Set<TextItem>();
  const add = new Map<TextItem, string>();
  /** poloha `q` vůči `o`: podél řádku a kolmo nahoru */
  const rel = (o: TextItem, q: TextItem) => {
    const c = Math.cos((o.rot * Math.PI) / 180);
    const s = Math.sin((o.rot * Math.PI) / 180);
    const [x, y] = [q.p[0] - o.p[0], q.p[1] - o.p[1]];
    return { u: x * c + y * s, v: -x * s + y * c };
  };
  const sameRot = (a: TextItem, b: TextItem) => Math.abs(((a.rot - b.rot + 540) % 360) - 180) < 1;
  for (const lo of small) {
    if (drop.has(lo)) continue;
    const up = small.find((t) => {
      if (t === lo || drop.has(t) || !sameRot(t, lo) || Math.abs(t.h - lo.h) > 0.1 * lo.h) return false;
      const r = rel(lo, t);
      return Math.abs(r.u) < 0.5 * lo.h && r.v > 0.7 * lo.h && r.v < 2 * lo.h;
    });
    if (!up || !(signed(lo.s.trim()) || signed(up.s.trim()))) continue;
    const label = texts
      .filter((t) => t !== lo && t !== up && lo.h < 0.75 * t.h && sameRot(t, lo) && /\d/.test(t.s))
      .map((t) => ({ t, r: rel(t, lo) }))
      .filter(({ t, r }) => r.v > -0.8 * t.h && r.v < 0.8 * t.h && r.u > 0.25 * t.s.length * t.h && r.u < 0.9 * t.s.length * t.h + 2 * t.h)
      .sort((a, b) => a.r.u - b.r.u)[0]?.t;
    if (!label || add.has(label)) continue;
    drop.add(lo).add(up);
    // uložení (H7) úchylky určuje samo; bez něj se připíšou jako „20 +0,1 -0,05“
    const n = (s: string, d: string) => (/^[+\-−]/.test(s) ? s.replace("−", "-") : d + s);
    add.set(label, /\d\s*[A-Za-z]{1,2}\d{1,2}(?!\d)/.test(label.s) ? "" : ` ${n(up.s.trim(), "+")} ${n(lo.s.trim(), "-")}`);
  }
  return add.size ? texts.filter((t) => !drop.has(t)).map((t) => (add.has(t) ? { ...t, s: t.s.trimEnd() + add.get(t)! } : t)) : [...texts];
}
