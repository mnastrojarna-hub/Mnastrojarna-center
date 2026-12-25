/**
 * Vlna 26 N22-01: mezikroky řešiče pohybu podle úhlu. Úhly motorů a mechanických vazeb (Ozubení, Hřeben, Šroub) se rozbalují vůči
 * předchozí poloze na nejbližší otáčku – to platí jen do 180° na jeden výpočet. Krok studie, ve kterém se motor (nebo díl za
 * převodem) otočí víc, se proto počítá po částech nejvýš 90°. Studie, kde je krok menší, se počítá beze změny (bitově stejně).
 */
import type { Mate } from "../types";
import { profileAt, type MotorProfile } from "../motor-model";

/** největší natočení na jeden výpočet [°] (rozbalení úhlu je jednoznačné do 180°; dvojnásobná rezerva pro součty rychlostí) */
export const MAX_TURN = 90;
/** pojistka: víc mezikroků na krok studie nemá smysl (nesmyslné zadání převodu) */
const MAX_SUBSTEPS = 720;

/**
 * Kolik stupňů největšího natočení v mechanismu připadá na jednotku motoru (° u rotačního, mm u lineárního) – po převodech:
 * ozubení i : 1, hřeben a šroub mm/ot. Horní odhad; nadhodnocení znamená jen víc mezikroků.
 */
export function turnPerUnit(kind: "rotary" | "linear", mateId: string, mates: readonly Mate[]): number {
  const start = mates.find((m) => m.id === mateId);
  if (!start) return kind === "rotary" ? 1 : 0;
  // rychlosti těles: ang [°/jednotka], lin [mm/jednotka]
  const ang = new Map<string, number>();
  const lin = new Map<string, number>();
  const put = (m: Map<string, number>, id: string, v: number) => {
    if (!Number.isFinite(v) || v <= (m.get(id) ?? 0) * (1 + 1e-9)) return false;
    m.set(id, v);
    return true;
  };
  for (const id of [start.a.compId, start.b.compId]) put(kind === "rotary" ? ang : lin, id, 1);
  // Ozubení: |dA| = i · |dB|; Hřeben: a = pastorek, b = hřeben (mm/ot); Šroub: natočení i posuv téhož páru (mm/ot)
  for (let pass = 0; pass < mates.length + 1; pass++) {
    let changed = false;
    for (const m of mates) {
      const a = m.a.compId;
      const b = m.b.compId;
      const i = Math.abs(m.value ?? 0);
      if (m.type === "gear") {
        const r = i || 1;
        // smyčka převodů se nezesiluje donekonečna: každé těleso dostane odhad jen jednou
        if (ang.has(b) && !ang.has(a)) changed = put(ang, a, ang.get(b)! * r) || changed;
        else if (ang.has(a) && !ang.has(b)) changed = put(ang, b, ang.get(a)! / r) || changed;
      } else if (m.type === "rack" && i > 0) {
        if (ang.has(a) && !lin.has(b)) changed = put(lin, b, (ang.get(a)! * i) / 360) || changed;
        else if (lin.has(b) && !ang.has(a)) changed = put(ang, a, (lin.get(b)! * 360) / i) || changed;
      } else if (m.type === "screw" && i > 0) {
        for (const [p, q] of [[a, b], [b, a]]) {
          if (lin.has(p) && !ang.has(q)) changed = put(ang, q, (lin.get(p)! * 360) / i) || changed;
          if (ang.has(p) && !lin.has(q)) changed = put(lin, q, (ang.get(p)! * i) / 360) || changed;
        }
      } else if (m.type === "lock") {
        for (const t of [ang, lin])
          for (const [p, q] of [[a, b], [b, a]]) if (t.has(p) && !t.has(q)) changed = put(t, q, t.get(p)!) || changed;
      } else if (m.type !== "hinge") {
        // ostatní vazby mohou přenést posuv (dosednutí, vzdálenost, drážka); natočení nesou jen vazby výše
        for (const [p, q] of [[a, b], [b, a]]) if (lin.has(p) && !lin.has(q)) changed = put(lin, q, lin.get(p)!) || changed;
      }
    }
    if (!changed) break;
  }
  return Math.max(0, ...ang.values());
}

/** dráha hodnoty profilu mezi časy (součet změn, ne rozdíl konců – kývavý pohyb) */
export function variation(p: MotorProfile, t0: number, t1: number): number {
  if (!(t1 > t0)) return 0;
  const ts = [t0, ...Array.from({ length: 31 }, (_, i) => t0 + ((t1 - t0) * (i + 1)) / 32), t1, ...p.keys.map((k) => k.t).filter((t) => t > t0 && t < t1)].sort((a, b) => a - b);
  let s = 0;
  for (let i = 1; i < ts.length; i++) s += Math.abs(profileAt(p, ts[i]) - profileAt(p, ts[i - 1]));
  return s;
}

/** časy mezikroků mezi `t0` a `t1` (bez krajů), aby žádný výpočet nepřekročil MAX_TURN; prázdné = krok stačí jeden */
export function substepTimes(t0: number, t1: number, drives: readonly { prof: MotorProfile; gain: number }[]): number[] {
  const turn = (a: number, b: number) => Math.max(0, ...drives.map((d) => (d.gain > 0 ? variation(d.prof, a, b) * d.gain : 0)));
  const n = Math.min(MAX_SUBSTEPS, Math.ceil(turn(t0, t1) / MAX_TURN - 1e-9));
  if (n <= 1) return [];
  // nerovnoměrný průběh (rozběh, sinus): dělení se zjemní tam, kde je dílčí natočení větší
  const out: number[] = [];
  let a = t0;
  for (let i = 1; i <= n; i++) {
    const b = t0 + ((t1 - t0) * i) / n;
    const m = Math.ceil(turn(a, b) / MAX_TURN - 1e-6);
    for (let k = 1; k < m; k++) out.push(a + ((b - a) * k) / m);
    if (i < n) out.push(b);
    a = b;
  }
  return out;
}
