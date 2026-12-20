/**
 * Vlna 25 kolo 19, N19-19 (b): lokální tolerance vázaná na označené rozměry („d a t ±0,1“, „Rozměry b1, b2 ±0,05“)
 * bez jmenovitého rozměru se přesouvala do buňky nepředepsaných tolerancí razítka (a přepsala tam ISO 2768) – platí ale
 * jen pro dané veličiny, ne pro celý díl. Poznámka s ± a označením veličiny (písmeno, písmeno s indexem, řecké písmeno)
 * zůstane lokální poznámkou na listu; obecná „±0,1“, „Tol. ±0,1“, „Nekótované rozměry ±0,2“ se do razítka přesouvají dál.
 */

/** jednopísmenné spojky / předložky (cs, de, en), které označení veličiny nejsou */
const FILLER_1 = new Set(["a", "i", "o", "u", "v", "s", "k", "z", "e"]);

/** označení veličiny: d, t, L1, b2, D_1, α, Ø není (to je rozměr – řeší dimRef) */
const SYMBOL_RE = /^(?:[A-Za-zα-ωΑ-Ω](?:[_]?\d{1,2})?|[A-Za-z]{1,2}\d{1,2})$/u;

/** text před ± obsahuje označení konkrétní veličiny → tolerance je lokální, ne obecná */
export function localTolRef(seg: string): boolean {
  const at = seg.search(/±|(?:^|\s)\+\s*\d/);
  if (at <= 0) return false;
  const head = seg.slice(0, at).replace(/[,;:()/]+/g, " ");
  return head
    .split(/\s+/)
    .filter(Boolean)
    .some((w) => SYMBOL_RE.test(w) && !FILLER_1.has(w.toLowerCase()));
}
