/**
 * UI26-01: jediné místo, kde se vybírá sada ikon CADu. Všechna tlačítka kreslí `CadIcon` (cad-icons.tsx) a ta se ptá aktivní
 * sady; výměna vzhledu = `registerIconSet(…)` a změna `ACTIVE`. Co nová sada nezná, nakreslí se dál z dosavadní („line“).
 * Návrh tří stylů a generátor: scripts/cad-icons/; majitel vybral styl B (Ilustrace) – celá sada je v icons-b.tsx (UI26-02).
 */
import type { ReactNode } from "react";
import type { Tone } from "./cad-icons";

export type IconRequest = { name: string; className: string; tone?: Tone; /** ≤ 20 px → zjednodušená předloha */ small: boolean };
/** Vrátí hotové <svg>, nebo null = ikonu nemá. */
export type IconSet = { id: string; draw: (r: IconRequest) => ReactNode | null };

const SETS = new Map<string, IconSet>();
/** ← výměna sady ikon je změna tohoto jediného řádku */
let ACTIVE = "b";

export const registerIconSet = (s: IconSet) => void SETS.set(s.id, s);
export const activeIconSet = () => ACTIVE;
/** Přepne sadu (test, náhled). */
export function setIconSet(id: string) {
  ACTIVE = id;
}
/** Velikost z třídy Tailwindu: h-3 … h-5 = do 20 px (malá předloha), větší = velká. */
export const isSmallIcon = (className: string) => {
  if (/(?:^|\s)h-\[var\(--ri-/.test(className)) return false; // pás karet: 32 px a víc
  const m = /(?:^|\s)h-(\d+(?:\.\d+)?)/.exec(className);
  return m ? Number(m[1]) <= 5 : true;
};

export function drawIcon(r: Omit<IconRequest, "small">): ReactNode {
  const req = { ...r, small: isSmallIcon(r.className) };
  return SETS.get(ACTIVE)?.draw(req) ?? SETS.get("line")?.draw(req) ?? null;
}
