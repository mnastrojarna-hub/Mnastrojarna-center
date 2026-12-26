/**
 * Vlna 24, kolo 4, stopa a2 (TV-035): tlačítko Smazat / klávesa Delete nad výběrem 3D okna jako čistá funkce nad
 * dokumentem. Textový příkaz `smazat výběr` (agent-api.ts) jde stejnými větvemi jako `deleteSelection` v cad-app.tsx:
 *  – upravovaný prvek (otevřený formulář),
 *  – vybrané prvky historie (filtr Prvek),
 *  – v sestavě vybrané komponenty,
 *  – vybrané plochy dílu → nový prvek Odstranit plochu (deleteFace),
 *  – vybrané těleso → celá historie dílu,
 *  – samotná hrana / bod a prázdný výběr = chyba s návodem (nic se tiše nesmaže).
 * Text se na nic neptá (potvrzení dialogem je jen pro myš); co se smazalo, vypíše protokol.
 */
import { removeComponents } from "./assembly";
import { newFeature } from "./defaults";
import { tr } from "./i18n";
import type { CadDoc, Feature } from "./types";

/** položka výběru (shodně se SelItem v components/cad/selection.ts, bez bodu kliknutí) */
export type DelSelItem = { kind: "face" | "edge" | "vertex"; index: number; compId?: string; topId?: string } | { kind: "body" | "component"; compId?: string; topId?: string } | { kind: "feature"; featureId: string };
export type DelSelResult = { doc: CadDoc; log: string[]; added: Feature[] };

const names = (doc: CadDoc, ids: Iterable<string>) => [...ids].map((id) => doc.features.find((f) => f.id === id)?.name ?? id).join(", ");

/**
 * Smaže to, co by smazalo tlačítko Smazat při výběru `sel`. `active` = prvek otevřený ve formuláři (má přednost),
 * `asmSel` = komponenta vybraná ve stromu sestavy. Nejde-li nic smazat, vyhodí chybu (✗ řádku).
 */
export function deleteBySelection(doc: CadDoc, sel: readonly DelSelItem[], o: { active?: string | null; asmSel?: string | null } = {}): DelSelResult {
  const isAsm = doc.kind === "assembly";
  const active = o.active ? doc.features.find((f) => f.id === o.active) : undefined;
  if (active) return { doc: { ...doc, features: doc.features.filter((f) => f.id !== active.id) }, log: [tr("✓ smazán upravovaný prvek „{0}“", active.name)], added: [] };
  const feats = [...new Set(sel.flatMap((x) => (x.kind === "feature" ? [x.featureId] : [])))].filter((id) => doc.features.some((f) => f.id === id));
  if (feats.length) return { doc: { ...doc, features: doc.features.filter((f) => !feats.includes(f.id)) }, log: [tr("✓ smazáno z historie: {0}", names(doc, feats))], added: [] };
  if (isAsm) {
    const ids = new Set<string>();
    for (const x of sel)
      if (x.kind === "component" || x.kind === "body") {
        const top = (x.topId ?? x.compId)?.split("/")[0];
        if (top) ids.add(top);
      }
    if (o.asmSel) ids.add(o.asmSel);
    const comps = (doc.components ?? []).filter((c) => ids.has(c.id));
    if (!comps.length) throw new Error(tr("Není co odebrat – vyberte komponentu (vyber comp:Název, klik v 3D okně nebo ve stromu); textem také sestava komponenta \"Název\" odebrat"));
    return { doc: removeComponents(doc, comps.map((c) => c.id)).doc, log: [tr("✓ odebráno ze sestavy: {0}", comps.map((c) => c.name).join(", "))], added: [] };
  }
  const faces = [...new Set(sel.flatMap((x) => (x.kind === "face" && !x.compId ? [x.index] : [])))];
  if (faces.length) {
    const f = newFeature(doc, "deleteFace", { faces } as Partial<Feature>);
    return { doc: { ...doc, features: [...doc.features, f] }, log: [tr("✓ {0}: plochy {1} – prvek „{2}“ (jako tlačítko Smazat nad vybranou plochou)", tr("Odstranit plochu"), faces.map((i) => `F${i + 1}`).join(", "), f.name)], added: [f] };
  }
  if (sel.some((x) => x.kind === "body")) {
    const n = doc.features.length;
    return { doc: { ...doc, features: [] }, log: [tr("✓ smazáno celé těleso – všech {0} prvků historie dílu (Zpět je vrátí)", n)], added: [] };
  }
  if (sel.length) throw new Error(tr("Hranu ani bod nelze smazat samostatně – vyberte plochu (Odstranit plochu) nebo prvek v historii."));
  throw new Error(tr("Není co smazat – výběr je prázdný: vyber F3 (plocha) · vyber \"feature:Díra 1\" (prvek) · vyber těleso; nebo přímo smazat <prvek>"));
}
