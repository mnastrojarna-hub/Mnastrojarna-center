/**
 * Rozpracovaný příkaz (vlna 24, A7 / QA2-09 / B47): nově přidaný prvek, jehož formulář je otevřený (nabídnuté vysunutí
 * po skice, přidaný příkaz), se při přechodu na jiný příkaz NEPOTVRDÍ sám – zahodí se. Úprava existujícího prvku
 * zůstává, jak byla. Vysunutí po dokončení skici se nabízí jen se zapnutou volbou Nastavení → Skica „Po dokončení
 * skici rovnou nabídnout vysunutí“ (`autoExtrude`).
 */
import { newFeature } from "./defaults";
import { NO_BODY_TYPES } from "./engine/run-doc";
import type { CadDoc, Feature } from "./types";

/** Je prvek `id` v úpravě nově přidaný (dokument před úpravou ho neobsahoval)? */
export const isNewPending = (editBase: CadDoc | null, id: string | null): id is string => !!id && !!editBase && !editBase.features.some((f) => f.id === id);

/** Dokument bez rozpracovaného prvku `id`; odkazuje-li na něj jiný prvek, zůstane dokument beze změny. */
export function withoutPending(doc: CadDoc, id: string): CadDoc {
  const rest = doc.features.filter((f) => f.id !== id);
  if (rest.length === doc.features.length) return doc;
  if (rest.some((f) => JSON.stringify(f).includes(`"${id}"`))) return doc;
  return { ...doc, features: rest };
}

/** Vysunutí nabízené po dokončení skice `sketchId`, nebo null (volba vypnutá, prázdná / už použitá skica). */
export function offeredExtrude(doc: CadDoc, sketchId: string, autoExtrude: boolean | undefined): Feature | null {
  if (autoExtrude === false) return null;
  const sk = doc.features.find((f) => f.id === sketchId);
  if (!sk || sk.type !== "sketch" || !sk.entities.length) return null;
  const usedBy = doc.features.some(
    (f) =>
      ((f.type === "extrude" || f.type === "revolve") && f.sketchId === sk.id) ||
      (f.type === "sweep" && (f.profileId === sk.id || f.pathId === sk.id)) ||
      (f.type === "loft" && f.sketchIds.includes(sk.id)),
  );
  if (usedBy) return null;
  const hasBody = doc.features.some((f) => !NO_BODY_TYPES.has(f.type));
  return newFeature(doc, "extrude", { sketchId: sk.id, mode: hasBody ? "add" : "new" } as Partial<Feature>);
}

/**
 * Historie bez rozpracovaného prvku: z konce minulých stavů odejdou ty, které ho obsahují (vznikly až s ním – jeho
 * přidání a úpravy polí), a z aktuálního stavu zmizí. Zpět pak vede rovnou do stavu před nabídnutým příkazem.
 */
export function histWithoutPending<H extends { past: CadDoc[]; present: CadDoc }>(h: H, id: string): H {
  const present = withoutPending(h.present, id);
  if (present === h.present) return h;
  const has = (d: CadDoc) => d.features.some((f) => f.id === id);
  let n = h.past.length;
  while (n > 0 && has(h.past[n - 1])) n--;
  return { ...h, past: h.past.slice(0, n), present };
}

/**
 * Storno úpravy prvku (QA3-B38): dokument se vrátí na základ úpravy a z historie zmizí i kroky vzniklé během
 * zrušené úpravy – Zpět pak nevede do zahozené hodnoty, ale na krok před úpravou. Není-li základ v historii
 * (úprava nic nezměnila, nebo historii mezitím zkrátil jiný krok), dokument se na základ jen vrátí jako dřív.
 */
export function histCancelEdit<H extends { past: CadDoc[]; present: CadDoc; future: CadDoc[] }>(h: H, base: CadDoc): H {
  if (h.present === base) return h;
  const json = JSON.stringify(base);
  for (let i = h.past.length - 1; i >= 0 && i >= h.past.length - 82; i--) {
    const d = h.past[i];
    if (d === base || JSON.stringify(d) === json) return { ...h, past: h.past.slice(0, i), present: d, future: [] };
  }
  if (JSON.stringify(h.present) === json) return h;
  return { ...h, past: [...h.past.slice(-80), h.present], present: base, future: [] };
}

/**
 * QA3-B43: výsledek stavby neplatí pro aktuální variantu (běží stavba, výsledek patří jinému dokumentu, nebo jiné
 * geometrii) – analýzy nad sítí (Tloušťka stěn) se pak nespouští nad předchozí variantou.
 */
export function resultIsStale(busy: boolean, resultFor: { key: string; geo: string } | null | undefined, docKey: string, geo: string): boolean {
  return busy || !resultFor || resultFor.key !== docKey || resultFor.geo !== geo;
}
