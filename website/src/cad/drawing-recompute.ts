/**
 * Přepočet výkresu po změně modelu (vlna 24, pravidlo R15 – balík K14, plán kap. 12).
 *
 * „Změní-li se model, přepočítá se výkres. Změní se jen rozměr, tolerance zůstane. Vždycky vyskočí výrazné tlačítko
 * Přepočítat výkres. Změna kóty na výkrese model nemění.“
 *
 * * **Razítko přepočtu** `DrawingDoc.basis` = revize modelu (`modelId`: `r·…` + otisk geometrie), ze které byl list naposledy
 *   přepočítán. Zapíše ho založení listu (`stampBasis` – textová cesta i GUI) a přepočet (`recomputeSheet`), NE úprava listu.
 *   Jiný otisk než nynější model = list je **zastaralý** (`sheetOutdated`): GUI ukáže výrazný pruh „Model se změnil –
 *   Přepočítat výkres“ a list zešedne (volba Nastavení → Výkres „Přepočítávat výkres automaticky“ přepočítá sama);
 *   textová cesta: řádek „Přepočet: …“ ve `výkres stav`; zasáhla-li změna ruční kóty (nová hodnota) ⚠ `drawing.outdated`
 *   ve `výkres stav` a při vyhodnocení listu a export listu agenta ✗ (`recomputeGate`; osiřelé kóty ✗ drawing.dim-detached).
 *   Pohledy a Chytré kóty jsou vždy z nynějšího modelu – změna, která ruční kóty nezasáhla, export neblokuje.
 * * **Přepočet** (`recomputeSheet`, `výkres přepočítat`, tlačítko): ruční kóta přichycená ke změněné geometrii (kružnice
 *   v tomtéž středu, hrana na téže přímce – cad/drawing-dim-attach.ts) dostane nynější geometrii = novou hodnotu; tolerance
 *   (pole i přípona), uložení, text, předpona, odsazení / poloha popisku, revize a zobrazení úchylek zůstanou (mění se jen
 *   body / poloměr kóty). Kóta, jejíž geometrie zanikla, se NEsmaže – je **osiřelá** (`orphanDims`): červeně v GUI, v seznamu
 *   „Osiřelé kóty“ s nabídkou „Připojit jinam“ (GUI výběr nové geometrie, text `výkres kóta … místo aN`) nebo smazat.
 *   Chytré kóty se přegenerují z modelu (mergeSmart – ruční úpravy drží klíč významu). Po přepočtu znovu kontrola úplnosti
 *   kót (R8, stopa f) a překryvů – volající.
 * * **Vydaný list** (`issued`, R15d) se přepočtem nepřepisuje: vydání zůstává ze své revize modelu a list je dál „zastaralý“
 *   (⚠ drawing.stale) do nového vydání.
 * * **Událost „model se změnil“** (`modelChanges`) – pro živou relaci (K13, L12): aplikace ji vydá při změně otisku geometrie
 *   otevřeného dokumentu; posluchač (sdílená relace) zneplatní výkres ostatním.
 *
 * Čisté funkce bez jádra a Reactu – stejné v prohlížeči i v CLI.
 */
import { modelId, type ModelId } from "./doc-outputs";
import { dimLabel, type DimAnn, type PlacedView } from "./drawing";
import { attachRef, settleDim, userDimAttach, type DimAttach, staleAutoAttach } from "./drawing-dim-attach";
import type { DrawingIssue } from "./drawing-issues";
import { annViewName, dimValue } from "./drawing-marks";
import { CodedError } from "./engine/codes";
import { tr } from "./i18n";
import type { CadDoc, DrawingDoc, SheetChange } from "./types";
import { diffViews, viewSigs, withViews } from "./w27vykres/view-changes";
import { noteBug } from "./w28hlaseni/quiet";

export type SheetBasis = NonNullable<DrawingDoc["basis"]>;

/** razítko přepočtu z revize modelu */
export const basisOf = (id: ModelId): SheetBasis => ({ rev: id.rev, sig: id.sig });

/** list spočítaný z jiné revize modelu, než je nynější: odkud a kam (null = odpovídá modelu, nebo neznámo – starší dokument) */
export type Outdated = { from: string; to: string };
export function sheetOutdated(doc: Pick<CadDoc, "kind"> & Partial<CadDoc>, s: Pick<DrawingDoc, "basis"> | undefined, id?: ModelId): Outdated | null {
  if (doc.kind === "draft" || !s?.basis) return null;
  const now = id ?? modelId(doc as CadDoc);
  return s.basis.sig === now.sig ? null : { from: s.basis.rev, to: now.rev };
}

/** zastaralé listy dokumentu (index v `doc.drawings`) */
export function outdatedSheets(doc: CadDoc, id: ModelId = modelId(doc)): { idx: number; sheet: DrawingDoc; od: Outdated }[] {
  if (doc.kind === "draft") return [];
  return (doc.drawings ?? []).flatMap((sheet, idx) => {
    const od = sheetOutdated(doc, sheet, id);
    return od ? [{ idx, sheet, od }] : [];
  });
}

/**
 * Listy bez razítka přepočtu dostanou nynější revizi modelu (nový list = spočítaný z nynějšího modelu; starší dokument –
 * revize, ze které vznikl, není známa). Nic k doplnění = tentýž seznam.
 */
export function stampBasis(doc: Pick<CadDoc, "kind"> & Partial<CadDoc>, drawings: DrawingDoc[], id?: ModelId): DrawingDoc[] {
  if (doc.kind === "draft") return drawings;
  let b: SheetBasis | null = null;
  const out = drawings.map((s) => withViews(s.basis ? s : { ...s, basis: (b ??= basisOf(id ?? modelId(doc as CadDoc))) })); // MG27-17: i rozměry pohledů
  return out.some((s, i) => s !== drawings[i]) ? out : drawings;
}

/** osiřelé kóty: ruční kóty, jejichž geometrie (hrana, kružnice, vrcholy) v pohledu zanikla – kreslí se podle uložených bodů */
export function orphanDims(views: PlacedView[], anns: DrawingDoc["annotations"]): DimAttach[] {
  return userDimAttach(views, anns).filter((x) => x.state === "lost");
}

export type RecomputeResult = {
  /** list po přepočtu (kóty s nynější geometrií, razítko přepočtu = nynější revize; vydání beze změny) */
  sheet: DrawingDoc;
  /** kóty, které dostaly novou hodnotu (`was` → `now`) */
  settled: DimAttach[];
  /** osiřelé kóty (geometrie zanikla – zůstávají, nikdy tiše smazány) */
  orphans: DimAttach[];
  /** list byl zastaralý (odkud → kam); null = už odpovídal modelu */
  outdated: Outdated | null;
  /** list se změnil (kóty nebo razítko přepočtu) */
  changed: boolean;
  /** pohledy s jiným rozměrem nebo obrysem než při minulém přepočtu (MG27-17) */
  views: SheetChange[];
};

/**
 * Přepočet listu nad pohledy spočítanými z NYNĚJŠÍHO modelu (`views`; poznámky listu po sloučení Chytrých kót): kóty
 * přichycené ke změněné geometrii se uloží s nynější geometrií (`settleDim` mění jen body / poloměr – tolerance, uložení,
 * přípona, text, odsazení, revize a styl zůstanou), osiřelé kóty zůstanou, razítko přepočtu = `id`. Vydání (`issued`) se nemění.
 */
export function recomputeSheet(s: DrawingDoc, views: PlacedView[], id: ModelId, doc: Pick<CadDoc, "kind"> = { kind: "part" }): RecomputeResult {
  const attach = userDimAttach(views, s.annotations);
  const settled = attach.filter((x) => x.state === "moved");
  const orphans = attach.filter((x) => x.state === "lost");
  const move = new Set(settled.map((x) => x.index));
  const annotations = move.size ? s.annotations.map((a, i) => (move.has(i) && a.type === "dim" ? (settleDim(views, a as DimAnn) as typeof a) : a)) : s.annotations;
  const outdated = sheetOutdated(doc, s, id);
  const basisChanged = !s.basis || s.basis.sig !== id.sig || s.basis.rev !== id.rev;
  const changed = move.size > 0 || basisChanged;
  const sigs = viewSigs(views);
  const sheet: DrawingDoc = changed ? { ...s, annotations, basis: { ...basisOf(id), ...(s.basis?.spec ? { spec: s.basis.spec } : {}), views: sigs } } : s;
  return { sheet, settled, orphans, outdated, changed, views: outdated ? diffViews(s.basis?.views, sigs) : [] };
}

/** „a3 Ø10 H7 → Ø12 H7“ – kóta s hodnotou před a po přepočtu */
export function settledText(x: DimAttach, views?: PlacedView[]): string {
  const now = views ? dimValue(views, settleDim(views, x.ann)) : x.now;
  // R15b (kolo 6): kóta, která jen jde s posunutým prvkem (stejná hodnota), není „nová hodnota“
  if (dimLabel(x.ann, now) === dimLabel(x.ann, x.was)) return tr("{0} {1} (jde s prvkem, hodnota beze změny)", attachRef(x), dimLabel(x.ann, x.was));
  return `${attachRef(x)} ${dimLabel(x.ann, x.was)} → ${dimLabel(x.ann, now)}`;
}

/** „a4 Ø8 (horní)“ – osiřelá kóta */
export const orphanLabel = (x: DimAttach, o?: Parameters<typeof annViewName>[1]): string => `${attachRef(x)} ${dimLabel(x.ann, x.was)} (${annViewName(x.ann.view, o)})`;

/** text osiřelých kót s radou (null = žádné) */
export function orphanText(all: readonly DimAttach[], o?: Parameters<typeof annViewName>[1]): string | null {
  // R4O1-19 (kolo 6): úhlová kóta, jejíž rameno neleželo na hraně ani ose už při vložení, není „osiřelá po změně modelu“
  const free = all.filter((x) => x.why === "unbound");
  const list = all.filter((x) => x.why !== "unbound");
  const freeText = free.length ? tr("kóty bez vazby na model ({0}): {1} – rameno kóty neleží na hraně ani ose v pohledu (od vložení, model se neměnil), úhel nepochází z modelu – vložte kótu znovu mezi dvě hrany nebo osy pohledu (výkres kóta úhel … místo {2}) nebo ji smažte (výkres smazat {2})", free.length, free.slice(0, 6).map((x) => orphanLabel(x, o)).join(", "), attachRef(free[0])) : null;
  if (!list.length) return freeText;
  const items = list.slice(0, 6).map((x) => orphanLabel(x, o)).join(", ") + (list.length > 6 ? tr(" a dalších {0}", list.length - 6) : "");
  const id = attachRef(list[0]);
  return (freeText ? freeText + "; " : "") + tr("osiřelé kóty ({0}): {1} – geometrie, ke které se kóta váže, po změně modelu zanikla; kóta zůstává (nesmaže se tiše) – připojte ji jinam (výkres kóta … místo {2}; v okně výkresu „Připojit jinam“) nebo smažte (výkres smazat {2})", list.length, items, id);
}

/** co přepočet listu změní: kóty přichycené ke změněné geometrii (nová hodnota) a osiřelé kóty (geometrie zanikla) */
export function pendingOf(views: PlacedView[], anns: DrawingDoc["annotations"]): { moved: DimAttach[]; orphans: DimAttach[] } {
  const att = userDimAttach(views, anns);
  return { moved: att.filter((x) => x.state === "moved"), orphans: att.filter((x) => x.state === "lost") };
}

/**
 * text ⚠ drawing.outdated: list spočítaný ze starší revize modelu (`od`) a kóty, které po změně modelu mají jinou hodnotu,
 * než byla zadána (`moved` – na listu už je nová hodnota, ale nikdo ji nepotvrdil)
 */
export function outdatedText(sheetName: string, od: Outdated | null, moved: readonly DimAttach[] = []): string {
  const head = od ? tr("model se změnil – list „{0}“ je spočítaný z modelu {1}, model je teď {2}", sheetName, od.from, od.to) : tr("model se změnil – list „{0}“", sheetName);
  const vals = moved.length ? tr(": kóty mají novou hodnotu ({0})", moved.slice(0, 6).map((x) => settledText(x)).join(", ") + (moved.length > 6 ? " …" : "")) : "";
  return head + vals + tr(" – přepočítejte výkres (výkres přepočítat): kóty dostanou nové hodnoty, tolerance, uložení a styl zůstanou, osiřelé kóty se vypíšou a znovu se zkontroluje úplnost kót");
}

/** hlášení ⚠ drawing.outdated listu (`výkres stav`, vyhodnocení listu) */
export function outdatedIssue(s: Pick<DrawingDoc, "id" | "name">, od: Outdated | null, moved: readonly DimAttach[] = []): DrawingIssue {
  return { level: "warn", code: "drawing.outdated", kind: "outdated", text: outdatedText(s.name, od, moved), sheetId: s.id, data: { ...(od ? { from: od.from, to: od.to } : {}), moved: moved.map((x) => attachRef(x)) } };
}

/**
 * řádek `výkres stav` o přepočtu (jen u zastaralého listu): změna zasáhla kóty listu = ⚠ s radou; nezasáhla = jen informace
 * (pohledy a Chytré kóty se počítají z nynějšího modelu vždy – přepočet zapíše nynější revizi)
 */
export function outdatedLine(s: Pick<DrawingDoc, "name">, od: Outdated, p: { moved: readonly DimAttach[]; orphans: readonly DimAttach[] }): string {
  if (p.moved.length || p.orphans.length) return tr("⚠ Přepočet: {0}", outdatedText(s.name, od, p.moved));
  return tr("Přepočet: list spočítaný z modelu {0}, model je teď {1} – změna modelu ruční kóty listu nezasáhla (pohledy a Chytré kóty jsou z nynějšího modelu); výkres přepočítat zapíše nynější revizi", od.from, od.to);
}

/**
 * Export listu agenta (R15 + R13): kóty, které po změně modelu ukazují jinou hodnotu, než agent zadal (nepřepočítaný list),
 * nebo osiřelé kóty (hodnota, která není z modelu) → ✗ export odmítnut. Pohledy a Chytré kóty se počítají z nynějšího
 * modelu vždy – list, jehož ruční kóty změna modelu nezasáhla, se exportuje. Člověk dostane jen varování (volající).
 */
export function recomputeGate(doc: CadDoc, s: DrawingDoc, sheetName: string, views: PlacedView[], anns: DrawingDoc["annotations"], o?: Parameters<typeof annViewName>[1]): void {
  const p = pendingOf(views, anns);
  // kóta, jejíž rameno jen dosedlo na geometrii (tatáž hodnota), není zastaralá – na listu je pravda (úhel z `dokótovat`)
  p.moved = p.moved.filter((x) => dimLabel(x.ann, dimValue(views, settleDim(views, x.ann))) !== dimLabel(x.ann, x.was));
  if (p.moved.length) throw new CodedError("drawing.outdated", [sheetName, tr("export odmítnut – {0}", outdatedText(sheetName, sheetOutdated(doc, s), p.moved))], undefined, "error");
  // vlna 28: zastaralý popis smazané díry s tolerancí je na listu stejně nepravdivý jako osiřelá kóta
  const orph = [orphanText(p.orphans, o), staleAutoAttach(views, anns, o as Parameters<typeof staleAutoAttach>[2]).text].filter(Boolean).join("; ");
  if (orph) throw new CodedError("drawing.dim-detached", [sheetName, tr("export odmítnut – {0}", orph)], undefined, "error");
}

/* ───────────────────────── událost „model se změnil“ (K13, L12) ───────────────────────── */

/** změna modelu otevřeného dokumentu: klíč dokumentu (záložka), revize před a po, otisk nynější geometrie */
export type ModelChange = { key?: string; from: string; to: string; sig: string };
const subs = new Set<(e: ModelChange) => void>();
/**
 * Událost „model se změnil“ – vydá ji aplikace při změně otisku geometrie dokumentu (cad-app). Živá relace (K13) se na ni
 * napojí a zneplatní výkres ostatním účastníkům; výkres sám pozná zastaralost z razítka přepočtu listu.
 */
export const modelChanges = {
  on(fn: (e: ModelChange) => void): () => void {
    subs.add(fn);
    return () => void subs.delete(fn);
  },
  emit(e: ModelChange): void {
    for (const f of [...subs]) {
      try {
        f(e);
      } catch (bug0) {
        noteBug(bug0, "drawing-recompute.emit");
        /* posluchač nesmí shodit aplikaci */
      }
    }
  },
};
