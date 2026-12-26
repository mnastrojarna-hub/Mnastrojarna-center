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

/**
 * jmenovitá hodnota těsně před ± („24,5 ±0,05“, „Ø12 ±0,02“, „30° ±0,2°“, „díry 1 ±0,02“) – tolerance jednoho rozměru nebo úhlu
 * (vlna 26, hlášení z fronty); slova o nepředepsaných rozměrech před ní z ní dělají zase obecnou („nekótované 6–30 ±0,2“)
 */
const NOMINAL_RE = /\d\s*(?:°|mm|µm)?\s*[′″'"]?\s*$/;
const GENERAL_RE = /nep[řr]edepsan|nek[óo]tovan|netolerovan|voln[ée]|obecn|v[šs]echn|v[šs]ech|ostatn|tol\.|iso|allgemein|freima|untoleriert|unbema|alle\b|general|unspecified|untoleranced|\ball\b|other/i;

/** text před ± obsahuje označení konkrétní veličiny nebo jmenovitou hodnotu → tolerance je lokální, ne obecná */
export function localTolRef(seg: string): boolean {
  const at = seg.search(/±|(?:^|\s)\+\s*\d/);
  if (at <= 0) return false;
  if (NOMINAL_RE.test(seg.slice(0, at)) && !GENERAL_RE.test(seg.slice(0, at))) return true;
  const head = seg.slice(0, at).replace(/[,;:()/]+/g, " ");
  return head
    .split(/\s+/)
    .filter(Boolean)
    .some((w) => SYMBOL_RE.test(w) && !FILLER_1.has(w.toLowerCase()));
}
