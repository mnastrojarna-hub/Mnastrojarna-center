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

export * from "./model";
export { newDraftModel, emptyDraftDoc, isDraftDoc, docHasContent, docTabKind, normalizeDraftDoc } from "./doc";
