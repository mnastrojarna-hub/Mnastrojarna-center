/**
 * Vlna 26 Q26-07 (zbytek): otevřené body dílů patří i do předání sestavy. Sestava s dílem, který čeká na potvrzení rozměru nebo je
 * v předání BLOKOVÁN, dřív vyšla HOTOVO – bod viděl jen ten, kdo otevřel díl. Teď je předání sestavy vyjmenuje s názvem dílu:
 * body stavu dílu (docOpenPoints – kóty „?“, předloha, materiál, posuvník stromu), předpokládaná hustota a poslední BLOKOVANÉ
 * předání. Bere se díl z otevřené záložky, jinak kopie v sestavě; díl použitý víckrát jednou.
 */
import { originName, type PartLookup } from "../asm-refresh";
import { docOpenPoints } from "../drawing-openpoints";
import { tr } from "../i18n";
import { isConfirmOpen } from "../w25k17z/confirm-open";
import { stateWarnOpen } from "../w25pravda18/run-warn";
import type { CadDoc } from "../types";

/** díly sestavy a podsestav (každý jednou, bez potlačených a nakupovaných) */
function partsOf(asm: CadDoc, partOf: PartLookup | undefined, seen = new Map<string, CadDoc>()): Map<string, CadDoc> {
  for (const c of asm.components ?? []) {
    if ((c as { suppressed?: boolean }).suppressed) continue;
    if (c.source.kind === "asm") partsOf(c.source.doc, partOf, seen);
    else if (c.source.kind === "part") {
      const name = originName(c) ?? c.name;
      if (!seen.has(name)) seen.set(name, partOf?.(name, c.origin) ?? c.source.doc);
    }
  }
  return seen;
}

/** `state: false` = bez odhadu hustoty (stav dílu patří do předání; výstup listu ho nehlásí ani u samotného dílu) */
export async function partOpenPoints(doc: CadDoc, partOf?: PartLookup, o: { state?: boolean } = {}): Promise<string[]> {
  if (doc.kind !== "assembly") return [];
  const out: string[] = [];
  for (const [name, part] of partsOf(doc, partOf)) {
    if (part.kind === "assembly" || part.kind === "draft") continue;
    const own = await docOpenPoints(part);
    if (o.state !== false) own.push(...stateWarnOpen(part, own));
    const h = part.dimSources?.handover;
    if (h?.state === "blokovano") own.push(tr("poslední předání dílu BLOKOVÁNO (otevřených bodů {0}) – dokonči ho v dílu (předat)", h.open));
    // bod k potvrzení začíná dál slovem stavu (předání ho třídí podle začátku) – díl je za ním
    for (const t of new Set(own)) out.push(isConfirmOpen(t) ? tr("{0} [díl „{1}“]", t, name) : tr("díl „{0}“: {1}", name, t));
  }
  return out;
}
