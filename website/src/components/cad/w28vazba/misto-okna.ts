/**
 * ZV28-08: „Ukázat“ u hlášky – okno najede na místo chyby. V modelu se vykreslí tři kružnice kolem bodu (drží se ho i při otáčení),
 * na výkrese kroužek; místo zůstává označené do zavření, do dalšího ukázání, nebo do změny dokumentu.
 */
import { useSyncExternalStore } from "react";
import { tr } from "@/cad/i18n";
import type { Vec3 } from "@/cad/types";
import type { Spot } from "@/cad/w28vazba/misto";
import type { MeasureGfx } from "../selection";

type Shown = { spot: Spot; /** roste s každým kliknutím – i totéž místo se ukáže znovu */ seq: number };
let shown: Shown | null = null;
let seq = 0;
const subs = new Set<() => void>();
export function showSpot(spot: Spot | null): void {
  shown = spot ? { spot, seq: ++seq } : null;
  for (const f of subs) f();
}
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export const useShownSpot = (): Shown | null => useSyncExternalStore(subscribe, () => shown, () => null);

/** koule, kterou má okno zabrat: všechna místa chyby, nejméně `min` mm */
export function spotBall(s: Spot, min: number): { center: Vec3; radius: number } {
  const m = s.model!;
  const center = [0, 1, 2].map((i) => m.reduce((a, q) => a + q.at[i], 0) / m.length) as Vec3;
  return { center, radius: Math.max(min, ...m.map((q) => Math.hypot(...q.at.map((v, i) => v - center[i])) + (q.r ?? 0) * 1.3)) };
}

/** kružnice kolem míst; `size` = velikost modelu (místo bez rozměru dostane kroužek podle ní) */
export function spotGfx(s: Spot | null | undefined, size: number): MeasureGfx | null {
  if (!s?.model) return null;
  const lines: [Vec3, Vec3][] = [];
  for (const m of s.model) {
    const r = Math.max((m.r ?? 0) * 1.1, size * 0.025);
    for (const [u, v] of [[0, 1], [1, 2], [2, 0]])
      for (let i = 0; i < 32; i++) {
        const p = (k: number) => {
          const q: Vec3 = [...m.at];
          q[u] += r * Math.cos((k * Math.PI) / 16);
          q[v] += r * Math.sin((k * Math.PI) / 16);
          return q;
        };
        lines.push([p(i), p(i + 1)]);
      }
  }
  return { lines, points: s.model.map((m) => m.at), labels: [{ pos: s.model[0].at, text: tr("místo {0}", s.no) }] };
}
