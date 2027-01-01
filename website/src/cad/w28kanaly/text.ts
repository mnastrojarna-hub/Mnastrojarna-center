/** Vlna 28, SI28-05 – výsledek proudění uvnitř dílu slovy: závěr, čísla s nejistotou, otvory, pochybnosti, meze a řádek pro stroj. */
import { fmtNum } from "../engine/protocol";
import { kv, num, vec } from "../engine/kv";
import { tr } from "../i18n";
import { PATM, soundOf, type Fluid } from "../w28potrubi/fluid";
import { lpm, verdictOf, watt, type Verdict } from "../w28potrubi/text";
import { n3, pascal } from "../w28tunel/text";
import { LAMINAR, type ChannelDoubt, type ChannelOut, type Port } from "./job";
import type { Opening } from "./openings";
import type { ChannelRunCmd } from "./parse";

/** nejmenší odchylka, se kterou počítat u turbulentního proudění */
export const ROUGH = 0.3;
/** co samo číslu nebere věrohodnost */
const SOFT = new Set<ChannelDoubt>(["reverse"]);
export const errOf = (r: ChannelOut): { du: number; ok: boolean } => {
  const ok = !r.doubts.some((d) => !SOFT.has(d));
  return { ok, du: ok ? r.err : Math.max(r.err, ROUGH) };
};
/** součinitel tlaku na stěně → přetlak [Pa] */
export const paIn = (cp: number, r: ChannelOut, rho: number): number => r.base + 0.5 * rho * r.speed ** 2 * cp;
const pm = (v: number) => `± ${n3(100 * v, 2)} %`;
export const atText = (p: readonly number[]): string => p.map((v) => n3(Math.abs(v) < 5e-3 ? 0 : v, 4)).join("; ");
export const openingText = (o: Opening): string => (o.round ? `⌀${n3(o.round, 4)} mm` : `${n3(o.area, 4)} mm²`);

export const doubtText = (d: ChannelDoubt, r: ChannelOut): string =>
  ({
    re: tr("Reynoldsovo číslo {0} je nad {1}, proudění je přechodové nebo turbulentní: vrstvu u stěny a drsnost síť nezachytí, ztráta může být i o desítky procent jinde", n3(r.re), LAMINAR),
    thin: tr("část kanálu je užší než oko sítě – zvolte jemnější síť (jemně)"),
    single: tr("jemnější síť se do času nebo paměti nevešla, nejistota z jemnosti se neurčila"),
    grid: tr("mezi hrubší a jemnější sítí se ztráta ještě znatelně mění – zvolte jemnější síť (jemně)"),
    unsettled: tr("proudění se do konce výpočtu neustálilo, průměr není spolehlivý"),
    time: tr("výpočet skončil na časovém stropu dřív, než se proudění ustálilo"),
    reverse: tr("jedním z výstupů tekutina přitéká dovnitř"),
  })[d];

export function channelWhy(r: ChannelOut): string {
  const who = r.who ?? 0;
  return `${tr("proudění")}: ${{
    leak: tr("tekutina z kanálu utíká ven otvorem, který neústí do rovinné plochy (do válce, drážky nebo přes hranu) – takový otvor zavřete, nebo mu udělejte rovnou plošku"),
    apart: tr("otvor {0} není s ostatními propojený, tekutina se k němu nedostane", who),
    slender: tr("kanál je na svou délku příliš úzký – síť by se nevešla do paměti; počítejte kratší kus, nebo použijte příkaz potrubí"),
    diverged: tr("výpočet se rozkmital a zastavil se – výsledek není; zkuste jinou jemnost (rychle, jemně)"),
    memory: tr("zařízení nedalo výpočtu dost paměti – zavřete jiná okna, nebo zvolte rychlý výpočet"),
    simd: tr("tento prohlížeč výpočet neumí spustit – použijte novější verzi"),
    slow: tr("proudění je příliš pomalé nebo husté (Reynoldsovo číslo pod 0,01) – zkontrolujte průtok a viskozitu"),
  }[r.why!]}`;
}

export function judge(r: ChannelOut, c: ChannelRunCmd, f: Fluid): Verdict {
  const { du, ok } = errOf(r);
  const q: { state: "ok" | "bad" | "warn"; text: string }[] = [];
  if (c.limit !== undefined) {
    const [lo, hi] = [r.loss * (1 - du), r.loss * (1 + du)];
    const a = [pascal(r.loss), pm(du), pascal(c.limit)] as const;
    if (ok && lo > c.limit) q.push({ state: "bad", text: tr("tlaková ztráta {0} ({1}) je nad dovolenými {2}", ...a) });
    else if (ok && hi <= c.limit) q.push({ state: "ok", text: tr("tlaková ztráta {0} ({1}) je do dovolených {2}", ...a) });
    else if (ok) q.push({ state: "warn", text: tr("tlaková ztráta {0} ({1}) je dovoleným {2} tak blízko, že to výpočet nerozhodne", ...a) });
    else q.push({ state: "warn", text: tr("orientační tlaková ztráta {0} je {1} dovolenými {2}, ale spolehnout se na ni nedá", a[0], r.loss > c.limit ? tr("nad") : tr("pod"), a[2]) });
  }
  if (f.pv !== undefined && PATM + r.pMin < f.pv) q.push({ state: "warn", text: tr("tlak v místě {0} by klesl pod tlak par, kapalina by začala vřít (kavitace) – s tím výpočet nepočítá", atText(r.pMinAt)) });
  else if (PATM + r.pMin < 0) q.push({ state: "warn", text: tr("tlak v místě {0} vychází pod vakuem – takový průtok kanálem při tomto tlaku neproteče", atText(r.pMinAt)) });
  if (f.R) {
    if (r.vMax > 0.3 * soundOf(f)) q.push({ state: "warn", text: tr("vzduch v nejužším místě letí {0} m/s, přes 0,3 rychlosti zvuku – stlačení výpočet nezahrnuje", n3(r.vMax)) });
    else if (r.loss > 0.1 * (PATM + Math.max(0, r.ports.find((_, i) => i >= c.inlets.length)?.p ?? 0))) q.push({ state: "warn", text: tr("ztráta je přes desetinu tlaku vzduchu, ten se cestou rozepne – výpočet s tím nepočítá") });
  }
  const no = r.doubts.filter((d) => !SOFT.has(d));
  if (no.length) q.push({ state: "warn", text: `${c.limit === undefined ? `${tr("výsledek je jen orientační")}: ` : ""}${no.map((d) => doubtText(d, r)).join("; ")}` });
  if (r.doubts.includes("reverse")) q.push({ state: "warn", text: doubtText("reverse", r) });
  return verdictOf(q);
}
export function channelKv(r: ChannelOut, ports: Port[], f: Fluid, v: Verdict): string {
  const { du, ok } = errOf(r);
  const last = r.runs[r.runs.length - 1];
  const per = (k: (i: number) => number, flow: boolean, d: number) => ports.flatMap((p, i) => ((p.flow !== undefined) === flow ? [`${p.opening.id}:${fmtNum(k(i), d)}`] : [])).join(",");
  return kv([
    ["fluid", f.name],
    ["T", num(f.t, 1, "C")],
    ["rho", num(f.rho, 4, "kg/m3")],
    ["mu", num(f.mu * 1000, 5, "mPa.s")],
    ["re", num(r.re, 2)],
    ["regime", r.re > LAMINAR ? "turbulent" : "laminar"],
    ["reliable", ok ? "yes" : "no"],
    ["doubts", r.doubts.join(",") || undefined],
    ["dp", num(r.loss, 3, "Pa")],
    ["dp.err", num(100 * du, 1, "%")],
    ["dp.static", num(r.drop, 3, "Pa")],
    ["power", num(r.power, 5, "W")],
    ["in.flow", per((i) => r.ports[i].q * 60_000, true, 4)],
    ["in.p", per((i) => r.ports[i].p, true, 2)],
    ["out.flow", per((i) => -r.ports[i].q * 60_000, false, 4)],
    ["out.p", per((i) => r.ports[i].p, false, 2)],
    ["flow.unit", "l/min"],
    ["p.unit", "Pa"],
    ["v.max", num(r.vMax, 4, "m/s")],
    ["v.max.at", vec(r.vAt, 2)],
    ["p.min", num(r.pMin, 2, "Pa")],
    ["p.min.at", vec(r.pMinAt, 2)],
    ["volume", num(r.volume, 1, "mm3")],
    ["dead", num(100 * r.dead, 1, "%")],
    ["grids", r.runs.map((g) => fmtNum(g.n, 1)).join(",")],
    ["grids.dp", r.runs.map((g) => fmtNum(g.loss, 2)).join(",")],
    ["cells", last?.cells],
    ["mem", num(r.bytes / 1e6, 0, "MB")],
    ["time", num(r.ms / 1000, 1, "s")],
    ["verdict", v.state],
  ]);
}
export const channelLimits = (): string => tr("Meze výpočtu: ustálené proudění nestlačitelné tekutiny, hladké pevné stěny, na vstup navazuje rovná trubka stejného průřezu. Drsnost, tlakové rázy, změna teploty a plyn rozpuštěný v kapalině se nepočítají. Pro návrh; nenahrazuje měření.");
/** tabulka výsledku: veličina, hodnota */
export function channelRows(r: ChannelOut, ports: Port[]): [string, string][] {
  const { du, ok } = errOf(r);
  const about = ok ? "" : `${tr("asi")} `;
  const regime = r.re > LAMINAR ? (r.re > 4000 ? tr("turbulentní") : tr("přechodové")) : tr("laminární");
  return [
    [tr("Tlaková ztráta"), `${about}${pascal(r.loss)} ${pm(du)}`],
    ...ports.flatMap((p, i): [string, string][] => {
      const q = r.ports[i];
      return [[`${p.flow !== undefined ? tr("Vstup") : tr("Výstup")} ${p.opening.id} (${openingText(p.opening)})`, `${lpm(p.flow !== undefined ? q.q : -q.q)}, ${n3(q.v)} m/s, ${tr("přetlak")} ${pascal(q.p)}`]];
    }),
    [tr("Nejvyšší rychlost"), `${n3(r.vMax)} m/s`],
    [tr("Nejnižší přetlak"), pascal(r.pMin)],
    ["Re", `${n3(r.re)} (${regime})`],
    [tr("Ztracený výkon"), r.power < 0.01 ? `${n3(r.power * 1000)} mW` : watt(r.power)],
    [tr("Objem tekutiny"), `${n3(r.volume / 1000)} cm³`],
  ];
}
export function channelNotes(r: ChannelOut, c: ChannelRunCmd, f: Fluid, all: Opening[], ports: Port[]): string[] {
  const out = [...f.notes];
  const outs = ports.flatMap((p, i) => (p.flow === undefined ? [{ id: p.opening.id, q: -r.ports[i].q }] : []));
  const sum = outs.reduce((a, o) => a + o.q, 0);
  if (outs.length > 1 && sum > 0) out.push(tr("rozdělení průtoku: {0}", outs.map((o) => `${tr("výstup")} ${o.id} ${Math.round((100 * o.q) / sum)} %`).join(", ")));
  out.push(tr("nejrychleji teče v bodě {0}, nejnižší tlak je v bodě {1}", atText(r.vAt), atText(r.pMinAt)));
  const plug = all.filter((o) => !ports.some((p) => p.opening.id === o.id));
  if (plug.length) out.push(tr("zazátkované otvory: {0}", plug.map((o) => o.id).join(", ")));
  if (!c.outlets.length) out.push(tr("výstup nezadán, bere se jediný zbylý otvor {0} bez protitlaku", outs[0].id));
  if (r.dead > 0.15) out.push(tr("v {0} % objemu tekutina skoro stojí – tam se drží vzduch a nečistoty", Math.round(100 * r.dead)));
  if (r.runs.length > 1) out.push(tr("ztráta: hrubší síť {0}, jemnější {1} ({2} a {3} ok na nejužší otvor)", pascal(r.runs[0].loss), pascal(r.runs[1].loss), n3(r.runs[0].n, 2), n3(r.runs[1].n, 2)));
  return out;
}
export function channelLines(r: ChannelOut, c: ChannelRunCmd, f: Fluid, v: Verdict, name: string, all: Opening[], ports: Port[]): string[] {
  const out = [v.text, tr("Proudění v dílu „{0}“: {1} {2} °C", name, f.name, n3(f.t, 4))];
  for (const [a, b] of channelRows(r, ports)) out.push(`  ${a}: ${b}`);
  for (const t of channelNotes(r, c, f, all, ports)) out.push(`  ℹ ${t}`);
  out.push(channelLimits());
  return out;
}
/** seznam otvorů: řádky pro lidi a pro stroj */
export function listLines(all: Opening[]): string[] {
  if (!all.length) return [tr("proudění: díl nemá otvor v rovinné ploše, kterým by tekutina mohla téct")];
  return [tr("Otvory dílu ({0}):", all.length), ...all.map((o) => `  ${o.id}: ${openingText(o)}, ${tr("plocha")} F${o.face}${o.edges.length ? `, ${tr("hrana")} ${o.edges.map((e) => `E${e}`).join("+")}` : ""}, ${tr("střed")} ${atText(o.at)}`)];
}
export const listKv = (all: Opening[]): string =>
  kv([["openings", all.length], ...all.flatMap((o): [string, string][] => [[`o${o.id}`, `F${o.face}/${o.edges.map((e) => `E${e}`).join("+") || "-"}/${o.round ? `d${fmtNum(o.round, 3)}` : `a${fmtNum(o.area, 2)}`}`], [`o${o.id}.at`, vec(o.at, 3) ?? ""]])]);
