/**
 * Otevřené body výstupu výkresu, které nejsou varováním jádra listu (vlna 24 kolo 4, R21 – VER-R21, REG-1-2, REG-2-3,
 * OPP2-9). JEDNO místo pro všechny cesty k souboru výkresu (`výkres export`, `výkres ověřit výstup`, CLI `--formats`, HTTP,
 * `window.mcad.exportDrawing`, export z GUI):
 *
 *  - **vynechané Chytré kóty** listu („vynecháno: …“) – `výkres stav` je hlásil ⚠, výstup přesto „HOTOVO“;
 *  - **označení materiálu jiné třídy než hustota** (⚠ material.class-conflict) – hmotnost v razítku neodpovídá označení;
 *  - **výkres podle předlohy neověřený protokolem 1 : 1** (R12) – i u listu bez razítka původu (soubor bez polí „by“) nebo
 *    listu člověka: výstup je „pracovní – neověřeno“, ne hotový. Protokol se přepočítá z dokumentu (`refStateDeep`) –
 *    podvržené počty v uloženém protokolu (.mcad / JSON) ho neověří;
 *  - **prvek historie, který se nepostavil** (✗ feature.failed – kolo 6, R4O1-17): model ani list ho nenesou (svar chybí),
 *    výstup nesmí být „HOTOVO – audit bez ✗“; seznam z výsledku stavby (`DrawingExtras.failed` – jádro hostitele i GUI);
 *  - **vyráběný díl sestavy bez výkresu nebo bez čísla výkresu** (⚠ bom.make-incomplete – kolo 6, R4O1-18): kusovník listu
 *    by měl prázdný sloupec „Číslo výkresu“ – u každého listu sestavy, nejen u výstupu celého dokumentu;
 *  - **posuvník stromu vrácen** (kolo 18, rollback.ts) – model nese jen prvky nad posuvníkem, list není z úplného modelu;
 *  - **značka svaru sestavy** mimo pravidla zápisu textem nebo bez dotyku komponent spoje (vlna 24, kolo 6 – asm-weld-check.ts).
 *
 * Výstupní brána (cad/drawing-outgate.ts) je přidá k bodům listu: razítko „PRACOVNÍ“ a stav „pracovní“ se seznamem.
 */
import { sourceKey } from "./assembly";
import { staleHints, type PartLookup } from "./asm-refresh";
import { docSupply, makeIncomplete } from "./bom-model";
import type { DrawingCompute, DrawingExtras } from "./drawing-agent";
import { asmWeldAllIssues, asmWeldIssueText, type WeldClearance } from "./asm-weld-check";
import type { DrawingOptions, DrawingResult } from "./drawing";
import { dimValue } from "./drawing-marks";
import { tr } from "./i18n";
import { rollOpenPoint } from "./rollback";
import { materialConflictLines } from "./material-designation";
import type { CadDoc, DrawingAnnotation, FeatureStatus } from "./types";

type SmartRes = Pick<DrawingResult, "views" | "profile"> & { smart?: { report: { skipped: string[]; ovSkipped?: { view: string; dir: "h" | "v"; L: number; text: string }[] } } | null };

/**
 * Text „vynecháno: …“ (Chytré kóty, které se na list nevešly / nejdou okótovat automaticky), bez celkových rozměrů, které
 * list nese jako vlastní kótu. Null = nic nevynecháno (nebo list bez Chytrých kót). Stejně `výkres stav` (engine/sheet-eval.ts).
 */
export function smartSkippedText(anns: readonly DrawingAnnotation[] | undefined, res: SmartRes, o: Pick<DrawingOptions, "dimensions"> | Partial<DrawingOptions>, /** vynechané položky, které list sám kryje (šikmá díra, kužel – drawing-dimcheck.ts skipCovered, M1-18) */ also?: ReadonlySet<string>): string | null {
  // MO28-59: obrys nese tabulka bodů; co by v ní chybělo, hlásí kontrola úplnosti kót
  if (o.dimensions !== "smart" || res.profile) return null;
  const own = (anns ?? []).filter((a): a is Extract<DrawingAnnotation, { type: "dim" }> => a.type === "dim" && !a.auto);
  const covered = new Set((res.smart?.report.ovSkipped ?? []).filter((q) => own.some((a) => a.view === q.view && a.kind === (q.dir === "h" ? "horizontal" : "vertical") && Math.abs(dimValue(res.views, a) - q.L) <= 1e-3 * Math.max(1, q.L))).map((q) => q.text));
  const skipped = (res.smart?.report.skipped ?? []).filter((t) => !covered.has(t) && !also?.has(t));
  return skipped.length ? tr("vynecháno: {0}", skipped.join("; ")) : null;
}

/** prvky historie dílu, které se nepostavily (výsledek stavby `status`) – název a důvod (✗ feature.failed) */
export function failedFeatures(doc: Pick<CadDoc, "kind" | "features">, status: readonly FeatureStatus[] | undefined): { name: string; error: string }[] {
  if (doc.kind === "assembly" || doc.kind === "draft" || !status?.length) return [];
  const names = new Map(doc.features.map((f) => [f.id, f.name]));
  return status.filter((st) => !st.ok && !st.suppressed).map((st) => ({ name: names.get(st.id) ?? st.id, error: st.error ?? "" }));
}

/** otevřený bod „prvky historie se nepostavily“ (R21, R4O1-17); null = všechny prvky postavené */
export function failedFeaturesText(failed: readonly { name: string; error: string }[] | undefined): string | null {
  if (!failed?.length) return null;
  const list = failed.slice(0, 4).map((x) => (x.error ? `„${x.name}“ (${x.error.length > 90 ? `${x.error.slice(0, 90)}…` : x.error})` : `„${x.name}“`)).join(", ") + (failed.length > 4 ? tr(" a dalších {0}", failed.length - 4) : "");
  return tr("prvky historie se nepostavily ({0}): {1} – model ani list je nenesou; opravte nebo potlačte prvek a list přepočítejte", failed.length, list);
}

/**
 * Otevřený bod sestavy „vyráběný díl bez výkresu / čísla výkresu“ (⚠ bom.make-incomplete – R21, R4O1-18). `partOf` = díl
 * v záložce (zastaralá kopie, jejíž díl výkres / číslo má, dostane radu `sestava obnovit #N`). Null = nic nechybí / není sestava.
 */
export function makeIncompleteText(doc: CadDoc, partOf?: PartLookup): string | null {
  if (doc.kind !== "assembly" || !doc.components?.length) return null;
  const miss = makeIncomplete(docSupply(doc, (c) => sourceKey(c.source)), staleHints(doc, partOf));
  return miss.length ? tr("vyráběnému dílu chybí výkres, číslo nebo označení materiálu: {0}", miss.join(", ")) : null;
}

/**
 * Otevřené body dokumentu pro stav výstupu (R21): označení materiálu jiné třídy, zrušené vydání, neověřená předloha (R12),
 * prvky, které se nepostavily (`extras.failed`), vyráběné díly sestavy bez výkresu / čísla a značky svarů sestavy.
 * `deep.compute` = výpočet listu (jádro) – protokol předlohy se přepočítá z dokumentu a porovná s uloženým; bez něj jen
 * uložené otisky a počty.
 */
export async function docOpenPoints(doc: CadDoc, deep?: { compute?: DrawingCompute; extras?: DrawingExtras }, /** vzdálenost těles v jádře – dotyk komponent spoje u značek svarů sestavy (R4O2-6) */ o: { clearance?: WeldClearance; /** id exportovaných listů (jinak všechny) – nálezy ✗ textu listu, AU26-03 */ sheets?: readonly string[] } = {}): Promise<string[]> {
  const out: string[] = [];
  // posuvník stromu vrácen (kolo 18, rollback.ts): list z neúplného modelu je PRACOVNÍ s bodem „posuňte posuvník na konec“
  const roll = rollOpenPoint(doc);
  if (roll) out.push(roll);
  const ff = failedFeaturesText(deep?.extras?.failed);
  if (ff) out.push(ff);
  out.push(...(deep?.extras?.open ?? [])); // kolo 17 (S17-11)
  const mi = makeIncompleteText(doc, deep?.extras?.partOf);
  if (mi) out.push(mi);
  if (doc.kind !== "draft") for (const x of materialConflictLines(doc)) out.push(x.text);
  // zastaralá kopie dílu v sestavě (hostitel ví víc – DrawingExtras.staleCopies): kusovník a razítko souboru nesou údaje
  // z vložení – výstup není HOTOVO, dokud se kopie neobnoví (vlna 24 kolo 4, int3: dřív ⚠ u exportu a pod ním „HOTOVO“)
  for (const t of deep?.extras?.staleCopies ?? []) out.push(t);
  // značky svarů sestavy, které porušují pravidla (data z JSON / souboru) nebo spojují nedotýkající se komponenty (vlna 24,
  // kolo 6 – R4O2-5, R4O2-6): výstup PRACOVNÍ, ne HOTOVO
  // (doplňky výkresu z enginu je už nesou spočítané s jádrem; jinak data + dotyk přes `o.clearance`, je-li)
  if (doc.kind === "assembly" && doc.asmWelds?.length) out.push(...(deep?.extras?.weldIssues ?? (await asmWeldAllIssues(doc, o.clearance ?? deep?.extras?.weldClearance)).map(asmWeldIssueText)));
  // zrušené vydání: list nese písmeno revize, které odešlo s jiným obsahem (OPP2-11) – PRACOVNÍ, dokud nevyjde nová revize
  if (doc.kind !== "draft" && doc.drawings?.some((s) => s.withdrawn)) {
    const { modelId, withdrawnTrace, withdrawnTraceText } = await import("./doc-outputs");
    const id = modelId(doc);
    for (const s of doc.drawings) {
      const w = withdrawnTrace(s, id);
      if (w) out.push(withdrawnTraceText(s.name, w, id));
    }
  }
  // vlna 27: materiál „?“ (R23) – výkres s otazníkem v razítku není HOTOVO pro výrobu ani mimo příkaz předat
  if (doc.materialName?.trim() === "?") out.push(...(await import("./w25pravda18/run-warn")).stateWarnOpen(doc, out));
  // vlna 27: list, PDF a kusovník sestavy nejsou HOTOVO, dokud čeká některý její díl (dřív to řekl až příkaz předat)
  if (doc.kind === "assembly") out.push(...(await (await import("./w26pohyb/part-open")).partOpenPoints(doc, deep?.extras?.partOf, { state: false })));
  // R23 (vlna 25): kóty k potvrzení zákazníkem (odhad / dodá zákazník) – K POTVRZENÍ, nikdy HOTOVO (cad/dim-source.ts)
  out.push(...(await import("./dim-source")).dimSourceOpenPoints(doc));
  out.push(...(await import("./w26vykres/proposals")).proposalPoints(doc)); // vlna 26 (V26-05, V26-06)
  // AU26-03: ✗ auditu textu listu (R4/R5/R7, text agenta) – export textem takový list odmítne, brána v okně aplikace a zpětné
  // čtení souboru o něm dřív nevěděly a psaly „HOTOVO pro výrobu – audit bez ✗“
  if (doc.kind !== "draft" && doc.drawings?.length) out.push(...(await import("./drawing-agent")).auditErrorPoints(doc, o.sheets));
  const { refState, refStateDeep } = await import("./reference/gate");
  const st = deep?.compute ? await refStateDeep(doc, deep.compute, deep.extras) : refState(doc);
  if (st.need && !st.ok) out.push(tr("výkres podle předlohy není ověřený protokolem 1 : 1 (R12, pracovní – neověřeno): {0}", st.why));
  return out;
}
