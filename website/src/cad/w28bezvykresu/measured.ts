/** Naměřené hodnoty v dokumentu (BD28-10) – lehký modul pro start aplikace: typ a barvy výsledku. Vyhodnocení je v measure.ts. */
import { modelId } from "../doc-outputs";
import { shapeMemo } from "../doc-shape";
import type { CadDoc } from "../types";
import { specSig } from "./sig";

/** naměřená hodnota: číslo, nebo u závitu kalibr prošel / neprošel */
export type MeasVal = number | boolean;
export type MeasDoc = {
  /** otisk tvaru, na kterém se měřilo, a jeho revize pro zprávu */
  sig: string;
  rev: string;
  /** otisk údajů, ze kterých je `faces` */
  spec: string;
  /** hodnoty podle znaku; pořadí = kus 1, 2, … (null = nezměřeno) */
  vals: Record<string, (MeasVal | null)[]>;
  /** vyhodnocené plochy: 1 = vyhovuje, 0 = nevyhovuje */
  faces: Record<number, 0 | 1>;
  /** 3D okno ukazuje výsledek měření místo barev podle tolerancí */
  show?: true;
};

/** hodnoty patří nynějšímu tvaru dílu? */
export const measFresh = (doc: CadDoc): boolean => !!doc.mbd?.measured && doc.mbd.measured.sig === modelId(doc).sig;
export const piecesOf = (m: MeasDoc | undefined): number => (m ? Math.max(0, ...Object.values(m.vals).map((v) => v.length)) : 0);

export const OK_COLOR = "#2e9e4f";
export const BAD_COLOR = "#d92b2b";
const memo = shapeMemo<{ c: Record<number, string> | null }>();
/** barvy výsledku pro 3D okno (ne do souborů), nebo null; hodnoty z jiného tvaru se nekreslí */
export function measureColors(doc: CadDoc): Record<number, string> | null {
  const m = doc.mbd?.measured;
  if (!m?.show) return null;
  const hit = memo.get(doc);
  if (hit) return hit.c;
  const c = measFresh(doc) && m.spec === specSig(doc) ? Object.fromEntries(Object.entries(m.faces).map(([i, s]) => [Number(i), s ? OK_COLOR : BAD_COLOR])) : null;
  memo.set(doc, { c });
  return c;
}
