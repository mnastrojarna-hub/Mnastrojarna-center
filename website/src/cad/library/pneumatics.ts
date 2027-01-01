/** PN28-01 – pneumatické pohony a jejich připojení: válce ISO 15552, ISO 6432, ISO 21287, upevnění, konce pístnic, obecné pohony. Rozměry v pneu-tables.ts. */
import { tr } from "../i18n";
import { type CadDoc, type Feature, type Vec2 } from "../types";
import { has, nums, score } from "./parse-util";
import { THREADS, port, tapHole, tapPort } from "./pneu-ports";
import { ISO15552, ISO21287, ISO6432, ISO8139, ISO8140, MOUNT15552, hoseIn, major } from "./pneu-tables";
import type { Family, Values } from "./types";
import { box, chamferAll, cyl, fmt, hexPrism, num, part, str, tube } from "./util";

export { ISO15552, ISO6432 } from "./pneu-tables";
export const G = "Pneumatika a hydraulika" as const;

const MM = "#d6d9dd";
const size = (k: string) => tr("Průměr pístu") + k;
const PART = () => ({ key: "part", label: tr("Co nakreslit"), kind: "enum" as const, options: [{ v: "all", l: tr("celý válec") }, { v: "body", l: tr("jen těleso") }, { v: "rod", l: tr("jen pístnice") }], default: "all" });
const OUT = () => ({ key: "extended", label: tr("Vysunutá pístnice"), kind: "bool" as const, default: false });
const STROKE = (def: number, max: number) => ({ key: "stroke", label: tr("Zdvih"), kind: "number" as const, min: 1, max, step: 5, unit: "mm", default: def });

function parseCyl(q: string, bores: number[], words: string[]) {
  const kw = has(q, ...words);
  if (!kw) return null;
  const m = q.match(/(\d{1,3})\s?x\s?(\d{1,4})/);
  const n = nums(q).filter((x) => !/15552|6432|21287/.test(String(x)));
  const bore = m ? Number(m[1]) : n.find((x) => bores.includes(x));
  const named = q.match(/(?:zdvih|stroke|hub|z)\s?=?\s?(\d+)/)?.[1];
  const stroke = m ? Number(m[2]) : named ? Number(named) : n.find((x) => x !== bore && x >= 25);
  const values: Record<string, string | number | boolean> = {};
  if (bore && bores.includes(bore)) values.bore = String(bore);
  if (stroke) values.stroke = stroke;
  if (has(q, "vysunut", "extended", "ausgefahren")) values.extended = true;
  const missing = bore && !bores.includes(bore) ? `Ø${bore}` : undefined;
  return { values, score: score(kw, (values.bore ? 0.25 : 0) + (stroke ? 0.15 : 0)), ...(missing ? { missing } : {}) };
}
/** ostatní pneumatické díly, které mají ve větě také „válec“ nebo „pneumatický“ */
const OTHER = ["priruba", "patk", "vidlice", "oko", "hlavice", "snimac", "flange", "foot", "clevis", "sensor", "flansch", "fuss", "gabel", "auge", "mf1", "mf2", "ms1", "mp2", "mp4", "chapadl", "gripper", "greifer", "parallelgreifer", "winkelgreifer", "kyvn", "rotary", "schwenk", "bezpist", "rodless", "kolbenstangenlos", "s vedenim", "guided", "gefuhrt", "rozvadec", "rozvodic", "ventil", "valve"];
const square = (s: number): Vec2[] => [[-s, -s], [s, -s], [s, s], [-s, s]];

/** pístnice s pístem: píst od `z0` výšky `h`, osazení v `zs`, na konci závit */
function rodOf(bore: number, mm: number, z0: number, h: number, zs: number, thread: { d: number; l: number } | null, core: { th: string; l: number } | null, mode: "new" | "add"): Feature[] {
  return [
    cyl(tr("Píst"), bore - 0.4, h, z0, mode),
    cyl(tr("Pístnice"), mm, zs - z0, z0, "add"),
    ...(thread ? [cyl(tr("Závit pístnice"), thread.d, thread.l, zs, "add")] : []),
    ...(core ? tapHole(tr("Závit v pístnici"), core.th, [0, 0, zs], [0, 0, 1], core.l) : []),
  ];
}
/** přípojka kolmo k ose válce: navrtání pro závit s přípojkou na povrchu */
const side = (id: string, thread: string, y: number, z: number, depth: number): Feature[] => tapPort(id, thread, [0, y, z], [0, 1, 0], depth);

/** poloha řezu víko – píst – víko, aby se píst pohyboval o celý zdvih a mezi díly nebyl průnik */
type Body = { bore: number; cap: number; piston: number; length: number; stroke: number };
const chamber = (b: Body): Feature => cyl(tr("Válec"), b.bore, b.length + b.stroke - 2 * b.cap, b.cap, "cut");

type Cyl = { body: (stroke: number) => Feature[]; rod: (stroke: number, out: number, mode: "new" | "add") => Feature[]; ports: (stroke: number, out: number) => Feature[]; rodPorts: (stroke: number, out: number) => Feature[]; over: number; radius: number };
function family(c: { base: Omit<Family, "make" | "describe" | "slide">; of: (v: Values) => Cyl; title: (v: Values) => string; number: (v: Values) => string; material: string; color: string }): Family {
  const make = (v: Values): CadDoc => {
    const q = c.of(v);
    const stroke = num(v.stroke, 50);
    const out = v.extended ? stroke : 0;
    const what = str(v.part, "all");
    const f: Feature[] = what === "rod" ? [...q.rod(stroke, out, "new"), ...q.rodPorts(stroke, out)] : [...q.body(stroke), ...(what === "all" ? [...q.rod(stroke, out, "add"), ...q.rodPorts(stroke, out)] : []), ...q.ports(stroke, out)];
    const name = what === "rod" ? tr("{0} – pístnice", c.title(v)) : c.title(v);
    return part(name, what === "rod" ? "ocel" : c.material, f, c.number(v), what === "rod" ? "#b9c2cc" : c.color);
  };
  return {
    ...c.base,
    describe: (v) => `${c.title(v)}${v.part === "body" ? ` – ${tr("těleso")}` : v.part === "rod" ? ` – ${tr("pístnice")}` : ""}${v.extended ? ` ${tr("vysunutý")}` : ""}`,
    make,
    slide: (v) => {
      if (str(v.part, "all") !== "all") return null;
      const q = c.of(v);
      const s = num(v.stroke, 50);
      const body = make({ ...v, part: "body" });
      return { fixed: { ...body, name: c.title(v) }, moving: make({ ...v, part: "rod", extended: false }), radius: q.radius, min: q.over, max: q.over + s, out: v.extended ? s : 0 };
    },
  };
}

export const cylinderIso15552: Family = family({
  base: {
    id: "cyl15552",
    name: "Pneumatický válec ISO 15552 (profilový)",
    group: G,
    icon: "cylinder",
    standards: ["ISO 15552", "VDMA 24562", "DIN ISO 6431"],
    keywords: ["pneumaticky valec", "pneumaticky", "valec iso 15552", "15552", "vdma", "6431", "pneumatic cylinder", "pneumatikzylinder"],
    simple: "profil tělesa a vnitřek jsou zjednodušené, připojovací rozměry jsou podle normy",
    params: [
      { key: "bore", label: size(""), kind: "enum", options: Object.keys(ISO15552).map((k) => ({ v: k, l: `Ø${k}` })), default: "50" },
      STROKE(100, 2000), OUT(), PART(),
    ],
    sizes: { key: "bore", columns: [{ key: "TG", label: "TG" }, { key: "RT", label: "RT" }, { key: "L8", label: "L8" }, { key: "WH", label: "WH" }, { key: "MM", label: tr("pístnice") }, { key: "KK", label: "KK" }, { key: "EE", label: tr("přípoj") }], rows: Object.entries(ISO15552).map(([k, v]) => ({ bore: k, ...v })) },
    parse: (q) => (has(q, "6432", "mini", "kruhov", "kulat", "round", "rund", "21287", "kompakt", "compact", "hydraul", ...OTHER) ? null : parseCyl(q, Object.keys(ISO15552).map(Number), ["pneumat", "valec", "15552", "vdma", "6431", "cylinder", "zylinder"])),
  },
  title: (v) => tr("Válec ISO 15552 Ø{0}×{1}", str(v.bore, "50"), fmt(num(v.stroke, 100))),
  number: (v) => `ISO 15552 – Ø${str(v.bore, "50")}×${fmt(num(v.stroke, 100))}`,
  material: "hlinik",
  color: MM,
  of: (v) => {
    const bore = num(v.bore, 50);
    const c = ISO15552[bore] ?? ISO15552[50];
    const b = { bore, cap: 0.38 * c.L8, piston: 0.24 * c.L8, length: c.L8 };
    const join = `ISO 15552-${bore}`;
    return {
      radius: c.MM / 2,
      over: c.WH + c.A - c.VA,
      body: (s) => [
        box(tr("Těleso"), [c.E, c.E, c.L8 + s], [0, 0, (c.L8 + s) / 2], "new"),
        cyl(tr("Středicí nákružek vzadu"), c.B, c.VA, -c.VA, "add"),
        cyl(tr("Středicí nákružek vpředu"), c.B, c.VA, c.L8 + s, "add"),
        chamber({ ...b, stroke: s }),
        cyl(tr("Vedení pístnice"), c.MM, b.cap + c.VA + 2, c.L8 + s - b.cap - 1, "cut"),
        ...square(c.TG / 2).flatMap((xy, i) => [
          ...tapHole(tr("Závit {0} vzadu {1}", c.RT, i + 1), c.RT, [...xy, 0], [0, 0, -1], c.BG),
          ...tapHole(tr("Závit {0} vpředu {1}", c.RT, i + 1), c.RT, [...xy, c.L8 + s], [0, 0, 1], c.BG),
        ]),
        ...side("1", c.EE, c.E / 2, c.PL + THREADS[c.EE].major / 2, 0.16 * c.E),
        ...side("2", c.EE, c.E / 2, c.L8 + s - c.PL - THREADS[c.EE].major / 2, 0.16 * c.E),
      ],
      rod: (s, out, mode) => rodOf(bore, c.MM, b.cap + out, b.piston, c.L8 + s + c.WH + out, { d: major(c.KK), l: c.A }, null, mode),
      ports: (s) => [port(tr("vzadu"), join, "f", [0, 0, 0], [0, 0, -1]), port(tr("vpředu"), join, "f", [0, 0, c.L8 + s], [0, 0, 1])],
      rodPorts: (s, out) => [port(tr("pístnice"), c.KK, "m", [0, 0, c.L8 + s + c.WH + out], [0, 0, 1], undefined, c.A)],
    };
  },
});

export const cylinderIso21287: Family = family({
  base: {
    id: "cyl21287",
    name: "Kompaktní válec ISO 21287",
    group: G,
    icon: "cylinder",
    standards: ["ISO 21287"],
    keywords: ["kompaktni valec", "21287", "compact cylinder", "kompaktzylinder", "valec iso 21287"],
    simple: "připojovací rozměry jsou podle normy; NEOVĚŘENO: průměr pístnice a vnitřek (obvyklé hodnoty)",
    params: [
      { key: "bore", label: size(""), kind: "enum", options: Object.keys(ISO21287).map((k) => ({ v: k, l: `Ø${k}` })), default: "32" },
      STROKE(25, 500),
      { key: "male", label: tr("Vnější závit na pístnici"), kind: "bool", default: false },
      OUT(), PART(),
    ],
    sizes: { key: "bore", columns: [{ key: "TG", label: "TG" }, { key: "RT", label: "RT" }, { key: "ZA", label: "ZA" }, { key: "WH", label: "WH" }, { key: "KF", label: "KF" }, { key: "KK", label: "KK" }, { key: "EE", label: tr("přípoj") }], rows: Object.entries(ISO21287).map(([k, v]) => ({ bore: k, ...v })) },
    parse: (q) => {
      if (has(q, ...OTHER) || !has(q, "21287", "kompakt", "compact")) return null;
      const hit = parseCyl(q, Object.keys(ISO21287).map(Number), ["21287", "kompakt", "compact"]);
      return hit && has(q, "vnejsi", "male", "aussen", "außen") ? { ...hit, values: { ...hit.values, male: true } } : hit;
    },
  },
  title: (v) => `${tr("Válec ISO 21287 Ø{0}×{1}", str(v.bore, "32"), fmt(num(v.stroke, 25)))}${v.male ? ` ${tr("vnější závit")}` : ""}`,
  number: (v) => `ISO 21287 – Ø${str(v.bore, "32")}×${fmt(num(v.stroke, 25))}${v.male ? ` – ${ISO21287[num(v.bore, 32)]?.KK ?? ""}` : ""}`,
  material: "hlinik",
  color: MM,
  of: (v) => {
    const bore = num(v.bore, 32);
    const c = ISO21287[bore] ?? ISO21287[32];
    const male = !!v.male;
    const b = { bore, cap: 0.36 * c.ZA, piston: 0.28 * c.ZA, length: c.ZA };
    const join = bore >= 32 ? `ISO 15552-${bore}` : `ISO 21287-${bore}`;
    const pz = c.PL + THREADS[c.EE].major / 2;
    return {
      radius: c.MM / 2,
      over: c.WH + (male ? c.A : 0),
      body: (s) => [
        box(tr("Těleso"), [c.E, c.E, c.ZA + s], [0, 0, (c.ZA + s) / 2], "new"),
        chamber({ ...b, stroke: s }),
        cyl(tr("Vedení pístnice"), c.MM, b.cap + 2, c.ZA + s - b.cap - 1, "cut"),
        ...square(c.TG / 2).flatMap((xy, i) => [
          ...tapHole(tr("Závit {0} vzadu {1}", c.RT, i + 1), c.RT, [...xy, 0], [0, 0, -1], c.BG),
          ...tapHole(tr("Závit {0} vpředu {1}", c.RT, i + 1), c.RT, [...xy, c.ZA + s], [0, 0, 1], c.BG),
        ]),
        ...side("1", c.EE, c.E / 2, pz, 0.16 * c.E),
        ...side("2", c.EE, c.E / 2, c.ZA + s - pz, 0.16 * c.E),
      ],
      rod: (s, out, mode) => rodOf(bore, c.MM, b.cap + out, b.piston, c.ZA + s + c.WH + out, male ? { d: major(c.KK), l: c.A } : null, male ? null : { th: c.KF, l: c.AF }, mode),
      ports: (s) => [port(tr("vzadu"), join, "f", [0, 0, 0], [0, 0, -1]), port(tr("vpředu"), join, "f", [0, 0, c.ZA + s], [0, 0, 1])],
      rodPorts: (s, out) => [port(tr("pístnice"), male ? c.KK : c.KF, male ? "m" : "f", [0, 0, c.ZA + s + c.WH + out], [0, 0, 1], undefined, male ? c.A : c.AF)],
    };
  },
});

export const cylinderIso6432: Family = family({
  base: {
    id: "cyl6432",
    name: "Pneumatický miniválec ISO 6432 (kruhový)",
    group: G,
    icon: "cylinder",
    standards: ["ISO 6432", "CETOP RP 52 P"],
    keywords: ["minivalec", "kruhovy valec", "valec iso 6432", "6432", "mini cylinder", "round cylinder", "rundzylinder"],
    simple: "připojovací rozměry jsou podle normy; NEOVĚŘENO: trubka, délka závitu na krku a vnitřek (obvyklé hodnoty)",
    params: [
      { key: "bore", label: size(""), kind: "enum", options: Object.keys(ISO6432).map((k) => ({ v: k, l: `Ø${k}` })), default: "20" },
      STROKE(50, 500), OUT(), PART(),
    ],
    sizes: { key: "bore", columns: [{ key: "BE", label: "BE" }, { key: "XC", label: "XC" }, { key: "WF", label: "WF" }, { key: "CD", label: "CD" }, { key: "MM", label: tr("pístnice") }, { key: "KK", label: "KK" }, { key: "EE", label: tr("přípoj") }], rows: Object.entries(ISO6432).map(([k, v]) => ({ bore: k, ...v })) },
    parse: (q) => {
      if (has(q, ...OTHER) || !has(q, "6432", "mini", "kruhov", "kulat", "round", "rund")) return null;
      return parseCyl(q, Object.keys(ISO6432).map(Number), ["pneumat", "valec", "6432", "mini", "cylinder", "zylinder", "kruhov", "rund"]);
    },
  },
  title: (v) => tr("Miniválec ISO 6432 Ø{0}×{1}", str(v.bore, "20"), fmt(num(v.stroke, 50))),
  number: (v) => `ISO 6432 – Ø${str(v.bore, "20")}×${fmt(num(v.stroke, 50))}`,
  material: "nerez",
  color: "#b9c2cc",
  of: (v) => {
    const bore = num(v.bore, 20);
    const c = ISO6432[bore] ?? ISO6432[20];
    // počátek v čepu oka; čelo hlavy je XC − WF + zdvih nad ním
    const z0 = c.L;
    const len = c.XC - c.WF - z0;
    const neck = c.WF - Math.max(3, 0.25 * c.WF);
    const cap = z0 + 0.38 * len;
    const piston = 0.24 * len;
    const top = c.XC - c.WF;
    const pz = Math.max(THREADS[c.EE].major / 2 + 1.5, 0.16 * len);
    return {
      radius: c.MM / 2,
      over: c.WF - neck + c.A,
      body: (s) => [
        cyl(tr("Těleso"), c.OD, len + s, z0, "new"),
        box(tr("Oko"), [c.EW, 2 * c.L - 2, c.L + 1], [0, 0, (c.L + 1) / 2], "add"),
        cyl(tr("Zaoblení oka"), 2 * c.L - 2, c.EW, -c.EW / 2, "add", "X", [0, 0]),
        cyl(tr("Čep oka"), c.CD, c.EW + 4, -c.EW / 2 - 2, "cut", "X", [0, 0]),
        cyl(tr("Závit na krku {0}", c.BE), major(c.BE), neck, top + s, "add"),
        cyl(tr("Válec"), bore, top + s - 0.38 * len - cap, cap, "cut"),
        cyl(tr("Vedení pístnice"), c.MM, 0.38 * len + neck + 2, top + s - 0.38 * len - 1, "cut"),
        ...side("1", c.EE, c.OD / 2, z0 + pz, 0.3 * (c.OD - bore) + 2),
        ...side("2", c.EE, c.OD / 2, top + s - pz, 0.3 * (c.OD - bore) + 2),
      ],
      rod: (s, out, mode) => rodOf(bore, c.MM, cap + out, piston, c.XC + s + out, { d: major(c.KK), l: c.A }, null, mode),
      ports: (s) => [port(tr("oko"), `pin ${c.CD}`, "m", [0, 0, 0], [0, 0, -1]), port(tr("krk"), c.BE, "m", [0, 0, top + s], [0, 0, 1])],
      rodPorts: (s, out) => [port(tr("pístnice"), c.KK, "m", [0, 0, c.XC + s + out], [0, 0, 1], undefined, c.A)],
    };
  },
});

// ---------------- upevnění válců ----------------

const MOUNTS = { flange: () => tr("příruba MF1 / MF2"), foot: () => tr("patka MS1"), clevis: () => tr("vidlice MP2"), eye: () => tr("oko MP4") };
type MountKind = keyof typeof MOUNTS;
const mountTitle = (v: Values) => `${MOUNTS[(str(v.kind, "flange") as MountKind) in MOUNTS ? (str(v.kind, "flange") as MountKind) : "flange"]()} ${tr("pro válec Ø{0}", str(v.bore, "50"))}`;
export const cylinderMount: Family = {
  id: "cylMount",
  name: "Upevnění válce ISO 15552 (příruba, patka, vidlice, oko)",
  group: G,
  icon: "flange",
  standards: ["ISO 15552", "ISO 6099"],
  keywords: ["upevneni valce", "priruba valce", "patka valce", "vidlice valce", "oko valce", "cylinder mounting", "zylinderbefestigung", "mf1", "ms1", "mp2", "mp4"],
  simple: "NEOVĚŘENO: všechny rozměry upevnění jsou obvyklá řada, před výrobou je porovnejte s normou",
  params: [
    { key: "kind", label: tr("Druh"), kind: "enum", options: Object.entries(MOUNTS).map(([v, l]) => ({ v, l: l() })), default: "flange" },
    { key: "bore", label: tr("Průměr pístu"), kind: "enum", options: Object.keys(MOUNT15552).map((k) => ({ v: k, l: `Ø${k}` })), default: "50" },
  ],
  sizes: { key: "bore", columns: [{ key: "TF", label: "TF" }, { key: "FB", label: "FB" }, { key: "AH", label: "AH" }, { key: "TR", label: "TR" }, { key: "CB", label: "CB" }, { key: "CD", label: "CD" }, { key: "FL", label: "FL" }], rows: Object.entries(MOUNT15552).map(([k, v]) => ({ bore: k, ...v })) },
  parse: (q) => {
    const code = has(q, "mf1", "mf2", "ms1", "mp2", "mp4");
    if (!code && !(has(q, "valce", "valec", "cylinder", "zylinder") && has(q, "priruba", "patk", "vidlice", "oko", "upevneni", "flange", "foot", "clevis", "eye", "mounting", "flansch", "fuss", "gabel", "auge", "befestigung"))) return null;
    const kind: MountKind = has(q, "ms1", "patk", "foot", "fuss") ? "foot" : has(q, "mp2", "vidlice", "clevis", "gabel") ? "clevis" : has(q, "mp4", "oko", "eye", "auge") ? "eye" : "flange";
    const bore = nums(q).find((x) => MOUNT15552[x]);
    return { values: { kind, ...(bore ? { bore: String(bore) } : {}) }, score: score(1, 0.1 + (bore ? 0.25 : 0)) };
  },
  describe: mountTitle,
  make: (v) => {
    const bore = num(v.bore, 50);
    const m = MOUNT15552[bore] ?? MOUNT15552[50];
    const c = ISO15552[bore] ?? ISO15552[50];
    const kind = str(v.kind, "flange");
    const E = c.E;
    const join = `ISO 15552-${bore}`;
    const bolts = (h: number, z = -1) => square(c.TG / 2).map((xy, i) => cyl(tr("Díra pro šroub {0}", i + 1), major(c.RT) + 0.6, h + 2, z, "cut", "Z", xy));
    // dosedací plocha na válci je z = 0, osa Z míří do válce
    const on = port(tr("válec"), join, "m", [0, 0, 0], [0, 0, 1]);
    let f: Feature[];
    if (kind === "foot") {
      f = [
        box(tr("Stojina"), [E, m.AH + E / 2, m.AT], [0, (E / 2 - m.AH) / 2, -m.AT / 2], "new"),
        box(tr("Patka"), [E, m.AT, m.AU + m.AO], [0, -m.AH + m.AT / 2, -(m.AU + m.AO) / 2], "add"),
        ...bolts(m.AT, -m.AT - 1),
        cyl(tr("Otvor pro nákružek"), c.B + 0.5, m.AT + 2, -m.AT - 1, "cut"),
        ...[-1, 1].map((s) => cyl(tr("Díra v patce"), m.AB, m.AT + 2, -m.AH - 1, "cut", "Y", [(s * m.TR) / 2, -m.AU])),
        port(tr("základ"), "plane", "b", [0, -m.AH, -m.AU], [0, -1, 0], [1, 0, 0]),
      ];
    } else if (kind === "clevis" || kind === "eye") {
      const w = kind === "clevis" ? m.UB : m.EW;
      const r = m.CD;
      f = [
        box(tr("Deska"), [E, E, m.FL - r - 1], [0, 0, -(m.FL - r - 1) / 2], "new"),
        box(tr("Oko"), [Math.min(w, E), 2 * r, m.FL], [0, 0, -m.FL / 2], "add"),
        cyl(tr("Zaoblení oka"), 2 * r, Math.min(w, E), -Math.min(w, E) / 2, "add", "X", [0, -m.FL]),
        ...(kind === "clevis" ? [box(tr("Drážka"), [m.CB, E + 2, 2 * r + 2], [0, 0, -m.FL], "cut")] : []),
        cyl(tr("Čep"), m.CD, w + 4, -w / 2 - 2, "cut", "X", [0, -m.FL]),
        cyl(tr("Zahloubení pro nákružek"), c.B + 0.5, c.VA + 1.5, -c.VA - 0.5, "cut"),
        ...bolts(m.FL + r, -m.FL - r - 1),
        port(tr("čep"), `pin ${m.CD}`, kind === "clevis" ? "f" : "m", [0, 0, -m.FL], [0, 0, -1]),
      ];
    } else {
      f = [
        box(tr("Příruba"), [m.UF, E, m.MF], [0, 0, -m.MF / 2], "new"),
        cyl(tr("Otvor pro nákružek"), c.B + 0.5, m.MF + 2, -m.MF - 1, "cut"),
        ...bolts(m.MF, -m.MF - 1),
        ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => cyl(tr("Díra v přírubě"), m.FB, m.MF + 2, -m.MF - 1, "cut", "Z", [(a * m.TF) / 2, (b * m.R) / 2])),
        port(tr("základ"), "plane", "b", [0, 0, -m.MF], [0, 0, -1]),
      ];
    }
    return part(mountTitle(v), "ocel", [...f, on], `ISO 15552 – ${({ flange: "MF1", foot: "MS1", clevis: "MP2", eye: "MP4" } as Record<string, string>)[kind] ?? "MF1"} – ${bore}`, "#aab4bf");
  },
};

// ---------------- konce pístnic ----------------

const rodThread = (q: string, keys: string[]): string | undefined => {
  const m = q.match(/(?:^|[^a-z0-9])m\s?(\d{1,2})(?!\d)/);
  return m ? keys.find((k) => major(k) === Number(m[1])) : undefined;
};
/** závit, který řada nemá; jemné stoupání v dotazu rozhoduje podle průměru */
const lost = (q: string, t: string | undefined): { missing?: string } => {
  const m = /(?:^|[^a-z0-9])m\s?(\d{1,2})(?!\d)/.exec(q);
  return m ? { missing: t ? "" : `M${m[1]}` } : {};
};
export const rodClevis: Family = {
  id: "iso8140",
  name: "Vidlice na pístnici ISO 8140",
  group: G,
  icon: "fork",
  standards: ["ISO 8140"],
  keywords: ["vidlice pistnice", "vidlice na pistnici", "8140", "rod clevis", "gabelkopf"],
  params: [{ key: "thread", label: tr("Závit"), kind: "enum", options: Object.keys(ISO8140).map((k) => ({ v: k, l: k })), default: "M16×1,5" }],
  sizes: { key: "thread", columns: ["CK", "CE", "CL", "CM", "LE", "ER", "AV"].map((k) => ({ key: k, label: k })), rows: Object.entries(ISO8140).map(([k, v]) => ({ thread: k, ...v })) },
  parse: (q) => {
    if (has(q, "valce", "mp2") || !(has(q, "8140", "gabelkopf") || (has(q, "vidlice", "clevis") && has(q, "pistnic", "rod")))) return null;
    const t = rodThread(q, Object.keys(ISO8140));
    return { values: t ? { thread: t } : {}, ...lost(q, t), score: score(1, t ? 0.35 : 0.1) };
  },
  describe: (v) => `ISO 8140 – ${str(v.thread, "M16×1,5")}`,
  make: (v) => {
    const th = str(v.thread, "M16×1,5");
    const c = ISO8140[th] ?? ISO8140["M16×1,5"];
    const d = major(th);
    // čelo se závitem z = 0, čep v CE
    return part(tr("Vidlice ISO 8140 {0}", th), "ocel", [
      cyl(tr("Krk"), Math.min(c.CL, 1.7 * d), c.CE - c.LE, 0, "new"),
      box(tr("Vidlice"), [c.CL, c.CL, c.LE + 0.25 * c.CL + 0.8 * c.ER], [0, 0, c.CE - c.LE - 0.25 * c.CL + (c.LE + 0.25 * c.CL + 0.8 * c.ER) / 2], "add"),
      box(tr("Drážka"), [c.CM + 0.3, c.CL + 2, c.LE + c.ER + 2], [0, 0, c.CE - c.LE + (c.LE + c.ER + 2) / 2], "cut"),
      cyl(tr("Čep"), c.CK, c.CL + 4, -c.CL / 2 - 2, "cut", "X", [0, c.CE]),
      ...tapHole(tr("Závit {0}", th), th, [0, 0, 0], [0, 0, -1], c.AV),
      port(tr("závit"), th, "f", [0, 0, 0], [0, 0, -1], undefined, c.AV),
      port(tr("čep"), `pin ${c.CK}`, "f", [0, 0, c.CE], [0, 0, 1]),
    ], `ISO 8140 – ${th}`, "#aab4bf");
  },
};
export const rodEye: Family = {
  id: "iso8139",
  name: "Kloubová hlavice na pístnici ISO 8139",
  group: G,
  icon: "bearing",
  standards: ["ISO 8139"],
  keywords: ["kloubova hlavice pistnice", "hlavice na pistnici", "8139", "rod eye", "spherical rod end", "gelenkkopf"],
  params: [{ key: "thread", label: tr("Závit"), kind: "enum", options: Object.keys(ISO8139).map((k) => ({ v: k, l: k })), default: "M16×1,5" }],
  sizes: { key: "thread", columns: ["CN", "EN", "CH", "EF", "AV"].map((k) => ({ key: k, label: k })), rows: Object.entries(ISO8139).map(([k, v]) => ({ thread: k, ...v })) },
  parse: (q) => {
    if (!has(q, "8139", "gelenkkopf") && !(has(q, "kloub", "hlavice", "spherical", "rod eye") && has(q, "pistnic", "rod"))) return null;
    const t = rodThread(q, Object.keys(ISO8139));
    return { values: t ? { thread: t } : {}, ...lost(q, t), score: score(1, t ? 0.35 : 0.1) };
  },
  describe: (v) => `ISO 8139 – ${str(v.thread, "M16×1,5")}`,
  make: (v) => {
    const th = str(v.thread, "M16×1,5");
    const c = ISO8139[th] ?? ISO8139["M16×1,5"];
    const d = major(th);
    return part(tr("Kloubová hlavice ISO 8139 {0}", th), "ocel", [
      cyl(tr("Krk"), 1.6 * d, c.CH - c.LF / 2, 0, "new"),
      cyl(tr("Oko"), 2 * c.EF, 0.75 * c.EN, -0.375 * c.EN, "add", "X", [0, c.CH]),
      cyl(tr("Kroužek"), 1.45 * c.CN, c.EN, -c.EN / 2, "add", "X", [0, c.CH]),
      cyl(tr("Čep"), c.CN, c.EN + 4, -c.EN / 2 - 2, "cut", "X", [0, c.CH]),
      ...tapHole(tr("Závit {0}", th), th, [0, 0, 0], [0, 0, -1], Math.min(c.AV, c.CH - c.EF - 1)),
      port(tr("závit"), th, "f", [0, 0, 0], [0, 0, -1], undefined, Math.min(c.AV, c.CH - c.EF - 1)),
      port(tr("čep"), `pin ${c.CN}`, "m", [0, 0, c.CH], [0, 0, 1]),
    ], `ISO 8139 – ${th}`, "#aab4bf");
  },
};

// ---------------- obecné pohony (norma tvar neurčuje) ----------------

const ACTS = { guided: () => tr("válec s vedením"), rodless: () => tr("bezpístnicový válec"), rotary: () => tr("kyvný pohon"), parallel: () => tr("paralelní chapadlo"), angular: () => tr("úhlové chapadlo") };
type Act = keyof typeof ACTS;
const actKind = (v: Values): Act => ((str(v.kind, "guided") as Act) in ACTS ? (str(v.kind, "guided") as Act) : "guided");
const actTitle = (v: Values) => {
  const k = actKind(v);
  const n = fmt(num(v.stroke, 50));
  return `${ACTS[k]()} Ø${str(v.bore, "25")}${k === "rotary" || k === "angular" ? ` – ${n}°` : ` × ${n}`}`;
};
const actThread = (bore: number) => (bore <= 20 ? "M5" : bore <= 40 ? "G1/8" : "G1/4");
export const pneuActuator: Family = {
  id: "pneuAct",
  name: "Pneumatický pohon – obecný obrys (s vedením, bezpístnicový, kyvný, chapadlo)",
  group: G,
  icon: "cylinder",
  standards: ["obecný obrys"],
  keywords: ["valec s vedenim", "bezpistnicovy valec", "kyvny pohon", "rotacni pohon", "chapadlo", "guided cylinder", "rodless cylinder", "rotary actuator", "gripper", "greifer", "parallelgreifer", "winkelgreifer", "schwenkantrieb"],
  simple: "norma tvar neurčuje, všechny rozměry jsou jen obrys podle průměru pístu a zdvihu",
  params: [
    { key: "kind", label: tr("Druh"), kind: "enum", options: Object.entries(ACTS).map(([v, l]) => ({ v, l: l() })), default: "guided" },
    { key: "bore", label: tr("Průměr pístu"), kind: "enum", options: ["10", "12", "16", "20", "25", "32", "40", "50", "63"].map((k) => ({ v: k, l: `Ø${k}` })), default: "25" },
    { key: "stroke", label: tr("Zdvih nebo úhel"), kind: "number", min: 1, max: 3000, step: 5, default: 50, hint: tr("mm; u kyvného pohonu a úhlového chapadla stupně") },
    { key: "pos", label: tr("Poloha od 0 do 1"), kind: "number", min: 0, max: 1, step: 0.1, default: 0 },
  ],
  parse: (q) => {
    const kind: Act | null = has(q, "chapadl", "gripper", "greifer", "parallelgreifer", "winkelgreifer") ? (has(q, "uhlov", "angular", "winkel", "winkelgreifer") ? "angular" : "parallel") : has(q, "bezpistnic", "rodless", "kolbenstangenlos") ? "rodless" : has(q, "kyvny pohon", "rotacni pohon", "kyvny valec", "rotary actuator", "schwenk") ? "rotary" : has(q, "valec", "cylinder", "zylinder", "pneumat") && has(q, "vedenim", "guided", "gefuhrt") ? "guided" : null;
    if (!kind) return null;
    const m = q.match(/(\d{1,3})\s?x\s?(\d{1,4})/);
    const n = m ? [Number(m[1]), Number(m[2])] : nums(q);
    const bore = ["10", "12", "16", "20", "25", "32", "40", "50", "63"].find((k) => Number(k) === n[0]);
    return { values: { kind, ...(bore ? { bore } : {}), ...(n[1] ? { stroke: n[1] } : kind === "rotary" ? { stroke: 90 } : kind === "angular" ? { stroke: 30 } : {}) }, score: score(1, 0.1 + (bore ? 0.2 : 0) + (n[1] ? 0.1 : 0)) };
  },
  describe: actTitle,
  make: (v) => {
    const k = actKind(v);
    const D = num(v.bore, 25);
    const s = num(v.stroke, 50);
    const p = Math.min(1, Math.max(0, num(v.pos)));
    const th = actThread(D);
    const dep = Math.min(6, 0.2 * D);
    let f: Feature[];
    if (k === "guided") {
      const [W, H, L] = [2.8 * D, 1.5 * D, s + 1.6 * D + 20];
      const e = p * s;
      f = [
        box(tr("Těleso"), [W, H, L], [0, 0, L / 2], "new"),
        cyl(tr("Pístnice"), 0.4 * D, 6 + e, L, "add"),
        ...[-1, 1].map((q) => cyl(tr("Vodicí tyč"), 0.5 * D, 6 + e, L, "add", "Z", [q * 0.95 * D, 0])),
        box(tr("Čelní deska"), [W, H, 0.4 * D], [0, 0, L + 6 + e + 0.2 * D], "add"),
        ...side("1", th, H / 2, 0.6 * D, dep), ...side("2", th, H / 2, L - 0.6 * D, dep),
        port(tr("deska"), "plane", "b", [0, 0, L + 6 + e + 0.4 * D], [0, 0, 1]),
        port(tr("základ"), "plane", "b", [0, -H / 2, L / 2], [0, -1, 0], [1, 0, 0]),
      ];
    } else if (k === "rodless") {
      const [W, cap, car] = [1.9 * D, 1.2 * D, 3 * D];
      const L = s + car + 2 * cap;
      f = [
        box(tr("Profil"), [W, W, L], [0, 0, L / 2], "new"),
        box(tr("Vozík"), [1.1 * W, 0.5 * W, car], [0, 0.75 * W, cap + car / 2 + p * s], "add"),
        ...tapPort("1", th, [0, 0, 0], [0, 0, -1], 9), ...tapPort("2", th, [0, 0, L], [0, 0, 1], 9),
        port(tr("vozík"), "plane", "b", [0, W, cap + car / 2 + p * s], [0, 1, 0]),
        port(tr("základ"), "plane", "b", [0, -W / 2, L / 2], [0, -1, 0], [1, 0, 0]),
      ];
    } else if (k === "rotary") {
      const [W, H, L] = [2.4 * D, 1.6 * D, 3.2 * D + s / 9];
      f = [
        box(tr("Těleso"), [L, W, H], [0, 0, H / 2], "new"),
        cyl(tr("Hřídel"), 0.5 * D, D, H, "add"),
        cyl(tr("Příruba hřídele"), 1.1 * D, 0.2 * D, H, "add"),
        ...[-1, 1].flatMap((q, i) => tapPort(String(i + 1), th, [(q * L) / 3, W / 2, H / 2], [0, 1, 0], dep)),
        port(tr("hřídel"), "plane", "b", [0, 0, H + D], [0, 0, 1], [Math.cos((p * s * Math.PI) / 180), Math.sin((p * s * Math.PI) / 180), 0]),
        port(tr("základ"), "plane", "b", [0, 0, 0], [0, 0, -1]),
      ];
    } else {
      const [W, H, L] = [2.6 * D, 1.5 * D, 2.6 * D];
      const jaw: Feature[] = [-1, 1].flatMap((q) => {
        if (k === "parallel") return [box(tr("Čelist"), [0.5 * D, 0.8 * D, D], [q * (0.3 * D + (p * s) / 2), 0, L + 0.5 * D - 0.1], "add")];
        const a = (q * p * s * Math.PI) / 180;
        return [{ ...cyl(tr("Čelist"), 0.5 * D, 1.4 * D, 0, "add"), position: [q * 0.5 * D, 0, L - 0.2 * D], dirDef: { kind: "vector", v: [Math.sin(a), 0, Math.cos(a)] } } as Feature];
      });
      f = [
        box(tr("Těleso"), [k === "parallel" ? Math.max(W, D + s + 2) : W, H, L], [0, 0, L / 2], "new"),
        ...jaw,
        ...side("1", th, H / 2, 0.5 * D, dep), ...side("2", th, H / 2, 1.5 * D, dep),
        port(tr("úchop"), "plane", "b", [0, 0, L + D], [0, 0, 1]),
        port(tr("základ"), "plane", "b", [0, 0, 0], [0, 0, -1]),
      ];
    }
    return part(actTitle(v), "hlinik", f, actTitle(v), MM);
  },
};

export const cylinderSensor: Family = {
  id: "cylSensor",
  name: "Snímač polohy pístu do drážky",
  group: G,
  icon: "sensor",
  standards: ["obecný obrys"],
  keywords: ["snimac polohy pistu", "snimac valce", "jazyckovy snimac", "magneticky snimac", "cylinder sensor", "reed switch", "zylinderschalter"],
  simple: "drážku pro snímač norma neurčuje, tvar je jen obrys",
  params: [
    { key: "slot", label: tr("Drážka"), kind: "enum", options: [{ v: "T", l: tr("T, šířka 6,5 mm") }, { v: "C", l: tr("C, šířka 4 mm") }], default: "T" },
    { key: "volt", label: tr("Napětí"), kind: "enum", options: ["24 V DC", "230 V AC"].map((x) => ({ v: x, l: x })), default: "24 V DC" },
  ],
  parse: (q) => (has(q, "snimac", "sensor", "schalter", "reed") && has(q, "valec", "valce", "pist", "cylinder", "zylinder", "reed", "jazyckov") ? { values: /\bc\b/.test(q) ? { slot: "C" } : {}, score: score(1, 0.3) } : null),
  describe: (v) => `${tr("Snímač polohy pístu")} ${str(v.slot, "T")} – ${str(v.volt, "24 V DC")}`,
  make: (v) => {
    const t = str(v.slot, "T") === "T";
    const [w, h, l] = t ? [6.2, 5, 30] : [3.8, 3.8, 24];
    return part(`${tr("Snímač polohy pístu")} ${t ? "T" : "C"}`, "plast", [
      box(tr("Těleso"), [w, h, l], [0, 0, l / 2], "new"),
      cyl(tr("Kabel"), 2.8, 12, l, "add"),
      port(tr("drážka"), `slot ${t ? "T" : "C"}`, "m", [0, -h / 2, l / 2], [0, -1, 0], [0, 0, 1]),
    ], `${tr("Snímač polohy pístu")} ${t ? "T" : "C"} ${str(v.volt, "24 V DC")}`, "#3a3f45");
  },
};

const FIT_THREADS: Record<string, { od: number; s: number }> = { M5: { od: 5, s: 8 }, "G1/8": { od: 9.728, s: 12 }, "G1/4": { od: 13.157, s: 14 }, "G3/8": { od: 16.662, s: 17 }, "G1/2": { od: 20.955, s: 22 } };
export const pushInFitting: Family = {
  id: "pushfit",
  name: "Nástrčné šroubení přímé (push-in)",
  group: G,
  icon: "tube",
  standards: ["ISO 14743"],
  keywords: ["nastrcne sroubeni", "sroubeni", "nastrcna spojka", "push-in fitting", "push in", "fitting", "steckverschraubung"],
  simple: "závit a průměr hadice jsou skutečné, těleso je jen obrys; NEOVĚŘENO: hloubka zasunutí hadice",
  params: [
    { key: "tube", label: tr("Hadice Ø"), kind: "enum", options: [4, 6, 8, 10, 12].map((x) => ({ v: String(x), l: `Ø${x}` })), default: "8" },
    { key: "thread", label: tr("Závit"), kind: "enum", options: Object.keys(FIT_THREADS).map((k) => ({ v: k, l: k })), default: "G1/4" },
  ],
  parse: (q) => {
    const kw = has(q, "sroubeni", "nastrcn", "push-in", "push in", "fitting", "steckverschraubung");
    if (!kw || has(q, "koleno", "uhlov", "elbow", "winkel", "t-kus", "t kus", "t sroubeni", "tee", "skrtic", "zpetn")) return null;
    const t = (q.match(/\bg\s?(1\/8|1\/4|3\/8|1\/2)/) ?? [])[1];
    const m5 = /\bm5\b/.test(q);
    const tube = nums(q).find((x) => [4, 6, 8, 10, 12].includes(x));
    return { values: { ...(tube ? { tube: String(tube) } : {}), ...(t ? { thread: `G${t}` } : m5 ? { thread: "M5" } : {}) }, score: score(kw, (tube ? 0.2 : 0) + (t || m5 ? 0.2 : 0)) };
  },
  describe: (v) => `Šroubení Ø${v.tube} – ${v.thread}`,
  make: (v) => {
    const t = num(v.tube, 8);
    const th = FIT_THREADS[str(v.thread, "G1/4")] ?? FIT_THREADS["G1/4"];
    const bodyD = t + 6;
    return part(tr("Šroubení Ø{0} {1}", t, v.thread), "mosaz", [
      cyl(tr("Závit"), th.od, 8, 0, "new"),
      chamferAll(0.4),
      ...hexPrism(tr("Šestihran"), th.s, 5, 8, "add"),
      cyl(tr("Tělo"), bodyD, 10, 13, "add"),
      tube(tr("Uvolňovací kroužek"), t + 4, t + 0.2, 3, 23, "add"),
      cyl(tr("Kanál"), t * 0.65, 30, -1, "cut"),
      cyl(tr("Dutina pro hadici"), t + 0.2, hoseIn(t) + 1, 26 - hoseIn(t), "cut"),
      port(tr("závit"), str(v.thread, "G1/4"), "m", [0, 0, 8], [0, 0, -1]),
      port(tr("hadice"), `tube ${t}`, "f", [0, 0, 26], [0, 0, 1]),
    ], tr("Šroubení push-in Ø{0} – {1}", t, v.thread), "#c9a46a");
  },
};

export const PNEUMATICS: Family[] = [cylinderIso15552, cylinderIso6432, cylinderIso21287, cylinderMount, rodClevis, rodEye, pneuActuator, cylinderSensor, pushInFitting];
