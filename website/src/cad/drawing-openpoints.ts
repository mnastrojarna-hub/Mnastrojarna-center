/**
 * Otevřené body výstupu výkresu, které nejsou varováním jádra listu (vlna 24 kolo 4, R21 – VER-R21, REG-1-2, REG-2-3,
 * OPP2-9). JEDNO místo pro všechny cesty k souboru výkresu (`výkres export`, `výkres ověřit výstup`, CLI `--formats`, HTTP,
 * `window.mncad.exportDrawing`, export z GUI):
 *
 *  - **vynechané Chytré kóty** listu („vynecháno: …“) – `výkres stav` je hlásil ⚠, výstup přesto „HOTOVO“;
 *  - **označení materiálu jiné třídy než hustota** (⚠ material.class-conflict) – hmotnost v razítku neodpovídá označení;
 *  - **výkres podle předlohy neověřený protokolem 1 : 1** (R12) – i u listu bez razítka původu (soubor bez polí „by“) nebo
 *    listu člověka: výstup je „pracovní – neověřeno“, ne hotový. Protokol se přepočítá z dokumentu (`refStateDeep`) –
 *    podvržené počty v uloženém protokolu (.mncad / JSON) ho neověří;
 *  - **značka svaru sestavy** mimo pravidla zápisu textem nebo bez dotyku komponent spoje (vlna 24, kolo 6 – asm-weld-check.ts).
 *
 * Výstupní brána (cad/drawing-outgate.ts) je přidá k bodům listu: razítko „PRACOVNÍ“ a stav „pracovní“ se seznamem.
 */
import type { DrawingCompute, DrawingExtras } from "./drawing-agent";
import { asmWeldAllIssues, asmWeldIssueText, type WeldClearance } from "./asm-weld-check";
import type { DrawingOptions, DrawingResult } from "./drawing";
import { dimValue } from "./drawing-marks";
import { tr } from "./i18n";
import { materialConflictLines } from "./material-designation";
import type { CadDoc, DrawingAnnotation } from "./types";

type SmartRes = Pick<DrawingResult, "views"> & { smart?: { report: { skipped: string[]; ovSkipped?: { view: string; dir: "h" | "v"; L: number; text: string }[] } } | null };

/**
 * Text „vynecháno: …“ (Chytré kóty, které se na list nevešly / nejdou okótovat automaticky), bez celkových rozměrů, které
 * list nese jako vlastní kótu. Null = nic nevynecháno (nebo list bez Chytrých kót). Stejně `výkres stav` (engine/sheet-eval.ts).
 */
export function smartSkippedText(anns: readonly DrawingAnnotation[] | undefined, res: SmartRes, o: Pick<DrawingOptions, "dimensions"> | Partial<DrawingOptions>, /** vynechané položky, které list sám kryje (šikmá díra, kužel – drawing-dimcheck.ts skipCovered, M1-18) */ also?: ReadonlySet<string>): string | null {
  if (o.dimensions !== "smart") return null;
  const own = (anns ?? []).filter((a): a is Extract<DrawingAnnotation, { type: "dim" }> => a.type === "dim" && !a.auto);
  const covered = new Set((res.smart?.report.ovSkipped ?? []).filter((q) => own.some((a) => a.view === q.view && a.kind === (q.dir === "h" ? "horizontal" : "vertical") && Math.abs(dimValue(res.views, a) - q.L) <= 1e-3 * Math.max(1, q.L))).map((q) => q.text));
  const skipped = (res.smart?.report.skipped ?? []).filter((t) => !covered.has(t) && !also?.has(t));
  return skipped.length ? tr("vynecháno: {0}", skipped.join("; ")) : null;
}

/**
 * Otevřené body dokumentu pro stav výstupu (R21): označení materiálu jiné třídy a neověřená předloha (R12). `deep` = výpočet
 * listu (jádro) – protokol předlohy se přepočítá z dokumentu a porovná s uloženým; bez něj jen uložené otisky a počty.
 */
export async function docOpenPoints(doc: CadDoc, deep?: { compute: DrawingCompute; extras?: DrawingExtras }, /** vzdálenost těles v jádře – dotyk komponent spoje u značek svarů sestavy (R4O2-6) */ o: { clearance?: WeldClearance } = {}): Promise<string[]> {
  const out: string[] = [];
  if (doc.kind !== "draft") for (const x of materialConflictLines(doc)) out.push(x.text);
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
  const { refState, refStateDeep } = await import("./reference/gate");
  const st = deep ? await refStateDeep(doc, deep.compute, deep.extras) : refState(doc);
  if (st.need && !st.ok) out.push(tr("výkres podle předlohy není ověřený protokolem 1 : 1 (R12, pracovní – neověřeno): {0}", st.why));
  return out;
}
