/**
 * Vlna 25 kolo 11 (A21, stopa a21h – falešné HOTOVO ověření kola 10 „díru vypustit“): VYPUŠTĚNÍ PRVKU ZADÁNÍM.
 *
 * „Deska …, díra Ø8 skrz v 20; 25 – díru vypustit.“ se dřív četlo jako díra Ø8 (model s dírou HOTOVO, správný model bez
 * díry „díra Ø8 ze zadání v modelu není“). Teď věta vypuštění (cs „vypustit / odstranit / zrušit / vynechat / odpadá“,
 * en „omit / remove / delete / drop / no longer needed“, de „entfällt / weglassen / entfernen / streichen“) díru ze
 * zadání odebere:
 *  - s průměrem („Díru Ø6 vypustit“) jen díry toho Ø, bez průměru jedinou skupinu děr zadání; víc skupin = nejasné →
 *    otázka (R23), nic se neodebere,
 *  - odebraná díra je v údajích zadání `removed` – díra téhož Ø v modelu je NESHODA („zadání ji vypouští“, brief-geom.ts).
 * Čisté funkce bez jádra; volá je `w25a21/brief-facts.ts` (napojení jedním řádkem).
 */
import { tr } from "../i18n";
import type { BriefHole } from "../w25a21/brief-facts";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/ø/g, "Ø");
const HOLE = String.raw`(?:dir[auye]?|dirou|der|otvor\w*|holes?|bores?|bohrung\w*|loch|locher)`;
const DROP = String.raw`(?:vypust\w*|vypoust\w*|odstran\w*|zrus\w*|vynech\w*|odpad\w*|omit\w*|remov\w*|delet\w*|drop\w*|eliminat\w*|entfall\w*|entfallt|weglass\w*|weg\s*lassen|entfern\w*|streich\w*|gestrichen)`;
const DROP_W = new RegExp(String.raw`(?<![\p{L}])${DROP}(?![\p{L}])`, "u");
/** „díru vypustit“, „vypustit díru“, „bez díry“, „no hole“, „ohne Bohrung“, „hole is not needed / nicht erforderlich“ */
const RE = [
  new RegExp(String.raw`(?<![\p{L}])${HOLE}(?![\p{L}])[^.;!?]{0,24}?(?<![\p{L}])${DROP}(?![\p{L}])`, "gu"),
  new RegExp(String.raw`(?<![\p{L}])${DROP}(?![\p{L}])[^.;!?]{0,24}?(?<![\p{L}])${HOLE}(?![\p{L}])`, "gu"),
  new RegExp(String.raw`(?<![\p{L}])(?:bez|no|without|ohne|keine)\s+(?:the\s+|die\s+)?${HOLE}(?![\p{L}])`, "gu"),
  new RegExp(String.raw`(?<![\p{L}])${HOLE}(?![\p{L}])[^.;!?]{0,24}?(?:not\s+(?:needed|required)|no\s+longer\s+(?:needed|required)|nicht\s+(?:erforderlich|notig|benotigt)|neni\s+potreba|nebude)`, "gu"),
];
const NUM = /[Ø⌀]\s*(\d+(?:[.,]\d+)?)/u;
const eq = (a: number, b: number) => Math.abs(a - b) <= 0.011;

export type HoleDrop = { text: string; d?: number };

/** věty vypuštění díry v jednom textu zadání */
export function holeDrops(text: string): HoleDrop[] {
  const out: HoleDrop[] = [];
  for (const raw of text.split(/(?<=[.;!?])\s+|\n+/)) {
    const s = fold(raw);
    for (const re of RE) {
      for (const m of s.matchAll(re)) {
        // Ø jen v samotné frázi vypuštění („Díru Ø6 vypustit“) – ne Ø díry popsané dřív ve větě
        const d = NUM.exec(m[0]);
        out.push({ text: raw.trim(), ...(d ? { d: Number(d[1].replace(",", ".")) } : {}) });
      }
    }
  }
  return [...new Map(out.map((x) => [`${x.text}|${x.d ?? ""}`, x])).values()];
}

/** text obsahuje sloveso vypuštění (pro souhru s jinými čteními) */
export const hasDrop = (text: string): boolean => DROP_W.test(fold(text));

/** odebere díry vypuštěné zadáním; vrátí otázky (R23) k nejasným vypuštěním */
export function applyDrops(drops: readonly HoleDrop[], holes: BriefHole[], removed: BriefHole[]): string[] {
  const q: string[] = [];
  for (const dr of drops) {
    const groups = [...new Set(holes.filter((h) => !h.thread).map((h) => h.d))];
    const d = dr.d ?? (groups.length === 1 ? groups[0] : undefined);
    if (d === undefined) {
      if (holes.length) q.push(tr("vypuštění „{0}“ – MNCAD nepozná, kterou díru zadání vypouští; potvrď ji u uživatele (R23)", dr.text));
      continue;
    }
    for (let i = holes.length - 1; i >= 0; i--) if (!holes[i].thread && eq(holes[i].d, d)) removed.push(...holes.splice(i, 1));
  }
  return q;
}

/** díra modelu, kterou zadání vypouští (Ø odebrané díry) */
export const droppedHole = (removed: readonly BriefHole[] | undefined, d: number): BriefHole | undefined => removed?.find((h) => eq(h.d, d));
