/** Vlna 28, 3T28-01 – formulář okna 3D tisk: pole se skládají do řádku `tisk …`, okno i text tak počítají vždy totéž. */
import { tr } from "../i18n";
import { PLASTICS, SETUP, type Setup, type Tech } from "./tech";

export type PoseKind = "best" | "model" | "face" | "turn" | "-Z" | "+Z" | "-X" | "+X" | "-Y" | "+Y";
/** nastavení tiskárny drží každá technologie zvlášť; co se liší od výchozí hodnoty, jde do řádku */
export type Form = { tech: Tech; set: Partial<Record<Tech, Partial<Setup>>>; plastic: string; pose: PoseKind; face: number; turn: [number, number, number]; copies: number; most: boolean; grow: number };
export const START: Form = { tech: "fff", set: {}, plastic: "", pose: "best", face: 0, turn: [0, 0, 0], copies: 1, most: false, grow: 0 };
export type Field = { id: Exclude<keyof Setup, "bed" | "advise" | "dense">; word: string; label: string; unit: string; k: number; step: number; min: number; max: number; of: readonly Tech[] };
const ALL: readonly Tech[] = ["fff", "resin", "powder"];
const row = (id: Field["id"], word: string, label: string, unit: string, step: number, min: number, max: number, of: readonly Tech[] = ALL, k = 1): Field => ({ id, word, label, unit, step, min, max, of, k });
export const printFields = (t: Tech): Field[] =>
  [
    row("layer", "vrstva", tr("Výška vrstvy"), "mm", 0.01, 0.01, 2),
    row("line", "čára", tr("Šířka čáry"), "mm", 0.02, 0.1, 5, ["fff"]),
    row("walls", "obvody", tr("Počet obvodů"), "", 1, 1, 50, ["fff"]),
    row("infill", "výplň", tr("Výplň"), "%", 5, 0, 100, ["fff"], 100),
    row("angle", "převis", tr("Převis bez podpory od"), "°", 5, 0, 89, ["fff", "resin"]),
    row("bridge", "most", tr("Most bez podpory do"), "mm", 1, 0, 200, ["fff"]),
    row("wall", "stěna", tr("Nejtenčí stěna"), "mm", 0.1, 0.1, 20),
    row("hole", "díra", tr("Nejmenší díra"), "mm", 0.1, 0.1, 50),
    row("gap", "mezera", tr("Mezera mezi kusy"), "mm", 1, 0, 200),
    row("edge", "okraj", tr("Okraj podložky"), "mm", 1, 0, 200),
    row("density", "hustota", tr("Hustota"), "g/cm³", 0.01, 0.1, 25),
    row("speed", "rychlost", tr("Rychlost tisku"), "mm/s", 5, 1, 2000, ["fff"]),
    row("pause", "navrstvu", tr("Čas navíc na vrstvu"), "s", 1, 0, 600),
    row("melt", "tuhnutí", tr("Objem za sekundu"), "mm³/s", 1, 0.1, 1000, ["powder"]),
  ].filter((f) => f.of.includes(t));
export const setOf = (f: Form): Setup => ({ ...SETUP[f.tech], ...(f.tech === "fff" && f.plastic ? { density: PLASTICS[f.plastic] } : {}), ...f.set[f.tech] });
const WORD: Record<Tech, string> = { fff: "struna", resin: "pryskyřice", powder: "prášek" };
const n = (v: number): string => String(Number(v.toPrecision(8)));
export function printLine(f: Form): string {
  const s = setOf(f);
  const own = f.set[f.tech] ?? {};
  const out = ["tisk", WORD[f.tech], "podložka", s.bed.map(n).join("x")];
  if (f.tech === "fff" && f.plastic) out.push("materiál", f.plastic);
  if (f.pose === "turn") out.push("orientace natočit", ...f.turn.map(n));
  else if (f.pose === "face") out.push("orientace plocha", String(f.face + 1));
  else if (f.pose !== "best") out.push("orientace", f.pose);
  for (const q of printFields(f.tech)) if (own[q.id] !== undefined && own[q.id] !== SETUP[f.tech][q.id]) out.push(q.word, n(own[q.id]! * q.k));
  if (f.most) out.push("kusů max");
  else if (f.copies > 1) out.push("kusů", n(f.copies));
  if (f.grow > 0) out.push("přídavek", n(f.grow));
  return out.join(" ");
}
/** uložené nastavení z minula; cizí nebo poškozené se nepoužije */
export function readForm(text: string | null): Form {
  try {
    const o = JSON.parse(text ?? "") as Partial<Form>;
    const tech = ALL.includes(o.tech as Tech) ? (o.tech as Tech) : START.tech;
    const set: Form["set"] = {};
    for (const t of ALL) {
      const from = (o.set?.[t] ?? {}) as Partial<Setup>;
      const mine: Partial<Setup> = {};
      if (Array.isArray(from.bed) && from.bed.length === 3 && from.bed.every((v) => typeof v === "number" && v >= 10 && v <= 5000)) mine.bed = from.bed;
      for (const q of printFields(t)) {
        const v = from[q.id];
        if (typeof v === "number" && v * q.k >= q.min && v * q.k <= q.max) mine[q.id] = v;
      }
      set[t] = mine;
    }
    return { ...START, tech, set, plastic: typeof o.plastic === "string" && Object.hasOwn(PLASTICS, o.plastic) ? o.plastic : "" };
  } catch {
    return START;
  }
}
/** pamatuje se tiskárna a materiál, ne poloha a počet kusů – ty patří k dílu */
export const keepForm = (f: Form): string => JSON.stringify({ tech: f.tech, set: f.set, plastic: f.plastic });
