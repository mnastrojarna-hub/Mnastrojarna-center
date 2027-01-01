/**
 * Ozubené řemeny (T, AT, palcové, HTD, S, R, 2 mm) jednostranné i oboustranné. Délka = celý počet zubů × rozteč na roztečné čáře; zuby jsou
 * na vnitřní straně (zub 0 v levém bodě kola 1), dno mezer leží o `pld` pod roztečnou čarou – tam, kde má řemenice vnější průměr.
 */
import { tr } from "../i18n";
import type { CadDoc, SketchEntity, Vec2 } from "../types";
import { uid } from "../types";
import { arc, at, beltPath, between, line, loop, round, walk, type BeltPath } from "./belt-path";
import { isBelt, isOpen, KIND, noWheels, openParam, otherKind, wheelParams, wheels } from "./belt-parse";
import { axisText, BELT_COLOR, BELT_MATERIAL } from "./belt-shape";
import { INCH_WIDTH, TIMING, timingLabel, type TimingProfile } from "./belt-timing-tables";
import type { Family, Values } from "./types";
import { bool, fmt, num, part, sketch, str, XY } from "./util";

type Spec = { k: string; t: TimingProfile; n: number; L: number; w: number; z1: number; z2: number; open: boolean; dbl: boolean };
const near = (p: number, L: number) => Math.round(L / p);
/** délka je násobek rozteče? (palcový kód je zaokrouhlený, 124 L = 314,33 mm) */
export const wholeTeeth = (p: number, L: number) => near(p, L) > 0 && Math.abs(L - near(p, L) * p) <= 0.12 * p;

function read(v: Values): Spec {
  const k = str(v.profile, "5M");
  const t = TIMING[k];
  if (!t) throw new Error(tr("Neznámý profil řemene „{0}“.", k));
  const n = near(t.p, num(v.L));
  const auto = Math.max(6, Math.min(t.zmin, Math.floor(0.45 * n)));
  const z = (key: string) => (num(v[key]) > 0 ? Math.round(num(v[key])) : auto);
  return { k, t, n, L: n * t.p, w: num(v.w, t.w[0]), z1: z("z1"), z2: z("z2"), open: bool(v.open), dbl: bool(v.double) };
}
const path = (s: Spec): BeltPath => beltPath(s.L, (s.z1 * s.t.p) / Math.PI, (s.z2 * s.t.p) / Math.PI, 2);

/** hrany zubu od paty A k patě B; `F` převádí místní bod [podél, do hloubky] do roviny */
function tooth(t: TimingProfile, F: (x: number, y: number) => Vec2, A: Vec2, B: Vec2): SketchEntity[] {
  if (t.kind === "arc") return [arc(A, round(F(0, t.h - 0.01 * t.p)), B)]; // setina rozteče nad dnem drážky
  if (t.kind === "trap") {
    const [p, q] = [round(F(-t.tip! / 2, t.h)), round(F(t.tip! / 2, t.h))];
    return [line(A, p), line(p, q), line(q, B)];
  }
  // boky = oblouky o poloměru šířky zubu se středem v protější patě
  const r = t.root;
  const x = (y: number) => Math.sqrt(r * r - y * y) - r / 2;
  const [p, q] = [round(F(-x(t.h), t.h)), round(F(x(t.h), t.h))];
  return [arc(A, round(F(-x(t.h / 2), t.h / 2)), p), line(p, q), arc(q, round(F(x(t.h / 2), t.h / 2)), B)];
}

/** uzavřená ozubená čára po dráze; `side` −1 = zuby dovnitř, +1 = ven (oboustranný řemen) */
function toothLoop(P: BeltPath, s: Spec, side: 1 | -1): SketchEntity[] {
  const u = side * s.t.pld;
  // pata zubu: na opásání leží dno mezery níž než v ose zubu, rovný bok tam proto končí blíž k ose
  const slope = s.t.kind === "trap" ? (s.t.root - s.t.tip!) / 2 / s.t.h : 0;
  const foot = (c: number, sg: 1 | -1): number => {
    const e = at(P, c, u);
    let w = s.t.root / 2;
    for (let i = 0; i < 4; i++) {
      const q = at(P, walk(P, c, sg * w, u), u).p;
      const [dx, dy] = [q[0] - e.p[0], q[1] - e.p[1]];
      w += s.t.root / 2 - side * (dx * e.n[0] + dy * e.n[1]) * slope - Math.abs(dx * e.d[0] + dy * e.d[1]);
    }
    return walk(P, c, sg * w, u);
  };
  const feet = Array.from({ length: s.n }, (_, i) => {
    const c = i * s.t.p;
    const [a, b] = [foot(c, -1), foot(c, 1)];
    return { c, a, b, A: round(at(P, a, u).p), B: round(at(P, b, u).p) };
  });
  return feet.flatMap((f, i) => {
    const g = feet[(i + 1) % s.n];
    const e = at(P, f.c, u);
    const F = (x: number, y: number): Vec2 => [e.p[0] + e.d[0] * x + side * e.n[0] * y, e.p[1] + e.d[1] * x + side * e.n[1] * y];
    return [...tooth(s.t, F, f.A, f.B), ...between(P, f.b, g.a + (i + 1 === s.n ? P.L : 0), u, f.B, g.A)];
  });
}
/** rovný kus: zuby dolů (−Y), konce uprostřed mezer */
function openOutline(s: Spec): SketchEntity[] {
  const { t, L, n } = s;
  const row = (side: 1 | -1): SketchEntity[] => {
    const y0 = side * t.pld;
    const out: SketchEntity[] = [];
    let prev: Vec2 = [0, y0];
    for (let i = 0; i < n; i++) {
      const c = (i + 0.5) * t.p;
      const [A, B]: Vec2[] = [round([c - t.root / 2, y0]), round([c + t.root / 2, y0])];
      out.push(line(prev, A), ...tooth(t, (x, y) => [c + x, y0 + side * y], A, B));
      prev = B;
    }
    return [...out, line(prev, round([L, y0]))];
  };
  const top = s.dbl ? t.pld : t.H - t.h - t.pld;
  const [a, b, c, d]: Vec2[] = [[0, -t.pld], [0, round([0, top])[1]], [round([L, 0])[0], round([0, top])[1]], [round([L, 0])[0], -t.pld]];
  return [...row(-1), line(a, b), ...(s.dbl ? row(1) : [line(b, c)]), line(c, d)];
}

function build(v: Values): CadDoc {
  const s = read(v);
  if (!wholeTeeth(s.t.p, num(v.L))) {
    const lo = Math.floor(num(v.L) / s.t.p);
    throw new Error(tr("Délka {0} mm není násobek rozteče {1} mm – nejbližší řemeny mají {2} mm ({3} zubů) a {4} mm ({5} zubů).", fmt(num(v.L)), fmt(s.t.p), fmt(lo * s.t.p), lo, fmt((lo + 1) * s.t.p), lo + 1));
  }
  if (!(s.w > 0)) throw new Error(tr("Šířka a tloušťka řemene musí být kladné."));
  let ents: SketchEntity[];
  let name = tr("Obrys řemene – {0} zubů", s.n);
  if (s.open) ents = openOutline(s);
  else {
    const P = path(s);
    ents = [...(s.dbl ? toothLoop(P, s, 1) : loop(P, s.t.H - s.t.h - s.t.pld)), ...toothLoop(P, s, -1)];
    name = tr("Obrys řemene – {0} zubů, osová vzdálenost {1}", s.n, fmt(P.C));
  }
  const sk = sketch(name, XY(0), ents);
  const no = timingNumber(v);
  return part(tr("Ozubený řemen {0}", no), BELT_MATERIAL, [sk, { id: uid(), name: tr("Řemen"), type: "extrude", sketchId: sk.id, distance: s.w, symmetric: true, reverse: false, mode: "new" }], no, BELT_COLOR);
}

/** označení: HTD 5M-450-15 · T5-500-15 · 100 XL 037 · S8M-800-25; oboustranný D před profilem */
export function timingNumber(v: Values): string {
  const s = read(v);
  const d = s.dbl ? "D" : "";
  const tail = s.open ? ` ${tr("otevřený")}` : "";
  const k = s.k.replace(".", ",");
  if (s.t.std === "inch") {
    const code = Object.entries(INCH_WIDTH).find(([, w]) => Math.abs(w - s.w) < 0.11)?.[0];
    const len = Math.floor(s.L / 2.54 + 0.26); // norma kód krátí (187,5 → 187), jen 123,75 zaokrouhluje na 124
    return `${len} ${d}${k} ${code ?? `${fmt(s.w)} mm`}${tail}`;
  }
  return `${s.t.std === "HTD" ? "HTD " : ""}${d}${k}-${fmt(s.L)}-${fmt(s.w)}${tail}`;
}

export const timingBelt: Family = {
  id: "belt-timing", name: "Ozubený řemen", group: "Řemeny a řemenice", icon: "settings", supply: "standard",
  standards: ["DIN 7721", "ISO 5296", "ISO 13050"],
  keywords: ["ozubeny remen", "zubaty remen", "timing belt", "synchronous belt", "toothed belt", "zahnriemen", "htd", "gt2", "t5", "t10", "at5", "at10", "xl", "mxl", "s8m", "r8m"],
  params: [
    { key: "profile", label: tr("Profil"), kind: "enum", options: Object.keys(TIMING).map((k) => ({ v: k, l: `${timingLabel(k)} – ${tr("rozteč {0}", fmt(TIMING[k].p))}` })), default: "5M" },
    { key: "L", label: tr("Délka řemene"), kind: "number", min: 20, max: 20000, step: 1, unit: "mm", default: 450, hint: tr("roztečná délka = celý počet zubů × rozteč") },
    { key: "w", label: tr("Šířka řemene"), kind: "number", min: 2, max: 500, step: 1, unit: "mm", default: 15 },
    { key: "double", label: tr("Oboustranný (zuby i na hřbetu)"), kind: "bool", default: false },
    ...wheelParams("z"), openParam,
  ],
  sizes: { key: "profile", columns: [{ key: "profile", label: tr("Profil") }, { key: "p", label: tr("Rozteč") }, { key: "h", label: tr("Výška zubu") }, { key: "H", label: tr("Tloušťka t") }, { key: "zmin", label: tr("Nejmenší řemenice (zubů)") }, { key: "w", label: tr("Běžné šířky") }], rows: Object.entries(TIMING).map(([profile, t]) => ({ profile, p: t.p, h: t.h, H: t.H, zmin: t.zmin, w: t.w.map(fmt).join(" · ") })) },
  parse: (q0) => {
    if (!isBelt(q0) || otherKind(q0, "timing", "hex") || /klinov/.test(q0)) return null;
    const q = noWheels(q0);
    const names = Object.keys(TIMING).sort((a, b) => b.length - a.length);
    // palcové: „100 xl 037“, ostatní: „t5-500-15“, „5m 450 15“, „450-5m-15“
    const N = "(\\d{2,5}(?:\\.\\d+)?)";
    let hit: { k: string; d: boolean; L?: number; w?: number } | null = null;
    for (const k of names) {
      const word = k.toLowerCase().replace(".", "\\.");
      const inch = TIMING[k].std === "inch";
      const pre = q.match(new RegExp(`(?:^|[^a-z\\d.])(?:${N}[\\s-]?)?(d?)${word}(?![a-z\\d.])(?:[\\s-]*${N})?(?:[\\s-]+(?:x\\s?)?(\\d{1,3}(?:\\.\\d+)?))?`));
      if (!pre || (/^[LH]$/.test(k) && !pre[1] && !new RegExp(`(?:remen|belt|riemen) ${word}(?: |$)`).test(q))) continue;
      const first = pre[1] ? Number(pre[1]) : undefined;
      const [L, w] = first !== undefined ? [first, pre[3] ?? pre[4]] : [pre[3] ? Number(pre[3]) : undefined, pre[4]];
      hit = { k, d: !!pre[2], ...(L ? { L: inch ? Math.round(L * 254) / 100 : L } : {}), ...(w ? { w: inch && /^\d{3}$/.test(w) && INCH_WIDTH[w] ? INCH_WIDTH[w] : Number(w) } : {}) };
      break;
    }
    if (!hit && !KIND.timing.test(q)) return null;
    const k = hit?.k ?? (/gt2/.test(q) ? "2M" : undefined);
    const sir = (q.match(/(?:sirk\S*|width|breite|sire)\s?=?\s?(\d+(?:\.\d+)?)/) ?? [])[1];
    const rest = !hit ? nums2(q) : [];
    const L = hit?.L ?? rest[0];
    const w = sir ? Number(sir) : hit?.w ?? rest[1];
    const p = TIMING[k ?? "5M"];
    const values: Partial<Values> = { ...wheels(q0, "z"), ...(isOpen(q0) ? { open: true } : {}), ...(hit?.d || /oboustrann|double|doppel/.test(q) ? { double: true } : {}), ...(k ? { profile: k } : {}), ...(L ? { L: wholeTeeth(p.p, L) ? Math.round(near(p.p, L) * p.p * 1000) / 1000 : L } : k ? { L: Math.round((p.teeth ? Number(p.teeth.split(" ")[Math.floor(p.teeth.split(" ").length / 2)]) : 100) * p.p * 1000) / 1000 } : {}), ...(w ? { w } : k ? { w: p.w[Math.min(1, p.w.length - 1)] } : {}) };
    return { values, score: hit ? (hit.L ? 1 : 0.88) : 0.8, ...(L && !wholeTeeth(p.p, L) ? { missing: tr("{0} délky {1} mm (není násobek rozteče {2} mm)", timingLabel(k ?? "5M"), fmt(L), fmt(p.p)) } : {}) };
  },
  describe: (v) => {
    const s = read(v);
    const size = tr("{0} zubů, tloušťka {1}", s.n, fmt(s.dbl ? 2 * (s.t.h + s.t.pld) : s.t.H));
    const off = s.t.teeth && !s.dbl && !s.t.teeth.split(" ").includes(String(s.n)) ? ` – ${tr("délka mimo běžnou řadu")}` : "";
    const bad = wholeTeeth(s.t.p, num(v.L)) ? "" : ` – ${tr("délka {0} není násobek rozteče", fmt(num(v.L)))}`;
    const inch = s.t.std === "inch" ? ` (${fmt(s.L)}×${fmt(s.w)} mm)` : "";
    const name = `${tr("Ozubený řemen {0}", timingNumber(v))}${inch} – ${size}`;
    return s.open || bad ? `${name}${bad || off}` : `${name} – ${tr("řemenice {0}/{1} zubů", s.z1, s.z2)} – ${axisText(() => path(s))}${off}`;
  },
  make: build,
  simple: "tvar zubu řemene je přiblížený (o něco užší, bez zaoblení u paty); rozteč, výška zubu a tloušťka jsou podle normy nebo katalogů",
};
const nums2 = (q: string): number[] => (q.replace(/gt2|2gt/g, " ").match(/\d+(?:\.\d+)?/g) ?? []).map(Number);

export const TIMING_BELTS: Family[] = [timingBelt];
