/** LT28-07 – výpis draku: rozměry, hmotnosti po celcích, těžiště, setrvačnost a meze výpočtu; stejný v konzoli, CLI i okně. */
import { kv, num, vec } from "../engine/kv";
import { cadLocale, tr } from "../i18n";
import { verdictOf, type Verdict } from "../w28potrubi/text";
import type { Craft } from "./craft";
import { planform } from "./craft";
import type { Weight } from "./weigh";

const nf = (v: number, d = 0) => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString(cadLocale(), { maximumFractionDigits: d, minimumFractionDigits: d });
export const tons = (kg: number): string => (Math.abs(kg) >= 1000 ? `${nf(kg / 1000, 2)} t` : `${nf(kg, 1)} kg`);
const m = (mm: number, d = 2) => `${nf(mm / 1000, d)} m`;

export type Report = { /** co se z výbavy nenakreslilo */ notes?: string[]; craft?: Craft; w: Weight; clash: { real: number; open: number } | null };

/** poslední změřený drak – okno z něj ukáže tabulku, aniž by počítalo znovu */
let last: Report | null = null;
export const setLastReport = (r: Report | null): void => void (last = r);
export const lastReport = (): Report | null => last;

/** malý model potřebuje desetinná místa, velký letoun ne */
const digits = (w: Weight) => Math.max(0, Math.min(6, 4 - Math.floor(Math.log10(Math.max(w.I[0], w.I[1], w.I[2], 1e-6)))));

/** poloha těžiště v procentech střední tětivy křídla a podíl příďového podvozku */
export function balance(c: Craft | undefined, w: Weight): { mac?: number; nose?: number } {
  const wing = c?.surfs.find((s) => s.kind === "wing");
  const p = wing && planform(c!, wing);
  const g = [...(c?.gears ?? [])].filter((x) => !x.up).sort((a, b) => a.at[0] - b.at[0]);
  const [a, b] = [g[0]?.at[0], g[g.length - 1]?.at[0]];
  return { ...(p ? { mac: ((w.cog[0] - p.macLe[0]) / p.mac) * 100 } : {}), ...(g.length > 1 && b > a ? { nose: ((b - w.cog[0]) / (b - a)) * 100 } : {}) };
}

export function judge(r: Report): Verdict {
  const c: { state: "ok" | "bad" | "warn"; text: string }[] = [];
  if (r.w.bad.length) c.push({ state: "bad", text: tr("neplatné nebo nezměřené díly: {0}", r.w.bad.join(", ")) });
  else c.push({ state: "ok", text: tr("platných a změřených dílů {0} z {0}", r.w.parts.length) });
  if (r.w.loose?.length) {
    const kinds = [...new Set(r.w.loose)];
    c.push({ state: "warn", text: tr("platnost tvaru jádro nekontrolovalo u {0} kusů s velmi mnoha plochami (různých dílů {1}): {2}", r.w.loose.length, kinds.length, `${kinds.slice(0, 4).join(", ")}${kinds.length > 4 ? " …" : ""}`) });
  }
  if (r.clash) {
    if (r.clash.real) c.push({ state: "bad", text: tr("průniků dílů: {0}", r.clash.real) });
    else if (r.clash.open) c.push({ state: "warn", text: tr("{0} dvojic dílů se nepodařilo porovnat", r.clash.open) });
    else c.push({ state: "ok", text: tr("díly do sebe nezasahují") });
  } else c.push({ state: "warn", text: tr("průniky dílů se nekontrolovaly") });
  const { nose } = balance(r.craft, r.w);
  if (nose !== undefined && nose < 0) c.push({ state: "bad", text: tr("těžiště je za hlavním podvozkem, letadlo by na zemi kleslo na záď") });
  else if (nose !== undefined && (nose < 3 || nose > 25)) c.push({ state: "warn", text: tr("příďový podvozek nese {0} % hmotnosti, obvykle je to 5 až 20 %", nf(nose, 1)) });
  return verdictOf(c);
}

export function airframeKv(r: Report): string {
  const { w } = r;
  const wing = r.craft?.surfs.find((s) => s.kind === "wing");
  const p = wing && planform(r.craft!, wing);
  const b = balance(r.craft, w);
  const dec = digits(w);
  return kv([
    ["parts", w.parts.length],
    ["invalid", w.bad.length],
    ["unchecked", w.loose?.length],
    ["clash", r.clash ? r.clash.real : undefined],
    ["mass", num(w.total, 1, "kg")],
    ["mass.model", num(w.model, 1, "kg")],
    ["mass.given", num(w.given, 1, "kg")],
    ["mass.solid", num(w.full, 1, "kg")],
    ["cog", vec(w.cog, 1)],
    ["cog.mac", num(b.mac, 1, "%")],
    ...(["Ixx", "Iyy", "Izz", "Pxy", "Pxz", "Pyz"] as const).map((k, i) => [k, num(w.I[i], dec, "kgm2")] as const),
    ["S", p && num(p.area / 1e6, 3, "m2")],
    ["b", p && num(p.span / 1000, 3, "m")],
    ["mac", p && num(p.mac / 1000, 4, "m")],
    ["nose.load", num(b.nose, 1, "%")],
    ["verdict", judge(r).state],
  ]);
}

export const WEIGHT_HEAD = () => [tr("Celek"), tr("Kusů"), tr("Z modelu"), tr("Zadáno"), tr("Kdyby byl plný"), tr("Podíl stěny")];
export const weightRows = (w: Weight): string[][] => w.rows.map((r) => [r.group, String(r.n), r.model ? tons(r.model) : "–", r.given ? tons(r.given) : "–", r.model && r.full !== null ? tons(r.full) : "–", r.model && r.full ? `${nf((100 * r.model) / r.full, 1)} %` : "–"]);

export const airframeLimits = (): string =>
  tr("Hmotnost „z modelu“ je objem skutečných dutých těles krát hustota. Stěna zastupuje potah i s výztuhami, žebry a nosníky, proto se zadává silnější než samotný plech; spoje, nátěr a vybavení v ní nejsou a zadávají se jako hmoty. Je to vývojový a výukový návrh, ne podklad k provozu nebo schválení letadla.");

/** motory vložené z podrobné sestavy zjednodušené nejsou */
const realEngines = (c: Craft | undefined): boolean => !!c && c.pods.some((p) => p.asm) && !c.pods.some((p) => p.engine > 0 && !p.asm);
export const outfitLimits = (c?: Craft): string =>
  realEngines(c)
    ? tr("Soustavy a kabina jsou zjednodušené tvary na svém místě. Hmotnost vedení, válců a skříní je odhad z rozměrů; průměry vedení a válců nejsou návrh. Nekreslí se vedení stojinou k motoru, závěsy motoru, krátké přívody k válcům, pohon klapek a zatahování podvozku. Tah a spotřeba v letu jsou z oběhu zadaného u motorů, ne z podrobné sestavy.")
    : tr("Motory, soustavy a kabina jsou zjednodušené tvary na svém místě. Hmotnost motoru je zadaná a na díly rozdělená odhadem, hmotnost vedení, válců a skříní je odhad z rozměrů; průměry vedení a válců nejsou návrh. Nekreslí se vedení stojinou k motoru, krátké přívody k válcům, pohon klapek a zatahování podvozku.");

export function airframeLines(r: Report): string[] {
  const { w } = r;
  const wing = r.craft?.surfs.find((s) => s.kind === "wing");
  const p = wing && planform(r.craft!, wing);
  const b = balance(r.craft, w);
  const out = [judge(r).text];
  if (p) out.push(tr("Křídlo: rozpětí {0}, plocha i přes trup {1} m², střední tětiva {2}, štíhlost {3}", m(p.span), nf(p.area / 1e6, 1), m(p.mac, 3), nf(p.ar, 2)));
  out.push(WEIGHT_HEAD().join(" | "), ...weightRows(w).map((x) => `  ${x.join(" | ")}`));
  out.push(tr("Celkem {0}: z modelu {1}, zadáno {2}", tons(w.total), tons(w.model), tons(w.given)));
  if (w.full && w.model) out.push(tr("Díly z modelu by plné vážily {0}; skutečná stěna je {1} % z toho", tons(w.full), nf((100 * w.model) / w.full, 1)));
  out.push(tr("Těžiště: x {0}, y {1}, z {2} mm od přídě a osy trupu", nf(w.cog[0]), nf(w.cog[1], 1), nf(w.cog[2])));
  if (b.mac !== undefined) out.push(tr("Těžiště leží v {0} % střední tětivy", nf(b.mac, 1)));
  out.push(tr("Momenty setrvačnosti k těžišti (x dozadu, y doprava, z nahoru): Ixx {0}, Iyy {1}, Izz {2} kg·m²; deviační Pxz {3} kg·m²", ...[w.I[0], w.I[1], w.I[2], w.I[4]].map((v) => nf(v, digits(w)))));
  if (b.nose !== undefined) out.push(tr("Na zemi nese příďový podvozek {0} % hmotnosti", nf(b.nose, 1)));
  out.push(...(r.notes ?? []));
  if (r.craft && (r.craft.systems || r.craft.engines || r.craft.cabin)) out.push(outfitLimits(r.craft));
  out.push(airframeLimits());
  return out;
}
