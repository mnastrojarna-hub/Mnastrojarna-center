/**
 * Vlna 25 kolo 19, N19-20: tisk uloženého 2D dokumentu z prostoru modelu dal A3 v měřítku 1:2,166 (Vejít), ačkoli dokument
 * nese rozvržení A0 1:1 – agent to poznal až z PDF. Před zápisem tisk řekne aktivní prostor, formát a měřítko a při
 * nesouladu s uloženým rozvržením varuje (⚠ s příkazem pro tisk rozvržení). Strojově `data.plot[].space`.
 */
import { getLang, tr } from "../i18n";
import type { DraftModel } from "../draft/model";
import type { PlotPage } from "../draft/layout/plot";
import { layoutsOf } from "../draft/layout/sheets";

/** zadání tisku, ze kterého je vidět, zda prostor modelu zvolil agent výslovně */
export type PlotIntent = { target: { kind: string }; explicitModel: boolean };

/** měřítko 1:N s celým N (1:1, 1:2, 2:1 …) – jinak „vejít“ dal nenormalizované měřítko */
const roundRatio = (r: string): boolean => /^\d+:\d+$/.test(r);

/** řádky tisku: prostor + varování při nesouladu s uloženým rozvržením */
export function plotSpaceLines(m: DraftModel, intent: PlotIntent, pages: PlotPage[]): string[] {
  const ls = layoutsOf(m);
  if (intent.target.kind !== "model" || !ls.length || !pages.length) return [];
  const p = pages[0];
  const fmt = (w: number, h: number) => `${Math.round(w)}×${Math.round(h)} mm`;
  const saved = ls.map((l) => `„${l.name}“ ${l.paper?.size ?? fmt(l.paper?.w ?? 0, l.paper?.h ?? 0)}`).join(", ");
  const head = tr("tisk: prostor MODELU, {0}, měřítko {1}{2}", fmt(p.w, p.h), p.ratio, roundRatio(p.ratio) ? "" : tr(" (Vejít na papír – nenormalizované)"));
  const cmd = tr("tisk rozvržení {0}", /\s/.test(ls[0].name) ? `"${ls[0].name}"` : ls[0].name);
  if (intent.explicitModel) return [tr("ℹ {0} – dokument má uložené rozvržení {1}; tisk rozvržení: {2}", head, saved, cmd)];
  return [tr("⚠ {0} – dokument má uložené rozvržení {1} s vlastním formátem a měřítkem; aktivní je prostor modelu, tisk tedy NEodpovídá uloženému výkresu – tisk rozvržení: {2} (nebo vše: export-pdf)", head, saved, cmd)];
}

/** „6.666667:1“ → „6,67:1“ */
export const shortRatio = (r: string): string => r.replace(/\d+[.,]\d+/g, (x) => (Math.round(Number(x.replace(",", ".")) * 100) / 100).toLocaleString(getLang() === "en" ? "en" : "cs", { maximumFractionDigits: 2, useGrouping: false }));

/** panel Tisk: nesoulad tisku z prostoru modelu s uloženými rozvrženími (bez textových příkazů; null = v pořádku) */
export function plotSpaceNote(m: DraftModel, target: string, pages: PlotPage[]): string | null {
  const ls = layoutsOf(m);
  if (target !== "model" || !ls.length || !pages.length) return null;
  const l = ls[0];
  const p = pages[0];
  const size = `${Math.round(p.w)}×${Math.round(p.h)} mm`;
  return tr("Tiskne se prostor modelu: {0}, měřítko {1}. Uložené rozvržení „{2}“ má {3} a vlastní měřítko – tisk mu neodpovídá.", size, shortRatio(p.ratio), l.name, l.paper?.size ?? `${Math.round(l.paper?.w ?? 0)}×${Math.round(l.paper?.h ?? 0)} mm`);
}
