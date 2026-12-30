/** Vlna 28, SI28-04 – výsledek tunelu slovy: závěr, čísla s nejistotou, důvody, proč číslu nevěřit, meze výpočtu a řádek pro stroj. */
import { fmtNum } from "../engine/protocol";
import { kv, num, vec } from "../engine/kv";
import { cadLocale, tr } from "../i18n";
import { verdictOf, type Verdict } from "../w28potrubi/text";
import type { Doubt, TunnelOut, V3 } from "./job";
import type { TunnelCmd } from "./parse";
import { paOf, PATM, type Medium } from "./request";

export const n3 = (v: number, d = 3): string => (Math.abs(v) < 1e-12 ? 0 : v).toLocaleString(cadLocale(), { maximumSignificantDigits: d });
/** síla s jednotkou, malé hodnoty v mN */
export const newton = (f: number): string => (Math.abs(f) >= 0.1 || f === 0 ? `${n3(f)} N` : Math.abs(f) >= 1e-4 ? `${n3(f * 1000)} mN` : `${n3(f * 1e6)} µN`);
export const pascal = (p: number): string => (Math.abs(p) >= 1e5 ? `${n3(p / 1e5)} bar` : Math.abs(p) >= 1e4 ? `${n3(p / 1000)} kPa` : `${n3(p)} Pa`);
/** nejmenší odchylka, se kterou počítat nad mezí sítě: krychle a deska v ověření vyšly o 10 až 20 % jinak než měření */
export const ROUGH = 0.3;

export type Forces = { q: number; drag: number; lift: number; side: number; du: number; dl: number; ok: boolean; swing: number };
export function forcesOf(r: TunnelOut, m: Medium, speed: number): Forces {
  const q = 0.5 * m.rho * speed * speed * r.area * 1e-6;
  const ok = !r.doubts.length;
  const du = ok ? r.du : Math.max(r.du, ROUGH);
  return { q, drag: q * r.cd, lift: q * r.cl, side: q * r.cs, du, dl: q * (ok ? r.dl : Math.max(r.dl, ROUGH * Math.abs(r.cl))), ok, swing: q * r.swingD };
}
export const doubtText = (d: Doubt, r: TunnelOut): string =>
  ({
    re: tr("Reynoldsovo číslo {0} je nad mezí této sítě ({1}): vrstvu u stěny a turbulenci síť nezachytí, u hranatých tvarů bývá odpor do 30 % vedle, u oblých a štíhlých (koule, profil křídla) i několikrát", n3(r.re), n3(r.reMax, 2)),
    thin: tr("část stěn je tenčí než oko sítě – obraz proudění je hrubý, zvolte jemnější síť (jemně)"),
    single: tr("jemnější síť se do času nebo paměti nevešla, nejistota z jemnosti se neurčila"),
    grid: tr("mezi hrubší a jemnější sítí se odpor ještě znatelně mění"),
    unsettled: tr("proudění se do konce výpočtu neustálilo, průměr není spolehlivý"),
    time: tr("výpočet skončil na časovém stropu dřív, než se proudění ustálilo"),
  })[d];

export function tunnelWhy(w: NonNullable<TunnelOut["why"]>): string {
  return {
    empty: tr("tunel: díl je prázdný, není co obtékat"),
    slow: tr("tunel: Reynoldsovo číslo je pod 0,5 – tak pomalé nebo husté proudění výpočet neumí (trval by hodiny); zkontrolujte rychlost a viskozitu"),
    slender: tr("tunel: díl je proti proudu příliš protáhlý – síť jemná podle užšího rozměru by se nevešla do paměti; počítejte kratší kus"),
    diverged: tr("tunel: výpočet se rozkmital a zastavil se – výsledek není; zkuste jinou jemnost (rychle, jemně)"),
    memory: tr("tunel: zařízení nedalo výpočtu dost paměti – zavřete jiná okna, nebo zvolte rychlý výpočet"),
    simd: tr("tunel: tento prohlížeč výpočet neumí spustit – použijte novější verzi"),
  }[w];
}

export function judge(r: TunnelOut, c: TunnelCmd, m: Medium): Verdict {
  const f = forcesOf(r, m, c.speed);
  const q: { state: "ok" | "bad" | "warn"; text: string }[] = [];
  const pm = (v: number) => `± ${n3(100 * v, 2)} %`;
  if (c.limit !== undefined) {
    const D = Math.abs(f.drag);
    const [lo, hi] = [D * (1 - f.du), D * (1 + f.du)];
    if (lo > c.limit && f.ok) q.push({ state: "bad", text: tr("odpor {0} ({1}) je nad dovolenými {2}", newton(D), pm(f.du), newton(c.limit)) });
    else if (hi <= c.limit && f.ok) q.push({ state: "ok", text: tr("odpor {0} ({1}) je do dovolených {2}", newton(D), pm(f.du), newton(c.limit)) });
    else if (f.ok) q.push({ state: "warn", text: tr("odpor {0} ({1}) je dovoleným {2} tak blízko, že to výpočet nerozhodne", newton(D), pm(f.du), newton(c.limit)) });
    else q.push({ state: "warn", text: tr("orientační odpor {0} je {1} dovolenými {2}, ale spolehnout se na něj nedá", newton(D), D > c.limit ? tr("nad") : tr("pod"), newton(c.limit)) });
  }
  if (m.pv !== undefined) {
    const p = PATM + paOf(r.cpMin.v, m, c.speed);
    if (p < m.pv) q.push({ state: "warn", text: tr("u hladiny by tlak na povrchu klesl pod tlak par, voda by začala vřít (kavitace) – s tím výpočet nepočítá") });
  }
  if (!f.ok) {
    const why = r.doubts.map((d) => doubtText(d, r)).join("; ");
    q.push({ state: "warn", text: c.limit === undefined ? tr("odpor je jen orientační: {0}", why) : why });
  }
  return verdictOf(q);
}
/** místo na povrchu: plocha dílu, nebo díl sestavy */
export const placeOf = (s: { p: V3; face: number }, names?: string[]): string => `${s.face < 0 ? "" : names ? `${names[s.face]}, ` : `${tr("plocha")} F${s.face + 1}, `}${tr("bod")} ${s.p.map((v) => n3(Math.abs(v) < 5e-3 ? 0 : v)).join("; ")}`;

export function tunnelKv(r: TunnelOut, c: TunnelCmd, m: Medium, v: Verdict): string {
  const f = forcesOf(r, m, c.speed);
  const last = r.runs[r.runs.length - 1];
  return kv([
    ["fluid", m.name],
    ["T", num(m.t, 1, "C")],
    ["rho", num(m.rho, 4, "kg/m3")],
    ["mu", num(m.mu * 1000, 5, "mPa.s")],
    ["v", num(c.speed, 4, "m/s")],
    ["mach", Number.isFinite(m.sound) ? num(c.speed / m.sound, 4) : undefined],
    ["re", num(r.re, 1)],
    ["re.max", num(r.reMax, 0)],
    ["reliable", f.ok ? "yes" : "no"],
    ["doubts", r.doubts.join(",") || undefined],
    ["drag", num(f.drag, 6, "N")],
    ["drag.err", num(100 * f.du, 1, "%")],
    ["lift", num(f.lift, 6, "N")],
    ["lift.err", num(f.dl, 6, "N")],
    ["side", num(f.side, 6, "N")],
    ["cd", num(r.cd, 4)],
    ["cl", num(r.cl, 4)],
    ["area", num(r.area, 3, "mm2")],
    ["length", num(r.length, 3, "mm")],
    ["p.max", num(paOf(r.cpMax.v, m, c.speed), 3, "Pa")],
    ["p.max.at", vec(r.cpMax.p, 2)],
    ["p.min", num(paOf(r.cpMin.v, m, c.speed), 3, "Pa")],
    ["p.min.at", vec(r.cpMin.p, 2)],
    ["steady", r.steady ? "yes" : "no"],
    ["grids", r.runs.map((g) => fmtNum(g.n, 1)).join(",")],
    ["grids.cd", r.runs.map((g) => fmtNum(g.cd, 4)).join(",")],
    ["cells", last?.cells],
    ["mem", num(r.bytes / 1e6, 0, "MB")],
    ["time", num(r.ms / 1000, 1, "s")],
    ["verdict", v.state],
  ]);
}
export const tunnelLimits = (): string => tr("Meze výpočtu: nestlačitelné proudění kolem pevného tělesa ve volném proudu bez země a stěn tunelu, hladký povrch, bez pohybu a chvění dílu. Pro návrh; nenahrazuje měření.");
/** řádky tabulky výsledku: veličina, hodnota */
export function tunnelRows(r: TunnelOut, c: TunnelCmd, m: Medium): [string, string][] {
  const f = forcesOf(r, m, c.speed);
  const about = f.ok ? "" : `${tr("asi")} `;
  const small = Math.abs(f.lift) <= f.dl;
  return [
    [tr("Odpor"), `${about}${newton(f.drag)} ± ${n3(100 * f.du, 2)} %`],
    [tr("Vztlak"), small ? tr("do {0}, od nuly nerozeznatelný", newton(Math.max(f.dl, Math.abs(f.lift)))) : `${about}${newton(f.lift)} ± ${newton(f.dl)}`],
    [tr("Součinitel odporu"), `${about}${n3(r.cd)}`],
    [tr("Součinitel vztlaku"), small ? "≈ 0" : `${about}${n3(r.cl)}`],
    [r.areaOwn ? tr("Vztažná plocha (zadaná)") : tr("Vztažná plocha (průmět)"), `${n3(r.area / 100, 4)} cm²`],
    ["Re", `${n3(r.re)} (${tr("délka")} ${n3(r.length)} mm)`],
    [tr("Největší tlak"), `+${pascal(paOf(r.cpMax.v, m, c.speed))}`],
    [tr("Největší sání"), pascal(paOf(r.cpMin.v, m, c.speed))],
    [tr("Nejvyšší rychlost"), `${n3(r.vMax * c.speed)} m/s`],
  ];
}
export function tunnelNotes(r: TunnelOut, c: TunnelCmd, m: Medium, names?: string[]): string[] {
  const f = forcesOf(r, m, c.speed);
  const out = [...m.notes];
  out.push(tr("největší tlak: {0}; největší sání: {1}", placeOf(r.cpMax, names), placeOf(r.cpMin, names)));
  if (!c.up && !(Math.abs(r.axes[2][2] - 1) < 1e-6)) out.push(tr("směr vztlaku nezadán, bere se {0}", r.axes[2].map((x) => n3(x)).join("; ")));
  if (r.runs.length > 1) out.push(tr("součinitel odporu: hrubší síť {0}, jemnější {1} ({2} a {3} ok na rozměr {4} mm)", n3(r.runs[0].cd), n3(r.runs[1].cd), n3(r.runs[0].n, 2), n3(r.runs[1].n, 2), n3(r.length)));
  const flat = r.cd ? r.cdp / r.cd : 0;
  if (flat > 0 && flat < 1) out.push(tr("asi {0} % odporu dělá tlak, zbytek tření", Math.round(flat * 100)));
  if (r.steady) out.push(tr("proudění je ustálené"));
  else if (f.swing > 0) out.push(tr("proudění kolísá (víry za dílem), odpor se mění o ± {0}; čísla jsou průměr v čase", newton(f.swing)));
  return out;
}
export function tunnelLines(r: TunnelOut, c: TunnelCmd, m: Medium, v: Verdict, name: string, names?: string[]): string[] {
  const out = [v.text, tr("Tunel „{0}“: {1}{2}, {3} m/s", name, m.name, m.t !== undefined ? ` ${n3(m.t)} °C` : "", n3(c.speed, 4))];
  for (const [a, b] of tunnelRows(r, c, m)) out.push(`  ${a}: ${b}`);
  for (const t of tunnelNotes(r, c, m, names)) out.push(`  ℹ ${t}`);
  out.push(tunnelLimits());
  return out;
}
