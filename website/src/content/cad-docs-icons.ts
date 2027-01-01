/**
 * UI26-06: ikony z téže sady jako v programu u kapitol, oddílů a tabulek návodu. Klíč = id kapitoly, začátek nadpisu nebo
 * první buňky řádku. Test src/cad/w26vzhled/docs-icons.test.ts hlídá, že ikona v sadě je a že klíč v návodu pořád existuje.
 */
export const DOC_CHAPTER_ICONS: Record<string, string> = {
  uvod: "about", "rychly-start": "part", obrazovka: "home", zadavani: "pick-point", skica: "sketch", prvky: "extrude", plochy: "surf-loft", plech: "sheet-base", svarence: "weld-frame",
  knihovna: "library", sestavy: "asm", formy: "moldFrame", vykresy: "drawing", "2d": "draft2d", analyza: "measure", parametry: "variables", soubory: "open", sdileni: "share", nastaveni: "settings",
  zkratky: "help", mobil: "mouse-touchpad", agenti: "assistant", srovnani: "compare", data: "lock", slovnicek: "docs", verze: "recent",
};
/** nadpisy oddílů (začátek textu) */
export const DOC_HEADING_ICONS: Record<string, string> = {
  "Paleta příkazů": "commandSearch", "Ovládání myší": "mouse", "Správce historie": "tree", "Osa (10)": "datumAxis", "Definice roviny": "datum", "Uchopení (11": "magnet", "Úpravy": "trim", "Výběr oknem ve skice": "select",
  "Vysunutí (E)": "extrude", "Rotace": "revolve", "Tažení": "sweep", "Šablonování": "loft", "Text": "text", "Primitiva": "box", "Díra (H)": "hole", "Závit": "thread", "Rozříznout, Žebro": "split", "Pružina z tabulky": "spring",
  "Zaoblení (B)": "fillet", "Sražení (N)": "chamfer", "Úkos": "draft", "Skořepina": "shell", "Přímé úpravy": "pushPull", "Pole – 5": "pattern", "Zrcadlit, Přesunout": "mirror", "Více těles": "combine", "Reference: Rovina": "csys",
  "Tvářecí nástroje": "sheet-louvre", "Svary: koutové": "weld-bead", "Vazby krok": "mate-coincident", "Pokročilé a mechanické vazby": "mateAdvanced", "Dynamická pohybová": "motion",
  "Chytré kóty": "dimAuto", "Razítko: šablony": "props", "Pomocný pohled": "vt-aux", "Řez: odsazení": "section", "Hladiny, typy čar": "layers", "Uchopení objektů": "snap-end", "Bloky a atributy": "blockInsert",
  "Texty, kóty": "hatch", "Měřítka, rozvržení": "layoutNew", "Kontrola podle výkresu": "drawingCheck", "Porovnání s referenčním": "compare", "QR kód a živá": "shareQr", "Živá relace s kolegy": "liveStart",
  "Konzole Textové příkazy": "terminal", "Dokument → textový": "exportScript",
};
/** první buňka řádku tabulky (začátek textu) */
export const DOC_ROW_ICONS: Record<string, string> = {
  "ZW3D (výchozí)": "mouse-zw3d", SolidWorks: "mouse-solidworks", Touchpad: "mouse-touchpad",
  "Vrchol / koncový bod": "pt-vertex", "Střed hrany": "pt-edgeMid", "Střed kružnice": "pt-center", "Střed plochy": "pt-faceCenter", "Bod na hraně": "pt-percent", "Střed mezi dvěma": "pt-mid", "Mezi dvěma body": "pt-between",
  "Odsazený bod": "pt-offset", "Průmět bodu": "pt-project", "Průsečík hrany": "pt-intersect", "Počátek souřadnic": "pt-origin", "Zadat souřadnice": "pt-xyz",
  "Úsečka": "line", "Osa (pomocná": "centerline", "Obdélník": "rect", "Kružnice": "circle", "Oblouk 3 body": "arc", Elipsa: "ellipse", Spline: "spline", Bod: "point", "Mnohoúhelník": "polygon", "Drážka": "slot",
  "Tlačná (EN": "spring", "Tažná (EN": "spring-ext", "Zkrutná (EN": "spring-torsion", "Talířová (DIN": "spring-disc",
  "Svarová housenka": "weld-bead", "Tupý svar": "weld-groove", "Děrový": "weld-plug", "Bodový svar": "weld-spot", "Značka svaru": "weld-symbol",
  "Spojovací materiál": "lib-iso4762", "Kolíky a pera": "lib-iso8734", "Pojistné kroužky": "lib-din471", "Ložiska": "lib-bearing6", "Ozubení a řetězy": "lib-gear", "Řemeny a řemenice": "lib-belt-classic", "Ocelové profily": "lib-ipe",
  "Pružiny a těsnění": "lib-spring", "Normálie forem": "lib-mGuidePillar", "Lineární technika": "lib-hgr", Pneumatika: "lib-cyl15552", "Hliníkové profily": "lib-tslot", "Potrubí a příruby": "lib-flangePN16",
  "STEP (.step": "fmt-step", "IGES (.igs": "fmt-iges", "BREP (.brep": "fmt-brep", "STL (.stl": "fmt-stl", "3MF (.3mf": "fmt-3mf", "OBJ · glTF": "fmt-obj", "VRML": "fmt-wrl", DXF: "fmt-dxf", DWG: "fmt-dwg", "SVG · PDF": "fmt-pdf",
};
const plain = (s: string) => s.replace(/\*\*|`/g, "").trim();
const find = (m: Record<string, string>, text: string) => {
  const t = plain(text);
  const k = Object.keys(m).sort((a, b) => b.length - a.length).find((x) => t === x || (x.length > 3 && t.startsWith(x)));
  return k ? m[k] : undefined;
};
export const headingIcon = (text: string) => find(DOC_HEADING_ICONS, text);
export const rowIcon = (text: string) => find(DOC_ROW_ICONS, text);
