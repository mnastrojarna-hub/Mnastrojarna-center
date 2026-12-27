/**
 * Evolventní drážkování podle DIN 5480 (`gear.spline`): hřídel (W) a náboj (N) s úhlem záběru 30° a středěním na bocích.
 *
 * Zadává se vztažný průměr d_B, modul m a počet zubů z (0 = podle řady normy). Vztahy DIN 5480-1:
 *   d = m·z; posunutí hřídele x₁·m = (d_B − m·z − 1,1·m)/2, náboj x₂ = −x₁
 *   hřídel: d_a1 = d_B − 0,2·m; d_f1 = m·z + 2·x₁·m − 2·h_fP, h_fP = 0,55·m (protahování), 0,60·m (odvalování), 0,65·m (obrážení)
 *   náboj:  d_a2 = d_B − 2·m; d_f2 = d_B; zaoblení paty ρ_fP = 0,16·m; tloušťka s₁ = e₂ = m·π/2 + 2·x₁·m·tan 30°
 * Základní profil: h_aP = 0,45·m. Geometrie (evolventa, přechodová křivka) je společná s válcovými koly (`involute.ts`).
 *
 * Toleranční třídy boků (DIN 5480-1, např. 9H/8f) program neobsahuje – úchylku tloušťky zubu zadá konstruktér (`dev`).
 */
import { tr } from "../i18n";
import { bodyIssues, bodyPhrases, bodyRows, defaultsOf, discSection, fix, fmt, int, loc, nf, num, oneOf, placeRows, rangeIssues, readBody, readPlace, row, validation, W } from "./common";
import { bodySummary, moduleRow, widthRow, type CylC, type CylIn } from "./cylindrical";
import { cylGeom, cylProfile, type CylGeom, type CylInput } from "./involute";
import { overBalls, spanTeeth, spanW } from "./measure";
import { DEG } from "./num";
import type { GearData, GearDataRow, GearRow, Issue, KindDef, Vec2 } from "./types";

export const SPLINE_ALPHA = 30;
/** moduly DIN 5480 */
export const SPLINE_MODULES = [0.5, 0.6, 0.75, 0.8, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6, 8, 10];
/** výška paty základního profilu podle výroby (v modulech) */
const HFP = { broach: 0.55, hob: 0.6, shape: 0.65 } as const;
type Cut = keyof typeof HFP;
/** rozsah posunutí profilu x₁, ve kterém leží řada normy */
const X_MIN = -0.05;
const X_MAX = 0.45;

export type SplineIn = CylIn & { part: "shaft" | "hub"; dB: number; cut: Cut; dev: number };
export type SplineC = CylC & { xm: number; z: number; dB: number };

/**
 * Počet zubů řady normy: x₁ v rozsahu −0,05 až 0,45 dá jediné z; když vyjdou obě krajní hodnoty (d_B/m celé číslo), má norma
 * sudý počet (30 × 1,25 → 22, 30 × 2 → 14, 40 × 2 → 18, 50 × 2 → 24, 120 × 3 → 38).
 */
export const splineTeeth = (dB: number, m: number) => {
  const z = Math.ceil(dB / m - 1.1 - 2 * X_MAX - 1e-9);
  return z % 2 && (dB - m * (z + 1) - 1.1 * m) / (2 * m) >= X_MIN - 1e-9 ? z + 1 : z;
};
const shift = (dB: number, m: number, z: number) => (dB - m * z - 1.1 * m) / 2;

/** průměry měřicích kolíků, ze kterých se vybírá (D_M = 0) */
const PINS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75, 4, 4.5, 5, 5.5, 6, 6.5, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20];
/** poloměr, na kterém se váleček dotýká boku (NaN = do mezery nedosedne) */
function touch(i: CylInput, g: CylGeom, dM: number): { r: number; M: number; dK: number } {
  const o = overBalls(i, g, dM);
  const t = Math.tan(o.alphaM) + ((i.internal ? 1 : -1) * dM) / g.db;
  return { r: t > 0 ? g.rb * Math.hypot(1, t) : NaN, M: o.M, dK: o.dK };
}
/** váleček dosedá na evolventu a přečnívá hlavy */
function pinOk(i: CylInput, g: CylGeom, dM: number): boolean {
  const p = touch(i, g, dM);
  if (!(p.r > 0) || !Number.isFinite(p.M)) return false;
  return i.internal ? p.r > g.ra && p.r < g.rf - g.rhoI / 2 && p.dK - dM < g.da && p.dK + dM < g.df : p.r > g.rFf && p.r < g.ra && p.dK + dM > g.da && p.dK - dM > g.df;
}
function pinAuto(i: CylInput, g: CylGeom): number {
  const mid = i.internal ? (g.ra + g.rf) / 2 : (g.rFf + g.ra) / 2;
  let best = 0;
  let err = Infinity;
  for (const d of PINS) {
    if (!pinOk(i, g, d)) continue;
    const e = Math.abs(touch(i, g, d).r - mid);
    if (e < err) [best, err] = [d, e];
  }
  return best || 1.75 * i.m;
}

function read(d: GearData): SplineIn {
  const part = oneOf(d.part, ["shaft", "hub"] as const, "shaft");
  const dB = num(d.dB, 30);
  const m = num(d.m, 1.25);
  const z = int(d.z) > 0 ? int(d.z) : m > 0 ? splineTeeth(dB, m) : 0;
  const cut = oneOf(d.cut, ["broach", "hob", "shape"] as const, "hob");
  const dev = Math.max(0, num(d.dev));
  const hub = part === "hub";
  const b = num(d.b, 30);
  return {
    kind: hub ? "internal" : "spur",
    part,
    dB,
    cut,
    dev,
    m,
    z,
    alpha: SPLINE_ALPHA,
    x: shift(dB, m, z) / m,
    beta: 0,
    hand: "right",
    rack: { ha: 0.45, hf: hub ? 0.55 : HFP[cut], rho: 0.16 },
    rootR: 0.16,
    rackType: "custom",
    k: 0,
    jn: dev * Math.cos(SPLINE_ALPHA * DEG),
    internal: hub,
    ballD: Math.max(0, num(d.ballD)),
    gap: 0,
    rimD: Math.max(0, num(d.rimD)),
    body: hub ? readBody({}, b) : readBody({ bore: d.bore, chamfer: d.chamfer }, b),
    place: readPlace(d),
    mateZ: 0,
    aw: 0,
    quality: 0,
    ews: 0,
    ewi: 0,
    raw: d,
  };
}

function compute(i: SplineIn): SplineC {
  const g = cylGeom(i);
  const dM = i.ballD > 0 ? i.ballD : pinAuto(i, g);
  const ob = overBalls(i, g, dM);
  const k = i.internal ? 0 : spanTeeth(i, g).k;
  const Wk = i.internal ? NaN : spanW(i, g, k);
  const rW = Math.hypot(g.rb, Wk / 2);
  return {
    ...g,
    k,
    W: Wk,
    // rozměr přes zuby jde změřit, jen když se měřicí plochy dotýkají evolventy
    Wok: !i.internal && rW > g.rFf && rW < g.ra,
    dM,
    M: ob.M,
    dK: ob.dK,
    rimD: i.internal ? (i.rimD > 0 ? i.rimD : g.df + 2 * Math.max(2.5 * i.m, 5)) : 0,
    twist: 0,
    xm: i.x * i.m,
    z: i.z,
    dB: i.dB,
  };
}

function validate(i: SplineIn): ReturnType<typeof validation> {
  const out: Issue[] = rangeIssues(rws, i.raw);
  if (out.some((x) => x.level === "error")) return validation(out);
  const err = (key: string, code: string, text: string) => out.push({ level: "error", code, key, text });
  const auto = splineTeeth(i.dB, i.m);
  if (i.z < 6) {
    err("m", "spline-z", tr("Drážkování Ø{0} s modulem {1} má jen {2} zubů (nejméně 6) – zvolte menší modul.", nf(i.dB), nf(i.m), i.z));
    return validation(out);
  }
  if (i.x < -0.5 || i.x > 1) {
    err("z", "spline-x-max", tr("Pro vztažný průměr {0} a modul {1} nejde drážkování s {2} zuby vyrobit – podle DIN 5480 má {3} zubů.", nf(i.dB), nf(i.m), i.z, auto));
    return validation(out);
  }
  if (i.x < X_MIN - 1e-6 || i.x > X_MAX + 1e-6) out.push({ level: "warn", code: "spline-x", key: "z", text: tr("Posunutí profilu x = {0} je mimo řadu DIN 5480 (−0,05 až 0,45); norma má pro {1} × {2} {3} zubů.", nf(i.x, 3), nf(i.dB), nf(i.m), auto) });
  if (i.dev > 0.2 * i.m) err("dev", "spline-dev", tr("Úchylka tloušťky zubu {0} mm je větší než 0,2·m – zub by byl příliš tenký.", nf(i.dev, 3)));
  const c = compute(i);
  if (i.ballD > 0 && !pinOk(i, c, i.ballD)) out.push({ level: "warn", code: "spline-pin", key: "ballD", text: tr("Váleček Ø{0} nedosedne na boky zubů nebo nepřečnívá hlavy – pro toto drážkování se hodí Ø{1}.", nf(i.ballD), nf(pinAuto(i, c))) });
  if (i.internal) {
    if (!(i.body.b > 0)) err("b", "b", tr("Šířka kola musí být kladná."));
    if (i.place.out !== "teeth" && !(c.rimD > c.df + i.m)) err("rimD", "rim", tr("Vnější průměr náboje Ø{0} musí být větší než patní průměr drážkování Ø{1} aspoň o 1·m.", nf(c.rimD), nf(c.df, 2)));
  } else out.push(...bodyIssues(i.body, { rootR: c.rf, tipR: c.ra, m: i.m }));
  return validation(out);
}

/** označení podle normy bez slova DIN 5480: „W 30 × 1,25 × 30 × 22“ */
export const splineDesignation = (i: Pick<SplineIn, "part" | "dB" | "m" | "z">) => `${i.part === "hub" ? "N" : "W"} ${loc(fmt(i.dB))} × ${loc(fmt(i.m, 4))} × ${SPLINE_ALPHA} × ${i.z}`;

const rows = (): GearRow[] => [
  row("part", tr("Díl"), "enum", "shaft", tr("hřídel (vnější zuby, W) nebo náboj (vnitřní zuby, N)"), "basic", W(["díl", "part"], "part", ["teil", "part"]), {
    options: [{ v: "shaft", l: tr("Hřídel (W)") }, { v: "hub", l: tr("Náboj (N)") }],
    enumWords: { shaft: W("hřídel", "shaft", "welle"), hub: W("náboj", "hub", "nabe") },
  }),
  row("dB", tr("Vztažný průměr d_B"), "number", 30, tr("první číslo označení DIN 5480 (obvykle průměr hřídele nebo ložiska); patní průměr náboje"), "basic", W(["db", "průměr"], ["db", "diameter"], ["db", "durchmesser"]), { unit: "mm", min: 4, max: 500, required: true, symbol: "d_B" }),
  { ...moduleRow(tr("Modul m"), tr("druhé číslo označení DIN 5480; norma má moduly 0,5 až 10"), 1.25), preset: SPLINE_MODULES, max: 10, symbol: "m" },
  row("z", tr("Počet zubů z"), "int", 0, tr("poslední číslo označení DIN 5480; 0 = podle řady normy ze vztažného průměru a modulu"), "basic", W("z", "z", "z"), { min: 0, max: 400, symbol: "z" }),
  widthRow(30, tr("délka drážkování")),
  row("rimD", tr("Vnější průměr náboje"), "number", 0, tr("jen náboj; 0 = automaticky"), "basic", W(["vnější", "rimd"], ["outer", "rimd"], ["außen", "rimd"]), { unit: "mm", min: 0, when: (d) => d.part === "hub" }),
  row("cut", tr("Výroba hřídele"), "enum", "hob", tr("určuje patní průměr hřídele: protahování d_B − 2,2·m, odvalování d_B − 2,3·m, obrážení d_B − 2,4·m"), "teeth", W(["výroba", "výrobou"], ["process", "made"], ["fertigung", "herstellung"]), {
    options: [{ v: "hob", l: tr("Odvalování") }, { v: "shape", l: tr("Obrážení") }, { v: "broach", l: tr("Protahování") }],
    enumWords: { hob: W(["odvalování", "odvalovací"], ["hobbing", "hobbed"], ["wälzfräsen", "wälzgefräst"]), shape: W("obrážení", ["shaping", "shaped"], ["wälzstoßen", "stoßen"]), broach: W("protahování", ["broaching", "broached"], ["räumen", "geräumt"]) },
    when: (d) => d.part !== "hub",
  }),
  row("dev", tr("Úchylka tloušťky zubu"), "number", 0, tr("o kolik je zub hřídele tenčí nebo mezera náboje širší než jmenovitá, v mm (z toleranční třídy boků, např. 8f nebo 9H – zadá konstruktér); 0 = jmenovité drážkování"), "teeth", W(["úchylka", "dev"], ["allowance", "dev"], ["abmaß", "dev"]), { unit: "mm", min: 0, max: 2, step: 0.001 }),
  row("ballD", tr("Průměr měřicího válečku D_M"), "number", 0, tr("váleček pro rozměr M; 0 = vybere se tak, aby seděl na bocích zubů"), "advanced", W(["kulička", "váleček", "balld"], ["ball", "pin", "balld"], ["kugel", "messrolle", "balld"]), { unit: "mm", min: 0, symbol: "D_M" }),
  ...bodyRows({ hub: false, holes: false })
    .filter((r) => r.key !== "keyway")
    .map((r) => ({ ...r, when: (d: GearData) => d.part !== "hub" })),
  ...placeRows().filter((r) => r.key !== "jn"),
];
const rws = rows();

function dataRows(i: SplineIn, c: SplineC): GearDataRow[] {
  const R = (key: string, label: string, symbol: string, value: string, unit: string, group: GearDataRow["group"]): GearDataRow => ({ key, label, ...(symbol ? { symbol } : {}), value, ...(unit ? { unit } : {}), group });
  const out = [
    R("des", tr("Drážkování DIN 5480"), "", splineDesignation(i), "", "basic"),
    R("dB", tr("Vztažný průměr"), "d_B", fix(i.dB), "mm", "basic"),
    R("m", tr("Modul"), "m", loc(fmt(i.m, 4)), "mm", "basic"),
    R("z", tr("Počet zubů"), "z", String(i.z), "", "basic"),
    R("alpha", tr("Úhel záběru"), "α", fix(i.alpha, 2), "°", "basic"),
    R("xm", tr("Posunutí profilu"), "x·m", fix(i.internal ? -c.xm : c.xm, 4), "mm", "basic"),
    R("d", tr("Roztečný průměr"), "d", fix(c.d), "mm", "geometry"),
    R("da", tr("Hlavový průměr"), "dₐ", fix(c.da), "mm", "geometry"),
    R("df", tr("Patní průměr"), "d_f", fix(c.df), "mm", "geometry"),
    R("db", tr("Základní průměr"), "d_b", fix(c.db), "mm", "geometry"),
    i.internal ? R("e", tr("Šířka zubové mezery"), "e", fix(c.pn - c.sn), "mm", "check") : R("sn", tr("Tloušťka zubu"), "s", fix(c.sn), "mm", "check"),
  ];
  if (c.Wok) out.push(R("Wk", tr("Rozměr přes zuby"), `W${c.k}`, fix(c.W), "mm", "check"), R("k", tr("Počet měřených zubů"), "k", String(c.k), "", "check"));
  out.push(R("MdK", i.internal ? tr("Rozměr mezi válečky") : tr("Rozměr přes válečky"), "M", fix(c.M), "mm", "check"), R("dM", tr("Průměr válečku"), "D_M", fix(c.dM, 3), "mm", "check"));
  if (i.dev > 0) out.push(R("dev", tr("Úchylka tloušťky zubu"), "A_s", fix(i.dev), "mm", "check"));
  return out;
}

export const SPLINE: KindDef<SplineIn, SplineC> = {
  kind: "spline",
  ext: "gear.spline",
  label: tr("Evolventní drážkování DIN 5480"),
  short: tr("drážkování"),
  standards: ["DIN 5480"],
  rows: rws,
  phrases: bodyPhrases({ hub: false, holes: false }).map((p) => ({ words: p.words, keys: p.keys })),
  words: W(["drážkování", "drážkový", "evolventní"], ["spline", "splines", "splined"], ["passverzahnung", "zahnwelle", "zahnwellenprofil"]),
  accuracy: tr("Přesně: evolventa 30°, hlavový a patní průměr, posunutí a tloušťka zubu podle DIN 5480, středění na bocích. Přibližně: zaoblení paty náboje (oblouk 0,16·m). Nemodeluje se: toleranční třídy boků (zadejte úchylku tloušťky zubu) a výběh nástroje."),
  defaults: () => defaultsOf(rws),
  read,
  validate,
  compute,
  profile: (i, c) => cylProfile(i, c),
  blank: (i, c): Vec2[] => (i.internal ? [[c.ra, 0], [c.rimD / 2, 0], [c.rimD / 2, i.body.b], [c.ra, i.body.b]] : discSection(i.body, { tipR: c.ra, rootR: c.rf, m: i.m })),
  dataRows,
  summary: (i, c) =>
    [`DIN 5480 ${splineDesignation(i)} b${nf(i.body.b)}`, `dₐ ${nf(c.da, 3)}`, `d_f ${nf(c.df, 3)}`, `M ${fix(c.M)} (D_M ${nf(c.dM)})`, i.internal ? tr("náboj Ø{0}", nf(c.rimD, 2)) + (i.place.out === "wheel" ? "" : ` · ${i.place.out === "blank" ? tr("polotovar") : tr("zuby do tělesa")}`) : bodySummary(i.body, i.place).replace(tr("kolo"), tr("hřídel"))].join(" · "),
  name: (i) => tr("Drážkování DIN 5480 – {0}", splineDesignation(i)),
};

/**
 * Označení z výkresu za slovem druhu („W 30 × 1,25 × 30 × 22“, „DIN 5480 – N30x2x30x13“) → slova tabulky.
 * null = text označením nezačíná; chyba = označení, které MNCAD nepřečte přesně (jiný úhel, toleranční třída).
 */
export function splineWords(text: string): { words: string[]; rest: string } | null {
  const N = String.raw`(\d+(?:[.,]\d+)?)`;
  const X = String.raw`\s*[x×*]\s*`;
  const re = new RegExp(String.raw`^\s*(?:din\s*5480(?:-\d)?\s*[-–—]?\s*)?([wn])?\s*${N}${X}${N}(?:${X}${N})?(?:${X}(\d+))?(?:${X}(\d{1,2}[a-z]{1,2}))?(?=\s|$)`, "iu");
  const m = re.exec(text);
  if (!m) return null;
  const [all, part, dB, mod, angle, z, tol] = m;
  if (angle === undefined || z === undefined) throw new Error(tr("Označení drážkování DIN 5480 má čtyři čísla: vztažný průměr × modul × 30 × počet zubů, např. W 30 × 1,25 × 30 × 22."));
  if (parseFloat(angle.replace(",", ".")) !== SPLINE_ALPHA) throw new Error(tr("Drážkování DIN 5480 má úhel záběru 30°, v označení je {0}°.", angle));
  if (tol) throw new Error(tr("Toleranční třídu „{0}“ MNCAD na úchylku nepřevádí – vynechte ji a zadejte úchylka <mm> (ztenčení zubu hřídele nebo rozšíření mezery náboje).", tol));
  return { words: [...(part ? [part.toLowerCase() === "n" ? "hub" : "shaft"] : []), "dB", dB, "m", mod, "z", z], rest: text.slice(all.length).trim() };
}
