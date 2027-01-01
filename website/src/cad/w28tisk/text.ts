/** Vlna 28, 3T28-01 – výsledek přípravy tisku slovy: závěr, čísla, předpoklady a to, co program neví. Stejné v konzoli, CLI i okně. */
import { kv, num } from "../engine/kv";
import { cadLocale, tr } from "../i18n";
import { n3, verdictOf, type Verdict } from "../w28potrubi/text";
import { PrintInput, type PoseRow, type PrintOut } from "./job";
import { PrintError } from "./parse";
import type { Setup, Tech } from "./tech";

export type PrintReport = { kv: string; verdict: Verdict; lines: string[]; rows: string[][]; poses: { title: string; head: string[]; rows: string[][] }; facts: string[]; notes: string[] };
type Mark = { id: string; state: "ok" | "bad" | "warn"; text: string };
const loc = (v: number, d = 1): string => (Number(v.toFixed(d)) + 0).toLocaleString(cadLocale(), { maximumFractionDigits: d });
const mm = (v: number, d = 1): string => `${loc(v, d)} mm`;
const pct = (v: number): string => `${loc(100 * v, 0)} %`;
export const cm3 = (v: number): string => `${n3(v / 1000)} cm³`;
export function hm(s: number): string {
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim();
}
export const techText = (t: Tech): string => ({ fff: tr("struna"), resin: tr("pryskyřice"), powder: tr("prášek") })[t];
export function poseText(l: PoseRow["label"]): string {
  if ("own" in l) return tr("vlastní natočení");
  if ("model" in l) return tr("jak je nakreslený");
  return "axis" in l ? tr("osou {0} dolů", l.axis.replace("-", "−")) : tr("plochou F{0} dolů", l.face + 1);
}
export function inputText(e: PrintInput): PrintError {
  switch (e.code) {
    case "empty": return new PrintError(tr("díl nemá žádné těleso"));
    case "face": return new PrintError(tr("díl nemá plochu F{0}", e.n));
    case "curved": return new PrintError(tr("plocha F{0} není rovná, díl na ni položit nejde", e.n));
    case "room": return new PrintError(tr("díl se na podložku nevejde, soubor by byl k ničemu"), tr("zvětšete podložku, změňte polohu, nebo díl rozdělte"));
  }
}
const DEG = (a: readonly number[]): string => `X ${loc(a[0], 2)}°, Y ${loc(a[1], 2)}°, Z ${loc(a[2], 2)}°`;
function missing(r: PrintOut): string {
  const [w, d, h] = r.fit.over;
  return [w > 0.005 && tr("na šířku {0}", mm(w)), d > 0.005 && tr("na hloubku {0}", mm(d)), h > 0.005 && tr("na výšku {0}", mm(h))].filter(Boolean).join(", ");
}
export function marksOf(r: PrintOut): Mark[] {
  const out: Mark[] = [];
  const s = r.shape;
  const [w, d, h] = r.size;
  if (!r.fit.ok) out.push({ id: "fit", state: "bad", text: tr("nevejde se na podložku, chybí {0}", missing(r)) });
  else if (r.cmd.copies !== "max" && r.plate.room < r.cmd.copies) out.push({ id: "fit", state: "bad", text: tr("na podložku se vejde jen {0} z {1} kusů", r.plate.room, r.cmd.copies) });
  else out.push({ id: "fit", state: "ok", text: tr("vejde se na podložku ({0} × {1} × {2} mm)", loc(w), loc(d), loc(h)) });
  if (s.open) out.push({ id: "closed", state: "bad", text: tr("povrch není uzavřený ({0} volných hran, první u {1})", s.open, s.at!.map((v) => loc(v)).join(" / ")) });
  else if (s.volume <= 0) out.push({ id: "closed", state: "bad", text: tr("povrch je obrácený naruby") });
  else out.push({ id: "closed", state: "ok", text: tr("povrch je uzavřený") });
  if (!s.open && Number.isFinite(r.off) && Math.abs(r.off) > 0.01) out.push({ id: "volume", state: Math.abs(r.off) > 0.03 ? "bad" : "warn", text: tr("objem sítě se od tělesa liší o {0} %", loc(100 * r.off, 1)) });
  if (!Number.isFinite(r.off)) out.push({ id: "volume", state: "warn", text: tr("objem tělesa se nezměřil, síť není s čím porovnat") });
  if (!r.stable) out.push({ id: "stable", state: "warn", text: tr("malá opora na podložce ({0} cm² při výšce {1}) – přidejte lem nebo podpory", n3(r.layers.contact / 100), mm(r.height)) });
  const count = (k: "wall" | "hole") => r.small.filter((f) => f.k === k).length;
  if (count("wall")) out.push({ id: "wall", state: "warn", text: tr("tenké stěny: {0}", count("wall")) });
  if (count("hole")) out.push({ id: "hole", state: "warn", text: tr("malé díry: {0}", count("hole")) });
  if (r.cavities && r.cmd.tech !== "fff") out.push({ id: "cavity", state: "warn", text: r.cmd.tech === "resin" ? tr("uzavřená dutina – zůstane v ní pryskyřice, přidejte odtokovou díru") : tr("uzavřená dutina – zůstane v ní prášek, přidejte otvor na vysypání") });
  if (!s.open && r.layers.broken > 0.005) out.push({ id: "sliced", state: "warn", text: tr("tělesa se protínají nebo povrch nesedí, odhad podpor je nejistý") });
  return out;
}
const supported = (r: PrintOut): boolean => r.cmd.tech !== "powder";
function supportText(r: PrintOut): string {
  const l = r.layers;
  if (!supported(r)) return tr("nejsou potřeba, díl drží okolní prášek");
  if (!r.support) return l.bridged ? tr("nejsou potřeba; přemostí se {0} cm²", n3(l.bridged / 100)) : tr("nejsou potřeba");
  const part = l.onPart > 0.02 * r.support ? tr(", část stojí na dílu a nechá na něm stopy") : "";
  return tr("asi {0} prostoru pod {1} cm² převisů{2}", cm3(r.support), n3(l.held / 100), part);
}
export const assumptions = (t: Tech, s: Setup): string[] => {
  const bed = tr("podložka {0} mm, okraj {1}, mezera {2}", s.bed.map((v) => loc(v)).join(" × "), mm(s.edge), mm(s.gap));
  if (t === "fff") return [bed, tr("vrstva {0}, čára {1}, {2} obvody, výplň {3}", mm(s.layer, 3), mm(s.line, 2), loc(s.walls), pct(s.infill)), tr("bez podpory stěna od {0}° a most do {1}", loc(s.angle), mm(s.bridge)), tr("{0} mm/s, {1} s na vrstvu navíc, {2} g/cm³", loc(s.speed), loc(s.pause), loc(s.density, 2)), tr("podpory vyplněné z {0}", pct(s.dense))];
  if (t === "resin") return [bed, tr("vrstva {0}, {1} s na vrstvu", mm(s.layer, 3), loc(s.pause)), tr("bez podpory stěna od {0}°", loc(s.angle)), tr("{0} g/cm³, podpory vyplněné z {1}", loc(s.density, 2), pct(s.dense))];
  return [bed, tr("vrstva {0}, {1} s na vrstvu, {2} mm³ za sekundu", mm(s.layer, 3), loc(s.pause), loc(s.melt)), tr("{0} g/cm³", loc(s.density, 2))];
};
function unknown(r: PrintOut): string[] {
  const t = r.cmd.tech;
  const out = [tr("Čas a materiál jsou hrubý odhad, přesné číslo dá až kráječ s nastavením vaší tiskárny. Podpory program netvoří, jen říká, kde budou potřeba.")];
  if (t === "fff") out.push(tr("Kroucení rohů, přilnavost a pevnost napříč vrstvami se nepočítají; napříč vrstvami bývá díl slabší."));
  if (t === "resin") out.push(tr("Tah při odlepení vrstvy se nepočítá. Největší vrstva má {0} cm²; u velkých ploch díl nakloňte.", n3(r.layers.widest / 100)));
  if (t === "powder") out.push(tr("V čase není ohřev ani chladnutí komory, často trvají déle než samotný tisk."));
  if (r.lying && t !== "powder") out.push(tr("Díry naležato ({0}) vyjdou nahoře mírně propadlé; na lícování je vrtejte.", r.lying));
  if (r.solids > 1) out.push(tr("Díl má {0} samostatná tělesa, tisknou se najednou tak, jak k sobě leží.", r.solids));
  if (r.unsure.length) out.push(tr("Stěny a díry se nezkontrolovaly celé: {0}.", r.unsure.join("; ")));
  if (r.plate.room > 1 && r.cmd.copies !== 1) out.push(tr("Kusy jsou v řadách podle obdélníku kolem dílu; ruční skládání do sebe může ušetřit místo."));
  return out;
}
function growText(r: PrintOut): string {
  const a = loc(r.set.advise, 2);
  if (!(r.cmd.grow > 0)) return tr("Díry jsou přesně podle modelu; tištěné vycházejí menší, obvyklý přídavek je asi {0} mm na průměru. Ověřte ho zkušebním kusem.", a);
  const left = r.kept ? tr(" {0} děr zůstalo beze změny (neúplné nebo protnuté).", r.kept) : "";
  return tr("Průměr {0} děr je v souboru pro tisk větší o {1} mm, model se nezměnil.{2}", r.grown, loc(r.cmd.grow, 2), left);
}
export function reportPrint(r: PrintOut): PrintReport {
  const marks = marksOf(r);
  const verdict = verdictOf(marks as Parameters<typeof verdictOf>[0]);
  const many = r.at.length > 1;
  const s = r.shape;
  const rows: string[][] = [
    [tr("Poloha"), `${poseText(r.label)}${r.cmd.turn.k === "best" ? ` (${tr("nejlepší z {0}", r.tried)})` : ""}`],
    [tr("Natočení modelu"), DEG(r.angles)],
    [tr("Rozměr na podložce"), `${loc(r.size[0])} × ${loc(r.size[1])} × ${loc(r.size[2])} mm`],
    [tr("Kusů na podložce"), r.fit.ok ? tr("{0}, vejde se {1}", r.at.length, r.plate.room) : "0"],
    [tr("Podpory"), supportText(r)],
    [tr("Opora na podložce"), `${n3(r.layers.contact / 100)} cm²`],
    [tr("Materiál"), tr("asi {0} g, z toho podpory {1} g", n3(r.bill.mass), n3((r.bill.support * r.set.density) / 1000))],
    [tr("Čas tisku"), tr("asi {0} (od {1} do {2}), {3} vrstev", hm(r.bill.time), hm(r.bill.range[0]), hm(r.bill.range[1]), r.bill.count)],
    ...(many ? [[tr("Na jeden kus"), `${n3(r.bill.mass / r.at.length)} g, ${hm(r.bill.time / r.at.length)}`]] : []),
    [tr("Objem"), tr("síť {0}, těleso {1}", cm3(s.volume), r.exact ? cm3(r.exact) : "?")],
  ];
  const poses = {
    title: tr("Porovnání poloh"),
    head: [tr("Poloha"), tr("Výška"), tr("Podpory"), tr("Opora"), tr("Čas")],
    rows: r.rows.map((p) => [`${p.chosen ? "● " : ""}${poseText(p.label)}${p.fits ? "" : ` (${tr("nevejde se")})`}${p.stable ? "" : ` (${tr("vratká")})`}`, mm(p.height), cm3(p.support), `${n3(p.contact / 100)} cm²`, hm(p.time)]),
  };
  const facts = [...r.small.map((f) => f.text), ...(r.tips ? [tr("Ve vzduchu začíná {0} hrotů nebo hran, každý potřebuje podporu.", r.tips)] : []), growText(r)];
  const notes = [`${tr("Předpoklady")} (${techText(r.cmd.tech)}): ${assumptions(r.cmd.tech, r.set).join("; ")}.`, ...unknown(r)];
  const line = kv([
    ["tech", r.cmd.tech], ["bed", r.set.bed.join("x")], ["verdict", verdict.state], ["checks", marks.map((m) => `${m.id}:${m.state}`).join(",")],
    ["rotate", r.angles.join(",")], ["size", `${num(r.size[0], 3)}x${num(r.size[1], 3)}x${num(r.size[2], 3)}`], ["fits", r.fit.ok ? "yes" : "no"], ["copies", r.at.length], ["room", r.plate.room],
    ["closed", s.open ? "no" : "yes"], ["open.edges", s.open], ["triangles", s.triangles], ["v.mesh", num(s.volume / 1000, 4, "cm3")], ["v.body", num(r.exact ? r.exact / 1000 : undefined, 4, "cm3")],
    ["support", num(r.support / 1000, 3, "cm3")], ["support.onpart", num(r.layers.onPart / 1000, 3, "cm3")], ["overhang", num(r.layers.held / 100, 3, "cm2")], ["bridge", num(r.layers.bridged / 100, 3, "cm2")], ["tips", r.tips],
    ["contact", num(r.layers.contact / 100, 3, "cm2")], ["layer.max", num(r.layers.widest / 100, 3, "cm2")], ["layers", r.bill.count], ["mass", num(r.bill.mass, 2, "g")], ["time", num(r.bill.time / 60, 1, "min")],
    ["time.min", num(r.bill.range[0] / 60, 1, "min")], ["time.max", num(r.bill.range[1] / 60, 1, "min")],
    ["thin", r.small.filter((f) => f.k === "wall").length], ["small", r.small.filter((f) => f.k === "hole").length], ["holes.grown", r.grown], ["unsure", r.unsure.length],
  ]);
  return { kv: line, verdict, rows, poses, facts, notes, lines: [`${tr("3D tisk {0}", r.name)}: ${verdict.text}`, ...rows.map((x) => `${x[0]}: ${x[1]}`), `${poses.title}: ${poses.head.join(" | ")}`, ...poses.rows.map((x) => x.join(" | ")), ...facts, ...notes] };
}
