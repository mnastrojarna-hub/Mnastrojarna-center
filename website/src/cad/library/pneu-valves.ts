/** PN28-02 – rozvodiče: na styčné ploše ISO 5599-1 / ISO 15407-1, do hadic a na pohon (NAMUR), lišty s více místy, cívky a konektory. */
import { tr } from "../i18n";
import { uid, type Feature, type Vec2 } from "../types";
import { has, score } from "./parse-util";
import { THREADS, port, tapHole, tapPort } from "./pneu-ports";
import { INTERFACES, major, type Interface } from "./pneu-tables";
import type { Family, Values } from "./types";
import { box, cyl, fmt, num, part, sketch, str, XY } from "./util";

const G = "Pneumatika a hydraulika" as const;
const GREY = "#c3cad2";
/** funkce rozvodiče a kolik má poloh se samostatným ovládáním na druhé straně */
const FUNCS: Record<string, { l: () => string; twin: boolean }> = {
  "3/2 NC": { l: () => tr("3/2, v klidu zavřený"), twin: false }, "3/2 NO": { l: () => tr("3/2, v klidu otevřený"), twin: false },
  "5/2": { l: () => tr("5/2, vrací se pružinou"), twin: false }, "5/2 bi": { l: () => tr("5/2, drží polohu (dvě ovládání)"), twin: true },
  "5/3 C": { l: () => tr("5/3, střed zavřený"), twin: true }, "5/3 E": { l: () => tr("5/3, střed odvětraný"), twin: true }, "5/3 P": { l: () => tr("5/3, střed pod tlakem"), twin: true },
};
const ACT = { sol: () => tr("elektromagnet"), air: () => tr("tlakem"), hand: () => tr("páka") };
type Act = keyof typeof ACT;
const VOLTS = ["24 V DC", "12 V DC", "24 V AC", "110 V AC", "230 V AC"];
const fn = (v: Values) => (FUNCS[str(v.fn)] ? str(v.fn) : "5/2");
const act = (v: Values): Act => (str(v.act, "sol") in ACT ? (str(v.act, "sol") as Act) : "sol");
/** údaje rozvodiče do označení a kusovníku: funkce, ovládání, napětí a příkon */
const data = (v: Values) => `${fn(v)} – ${act(v) === "sol" ? `${str(v.volt, "24 V DC")} ${fmt(num(v.power, 3))} W` : ACT[act(v)]()}`;
const common = (five: boolean) => [
  { key: "fn", label: tr("Funkce"), kind: "enum" as const, options: Object.entries(FUNCS).filter(([k]) => !five || k.startsWith("5")).map(([v, x]) => ({ v, l: x.l() })), default: "5/2" },
  { key: "act", label: tr("Ovládání"), kind: "enum" as const, options: Object.entries(ACT).map(([v, l]) => ({ v, l: l() })), default: "sol" },
  { key: "volt", label: tr("Napětí"), kind: "enum" as const, options: VOLTS.map((x) => ({ v: x, l: x })), default: "24 V DC" },
  { key: "power", label: tr("Příkon cívky"), kind: "number" as const, min: 0.1, max: 30, step: 0.5, unit: "W", default: 3, hint: tr("podle skutečné cívky") },
];
function wanted(q: string): Partial<Values> {
  const f = /\b5\s?\/\s?3\b/.test(q) ? (has(q, "odvetr", "exhaust", "entluft") ? "5/3 E" : has(q, "pod tlakem", "pressur", "beluft") ? "5/3 P" : "5/3 C") : /\b3\s?\/\s?2\b/.test(q) ? (has(q, "otevren", "open", "offen", "no") ? "3/2 NO" : "3/2 NC") : /\b5\s?\/\s?2\b/.test(q) ? (has(q, "dve", "bistab", "drzi") ? "5/2 bi" : "5/2") : undefined;
  const a: Act | undefined = has(q, "rucni", "pak", "manual", "hand", "lever") ? "hand" : has(q, "tlakem", "pneumaticky ovl", "air pilot") ? "air" : undefined;
  const u = q.match(/\b(12|24|110|230)\s?v\s?(ac|dc)?/);
  const volt = u ? VOLTS.find((x) => x.startsWith(`${u[1]} V`) && (!u[2] || x.toLowerCase().endsWith(u[2]))) : undefined;
  const w = q.match(/(\d+(?:\.\d+)?)\s?w\b/);
  return { ...(f ? { fn: f } : {}), ...(a ? { act: a } : {}), ...(volt ? { volt } : {}), ...(w ? { power: Number(w[1]) } : {}) };
}
const isValve = (q: string) => has(q, "rozvadec", "rozvodic", "ventil", "valve", "wegeventil") > 0;

/** ovládací hlavy na koncích tělesa délky L (osa X), průřez W × H, dolní hrana z0 */
function heads(v: Values, L: number, W: number, H: number, z0: number): Feature[] {
  const a = act(v);
  const zc = z0 + H / 2;
  const sides = FUNCS[fn(v)].twin ? [-1, 1] : [-1];
  const out: Feature[] = [];
  for (const s of [-1, 1]) {
    const x = (s * L) / 2;
    if (!sides.includes(s)) out.push(box(tr("Víčko s pružinou"), [0.25 * W, 0.9 * W, 0.8 * H], [x + s * 0.125 * W, 0, zc]));
    else if (a === "sol") out.push(box(tr("Cívka"), [1.3 * W, 0.85 * W, 0.9 * H], [x + s * 0.65 * W, 0, zc]), box(tr("Konektor"), [0.8 * W, 0.8 * W, 0.45 * H], [x + s * 0.65 * W, 0, z0 + 1.1 * H]));
    else if (a === "air") out.push(box(tr("Ovládací hlava"), [0.6 * W, 0.9 * W, 0.8 * H], [x + s * 0.3 * W, 0, zc]), ...tapPort(s < 0 ? "14" : "12", "M5", [x + s * 0.6 * W, 0, zc], [s, 0, 0], 5));
    else out.push(box(tr("Hlava páky"), [0.5 * W, 0.9 * W, 0.8 * H], [x + s * 0.25 * W, 0, zc]), cyl(tr("Páka"), 0.25 * W, 1.6 * H, z0 + 0.7 * H, "add", "Z", [x + s * 0.25 * W, 0]));
  }
  return out;
}
/** kanál styčné plochy: svislá drážka šířky a od y0 do y1 */
const slot = (name: string, x: number, y0: number, y1: number, a: number, z: number, depth: number): Feature[] => {
  const sk = sketch(tr("{0} – profil", name), XY(z), [{ id: uid(), type: "slot", cx: x, cy: (y0 + y1) / 2, length: y1 - y0 - a, width: a, angle: 90 }]);
  return [sk, { id: uid(), name, type: "extrude", sketchId: sk.id, distance: depth, symmetric: false, reverse: false, mode: "cut" }];
};
/** kanály 5-4-1-2-3 a ovládací 14, 12 podle normy */
function channels(c: Interface, z: number, depth: number, y = 0): Feature[] {
  const main = (["5", "4", "1", "2", "3"] as const).flatMap((n, i) => {
    const up = n === "4" || n === "2";
    return slot(tr("Kanál {0}", n), (i - 2) * c.B, y + (up ? c.lo - c.X : -c.lo), y + (up ? c.lo : c.X - c.lo), c.A, z, depth);
  });
  return [...main, ...[-1, 1].flatMap((s) => slot(tr("Kanál {0}", s < 0 ? 14 : 12), s * (2 * c.B + c.P), y - c.G2, y + c.G1 - c.G2, c.G, z, Math.min(depth, 2 * c.G)))];
}
const ifTitle = (k: string) => (k.startsWith("5599") ? tr("ISO 5599-1 velikost {0}", k.slice(5)) : tr("ISO 15407-1 velikost {0} mm", k.slice(6)));
const ifJoin = (k: string) => `ISO ${k}`;
const ifParam = () => ({ key: "size", label: tr("Styčná plocha"), kind: "enum" as const, options: Object.keys(INTERFACES).map((k) => ({ v: k, l: ifTitle(k) })), default: "5599-1" });
const ifRows = { key: "size", columns: [{ key: "A", label: "A" }, { key: "B", label: "B" }, { key: "W", label: "W" }, { key: "LT", label: "LT" }, { key: "T", label: "T" }, { key: "Y", label: "Y" }, { key: "area", label: tr("průřez mm²") }], rows: Object.entries(INTERFACES).map(([k, c]) => ({ size: k, A: c.A, B: c.B, W: c.W, LT: c.LT, T: c.T, Y: c.Y, area: c.area })) };
const ifOf = (q: string): string | undefined => {
  const a = q.match(/5599(?:-1)?(?:\s*(?:velikost|size|grosse|vel\.?))?\s*[- ]?\s*([123])\b(?!\d)/);
  if (a && !/5599-1$/.test(a[0])) return `5599-${a[1]}`;
  const b = q.match(/15407(?:-1)?\D*(18|26)\b/);
  return b ? `15407-${b[1]}` : /15407/.test(q) ? "15407-26" : undefined;
};
const isoScore = (q: string, extra: number) => score(1, 0.1 + (/5599|15407/.test(q) ? 0.25 : 0) + extra);
const VTITLE = (v: Values) => tr("Rozvodič {0} {1}", data(v), ifTitle(str(v.size, "5599-1")));

export const valveIso: Family = {
  id: "valveIso",
  name: "Rozvodič na základovou desku ISO 5599-1 / ISO 15407-1",
  group: G,
  icon: "pneu",
  standards: ["ISO 5599-1", "ISO 15407-1"],
  keywords: ["rozvadec iso", "rozvodic iso", "elektromagneticky ventil", "5599", "15407", "directional valve", "solenoid valve", "wegeventil"],
  simple: "styčná plocha je podle normy, těleso a cívka jsou jen obrys; příkon a napětí zadáváte vy; NEOVĚŘENO: výška ovládacích kanálů u ISO 5599-1 (odečtená z obrázku)",
  params: [ifParam(), ...common(true)],
  sizes: ifRows,
  parse: (q) => {
    if (!/5599|15407/.test(q) || has(q, "deska", "lista", "base", "manifold", "platte")) return null;
    const s = ifOf(q);
    return { values: { ...(s ? { size: s } : {}), ...wanted(q) }, score: isoScore(q, 0) };
  },
  describe: VTITLE,
  make: (v) => {
    const k = str(v.size, "5599-1");
    const c = INTERFACES[k] ?? INTERFACES["5599-1"];
    const H = 0.9 * c.W;
    const th = major(c.T);
    return part(VTITLE(v), "hlinik", [
      box(tr("Těleso"), [c.LT, c.W, H], [0, 0, H / 2], "new"),
      ...heads(v, c.LT, c.W, H, 0),
      ...channels(c, 0, 0.25 * H),
      ...c.bolt.flatMap(([x, y], i) => [cyl(tr("Díra pro šroub {0}", i + 1), th + 0.4, H + 2, -1, "cut", "Z", [x, y] as Vec2), cyl(tr("Zahloubení {0}", i + 1), 1.9 * th, 0.35 * H + 1, 0.65 * H, "cut", "Z", [x, y] as Vec2)]),
      port(tr("deska"), ifJoin(k), "m", [0, 0, 0], [0, 0, -1]),
    ], `${k.startsWith("5599") ? "ISO 5599-1" : "ISO 15407-1"} – ${k.split("-")[1]} – ${data(v)}`, GREY);
  },
};
const bTitle = (v: Values) => {
  const n = Math.max(1, Math.round(num(v.n, 1)));
  return n > 1 ? tr("Ventilová lišta {0}, {1} míst", ifTitle(str(v.size, "5599-1")), n) : tr("Základová deska {0}", ifTitle(str(v.size, "5599-1")));
};
export const subBase: Family = {
  id: "subBase",
  name: "Základová deska a ventilová lišta ISO 5599-1 / ISO 15407-1",
  group: G,
  icon: "pneu",
  standards: ["ISO 5599-1", "ISO 15407-1"],
  keywords: ["zakladova deska", "ventilova lista", "ventilovy terminal", "sub-base", "subbase", "manifold", "grundplatte", "ventilinsel"],
  simple: "styčná plocha a nejmenší rozteč míst jsou podle normy, těleso desky je jen obrys; NEOVĚŘENO: výška ovládacích kanálů u ISO 5599-1 (odečtená z obrázku)",
  params: [ifParam(), { key: "n", label: tr("Počet míst"), kind: "number", min: 1, max: 24, step: 1, default: 1 }],
  sizes: ifRows,
  parse: (q) => {
    if (!has(q, "zakladova deska", "ventilova lista", "ventilovy terminal", "sub-base", "subbase", "manifold", "grundplatte", "ventilinsel") && !(/5599|15407/.test(q) && has(q, "deska", "lista", "base", "platte"))) return null;
    const s = ifOf(q);
    const n = q.match(/(\d+)\s?(?:mist|stanic|station|ventil|platz|platze)/);
    return { values: { ...(s ? { size: s } : {}), ...(n ? { n: Number(n[1]) } : has(q, "lista", "terminal", "manifold", "insel") ? { n: 4 } : {}) }, score: isoScore(q, 0.05) };
  },
  describe: bTitle,
  make: (v) => {
    const k = str(v.size, "5599-1");
    const c = INTERFACES[k] ?? INTERFACES["5599-1"];
    const n = Math.min(24, Math.max(1, Math.round(num(v.n, 1))));
    const t = THREADS[c.G0];
    const H = Math.max(0.7 * c.W, 1.5 * t.major + 8);
    const W = (n - 1) * c.Y + Math.max(c.W, c.Y);
    const L = c.LT + 2.4 * t.major;
    const f: Feature[] = [box(tr("Deska"), [L, W, H], [0, 0, -H / 2], "new")];
    for (let i = 0; i < n; i++) {
      const y = (i - (n - 1) / 2) * c.Y;
      const id = n > 1 ? `/${i + 1}` : "";
      f.push(...channels(c, -0.25 * H, 0.25 * H + 1, y));
      for (const [x, by] of c.bolt) f.push(...tapHole(tr("Závit {0}", c.T), c.T, [x, y + by, 0], [0, 0, 1], 2 * major(c.T)));
      // výstupy 4 a 2 na čelech desky, přívod 1 a odvětrání 3, 5 zespodu u jednoho místa, u lišty společné na boku
      for (const [s, p] of [[-1, "4"], [1, "2"]] as const) f.push(...tapPort(p + id, c.G0, [(s * L) / 2, y, -0.62 * H], [s, 0, 0], 0.9 * t.major));
      f.push(port(n > 1 ? `${tr("místo")} ${i + 1}` : tr("rozvodič"), ifJoin(k), "f", [0, y, 0], [0, 0, 1]));
    }
    const pitch = Math.max(2 * c.B, 1.35 * t.major);
    for (const [x, p] of [[-1, "5"], [0, "1"], [1, "3"]] as const) f.push(...tapPort(p, c.G0, [x * pitch, -W / 2, -0.62 * H], [0, -1, 0], 0.9 * t.major));
    return part(bTitle(v), "hlinik", f, `${k.startsWith("5599") ? "ISO 5599-1" : "ISO 15407-1"} – ${k.split("-")[1]}${n > 1 ? ` – ${n}×` : ""} – ${c.G0}`, "#aab4bf");
  },
};

const lTitle = (v: Values) => tr("Rozvodič {0} {1}", data(v), str(v.thread, "G1/4"));
export const valveInline: Family = {
  id: "valveInline",
  name: "Rozvodič se závity v tělese",
  group: G,
  icon: "pneu",
  standards: ["obecný obrys", "ISO 11727"],
  keywords: ["rozvadec", "rozvodic", "pneumaticky ventil", "rucni ventil", "elektromagneticky ventil", "directional control valve", "wegeventil"],
  simple: "norma tvar neurčuje, všechny rozměry jsou jen obrys podle závitu; čísla přípojů podle ISO 11727",
  params: [{ key: "thread", label: tr("Závit"), kind: "enum", options: ["M5", "G1/8", "G1/4", "G3/8", "G1/2"].map((k) => ({ v: k, l: k })), default: "G1/4" }, ...common(false)],
  parse: (q) => {
    if (!isValve(q) || /5599|15407/.test(q) || has(q, "namur", "3845", "skrtic", "zpetn", "odvetravac", "uzavirac", "rychloodvetr", "pojistn", "nabehov", "kulov", "check", "throttle", "drossel", "ball", "relief", "shut", "soft")) return null;
    const t = q.match(/\bg\s?(1\/8|1\/4|3\/8|1\/2)/)?.[1];
    const w = wanted(q);
    if (!w.fn && !has(q, "rozvadec", "rozvodic", "wegeventil", "directional")) return null;
    return { values: { ...(t ? { thread: `G${t}` } : /\bm5\b/.test(q) ? { thread: "M5" } : {}), ...w }, score: score(1, 0.1 + (w.fn ? 0.15 : 0) + (t ? 0.1 : 0)) };
  },
  describe: lTitle,
  make: (v) => {
    const th = str(v.thread, "G1/4");
    const t = THREADS[th] ?? THREADS["G1/4"];
    const five = fn(v).startsWith("5");
    const p = 1.5 * t.major;
    const [W, H, L] = [1.6 * t.major + 4, 1.9 * t.major + 6, (five ? 3.4 : 2.4) * p];
    const f: Feature[] = [box(tr("Těleso"), [L, W, H], [0, 0, H / 2], "new"), ...heads(v, L, W, H, 0)];
    const d = 0.7 * t.major;
    const at = (id: string, x: number, s: number) => f.push(...tapPort(id, th, [x, 0, s < 0 ? 0 : H], [0, 0, s], d));
    if (five) { at("4", -p / 2, 1); at("2", p / 2, 1); at("5", -p, -1); at("1", 0, -1); at("3", p, -1); } else { at("2", 0, 1); at("1", -p / 2, -1); at("3", p / 2, -1); }
    return part(lTitle(v), "hlinik", f, lTitle(v), GREY);
  },
};
const nTitle = (v: Values) => tr("Rozvodič NAMUR {0} {1}", data(v), "G1/4");
export const valveNamur: Family = {
  id: "valveNamur",
  name: "Rozvodič na pohon armatury (připojení NAMUR)",
  group: G,
  icon: "pneu",
  standards: ["VDI/VDE 3845"],
  keywords: ["namur", "3845", "rozvadec namur", "ventil namur", "namur valve", "namurventil"],
  simple: "těleso je jen obrys; NEOVĚŘENO: rozteče 24 a 32 mm, porovnejte je s VDI/VDE 3845",
  params: common(false),
  parse: (q) => (has(q, "namur", "3845") ? { values: wanted(q), score: 0.9 } : null),
  describe: nTitle,
  make: (v) => {
    const [L, W, H] = [62, 30, 42];
    const f: Feature[] = [box(tr("Těleso"), [L, W, H], [0, 0, H / 2], "new"), ...heads(v, L, W, H, 0)];
    // plocha na pohon z = 0: výstupy 4 a 2 v rozteči 24 mm, šrouby M5 úhlopříčně v rozteči 32 mm
    for (const s of [-1, 1]) f.push(cyl(tr("Kanál {0}", s < 0 ? 4 : 2), 8, 0.4 * H, -1, "cut", "Z", [s * 12, 0]), cyl(tr("Díra pro šroub {0}", s < 0 ? 1 : 2), 5.4, H + 2, -1, "cut", "Z", [s * 12, s * 11]));
    for (const [id, x] of [["5", -18], ["1", 0], ["3", 18]] as const) f.push(...tapPort(id, "G1/4", [x, -W / 2, 0.62 * H], [0, -1, 0], 10));
    f.push(port(tr("pohon"), "NAMUR", "m", [0, 0, 0], [0, 0, -1]));
    return part(nTitle(v), "hlinik", f, nTitle(v), GREY);
  },
};
const COILS = { A: { s: 30, h: 42, c: 28 }, B: { s: 22, h: 30, c: 22 }, C: { s: 15, h: 24, c: 15.5 } } as const;
const cTitle = (v: Values) => tr("Cívka s konektorem {0} – {1} {2} W", tr("tvar {0}", str(v.form, "B")), str(v.volt, "24 V DC"), fmt(num(v.power, 3)));
export const valveCoil: Family = {
  id: "valveCoil",
  name: "Cívka elektromagnetického ventilu s konektorem",
  group: G,
  icon: "pneu",
  standards: ["EN 175301-803"],
  keywords: ["civka ventilu", "civka", "konektor ventilu", "solenoid coil", "valve connector", "magnetspule", "ventilstecker", "175301"],
  simple: "tvar konektoru A, B, C podle normy, rozměry cívky i konektoru jsou jen obrys",
  params: [
    { key: "form", label: tr("Konektor"), kind: "enum", options: Object.keys(COILS).map((k) => ({ v: k, l: tr("tvar {0}", k) })), default: "B" },
    { key: "bore", label: tr("Otvor cívky"), kind: "number", min: 4, max: 20, step: 0.5, unit: "mm", default: 9 },
    common(false)[2], common(false)[3],
  ],
  parse: (q) => {
    if (!(has(q, "civka", "coil", "magnetspule") || (has(q, "konektor", "connector", "stecker") && has(q, "ventil", "valve"))) || has(q, "pruzin", "spring")) return null;
    const fm = q.match(/\b(?:tvar|form|typ)\s?([abc])\b/)?.[1];
    const { volt, power } = wanted(q);
    return { values: { ...(fm ? { form: fm.toUpperCase() } : {}), ...(volt ? { volt } : {}), ...(power ? { power } : {}) }, score: score(1, 0.2) };
  },
  describe: cTitle,
  make: (v) => {
    const c = COILS[str(v.form, "B") as keyof typeof COILS] ?? COILS.B;
    const d = Math.min(num(v.bore, 9), 0.7 * c.s);
    return part(cTitle(v), "plast", [
      box(tr("Cívka"), [c.s, c.s, c.h], [0, 0, c.h / 2], "new"),
      box(tr("Konektor"), [c.c, 0.9 * c.c, 0.9 * c.c], [0, c.s / 2 + 0.45 * c.c - 0.5, 0.55 * c.h], "add"),
      cyl(tr("Otvor cívky"), d, c.h + 2, -1, "cut"),
      port(tr("trn"), `Ø${fmt(d)}`, "f", [0, 0, 0], [0, 0, -1]),
    ], cTitle(v), "#3a3f45");
  },
};
export const PNEU_VALVES: Family[] = [valveIso, subBase, valveInline, valveNamur, valveCoil];
