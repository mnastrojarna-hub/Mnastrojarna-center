/**
 * UI26-01: jediné místo, kde se vybírá sada ikon CADu. Všechna tlačítka kreslí `CadIcon` (cad-icons.tsx) a ta se ptá aktivní
 * sady; výměna vzhledu = `registerIconSet(…)` a změna `ACTIVE`. Co nová sada nezná, nakreslí se dál z dosavadní („line“).
 * Návrh tří stylů a generátor: scripts/cad-icons/ (rozhoduje majitel, celá sada = UI26-02).
 */
import type { ReactNode } from "react";
import type { Tone } from "./cad-icons";

export type IconRequest = { name: string; className: string; tone?: Tone; /** ≤ 24 px → zjednodušená předloha */ small: boolean };
/** Vrátí hotové <svg>, nebo null = ikonu nemá. */
export type IconSet = { id: string; draw: (r: IconRequest) => ReactNode | null };

const SETS = new Map<string, IconSet>();
/** ← výměna sady ikon je změna tohoto jediného řádku */
let ACTIVE = "line";

export const registerIconSet = (s: IconSet) => void SETS.set(s.id, s);
export const activeIconSet = () => ACTIVE;
/** Přepne sadu (test, náhled). */
export function setIconSet(id: string) {
  ACTIVE = id;
}
/** Velikost z třídy Tailwindu: h-3 … h-6 = do 24 px (malá předloha), větší = velká. */
export const isSmallIcon = (className: string) => {
  const m = /(?:^|\s)h-(\d+(?:\.\d+)?)/.exec(className);
  return m ? Number(m[1]) <= 6 : true;
};

export function drawIcon(r: Omit<IconRequest, "small">): ReactNode {
  const req = { ...r, small: isSmallIcon(r.className) };
  return SETS.get(ACTIVE)?.draw(req) ?? SETS.get("line")?.draw(req) ?? null;
}
