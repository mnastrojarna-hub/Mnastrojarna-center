/**
 * Vlna 25 kolo 16 (stopa gui2, GUI16-08): chybějící vstup uživatele ve formuláři prvku.
 *
 * Zaoblení šlo potvrdit OK bez vybraných hran: v historii vznikl vadný prvek (❗ „Vyberte hrany v modelu.“) a GUI ho
 * automaticky nahlásilo jako `kind=bug, code=feature.failed` – chybějící výběr uživatele se tak tvářil jako chyba MCADu.
 *
 * Tato čistá funkce (bez jádra, použitelná v UI i v hlášení) řekne, že prvku chybí POVINNÝ výběr uživatele – pole výběru
 * je doslova prázdné (ne „výběr se po změně modelu ztratil“: neprázdný seznam s nenalezenou hranou je dál ✗ a hlásí se).
 *  - formulář: OK se zablokuje s hláškou (formulář zůstane otevřený, žádný vadný prvek v historii),
 *  - automatické hlášení z GUI (gui-auto-report.ts): takový prvek se nehlásí – není to chyba MCADu.
 * Stejný vzor (povinný výběr ploch / hran / vrcholů / prvků) mají: zaoblení, sražení, skořepina, úkos, vytáhnout/zatlačit,
 * odstranit / odsadit plochu, zesílení, pole (zdrojový prvek), zrcadlení „Vybrané prvky“ a kombinace těles (nástroj).
 * Texty jsou tytéž, které hlásí stavba (build.ts, feat/fillet.ts) – uživatel vidí jednu hlášku.
 */
import { tr } from "../i18n";
import { isPlaceholder, type Ref } from "../refs";
import type { Feature } from "../types";
import { datumMissingInput } from "../w26gui/datum-input";
import { sketchMissing } from "../w28profil/pick";

const refs = (r: Ref[] | undefined) => (r ?? []).filter((x) => !isPlaceholder(x)).length;
const none = (idx: number[] | undefined, r?: Ref[]) => !(idx?.length ?? 0) && !refs(r);

/** Chybí povinný výběr uživatele? Vrací hlášku (co vybrat), jinak null. `noBody` = díl nemá těleso (pomocná geometrie: není na co kliknout). */
export function featureMissingInput(f: Feature, o: { noBody?: boolean } = {}): string | null {
  switch (f.type) {
    case "fillet": {
      const kind = f.kind ?? "constant";
      if (kind === "faceFace") {
        if (none(f.faces, f.faceRefs)) return tr("Vyberte {0}.", tr("první sadu ploch"));
        if (none(f.faces2, f.faceRefs2)) return tr("Vyberte {0}.", tr("druhou sadu ploch"));
        return null;
      }
      if (kind === "fullRound") {
        if (none(f.faces, f.faceRefs)) return tr("Vyberte {0}.", tr("boční plochu 1"));
        if (none(f.faces2, f.faceRefs2)) return tr("Vyberte {0}.", tr("boční plochu 2"));
        return null;
      }
      return Array.isArray(f.edges) && !f.edges.length ? tr("Vyberte hrany v modelu.") : null;
    }
    case "chamfer": {
      const kind = f.kind ?? "equal";
      if (kind === "vertex") return none(f.vertices, f.vertexRefs) ? tr("Vyberte vrcholy, které se mají srazit.") : null;
      if (Array.isArray(f.edges) && !f.edges.length) return tr("Vyberte hrany v modelu.");
      if (kind !== "equal" && (!f.faceRef || isPlaceholder(f.faceRef))) return tr("Vyberte referenční plochu – na ní se měří první vzdálenost sražení.");
      return null;
    }
    case "shell":
      return f.faces.length ? null : tr("Vyberte plochy, které se mají otevřít.");
    case "draft":
      return f.faces.length ? null : tr("Vyberte plochy, které se mají zkosit.");
    case "pushPull":
    case "deleteFace":
    case "offsetFace":
    case "thicken":
      return f.faces.length ? null : tr("Vyberte {0} v modelu.", tr("plochy"));
    case "pattern":
      return f.featureId || f.featureIds?.length ? null : tr("Vyberte prvek (vysunutí, díra, primitivum…), který se má opakovat.");
    case "mirror":
      return f.featureIds && !f.featureIds.length ? tr("Zrcadlení „Vybrané prvky“: nevybrán žádný prvek – zaškrtněte prvky k zrcadlení, nebo zvolte Celé těleso.") : null;
    case "combine":
      return f.tool ? null : tr("Vyberte nástrojové těleso.");
    // noční oprava 24. 12. (Q26-15): pomocná rovina / osa / bod / souřadný systém s nevybraným odkazem
    case "datum":
    case "datumAxis":
    case "datumPoint":
    case "csys":
      return datumMissingInput(f, o);
    // Umístit k: mezi prvním a druhým kliknutím je dvojice rozdělaná, ne vadná (hlášení z provozu 1. 1. 2027)
    case "ext": {
      if (f.ext !== "body.place") return sketchMissing(f);
      const pairs = (f.data.pairs as { a?: Ref | null; b?: Ref | null }[] | undefined) ?? [];
      const open = (r: Ref | null | undefined) => !r || isPlaceholder(r);
      if (!pairs.length || pairs.some((p) => open(p.a))) return tr("1. Klikněte na plochu nebo osu dílu, který se má posunout");
      return pairs.some((p) => open(p.b)) ? tr("2. Klikněte, kam má přijít – plocha nebo osa na jiném tělese") : null;
    }
    // OP28: náčrt nebo jeho křivky vybírá uživatel až v operaci
    default:
      return sketchMissing(f);
  }
}

/** Hláška při OK nad prvkem bez povinného výběru (formulář zůstane otevřený). */
export function missingInputOkText(missing: string): string {
  return tr("Nejdřív doplňte výběr: {0} OK bez výběru by uložilo nefunkční prvek (Storno = zrušit příkaz).", missing);
}
