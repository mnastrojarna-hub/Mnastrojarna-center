/** Vlna 28, LT28-04 – výsledek obvodu jako čísla (`kv`), věty a závěr pro konzoli, CLI a okno. */
import { kv } from "../engine/kv";
import { tr } from "../i18n";
import { n3, verdictOf, type Verdict } from "../w28potrubi/text";
import { duration, eng } from "./fmt";
import { feeds, type Kind, type Net } from "./net";
import type { ElRow, LogicRow, NodeRow, PartRow, Result } from "./solve";
import { db } from "./sweep";

/** závěr: nevyhovující místa, jinak výhrady; pochybnost o výsledku je vždy výhrada */
export const judge = (r: Result): Verdict => verdictOf([...r.checks, ...r.doubts.map((text) => ({ state: "warn" as const, text: tr("výsledek je orientační – {0}", text) }))]);

export const kindName = (k: Kind): string =>
  ({ U: tr("zdroj napětí"), I: tr("zdroj proudu"), R: tr("odpor"), L: tr("cívka"), C: tr("kondenzátor"), Z: tr("spotřebič"), S: tr("spínač"), F: tr("jištění"), W: tr("vodič"), T: tr("transformátor"), M: tr("stejnosměrný motor"), A: tr("asynchronní motor"), D: tr("dioda"), Q: tr("bipolární tranzistor"), N: tr("MOSFET"), O: tr("zesilovač"), X: tr("číslicový blok") })[k];
/** šest platných číslic s tečkou a jednotkou pro strojový řádek */
const sg = (v: number, unit = ""): string => `${Number((Math.abs(v) < 1e-13 ? 0 : v).toPrecision(6)) + 0}${unit}`;
const ph = (d: number | undefined) => (d === undefined ? "" : `/${sg(Number(d.toFixed(3)))}deg`);

function bodeKv(r: Result): [string, string | undefined][] {
  const b = r.bode;
  if (!b) return [];
  return [["gain", sg(b.top.mag)], ["gain.db", sg(db(b.top.mag))], ["gain.f", sg(b.top.f, "Hz")], ["gain.phase", sg(b.top.ph, "deg")], ["f.low", b.low && sg(b.low, "Hz")], ["f.high", b.high && sg(b.high, "Hz")], ["f.unity", b.unity && sg(b.unity, "Hz")]].map(([k, v]) => [k as string, (v || undefined) as string | undefined]);
}
export function circuitKv(r: Result): string {
  const join = <T,>(a: readonly T[], f: (x: T) => string) => (a.length ? a.map(f).join(",") : undefined);
  const time = r.mode === "time";
  return kv([
    ["mode", r.mode],
    ["f", r.f && r.mode === "ac" ? sg(r.f, "Hz") : undefined],
    ["t.end", r.run ? sg(r.run.t[r.run.t.length - 1], "s") : undefined],
    ["u", join(r.nodes, (n) => `${n.name}:${sg(n.u, "V")}${ph(n.ph)}`)],
    ["u.max", time ? join(r.nodes, (n) => `${n.name}:${sg(Math.abs(n.max!) > Math.abs(n.min!) ? n.max! : n.min!, "V")}`) : undefined],
    ["u.rms", time ? join(r.nodes, (n) => `${n.name}:${sg(n.rms!, "V")}`) : undefined],
    ["i", join(r.els, (e) => `${e.name}:${sg(e.i, "A")}`)],
    ["i.max", time ? join(r.els, (e) => `${e.name}:${sg(e.max!, "A")}`) : undefined],
    ["i.rms", time ? join(r.els, (e) => `${e.name}:${sg(e.rms!, "A")}`) : undefined],
    ["p", join(r.els.filter((e) => e.k !== "T"), (e) => `${e.name}:${sg(e.p, "W")}`)],
    ["q", r.mode === "ac" ? join(r.els.filter((e) => e.k !== "T"), (e) => `${e.name}:${sg(e.q ?? 0, "var")}`) : undefined],
    [time ? "w.source" : "p.source", sg(r.balance.source, time ? "J" : "W")],
    [time ? "w.used" : "p.load", sg(r.balance.load, time ? "J" : "W")],
    ["balance.err", sg(r.balance.err * 100, "")],
    ["motor.rpm", join(r.motors, (m) => `${m.name}:${sg(m.rpm)}`)],
    ["motor.torque", join(r.motors, (m) => `${m.name}:${sg(m.torque, "Nm")}`)],
    ["motor.shaft", join(r.motors, (m) => `${m.name}:${sg(m.mech, "W")}`)],
    ["motor.start", join(r.motors.filter((m) => m.start !== undefined), (m) => `${m.name}:${sg(m.start!, "A")}`)],
    ["drop", r.drop && sg(r.drop.u, "V")],
    ["drop.pct", r.drop && sg(r.drop.pct)],
    ["fuse.trip", join(r.fuses, (f) => `${f.name}:${f.band.fast === Infinity ? "-" : `${sg(f.band.fast)}..${f.band.slow === Infinity ? "-" : sg(f.band.slow)}s`}`)],
    ["short.i", r.short && sg(r.short.i, "A")],
    ["short.trip", r.short && join(r.short.rows, (f) => `${f.fuse}:${f.band.slow === Infinity ? "-" : sg(f.band.slow, "s")}`)],
    ["u.dc", r.nodes.some((n) => n.dc !== undefined) ? join(r.nodes, (n) => `${n.name}:${sg(n.dc!, "V")}`) : undefined],
    ["i.dc", r.els.some((e) => e.dc !== undefined) ? join(r.els.filter((e) => e.dc !== undefined), (e) => `${e.name}:${sg(e.dc!, "A")}`) : undefined],
    ["part", join(r.parts, (p) => `${p.name}:${p.region}`)],
    ["part.p", join(r.parts.filter((p) => p.k !== "O"), (p) => `${p.name}:${sg(p.avg ?? p.p, "W")}`)],
    ["logic", join(r.logic, (l) => `${l.name}:${l.u !== undefined ? sg(l.u, "V") : l.n !== undefined ? l.n : l.outs.join("")}`)],
    ["state", r.states?.[r.states.length - 1]?.[1]],
    ...bodeKv(r),
    ["verdict", judge(r).state],
    ["reliable", r.doubts.length ? "no" : "yes"],
    ["checks", r.checks.map((c) => `${c.id}:${c.state}`).join(",")],
  ]);
}

const angle = (d: number | undefined) => (d === undefined ? "" : ` ∠ ${n3(Number(d.toFixed(2)))}°`);
/** tabulka uzlů a prvků – stejná v okně i ve výpisu */
export const nodeHead = (r: Result): string[] => (r.mode === "time" ? [tr("Uzel"), tr("Na konci"), tr("Nejmenší hodnota"), tr("Největší hodnota"), tr("Efektivní")] : r.ac?.bias ? [tr("Uzel"), tr("Stejnosměrně"), tr("Střídavě (ef.)")] : [tr("Uzel"), tr("Napětí U")]);
export const nodeCells = (r: Result, n: NodeRow): string[] => (r.mode === "time" ? [n.name, eng(n.u, "V"), eng(n.min!, "V"), eng(n.max!, "V"), eng(n.rms!, "V")] : [n.name, ...(r.ac?.bias ? [eng(n.dc!, "V")] : []), `${eng(n.u, "V")}${angle(n.ph)}`]);
export const elHead = (r: Result): string[] => (r.mode === "time" ? [tr("Prvek obvodu"), tr("Proud na konci"), tr("Špička"), tr("Efektivní"), tr("Energie")] : r.ac?.bias ? [tr("Prvek obvodu"), tr("Proud stejnosměrný"), tr("Střídavě U"), tr("Střídavě I"), tr("Výkon")] : r.mode === "ac" ? [tr("Prvek obvodu"), tr("Napětí U"), tr("Proud"), tr("Výkon"), "cos φ"] : [tr("Prvek obvodu"), tr("Napětí U"), tr("Proud"), tr("Výkon")]);
export function elCells(r: Result, e: ElRow): string[] {
  const src = feeds(e.k);
  // u zdroje se ukazuje, co dodává
  const s = src ? -1 : 1;
  const P = e.k === "T" ? "–" : `${eng(s * e.p, "W")}${src ? ` ${tr("dodává")}` : ""}`;
  if (r.mode === "time") return [e.name, eng(s * e.i, "A"), eng(s * e.max!, "A"), eng(e.rms!, "A"), e.k === "T" ? "–" : eng(s * (e.energy ?? 0), "J")];
  if (r.ac?.bias) return [e.name, eng(s * (e.dc ?? 0), "A"), eng(e.u, "V"), eng(e.i, "A"), P];
  const S = Math.hypot(e.p, e.q ?? 0);
  return [e.name, eng(e.u, "V"), eng(s * e.i * (r.mode === "ac" ? s : 1), "A"), P, ...(r.mode === "ac" ? [S < 1e-9 || e.k === "T" ? "–" : n3(Math.abs(e.p) / S)] : [])];
}
export function motorText(m: Result["motors"][number]): string {
  const base = m.stall ? tr("motor {0} stojí, bere {1}", m.name, eng(Math.abs(m.i), "A")) : tr("motor {0}: {1} ot/min, moment {2} N·m, na hřídeli {3}, účinnost {4} %", m.name, Math.round(m.rpm), n3(m.torque), eng(m.mech, "W"), n3(m.eta * 100));
  return base + (m.slip !== undefined && !m.stall ? `, ${tr("skluz {0} %", n3(m.slip * 100))}` : "") + (m.start !== undefined ? `, ${tr("záběrný proud {0}", eng(m.start, "A"))}` : "");
}
export const balanceText = (r: Result): string => {
  const e = r.run?.balance;
  return e
    ? tr("Bilance energie: zdroje dodaly {0}, teplo {1}, hřídel {2}, v zásobnících přibylo {3}; rozdíl {4} %", eng(e.source, "J"), eng(e.heat, "J"), eng(e.shaft, "J"), eng(e.stored, "J"), n3(Math.round(e.err * 1e5) / 1e3))
    : tr("Bilance výkonu: zdroje dodávají {0}, spotřebiče a vedení berou {1}", eng(r.balance.source, "W"), eng(r.balance.load, "W"));
};
export const circuitLimits = (r?: Result): string => [
  tr("Meze výpočtu: soustředěné prvky se stálými hodnotami, bez ohřevu odporů, sycení cívek, oblouku a rušení. Proti přesným řešením ověřeny odpory, cívky, kondenzátory, trojfázová zátěž, transformátor, úbytek a stejnosměrný motor (do 0,1 %); jištění a asynchronní motor jsou odhad z uvedených mezí."),
  ...(r?.parts.length || r?.logic.length || r?.bode || r?.states ? [tr("Elektronika ověřena proti přesným řešením a učebnicovým příkladům při 27 °C: dioda, Zenerova dioda, tranzistory, zesilovače, hradla, převodníky a regulátor PID. Skutečná součástka má velký rozptyl hodnot, jiné teploty a proudy blízko jejích mezí ber jako orientační.")] : []),
].join(" ");
/** stav součástky slovem */
export function regionName(p: Pick<PartRow, "k" | "region" | "cmp">): string {
  if (p.k === "O") return p.region === "high" ? tr("na horní mezi") : p.region === "low" ? tr("na dolní mezi") : p.cmp ? tr("překlápí se") : tr("zesiluje");
  if (p.region === "off") return tr("nevede");
  if (p.k === "D") return p.region === "zener" ? tr("drží Zenerovo napětí") : tr("vede proud");
  return p.region === "sat" ? tr("sepnutý (nasycený)") : p.region === "linear" ? tr("sepnutý (odporová oblast)") : tr("zesiluje (aktivní oblast)");
}
export function partText(p: PartRow): string {
  const loss = p.peak !== undefined ? tr("ztráta průměrně {0}, špička {1}", eng(p.avg!, "W"), eng(p.peak, "W")) : tr("ztráta {0}", eng(p.p, "W"));
  const at = p.peak !== undefined ? ` ${tr("na konci")}` : "";
  if (p.k === "O") return tr("{0} {1}: výstup {2}, rozdíl vstupů {3}", p.name + at, regionName(p), eng(p.u, "V"), eng(p.uc, "V"));
  if (p.k === "D") return `${p.name}${at} ${regionName(p)}: ${eng(p.u, "V")}, ${eng(p.i, "A")}, ${loss}`;
  return `${p.name}${at} ${regionName(p)}: ${p.k === "Q" ? "Uce" : "Uds"} ${eng(p.u, "V")}, ${p.k === "Q" ? "Ic" : "Id"} ${eng(p.i, "A")}, ${p.k === "Q" ? "Ube" : "Ugs"} ${eng(p.uc, "V")}${p.ib !== undefined ? `, Ib ${eng(p.ib, "A")}` : ""}, ${loss}`;
}
export function logicText(l: LogicRow): string {
  const ins = l.ins.length && l.fn !== "pid" && l.fn !== "ad" ? tr("vstupy {0}", l.ins.join(" ")) + ", " : "";
  const out = l.u !== undefined ? tr("výstup {0}", eng(l.u, "V")) : l.outs.length ? tr("výstupy {0}", l.outs.join(" ")) : "";
  const n = l.n !== undefined ? `${out ? ", " : ""}${l.fn === "ad" ? tr("kód {0}", l.n) : tr("stav čítače {0}", l.n)}` : "";
  return `${l.name} ${l.fn.toUpperCase()}: ${ins}${out}${n}${l.flips ? `, ${tr("změn výstupu {0}", l.flips)}` : ""}`;
}
/** přehled frekvenční charakteristiky: největší zesílení, mezní kmitočty */
export function bodeText(r: Result): string[] {
  const b = r.bode!;
  return [
    tr("Přenos {0} → {1}: největší zesílení {2} ({3} dB) při {4}, fáze {5}°", b.src, b.out, n3(b.top.mag), n3(Number(db(b.top.mag).toFixed(2))), eng(b.top.f, "Hz"), n3(Number(b.top.ph.toFixed(1)))),
    [b.low ? tr("dolní mezní kmitočet (−3 dB) {0}", eng(b.low, "Hz")) : "", b.high ? tr("horní mezní kmitočet (−3 dB) {0}", eng(b.high, "Hz")) : "", b.unity ? tr("zesílení 1 při {0}", eng(b.unity, "Hz")) : ""].filter(Boolean).join("; ") || tr("v zadaném rozsahu zesílení neklesne o 3 dB"),
  ];
}
/** stavy programu: kdy do kterého vstoupil */
export const statesText = (r: Result): string => {
  const s = r.states!;
  return tr("Program: {0}", s.slice(0, 12).map(([t, n]) => `${n} (${duration(t)})`).join(" → ")) + (s.length > 12 ? ` … ${tr("celkem {0} přechodů", s.length - 1)}` : "");
};
export const circuitWarning = (): string => tr("Je to výpočet, ne schválený návrh: zapojení, průřezy a ochrany musí zkontrolovat elektrikář s oprávněním.");

export const wireText = (w: Result["wires"][number]): string =>
  tr("vodič {0}: odpor {1}, úbytek {2}, teče {3}, ztráta {4}", w.name, eng(w.r, "Ω"), `${eng(w.u, "V")}${w.pct === undefined ? "" : ` (${n3(w.pct)} %)`}`, eng(w.i, "A"), eng(w.heat, "W"));

export function circuitLines(r: Result, net: Net): string[] {
  const out = [judge(r).text];
  const title = r.mode === "dc" ? tr("Obvod – stejnosměrný ustálený stav") : r.mode === "ac" ? tr("Obvod – střídavý ustálený stav {0} Hz, efektivní hodnoty", n3(r.f!)) : tr("Obvod – průběh do {0} ({1} kroků)", duration(r.run!.t[r.run!.t.length - 1]), r.run!.steps);
  out.push(`${title}; ${tr("zem = uzel {0}", r.ground)}`);
  const row = (head: string[], c: string[]) => `  ${c[0]}: ${c.slice(1).map((x, k) => `${head[k + 1]} ${x}`).join("; ")}`;
  const many = r.nodes.length + r.els.length > 60;
  out.push(`${tr("Napětí uzlů proti zemi")}:`, ...(many ? r.nodes.slice(0, 30) : r.nodes).map((n) => row(nodeHead(r), nodeCells(r, n))));
  out.push(`${tr("Prvky")}:`, ...(many ? r.els.slice(0, 30) : r.els).map((e) => row(elHead(r), elCells(r, e))));
  if (many) out.push(`  ${tr("… zbytek je ve strojovém řádku")}`);
  for (const p of r.parts) out.push(`  ${partText(p)}`);
  for (const l of r.logic) out.push(`  ${logicText(l)}`);
  if (r.bode) out.push(...bodeText(r));
  if (r.states) out.push(statesText(r));
  for (const m of r.motors) out.push(`  ${motorText(m)}`);
  for (const w of r.wires) out.push(`  ${wireText(w)}`);
  if (r.drop) out.push(tr("Úbytek ve vedení celkem {0} ({1} %), nejdál uzel {2}", eng(r.drop.u, "V"), n3(r.drop.pct), r.drop.node));
  out.push(balanceText(r));
  for (const n of r.notes) out.push(`  ℹ ${n}`);
  out.push(circuitLimits(r));
  if (net.els.some((e) => e.k === "F" || e.k === "W")) out.push(circuitWarning());
  return out;
}
