/** NM28: výpisy převodů a materiálové knihovny – stejné věty pro příkaz, agenta i okno. Každá hodnota nese zdroj a omezení. */
import { cadLocale, tr } from "../i18n";
import { gradeDensity } from "../mass-model";
import { mechOf } from "../w28pevnost/material";
import { convertHardness, hardnessApplies, hardnessRange, type HardnessScale } from "./hardness";
import { chemKnown, classLabel, ELEMENTS, propsOf, sinter, stdLabel, STDS, type Equivalent, type Hit, type Mat, type Prop, type PropKey, type Std } from "./library";
import { GOST_CLASSES, gradeOfRa, PROCESSES, raOfRz, RQ_SINE, ROUGHNESS_GRADES, rzOfRa, TRIANGLES, trianglesOfRa, umToUin, type Range } from "./roughness";
import { SOURCES, sourceTitles } from "./sources";

const n = (v: number, d = 3): string => v.toLocaleString(cadLocale(), { maximumFractionDigits: d, useGrouping: false });
/** dvě platné číslice – odečet z diagramu víc neunese */
const two = (v: number): string => n(Number(v.toPrecision(2)));
const src = (letters: string): string => tr("zdroj: {0}", sourceTitles(letters).join("; "));
/** zdroj do stručného protokolu (agent čte jen ten) */
const srcKv = (letters: string): string => { const t = sourceTitles(letters); return `src="${t.slice(0, 2).join("; ").replace(/"/g, "")}${t.length > 2 ? ` +${t.length - 2}` : ""}"`; };
export const noData = (what: string): string => tr("údaj nemám: {0}", what);

// ---- tvrdost ----
export const scaleLabel = (s: HardnessScale): string => (s === "Rm" ? "Rm [MPa]" : s);
export const HARD_SCALES: HardnessScale[] = ["HV", "HB", "HRC", "HRB", "HRA", "Rm"];
export type HardAnswer = { ok: boolean; values: Partial<Record<HardnessScale, number>>; lines: string[]; kv: string };
export function hardnessAnswer(scale: HardnessScale | "ShoreA" | "ShoreD", v: number, mat?: Mat, cls?: string): HardAnswer {
  const fail = (t: string): HardAnswer => ({ ok: false, values: {}, lines: [`✗ ${t}`], kv: "ok=no" });
  if (scale === "ShoreA" || scale === "ShoreD") return fail(tr("Shore se na Vickers, Brinell ani Rockwell nepřevádí: měří pružné zatlačení do plastu a pryže, převodní tabulka neexistuje. Porovnávejte Shore jen se Shore téže stupnice"));
  const c = cls ?? mat?.cls;
  if ((mat && mat.kind !== "metal") || !hardnessApplies(c)) return fail(tr("tabulka platí jen pro nelegované a nízkolegované oceli; pro „{0}“ převod nemám a neodhaduji ho", mat?.name ?? classLabel(c) ?? c ?? "?"));
  const r = convertHardness(scale, v);
  if (!r) return fail(tr("{0} {1} je mimo tabulku ({2} až {3}) a program ji neodhaduje", scaleLabel(scale), n(v), ...hardnessRange(scale)));
  const tool = mat?.std.WNr?.some((w) => /^1\.[23]/.test(w));
  return {
    ok: true,
    values: r,
    lines: [
      HARD_SCALES.flatMap((s) => (r[s] === undefined ? [] : [s === "Rm" ? tr("pevnost přibližně {0} MPa", r[s]!) : `${r[s]} ${s}`])).join(" = "),
      ...(r.HRC === undefined ? [tr("HRC tabulka v tomto místě nemá (stupnice začíná na 20 HRC)")] : []),
      ...(r.Rm === undefined ? [tr("pevnost tabulka v tomto místě nemá")] : []),
      tr("Platí pro nelegované a nízkolegované oceli, přesnost ±1 HRC. Převod nenahrazuje měření tou stupnicí, která je předepsaná."),
      ...(tool ? [tr("Pozor: {0} je nástrojová ocel, pro vysokolegované nástrojové oceli tabulka není – hodnoty ber jako orientační.", mat!.name)] : []),
      src("h1"),
    ],
    kv: ["ok=yes", ...HARD_SCALES.flatMap((s) => (r[s] === undefined ? [] : [`${s}=${r[s]}`])), `note="${tr("jen nelegované a nízkolegované oceli")}"`, srcKv("h1")].join(" "),
  };
}

// ---- drsnost ----
export const processLabel = (id: string): string =>
  ({ sandcast: tr("lití do písku"), hotroll: tr("válcování za tepla"), flame: tr("řezání plamenem"), forge: tr("kování"), saw: tr("řezání pilou"), plane: tr("hoblování"), moldcast: tr("lití do kokily"), investment: tr("přesné lití"), edm: tr("elektroerozivní obrábění"), mill: tr("frézování"), broach: tr("protahování"), ream: tr("vystružování"), diecast: tr("tlakové lití"), extrude: tr("protlačování"), coldroll: tr("válcování a tažení za studena"), laser: tr("řezání laserem"), turn: tr("soustružení"), bore: tr("vyvrtávání"), burnish: tr("válečkování"), tumble: tr("omílání"), grind: tr("broušení"), polish: tr("leštění"), hone: tr("honování"), lap: tr("lapování"), superfinish: tr("superfinišování") })[id] ?? id;
const ran = (r: Range, f: (v: number) => string = n): string => (r[0] === r[1] ? f(r[0]) : `${f(r[0])}–${f(r[1])}`);
export const tri = (k: number): string => "∇".repeat(k);
export type RoughIn = { k: "Ra" | "Rz" | "Rq"; v: number } | { k: "N"; n: number } | { k: "tri"; n: number } | { k: "gost"; n: number } | { k: "process"; id: string };
export type RoughAnswer = { ok: boolean; ra?: Range; rows: [string, string][]; lines: string[]; kv: string; processes: string[] };
export function roughnessAnswer(q: RoughIn): RoughAnswer {
  const fail = (t: string): RoughAnswer => ({ ok: false, rows: [], lines: [`✗ ${t}`], kv: "ok=no", processes: [] });
  const letters = new Set<string>();
  let ra: Range;
  let rz: Range | null = null;
  const note: string[] = [];
  const S = (k: string) => letters.add(k);
  if (q.k === "Ra") ra = [q.v, q.v];
  else if (q.k === "N") {
    const g = ROUGHNESS_GRADES.find((x) => x.n === q.n);
    if (!g) return fail(tr("třída N{0} neexistuje – řada je N1 až N12", q.n));
    ra = [g.ra, g.ra];
  } else if (q.k === "Rz") {
    const r = raOfRz(q.v);
    if (!r) return fail(tr("Rz {0} µm leží mimo diagram, rozsah Ra k němu nemám", n(q.v)));
    [ra, rz] = [r, [q.v, q.v]];
    S("r2");
  } else if (q.k === "Rq") {
    ra = [q.v / RQ_SINE, q.v / RQ_SINE];
    note.push(tr("RMS (Rq) je vždy větší nebo rovno Ra; poměr {0} platí jen pro sinusový profil, skutečný povrch se liší", n(RQ_SINE, 2)));
  } else if (q.k === "tri") {
    const t = TRIANGLES.find((x) => x.n === q.n);
    if (!t) return fail(tr("značky jsou jeden až čtyři trojúhelníky"));
    [ra, rz] = [t.ra, t.rz];
    S("r3");
  } else if (q.k === "gost") {
    const g = GOST_CLASSES.find((x) => x.n === q.n);
    if (!g) return fail(tr("GOST 2789 má třídy 1 až 14"));
    S("r4");
    if (g.by === "Rz") {
      const [a, b] = [raOfRz(g.r[0]), raOfRz(g.r[1])];
      if (!a || !b) return { ...fail(""), ok: true, rows: [["Rz", `${ran(g.r)} µm`]], lines: [`Rz ${ran(g.r)} µm`, noData(tr("Ra k této třídě (mimo diagram)")), src("r4")], kv: `ok=yes Rz=${g.r.join("..")}` };
      [ra, rz] = [[a[0], b[1]], g.r];
      S("r2");
    } else ra = g.r;
  } else {
    const { id } = q as Extract<RoughIn, { k: "process" }>;
    const p = PROCESSES.find((x) => x.id === id)!;
    ra = p.ra;
    S("r5");
  }
  if (!(ra[0] > 0)) return fail(tr("drsnost musí být kladné číslo"));
  const one = ra[0] === ra[1];
  const g = [gradeOfRa(ra[0]), gradeOfRa(ra[1])];
  const band = rz ?? (one ? rzOfRa(ra[0]) : null);
  const rows: [string, string][] = [[q.k === "Ra" ? "Ra" : tr("Ra (přepočet)"), `${q.k === "Ra" || q.k === "N" || q.k === "gost" || q.k === "tri" || q.k === "process" ? ran(ra) : ran(ra, two)} µm = ${ran(ra, (v) => n(Number(umToUin(v).toPrecision(3)), 2))} µin`]];
  if (g[1]) rows.push([tr("třída N (ISO 1302)"), one || q.k === "Rz" ? (one ? `N${g[1].n}${g[1].exact ? "" : ` (${tr("nejhrubší, která předpis ještě splní")})`}` : g[0] && g[0].n !== g[1].n ? `N${g[0].n}–N${g[1].n}` : `N${g[1].n}`) : g[0] && g[0].n !== g[1].n ? `N${g[0].n}–N${g[1].n}` : `N${g[1].n}`]);
  else note.push(noData(tr("třída N – řada končí u Ra 50 µm")));
  S("r1");
  if (q.k !== "Rz") {
    if (band) {
      rows.push([q.k === "tri" || q.k === "gost" ? "Rz" : tr("Rz (rozsah)"), `${ran(band, q.k === "tri" || q.k === "gost" ? n : two)} µm`]);
      if (q.k !== "tri" && q.k !== "gost") S("r2");
    } else if (one) note.push(noData(tr("rozsah Rz – Ra {0} µm je mimo diagram", n(ra[0]))));
  }
  const t = [trianglesOfRa(ra[0]), trianglesOfRa(ra[1])];
  if (q.k !== "tri" && t[1]) {
    rows.push([tr("dřívější značka"), t[0] && t[0] !== t[1] ? `${tri(t[0])} ${tr("až")} ${tri(t[1])}` : tri(t[1])]);
    S("r3");
  }
  const proc = q.k === "process" ? [] : PROCESSES.filter((p) => p.ra[0] <= ra[1] * 1.001 && p.ra[1] >= ra[0] * 0.999).map((p) => ({ ...p, easy: p.ra[1] <= ra[1] * 1.001 }));
  if (proc.length) S("r5");
  const names = proc.map((p) => processLabel(p.id));
  return {
    ok: true, ra, rows, processes: names,
    lines: [
      ...(q.k === "process" ? [tr("{0}: obvykle dosáhne", processLabel(q.id))] : []),
      ...rows.map(([a, b]) => `${a}: ${b}`),
      ...(names.length ? [tr("dosáhne: {0}", names.join(", "))] : []),
      ...note,
      ...(q.k === "Ra" || q.k === "Rz" || q.k === "N" || q.k === "Rq" ? [tr("Ra a Rz nemají pevný poměr: rozsah platí pro třískově obráběné plochy, na výkres pište veličinu, která se bude měřit.")] : []),
      ...(letters.has("r3") ? [tr("Trojúhelníky jsou podle JIS; ČSN a DIN 3141 měly vlastní řady, u starého výkresu ověřte normu.")] : []),
      src([...letters].join(" ")),
    ],
    kv: ["ok=yes", `Ra=${ra.map((v) => Number(v.toPrecision(3))).filter((v, i, a) => !i || v !== a[0]).join("..")}`, ...(g[1] ? [`N=${g[0] && g[0].n !== g[1].n ? `${g[0].n}..` : ""}${g[1].n}`] : []), ...(band ? [`Rz=${band.map((v) => Number(v.toPrecision(2))).filter((v, i, a) => !i || v !== a[0]).join("..")}`, `note="${tr("Rz jen jako rozsah")}"`] : []), srcKv([...letters].join(" "))].join(" "),
  };
}

// ---- pórovitost ----
export function sinterAnswer(solid: number, poro: number): { ok: boolean; lines: string[]; kv: string; dry?: number; oiled?: number } {
  const r = sinter(solid, poro);
  if (!r) return { ok: false, lines: [`✗ ${tr("pórovitost musí být 0 až 60 % a hustota kladná")}`], kv: "ok=no" };
  return { ok: true, ...r, lines: [tr("hustota nasucho {0} g/cm³, napuštěno olejem {1} g/cm³", n(r.dry, 2), n(r.oiled, 2)), tr("Výpočet z plné hustoty {0} g/cm³ a pórovitosti {1} %; olej 0,9 g/cm³ vyplní 90 % otevřených pórů (ISO 5755).", n(solid, 2), n(poro, 1)), src("i1")], kv: `ok=yes rho=${r.dry.toFixed(3)} rho.oil=${r.oiled.toFixed(3)}` };
}

// ---- materiály ----
export const groupLabel = (g: string): string =>
  ({ "konstrukční oceli": tr("konstrukční oceli"), "oceli uhlíkové": tr("oceli uhlíkové"), "oceli k cementování a k nitridování": tr("oceli k cementování a k nitridování"), "oceli k zušlechťování": tr("oceli k zušlechťování"), "oceli nástrojové": tr("oceli nástrojové"), "nerezy a žáruvzdorné oceli": tr("nerezy a žáruvzdorné oceli"), litiny: tr("litiny"), "hliník a jeho slitiny": tr("hliník a jeho slitiny"), mosazi: tr("mosazi"), bronzy: tr("bronzy"), titan: tr("titanové slitiny"), "niklové slitiny": tr("niklové slitiny"), "mědi": tr("mědi"), plasty: tr("plasty"), "spékaný bronz na samomazná ložiska": tr("spékaný bronz na samomazná ložiska"), "spékané železo na samomazná ložiska": tr("spékané železo na samomazná ložiska"), "spékané železné a ocelové díly": tr("spékané železné a ocelové díly"), "spékané ocelové díly kalené": tr("spékané ocelové díly kalené"), "slinuté karbidy": tr("slinuté karbidy"), "technická keramika": tr("technická keramika") })[g] ?? g;
export const GROUPS = ["konstrukční oceli", "oceli uhlíkové", "oceli k cementování a k nitridování", "oceli k zušlechťování", "oceli nástrojové", "nerezy a žáruvzdorné oceli", "litiny", "hliník a jeho slitiny", "mosazi", "bronzy", "mědi", "titan", "niklové slitiny", "plasty", "spékaný bronz na samomazná ložiska", "spékané železo na samomazná ložiska", "spékané železné a ocelové díly", "spékané ocelové díly kalené", "slinuté karbidy", "technická keramika"];
export const PROP_LABEL = (): Record<PropKey, [string, string]> => ({
  rho: [tr("hustota"), "g/cm³"], re: [tr("mez kluzu"), "MPa"], rm: [tr("pevnost v tahu"), "MPa"], a: [tr("tažnost"), "%"], E: [tr("modul pružnosti"), "MPa"], hb: [tr("tvrdost Brinell"), "HB"], hv: [tr("tvrdost Vickers"), "HV"], hra: [tr("tvrdost Rockwell A"), "HRA"], shoreD: [tr("tvrdost Shore D"), ""],
  water: [tr("nasákavost"), "%"], tmin: [tr("nejnižší teplota použití"), "°C"], tmax: [tr("nejvyšší teplota použití"), "°C"], tshort: [tr("krátce nejvýš"), "°C"], melt: [tr("teplota tavení"), "°C"], mu: [tr("tření po oceli za sucha"), ""],
  poro: [tr("otevřená pórovitost"), "%"], crush: [tr("pevnost v radiálním tlaku K"), "MPa"], bend: [tr("pevnost v ohybu"), "MPa"], press: [tr("pevnost v tlaku"), "MPa"], binder: [tr("podíl pojiva"), "%"],
});
export const stateLabel = (s: string): string =>
  ({ "+AR": tr("válcováno"), "+N": tr("normalizačně žíháno (+N)"), "+QT": tr("zušlechtěno (+QT)"), "+A": tr("žíháno"), "+AT": tr("rozpouštěcí žíhání"), "+M": tr("termomechanicky válcováno (+M)"), "+R": tr("tyč z polotovaru"), GC: tr("plynule lito"), EN: tr("podle označení EN"), H: tr("zakaleno a popuštěno"), AS: tr("po spékání") })[s] ?? s;
const flag = (p: Prop): string => (p.flag === "m" ? tr("zaručené minimum") : p.flag === "x" ? tr("nejvýš") : tr("typická hodnota"));
export const propValue = (p: Prop): string => `${p.atLeast || (p.flag === "m" && p.hi === undefined) ? "≥ " : p.flag === "x" ? "≤ " : ""}${n(p.lo)}${p.hi === undefined ? "" : `–${n(p.hi)}`}`;
export const thickness = (p: Prop): string => (p.from === undefined && p.to === undefined ? "" : p.to === undefined ? tr("tloušťka nad {0} mm", p.from!) : p.from === undefined ? tr("do {0} mm", p.to) : tr("{0}–{1} mm", n(p.from), n(p.to)));
/** hustota: u kovů hustota druhu z programu, jinak z listu výrobce nebo normy */
export function densityOf(m: Mat): number | undefined {
  const own = propsOf(m, "rho")[0];
  if (own) return own.hi === undefined ? own.lo : Number(((own.lo + own.hi) / 2).toFixed(3));
  return m.cls ? (gradeDensity(m.cls, m.std.WNr?.[0] ?? m.name) ?? undefined) : undefined;
}
const WELD: Record<string, () => string> = { g: () => tr("dobrá"), l: () => tr("omezená, doporučený předehřev"), d: () => tr("obtížná"), n: () => tr("ke svařování se nepoužívá") };
const CUT: Record<string, () => string> = { g: () => tr("dobrá ve stavu po žíhání"), m: () => tr("zhoršená i po žíhání") };
const MEDIUM: Record<string, () => string> = { o: () => tr("olej"), w: () => tr("voda"), a: () => tr("vzduch") };
export function heatRows(m: Mat): [string, string][] {
  const h = m.heat;
  if (!h) return [];
  const med = (s: string) => s.replace(/ ([owa]\b(?: [owa]\b)*)/g, (_, x: string) => ` °C (${x.split(" ").map((c) => MEDIUM[c]()).join(", ")})`);
  const out: [string, string][] = [];
  if (h.norm) out.push([tr("normalizační žíhání"), `${h.norm} °C`]);
  if (h.soft) out.push([tr("žíhání na měkko"), `${h.soft} °C${h.hb ? `, ${tr("nejvýš {0} HB", h.hb)}` : ""}`]);
  else if (h.hb) out.push([tr("žíháno na měkko"), tr("nejvýš {0} HB", h.hb)]);
  if (h.harden) out.push([tr("kalení"), `${med(h.harden)}${h.hrc ? `, ${tr("tvrdost {0} HRC", h.hrc)}` : ""}`]);
  else if (h.hrc) out.push([tr("po zakalení"), `${h.hrc} HRC`]);
  if (h.temper) out.push([tr("popouštění"), `${h.temper} °C`]);
  if (h.extra?.startsWith("c")) out.push([tr("cementování"), `${h.extra.slice(2)} °C`]);
  if (h.extra?.startsWith("n")) out.push([tr("nitridování"), h.extra.length > 2 ? `${h.extra.slice(2)} °C` : tr("ano")]);
  if (h.weld) out.push([tr("svařitelnost"), WELD[h.weld]()]);
  if (h.cut) out.push([tr("obrobitelnost"), CUT[h.cut]()]);
  return out;
}
/** s čím počítá pevnostní výpočet programu */
export function calcLine(m: Mat): string {
  if (m.kind !== "metal") return "";
  const g = mechOf({ material: m.cls, materialName: m.std.WNr?.[0] ?? m.name });
  return !g || (g.re === undefined && g.rm === undefined) ? tr("výpočet pevnosti: mez kluzu se zadá ručně (Re=, Rm=)") : tr("výpočet pevnosti počítá: {0}", [g.re === undefined ? "" : `Re ${g.re} MPa`, g.rm === undefined ? "" : `Rm ${g.rm} MPa`, `E ${Math.round(g.E / 1000)} GPa`].filter(Boolean).join(", "));
}
const ORDER: PropKey[] = ["re", "rm", "a", "hb"];
/** tabulka pevností po stavech a tloušťkách: [stav, tloušťka, Re, Rm, A, HB, platnost] */
export function strengthRows(m: Mat): string[][] {
  const key = (p: Prop) => `${p.state ?? ""}|${p.from ?? ""}|${p.to ?? ""}|${p.flag === "t" ? "t" : "m"}`;
  const keys = [...new Set(m.props.filter((p) => ORDER.includes(p.k)).map(key))];
  return keys.map((k) => {
    const ps = m.props.filter((p) => ORDER.includes(p.k) && key(p) === k);
    return [stateLabel(ps[0].state ?? ""), thickness(ps[0]), ...ORDER.map((o) => { const p = ps.find((x) => x.k === o); return p ? propValue(p) : "–"; }), flag(ps.find((p) => p.flag !== "x") ?? ps[0])];
  });
}
/** ostatní vlastnosti mimo tabulku pevností kovů */
export function otherRows(m: Mat): [string, string][] {
  const L = PROP_LABEL();
  const metal = m.kind === "metal";
  const rho = densityOf(m);
  return [
    ...(rho !== undefined && !propsOf(m, "rho").length ? [[L.rho[0], `${n(rho, 2)} g/cm³`] as [string, string]] : []),
    ...m.props.filter((p) => !(metal && ORDER.includes(p.k))).map((p): [string, string] => [L[p.k][0], `${propValue(p)}${L[p.k][1] ? ` ${L[p.k][1]}` : ""}${p.state && !metal ? ` (${stateLabel(p.state)}, ${flag(p)})` : ""}`]),
  ];
}
export const namesRows = (m: Mat): [string, string][] => STDS.flatMap((s) => (m.std[s]?.length ? [[stdLabel(s), m.std[s]!.join(", ")] as [string, string]] : []));
export const evidence = (m: Mat): string => (m.src.split(" ").length > 1 ? tr("zdroje označení: {0}", m.src.split(" ").length) : tr("jen jeden zdroj – před použitím ověřte"));
export const chemRows = (m: Mat): string[][] => m.chem.map((c) => [`${c.std}${c.grade ? ` ${c.grade}` : ""}`, ...ELEMENTS.map((e) => { const r = c.el[e]; return r ? (r[0] ? `${n(r[0])}–${n(r[1])}` : `≤ ${n(r[1])}`) : ""; })]);
const letters = (m: Mat): string => [m.src, ...m.props.map((p) => p.src), m.heat?.src ?? "", ...m.chem.map((c) => c.src)].join(" ");
export const sourcesOf = (m: Mat): { title: string; url: string }[] => [...new Set(letters(m).split(/\s+/).filter(Boolean))].map((k) => SOURCES[k]);

const pomNote = (): string => tr("POM-C × POM-H: homopolymer (POM-H) je o něco pevnější, tužší a tvrdší; kopolymer (POM-C) lépe snáší horkou vodu, louhy a trvalé teplo a má menší sklon k pórům uprostřed silných tyčí.");
/** poznámky k použití, které jsou ve zdroji */
export function usageNotes(m: Mat): string[] {
  if (/^POM-[CH]$/.test(m.name)) return [`${pomNote()} ${src("pa pt pw")}`];
  if (m.kind === "bearing") return [tr("Použití: samomazná pouzdra a ložiska. Olej vyplní nejméně 90 % otevřených pórů; hodnoty platí pro nasucho.")];
  if (m.kind === "pm") return [tr("Použití: konstrukční díly lisované a spékané z prášku. Pevnost roste s hustotou; H = zakaleno a popuštěno.")];
  if (m.kind === "plastic") return [tr("Typické hodnoty výrobců při 23 °C, ne zaručené; polyamidy vlhkostí měknou a mění rozměr.")];
  return [];
}
export function materialLines(m: Mat, o: { t?: number; state?: string } = {}): string[] {
  const s = strengthRows(m).length && m.kind === "metal" ? m.props.filter((p) => o.t === undefined || (o.t >= (p.from ?? 0) && o.t <= (p.to ?? Infinity))) : [];
  const rowsOf = s.length ? strengthRows({ ...m, props: s }) : [];
  return [
    `${m.name} – ${groupLabel(m.group)}`,
    ...namesRows(m).map(([a, b]) => `${a}: ${b}`),
    ...(m.kind === "metal" ? [evidence(m)] : m.names.length > 1 ? [tr("jiné názvy: {0}", m.names.filter((x) => x !== m.name).join(", "))] : []),
    ...rowsOf.map((r) => `${[r[0], r[1]].filter(Boolean).join(", ")}: ${[["Re", r[2], "MPa"], ["Rm", r[3], "MPa"], ["A", r[4], "%"], ["HB", r[5], ""]].filter((x) => x[1] !== "–").map((x) => `${x[0]} ${x[1]}${x[2] ? ` ${x[2]}` : ""}`).join(", ")} (${r[6]})`),
    ...(m.kind === "metal" && !rowsOf.length ? [noData(o.t !== undefined && m.props.length ? tr("pevnost pro tloušťku {0} mm", n(o.t)) : tr("pevnost podle stavu a tloušťky"))] : []),
    ...otherRows(m).map(([a, b]) => `${a}: ${b}`),
    ...heatRows(m).map(([a, b]) => `${a}: ${b}`),
    ...(m.chem.length ? [tr("složení [%]: {0}", m.chem.map((c) => `${c.std}${c.grade ? ` ${c.grade}` : ""}: ${ELEMENTS.flatMap((e) => { const r = c.el[e]; return r ? [`${e} ${r[0] ? `${n(r[0])}–${n(r[1])}` : `≤ ${n(r[1])}`}`] : []; }).join(", ")}`).join(" · "))] : []),
    ...(o.state ? [tr("Stav „{0}“ patří k objednávce, v knihovně se hledá značka bez něj.", o.state)] : []),
    ...(calcLine(m) ? [calcLine(m)] : []),
    ...usageNotes(m),
    src(letters(m)),
  ];
}
export const materialKv = (m: Mat, t?: number): string => {
  const at = (x: Prop) => t === undefined || (t >= (x.from ?? 0) && t <= (x.to ?? Infinity));
  const first = m.props.find((x) => (x.k === "re" || x.k === "rm") && x.flag !== "x" && at(x));
  // mez kluzu, pevnost i tažnost z téhož stavu a téže tloušťky
  const p = (k: PropKey) => m.props.find((x) => x.k === k && x.flag !== "x" && at(x) && (k === "E" || !first || (x.state === first.state && x.from === first.from)));
  const rho = densityOf(m);
  const where = first ? [first.state ? stateLabel(first.state) : "", thickness(first), flag(first)].filter(Boolean).join(", ") : "";
  return ["ok=yes", `id="${m.name}"`, ...(m.std.WNr ? [`wnr=${m.std.WNr[0]}`] : []), ...(rho === undefined ? [] : [`rho=${rho}`]), ...(["re", "rm", "a", "E"] as const).flatMap((k) => (p(k) ? [`${k}=${p(k)!.lo}`] : [])), ...(where ? [`note="${where}"`] : []), ...(m.heat ? [`heat="${heatRows(m).slice(0, 4).map(([a, b]) => `${a} ${b}`).join("; ")}"`] : []), srcKv(letters(m))].join(" ");
};
/** výběr a porovnání do stručného protokolu: názvy a nosné hodnoty */
export const hitsKv = (hits: readonly Hit[]): string => `ok=yes n=${hits.length} hits="${hits.slice(0, 8).map((h) => `${h.mat.name}${h.mat.std.WNr && h.mat.std.WNr[0] !== h.mat.name ? ` (${h.mat.std.WNr[0]})` : ""}`).join("; ")}${hits.length > 8 ? "; …" : ""}"`;
export const compareKv = (mats: readonly Mat[]): string => `ok=yes n=${mats.length} ${mats.map((m, i) => `${"abcdef"[i]}="${m.name}: ${brief(m).split(" · ").slice(1).join(", ")}"`).join(" ")} ${srcKv(mats.map(letters).join(" "))}`;

// ---- převod označení ----
export function equivalentLines(text: string, std: Std, list: readonly Equivalent[]): { ok: boolean; lines: string[]; kv: string } {
  const L = stdLabel(std);
  if (!list.length) return { ok: false, lines: [`✗ ${noData(tr("materiál „{0}“ v knihovně není", text))}`], kv: "ok=no" };
  const got = list.filter((e) => e.to.length);
  const lines = (got.length ? got : list).flatMap((e) => {
    const m = e.from.mat;
    const head = `${m.name}${m.std.WNr ? ` (${m.std.WNr[0]})` : ""}`;
    if (!e.to.length) return [`✗ ${head} → ${L}: ${noData(tr("odpovídající značku žádný zdroj neuvádí"))}`, ...(namesRows(m).length ? [tr("jiná označení: {0}", namesRows(m).map(([a, b]) => `${a} ${b}`).join("; "))] : [])];
    return [
      `${head} → ${L}: ${e.to.join(", ")} – ${tr("nejbližší odpovídající, ne totožné")}`,
      ...(e.chem.length ? [tr("rozdíl složení ({0} × EN/DIN): {1}", L, e.chem.join("; "))] : [chemKnown(m, std) ? tr("složení uhlíku a hlavních prvků je podle zdrojů shodné") : noData(tr("porovnání složení – zkontrolujte atest"))]),
      ...(e.to.length > 1 ? [tr("značek je víc, liší se jakostí nebo rozsahem složení: vyberte podle předepsané pevnosti")] : []),
      ...(e.shared.length ? [tr("{0} nerozlišuje tento materiál od: {1}", L, e.shared.join(", "))] : []),
      e.sources > 1 ? tr("zdroje označení ({0}): {1}", e.sources, sourceTitles(e.src).join("; ")) : tr("jen jeden zdroj: {0}", sourceTitles(e.src).join("; ")),
    ];
  });
  if (got.length && got.length < list.length) lines.push(tr("bez protějšku v {0}: {1}", L, list.filter((e) => !e.to.length).map((e) => e.from.mat.name).join(", ")));
  if (got.length) lines.push(tr("Zaručené hodnoty se mezi normami liší; před záměnou porovnejte mez kluzu, tloušťku, tepelné zpracování a atest."));
  return { ok: got.length > 0, lines, kv: got.length ? `ok=yes to="${[...new Set(got.flatMap((e) => e.to))].join(", ")}" std=${std} note="${tr("nejbližší odpovídající, ne totožné")}" ${srcKv(got.map((e) => e.src).join(" "))}` : `ok=no std=${std}` };
}

// ---- hledání a porovnání ----
export const brief = (m: Mat): string => {
  const g = (k: PropKey) => m.props.find((p) => p.k === k && p.flag !== "x");
  const re = g("re");
  const rm = g("rm");
  const rho = densityOf(m);
  return [groupLabel(m.group), re ? `Re ${propValue(re)} MPa` : "", rm ? `Rm ${propValue(rm)} MPa` : "", rho === undefined ? "" : `${n(rho, 2)} g/cm³`].filter(Boolean).join(" · ");
};
export const hitLine = (h: Hit): string => `${h.mat.name}${h.mat.std.WNr && h.mat.std.WNr[0] !== h.mat.name ? ` (${h.mat.std.WNr[0]})` : ""}${h.name && h.name !== h.mat.name && h.name !== h.mat.std.WNr?.[0] ? ` = ${h.std ? `${stdLabel(h.std)} ` : ""}${h.name}` : ""} – ${brief(h.mat)}`;
/** řádky porovnání vedle sebe: [vlastnost, hodnota A, hodnota B…] */
export function compareRows(mats: readonly Mat[]): string[][] {
  const L = PROP_LABEL();
  const keys = (Object.keys(L) as PropKey[]).filter((k) => mats.some((m) => m.props.some((p) => p.k === k) || (k === "rho" && densityOf(m) !== undefined)));
  const cell = (m: Mat, k: PropKey): string => {
    const ps = propsOf(m, k);
    if (!ps.length) return k === "rho" && densityOf(m) !== undefined ? n(densityOf(m)!, 2) : "–";
    const p = ps[0];
    const where = [p.state ? stateLabel(p.state) : "", thickness(p)].filter(Boolean).join(", ");
    return `${propValue(p)}${where ? ` (${where})` : ""}`;
  };
  const heat = [...new Set(mats.flatMap((m) => heatRows(m).map((r) => r[0])))];
  return [
    [tr("skupina"), ...mats.map((m) => groupLabel(m.group))],
    ...keys.map((k) => [`${L[k][0]}${L[k][1] ? ` [${L[k][1]}]` : ""}`, ...mats.map((m) => cell(m, k))]),
    ...heat.map((h) => [h, ...mats.map((m) => heatRows(m).find((r) => r[0] === h)?.[1] ?? "–")]),
  ];
}
export function compareLines(mats: readonly Mat[]): string[] {
  return [mats.map((m) => m.name).join(" × "), ...compareRows(mats).map((r) => `${r[0]}: ${r.slice(1).join(" | ")}`), ...(mats.some((m) => m.name === "POM-C") && mats.some((m) => m.name === "POM-H") ? [pomNote()] : []), tr("– = údaj nemám. Hodnoty platí pro uvedený stav a tloušťku; u plastů, karbidů a keramiky jsou typické, ne zaručené."), src(mats.map(letters).join(" "))];
}
