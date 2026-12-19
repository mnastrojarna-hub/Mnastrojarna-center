/**
 * Vlna 25, stopa mat (A18): otočení a posun TĚLESA textem – jak píše člověk i agent:
 *   otočit|otoč|pootočit|natočit [těleso N|"Název"] [o] A[°|rad] [kolem|osa X|Y|Z]      (výchozí osa Z, střed = počátek)
 *   posunout|posuň|přesunout [těleso …] [o] dx dy dz · posunout o 10 směr X
 *   EN rotate|turn [body …] [by] A [about|around|axis X] · move|translate [body …] [by] dx dy dz
 *   DE verdrehen [körper …] [um] A [achse X] · verschieben [körper …] um dx dy dz
 * = prvek Přesun (`transform`, totéž co formulář Přesunout / otočit). Dřív „otoč o 90“ / „posunout o 10 0 0“ = neznámý
 * příkaz nebo chyba přesunu v historii. Entity skici (otočit e1 o 90 kolem 0 0) zůstávají nástrojům skici (agent-sketch-tools.ts):
 * tady se zpracuje jen řádek, kde za slovesem (a případně tělesem) hned následuje „o / by / um“ nebo číslo.
 */
import { tr } from "./i18n";
import { humanTokens } from "./agent-human";
import { uid, type Axis, type Feature, type Vec3 } from "./types";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");
const set = (...w: string[]) => new Set(w.map(fold));
/** slovesa otočení / posunu tělesa (matice variant je zkouší všechna – w25mat/matrix-variants.ts) */
export const ROTATE_HEADS = ["otočit", "otoč", "pootočit", "pootoč", "natočit", "natoč", "rotate", "turn", "verdrehen", "verdrehe"];
export const MOVE_HEADS = ["posunout", "posuň", "posun", "přesunout", "přesuň", "move", "translate", "shift", "verschieben", "verschiebe"];
const ROT = set(...ROTATE_HEADS);
const MOV = set(...MOVE_HEADS);
const BODY = set("těleso", "tělesa", "body", "körper", "koerper");
const BY = set("o", "by", "um");
const AXW = set("kolem", "osa", "around", "about", "axis", "achse", "um", "směr", "smer", "direction", "richtung", "podél", "podel", "along", "entlang");
const NUM = /^[+-]?(\d+[.,]?\d*|[.,]\d+)$/;
const n = (t: string) => parseFloat(t.replace(",", "."));

export type XformParse = { feature: Feature; body?: string };

/** null = řádek není otočení / posun tělesa (zpracuje ho jiný parser) */
export function parseXformLine(tokens: string[], canon: (t: string) => string): XformParse | null {
  const head = fold(tokens[0] ?? "");
  const rot = ROT.has(head);
  if (!rot && !MOV.has(head)) return null;
  // samotné „otočit“ / „rotate“ = rada, ne „neznámý příkaz“
  // samotné slovo: zápis tělesa i skici (otočit e1 … ve skicáři – w24r4 a-sketch-tools)
  if (tokens.length === 1) throw new Error(rot ? tr("otočit potřebuje jeden úhel: {0}", `${xformUsage.rotate()} · ${tr("ve skice: otočit e1 o 90 kolem 0 0")}`) : tr("posunout potřebuje dx dy dz nebo vzdálenost se směrem: {0}", xformUsage.move()));
  let i = 1;
  let body: string | undefined;
  if (BODY.has(fold(tokens[i] ?? ""))) {
    i++;
    const t = tokens[i];
    // těleso 2 o 90 · těleso "Hřídel" o 90 · těleso o 90 (= aktivní těleso)
    if (t !== undefined && !BY.has(fold(t)) && (BY.has(fold(tokens[i + 1] ?? "")) || !NUM.test(t))) body = tokens[i++];
  } else if (!BY.has(fold(tokens[i] ?? "")) && !NUM.test((tokens[i] ?? "").replace(/(°|deg|rad|mm)$/i, ""))) return null; // otočit e1 … = skica
  if (BY.has(fold(tokens[i] ?? ""))) i++;
  const rest = humanTokens(rot ? "rotatebody" : "movebody", tokens.slice(i), canon);
  const nums: number[] = [];
  let j = 0;
  while (j < rest.length && NUM.test(rest[j].replace(/°$/, ""))) nums.push(n(rest[j++].replace(/°$/, "")));
  let axis: Axis | null = null;
  while (j < rest.length) {
    const w = fold(rest[j]);
    if (AXW.has(w)) {
      const a = (rest[j + 1] ?? "").toUpperCase().replace(/^\+/, "");
      if (!/^-?[XYZ]$/.test(a)) throw new Error(tr("{0}: neznámá osa „{1}“ – osa X, Y nebo Z (např. {2})", tokens[0], rest[j + 1] ?? "", rot ? tr("otočit o 90 kolem X") : tr("posunout o 10 směr X")));
      // osa -Z = opačný smysl (otočení i posun)
      axis = a.replace("-", "") as Axis;
      if (a.startsWith("-")) nums[0] = -(nums[0] ?? NaN);
      j += 2;
      continue;
    }
    throw new Error(tr("{0}: nečitelné slovo „{1}“ – {2}", tokens[0], rest[j], rot ? xformUsage.rotate() : xformUsage.move()));
  }
  const id = uid();
  if (rot) {
    if (nums.length !== 1 || !Number.isFinite(nums[0])) throw new Error(tr("otočit potřebuje jeden úhel: {0}", xformUsage.rotate()));
    return { feature: { id, name: "", type: "transform", translate: [0, 0, 0], rotateAxis: axis ?? "Z", rotateAngle: nums[0], scale: 1 }, ...(body ? { body } : {}) };
  }
  let t: Vec3;
  if (axis && nums.length === 1) t = (axis === "X" ? [nums[0], 0, 0] : axis === "Y" ? [0, nums[0], 0] : [0, 0, nums[0]]) as Vec3;
  else if (!axis && nums.length === 3) t = [nums[0], nums[1], nums[2]];
  else throw new Error(tr("posunout potřebuje dx dy dz nebo vzdálenost se směrem: {0}", xformUsage.move()));
  if (!t.every(Number.isFinite)) throw new Error(tr("posunout potřebuje dx dy dz nebo vzdálenost se směrem: {0}", xformUsage.move()));
  return { feature: { id, name: "", type: "transform", translate: t, rotateAxis: "Z", rotateAngle: 0, scale: 1 }, ...(body ? { body } : {}) };
}

export const xformUsage = {
  rotate: () => tr("otočit [těleso N] o 90 [kolem X|Y|Z] (střed v počátku, výchozí osa Z)"),
  move: () => tr("posunout [těleso N] o 10 0 5 · posunout o 10 směr X"),
};
