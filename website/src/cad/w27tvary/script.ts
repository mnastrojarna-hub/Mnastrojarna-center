/** TV27-01: zápis hranolu, jehlanu, klínu a prstence zpět do textového skriptu (dokument → skript). Čte ho text.ts. */
import { toDirection } from "../ext/place";
import type { Direction, Ref } from "../refs";
import type { Axis, Vec3 } from "../types";
import { PRISM, PYRAMID, TORUS, WEDGE, type Data, type PrimExt } from "./solids";

const WORDS: Record<string, [string, string, string]> = {
  [PRISM]: ["nhranol", "prism", "prisma"],
  [PYRAMID]: ["jehlan", "pyramid", "pyramide"],
  [WEDGE]: ["klín", "wedge", "keil"],
  [TORUS]: ["prstenec", "torus", "torus"],
  corners: ["rohy", "corners", "ecken"],
  side: ["strana", "side", "seite"],
  top: ["nahoře", "top", "oben"],
  angle: ["natočení", "rotation", "drehung"],
};

/** příkaz s rozměry; null = data nejsou čísla (vazba, poškozený soubor) → obecný zápis */
export function primScriptHead(ext: PrimExt, d: Data, lang: string, num: (v: number) => string): string | null {
  const w = (k: string) => WORDS[k][lang === "en" ? 1 : lang === "de" ? 2 : 0];
  const keys = ext === WEDGE ? ["x", "y", "z"] : ext === TORUS ? ["outer", "section"] : ["n", "size", "height"];
  if (keys.some((k) => typeof d[k] !== "number")) return null;
  let s = `${w(ext)} ${keys.map((k) => num(d[k] as number)).join(" ")}`;
  if ((ext === PYRAMID || ext === WEDGE) && d.top) s += ` ${w("top")} ${num(d.top as number)}`;
  if (ext === PRISM || ext === PYRAMID) {
    if (d.sizeBy === "corners" || d.sizeBy === "side") s += ` ${w(d.sizeBy)}`;
    const def = ext === PYRAMID && d.n === 4 ? 45 : 0;
    if ((d.angle ?? 0) !== def) s += ` ${w("angle")} ${num((d.angle as number) ?? 0)}`;
  }
  return s;
}

/** poloha, osa, operace a těleso ve tvaru vestavěných primitiv */
export function primAsNative(f: { data?: Data; body?: string }): { position: Vec3; positionRef?: Ref; axis: Axis; dirDef?: Direction; mode: string; body?: string } {
  const d = f.data ?? {};
  const dir = toDirection(d.axis);
  return {
    position: (Array.isArray(d.at) ? d.at : [0, 0, 0]) as Vec3,
    ...(d.atRef ? { positionRef: d.atRef as Ref } : {}),
    axis: dir?.kind === "axis" ? dir.axis : "Z",
    ...(dir && dir.kind !== "axis" ? { dirDef: dir } : {}),
    mode: String(d.mode ?? "add"),
    ...(f.body ? { body: f.body } : {}),
  };
}
