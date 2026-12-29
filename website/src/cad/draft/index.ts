/**
 * 2D CAD – vstupní bod: registruje druhy entit a příkazy jádra a vstupní body balíků fáze B.
 * Každý balík má VLASTNÍ adresář a jeden řádek importu níže (už připravený) – do tohoto souboru balíky nezasahují.
 */
import "./kinds-core";
import "./cmd-draw";
import "./cmd-core";
import "./edit";
import "./annot";
import "./layout";
import "./io";
import "./cmd-ui"; // okno 2D výkresu textem: režimy stavového řádku, panel, historie (vlna 24, kolo 4)
import "./w27vykres2d/cmd-measure"; // měření jedním klepnutím (vlna 27, DD27-04)
import "./w27vykres2d/cmd-rescale"; // oprava měřítka podle známé míry (DD27-05)
import "./w27vykres2d/cmd-convert"; // kontrola převodu, návrh listu, oblast tisku (DD27-06, DD27-09)
import "./w27vykres2d/cmd-sketch"; // výkres jako skica 3D dílu (DD27-10)
// DD27-11: schránka, výběr podobných, skupiny, vrstvy, texty, díry a tvary, tabulky a značky, tolerance a rychlé kóty, porovnání
import "./w27vykres2d/cmd-clip";
import "./w27vykres2d/cmd-pick";
import "./w27vykres2d/cmd-text";
import "./w27vykres2d/cmd-shape";
import "./w27vykres2d/cmd-note";
import "./w27vykres2d/cmd-cond";
import "./w27vykres2d/cmd-dim2";
import "./w27vykres2d/compare";
import "./w27vykres2d/image";
// druhá dávka: hmotnost plechu, dvojitá čára, uložené pohledy a stavy vrstev, připojené výkresy, PDF jako čáry, CTB, přerušení kót
import "./w27vykres2d/plate-mass";
import "./w27vykres2d/double-line";
import "./w27vykres2d/states";
import "./w27vykres2d/xref";
import "./w27vykres2d/pdf-lines";
import "./w27vykres2d/ctb";
import "./w27vykres2d/dim-break";

export * from "./model";
export { newDraftModel, emptyDraftDoc, isDraftDoc, docHasContent, docTabKind, normalizeDraftDoc } from "./doc";
