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
  "model-speciální": ["src/cad/agent-gears.test.ts", "src/cad/agent-springs.test.ts", "src/cad/agent-welds.test.ts", "src/cad/agent-sheet.test.ts", "src/cad/w27rozvin/*.test.ts", "src/cad/ext/sheetmetal*.test.ts"],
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
  kvádr: "model", válec: "model", koule: "model", kužel: "model", trubka: "model", nhranol: "model", jehlan: "model", klín: "model", prstenec: "model", závit: "model",
  vysunout: "model", vysuň: "model", rotovat: "model", dopojit: "skica", rotuj: "model", díra: "model", prvek: "model",
  zaoblit: "model", zaobli: "model", úkos: "model", srazit: "model", sraz: "model", skořepina: "model",
  pole: "model", zrcadlit: "model", zrcadli: "model", otočit: "model", posunout: "model", šablonovat: "model",
  tažení: "model", text: "model", těleso: "model", umístit: "model", odečíst: "model", rozdělit: "model", kopie: "model", sloučit: "model", rozříznout: "model",
  // speciální generátory (vlastní testy a návody)
  pružina: "model-speciální", plech: "model-speciální", rozvin: "model-speciální", svar: "model-speciální", kolo: "model-speciální",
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
  měřit: "kontrola", měřicí: "kontrola", naměřeno: "kontrola", stav: "kontrola", kontrola: "kontrola", ukázat: "kontrola", přepočítat: "kontrola", vyrobitelnost: "kontrola", pevnost: "kontrola", výpočty: "kontrola", souběh: "kontrola", tisk: "kontrola", potrubí: "kontrola", řemenový: "kontrola", převod: "kontrola", hydraulika: "kontrola", teplo: "kontrola", tunel: "kontrola", proudění: "kontrola", pneumatika: "kontrola", obvod: "kontrola", drak: "sestava", součinitele: "kontrola", zatížení: "kontrola", soustava: "kontrola", let: "kontrola", kabina: "kontrola", stroj: "kontrola", podmínka: "výkres", podmínky: "výkres", tolerance: "výkres", barvy: "výkres", barevná: "výkres", bez: "výkres",
  zakázka: "zakázka", přísně: "zakázka", předat: "zakázka", zadání: "zakázka", nahlásit: "zakázka",
  // soubor a dokument
  materiál: "dokument", nový: "dokument", nová: "dokument", název: "dokument", hustota: "dokument", záložky: "dokument", záložka: "dokument", zavřít: "dokument",
  otevřít: "soubor", uložit: "soubor", export: "soubor", exporty: "soubor", výstupy: "soubor", aktualizovat: "soubor", rodina: "soubor", sdílet: "soubor", odkaz: "soubor", mezipaměť: "soubor",
  // úpravy stromu
  smazat: "úpravy", upravit: "úpravy", potlačit: "úpravy", zapnout: "úpravy", přejmenovat: "úpravy", přesunout: "úpravy",
  duplikovat: "úpravy", zpět: "úpravy", znovu: "úpravy", proměnná: "úpravy", proměnné: "úpravy", konfigurace: "úpravy",
  vyber: "úpravy", akce: "úpravy", strom: "úpravy",
  // zobrazení
  zobraz: "zobrazení", řez: "zobrazení", barva: "zobrazení", filtr: "zobrazení", ukázka: "zobrazení", program: "zobrazení",
  // ostatní
  nápověda: "nápověda", nastavení: "nastavení", analýza: "analýza", výplň: "plochy", přechod: "plochy", plocha: "plochy",
  dělicí: "forma", vyhazovače: "forma", chlazení: "forma", smrštění: "forma", podklad: "podklad", "2d": "2d",
};

/** modelovací hlavy bez scénáře matice – vedené mezery (důvod / kde jinde testováno) */
export const MODEL_GAPS: Record<string, string> = {
  "trubka stav": "výpis tabulky ohybů, tvar nemění – ověřuje w28trubky a e2e cad-w28-trubky",
  "trubka kontrola": "kontrola výroby, tvar nemění – ověřuje w28trubky/vypocty.test.ts a e2e cad-w28-trubky",
  "trubka csv": "soubor pro ohýbačku, tvar nemění – ověřuje w28trubky a e2e cad-w28-trubky",
  "trubka rozvin": "rozvin a šablony do souboru, tvar nemění – ověřuje w28trubky/jadro.test.ts a e2e cad-w28-trubky",
  "těleso aktualizovat": "potřebuje druhý otevřený díl, který se mezitím změnil – ověřuje w27tvary/bodies-text.test.ts a e2e cad-w27-telesa",
  // kolo 9 (a18b): všech 12 dřívějších mezer (závit, díra závit, prvek, prvek nápověda, zaoblit eliptické, zaoblit roh,
  // úkos, srazit roh, zrcadlit plocha, text, těleso, sloučit) má scénář v scripts/cad-a18-lib-b.mjs
};

/** první úsek umístění z TIP_MANIFEST (`where`) → kategorie ovládacího prvku */
export const GUI_AREA: Record<string, Cat> = {
  Tvorba: "model",
  Tělesa: "model",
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
  extrude: ["skica-vysunout"],
  extrudeCut: ["odebrat"],
  revolve: ["rotovat"],
  revolveCut: "vlna 26 (UI26-07): varianta tlačítka Rotovat s předvolbou Odebrat – e2e cad-w25-mat krok „rotací vyříznout“ (GUI = text)",
  sweep: ["tazeni"],
  loft: ["sablonovat"],
  text: ["text", "adv-textoncyl"],
  box: ["kvadr"],
  cylinder: ["valec"],
  tube: ["trubka"],
  cone: ["kuzel"],
  sphere: ["koule"],
  "prim.prism": ["nhranol"],
  "prim.pyramid": ["jehlan"],
  "prim.wedge": ["klin"],
  "prim.torus": ["prstenec"],
  "tube.bent": ["trubka-ohybana"],
  hole: ["dira", "dira-zavit"],
  holeCircle: "vlna 26 (AU26-06): dialog Díry na kružnici – e2e cad-w26-menu (PC i telefon), src/cad/w26menu/panel-cmd.kernel.test.ts",
  thread: ["zavit"],
  split: ["rozriznout"],
  rib: ["zebro"],
  spring: ["pruzina"],
  fillet: ["zaoblit", "teleso"],
  chamfer: ["srazit"],
  draft: ["ukos"],
  shell: ["skorepina"],
  filletSetback: ["zaoblit-setback"],
  filletConic: ["zaoblit-elipticke"],
  draftParting: ["ukos-delici"],
  pushPull: ["pushpull"],
  offsetFace: ["offsetface"],
  deleteFace: ["deleteface"],
  thicken: ["thicken"],
  // kolo 9 (a18b): barva je jen vzhled (žádný objem/plochy/hrany) a v CLI je app-only – proto mimo matici; GUI = window.mcad.run
  // ověřuje e2e cad-w25-a18 blok FC (doc.faceColors po „● Červená“ = `barva plochy F1 #e03930`, „Výchozí barva“ = `… výchozí`)
  faceColor: "barva plochy – jen vzhled bez geometrie, CLI app-only; GUI = window.mcad ověřuje e2e cad-w25-a18 blok FC",
  pattern: ["pole-linearni", "pole-kruhove", "pole-krivka"],
  mirror: ["zrcadlit", "zrcadlit-plocha"],
  transform: ["otocit", "posunout"],
  splitBodies: ["rozdelit"],
  copyBody: ["kopie"],
  combine: ["slouceni"],
  "body.insert": "potřebuje druhou otevřenou kartu nebo soubor – klik na PC i telefonu ověřuje e2e cad-w27-telesa, text bodies-text.test.ts",
  "menu:body.insert/body-file": "položka nabídky Vložit díl – klik ověřuje e2e cad-w27-telesa (pc-zdroj)",
  "menu:body.insert/body-library": "položka nabídky Vložit díl – klik ověřuje e2e cad-w27-telesa (pc-zdroj)",
  "menu:body.insert/*": "položka nabídky Vložit díl – klik ověřuje e2e cad-w27-telesa (pc-zdroj)",
  "body.place": ["umistit"],
  "body.move": ["posunout"],
  "body.add": ["slouceni"],
  "body.cut": ["odecist"],
  "body.intersect": ["slouceni"],
  "body.copy": ["kopie"],
  "body.pattern": ["pole-celeho"],
  "body.mirror": ["zrcadlit"],
  "body.scale": "pole Měřítko prvku Přesunout / otočit – klik ověřuje e2e cad-w27-telesa",
  "body.delete": ["smazat-teleso"],
  delete: ["smazat"],
  datum: ["datum"],
  datumAxis: ["osa"],
  datumPoint: ["bod"],
  csys: ["csys"],
  library: ["normalie"],
  "menu:sketch/xy": ["skica-vysunout"],
  "menu:sketch/xz": ["skica-xz"],
  "menu:sketch/yz": ["skica-yz"],
  "menu:sketch/face": ["skica-plocha"],
  "menu:sketch/xyo": ["skica-xyo"],
  "menu:sketch/xzo": ["skica-xzo"],
  "menu:sketch/yzo": ["skica-yzo"],
  "menu:sketch/faceOff": ["skica-plocha-odsazeni"],
  "menu:sketch/mid": ["skica-stredni"],
  "menu:sketch/pts":
    "rovina ze 3 vybraných vrcholů – textový jazyk nemá hlavu pro rovinu třemi body (skica bere XY|XZ|YZ, plochu nebo pomocnou rovinu), takže parita text = GUI není definovaná; stejná rovina je dosažitelná přes `pomocná rovina` + `skica rovina \"…\"` (scénář datum)",
  "menu:faceColor/*": "položky palety Barva plochy – jen vzhled, CLI app-only; GUI = window.mcad ověřuje e2e cad-w25-a18 blok FC (● Červená)",
  "menu:faceColor/reset": "Výchozí barva – jen vzhled, CLI app-only; GUI = window.mcad ověřuje e2e cad-w25-a18 blok FC-reset",
  "menu:sketch/*": "nabídka Skica je jen rozcestník – sama nic nevytváří; každá její položka má vlastní řádek výše",
  "adv.chainFillet": ["adv-chainfillet"],
  "adv.partingDraft": ["adv-partingdraft"],
  "adv.mirrorFeatures": ["adv-mirrorfeatures"],
  "adv.scaleAbout": ["adv-scaleabout"],
  "adv.combineTool": ["adv-combinetool"],
  "adv.twist": ["adv-twist"],
  "adv.dome": ["adv-dome"],
  "adv.textOnCyl": ["adv-textoncyl"],
  "adv.lipGroove": ["adv-lipgroove"],
  "gear.wizard": ["gear-spur"],
  "gear.pair":
    "soukolí vytváří dvě nové záložky dílů a sestavu – výsledkem není jeden díl s měřitelným objemem v aktivní záložce, takže metriky matice nejsou srovnatelné; soukolí kryje agent-gears.test.ts a scénář gear-spur (stejný generátor kola)",
};
