/** TR28 – výpisy trubky pro protokol, okno i soubor: tabulka ohybů, body, kontrola, polohy děr po ohnutí. */
import { fmt } from "../agent-asm";
import { kv } from "../engine/kv";
import { tr } from "../i18n";
import type { MassSource } from "../mass-model";
import type { Vec3 } from "../types";
import { benderOf, setAngle, wallAt, type Bender } from "./bender";
import { checkTube, type TubeFinding } from "./check";
import { dirAt, endText } from "./ends";
import { at3, frameAt } from "./path";
import { sectionText, type TubeSpec } from "./spec";

const f2 = (v: number) => fmt(Math.round(v * 100) / 100 + 0);
export const xyz = (p: Vec3) => p.map(f2).join(" ");

export type BendRow = { n: number; l: string; r: string; a: string; R: string; arc: string; set: string };
/** tabulka ohybů: stejná čísla v okně, v protokolu i na výkrese */
export function bendRows(b: Bender): BendRow[] {
  return b.feed.rows.map((r, i) => ({ n: i + 1, l: f2(r.l), r: f2(r.r), a: f2(r.a), R: f2(r.R), arc: f2((r.R * r.a * Math.PI) / 180), set: b.spring.by === "none" ? "?" : f2(setAngle(b.spring, r)) }));
}
export const springText = (b: Bender): string =>
  b.spring.by === "test" ? tr("odpružení podle vlastní zkoušky") : b.spring.by === "material" ? tr("odpružení je odhad z meze kluzu {0} MPa, skutečné bývá větší – rozhoduje zkušební kus", String(b.spring.re)) : tr("odpružení neznámé – ohněte zkušební kus a zapište nastavený a naměřený úhel");

export function holeRows(spec: TubeSpec): { d: number; at: number; phi: number; through: boolean; p: Vec3; dir: Vec3; bend: number }[] {
  return spec.holes.map((h) => {
    const f = frameAt(spec.path, h.at, spec.roll);
    const [x, y] = dirAt(h.phi);
    return { ...h, p: at3(f, (x * spec.sec.w) / 2, (y * spec.sec.w) / 2), dir: at3({ ...f, p: [0, 0, 0] }, x, y), bend: f.bend };
  });
}
export function tubeText(spec: TubeSpec, name: string, mat: MassSource): string[] {
  const b = benderOf(spec, mat);
  const out = [
    tr("Trubka „{0}“ – {1}, ohybů {2}", name, sectionText(spec.sec), b.lra.rows.length),
    tr("začátek: {0} · konec: {1}", endText(spec, "a"), endText(spec, "b")),
    tr("rozvinutá délka {0} mm, polotovar {1} mm", f2(b.part - b.grow), f2(b.blank)) + (spec.mach.allowA || spec.mach.allowB ? ` (${tr("z toho přídavky na upnutí {0} + {1}", f2(spec.mach.allowA), f2(spec.mach.allowB))})` : ""),
  ];
  if (b.grow) out.push(tr("prodloužení při ohýbání {0} mm ({1} % délky oblouků) je odečtené", f2(b.grow), f2(spec.mach.stretch)));
  if (b.lra.rows.length) {
    out.push(tr("tabulka ohybů (posuv L, natočení R, úhel A, nastavit A, poloměr, oblouk):"));
    for (const r of bendRows(b)) out.push(`  ${r.n}: L ${r.l} · R ${r.r}° · A ${r.a}° · ${tr("nastavit {0}°", r.set)} · R${r.R} · ${tr("oblouk {0}", r.arc)}`);
    out.push(`  ${tr("konec: rovně {0}", f2(b.feed.last))}`, `  ${springText(b)}`);
    if (spec.sec.t > 0) {
      const w = b.lra.rows.map((r) => wallAt(Math.max(spec.sec.w, spec.sec.h), spec.sec.t, r.R));
      const m = w.reduce((x, y) => (y.out < x.out ? y : x));
      out.push(`  ${tr("stěna v nejtužším ohybu asi {0} mm venku a {1} mm uvnitř (odhad)", f2(m.out), f2(m.in))}`);
    }
  }
  for (const [i, h] of holeRows(spec).entries()) out.push(tr("díra {0}: Ø{1}{2}, po ose {3}, úhel {4}°, po ohnutí na {5}", i + 1, f2(h.d), h.through ? ` ${tr("skrz")}` : "", f2(h.at), f2(h.phi), xyz(h.p)) + (h.bend ? ` (${tr("v ohybu {0}", h.bend)})` : ""));
  return out;
}
/** body dráhy (XYZ) */
export const pointsText = (spec: TubeSpec): string[] => [tr("body dráhy (průsečíky os):"), ...spec.pts.map((p, i) => `  ${i + 1}: ${xyz(p.p)}${i > 0 && i < spec.pts.length - 1 ? ` · R${f2(p.r ?? spec.radius)}` : ""}`)];
export function tubeKv(spec: TubeSpec, mat: MassSource): string {
  const { bender: b, findings: g } = checkTube(spec, mat);
  const count = (l: string) => g.filter((x) => x.level === l).length;
  return kv([["section", spec.sec.kind], ["bends", b.lra.rows.length], ["developed", Number((b.part - b.grow).toFixed(3))], ["blank", Number(b.blank.toFixed(3))], ["springback", b.spring.by], ["errors", count("bad")], ["warnings", count("warn")]]);
}
export const findingText = (g: TubeFinding): string => `${g.what}: ${g.why}. ${tr("Rada")}: ${g.fix}. (${tr("zdroj")}: ${g.src})`;
export function checkText(spec: TubeSpec, name: string, mat: MassSource): string[] {
  const g = checkTube(spec, mat).findings;
  const real = g.filter((x) => x.level !== "info");
  return [real.length ? tr("Kontrola trubky „{0}“: {1}", name, tr("nálezů {0}", real.length)) : tr("Kontrola trubky „{0}“: v zadaných mezích jde ohnout", name), ...g.map((x) => `  ${{ bad: "✗", warn: "⚠", info: "ℹ" }[x.level]} ${findingText(x)}`)];
}
/** soubor pro ohýbačku: středník, desetinná čárka podle jazyka */
export function benderCsv(spec: TubeSpec, name: string, mat: MassSource): string {
  const b = benderOf(spec, mat);
  const n = (v: number) => fmt(v, 4);
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  return [
    [q(name), q(sectionText(spec.sec))],
    [tr("polotovar [mm]"), n(b.blank)],
    [],
    ["č.", tr("posuv L [mm]"), tr("natočení R [°]"), tr("úhel A [°]"), tr("nastavit A [°]"), tr("poloměr [mm]"), tr("oblouk [mm]")],
    ...b.feed.rows.map((r, i) => [String(i + 1), n(r.l), n(r.r), n(r.a), b.spring.by === "none" ? "?" : n(setAngle(b.spring, r)), n(r.R), n((r.R * r.a * Math.PI) / 180)]),
    [tr("konec"), n(b.feed.last)],
    [],
    [tr("bod"), "X", "Y", "Z", tr("poloměr [mm]")],
    ...spec.pts.map((p, i) => [String(i + 1), ...p.p.map(n), i > 0 && i < spec.pts.length - 1 ? n(p.r ?? spec.radius) : ""]),
    [],
    [q(springText(b))],
  ].map((r) => r.join(";")).join("\r\n") + "\r\n";
}
