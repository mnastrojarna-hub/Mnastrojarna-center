/** LT28-13 – výpis zatížení křídla, obálka a průběhy jako obrázek, tabulka CSV; stejné v konzoli, CLI i okně. */
import { kv, num } from "../engine/kv";
import { cadLocale, tr } from "../i18n";
import { tons } from "../w28drak/text";
import { n3, type Verdict } from "../w28potrubi/text";
import { partName, type SparCut } from "./spar";
import { SCATTER, ULT, type CaseOut, type WingLoads } from "./wing";

const nf = (v: number, d = 2) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString(cadLocale(), { minimumFractionDigits: d, maximumFractionDigits: d });
const big = (v: number) => (Number.isFinite(v) ? (v >= 1e6 ? tr("{0} mil.", n3(v / 1e6)) : Math.round(v).toLocaleString(cadLocale())) : tr("neomezeně"));
export type LoadReport = { r: WingLoads; spar?: SparCut };
let last: LoadReport | null = null;
export const setLastLoad = (r: LoadReport | null): void => void (last = r);
export const lastLoad = (): LoadReport | null => last;

export const caseName = (q: CaseOut): string => {
  const { c } = q;
  const id = c.id;
  if (c.kind === "land") return id === "LT" ? tr("přistání se vzletovou hmotností") : tr("přistání");
  const light = (s: string) => (c.fuel ? s : tr("{0}, bez paliva", s));
  if (c.kind === "gust") return light(tr("poryv {0} m/s při {1}", nf(c.U!, 1), /C/.test(id) ? "VC" : "VD"));
  return light(tr("obrat při {0}", id.startsWith("A") ? "VA" : id.startsWith("D") ? "VD" : "VC"));
};
const what = (k: CaseOut["why"]) => (k === "re" ? tr("mez kluzu při početním zatížení") : tr("pevnost při 1,5násobku"));
const peak = (q: CaseOut) => Math.max(...q.s.map((s) => s.vm));
/** ohyb v kN·m u malého letadla, v MN·m u velkého */
const unitOf = (r: WingLoads): { k: number; u: string; d: number; f: number } => (Math.max(...r.cases.map((q) => Math.abs(q.r[0].M))) >= 1e6 ? { k: 1e6, u: "MN·m", d: 2, f: 0 } : { k: 1000, u: "kN·m", d: 2, f: 1 });

/** neověřený odhad únavy vychází pod žádaným počtem letů */
const lifeLow = (r: WingLoads): boolean => !!r.life && !!r.set.flights && r.life.safe < r.set.flights;

export function loadJudge(r: WingLoads): Verdict {
  const w = r.worst;
  const at = r.axis[w.at].p[1];
  const known = !!(r.mech.re && r.mech.rm);
  const text = !known ? tr("nejvíc namáhá {0}, n = {1}: {2} MPa ve vzdálenosti {3} m od osy letadla", caseName(w), nf(w.c.n), nf(peak(w), 0), nf(at, 1)) : tr("nejhorší je {0}, n = {1}: rezerva {2} ({3}), {4} m od osy letadla, největší napětí {5} MPa", caseName(w), nf(w.c.n), nf(w.rf), what(w.why), nf(at, 1), nf(Math.max(...w.s.map((s) => s.vm)), 0));
  const bad: string[] = [];
  if (w.rf < 1) bad.push(tr("křídlo neunese {0}", caseName(w)));
  if (bad.length) return { state: "bad", text: tr("NEVYHOVUJE: {0}", [...bad, text, ...r.why].join("; ")) };
  const why = [...r.why, ...(lifeLow(r) ? [tr("únava může být slabé místo: neověřený výpočet vychází pod žádanými {0} lety", big(r.set.flights!))] : [])];
  if (!known || why.length) return { state: "warn", text: tr("ORIENTAČNĚ: {0}", [text, ...why].join("; ")) };
  return { state: "ok", text: tr("VYHOVUJE: {0}", `${text}; ${tr("platí pro pevnost, únava je neověřená")}`) };
}

export function loadKv({ r, spar }: LoadReport): string {
  const [w, t, e] = [r.worst, r.top, r.env];
  const fin = (v: number, d: number) => (Number.isFinite(v) ? num(v, d) : "inf");
  return kv([
    ["reliable", r.why.length ? "no" : "yes"], ["rule", r.rule], ["mass", num(e.m, 0, "kg")],
    ["n.max", num(e.nMax, 3)], ["n.min", num(e.nMin, 3)], ["n.gust", num(Math.max(...e.points.filter((p) => p.kind === "gust").map((p) => p.n)), 3)], ["Kg", num(e.Kg, 4)],
    ["VS", num(e.VS, 2, "m/s")], ["VA", num(e.VA, 2, "m/s")], ["VC", num(e.VC, 2, "m/s")], ["VD", num(e.VD, 2, "m/s")],
    ["case", w.c.id], ["at.y", num(r.axis[w.at].p[1] * 1000, 0, "mm")], ["vm", num(Math.max(...w.s.map((s) => s.vm)), 1, "MPa")], ["reserve", fin(w.rf, 3)], ["buckle", fin(Math.min(...r.cases.map((q) => q.rb)), 3)], ["by", w.why],
    ["root.case", t.c.id], ["root.V", num(t.r[0].V / 1000, 1, "kN")], ["root.M", num(t.r[0].M / 1000, 1, "kN.m")], ["root.T", num(t.r[0].T / 1000, 1, "kN.m")],
    ["tip", num(t.tip, 0, "mm")], ["twist", num((t.twist * 180) / Math.PI, 3, "deg")], ["sum.err", num(Math.max(...r.cases.map((q) => Math.abs(q.sum))) * 100, 4, "%")],
    ["life", r.life ? "unverified" : "none"], ["life.low", r.life && r.set.flights ? (lifeLow(r) ? "yes" : "no") : undefined],
    ...(spar ? ([["spar.y", num(spar.y * 1000, 0, "mm")], ["spar.case", spar.case], ["spar.N", num(spar.N / 1000, 1, "kN")], ["spar.M", num(spar.M / 1e6, 4, "kN.m")], ["spar.top", num(spar.top, 1, "MPa")], ["spar.bottom", num(spar.bottom, 1, "MPa")], ["spar.move", num(spar.move, 4, "mm")]] as const) : []),
    ["verdict", loadJudge(r).state],
  ]);
}

export const CASE_HEAD = (r: WingLoads) => [tr("Případ"), tr("Článek"), "V m/s", "n", tr("Síla u trupu kN"), tr("Ohyb u trupu {0}", unitOf(r).u), tr("Krut kN·m"), tr("Napětí MPa"), tr("Rezerva"), tr("Zvlnění při násobku"), tr("Platí")];
export const caseRows = (r: WingLoads): string[][] => r.cases.map((q) => [caseName(q), q.c.art, nf(q.c.V, 0), nf(q.c.n), nf(q.r[0].V / 1000, unitOf(r).f), nf(q.r[0].M / unitOf(r).k, unitOf(r).d), nf(q.r[0].T / 1000, unitOf(r).f), nf(peak(q), 0), Number.isFinite(q.rf) ? nf(q.rf) : "–", nf(q.rb), q.ok ? tr("ano") : tr("orientačně")]);
export const SPAN_HEAD = (r: WingLoads) => [tr("Od osy m"), tr("Síla kN"), tr("Ohyb {0}", unitOf(r).u), tr("Krut kN·m"), tr("Tah MPa"), tr("Tlak MPa"), tr("Smyk MPa"), tr("Průhyb mm")];
/** osm míst po rozpětí u případu s největším ohybem */
export function spanRows(r: WingLoads): string[][] {
  const q = r.top;
  const u = unitOf(r);
  const n = r.axis.length - 1;
  return Array.from({ length: 9 }, (_, k) => Math.round((k * n) / 8)).map((i) => [nf(r.axis[i].p[1], 1), nf(q.r[i].V / 1000, u.f), nf(q.r[i].M / u.k, u.d), nf(q.r[i].T / 1000, u.f), nf(q.s[i].st, 0), nf(q.s[i].sc, 0), nf(q.s[i].tau, 0), nf(q.w[i], 0)]);
}
export const loadLimits = (): string =>
  tr("Výpočet z parametrů draku: vyvážený let, tuhé křídlo, poryv jako ustálený násobek (ne dynamický výpočet s pružným drakem). Skříň se počítá jako uzavřený nosník bez otvorů, spojů, nádrží a tažných sil podvozku; podélníky jsou jen ve výpočtu, v modelu nejsou. Je to vývojový a výukový výpočet, ne podklad k provozu nebo schválení letadla.");

export function sparLines(s: SparCut): string[] {
  return [
    tr("Díl pro pevnost: {0}, {1} m od osy letadla, pásnice {2} × {3} mm, stojina {4} mm, výška dílu {5} mm z {6} mm nosníku, délka {7} mm; rozhoduje případ {8}", partName(s).toLowerCase(), nf(s.y, 1), nf(s.w, 0), nf(s.h, 1), nf(s.web, 1), nf(s.tall, 0), nf(s.H, 0), nf(s.L, 0), caseName(s.of)),
    tr("Podle nosníku čekej uprostřed dílu nahoře {0} a dole {1} MPa a posun konce {2} mm; u vetknutí výpočet ukáže víc, porovnávej napětí dál od něj", nf(s.top, 0), nf(s.bottom, 0), nf(s.move, 3)),
    tr("Posouvající síla ani smykový tok stojiny v dílu nejsou; smyk je v tabulce po rozpětí."),
    tr("Zadání pro pevnost: {0}", s.line),
  ];
}

export function loadLines({ r, spar }: LoadReport): string[] {
  const [e, t, life] = [r.env, r.top, r.life];
  const L = r.axis[r.axis.length - 1].p[1] - r.axis[0].p[1];
  const b = r.wing.box;
  const mass = r.masses.reduce((v, q) => v + q.kg, 0);
  return [
    loadJudge(r).text,
    tr("Předpis {0}: hmotnost {1}, násobky {2} až {3}, pádová rychlost {4}, VA {5}, VC {6}, VD {7} m/s (ekvivalentní), výška {8} m", r.rule === "25" ? "CS-25 / 14 CFR 25" : "CS-23 / 14 CFR 23 (2011)", tons(e.m), nf(e.nMin), nf(e.nMax), nf(e.VS, 1), nf(e.VA, 1), nf(e.VC, 1), nf(e.VD, 1), nf(e.h, 0)),
    tr("Poryv: zmírnění Kg {0} (Prattův vzorec, 23.341), sklon vztlaku {1} 1/rad z mříže", nf(e.Kg, 3), nf(e.a)),
    CASE_HEAD(r).join(" | "), ...caseRows(r).map((x) => `  ${x.join(" | ")}`),
    tr("Průběh po rozpětí, {0}, n = {1}:", caseName(t), nf(t.c.n)),
    SPAN_HEAD(r).join(" | "), ...spanRows(r).map((x) => `  ${x.join(" | ")}`),
    tr("Vzdušné síly celého letounu dávají násobek × tíha s odchylkou do {0} %; na pravém křídle je {1} hmot, které ho odlehčují", n3(Math.max(...r.cases.map((q) => Math.abs(q.sum))) * 100), tons(mass)),
    tr("Konec křídla se prohne o {0} mm ({1} % délky) a zkroutí o {2}°", nf(t.tip, 0), nf(t.tip / L / 10, 1), nf((t.twist * 180) / Math.PI)),
    b ? tr("Skříň: nosníky v {0} a {1} % hloubky, potah {2} mm, stojina {3} mm, pásnice {4} × {5} až {6} × {7} mm, žebra po {8} mm{9}", nf(b.front, 0), nf(b.rear, 0), nf(r.wing.skin, 1), nf(b.web, 1), nf(b.cap[0], 0), nf(b.cap[1], 1), nf(b.tip[0], 0), nf(b.tip[1], 1), nf(b.rib.pitch, 0), b.str ? tr(", podélníky {0} mm² po {1} mm", nf(b.str.A, 0), nf(b.str.pitch, 0)) : "") : tr("Skříň: jen potah {0} mm mezi 15 a 60 % hloubky", nf(r.wing.skin, 1)),
    tr("Materiál {0}: Re {1}, Rm {2} MPa; početní zatížení se proti pevnosti násobí {3} (25.303, 23.303)", r.mech.name, r.mech.re ? nf(r.mech.re, 0) : "?", r.mech.rm ? nf(r.mech.rm, 0) : "?", nf(ULT, 1)),
    ...(life
      ? [tr("Únava NEOVĚŘENO – počet letů program neuvádí, k návrhu ho nepoužívejte. Spodní strana {0} m od osy: napětí v klidném letu {1} MPa, vrub {2}, cyklus země–vzduch–země dělá {3} % poškození", nf(r.axis[life.at].p[1], 1), nf(life.mean, 0), nf(r.set.notch, 1), nf(100 * life.gag, 0)),
         ...(r.set.flights ? [lifeLow(r) ? tr("Proti žádaným {0} letům vychází neověřený výpočet málo; zesilte spodní pásnici a potah nebo zmenšete vrub a nechte únavu posoudit", big(r.set.flights)) : tr("Proti žádaným {0} letům neověřený výpočet slabé místo neukázal; únavu přesto nechte posoudit", big(r.set.flights))] : []),
         tr("Poryvové spektrum: četnosti TWIST jsou ověřené podle veřejné tabulky (Fibers 2022, 10(12), 105: 398 665 cyklů na 4 000 letů), velikosti stupňů kromě největšího ověřené nejsou; rozptyl {0}, šíření trhlin se nepočítá.", SCATTER)]
      : [tr("Únava se nespočítala: chybí pevnost materiálu, údaje o únavě nebo tah ve spodním potahu.")]),
    ...r.notes,
    ...(spar ? sparLines(spar) : []),
    loadLimits(),
  ];
}

/** jeden řádek = případ a místo; síly v místní ose nosníku */
export function loadCsv(r: WingLoads): string {
  const f = (v: number) => (Number.isFinite(v) ? String(+(Math.abs(v) < 1e-9 ? 0 : v).toPrecision(7)) : "");
  const rows = r.cases.flatMap((q) => r.axis.map((a, i) => [q.c.id, f(q.c.V), f(q.c.n), f(a.p[1] * 1000), f(q.r[i].V), f(q.r[i].M), f(q.r[i].T), f(q.r[i].N), f(q.s[i].st), f(q.s[i].sc), f(q.s[i].tau), f(q.s[i].vm), f(q.w[i]), q.ok ? "1" : "0"].join(",")));
  return [`# mcad-wing-loads-1; rule=${r.rule}; m=${f(r.env.m)} kg; V up, M+ tension at bottom, T+ leading edge up, along the spar axis`, "case,V_ms,n,y_mm,V_N,M_Nm,T_Nm,N_N,tension_MPa,compression_MPa,shear_MPa,mises_MPa,deflection_mm,reliable", ...rows].join("\n") + "\n";
}

/** obálka V–n a pod ní posouvající síla, ohyb a krut po rozpětí */
export function loadSvg(r: WingLoads, width = 420): string {
  const e = r.env;
  const u = unitOf(r);
  const P = (p: [number, number][]) => p.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
  const [x0, W] = [34, width - 44];
  const tags: string[] = [];
  const text = (x: number, y: number, s: string, o = "") => tags.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" ${o}>${s}</text>`);
  // obálka
  const [top, low] = [Math.max(e.nMax, ...e.points.map((p) => p.n)) + 0.3, Math.min(e.nMin, ...e.points.map((p) => p.n)) - 0.3];
  const H = 150;
  const X = (v: number) => x0 + (v / (e.VD * 1.05)) * W;
  const Y = (n: number) => 20 + ((top - n) / (top - low)) * H;
  const para = (k: number, n: number) => Array.from({ length: 21 }, (_, i): [number, number] => [X((i / 20) * e.VS * Math.sqrt(Math.abs(n) / k)), Y((Math.sign(n) * Math.abs(n) * i * i) / 400)]);
  const kNeg = Math.abs(e.clMin / e.clMax);
  const vF = Math.min(e.VC, e.VS * Math.sqrt(Math.abs(e.nMin) / kNeg));
  const man = [...para(1, e.nMax), [X(e.VD), Y(e.nMax)], [X(e.VD), Y(0)], [X(e.VC), Y(e.nMin)], [X(vF), Y(e.nMin)], ...para(kNeg, e.nMin).reverse()] as [number, number][];
  text(8, 12, tr("Obálka násobků: obraty plně, poryvy čárkovaně"));
  tags.push(`<path d="M${x0} ${Y(0).toFixed(1)}H${x0 + W}M${x0} 20V${20 + H}" stroke="#b9c2cc"/>`);
  for (let n = Math.ceil(low); n <= top; n++) text(x0 - 5, Y(n) + 3, String(n), 'text-anchor="end"');
  tags.push(`<path d="${P(man)}Z" fill="#1F6FB2" fill-opacity=".1" stroke="#1F6FB2" stroke-width="1.8"/>`);
  const g = (id: string) => e.points.find((p) => p.id === id)!;
  const gust: [number, number][] = [[X(0), Y(1)], ...["GC+", "GD+", "GD-", "GC-"].map((id): [number, number] => [X(g(id).V), Y(g(id).n)])];
  tags.push(`<path d="${P(gust)}Z" fill="none" stroke="#E03930" stroke-width="1.4" stroke-dasharray="5 3"/>`);
  for (const [v, s] of [[e.VS, "VS"], [e.VA, "VA"], [e.VC, "VC"], [e.VD, "VD"]] as const) {
    tags.push(`<path d="M${X(v).toFixed(1)} ${(Y(0) - 3).toFixed(1)}v6" stroke="#6C6D6F"/>`);
    text(X(v), 20 + H + 12, `${s} ${nf(v, 0)}`, 'text-anchor="middle"');
  }
  // průběhy
  let y = 20 + H + 34;
  const ys = r.axis.map((a) => a.p[1]);
  const end = ys[ys.length - 1];
  const S = (v: number) => x0 + ((v - ys[0]) / (end - ys[0])) * W;
  const plots: [string, (q: CaseOut, i: number) => number, string, number][] = [[tr("Posouvající síla"), (q, i) => q.r[i].V / 1000, "kN", u.f], [tr("Ohyb"), (q, i) => q.r[i].M / u.k, u.u, u.d], [tr("Krut"), (q, i) => q.r[i].T / 1000, "kN·m", u.f]];
  for (const [name, f, unit, d] of plots) {
    const all = r.cases.flatMap((q) => ys.map((_, i) => f(q, i)));
    const [hi, lo] = [Math.max(0, ...all), Math.min(0, ...all)];
    const h = 74;
    const Z = (v: number) => y + 8 + ((hi - v) / (hi - lo || 1)) * h;
    text(8, y, tr("{0}: {1} až {2} {3}", name, nf(lo, d), nf(hi, d), unit));
    for (const q of r.cases) if (q !== r.top && q !== r.worst) tags.push(`<path d="${P(ys.map((v, i) => [S(v), Z(f(q, i))]))}" fill="none" stroke="#9aa5b1" stroke-width=".8"/>`);
    for (const q of new Set([r.top, r.worst])) tags.push(`<path d="${P(ys.map((v, i) => [S(v), Z(f(q, i))]))}" fill="none" stroke="#1F6FB2" stroke-width="1.9"/>`);
    tags.push(`<path d="M${x0} ${Z(0).toFixed(1)}H${x0 + W}" stroke="#b9c2cc"/>`);
    y += h + 26;
  }
  text(x0, y - 6, tr("u trupu {0} m", nf(ys[0], 1)));
  text(x0 + W, y - 6, tr("konec křídla {0} m", nf(end, 1)), 'text-anchor="end"');
  text(8, y + 10, tr("modře rozhodující případ ({0}), šedě ostatní", caseName(r.top)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${y + 16}" width="${width}" height="${y + 16}" role="img" font-family="Roboto,Arial,sans-serif" font-size="10" fill="#272425"><rect width="100%" height="100%" fill="#fff"/>${tags.join("")}</svg>`;
}
