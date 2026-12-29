/** Vlna 27 – výpis rozvinu do protokolu a panelu: rozměry přístřihů, pravdivá přesnost, šev, čáry stáčení, varování. */
import { tr } from "../i18n";
import { kv } from "../engine/kv";
import { shapeLabel, commonChoices, fmt } from "./spec";
import { accuracyText } from "./pattern";
import { verify, type BendLine, type Development, type FlatPart } from "./develop";

export const isSpin = (dv: Development) => dv.parts.some((p) => p.piece.kind === "disc");

/** „0: 300 · 1: 287,5 …“ – délky čar, u ohybů i úhel */
export function lineList(l: BendLine[]): string {
  return l.map((x) => (x.kind === "bend" ? `${x.n}: ${fmt(x.len, 1)} (${fmt(Math.abs(x.angle), 1)}°)` : `${x.n}: ${fmt(x.len, 1)}`)).join(" · ");
}
const same = (l: BendLine[]) => l.every((x) => Math.abs(x.len - l[0].len) < 0.05 && x.kind === "roll");
export function partLines(p: FlatPart): string[] {
  const out = [tr("{0}{1}: přístřih {2} × {3} mm, plocha {4} dm²", p.name, p.count > 1 ? ` (${p.count}×)` : "", fmt(p.w, 1), fmt(p.h, 1), fmt(p.area / 10000, 2)), ...p.piece.info.map((s) => `  ${s}`)];
  if (p.holes.length) out.push(`  ${tr("otvorů v rozvinu: {0}", p.holes.length)}`);
  if (p.lines.length) out.push(same(p.lines) ? `  ${tr("čáry stáčení 0–{0}: všechny {1} mm, rozteč {2} mm", p.lines[p.lines.length - 1].n, fmt(p.lines[0].len, 1), fmt(p.lines.length > 1 ? p.lines[1].at - p.lines[0].at : 0, 1))}` : `  ${p.lines[0].kind === "bend" ? tr("ohyby – délka čáry (úhel)") : tr("čáry stáčení – délka")}: ${lineList(p.lines)}`);
  return out;
}
export function reportText(dv: Development, name: string): string[] {
  const c = dv.c;
  const ch = commonChoices();
  const lab = (k: string) => ch.find((e) => e.key === k)!.options.find((o) => o.v === c.c[k])!.l;
  return [
    tr("Rozvin „{0}“ – {1}: plech {2} mm, K = {3}, rozměry {4}, šev {5}", name, shapeLabel(c.shape), fmt(c.p.t), fmt(c.p.k), lab("ref").toLowerCase(), `${lab("seam").toLowerCase()}${c.c.seam !== "butt" ? ` ${fmt(c.p.seamW)} mm` : ""}`),
    `${accuracyText(dv.exact, dv.dev, isSpin(dv))}.`,
    ...dv.parts.flatMap(partLines),
    ...dv.notes,
    ...(isSpin(dv) ? [] : [tr("Strana k vám je vnější strana tvaru – stáčí se a ohýbá směrem od vás.")]),
  ];
}
export function reportKvOf(dv: Development): string {
  const v = isSpin(dv) ? null : verify(dv);
  return kv([
    ["shape", dv.c.shape],
    ["parts", dv.parts.length],
    ["pieces", dv.parts.reduce((s, p) => s + p.count, 0)],
    ["exact", dv.exact ? "yes" : "no"],
    ...(isSpin(dv) ? [] : ([["dev", Number(dv.dev.toFixed(4))]] as [string, number][])),
    ...(v ? ([["rollback", Number(v.roll.toFixed(4))]] as [string, number][]) : []),
    ["area", Math.round(dv.area)],
    ["fits", dv.warnings.length ? "no" : "yes"],
  ]);
}
