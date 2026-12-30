/** Údaje ploch a barevná tabulka jako řádky skriptu (doc-script.ts, okno Bez výkresu) */
import type { CadDoc } from "../types";
import type { FactInput } from "./parse";
import type { ColorTable } from "./table";

type Lang = "cs" | "en" | "de";
const L = <T>(l: Lang, cs: T, en: T, de: T): T => (l === "en" ? en : l === "de" ? de : cs);
const GDT: Record<string, [string, string, string]> = {
  straight: ["přímost", "straightness", "geradheit"], flat: ["rovinnost", "flatness", "ebenheit"], circ: ["kruhovitost", "circularity", "rundheit"], cyl: ["válcovitost", "cylindricity", "zylinderform"],
  prof: ["tvar", "profile", "profil"], line: ["čarový", "lineprofile", "linienprofil"], par: ["rovnoběžnost", "parallelism", "parallelität"], perp: ["kolmost", "perpendicularity", "rechtwinkligkeit"],
  angle: ["sklon", "angularity", "neigung"], pos: ["poloha", "position", "position"], conc: ["souosost", "concentricity", "koaxialität"], sym: ["souměrnost", "symmetry", "symmetrie"], runout: ["házení", "runout", "lauf"], truns: ["celkovéházení", "totalrunout", "gesamtlauf"],
};
const quoted = (s: string) => (/["\r\n]/.test(s) ? null : `"${s}"`);

/** údaje slovy příkazu: „H7 Ra 0,8 rovinnost 0,02 A dosedací“ */
export const factWords = (f: FactInput, l: Lang = "cs"): string =>
  [f.tol && /^[A-Za-z]/.test(f.tol) ? `${L(l, "uložení", "fit", "passung")} ${f.tol}` : f.tol, f.thread, f.ra, ...(f.gtol ?? []).map((g) => `${GDT[g.symbol][L(l, 0, 1, 2)]} ${g.value}${g.datum ? ` ${g.datum.replace(/\|/g, " ")}` : ""}`), f.seat ? L(l, "dosedací", "seat", "auflage") : "", f.datum ? `${L(l, "základna", "datum", "bezug")} ${f.datum}` : ""].filter(Boolean).join(" ");
export const faceHead = (l: Lang = "cs"): string => L(l, "tolerance plocha", "tolerance face", "toleranz fläche");

export function mbdScript(doc: CadDoc, l: Lang): string[] {
  const out: string[] = [];
  for (const m of doc.functional ?? []) {
    if (m.kind !== "spec") continue;
    const f = m.feature ? doc.features.find((x) => x.id === m.feature) : undefined;
    const at = m.face ? `F${m.face.index + 1}` : f ? quoted(f.name) : null;
    const w = factWords({ ...(m.ra ? { ra: m.ra } : {}), ...(m.gtol ? { gtol: m.gtol } : {}), ...(m.seat ? { seat: true } : {}) }, l);
    if (at && w) out.push(`${faceHead(l)} ${at} ${w}`);
  }
  return out;
}
/** barevná tabulka dokumentu a zapnuté obarvení – až za všemi údaji ploch */
export function colorScript(doc: CadDoc, l: Lang): string[] {
  const out: string[] = [];
  const g = doc.mbd?.general;
  if (g) out.push(`${L(l, "tolerance obecná", "tolerance general", "toleranz allgemein")} ${[g.tol && !/^ISO (?:2768-\w+|22081)$/.test(g.tol) ? quoted(g.tol) : g.tol, g.ra].filter(Boolean).join(" ")}`);
  if (doc.mbd?.table) out.push(...tableScript(doc.mbd.table, l));
  if (doc.mbd?.on) out.push(L(l, "barvy podle tolerancí", "colors by tolerance", "farben nach toleranzen"));
  return out;
}
export function tableScript(t: ColorTable, l: Lang): string[] {
  const h = L(l, "barevná tabulka", "color table", "farbtabelle");
  if (t.base) return [`${h} ${t.base === "toolshop" ? L(l, "nástrojárna", "toolshop", "werkzeugbau") : t.base === "machining" ? L(l, "obrábění", "machining", "zerspanung") : L(l, "prázdná", "empty", "leer")}`];
  const general = t.rows.find((r) => r.when === "general");
  return [`${h} ${L(l, "prázdná", "empty", "leer")}`, ...(general ? [] : [`${h} ${L(l, "smazat", "delete", "löschen")} general`]), ...t.rows.filter((r) => !(r.when === "general" && r.color === "#c3c9d0" && !r.text)).map((r) => `${h} ${L(l, "řádek", "row", "zeile")} ${quoted(r.when)} ${r.color}${r.text && quoted(r.text) ? ` ${quoted(r.text)}` : ""}`)];
}
