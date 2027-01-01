/** LT28-08 – výpis součinitelů, soubory tabulky (JSON, CSV), plochý obrázek rozložení; stejné v konzoli, CLI i okně. */
import { kv, num, vec } from "../engine/kv";
import { cadLocale, tr } from "../i18n";
import type { Verdict } from "../w28potrubi/text";
import { BANDS } from "../w28pevnost/picture";
import type { AeroMap, AeroTable, Deriv } from "./aero";
import { nameOf, type Craft } from "./craft";

const nf = (v: number, d = 2) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString(cadLocale(), { minimumFractionDigits: d, maximumFractionDigits: d });
export type RefFrom = "model" | "given" | "quarter";
export type AeroReport = { craft: Craft; t: AeroTable; map: AeroMap; from: RefFrom };
let last: AeroReport | null = null;
export const setLastAero = (r: AeroReport | null): void => void (last = r);
export const lastAero = (): AeroReport | null => last;

export function aeroJudge(r: AeroReport): Verdict {
  const { t } = r;
  const facts = [tr("CL {0}, CD {1}, klouzavost {2}", nf(t.at.CL, 3), nf(t.at.CD, 4), nf(t.at.CL / t.at.CD, 1))];
  const care = [...t.why];
  if (t.margin < 0) care.push(tr("letoun je podélně nestabilní: neutrální bod leží {0} % střední tětivy před vztažným bodem", nf(-t.margin, 1)));
  else facts.push(tr("podélná zásoba stability {0} % střední tětivy", nf(t.margin, 1)));
  if (t.at.d.b.Cn < 0) care.push(tr("letoun je směrově nestabilní"));
  const text = [...facts, ...care].join("; ");
  if (!t.reliable) return { state: "warn", text: tr("ORIENTAČNĚ: {0}", text) };
  return { state: care.length ? "warn" : "ok", text: tr("SPOČÍTÁNO: {0}", text) };
}

const D: [string, "a" | "b" | "p" | "q" | "r"][] = [["a", "a"], ["b", "b"], ["p", "p"], ["q", "q"], ["r", "r"]];
const C = ["CL", "CD", "CY", "Cl", "Cm", "Cn"] as const;

export function aeroKv(r: AeroReport): string {
  const { t } = r;
  return kv([
    ["reliable", t.reliable ? "yes" : "no"],
    ["alpha", num(t.at.alpha, 3, "deg")], ["mach", num(t.mach, 3)], ["alt", num(t.h, 0, "m")], ["re", num(t.re, 0)],
    ["S", num(t.S, 4, "m2")], ["b", num(t.b, 4, "m")], ["c", num(t.c, 4, "m")], ["ref", vec(t.ref.map((v) => v * 1000) as [number, number, number], 1)], ["ref.from", r.from],
    ["CL", num(t.at.CL, 5)], ["CD", num(t.at.CD, 5)], ["CDi", num(t.at.CDi, 5)], ["CD0", num(t.cd0, 5)], ["Cm", num(t.at.Cm, 5)],
    ...D.flatMap(([n, k]) => C.filter((x) => Math.abs(t.at.d[k][x]) > 1e-6).map((x) => [`${x}.${n}`, num(t.at.d[k][x], 4)] as const)),
    ...Object.values(t.at.d.ctrl).flatMap((d, i) => C.filter((x) => Math.abs(d[x]) > 1e-6).map((x) => [`${x}.d${i + 1}`, num(d[x], 4)] as const)),
    ...(t.lag ? ([["CL.ad", num(t.lag.CLad, 4)], ["Cm.ad", num(t.lag.Cmad, 4)], ["downwash", num(t.lag.eps, 4)]] as const) : []),
    ["np.x", num(t.np * 1000, 1, "mm")], ["margin", num(t.margin, 2, "%")],
    ["alpha.ok", t.limits.alpha ? t.limits.alpha.join("..") : "none"], ["mach.crit", num(t.limits.mCrit, 3)], ["grid.err", num(Math.abs(t.grid), 2, "%")],
    ["verdict", aeroJudge(r).state],
  ]);
}

export const AERO_HEAD = () => [tr("Náběh °"), "CL", "CDi", "CD", "Cm", "CL/CD", tr("Platí")];
export const aeroRows = (t: AeroTable): string[][] => t.rows.map((r) => [nf(r.alpha, Number.isInteger(r.alpha) ? 0 : 2), nf(r.CL, 3), nf(r.CDi, 4), nf(r.CD, 4), nf(r.Cm, 3), nf(r.CL / r.CD, 1), r.reliable ? tr("ano") : tr("orientačně")]);
export const DERIV_HEAD = () => [tr("Podle"), ...C.map((x) => String(x))];
export function derivRows(t: AeroTable): string[][] {
  const row = (n: string, d: Deriv) => [n, ...C.map((x) => (Math.abs(d[x]) < 1e-6 ? "–" : nf(d[x], 3)))];
  return [
    row(tr("úhlu náběhu [1/rad]"), t.at.d.a), row(tr("vybočení [1/rad]"), t.at.d.b), row(tr("klonění pb/2V"), t.at.d.p), row(tr("klopení qc/2V"), t.at.d.q), row(tr("zatáčení rb/2V"), t.at.d.r),
    ...(t.lag ? [row(tr("změny náběhu α̇c/2V"), { CL: t.lag.CLad, CD: 0, CY: 0, Cl: 0, Cm: t.lag.Cmad, Cn: 0 })] : []),
    ...Object.entries(t.at.d.ctrl).map(([id, d]) => row(tr("výchylky: {0} [1/rad]", nameOf(id)), d)),
  ];
}
export const refText = (f: RefFrom): string => (f === "model" ? tr("těžiště změřeného modelu") : f === "given" ? tr("zadané těžiště") : tr("čtvrtina střední tětivy, těžiště není zadané"));
export const aeroLimits = (): string =>
  tr("Výpočet z parametrů draku, ne z ručně upravených dílů. Odtržení proudu, okolozvukové a nadzvukové proudění v něm nejsou. Účinnost klapek a kormidel je bez vlivu tření, skutečná bývá menší. Je to vývojová a výuková simulace, ne podklad k provozu nebo schválení letadla.");

export function aeroLines(r: AeroReport): string[] {
  const { t } = r;
  return [
    aeroJudge(r).text,
    tr("Vztažné hodnoty: plocha {0} m², rozpětí {1} m, střední tětiva {2} m; vztažný bod x {3}, y {4}, z {5} mm ({6})", nf(t.S, 2), nf(t.b, 2), nf(t.c, 3), nf(t.ref[0] * 1000, 0), nf(t.ref[1] * 1000, 0), nf(t.ref[2] * 1000, 0), refText(r.from)),
    tr("Machovo číslo {0}, výška {1} m, Reynoldsovo číslo {2} mil.", nf(t.mach, 2), nf(t.h, 0), nf(t.re / 1e6, 2)),
    AERO_HEAD().join(" | "), ...aeroRows(t).map((x) => `  ${x.join(" | ")}`),
    tr("Derivace při náběhu {0}°:", nf(t.at.alpha, 2)),
    DERIV_HEAD().join(" | "), ...derivRows(t).map((x) => `  ${x.join(" | ")}`),
    tr("Smysl: Cl + pravé křídlo dolů, Cm + příď nahoru, Cn + příď doprava, CY + doprava"),
    tr("Neutrální bod x {0} mm (bez trupu {1} mm), zásoba stability {2} % střední tětivy", nf(t.np * 1000, 0), nf(t.npNoBody * 1000, 0), nf(t.margin, 1)),
    tr("Odpor bez vztlaku CD0 {0}: {1}", nf(t.cd0, 4), t.drag.map((d) => `${d.name} ${nf(d.cd, 4)}`).join(", ")),
    t.limits.alpha ? tr("Platí pro náběh {0} až {1}°, do Machova čísla asi {2}", nf(t.limits.alpha[0], 0), nf(t.limits.alpha[1], 0), nf(t.limits.mCrit, 2)) : tr("V zadaném rozsahu úhlů není žádný, kde by výpočet platil"),
    ...t.notes,
    ...(t.lag ? [tr("Derivace podle rychlosti změny náběhu: zpoždění srázu na ocasní ploše, dε/dα {0}, rameno {1} m (Etkin, Reid: Dynamics of Flight, kap. 5.5); zpoždění vztlaku křídla v nich není.", nf(t.lag.eps, 3), nf(t.lag.arm, 2))] : []),
    aeroLimits(),
  ];
}

/** jeden řádek = jeden úhel náběhu; derivace v 1/rad, rychlosti otáčení bezrozměrné */
export function aeroCsv(t: AeroTable): string {
  const ids = Object.keys(t.at.d.ctrl);
  const head = ["alpha_deg", ...C, "CDi", "reliable", ...D.flatMap(([n]) => C.map((x) => `${x}_${n}`)), ...ids.flatMap((id) => C.map((x) => `${x}_d[${id.replace(/[",]/g, " ")}]`))];
  const f = (v: number) => String(+(Math.abs(v) < 1e-12 ? 0 : v).toPrecision(8));
  const rows = t.rows.map((r) => [f(r.alpha), ...C.map((x) => f(r[x])), f(r.CDi), r.reliable ? "1" : "0", ...D.flatMap(([, k]) => C.map((x) => f(r.d[k][x]))), ...ids.flatMap((id) => C.map((x) => f(r.d.ctrl[id][x])))]);
  return [`# ${t.format}; S=${f(t.S)} m2; b=${f(t.b)} m; c=${f(t.c)} m; ref=${t.ref.map(f).join(" ")} m; mach=${f(t.mach)}; beta=${f(t.beta)} deg; h=${f(t.h)} m; p=pb/2V q=qc/2V r=rb/2V; x aft, y right, z up; Cl+ right wing down, Cm+ nose up, Cn+ nose right`, head.join(","), ...rows.map((r) => r.join(","))].join("\n") + "\n";
}
export const aeroJson = (t: AeroTable): string => JSON.stringify(t, (_, v) => (typeof v === "number" ? +(Math.abs(v) < 1e-12 ? 0 : v).toPrecision(9) : v), 1);

/** stupnice rozdílu tlaku: krajní 2 % hodnot (špička u náběžné hrany) ji neroztahují */
export function scaleOf(v: Float64Array): [number, number] {
  const s = Float64Array.from(v).sort();
  const q = (f: number) => s[Math.round(f * (s.length - 1))];
  const [lo, hi] = [q(0.02), q(0.96)];
  return hi - lo > 1e-6 ? [Math.min(0, lo), Math.max(0, hi)] : [0, 1];
}
export const colorOf = (v: number, [lo, hi]: [number, number]): [number, number, number] => BANDS[Math.max(0, Math.min(BANDS.length - 1, Math.floor(((v - lo) / (hi - lo)) * BANDS.length)))];

/** pohled shora: barva = rozdíl tlaku, nad ním čára vztlaku po rozpětí křídla a celkové zatížení elipsy */
export function aeroSvg(r: AeroReport, width = 420): string {
  const { map, t } = r;
  const sc = scaleOf(map.dcp);
  const wing = map.lines.filter((l) => l.surf === "wing").sort((a, b) => a.at[1] - b.at[1]);
  const half = (t.b * 1000) / 2;
  const k = (width - 20) / (2 * half);
  const X = (y: number) => width / 2 + y * k;
  const top = Math.max(1e-9, ...wing.map((l) => Math.abs(l.load)));
  const H = 78;
  const base = H + 14;
  const Y = (v: number) => base - (v / top) * (H - 6);
  // eliptické rozložení téhož vztlaku křídla: nejmenší indukovaný odpor
  const sum = wing.reduce((s, l, i) => s + l.load * ((i + 1 < wing.length ? wing[i + 1].at[1] : half) - (i ? wing[i - 1].at[1] : -half)) / 2, 0);
  const el = (y: number) => ((4 * sum) / (Math.PI * 2 * half)) * Math.sqrt(Math.max(0, 1 - (y / half) ** 2));
  const path = (p: [number, number][]) => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  let [x0, x1] = [Infinity, -Infinity];
  for (let i = 0; i < map.x.length; i += 3) [x0, x1] = [Math.min(x0, map.x[i]), Math.max(x1, map.x[i])];
  const off = base + 16;
  const quads: string[] = [];
  for (let i = 0; i < map.dcp.length; i++) {
    const p = Array.from({ length: 4 }, (_, q): [number, number] => [X(map.x[12 * i + 3 * q + 1]), off + (map.x[12 * i + 3 * q] - x0) * k]);
    const c = `rgb(${colorOf(map.dcp[i], sc).join(" ")})`;
    quads.push(`<path d="${path(p)}Z" fill="${c}" stroke="${c}" stroke-width=".4"/>`);
  }
  const h = off + (x1 - x0) * k + 30;
  const n = BANDS.length;
  const bar = BANDS.map((b, i) => `<rect x="${(10 + (i * 120) / n).toFixed(1)}" y="${(h - 20).toFixed(1)}" width="${(120 / n + 0.3).toFixed(1)}" height="8" fill="rgb(${b.join(" ")})"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${h.toFixed(0)}" width="${width}" height="${h.toFixed(0)}" font-family="Roboto,Arial,sans-serif" font-size="10" fill="#272425"><rect width="100%" height="100%" fill="#fff"/><text x="10" y="11">${tr("Vztlak po rozpětí křídla (čárkovaně eliptický)")}</text><path d="M10 ${base}H${width - 10}" stroke="#b9c2cc"/><path d="${path(wing.map((l) => [X(l.at[1]), Y(l.load)]))}" fill="none" stroke="#1F6FB2" stroke-width="1.8"/><path d="${path(Array.from({ length: 61 }, (_, i) => [X(-half + (2 * half * i) / 60), Y(el(-half + (2 * half * i) / 60))]))}" fill="none" stroke="#6C6D6F" stroke-dasharray="4 3"/>${quads.join("")}${bar}<text x="136" y="${(h - 12).toFixed(1)}">${tr("rozdíl tlaku spodní a horní strany Δcp {0} až {1}", nf(sc[0], 1), nf(sc[1], 1))}</text></svg>`;
}
