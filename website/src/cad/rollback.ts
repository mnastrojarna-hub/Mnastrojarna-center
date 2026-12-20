/**
 * Posuvník stromu prvků („rollback bar“, vzor ZW3D / SolidWorks – kolo 18): červená čára ve stromu dílu, nad kterou se model
 * staví a pod kterou jsou prvky VRÁCENÉ – zůstávají v historii (nejsou smazané ani potlačené natrvalo), jen se nestaví.
 *
 * Stav posuvníku je v dokumentu jako příznak `rolled: true` u každého prvku pod čárou (souvislý konec historie). Proto se
 * ukládá do .mncad, sdíleného odkazu i kroku Zpět / Znovu a mění otisk geometrie – všechny klíče mezipaměti, revize modelu
 * a výsledků stavby (geoKey, docKeyOf, modelRev…) ho vidí bez dalšího kódu. Jedno pravidlo pro všechny cesty:
 *
 *  - posuvník stojí PŘED prvním prvkem s příznakem (`rollIndex`); stavba (`buildShape`) staví jen prvky nad ním, prvky pod
 *    ním mají stav ℹ „vrácen“ (`suppressed` + `rolled` – nestavěly se, nikdy ✓);
 *  - nový prvek se při vráceném posuvníku vkládá NA MÍSTO posuvníku (nad čáru), ne na konec (`insertAtBar`, `settleRoll`);
 *  - export / výkres s vráceným posuvníkem = ⚠ s hláškou, předání = BLOKOVÁNO (otevřený bod `rollOpenPoint`).
 *
 * Čisté funkce bez prohlížeče (testy rollback.test.ts).
 */
import { tr } from "./i18n";
import type { CadDoc, Feature } from "./types";

type Rolled = Pick<Feature, "id" | "name"> & { rolled?: boolean };

/** index posuvníku = počet prvků nad ním (stavěných); bez vráceného posuvníku = délka historie */
export function rollIndex(features: readonly Rolled[]): number {
  const i = features.findIndex((f) => f.rolled);
  return i < 0 ? features.length : i;
}

/** pohled na dokument jen s prvky nad posuvníkem (stav modelu „v čase posuvníku“); bez vráceného posuvníku týž dokument */
export function activeDoc<D extends Pick<CadDoc, "features">>(doc: D): D {
  const k = rollIndex(doc.features);
  return k < doc.features.length ? { ...doc, features: doc.features.slice(0, k) } : doc;
}

/** je posuvník vrácený (aspoň jeden prvek pod čárou)? */
export const isRolledBack = (doc: Pick<CadDoc, "features"> | null | undefined): boolean => !!doc?.features?.some((f) => f.rolled);

/** prvek, ZA kterým posuvník stojí (poslední stavěný), null = posuvník je nad všemi prvky; undefined = posuvník je na konci */
export function rollAfter(doc: Pick<CadDoc, "features">): Feature | null | undefined {
  const k = rollIndex(doc.features);
  if (k >= doc.features.length) return undefined;
  return k > 0 ? doc.features[k - 1] : null;
}

const withFlag = (f: Feature, rolled: boolean): Feature => {
  if (!!f.rolled === rolled) return f;
  const g = { ...f } as Feature;
  if (rolled) g.rolled = true;
  else delete g.rolled;
  return g;
};

/**
 * Posuvník na index `k` (0 = nad prvním prvkem, délka historie = na konci). Vrací týž dokument, když se nic nemění
 * (identita – krok historie ani stavba nevzniknou).
 */
export function setRollIndex<D extends Pick<CadDoc, "features">>(doc: D, k: number): D {
  const n = doc.features.length;
  const at = Math.max(0, Math.min(n, Math.round(k)));
  let changed = false;
  const features = doc.features.map((f, i) => {
    const g = withFlag(f, i >= at);
    if (g !== f) changed = true;
    return g;
  });
  return changed ? { ...doc, features } : doc;
}

/** posuvník na konec (všechny prvky se staví) */
export const rollToEnd = <D extends Pick<CadDoc, "features">>(doc: D): D => setRollIndex(doc, doc.features.length);

/**
 * Srovná posuvník po změně historie: prvek BEZ příznaku pod čárou (nový prvek přidaný na konec, vložený obecnou cestou
 * `[...features, f]`) se přesune na místo posuvníku – nad čáru. Bez vráceného posuvníku nebo bez takového prvku vrací
 * týž dokument. Jedno místo pro GUI (commit) i engine (přidání prvku textem).
 */
export function settleRoll<D extends Pick<CadDoc, "features">>(doc: D): D {
  const k = rollIndex(doc.features);
  if (k >= doc.features.length) return doc;
  const tail = doc.features.slice(k);
  const fresh = tail.filter((f) => !f.rolled);
  if (!fresh.length) return doc;
  return { ...doc, features: [...doc.features.slice(0, k), ...fresh, ...tail.filter((f) => f.rolled)] };
}

/** vloží prvek na místo posuvníku (na konec, když posuvník není vrácený) – přímo do pole (engine mění dokument běhu na místě) */
export function insertAtBar(features: Feature[], f: Feature): number {
  const k = rollIndex(features);
  const g = withFlag(f, false);
  features.splice(k, 0, g);
  return k;
}

/**
 * Přesun prvku z `from` na `to` (indexy v poli PO vyjmutí prvku) s ohledem na posuvník: posuvník zůstane na svém místě mezi
 * ostatními prvky a přesouvaný prvek dostane stav podle toho, na kterou stranu čáry přišel (nad čáru = staví se).
 */
export function moveAcrossBar(features: readonly Feature[], from: number, to: number): Feature[] {
  const rest = features.filter((_, i) => i !== from);
  const k = rollIndex(rest);
  const rolledBack = k < rest.length;
  const moved = rolledBack ? withFlag(features[from], to > k) : features[from];
  const at = Math.max(0, Math.min(rest.length, to));
  rest.splice(at, 0, moved);
  return rest;
}

/** stručný popis polohy posuvníku pro protokol a hlášky: „za prvek „Skica 1“ (2 z 5 prvků se staví)“ */
export function rollText(doc: Pick<CadDoc, "features">, at?: number): string | null {
  const k = at ?? rollIndex(doc.features);
  const n = doc.features.length;
  if (k >= n) return null;
  const after = k > 0 ? doc.features[k - 1] : null;
  return after ? tr("za prvek „{0}“ ({1} z {2} prvků se staví)", after.name, k, n) : tr("nad prvním prvkem (0 z {0} prvků se staví)", n);
}

/**
 * Otevřený bod výstupu a předání (R21 / R24): model s vráceným posuvníkem není úplný – výstup z něj nesmí tiše vyjít jako
 * hotový. Null = posuvník na konci.
 */
export function rollOpenPoint(doc: Pick<CadDoc, "features" | "kind"> | null | undefined): string | null {
  if (!doc || doc.kind === "assembly" || doc.kind === "draft") return null;
  const t = rollText(doc);
  return t ? tr("model je vrácen posuvníkem stromu {0} – výstup by nebyl úplný; posuňte posuvník na konec (strom na konec)", t) : null;
}

/** strojová podoba pro řádek D / hlavičku J: `k/n` (prvků nad posuvníkem / všech), null = posuvník na konci */
export function rollKv(doc: Pick<CadDoc, "features" | "kind"> | null | undefined): string | null {
  if (!doc || doc.kind === "assembly" || doc.kind === "draft") return null;
  const k = rollIndex(doc.features);
  return k < doc.features.length ? `${k}/${doc.features.length}` : null;
}
