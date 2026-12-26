/**
 * Vlna 25 kolo 11 (A21, stopa a21h – ověření kola 10, k05 a poctivá cesta CLI de): NĚMECKÉ SLOŽENINY v zadání.
 *
 * „Durchgangsbohrung Ø8“, „zwei Durchgangsbohrungen Ø9“, „Gewindebohrung M8“, „Sackloch Ø6 tief 10“, „Durchgangsloch“,
 * „Bohrungsdurchmesser 8“ se dřív nečetly jako díra (slovo díry je uvnitř složeniny – `\bbohrung` nesedí) → správný model
 * dostal planou žlutou „díra Ø8 – zadání ji nezná“. Složenina se před čtením údajů rozloží na slova, kterým brief-facts.ts
 * rozumí („Bohrungen durch Ø9“, „Gewinde Bohrung M8“, „Bohrung Ø6 tief 10“). Čistá funkce, idempotentní; volá ji
 * `w25a21d/brief-normalize.ts` (jedno místo pro všechny cesty).
 */

/** „Durchgangsbohrung(en)“, „Durchgangsloch / -löcher“ → „Bohrung(en) durch“, „Loch durch“ */
const THROUGH = /(?<![\p{L}])durchgangs?(bohrung(?:en)?|l[oö]ch(?:er)?)(?![\p{L}])/giu;
/** „Sackloch(bohrung)“ = slepá díra → „Bohrung“ (hloubku nese zadání: „tief 10“) */
const BLIND = /(?<![\p{L}])sackl[oö]ch(?:bohrung)?(er|en)?(?![\p{L}])/giu;
/** jiná předpona přilepená k „bohrung“ („Gewindebohrung“, „Passbohrung“, „Stufenbohrung“) → „Gewinde Bohrung“ */
const PREFIX = /(?<![\p{L}])(\p{L}{3,}?)(bohrung(?:en)?)(?![\p{L}])/giu;
/** „Bohrungsdurchmesser 8“, „Bohrungstiefe 10“ → „Bohrung Durchmesser 8“, „Bohrung Tiefe 10“ */
const SUFFIX = /(?<![\p{L}])(bohrung)s(durchmesser|tiefe|abstand)(?![\p{L}])/giu;

export function deCompounds(text: string): string {
  return text
    .replace(THROUGH, (_m, w: string) => `${w} durch`)
    .replace(BLIND, (_m, pl: string | undefined) => (pl ? "Bohrungen" : "Bohrung"))
    .replace(PREFIX, (m, pre: string, w: string) => (/^(?:durch|lochkreis)$/i.test(pre) ? m : `${pre} ${w}`))
    .replace(SUFFIX, (_m, b: string, w: string) => `${b} ${w}`);
}
