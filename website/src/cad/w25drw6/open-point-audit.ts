/**
 * Vlna 25 kolo 15 (stopa drw6, PREDANI-CODEX 4.3, ověření kola 14 kap. 9): revize VŠECH ⚠ kódů, které vedou na stav
 * K POTVRZENÍ, podle pravidla w25msg4/open-point.ts – „otevřený bod k potvrzení není chyba, přísný režim ho nezastaví“.
 *
 * Měřítko: ⚠ je OTEVŘENÝ BOD, když jeho jediným správným vyřešením je rozhodnutí člověka (uživatel / zákazník) nebo stav
 * mimo MNCAD, který agent opravit nesmí ani nemůže – a předání pak končí K POTVRZENÍ. ⚠, které agent opraví příkazem
 * MNCADu (geometrie, kóty, výkres, výstup), zůstává CHYBOU a přísný režim na ní zastaví (STOP).
 *
 * Revize kódů, které stav K POTVRZENÍ zmiňují nebo k němu vedou (codes.ts + code-advice.ts), s rozhodnutím:
 *   handover.pending           otevřený bod – kóty „?“ potvrdí zákazník (R23)                      (kolo 4 / 13)
 *   handover.unsourced         otevřený bod – rozměr bez zdroje potvrdí uživatel (A21)            (kolo 13)
 *   kit.brief-changed          otevřený bod – nové zadání zákazníka (A21)                         (kolo 13)
 *   handover.blocked (agent)   otevřený bod – výslovné BLOKOVÁNO agentem (w25msg3/agent-block.ts)  (kolo 13)
 *   material.density-assumed   otevřený bod – NOVĚ: materiál jen označením, hustota je předpoklad;  (kolo 15)
 *                              třídu / hustotu rozhodne uživatel, agent ji nesmí potichu zvolit
 *   share.link-unverified      otevřený bod – NOVĚ: úložiště nedostupné; rada sama vede na          (kolo 15)
 *                              „předej K POTVRZENÍ s odkazem neověřeným“, agent výpadek neopraví
 *   drawing.output-confirm     ℹ (ne ⚠) – nikdy nezastaví                                          (kolo 4)
 *   drawing.output-working     CHYBA – jiné otevřené body výkresu než „?“; agent je vyřeší
 *   drawing.dim-untoleranced-functional  s „?“ je ℹ (nezastaví), bez „?“ CHYBA – agent doplní toleranci nebo „?“
 *   dim.unjustified            CHYBA – přepsaný text / kóta bez zdroje; agent ji zdůvodní nebo smaže
 *   dim.estimate-consent       ✗ – odhad bez souhlasu je chyba agenta
 *   material.class-conflict    CHYBA – označení × třída si odporují; agent opraví označení / třídu
 *   reference.unverified, drawing.ref-unverified  CHYBA – protokol 1 : 1 má NESHODA / CHYBÍ (oprava modelu nebo „?“)
 *   origin.unverified, origin.not-latest  CHYBA – práce mimo zakázku / stará revize
 */

/** ⚠ kódy, které kolo 15 přidává k otevřeným bodům (OPEN_POINT_CODES v w25msg4/open-point.ts) */
export const DRW6_OPEN_POINTS: readonly string[] = ["material.density-assumed", "share.link-unverified"];

/** kódy revidované jako CHYBA (přísný režim zastaví) – test hlídá, že se do otevřených bodů nedostanou omylem */
export const DRW6_AGENT_FIX: readonly string[] = ["drawing.output-working", "dim.unjustified", "material.class-conflict", "reference.unverified", "drawing.ref-unverified", "origin.unverified", "origin.not-latest", "drawing.dim-untoleranced-functional"];
