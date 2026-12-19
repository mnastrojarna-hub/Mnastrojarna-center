/**
 * Vlna 25 kolo 17 (stopa verd, AG17-01 / AG17-02 – průzkum agenta kola 17): OTEVŘENÉ BODY PŘEDÁNÍ K POTVRZENÍ PLATÍ I PRO
 * SOUBORY VÝSTUPU.
 *
 * Zadání „hloubka kapsy na výkrese chybí“ s hloubkou doplněnou agentem: předání správně K POTVRZENÍ, ale PDF a STEP na disku
 * bez razítka PRACOVNÍ a bez upozornění R23, brána výkresu „HOTOVO pro výrobu“ – soubory, které odejdou dál, vypadaly jako
 * hotové. Stav výstupu (R21) znal jen otevřené body listu a kóty „?“, ne body předání A21 (doplněno agentem, materiál
 * nedán, nepřečtená věta zadání).
 *
 * Teď `předat` s verdiktem K POTVRZENÍ uloží své body A21 do dokumentu (`dimSources.held`); stav výstupu je přidá ke kótám
 * k potvrzení (drawing-openpoints.ts → dim-source.ts): výkres K POTVRZENÍ s razítkem PRACOVNÍ (drawing-confirm.ts), STEP
 * s upozorněním „MNCAD R23“ v hlavičce. Body platí do dalšího `předat` (ten je na začátku smaže a spočítá znovu). Čisté funkce.
 */
import type { CadDoc } from "../types";

/** bod předání K POTVRZENÍ (A21) v kterémkoli jazyce (cs / en / de) – i za předponou „list: “ */
const A21 = /(?:^|: )(?:K POTVRZENÍ|TO CONFIRM|ZU BESTÄTIGEN) \(A21\)/u;
/** text je bod předání K POTVRZENÍ (A21) – drawing-confirm.ts: K POTVRZENÍ s ℹ, ne PRACOVNÍ s ⚠ */
export const isHeldPoint = (text: string): boolean => A21.test(text);

type DocLike = Pick<CadDoc, "dimSources">;

/** body předání uložené v dokumentu */
export const heldOf = (doc: DocLike): string[] => doc.dimSources?.held ?? [];

/** body K POTVRZENÍ (A21) z otevřených bodů verdiktu A21 (NESHODA nese BLOKOVÁNO, ne razítko) */
export const heldFromOpen = (open: readonly string[]): string[] => [...new Set(open.filter(isHeldPoint))];

/** dokument s uloženými body předání (prázdné = smazat) */
export function withHeld<T extends DocLike>(doc: T, points: readonly string[]): T {
  const ds = doc.dimSources;
  if (!points.length) {
    if (!ds?.held) return doc;
    const { held: _h, ...rest } = ds;
    void _h;
    return { ...doc, dimSources: rest };
  }
  return { ...doc, dimSources: { v: 1 as const, entries: {}, ...(ds ?? {}), held: [...points] } };
}

/** upozornění do hlavičky STEP (ASCII) */
export const heldStepNote = (n: number): string => `${n} open point(s) of the handover (dimension, material or brief sentence not confirmed, assumed by the model)`;
