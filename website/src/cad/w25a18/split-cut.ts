/**
 * Vlna 25, kolo 9 (a18b, nález F1): krátký textový příkaz pro prvek Rozříznout (typ `split`) – shodně s tlačítkem
 * karty Tvorba (CS „Rozříznout“, EN „Split“, DE „Trennen“). Dřív šel jen obecným `prvek split plane=… offset=…`
 * a anglické `split YZ offset 15` skončilo ✗ neznámý příkaz, přestože tlačítko se anglicky jmenuje Split.
 *
 *   rozříznout XY|XZ|YZ [odsazení N] [obráceně]     (EN split … offset N reverse, DE trennen … versatz N umkehren)
 *
 * Rozříznout ponechá jednu stranu (výchozí jako formulář: strana −osy, `obráceně` = strana +osy). Rozdělit na dvě
 * tělesa je jiný příkaz (`rozdělit`, EN `splitbodies`, DE `teilen`). Neznámé slovo (rovina ZY, překlep) = ✗ s radou,
 * nikdy tiše rovina XY. Řádek s id entity skici (`rozdělit e1 v 10 0`, `split e1 at …`) zůstává nástrojem skicáře.
 */
import { tr } from "../i18n";
import type { Feature, PlaneName } from "../types";

type SplitOpts = { flags: Set<string>; nums: Record<string, number[]>; free: number[]; strings: string[] };

/** výplňová slova (rozříznout podle YZ, split by YZ, trennen entlang YZ) */
const FILL = new Set(["podle", "dle", "rovinou", "rovina", "by", "along", "plane", "nach", "entlang", "ebene"]);

export const splitCutUsage = () => tr("rozříznout XY|XZ|YZ [odsazení N] [obráceně] – ponechá stranu −osy (obráceně = +osy); dvě tělesa: rozdělit");

/** prvek Rozříznout z rozebraného řádku; `fold` = porovnání bez diakritiky, `planes` = slovo roviny → rovina */
export function splitCutFeature(o: SplitOpts, fold: (s: string) => string, planes: Record<string, PlaneName>, base: { id: string; name: string }): Feature {
  const planeWord = o.strings.map(fold).find((w) => planes[w]);
  const odd = o.strings.find((w) => !planes[fold(w)] && !FILL.has(fold(w)));
  if (odd !== undefined) throw new Error(tr("rozříznout: neznámé slovo „{0}“ – {1}", odd, splitCutUsage()));
  if (!planeWord) throw new Error(tr("rozříznout: chybí rovina – {0}", splitCutUsage()));
  if ((o.nums.offset?.length ?? 0) > 1 || o.free.length > 1) throw new Error(tr("rozříznout: odsazení je jedno číslo – {0}", splitCutUsage()));
  const offset = o.nums.offset?.[0] ?? o.free[0] ?? 0;
  return { ...base, type: "split", plane: planes[planeWord], offset, keep: o.flags.has("reverse") ? "positive" : "negative" } as Feature;
}
