/**
 * Strukturované zadání dílu a sestavy (vlna 28, AG28-01) → textové příkazy MCADu. Agent, který návod nečetl, vyplní jen
 * rozměry (mm) podle schématu nástroje; všechny příkazy skládá tento soubor. Čistá funkce: nic si nedomýšlí – co ve
 * vstupu chybí nebo si odporuje, je `SpecError` s názvem pole. Počátek: deska a plech levý dolní roh spodní plochy,
 * rotační díl střed podstavy (hřídel osa X od levého čela, ostatní osa Z).
 */
import { tr } from "../i18n";

export type Vec = [number, number];
export type HoleSpec = {
  diameter?: number;
  thread?: string;
  depth?: number;
  positions?: Vec[];
  pitch_circle?: { diameter: number; count: number; start_angle?: number };
  counterbore?: { diameter: number; depth: number };
  /** jen plechový úhelník: rameno, ve kterém díra je; polohy length = [x, y], height = [y, z] */
  leg?: "length" | "height";
};
export type PocketSpec = { length: number; width: number; depth: number; center: Vec; corner_radius?: number };
export type PartSpec = {
  name?: string;
  shape: "plate" | "disc" | "shaft" | "tube" | "angle" | "sheet_angle";
  length?: number;
  width?: number;
  thickness?: number;
  diameter?: number;
  inner_diameter?: number;
  height?: number;
  hub?: { diameter: number; height: number };
  segments?: { diameter: number; length: number; fit?: string }[];
  threads?: { designation: string; length: number; end: "left" | "right" }[];
  bend_radius?: number;
  corner_radius?: number;
  chamfer?: number;
  /** hřídel: sražený jen jeden konec */
  chamfer_end?: "left" | "right";
  holes?: HoleSpec[];
  pockets?: PocketSpec[];
  material?: string;
  tolerances?: { diameter: number; fit: string }[];
  /** údaje celého dílu a jeho stran – zapíšou se do modelu, výkres si je bere odtud */
  general_tolerance?: string;
  roughness?: number;
  faces?: { side: Side; roughness?: number; flatness?: number }[];
  /** drsnost, kruhovitost a válcovitost válcové plochy */
  surfaces?: { diameter: number; roughness?: number; circularity?: number; cylindricity?: number }[];
  /** horní plocha vůči spodní; vnější průměr vůči středové díře */
  parallelism?: number;
  concentricity?: number;
  runout?: number;
  /** hřídel: drážka pro pero se zaoblenými konci, `center` = střed od levého čela */
  keyway?: { width: number; length: number; depth: number; center: number; fit?: string };
  drawing_number?: string;
};
export type Side = "top" | "bottom" | "left" | "right" | "front" | "back";
export type PlacedPart = PartSpec & { name: string; at?: ([number, number, number] | [number, number, number, number, number, number])[] };

export class SpecError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
  }
}

const n = (v: number) => String(Math.round(v * 1e6) / 1e6).replace(".", ",");
/** název do uvozovek příkazu – uvozovky a konce řádků by řádek rozdělily */
export const cleanText = (s: string) => s.replace(/"/g, "”").replace(/[\r\n#]+/g, " ").replace(/\s+/g, " ").trim();
const q = (s: string) => `"${cleanText(s)}"`;

function pos(v: unknown, field: string): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) throw new SpecError(field, tr("„{0}“ musí být kladné číslo v mm", field));
  return v;
}
const xy = (v: unknown, field: string): Vec => {
  if (!Array.isArray(v) || v.length !== 2 || !v.every((x) => typeof x === "number" && Number.isFinite(x))) throw new SpecError(field, tr("„{0}“ musí být dvojice čísel [x, y] v mm", field));
  return v as Vec;
};
const SAFE_WORD = /^[\p{L}\d][\p{L}\d .,+/×x-]{0,60}$/u;
const word = (v: unknown, field: string): string => {
  if (typeof v !== "string" || !SAFE_WORD.test(v.trim())) throw new SpecError(field, tr("„{0}“ není platné označení", field));
  return v.trim();
};
const thread = (v: unknown, field: string): string => {
  const s = word(v, field).replace(/\s/g, "").replace(/x/gi, "×");
  if (!/^M\d+(?:[.,]\d+)?(?:×\d+(?:[.,]\d+)?)?$/.test(s)) throw new SpecError(field, tr("„{0}“ není označení metrického závitu (M8, M20×1,5)", field));
  return s;
};

function holeLines(h: HoleSpec, i: number): string[] {
  const f = `holes[${i}]`;
  const th = h.thread === undefined ? null : thread(h.thread, `${f}.thread`);
  if (!th && h.diameter === undefined) throw new SpecError(`${f}.diameter`, tr("díra {0}: chybí průměr (diameter) nebo závit (thread)", i + 1));
  const depth = h.depth === undefined ? "skrz" : `hloubka ${n(pos(h.depth, `${f}.depth`))}`;
  const cb = h.counterbore ? ` zahloubení ${n(pos(h.counterbore.diameter, `${f}.counterbore.diameter`))} ${n(pos(h.counterbore.depth, `${f}.counterbore.depth`))}` : "";
  const head = th ? `díra závit ${th} ${depth}${cb}` : `díra ${n(pos(h.diameter, `${f}.diameter`))} ${depth}${cb}`;
  if (h.pitch_circle) {
    const c = h.pitch_circle;
    const count = c.count;
    if (!Number.isInteger(count) || count < 2 || count > 360) throw new SpecError(`${f}.pitch_circle.count`, tr("počet děr na roztečné kružnici musí být celé číslo 2–360"));
    return [`${head} polárně Ø${n(pos(c.diameter, `${f}.pitch_circle.diameter`))} ${n(c.start_angle ?? 0)}`, `pole kruhové ${count}`];
  }
  if (!h.positions?.length) throw new SpecError(`${f}.positions`, tr("díra {0}: chybí polohy (positions) nebo roztečná kružnice (pitch_circle)", i + 1));
  return [`${head} ${h.positions.map((p, k) => { const [x, y] = xy(p, `${f}.positions[${k}]`); return `v ${n(x)} ${n(y)}`; }).join(" ")}`];
}

/** drážka pro pero shora do hřídele: ovál v rovině dna, délka i s konci */
function keywayLines(p: PartSpec, seg: readonly { diameter: number; length: number }[]): string[] {
  const k = p.keyway!;
  const [b, l, t, c] = [pos(k.width, "keyway.width"), pos(k.length, "keyway.length"), pos(k.depth, "keyway.depth"), pos(k.center, "keyway.center")];
  let x = 0;
  const on = seg.find((s) => (x += s.length) > c);
  if (!on || c - l / 2 < x - on.length || c + l / 2 > x || l <= b || b >= on.diameter || t >= on.diameter / 2) throw new SpecError("keyway", tr("drážka pro pero {0} × {1} se na úsek hřídele nevejde", n(b), n(l)));
  return [`skica XY odsazení ${n(on.diameter / 2 - t)}: drážka ${n(l - b)} ${n(b)} v ${n(c)} 0`, `vysunout ${n(t + 1)} odebrat`];
}

/** díra v rameni úhelníku: celá v rovné části, svislé rameno leží v rovině X = délka */
function legLines(p: PartSpec, h: HoleSpec, i: number): string[] {
  const f = `holes[${i}]`;
  const leg = h.leg ?? "length";
  if (leg !== "length" && leg !== "height") throw new SpecError(`${f}.leg`, tr("rameno díry je „length“ nebo „height“"));
  const back = p.thickness! + p.bend_radius!;
  const size = leg === "length" ? p.length! : p.height!;
  const r = (h.thread ? Number(/\d+(?:[.,]\d+)?/.exec(thread(h.thread, `${f}.thread`))![0].replace(",", ".")) : (h.diameter ?? 0)) / 2;
  (h.positions ?? []).forEach((v, k) => {
    const [a, b] = xy(v, `${f}.positions[${k}]`);
    const [along, across] = leg === "length" ? [size - a, b] : [b, a];
    if (along - r < back || along + r > size || across - r < 0 || across + r > p.width!) throw new SpecError(`${f}.positions[${k}]`, tr("díra {0} zasahuje do ohybu nebo mimo rameno (rovná část začíná {1} od vnějšího rohu)", i + 1, n(back)));
  });
  if (leg === "length") return holeLines(h, i);
  if (h.depth !== undefined || h.counterbore || h.pitch_circle) throw new SpecError(f, tr("díra {0} na svislém rameni: jen průchozí s polohami (positions) – ostatní pošli v poli script", i + 1));
  return holeLines({ ...h, positions: h.positions }, i).map((l) => `${l.replace(/ v (\S+) (\S+)/gu, ` v ${n(p.length!)} $1 $2`)} osa X`);
}

/** příkazy modelu dílu (bez založení dokumentu a bez výkresu) */
export function partLines(p: PartSpec): string[] {
  const L: string[] = [];
  if (p.material) L.push(`materiál ${q(word(p.material, "material"))}`);
  const chamfer = p.chamfer === undefined ? null : pos(p.chamfer, "chamfer");
  let top = 0;
  switch (p.shape) {
    case "plate": {
      top = pos(p.thickness ?? p.height, "thickness");
      L.push(`kvádr ${n(pos(p.length, "length"))} ${n(pos(p.width, "width"))} ${n(top)}`);
      if (p.corner_radius !== undefined) L.push(`zaoblit ${n(pos(p.corner_radius, "corner_radius"))} hrany svislé`);
      if (chamfer) L.push(`srazit ${n(chamfer)} hrany horní`, `srazit ${n(chamfer)} hrany spodní`);
      break;
    }
    case "disc": {
      top = pos(p.thickness ?? p.height, "thickness");
      const d = pos(p.diameter, "diameter");
      L.push(`válec ${n(d)} ${n(top)}`);
      if (chamfer) L.push(`srazit ${n(chamfer)} hrany kruhové`);
      if (p.hub) {
        const hd = pos(p.hub.diameter, "hub.diameter");
        const hh = pos(p.hub.height, "hub.height");
        if (hd >= d) throw new SpecError("hub.diameter", tr("náboj Ø{0} musí být menší než kotouč Ø{1}", n(hd), n(d)));
        L.push(`válec ${n(hd)} ${n(hh)} v 0 0 ${n(top)}`);
        top += hh;
      }
      if (p.inner_diameter !== undefined) L.push(`díra ${n(pos(p.inner_diameter, "inner_diameter"))} skrz v 0 0`);
      break;
    }
    case "shaft": {
      const seg = p.segments ?? (p.diameter !== undefined ? [{ diameter: p.diameter, length: p.length ?? 0 }] : []);
      if (!seg.length) throw new SpecError("segments", tr("hřídel: chybí úseky (segments: průměr a délka)"));
      let x = 0;
      seg.forEach((s, i) => {
        const len = pos(s.length, `segments[${i}].length`);
        L.push(`válec ${n(pos(s.diameter, `segments[${i}].diameter`))} ${n(len)}${i ? ` v ${n(x)} 0 0` : ""} osa X`);
        x += len;
      });
      seg.forEach((s, i) => s.fit !== undefined && L.push(`tolerance plocha "Válec ${i + 1}" ${fitOf({ diameter: s.diameter, fit: s.fit }, i).split(" ")[1]}`));
      if (chamfer) L.push(...[...(p.chamfer_end === "right" ? [] : ["-X"]), ...(p.chamfer_end === "left" ? [] : ["+X"])].map((x) => `srazit ${n(chamfer)} hrany ${x} kruhové`));
      if (p.inner_diameter !== undefined) L.push(`válec ${n(pos(p.inner_diameter, "inner_diameter"))} ${n(x)} osa X odebrat`);
      (p.threads ?? []).forEach((t, i) => {
        const len = pos(t.length, `threads[${i}].length`);
        const end = t.end === "left" ? seg[0] : seg[seg.length - 1];
        if (len > end.length) throw new SpecError(`threads[${i}].length`, tr("závit délky {0} je delší než úsek hřídele {1}", n(len), n(end.length)));
        L.push(`závit ${thread(t.designation, `threads[${i}].designation`)} délka ${n(len)} v ${t.end === "left" ? "0" : n(x - len)} 0 0 osa X`);
      });
      if (p.keyway) L.push(...keywayLines(p, seg));
      if (p.holes?.length) throw new SpecError("holes", tr("díry do hřídele zatím strukturovaně nejdou – pošli je v poli script"));
      break;
    }
    case "tube": {
      const od = pos(p.diameter, "diameter");
      const id = pos(p.inner_diameter, "inner_diameter");
      if (id >= od) throw new SpecError("inner_diameter", tr("vnitřní průměr {0} musí být menší než vnější {1}", n(id), n(od)));
      L.push(`válec ${n(od)} ${n(pos(p.length ?? p.height ?? p.thickness, "length"))}`);
      L.push(`díra ${n(id)} skrz v 0 0`);
      if (chamfer) L.push(`srazit ${n(chamfer)} hrany kruhové`);
      break;
    }
    case "angle": {
      const [a, h, w, t] = [pos(p.length, "length"), pos(p.height, "height"), pos(p.width, "width"), pos(p.thickness, "thickness")];
      if (t >= Math.min(a, h)) throw new SpecError("thickness", tr("stěna úhelníku {0} je stejná nebo větší než rameno", n(t)));
      L.push(`kvádr ${n(a)} ${n(w)} ${n(t)}`, `kvádr ${n(t)} ${n(w)} ${n(h)}`);
      break;
    }
    case "sheet_angle": {
      const t = pos(p.thickness, "thickness");
      const r = pos(p.bend_radius, "bend_radius");
      const a = pos(p.length, "length") - t - r;
      const b = pos(p.height, "height") - t - r;
      const w = pos(p.width, "width");
      if (a <= 0 || b <= 0) throw new SpecError("length", tr("rameno plechu je kratší než ohyb (tloušťka + poloměr = {0})", n(t + r)));
      L.push(`skica XY: obdélník ${n(a)} ${n(w)} roh 0 0`, `prvek sheet.base sketchId=$last t=${n(t)} r=${n(r)}`, `prvek sheet.flange edges=horní;+X length=${n(b)} angle=90 radius=${n(r)}`);
      break;
    }
    default:
      throw new SpecError("shape", tr("neznámý tvar „{0}“ – plate, disc, shaft, tube, angle, sheet_angle", String((p as PartSpec).shape)));
  }
  (p.pockets ?? []).forEach((k, i) => {
    if (p.shape !== "plate") throw new SpecError("pockets", tr("kapsy jdou zadat jen u desky"));
    const [cx, cy] = xy(k.center, `pockets[${i}].center`);
    const [a, b, d] = [pos(k.length, `pockets[${i}].length`), pos(k.width, `pockets[${i}].width`), pos(k.depth, `pockets[${i}].depth`)];
    if (d >= top) throw new SpecError(`pockets[${i}].depth`, tr("kapsa hloubky {0} je stejná nebo hlubší než deska {1}", n(d), n(top)));
    L.push(`kvádr ${n(a)} ${n(b)} ${n(d)} v ${n(cx - a / 2)} ${n(cy - b / 2)} ${n(top - d)} odebrat`);
    if (k.corner_radius !== undefined) {
      const r = pos(k.corner_radius, `pockets[${i}].corner_radius`);
      if (2 * r > Math.min(a, b)) throw new SpecError(`pockets[${i}].corner_radius`, tr("kapsa {0}: poloměr rohů {1} se do ní nevejde", `${n(a)} × ${n(b)}`, n(r)));
      // svislé hrany kratší než výška desky jsou jen rohy kapsy
      L.push(`zaoblit ${n(r)} hrany svislé kratší ${n((d + top) / 2)}`);
    }
  });
  if (p.shape === "sheet_angle") (p.holes ?? []).forEach((h, i) => L.push(...legLines(p, h, i)));
  else if (p.shape !== "shaft") (p.holes ?? []).forEach((h, i) => L.push(...holeLines(h, i)));
  L.push(...specLines(p));
  return L;
}

/**
 * Stejný Ø v obou ramenech úhelníku: list z modelu kótuje jen díry vidět shora a druhou kótu bere jako dvojí. Svislé rameno
 * proto dostane pohled zprava s vlastní kótou průměru. Jen po jedné díře – u víc děr by list napsal společný počet („4× Ø9“)
 * k dírám jednoho ramene, takový výkres se radši nevydá.
 */
function twoLegs(p: PartSpec): string[] | null {
  const at = (leg: string) => (p.shape === "sheet_angle" ? (p.holes ?? []).filter((h) => h.diameter !== undefined && (h.leg ?? "length") === leg) : []);
  const same = at("height").filter((h) => at("length").some((x) => x.diameter === h.diameter));
  if (same.some((h) => [...at("height"), ...at("length")].filter((x) => x.diameter === h.diameter).reduce((k, x) => k + (x.positions?.length ?? 0), 0) !== 2)) return null;
  return same.length ? ["výkres pohledy přední,horní,pravý,iso", ...same.map((h) => `výkres kóta průměr pohled pravý střed ${n(h.positions![0][0])} ${n(h.positions![0][1])} r ${n(h.diameter! / 2)}`), "výkres dokótovat", "výkres uspořádat"] : null;
}

/** příkazy výkresu dílu: list z modelu, tolerance ze zadání, číslo výkresu a kreslil */
export function sheetLines(p: PartSpec, o: { number: string; author: string }): string[] {
  return [
    ...(twoLegs(p) ?? ["výkres z modelu"]),
    // uložení úseku je v modelu, a MCAD by k němu navrhl drsnost, kterou zadání nežádá
    ...(p.segments?.some((s) => s.fit) && !p.roughness && !p.surfaces?.length ? ["výkres smazat návrhy"] : []),
    ...(p.tolerances ?? []).map((t, i) => `výkres tolerance ${fitOf(t, i)}`),
    ...(p.keyway?.fit ? [`výkres tolerance ${n(p.keyway.width)} ${fitCode(p.keyway.fit, "keyway.fit")}`] : []),
    `výkres razítko číslo=${q(o.number)} kreslil=${q(o.author)}`,
  ];
}

const SIDES: Record<Side, string> = { top: "horní", bottom: "spodní", left: "levá", right: "pravá", front: "přední", back: "zadní" };
/** obecná tolerance, drsnost a údaje stran do modelu */
export function specLines(p: PartSpec): string[] {
  const g = p.general_tolerance === undefined ? null : word(p.general_tolerance, "general_tolerance");
  if (g && !/^ISO\s?(?:2768|22081)/i.test(g)) throw new SpecError("general_tolerance", tr("„{0}“ není obecná tolerance (ISO 2768-mK)", g));
  const ra = p.roughness === undefined ? null : pos(p.roughness, "roughness");
  return [
    ...(g || ra ? [`tolerance obecná${g ? ` ${g}` : ""}${ra ? ` Ra ${n(ra)}` : ""}`] : []),
    ...(p.faces ?? []).map((f, i) => {
      if (!f || !(f.side in SIDES)) throw new SpecError(`faces[${i}].side`, tr("strana je jedna z: {0}", Object.keys(SIDES).join(", ")));
      const x = [...(f.roughness === undefined ? [] : [`Ra ${n(pos(f.roughness, `faces[${i}].roughness`))}`]), ...(f.flatness === undefined ? [] : [`rovinnost ${n(pos(f.flatness, `faces[${i}].flatness`))}`])];
      if (!x.length) throw new SpecError(`faces[${i}]`, tr("strana {0}: chybí drsnost (roughness) nebo rovinnost (flatness)", f.side));
      return `tolerance plocha ${SIDES[f.side]} ${x.join(" ")}`;
    }),
    ...(p.surfaces ?? []).map((f, i) => {
      const at = `surfaces[${i}]`;
      const x = ([["roughness", "Ra"], ["circularity", "kruhovitost"], ["cylindricity", "válcovitost"]] as const).filter(([k]) => f[k] !== undefined).map(([k, w]) => `${w} ${n(pos(f[k], `${at}.${k}`))}`);
      if (!x.length) throw new SpecError(at, tr("plocha Ø{0}: chybí drsnost nebo tolerance tvaru", n(pos(f.diameter, `${at}.diameter`))));
      return `tolerance plocha Ø${n(pos(f.diameter, `${at}.diameter`))} ${x.join(" ")}`;
    }),
    ...datumLines(p),
  ];
}
/** rovnoběžnost čel a souosost / házení vnějšího průměru vůči díře; základny A, B v pořadí použití */
function datumLines(p: PartSpec): string[] {
  const L: string[] = [];
  let next = 0;
  const base = (where: string) => {
    const d = "AB"[next++];
    L.push(`tolerance plocha ${where} základna ${d}`);
    return d;
  };
  if (p.parallelism !== undefined) {
    if (p.shape === "shaft" || p.shape === "sheet_angle" || p.shape === "angle" || p.hub) throw new SpecError("parallelism", tr("rovnoběžnost čel jde zadat jen u desky, kotouče a pouzdra"));
    L.push(`tolerance plocha horní rovnoběžnost ${n(pos(p.parallelism, "parallelism"))} ${base("spodní")}`);
  }
  if (p.concentricity !== undefined || p.runout !== undefined) {
    const bore = p.shape === "tube" ? p.inner_diameter : p.shape === "disc" ? (p.inner_diameter ?? p.holes?.find((h) => h.positions?.length === 1 && !h.positions[0][0] && !h.positions[0][1])?.diameter) : undefined;
    if (bore === undefined || p.diameter === undefined) throw new SpecError("concentricity", tr("souosost a házení jdou zadat jen u kotouče a pouzdra se středovou dírou"));
    const d = base(`Ø${n(bore)}`);
    if (p.concentricity !== undefined) L.push(`tolerance plocha Ø${n(p.diameter)} souosost Ø${n(pos(p.concentricity, "concentricity"))} ${d}`);
    if (p.runout !== undefined) L.push(`tolerance plocha Ø${n(p.diameter)} házení ${n(pos(p.runout, "runout"))} ${d}`);
  }
  return L;
}
const fitCode = (v: unknown, field: string): string => {
  if (typeof v !== "string" || !/^(?:[A-Z]{1,2}|[a-z]{1,2})\d{1,2}$/.test(v)) throw new SpecError(field, tr("„{0}“ není uložení ISO 286 (H7, g6)", String(v)));
  return v;
};
const fitOf = (t: { diameter: number; fit: string }, i: number): string => {
  const fit = fitCode(t.fit, `tolerances[${i}].fit`);
  return `Ø${n(pos(t.diameter, `tolerances[${i}].diameter`))} ${fit}`;
};
/** uložení na plochy modelu – díl bez výkresu */
export const modelTolLines = (p: PartSpec): string[] => (p.tolerances ?? []).map((t, i) => `tolerance plocha ${fitOf(t, i)}`);

const num = (description: string) => ({ type: "number", exclusiveMinimum: 0, description });
const point = { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 };
/** JSON Schema dílu pro `inputSchema` nástrojů – jeden zdroj pro místní i vzdálený MCP a `--input` v CLI */
export function partSchema(): Record<string, unknown> {
  return {
    type: "object",
    description: "One part, all dimensions in mm. Origin: plate / sheet = lower-left corner of the bottom face; disc, tube = centre of the base, axis Z; shaft = left end, axis X. Give only what the brief states; leave out what is unknown.",
    properties: {
      name: { type: "string" },
      shape: { type: "string", enum: ["plate", "disc", "shaft", "tube", "angle", "sheet_angle"], description: "plate: length, width, thickness. disc / flange: diameter, thickness, hub, inner_diameter. shaft: segments left to right, threads. tube / bushing: diameter, inner_diameter, length. sheet_angle: outer leg length (X) and height (Z), width (Y), thickness, inside bend_radius. angle: solid L with a sharp inner corner, same fields without bend_radius." },
      length: num("mm"), width: num("mm"), thickness: num("mm"), height: num("mm"), diameter: num("outer Ø, mm"), inner_diameter: num("inner Ø / bore, mm"),
      hub: { type: "object", properties: { diameter: num("mm"), height: num("mm above the disc") }, required: ["diameter", "height"], additionalProperties: false },
      segments: { type: "array", items: { type: "object", properties: { diameter: num("mm"), length: num("mm"), fit: { type: "string", description: "ISO 286 fit of this segment; needed when two segments share a diameter but not the fit: k6" } }, required: ["diameter", "length"], additionalProperties: false } },
      threads: { type: "array", description: "external threads on shaft ends", items: { type: "object", properties: { designation: { type: "string", description: "M24 or M20x1.5" }, length: num("mm"), end: { type: "string", enum: ["left", "right"] } }, required: ["designation", "length", "end"], additionalProperties: false } },
      bend_radius: num("inside bend radius, mm"), corner_radius: num("plate corners, mm"), chamfer: num("outer edges × 45°, mm"), chamfer_end: { type: "string", enum: ["left", "right"], description: "shaft: chamfer only this end; default both" },
      holes: { type: "array", items: { type: "object", properties: { diameter: num("mm"), thread: { type: "string", description: "tapped hole: M8, M10x1" }, depth: num("mm; leave out for a through hole"), positions: { type: "array", items: point, description: "[x, y] from the origin" }, pitch_circle: { type: "object", properties: { diameter: num("mm"), count: { type: "integer", minimum: 2 }, start_angle: { type: "number", description: "degrees from X" } }, required: ["diameter", "count"], additionalProperties: false }, counterbore: { type: "object", properties: { diameter: num("mm"), depth: num("mm") }, required: ["diameter", "depth"], additionalProperties: false }, leg: { type: "string", enum: ["length", "height"], description: "sheet_angle only. length (default): horizontal leg, positions [x, y], x = 0 at its free end. height: vertical leg, positions [y, z], z = 0 at the bottom face." } }, additionalProperties: false } },
      pockets: { type: "array", items: { type: "object", properties: { length: num("X, mm"), width: num("Y, mm"), depth: num("mm"), center: point, corner_radius: num("vertical corners of the pocket, mm") }, required: ["length", "width", "depth", "center"], additionalProperties: false } },
      material: { type: "string", description: "S235JR, C45, 1.4301, EN AW-6082…" },
      tolerances: { type: "array", items: { type: "object", properties: { diameter: num("mm"), fit: { type: "string", description: "ISO 286: H7, g6…" } }, required: ["diameter", "fit"], additionalProperties: false } },
      general_tolerance: { type: "string", description: "ISO 2768-mK" },
      roughness: num("general surface roughness Ra, µm"),
      faces: { type: "array", description: "requirements on a flat outer side", items: { type: "object", properties: { side: { type: "string", enum: ["top", "bottom", "left", "right", "front", "back"], description: "top +Z, front -Y, right +X" }, roughness: num("Ra, µm"), flatness: num("mm") }, required: ["side"], additionalProperties: false } },
      surfaces: { type: "array", description: "requirements on a cylindrical surface", items: { type: "object", properties: { diameter: num("mm"), roughness: num("Ra, µm"), circularity: num("mm"), cylindricity: num("mm") }, required: ["diameter"], additionalProperties: false } },
      parallelism: num("top face to the bottom face, mm; plate, disc, tube"),
      concentricity: num("outer Ø to the central bore, mm; disc, tube"),
      runout: num("circular run-out of the outer Ø to the central bore, mm; disc, tube"),
      keyway: { type: "object", description: "shaft: closed keyway with rounded ends", properties: { width: num("mm"), length: num("overall, mm"), depth: num("from the shaft surface, mm"), center: num("middle of the keyway from the left end, mm"), fit: { type: "string", description: "width fit: P9, N9" } }, required: ["width", "length", "depth", "center"], additionalProperties: false },
      drawing_number: { type: "string" },
    },
    required: ["shape"],
    additionalProperties: false,
  };
}
export function placedPartSchema(): Record<string, unknown> {
  const p = partSchema() as { properties: Record<string, unknown> };
  return { ...p, properties: { ...p.properties, at: { type: "array", description: "placement of each instance in the assembly: [x, y, z] of the part origin, optionally followed by rotations rx, ry, rz in degrees; default [[0,0,0]]", items: { type: "array", items: { type: "number" }, minItems: 3, maxItems: 6 } } }, required: ["shape", "name"] };
}

/** číslo výkresu přidělené MCADem, když ho zadání nedává (přizná se v protokolu) */
export const autoNumber = (slug: string, i?: number) => `${slug.toUpperCase().slice(0, 24)}${i === undefined ? "" : `-${String(i).padStart(2, "0")}`}`;

/** celý skript sestavy: díly s výkresy, sestava s polohami, kolize, list s kusovníkem */
export function assemblyLines(name: string, parts: readonly PlacedPart[], slug: string, author: string): { model: string[]; drawing: string[] } {
  if (parts.length < 2) throw new SpecError("parts", tr("sestava potřebuje aspoň dva díly (parts)"));
  const model: string[] = [];
  const names = new Set<string>();
  parts.forEach((p, i) => {
    const nm = cleanText(p.name ?? "");
    if (!nm || names.has(nm)) throw new SpecError(`parts[${i}].name`, tr("díl {0} potřebuje vlastní název (name)", i + 1));
    names.add(nm);
    try {
      model.push(`nový díl "${nm}"`, ...partLines(p), ...sheetLines(p, { number: p.drawing_number ? cleanText(p.drawing_number) : autoNumber(slug, i + 1), author }));
    } catch (e) {
      if (e instanceof SpecError) throw new SpecError(`parts[${i}].${e.field}`, `${nm}: ${e.message}`);
      throw e;
    }
  });
  model.push(`nová sestava ${q(name)}`);
  parts.forEach((p, i) => {
    // jedna poloha bez vnějších závorek ([40, 30, 12]) je jednoznačná
    const flat = p.at?.length && (p.at as unknown[]).every((x) => typeof x === "number") ? [p.at as unknown as [number, number, number]] : p.at;
    const at = flat?.length ? flat : [[0, 0, 0] as [number, number, number]];
    at.forEach((v, k) => {
      if (!Array.isArray(v) || ![3, 6].includes(v.length) || !v.every((x) => typeof x === "number" && Number.isFinite(x))) throw new SpecError(`parts[${i}].at[${k}]`, tr("poloha dílu musí být [x, y, z] nebo [x, y, z, rx, ry, rz]"));
      model.push(`vložit ${q(p.name)} v ${v.slice(0, 3).map(n).join(" ")}${v.length === 6 ? ` otočení ${v.slice(3).map(n).join(" ")}` : ""} ukotvit`);
    });
  });
  model.push("kolize");
  return { model, drawing: ["výkres auto", `výkres razítko číslo=${q(autoNumber(slug))} kreslil=${q(author)}`] };
}
