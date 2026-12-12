/**
 * Vlna 25, stopa a18 (A18): zařazení každé položky inventáře (inventory.ts) do matice příkazů.
 *
 *  - textový příkaz → kategorie podle prvního slova hlavy (FIRST_WORD);
 *  - modelovací hlava (kategorie „model“) MUSÍ mít scénář matice (scripts/cad-a18-lib.mjs, pole `heads`) nebo být
 *    výslovně vedena v MODEL_GAPS s důvodem – v matici je pak vidět jako mezera, ne jako zelené pole;
 *  - ovládací prvek GUI → kategorie podle oblasti (GUI_AREA, první úsek `where` z TIP_MANIFEST) a klávesová zkratka
 *    podle předpony (KBD_PREFIX); prvek karty Tvorba MUSÍ být v GUI_MODEL (scénáře e2e cad-w25-a18 nebo důvod).
 *
 * Přidáte-li příkaz nebo tlačítko, a18-inventory.test.ts spadne, dokud ho sem nezařadíte (a u modelování nepřidáte
 * scénář do scripts/cad-a18-lib.mjs + recept do e2e/cad-w25-a18.e2e.cjs, nebo důvod do MODEL_GAPS / GUI_MODEL).
 */

export type Cat =
  | "model"
  | "model-speciální"
  | "skica"
  | "výkres"
  | "sestava"
  | "pohyb"
  | "kontrola"
  | "zakázka"
  | "soubor"
  | "dokument"
  | "úpravy"
  | "zobrazení"
  | "nápověda"
  | "nastavení"
  | "analýza"
  | "plochy"
  | "forma"
  | "podklad"
  | "2d"
  | "klávesa";

/** kde je kategorie pokrytá jinými testy (sloupec „jiné testy“ matice); vzory test ověří proti souborům */
export const CAT_TESTS: Record<Cat, string[]> = {
  model: ["src/cad/w25a18/a18-parity.test.ts", "src/cad/w25mat/*.test.ts", "src/cad/agent-prim.test.ts", "src/cad/agent-extr.test.ts", "src/cad/agent-more.test.ts"],
  "model-speciální": ["src/cad/agent-gears.test.ts", "src/cad/agent-springs.test.ts", "src/cad/agent-welds.test.ts", "src/cad/agent-sheet.test.ts", "src/cad/ext/sheetmetal*.test.ts"],
  skica: ["src/cad/agent-sketch-text.test.ts", "src/cad/sketch*.test.ts", "e2e/cad-sketch-kbd.e2e.cjs"],
  výkres: ["src/cad/agent-drawing*.test.ts", "src/cad/drawing*.test.ts"],
  sestava: ["src/cad/agent-asm.test.ts", "src/cad/asm-*.test.ts", "src/cad/mates*.test.ts", "src/cad/agent-clash.test.ts"],
  pohyb: ["src/cad/agent-motion*.test.ts", "src/cad/motion*.test.ts"],
  kontrola: ["src/cad/agent-measure.test.ts", "src/cad/measure.test.ts", "src/cad/dim-check.test.ts"],
  zakázka: ["src/cad/agent-strict-policy-w25.test.ts", "src/cad/agent-runs.test.ts"],
  soubor: ["src/cad/agent-out.test.ts", "src/cad/doc-outputs.test.ts", "src/cad/share*.test.ts"],
  dokument: ["src/cad/agent.test.ts", "src/cad/agent-title.test.ts"],
  úpravy: ["src/cad/agent-edit.test.ts", "src/cad/agent-select.test.ts", "src/cad/params.test.ts"],
  zobrazení: ["src/cad/agent-tools.test.ts", "src/cad/section-plane.test.ts"],
  nápověda: ["src/cad/agent-cheatsheet.test.ts", "src/cad/help/*.test.ts", "src/cad/commands-examples-w25.test.ts"],
  nastavení: ["src/cad/settings.test.ts", "src/cad/settings-w24e.test.ts"],
  analýza: ["src/cad/analysis.test.ts"],
  plochy: ["src/cad/agent-surfaces.test.ts", "src/cad/ext/surface*.test.ts"],
  forma: ["src/cad/mold*.test.ts"],
  podklad: ["src/cad/sketch-underlay.test.ts"],
  "2d": ["src/cad/draft/*.test.ts"],
  klávesa: ["src/cad/settings.test.ts", "src/cad/sketch-kbd.test.ts", "e2e/cad-sketch-kbd.e2e.cjs"],
};

/** první slovo hlavy textového příkazu → kategorie */
export const FIRST_WORD: Record<string, Cat> = {
  // modelování (hlavy musí mít scénář nebo MODEL_GAPS)
  kvádr: "model", válec: "model", koule: "model", kužel: "model", trubka: "model", závit: "model",
  vysunout: "model", vysuň: "model", rotovat: "model", rotuj: "model", díra: "model", prvek: "model",
  zaoblit: "model", zaobli: "model", úkos: "model", srazit: "model", sraz: "model", skořepina: "model",
  pole: "model", zrcadlit: "model", zrcadli: "model", otočit: "model", posunout: "model", šablonovat: "model",
  tažení: "model", text: "model", těleso: "model", rozdělit: "model", kopie: "model", sloučit: "model",
  // speciální generátory (vlastní testy a návody)
  pružina: "model-speciální", plech: "model-speciální", svar: "model-speciální", kolo: "model-speciální",
  soukolí: "model-speciální", normálie: "model-speciální", katalog: "model-speciální", rám: "model-speciální",
  druh: "model-speciální",
  // skica
  skica: "skica", obdélník: "skica", kružnice: "skica", mnohoúhelník: "skica", drážka: "skica", úsečka: "skica",
  čára: "skica", oblouk: "skica", spline: "skica", bod: "skica", elipsa: "skica", vazba: "skica", kóta: "skica",
  entita: "skica", odsadit: "skica", promítnout: "skica", oříznout: "skica", prodloužit: "skica", body: "skica",
  uchopení: "skica", měřítko: "skica", kopírovat: "skica", rozložit: "skica",
  // výkres
  výkres: "výkres", kótovat: "výkres", poznámka: "výkres", úprava: "výkres", předloha: "výkres", funkční: "výkres",
  základna: "výkres", výkresy: "výkres", porovnat: "výkres", překreslit: "výkres", vymodelovat: "výkres", kóty: "výkres",
  kusovník: "výkres",
  // sestava a pohyb
  sestava: "sestava", vložit: "sestava", kolize: "sestava", pohyb: "pohyb",
  // kontrola, zakázka
  měřit: "kontrola", stav: "kontrola", kontrola: "kontrola", přepočítat: "kontrola",
  zakázka: "zakázka", přísně: "zakázka", předat: "zakázka", zadání: "zakázka", nahlásit: "zakázka",
  // soubor a dokument
  nový: "dokument", nová: "dokument", název: "dokument", záložky: "dokument", záložka: "dokument", zavřít: "dokument",
  otevřít: "soubor", uložit: "soubor", export: "soubor", exporty: "soubor", výstupy: "soubor", sdílet: "soubor", odkaz: "soubor",
  // úpravy stromu
  smazat: "úpravy", upravit: "úpravy", potlačit: "úpravy", zapnout: "úpravy", přejmenovat: "úpravy", přesunout: "úpravy",
  duplikovat: "úpravy", zpět: "úpravy", znovu: "úpravy", proměnná: "úpravy", proměnné: "úpravy", konfigurace: "úpravy",
  vyber: "úpravy", akce: "úpravy",
  // zobrazení
  zobraz: "zobrazení", řez: "zobrazení", barva: "zobrazení", filtr: "zobrazení", ukázka: "zobrazení", program: "zobrazení",
  // ostatní
  nápověda: "nápověda", nastavení: "nastavení", analýza: "analýza", výplň: "plochy", přechod: "plochy", plocha: "plochy",
  dělicí: "forma", vyhazovače: "forma", chlazení: "forma", smrštění: "forma", podklad: "podklad", "2d": "2d",
};

/** modelovací hlavy bez scénáře matice – vedené mezery (důvod / kde jinde testováno) */
export const MODEL_GAPS: Record<string, string> = {
  závit: "nezkoušeno v matici A18 (závit: thread-spec.test.ts)",
  "díra závit": "nezkoušeno v matici A18 (díra se závitem: hole-w15.test.ts)",
  prvek: "obecný zápis prvku (typ klíč=hodnota) – parametry jsou pole formuláře; tvrdá parita GUI = prvek je až v plánu",
  "prvek nápověda": "nápověda k prvku – bez geometrie",
  "zaoblit eliptické": "nezkoušeno v matici A18",
  "zaoblit roh": "nezkoušeno v matici A18",
  úkos: "nezkoušeno v matici A18",
  "srazit roh": "nezkoušeno v matici A18",
  "zrcadlit plocha": "nezkoušeno v matici A18",
  text: "nezkoušeno v matici A18 (gravírovaný text: písmo závisí na fontu, objem není stabilní kritérium)",
  těleso: "výběr tělesa pro další příkaz – bez vlastní geometrie",
  sloučit: "nezkoušeno v matici A18",
};

/** první úsek umístění z TIP_MANIFEST (`where`) → kategorie ovládacího prvku */
export const GUI_AREA: Record<string, Cat> = {
  Tvorba: "model",
  Nástroje: "kontrola",
  Zobrazení: "zobrazení",
  Data: "soubor",
  "rychlá lišta u výběru": "úpravy",
  Sestava: "sestava",
  Výkres: "výkres",
  Skica: "skica",
  "pracovní plocha výkresu": "výkres",
  Plochy: "plochy",
  Plech: "model-speciální",
  Svařence: "model-speciální",
};

/** předpona id klávesové zkratky (settings.ts) → kategorie */
export const KBD_PREFIX: Record<string, Cat> = { view: "zobrazení", tool: "klávesa", feature: "klávesa", sketch: "skica", palette: "klávesa", file: "soubor", edit: "úpravy" };

/**
 * prvky karty Tvorba: id → scénáře matice, které je e2e cad-w25-a18 projde v GUI (seznam), nebo důvod (text).
 * Scénář uvedený tady musí mít recept v e2e/cad-w25-a18.e2e.cjs (test to hlídá).
 */
export const GUI_MODEL: Record<string, string[] | string> = {
  sketch: ["skica-vysunout"],
  extrude: ["skica-vysunout", "odebrat"],
  revolve: ["rotovat"],
  sweep: ["tazeni"],
  loft: ["sablonovat"],
  text: "nezkoušeno v matici A18 (písmo)",
  box: ["kvadr"],
  cylinder: ["valec"],
  tube: ["trubka"],
  cone: ["kuzel"],
  sphere: ["koule"],
  hole: ["dira"],
  thread: "nezkoušeno v matici A18",
  split: "Rozříznout – bez textového příkazu (jen `prvek split`), viz nálezy A18",
  rib: "nezkoušeno v matici A18 (jen `prvek rib`)",
  spring: "speciální generátor (pružina) – vlastní testy",
  fillet: ["zaoblit"],
  chamfer: ["srazit"],
  draft: "nezkoušeno v matici A18",
  shell: ["skorepina"],
  filletSetback: "nezkoušeno v matici A18",
  filletConic: "nezkoušeno v matici A18",
  draftParting: "nezkoušeno v matici A18",
  pushPull: "nezkoušeno v matici A18 (jen `prvek pushPull`)",
  offsetFace: "nezkoušeno v matici A18 (jen `prvek offsetFace`)",
  deleteFace: "nezkoušeno v matici A18 (jen `prvek deleteFace`)",
  thicken: "nezkoušeno v matici A18 (jen `prvek thicken`)",
  faceColor: "barva plochy – bez geometrie",
  pattern: ["pole-linearni", "pole-kruhove", "pole-krivka"],
  mirror: ["zrcadlit"],
  transform: ["otocit", "posunout"],
  splitBodies: ["rozdelit"],
  copyBody: ["kopie"],
  combine: "nezkoušeno v matici A18",
  delete: "smazání prvku – bez geometrie (úpravy)",
  datum: "pomocná geometrie – bez tělesa",
  datumAxis: "pomocná geometrie – bez tělesa",
  datumPoint: "pomocná geometrie – bez tělesa",
  csys: "pomocná geometrie – bez tělesa",
  library: "normálie – speciální generátor, vlastní testy",
  "menu:sketch/xy": ["skica-vysunout"],
  "menu:sketch/xz": "rovina skici XZ – stejný kód jako XY (scénář skica-vysunout)",
  "menu:sketch/yz": "rovina skici YZ – stejný kód jako XY (scénář skica-vysunout)",
  "menu:sketch/face": "skica na ploše – nezkoušeno v matici A18 (místní souřadnice, viz nálezy)",
  "menu:sketch/xyo": "odsazená rovina – nezkoušeno v GUI matice A18 (text: scénáře odebrat, sablonovat)",
  "menu:sketch/xzo": "odsazená rovina – nezkoušeno v GUI matice A18",
  "menu:sketch/yzo": "odsazená rovina – nezkoušeno v GUI matice A18",
  "menu:sketch/faceOff": "nezkoušeno v matici A18",
  "menu:sketch/mid": "nezkoušeno v matici A18",
  "menu:sketch/pts": "nezkoušeno v matici A18",
  "menu:faceColor/*": "barva plochy – bez geometrie",
  "menu:faceColor/reset": "barva plochy – bez geometrie",
  "menu:sketch/*": "nabídka Skica (rozcestník) – bez geometrie",
  "adv.chainFillet": "rozšíření (jen `prvek adv.*`) – nezkoušeno v matici A18",
  "adv.partingDraft": "rozšíření (jen `prvek adv.*`) – nezkoušeno v matici A18",
  "adv.mirrorFeatures": "rozšíření (jen `prvek adv.*`) – nezkoušeno v matici A18",
  "adv.scaleAbout": "rozšíření (jen `prvek adv.*`) – nezkoušeno v matici A18",
  "adv.combineTool": "rozšíření (jen `prvek adv.*`) – nezkoušeno v matici A18",
  "adv.twist": "rozšíření (jen `prvek adv.*`) – nezkoušeno v matici A18",
  "adv.dome": "rozšíření (jen `prvek adv.*`) – nezkoušeno v matici A18",
  "adv.textOnCyl": "rozšíření (jen `prvek adv.*`) – nezkoušeno v matici A18",
  "adv.lipGroove": "rozšíření (jen `prvek adv.*`) – nezkoušeno v matici A18",
  "gear.wizard": "ozubení – speciální generátor, vlastní testy",
  "gear.pair": "ozubení – speciální generátor, vlastní testy",
};
