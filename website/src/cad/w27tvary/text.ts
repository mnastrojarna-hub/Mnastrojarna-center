/**
 * TV27-01: textové příkazy hranolu, jehlanu, klínu a prstence (CS / EN / DE). Poloha, osa, operace a těleso se píší stejně
 * jako u kvádru a válce (agent-prim.ts), rozměry stejně jako ve formuláři:
 *
 *   nhranol N S H [klíč|rohy|strana] [natočení A]     hranol 6 hran 30 20 = totéž; „hranol X Y Z“ zůstává kvádr
 *   jehlan  N S H [nahoře T] [klíč|rohy|strana] [natočení A]
 *   klín X Y Z [nahoře T] · prstenec D d
 */
import { bodyOfOpts, opOfOpts, primPlaceUsage, scanPlace, type OptsLike, type PrimOp, type PrimParse } from "../agent-prim";
import { tr } from "../i18n";
import type { Direction, Ref } from "../refs";
import { uid, type Feature, type Vec3 } from "../types";
import { PRISM, PYRAMID, TORUS, WEDGE, polySpec, torusSpec, wedgeSpec, type PrimExt, type SizeBy } from "./solids";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const W = (...w: string[]) => new Set(w.map(fold));
const HEAD: [Set<string>, PrimExt][] = [
  [W("nhranol", "n-hranol", "šestihranný-hranol", "prism", "nprism", "prisma", "nprisma"), PRISM],
  [W("jehlan", "pyramida", "pyramid", "pyramide"), PYRAMID],
  [W("klín", "wedge", "keil"), WEDGE],
  [W("prstenec", "torus", "anuloid", "ringkörper"), TORUS],
];
const SIDES = W("hran", "hrany", "hranný", "boký", "boky", "stěn", "sides", "sided", "seiten", "seitig", "kanten");
const BY: [Set<string>, SizeBy][] = [
  [W("klíč", "klíče", "plochy", "plochami", "flats", "af", "schlüsselweite", "sw"), "flats"],
  [W("rohy", "rohů", "rohu", "corners", "ecken", "eckmaß", "eckmass"), "corners"],
  [W("strana", "stranou", "strany", "side", "seite", "kantenlänge"), "side"],
];
const FILL = W("přes", "across", "über", "ueber");
const TOP = W("nahoře", "horní", "top", "oben");
const ANGLE = W("natočení", "natočit", "úhel", "angle", "rotation", "drehung", "winkel");
const HEIGHT = W("výška", "height", "höhe");
const isNum = (t: string | undefined) => t !== undefined && /^[+-]?(\d+[.,]?\d*|[.,]\d+)(mm|°)?$/i.test(t.replace(/^[øØ]/, ""));
const num = (t: string) => parseFloat(t.replace(/^[øØ]/, "").replace(",", "."));

const word = (e: PrimExt) => (e === PRISM ? tr("hranol") : e === PYRAMID ? tr("jehlan") : e === WEDGE ? tr("klín") : tr("prstenec"));
export const solidUsage = (e: PrimExt) =>
  `${e === PRISM ? tr("nhranol N S H [klíč|rohy|strana] [natočení A]") : e === PYRAMID ? tr("jehlan N S H [nahoře T] [klíč|rohy|strana] [natočení A]") : e === WEDGE ? tr("klín X Y Z [nahoře T]") : tr("prstenec D d")} ${primPlaceUsage()}`;

/** který tvar řádek zadává („hranol 6 hran …“ = n-boký; „hranol X Y Z“ = kvádr) */
export function solidHead(head: string, tokens: string[]): PrimExt | null {
  const h = fold(head);
  if (h === "hranol" && tokens.slice(0, 3).some((t) => SIDES.has(fold(t)))) return PRISM;
  return HEAD.find(([s]) => s.has(h))?.[1] ?? null;
}

export function parseSolidLine(head: string, tokens: string[], opts: PrimParse, named: (ext: PrimExt, given?: string) => string, line: number): PrimOp | null {
  const ext = solidHead(head, tokens);
  if (!ext) return null;
  const w0 = word(ext);
  const usage = solidUsage(ext);
  const data: Record<string, unknown> = ext === PRISM ? { n: 6, sizeBy: "flats", size: NaN, height: NaN, angle: 0 } : ext === PYRAMID ? { n: 4, sizeBy: "flats", size: NaN, top: 0, height: NaN, angle: 45 } : ext === WEDGE ? { x: NaN, y: NaN, z: NaN, top: 0 } : { outer: NaN, section: NaN };
  const poly = ext === PRISM || ext === PYRAMID;
  const rest: string[] = [];
  let angleSet = false;
  let heightSet = false;
  for (let i = 0; i < tokens.length; i++) {
    const w = fold(tokens[i]);
    const take = () => {
      if (!isNum(tokens[i + 1])) throw new Error(tr("{0}: za „{1}“ patří číslo – {2}", w0, tokens[i], usage));
      return num(tokens[++i]);
    };
    if (poly && (FILL.has(w) || SIDES.has(w))) continue;
    const by = poly ? BY.find(([s]) => s.has(w)) : undefined;
    if (by) data.sizeBy = by[1];
    else if (ext !== TORUS && ext !== PRISM && TOP.has(w)) data.top = take();
    else if (poly && ANGLE.has(w)) (data.angle = take()), (angleSet = true);
    else if (poly && HEIGHT.has(w)) (data.height = take()), (heightSet = true);
    else rest.push(tokens[i]);
  }
  const s = scanPlace(rest, opts.isKey);
  const o: OptsLike = opts.parse(s.rest);
  const said = (c: string) => s.rest.find((t) => opts.canon(t) === c) ?? c;
  if (o.strings.length) throw new Error(tr("{0}: neznámé slovo „{1}“ – {2}", w0, o.strings[0], usage));
  const bad = [...o.flags].find((f) => !["reverse", "cut", "add", "intersect", "newbody"].includes(f)) ?? Object.keys(o.nums).find((k) => k !== "at") ?? Object.keys(o.words).find((k) => k !== "name" && k !== "body");
  if (bad) throw new Error(tr("{0}: volba „{1}“ sem nepatří – {2}", w0, said(bad), usage));
  const keys = ext === WEDGE ? ["x", "y", "z"] : ext === TORUS ? ["outer", "section"] : heightSet ? ["n", "size"] : ["n", "size", "height"];
  if (o.free.length !== keys.length) throw new Error(tr("{0}: čekám {1} čísla, zadáno {2} – {3}", w0, keys.length, o.free.length, usage));
  keys.forEach((k, i) => (data[k] = o.free[i]));
  // jehlan: čtyřboký stojí stranami podél os, ostatní rohem na ose X (jako formulář)
  if (ext === PYRAMID && !angleSet) data.angle = data.n === 4 ? 45 : 0;
  if (poly) polySpec(ext, data);
  else if (ext === WEDGE) wedgeSpec(data);
  else torusSpec(data);

  const at = o.nums.at ?? [];
  if (at.length > 3) throw new Error(tr("poloha má tři souřadnice: v x y z"));
  if (at.length && s.posRef) throw new Error(tr("poloha je zadaná dvakrát (čísly i odkazem) – použijte jedno"));
  const ref: Ref | undefined = s.posRef?.kind === "xyz" ? undefined : s.posRef;
  data.at = s.posRef?.kind === "xyz" ? s.posRef.p : ([at[0] ?? 0, at[1] ?? 0, at[2] ?? 0] as Vec3);
  if (ref) data.atRef = ref;
  data.axis = (s.dir as Direction | undefined) ?? { kind: "axis", axis: "Z" };
  if (o.flags.has("reverse")) data.axisFlip = true;
  data.mode = opOfOpts(o, said, w0) ?? "add";
  const body = bodyOfOpts(o);
  const feature = { id: uid(), name: named(ext, o.words.name?.join(" ")), type: "ext", ext, data, ...(body ? { body } : {}) } as unknown as Feature;
  return { k: "feature", feature, line };
}
