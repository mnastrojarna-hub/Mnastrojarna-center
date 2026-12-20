/**
 * Kolo 19 vlny 25, stopa „vstup“ – N19-07: rozsah pozic / identifikátorů „C11–C13“ není označení materiálu.
 *
 * Kontrola údajů razítka (drawing-notes-rules.ts `titleDataIn`) hledá označení oceli vzorem `C[1-9]\d{1,2}` (C15, C45 …),
 * takže číslo komponenty „C11–C13“ (pozice C11 až C13, typografická pomlčka) dostalo ✗ drawing.note-title-data „obsahuje
 * materiál“ a agent musel číslo přepsat na „C-11“. Kolo 18 vyřešilo samotné „C01“; rozsah se stejnou předponou na obou
 * stranách (spojovník, en dash –, em dash —, figure dash ‒, „až“, „..“) je identifikátor – před kontrolou materiálu se
 * vynechá. Samotné „C45“ zůstává materiálem.
 */
const RANGE_RE = /\b([A-Z]{1,3})(\d{2,4})\s*(?:[-‐‑‒–—]|\.\.|až|to|bis)\s*\1?(\d{2,4})\b/gu;

/** text bez rozsahů pozic se stejnou předponou („C11–C13“, „P1..P4“, „K2 až K5“) */
export function withoutPosRanges(text: string): string {
  return text.replace(RANGE_RE, (m, _p: string, a: string, b: string) => (Number(b) > Number(a) ? " " : m));
}
