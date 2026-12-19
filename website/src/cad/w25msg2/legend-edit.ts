/**
 * Vlna 25 kolo 10 (stopa msg2, T04-3): `výkres upravit r23 posun="dx dy"` – posun tabulky „Kóty k potvrzení zákazníkem“.
 * Posun se sčítá a ukládá do voleb listu (options.legendShift, mm listu, y nahoru); tabulku pak rozmístí drawing.ts.
 */
import { tr } from "../i18n";
import type { DrawingDoc } from "../types";
import { isLegendId } from "./legend-table";

type Rect = { kind: string; x: number; y: number; w: number; h: number };
const fmt = (n: number) => String(Math.round(n * 100) / 100);

export const isLegendTarget = (target: unknown): boolean => typeof target === "string" && isLegendId(target);

export function legendEdit(sheet: () => DrawingDoc, put: (s: DrawingDoc) => void, patch: { shift?: [number, number] } & Record<string, unknown>, log: string[], tables?: readonly Rect[]): { changed: boolean; open: boolean } {
  if (!tables?.some((t) => t.kind === "r23")) throw new Error(tr("tabulka r23 (Kóty k potvrzení zákazníkem) na listu není – vznikne, až bude na výkrese kóta k potvrzení"));
  if (!patch.shift) throw new Error(tr("tabulku r23 lze jen posunout: výkres upravit r23 posun=\"dx dy\""));
  const s = sheet();
  const o = (s.options ?? {}) as Record<string, unknown>;
  const prev = (o.legendShift as [number, number] | undefined) ?? [0, 0];
  const next: [number, number] = [prev[0] + patch.shift[0], prev[1] + patch.shift[1]];
  put({ ...s, options: { ...o, legendShift: next } as Record<string, unknown> });
  log.push(tr("✓ upravena tabulka r23 (Kóty k potvrzení zákazníkem): posun {0} {1} (celkem {2} {3})", fmt(patch.shift[0]), fmt(patch.shift[1]), fmt(next[0]), fmt(next[1])));
  return { changed: true, open: false };
}
