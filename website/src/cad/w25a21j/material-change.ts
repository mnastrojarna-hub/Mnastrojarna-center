/**
 * Vlna 25 kolo 13 (A21, stopa a21j – ověření kola 12, d11): ZMĚNA MATERIÁLU v zadání („Switch the material to stainless
 * 1.4301“, „Materiál změnit na 1.4301“, „Werkstoff jetzt 1.4301 statt S235“). Model bez materiálu je proti výslovné změně
 * NESHODA (dřív jen „doplněno agentem“ → K POTVRZENÍ, čtené nepřímo). Materiál jen uvedený v popisu dílu („Destička
 * z hliníku EN AW-6082“) a model bez materiálu zůstává K POTVRZENÍ (kolo 9). Čistá funkce; napojení jedním řádkem
 * v w25a21f/brief-material.ts.
 */
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

const MAT = /(?<![\p{L}])(?:materi\w*|werkstoff\w*|ocel\w*|nerez\w*|hlinik\w*|steel|stainless|alumin\w*|stahl\w*|edelstahl\w*|messing|mosaz\w*|brass|bronz\w*|kupfer|med\w*|copper|plast\w*|kunststoff\w*)(?![\p{L}])/u;
const CHANGE = /(?<![\p{L}])(?:switch\w*|chang\w*|replac\w*|instead|zmen\w*|zmen|nahrad\w*|misto|namisto|nove|nyni|ander\w*|wechsel\w*|statt|anstatt|ersetz\w*|nun|jetzt|neu)(?![\p{L}])/u;

/** zadání materiál výslovně MĚNÍ (věta se slovem materiálu a slovem změny) */
export function materialIsChange(texts: readonly string[]): boolean {
  return texts.some((t) => t.split(/(?<=[.;!?])\s+|\n+/).some((s) => MAT.test(fold(s)) && CHANGE.test(fold(s))));
}
