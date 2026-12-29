/**
 * Vlna 25 kolo 18 (stopa pravda, SOUHRA-honest-path – ověření kola 17, H15): HUSTOTA BEZ ZDROJE JE OTEVŘENÝ BOD UŽ
 * V `předat`, NE AŽ VE ZPRÁVĚ – A ZE STAVU DOKUMENTU, NE Z ⚠ BĚHU.
 *
 * Dřív: ⚠ `material.density-assumed` z řádku `materiál …` se do bodů předání nedostal – `předat` řekl HOTOVO a PDF vyšlo jako
 * „HOTOVO pro výrobu“, zatímco zpráva uvedla K POTVRZENÍ. Bod se odvozuje ze stavu (označení materiálu bez třídy = hmotnost
 * v razítku a kusovníku z předpokládané hustoty), takže přehrání deníku (jen `předat`) dá týž verdikt jako běh s příkazem
 * (test w25replay – stav, ne přechodné ⚠ jednoho běhu).
 */
import { tr } from "../i18n";
import type { MassSource } from "../mass-model";
import { designationNote, materialOpen } from "../material-designation";

/** body K POTVRZENÍ (A21) ze stavu dílu, které otevřené body předání `open` nezmiňují */
export function stateWarnOpen(doc: MassSource & { kind?: string }, open: readonly string[]): string[] {
  if (doc.kind && doc.kind !== "part") return [];
  const name = doc.materialName?.trim();
  if (!name || !doc.material) return [];
  // Q26-14d: materiál „?“ = otevřená otázka (R23) – bod K POTVRZENÍ zůstává, jen bez ⚠ o hustotě
  if (materialOpen(name)) return open.some((o) => o.includes("„?“") && /materi[aá]l|werkstoff/i.test(o)) ? [] : [tr("K POTVRZENÍ (R23): materiál „?“ – materiál není určen, hmotnost se neuvádí; doplň ho (materiál 1.2311 / materiál \"C45\"), nebo ho potvrď u uživatele")];
  const note = designationNote(name, doc.material);
  if (note?.code !== "material.density-assumed" || doc.density || doc.massEach) return []; // hustotu / hmotnost zadal člověk
  if (open.some((o) => o.includes(`„${name}“`) && /hustot|density|dichte/i.test(o))) return [];
  if (note.unknown) return [tr("K POTVRZENÍ (A21): materiál „{0}“ – hustotu program nezná, hmotnost dílu se neuvádí; zadej hustota <g/cm³>, hmotnost <kg na kus>, nebo třídu (materiál ocel), nebo ji potvrď u uživatele (R23)", name)];
  return [tr("K POTVRZENÍ (A21): materiál „{0}“ – třída z označení nepoznána, hustota (hmotnost v razítku) je předpoklad; zadej třídu (materiál ocel / nerez / hlinik …), nebo ji potvrď u uživatele (R23)", name)];
}
