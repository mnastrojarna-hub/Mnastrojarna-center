/** Čtení cizích modelů (BD28-07), část tolerance: údaje ze STEP AP242 na zápis u ploch (parse.ts `FactInput`). */
import type { PmiFile } from "./pmi-read";
import type { PmiItem, PmiRange } from "./pmi-plan";
import type { FactInput } from "./parse";

const n = (v: number) => String(Math.round(v * 1e6) / 1e6 || 0).replace(".", ",");
const signed = (v: number) => (v > 0 ? `+${n(v)}` : n(v));
export function rangeText(r: PmiRange): string {
  if ("fit" in r) return `${r.fit.hole ? r.fit.letter.toUpperCase() : r.fit.letter.toLowerCase()}${r.fit.grade}`;
  return Math.abs(r.lower + r.upper) < 1e-9 ? `±${n(r.upper)}` : `${signed(r.upper)}/${signed(r.lower)}`;
}
const RING = { M: "Ⓜ", L: "Ⓛ" } as const;

/** údaj jedné položky; null = zápis u plochy ho nemá (text, závit) */
export function factOfItem(x: PmiItem): FactInput | null {
  switch (x.t) {
    case "size":
    case "dist":
      return { tol: rangeText(x.range) };
    case "datum":
      return { datum: x.label };
    case "ra":
      return { ra: `${x.param} ${n(x.value)}` };
    case "gtol": {
      const datum = x.datums.map((d) => d.map((r) => r.l + (r.m ? RING[r.m] : "")).join("-")).join("|");
      return { gtol: [{ symbol: x.sym, value: `${x.dia ? "Ø" : ""}${n(x.value)}${x.mod ? (x.mod === "CZ" ? " CZ" : RING[x.mod]) : ""}`, ...(datum ? { datum } : {}) }] };
    }
    case "text":
      return x.name === "seat" ? { seat: true } : x.name === "tolerance" && /^(?:±|[+-]\d|[A-Za-z]{1,2}\d)/.test(x.value) ? { tol: x.value } : null;
  }
}

/** pořadí zápisu: základny první, vzdálenosti a rámečky se na ně odkazují */
export const pmiFacts = (f: PmiFile): { face: number; facts: FactInput; faces: number[] }[] =>
  [...f.items]
    .sort((a, b) => Number(b.item.t === "datum") - Number(a.item.t === "datum"))
    .flatMap(({ faces, item }) => {
      const facts = faces.length ? factOfItem(item) : null;
      return facts ? [{ face: faces[0], facts, faces }] : [];
    });

/** texty pro celý díl: obecná tolerance a drsnost */
export function pmiGeneral(f: PmiFile): { tol?: string; ra?: string } | null {
  const get = (name: string) => f.items.flatMap(({ faces, item }) => (!faces.length && item.t === "text" && item.name === name ? [item.value] : []))[0];
  const [tol, ra] = [get("general tolerance"), get("general roughness")];
  return tol || ra ? { ...(tol ? { tol } : {}), ...(ra ? { ra } : {}) } : null;
}
