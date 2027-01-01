/**
 * Hmotnost dílu – JEDNO místo pro text, CLI, okna, razítko, kusovník, kontrolu i dynamiku (vlna 27, MG27-04).
 *
 * Pořadí zdrojů: ruční hmotnost kusu (`massEach`, kg – nakupovaný díl nakreslený jen obrysem) > vlastní hustota (`density`,
 * g/cm³) > třída materiálu (MATERIALS). Označení, ze kterého se třída nepozná (Hardox 400), u výchozí třídy „ocel“ znamená
 * NEZNÁMOU hustotu: hmotnost se neuvede a součet sestavy je neúplný – dřív se mlčky počítalo s ocelí (sklo, OSB, dřevo).
 * Jiná než výchozí třída s nepoznaným označením = třídu někdo zvolil: počítá se podle ní jako předpoklad (⚠).
 */
import { DEFAULT_MATERIAL, isDensityClass, materialDensity } from "@/lib/mesh-metrics";
import { materialClass } from "./agent-strict";
import type { AsmComponent } from "./types";
import { exactDensity } from "./w28motor/alu-density";

/** pole dokumentu (dílu) nebo importované komponenty, ze kterých plyne hmotnost */
export type MassSource = { material?: string; materialName?: string; density?: number; massEach?: number };
export type DensityBy = "own" | "class" | "assumed" | "unknown";
export type DensityInfo = { value: number | null; by: DensityBy; /** třída, podle které se počítá */ cls: string };

const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
/** „?“ = materiál dodá zákazník (R23) */
export const openMaterial = (name: string | undefined): boolean => /^\?+$/.test((name ?? "").trim());

/**
 * Třída, podle které se počítá hustota. Dokument z doby, kdy program sklo, dřevo a desky neznal, nese označení „Sklo“
 * a výchozí třídu „ocel“ – platí třída z označení (ocel tam nikdo nezvolil).
 */
export function densityClass(d: MassSource): string {
  const id = d.material || DEFAULT_MATERIAL;
  if (id !== DEFAULT_MATERIAL || !d.materialName?.trim()) return id;
  const of = materialClass(d.materialName);
  return of && isDensityClass(of) ? of : id;
}

/** hustota druhu, u hliníku, nerezu a bronzu podle značky slitiny (MO28-84, LT28-19) */
export const gradeDensity = (cls: string | undefined, name: string | undefined): number => exactDensity(cls, name) ?? materialDensity(cls);

export function densityInfo(d: MassSource): DensityInfo {
  const cls = densityClass(d);
  if (positive(d.density)) return { value: d.density, by: "own", cls };
  const name = d.materialName?.trim();
  if (openMaterial(name)) return { value: null, by: "unknown", cls };
  if (name && !materialClass(name)) return cls === DEFAULT_MATERIAL ? { value: null, by: "unknown", cls } : { value: materialDensity(cls), by: "assumed", cls };
  return { value: gradeDensity(cls, name), by: "class", cls };
}

/** hmotnost kusu v kg z objemu v mm³; `undefined` = neznámá (nikdy odhad) */
export function pieceMass(d: MassSource, volumeMm3: number | null | undefined): number | undefined {
  if (positive(d.massEach)) return d.massEach;
  const rho = densityInfo(d).value;
  return rho === null || volumeMm3 == null || !Number.isFinite(volumeMm3) ? undefined : (volumeMm3 / 1e6) * rho;
}
/** hustota, která s objemem dá hmotnost kusu (setrvačnost, těžiště); null = neznámá */
export function effectiveDensity(d: MassSource, volumeMm3: number | null | undefined): number | null {
  const m = pieceMass(d, volumeMm3);
  return m === undefined || !(volumeMm3! > 0) ? null : (m * 1e6) / volumeMm3!;
}

/** zdroj hmotnosti listové komponenty: díl má údaje v sobě, importovaný soubor na komponentě */
export const massSource = (c: Pick<AsmComponent, "source" | "material" | "density" | "massEach">): MassSource =>
  c.source.kind === "part" ? c.source.doc : { material: c.material, density: c.density, massEach: c.massEach };

/** otisk údajů hmotnosti (kusovník, změna údajů dílu) – jen když jsou, ať se staré otisky nezmění */
export const massSig = (d: MassSource): string => `${positive(d.density) ? `|rho${d.density}` : ""}${positive(d.massEach) ? `|kg${d.massEach}` : ""}`;

/** dokument (díl, komponenta) s jinou vlastní hustotou / hmotností kusu; null = zrušit */
export function withMass<T extends MassSource>(d: T, p: { density?: number | null; massEach?: number | null }): T {
  const next = { ...d };
  for (const k of ["density", "massEach"] as const) {
    const v = p[k];
    if (v === undefined) continue;
    if (v === null) delete next[k];
    else next[k] = v;
  }
  return next;
}
/** ostatní údaje dokumentu bez polí hmotnosti (ta nese `withMass`, null = zrušit) */
export const metaOnly = <P extends { density?: unknown; massEach?: unknown }>({ density: _d, massEach: _m, ...rest }: P): Omit<P, "density" | "massEach"> => rest;

/** meze zadání: hustota do 25 g/cm³ (osmium 22,6), hmotnost kusu kladná; text chyby v messages.ts volajícího */
export const DENSITY_MAX = 25;
export const validDensity = (v: number): boolean => positive(v) && v <= DENSITY_MAX;
export const validMass = (v: number): boolean => positive(v) && v <= 1e7;
