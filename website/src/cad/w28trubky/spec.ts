/**
 * TR28 – data prvku Ohýbaná trubka (`tube.bent`): průřez, dráha, konce, díry a údaje pro ohýbačku na jednom místě. Čistý
 * výpočet bez jádra; formulář, příkazy, výkres i stavba tělesa čtou zadání jen přes `tubeSpec`.
 */
import { fmt } from "../agent-asm";
import { tr } from "../i18n";
import type { SketchF } from "../ext/registry";
import type { CadDoc, Feature } from "../types";
import { parsePath, tubePath, type PathPoint, type TubePath } from "./path";
import { pathOfSketch, roundedOutline, sketchSection, type Section } from "./section";

export const BENT = "tube.bent";
export type TubeF = Extract<Feature, { type: "ext" }>;
export const isTubeF = (f: Feature): f is TubeF => f.type === "ext" && f.ext === BENT;
export const tubesOf = (doc: CadDoc): TubeF[] => doc.features.filter((f): f is TubeF => isTubeF(f) && !f.suppressed);

export const SECTIONS = ["round", "square", "rect", "oval", "sketch"] as const;
export type SectionKind = (typeof SECTIONS)[number];
export const ENDS = ["flat", "miter", "cope", "swage", "flange", "bead", "press", "cap"] as const;
export type EndKind = (typeof ENDS)[number];
/** čísla konce; klíč v datech = strana + velké písmeno (`aAng`, `bD` …) */
export const END_NUMS = ["Ang", "Rot", "D", "Ax", "Off", "Gap", "Len", "Tr", "T"] as const;
export type EndSpec = { kind: EndKind; ang: number; rot: number; d: number; ax: number; off: number; gap: number; len: number; tr: number; t: number };
export type Hole = { d: number; at: number; phi: number; through: boolean };
/** údaje pro ohýbačku; 0 = nezadáno (platí odhad nebo se nehlídá) */
/** text tabulky; příkaz „upravit“ ukládá text se středníky jako seznam řádků */
export const textOf = (v: unknown): string => (Array.isArray(v) ? v.join("; ") : String(v ?? ""));
export type Machine = { clamp: number; minRD: number; tMin: number; stock: number; allowA: number; allowB: number; stretch: number; sbTest: [number, number][]; ovTest: number; ovMax: number; floor: number; bed: number };
export type TubeSpec = { sec: Section; pts: PathPoint[]; path: TubePath; radius: number; ends: { a: EndSpec; b: EndSpec }; holes: Hole[]; mach: Machine; roll: number };

export const sectionLabel = (s: SectionKind): string => ({ round: tr("Kruh"), square: tr("Čtverec"), rect: tr("Obdélník"), oval: tr("Ovál"), sketch: tr("Ze skici") })[s];
export const endLabel = (e: EndKind): string =>
  ({ flat: tr("Rovný řez"), miter: tr("Šikmý řez"), cope: tr("Sedlový výřez"), swage: tr("Rozšíření / zúžení"), flange: tr("Lem"), bead: tr("Drážka (prolis)"), press: tr("Zploštění"), cap: tr("Víčko") })[e];
/** která čísla konec potřebuje a jejich výchozí hodnoty podle velikosti trubky */
export function endFields(e: EndKind, size: number): { key: (typeof END_NUMS)[number]; label: string; unit: "mm" | "°"; def: number; min?: number; max?: number; hint?: string }[] {
  const D = Math.round(size);
  const rot = (hint: string) => ({ key: "Rot" as const, label: tr("Natočení kolem osy"), unit: "°" as const, def: 0, hint });
  switch (e) {
    case "flat": return [];
    case "miter": return [{ key: "Ang", label: tr("Úhel řezu od kolmice"), unit: "°", def: 45, min: 0, max: 80 }, rot(tr("0 = delší strana je na vnější straně prvního ohybu"))];
    case "cope": return [
      { key: "D", label: tr("Průměr hlavní trubky"), unit: "mm", def: D, min: 0.1 },
      { key: "Ax", label: tr("Úhel mezi osami"), unit: "°", def: 90, min: 15, max: 165 },
      { key: "Off", label: tr("Posun mimo osu"), unit: "mm", def: 0 },
      rot(tr("směr hlavní trubky; 0 = v rovině prvního ohybu")),
      { key: "Gap", label: tr("Mezera pro svar"), unit: "mm", def: 0, min: 0 },
    ];
    case "swage": return [{ key: "D", label: tr("Nový vnější průměr"), unit: "mm", def: Math.round(size * 1.2), min: 0.1 }, { key: "Len", label: tr("Délka rovné části"), unit: "mm", def: D, min: 0.1 }, { key: "Tr", label: tr("Délka náběhu"), unit: "mm", def: Math.max(1, Math.round(size / 2)), min: 0.1 }];
    case "flange": return [{ key: "D", label: tr("Vnější průměr lemu"), unit: "mm", def: Math.round(size * 1.4), min: 0.1 }];
    case "bead": return [{ key: "Len", label: tr("Střed drážky od konce"), unit: "mm", def: Math.max(4, Math.round(size / 3)), min: 0.1 }, { key: "T", label: tr("Výška drážky"), unit: "mm", def: Math.max(1, Math.round(size / 20)), min: 0.1 }];
    case "press": return [{ key: "Len", label: tr("Délka zploštění"), unit: "mm", def: D, min: 0.1 }, { key: "Tr", label: tr("Délka náběhu"), unit: "mm", def: D, min: 0.1 }, { key: "T", label: tr("Tloušťka zploštělého konce"), unit: "mm", def: 0, min: 0, hint: tr("0 = stěny na sobě") }, rot(tr("0 = plocho podél osy prvního ohybu"))];
    case "cap": return [{ key: "T", label: tr("Tloušťka víčka"), unit: "mm", def: 3, min: 0.1 }];
  }
}
export const endKey = (side: "a" | "b", k: string) => `${side}${k}`;

const num = (v: unknown, def = 0) => (typeof v === "number" && Number.isFinite(v) ? v : def);
const bad = (s: string): never => {
  throw new Error(s);
};

export const holesHint = () => tr("díry oddělené středníkem: průměr, vzdálenost po ose od začátku, úhel, případně skrz: 10 120 90; 8 300 0 skrz");
export function parseHoles(text: unknown): Hole[] {
  return String(text ?? "").split(";").filter((s) => s.trim()).map((s, i) => {
    const m = /^\s*[øØ]?([\d.,]+)\s+([\d.,]+)\s+(-?[\d.,]+)\s*(skrz|through|durch)?\s*$/i.exec(s);
    const [d, at, phi] = m ? [m[1], m[2], m[3]].map((x) => parseFloat(x.replace(",", "."))) : [NaN, NaN, NaN];
    if (!(d > 0) || !Number.isFinite(at) || !Number.isFinite(phi)) bad(tr("Díra {0} „{1}“ nejde přečíst – {2}", i + 1, s.trim(), holesHint()));
    return { d, at, phi, through: !!m![4] };
  });
}
/** zkoušky odpružení „90 87; 45 43“ = nastaveno, naměřeno */
export function parseTests(text: unknown): [number, number][] {
  return String(text ?? "").split(";").filter((s) => s.trim()).map((s) => {
    const m = s.trim().split(/[\s/→>]+/).filter(Boolean).map((x) => parseFloat(x.replace(",", ".")));
    if (m.length !== 2 || !(m[0] > 0) || !(m[1] > 0) || m[1] > m[0]) bad(tr("Zkouška odpružení „{0}“ nejde přečíst – pište nastavený a naměřený úhel: 90 87; 45 43", s.trim()));
    return [m[0], m[1]] as [number, number];
  });
}

const SIDE = { a: () => tr("Začátek"), b: () => tr("Konec") };
function endOf(d: Record<string, unknown>, s: "a" | "b", size: number, round: boolean, wall: number): EndSpec {
  const kind = (ENDS as readonly string[]).includes(String(d[`${s}End`] ?? "flat")) ? (String(d[`${s}End`] ?? "flat") as EndKind) : bad(tr("Neznámý konec trubky „{0}“ – {1}", String(d[`${s}End`]), ENDS.join(", ")));
  const v = Object.fromEntries(END_NUMS.map((k) => [k, 0])) as Record<(typeof END_NUMS)[number], number>;
  for (const f of endFields(kind, size)) {
    v[f.key] = num(d[endKey(s, f.key)], f.def);
    if ((f.min !== undefined && v[f.key] < f.min) || (f.max !== undefined && v[f.key] > f.max)) bad(tr("{0} trubky: {1} musí být {2} (zadáno {3})", SIDE[s](), f.label, f.max !== undefined ? tr("{0} až {1}", fmt(f.min ?? 0), fmt(f.max)) : tr("aspoň {0}", fmt(f.min!)), fmt(v[f.key])));
  }
  const need = (ok: boolean, text: string) => ok || bad(`${SIDE[s]()}: ${text}`);
  if (kind === "swage" || kind === "flange" || kind === "bead" || kind === "press") need(round && wall > 0, tr("{0} umí jen kulatá trubka se stěnou.", endLabel(kind)));
  if (kind === "swage") need(v.D > 2 * wall && Math.abs(v.D - size) > 1e-6, tr("nový průměr musí být jiný než {0} a větší než dvě stěny.", fmt(size)));
  if (kind === "flange") need(v.D > size, tr("lem musí být větší než trubka (Ø{0}).", fmt(size)));
  if (kind === "press") {
    if (v.T === 0) v.T = 2 * wall;
    need(v.T >= 2 * wall - 1e-9 && v.T < size, tr("tloušťka zploštění musí být mezi {0} a {1}.", fmt(2 * wall), fmt(size)));
  }
  return { kind, ang: v.Ang, rot: v.Rot, d: v.D, ax: v.Ax || 90, off: v.Off, gap: v.Gap, len: v.Len, tr: v.Tr, t: v.T };
}

/** `sketch` vrátí skicu podle id nebo názvu (průřez / dráha ze skici) */
export function tubeSpec(d: Record<string, unknown>, sketch?: (id: string) => SketchF | undefined): TubeSpec {
  const kind = String(d.shape ?? "round") as SectionKind;
  if (!SECTIONS.includes(kind)) bad(tr("Neznámý průřez trubky „{0}“ – {1}", String(d.shape), SECTIONS.join(", ")));
  const take = (id: unknown, what: string): SketchF => sketch?.(String(id ?? "")) ?? bad(tr("{0}: skica není před prvkem v historii – vyberte ji znovu.", what));
  let sec: Section;
  if (kind === "round") {
    const [outer, inner] = [num(d.outer), num(d.inner)];
    if (!(outer > 0)) bad(tr("Vnější průměr trubky musí být větší než 0."));
    if (inner < 0 || inner >= outer) bad(tr("Vnitřní průměr {0} musí být menší než vnější {1} (0 = plná tyč).", fmt(inner), fmt(outer)));
    sec = roundedOutline("round", outer, outer, outer / 2, inner > 0 ? (outer - inner) / 2 : 0);
  } else if (kind === "sketch") sec = sketchSection(take(d.sectionId, tr("Průřez ze skici")));
  else {
    const w = num(d.w, 30);
    const h = kind === "square" ? w : num(d.h, kind === "oval" ? w / 2 : w);
    const t = num(d.t, 2);
    if (!(w > 0) || !(h > 0)) bad(tr("Šířka i výška průřezu musí být větší než 0."));
    if (t < 0 || (t > 0 && 2 * t >= Math.min(w, h))) bad(tr("Stěna {0} se do průřezu {1} × {2} nevejde (0 = plná tyč).", fmt(t), fmt(w), fmt(h)));
    const rc = kind === "oval" ? Math.min(w, h) / 2 : num(d.rc, 0);
    if (rc < 0 || rc > Math.min(w, h) / 2 + 1e-9) bad(tr("Poloměr rohu {0} musí být 0 až {1}.", fmt(rc), fmt(Math.min(w, h) / 2)));
    sec = roundedOutline(kind, w, h, rc, t);
  }
  const radius = num(d.radius);
  const pts = d.pathId ? pathOfSketch(take(d.pathId, tr("Dráha ze skici"))) : parsePath(textOf(d.path));
  const roll = num(d.roll);
  // nejmenší poloměr hlídá dráha podle rozměru průřezu v rovině ohybu – nejmenší z obou rozměrů, zbytek posoudí kontrola
  const path = tubePath(pts, radius, Math.min(sec.w, sec.h));
  const size = sec.kind === "round" ? sec.w : Math.max(sec.w, sec.h);
  const holes = parseHoles(textOf(d.holes));
  if (holes.length && sec.kind !== "round") bad(tr("Díry v zadání trubky umí jen kulatá trubka – do jiného průřezu je udělejte prvkem Díra."));
  for (const h of holes) {
    if (h.d >= sec.w) bad(tr("Díra Ø{0} je větší než trubka Ø{1}.", fmt(h.d), fmt(sec.w)));
    if (h.at < 0 || h.at > path.length) bad(tr("Díra Ø{0} ve vzdálenosti {1} mm leží mimo trubku (délka osy {2} mm).", fmt(h.d), fmt(h.at), fmt(path.length)));
  }
  return {
    sec, pts, path, radius, roll, holes,
    ends: { a: endOf(d, "a", size, sec.kind === "round", sec.t), b: endOf(d, "b", size, sec.kind === "round", sec.t) },
    mach: { clamp: num(d.clamp), minRD: num(d.minRD, 3) || 3, tMin: num(d.tMin), stock: num(d.stock, 6000), allowA: num(d.allowA), allowB: num(d.allowB), stretch: num(d.stretch), sbTest: parseTests(textOf(d.sbTest)), ovTest: num(d.ovTest), ovMax: num(d.ovMax, 8) || 8, floor: num(d.floor), bed: num(d.bed) },
  };
}
export const sketchIn = (doc: CadDoc) => (id: string) => doc.features.find((f): f is SketchF => f.type === "sketch" && (f.id === id || f.name === id));
/** průřez slovy: „Ø30 × 2“, „40 × 20 × 2“, „tyč Ø20“ */
export function sectionText(s: Section): string {
  const wall = s.t > 0 ? ` × ${fmt(s.t)}` : "";
  const size = s.kind === "round" ? `Ø${fmt(s.w)}${wall}` : `${fmt(s.w)} × ${fmt(s.h)}${wall}${s.kind !== "oval" && s.rc > 1e-9 ? ` R${fmt(s.rc)}` : ""}`;
  if (s.kind === "sketch") return tr("vlastní průřez {0}", size);
  return s.kind === "oval" ? tr("ovál {0}", size) : s.t > 0 ? size : tr("tyč {0}", size);
}
