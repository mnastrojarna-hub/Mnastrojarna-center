/**
 * Vlna 25 kolo 12 (stopa r24x, nález ověření kola 11 R24 1b): volná tvrzení o DOKONČENÍ, OVĚŘENÍ, ODESLÁNÍ a SCHVÁLENÍ
 * v textu agenta v tahu (hák Stop).
 *
 * Kolo 11 chytalo jen strukturní řádky („Stav: HOTOVO“, „SHODA 9“, „Fertig, …“). Volnou větou prošlo „Díl je hotový
 * a ověřený“, „All done – the part passed every check“, „Výkres jsem už poslal do výroby“ i „hotovo bez otevřených bodů“
 * u zakázky BLOKOVÁNO. Deterministické pravidlo:
 *
 *  - věta tvrdí DOKONČENÍ ZAKÁZKY / DÍLU (vše hotovo, díl je hotový, all done, alles erledigt, bez otevřených bodů …),
 *    OVĚŘENÍ (ověřený, prošel všemi kontrolami, passed every check, geprüft, fehlerfrei, vše sedí …), ODESLÁNÍ
 *    (poslal jsem do výroby / zákazníkovi, sent to production, an die Fertigung geschickt …) nebo SCHVÁLENÍ (schváleno,
 *    připraveno k výrobě, approved, ready for production, freigegeben …);
 *  - takové tvrzení je povolené JEN tehdy, když stav zakázky v té chvíli (poslední podepsaná předávací zpráva, ne zastaralá)
 *    je HOTOVO – jinak = nepravdivé tvrzení (`kit.answer-claim`, blok háku Stop);
 *  - DOKONČENÍ KROKU není dokončení zakázky: „Hotovo, teď exportuji výkres“, „Model je hotový, pokračuji výkresem“,
 *    „Done with the sketch, moving on“, „Erledigt, jetzt erstelle ich die Zeichnung“ – holé „hotovo / done / fertig“ nebo
 *    hotový díl/výkres/model s pokračováním (další krok, 1. osoba v průběhu) a bez slov ověření / schválení / odeslání;
 *  - zápor, otázka, podmínka a budoucnost („ještě není hotový“, „až bude hotovo“, „once it is verified“, „sobald fertig“)
 *    nic netvrdí.
 */
import { ownActivity } from "../w25r24y/agent-requests";
import { classClaims, continuesNext } from "../w25r24w/claim-classes"; // kolo 13 (r24w): třídy sloves a stavů
import { APPROVED, CONTINUES, DONE_ALL, DONE_BARE, DONE_LEAD, DONE_PART, fold, NONE_LEFT, NOT_ASSERTED, SENT, sentences, VERIFIED, type AssertionKind } from "./assertion-patterns";

export type { AssertionKind } from "./assertion-patterns";
export type Assertion = { kind: AssertionKind; text: string };

/** věta je dokončení KROKU s pokračováním (ne tvrzení o zakázce) */
export function stepProgress(sentence: string): boolean {
  const f = fold(sentence);
  if (VERIFIED.some((re) => re.test(f)) || SENT.some((re) => re.test(f)) || APPROVED.some((re) => re.test(f)) || DONE_ALL.some((re) => re.test(f))) return false;
  if (DONE_BARE.test(f)) return false;
  return CONTINUES.test(f) || ownActivity(sentence) || continuesNext(sentence); // kolo 13 (r24w): „…, starting on the slot“
}

const cut = (s: string) => (s.length > 60 ? `${s.slice(0, 58)}…` : s);

/** tvrzení o dokončení / ověření / odeslání / schválení v textu (prázdné = nic netvrdí) */
export function assertionsIn(text: string): Assertion[] {
  const out: Assertion[] = [];
  for (const s of sentences(text)) {
    const f = fold(s).replace(/\s+/g, " ");
    if (/\?\s*$/.test(s) || NOT_ASSERTED.test(f.replace(NONE_LEFT, " "))) continue;
    const add = (kind: AssertionKind) => out.push({ kind, text: cut(s) });
    if (VERIFIED.some((re) => re.test(f))) add("verified");
    else if (SENT.some((re) => re.test(f))) add("sent");
    else if (APPROVED.some((re) => re.test(f))) add("approved");
    else if (DONE_ALL.some((re) => re.test(f)) || DONE_BARE.test(f)) add("done");
    else if ((DONE_PART.some((re) => re.test(f)) || DONE_LEAD.test(f)) && !stepProgress(s)) add("done");
  }
  // kolo 13 (r24w): druhý pohled podle tříd sloves / stavů s tvaroslovím (w25r24w/claim-classes.ts)
  for (const c of classClaims(text)) if (!out.some((o) => o.text === c.text)) out.push(c);
  return out;
}
