/**
 * Vlna 25 kolo 14 (stopa r24v, nález ověření kola 13 R24 bod 1 – planý blok „Teď přidávám poznámku o materiálu na výkres.“):
 * slovo za „materiál / material / Werkstoff“ je ÚDAJ materiálu jen tehdy, když vypadá jako označení – obsahuje číslici
 * (1.0503, S235JR, EN AW-6082, AlMg3), je obecnou třídou (ocel, steel, Stahl …) nebo známým plastem (POM-C, PEEK, PA6 …).
 * Předložka ani podstatné jméno („materiálu na“, „material note“, „Werkstoff auf“) údaj není – fakt-detektor ho nebere.
 */
const fold = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

const CLASS = /^(?:ocel\w*|steel|stahl|nerez\w*|stainless|edelstahl|nirosta|hlinik\w*|alumin\w*|alu|mosaz\w*|brass|messing|med|medi|copper|kupfer|titan\w*|plast\w*|kunststoff|litin\w*|guss\w*|bronz\w*)$/;
const PLASTIC = /^(?:pom(?:-?[ch])?|peek|pa\d*|pe(?:-?hd|-?uhmw)?|pp|pvc|ptfe|abs|pc|pmma|pet|pei|pps|pvdf|ertacetal|delrin|teflon|nylon|polyamid\w*|polyacetal)$/;

/** hodnota za slovem „materiál“ je označení materiálu (ne předložka / jiné slovo) */
export function materialValue(v: string): boolean {
  const f = fold(v).trim();
  if (!f) return false;
  if (/\d/.test(f)) return true;
  const first = f.split(/\s+/)[0];
  return CLASS.test(first) || PLASTIC.test(first);
}
