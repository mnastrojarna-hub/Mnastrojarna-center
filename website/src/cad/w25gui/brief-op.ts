/**
 * Vlna 25 kolo 4 (A21): obsluha `zadání "…"` a krok kontroly rozměrů v `předat` (engine/ops/handover.ts jen volá).
 * Logika porovnání je čistá v `brief-check.ts`.
 */
import { activeJob, type JobLogEntry } from "../job";
import { tr } from "../i18n";
import { kv } from "../engine/kv";
import { runOf } from "../engine/run-doc";
import { sayKv, type OpCtx } from "../engine/ops/util";
import { dimSourcesOf, type DimRow } from "../dim-source";
import type { CadDoc } from "../types";
import { journalReplayable } from "../provenance";
import { briefAllowsDiscretion, briefVerdict, parseBriefLine, derivedFrom, inBase, journalDims, numbersOf, type BriefVerdict } from "./brief-check";
import type { KernelClient } from "../kernel-client";
import { briefModelCheck } from "../w25a21/brief-model";

const fmt = (n: number) => String(Math.round(n * 1e4) / 1e4).replace(".", ",");

/** `zadání "…"` – zapíše se do deníku zakázky (řádek skriptu); bez zakázky chyba (deník není) */
export async function briefOp(ctx: OpCtx, text: string, amend?: boolean): Promise<void> {
  const job = activeJob(runOf(ctx).doc);
  if (amend) return (await import("../w25a21j/amend-op")).amendOp(ctx, job, text); // kolo 13 (a21j): doplněk zadání
  const nums = [...new Set(numbersOf(text).filter((v) => v > 0))];
  // bez zakázky (i přehrání deníku v čisté relaci – doklad původu) se zadání jen přečte: deník není, předat bez zakázky nikdy HOTOVO
  if (!job) return sayKv(ctx, kv([["brief", nums.length], ["job", "none"]]), tr('ℹ zadání bez zakázky se s ničím neporovná – patří do zakázky (deník): zakázka začít model "název" (CLI mcad start), pak zadání "…"'));
  const disc = briefAllowsDiscretion([text]);
  const units = (await import("../w25a21d/brief-normalize")).briefNormalize(text).units; // kolo 7 (a21d): cm / palce → mm
  sayKv(ctx, kv([["brief", nums.length], ["discretion", disc ? 1 : 0], ["job", job.id]]),
    tr("✓ zadání zapsáno do deníku zakázky {0} – rozměry v zadání: {1}", job.id, nums.length ? nums.map(fmt).join(", ") : "—"),
    ...(units ? [tr("ℹ jednotky zadání převedeny na mm (model je v mm): {0}", units)] : []),
    disc
      ? tr("Zadání dovoluje rozměry dle uvážení: předat je jen vypíše jako „doplněno agentem“.")
      : tr("Předat porovná každý rozměr modelu a výkresu se zadáním (a s předlohou): rozměr, který v nich není, je „doplněno agentem“ / „rozměr bez zdroje“ → K POTVRZENÍ (A21). Rozměr, který chybí, nedoplňuj potichu – zeptej se (R23)."));
  await (await import("../w25a21g/brief-change-op")).briefChangedNotice(ctx, job.journal, text); // kolo 10 (a21g, V9-7)
}

/** řádky deníku zakázky + nezapsané řádky běhu před `předat` (bez řádků s ✗ / STOP – ty nic nepostavily) */
const lineOf = (e: JobLogEntry) => (e.src ?? e.cmd).trim();

/**
 * Krok A21 v `předat`: vrátí upravené řádky kót (kóta listu bez předlohy, ale ze zadání = zadal uživatel) a verdikt.
 * null = dokument nemá zakázku (bez deníku se nic neporovnává). `kernel` = měření děr a obálky tělesa (kolo 5, body 1 a 3).
 */
export async function briefForDeliver(doc: CadDoc, rows: DimRow[], pending: readonly JobLogEntry[], /** dokument má výrobní list (ne jen kontrolní výkres předlohy) */ _prodSheet: boolean, kernel?: Pick<KernelClient, "measure">): Promise<{ rows: DimRow[]; verdict: BriefVerdict; changes?: string[]; /** kolo 16 (hlas, HL16-7): texty zadání pro hlášení A21 (očistí auto-report) */ briefs?: string[]; /** kolo 17 (verd, AG17-08): provedené změny zadání (souhrn ZMĚNA, revize výkresu) */ changeSum?: import("../w25verd17/amend-revision").AmendSummary } | null> {
  const job = activeJob(doc);
  if (!job) return null;
  const all = [...job.journal, ...pending];
  const lines = all.map(lineOf);
  const { texts: briefs0, origs, amends } = (await import("../w25a21j/brief-amend")).briefsOfLines(lines, parseBriefLine); // kolo 13 (a21j): doplňky zadání
  const briefs = (await import("../w25a21k/brief-rewrite")).effectiveBriefs(briefs0, origs); // kolo 14 (a21k): přepis zadání nahrazuje dřívější
  const built = all.filter((e) => e.result !== "error" && e.result !== "stop" || journalReplayable(e)).map(lineOf); // vlna 25 kolo 6: jako přehrání deníku
  const sourceNums = (doc.refList?.items ?? []).filter((x) => x.kind === "dim" && typeof x.num === "number" && x.read !== "illegible").map((x) => x.num as number);
  const mc = await briefModelCheck({ doc, rows, briefs, sourceNums, kernel });
  if (doc.kind === "assembly") mc.geom.push(...(await import("../w28agenti/assembly-brief")).assemblyFindings(briefs, built)); // vlna 28 (AG28-01): sestava proti zadání
  const set = derivedFrom(briefs, mc.extra);
  const out = rows.map((r) => (r.status === "unjustified" && r.why === "no-orig" && r.value !== undefined && briefs.length && inBase(r.value, set) ? { ...r, src: "user" as const, status: "ok" as const, note: tr("zadání v deníku zakázky") } : r));
  const drawing = out.filter((r) => r.src === "model" && r.value !== undefined).map((r) => ({ label: `${r.label} (${r.ann})`, value: r.value as number }));
  // kolo 5 (bod 5): rozměry modelu se čtou z deníku vždy; kóty listu změřené z modelu mají zdroj modelu (dokótovat 68,743)
  // kolo 6 (a21c): pomocné souřadnice skic (přesah profilu přes těleso) nejsou rozměry – kontrolují se průsečíky s obálkou
  const live = await (await import("../w25a21h/edit-superseded")).withoutSuperseded(built); // kolo 11 (a21h, Z3): přepsaná úprava už v modelu není
  const model = (await import("../w25a21/sketch-aux-dims")).withSketchAux(await journalDims(live, { skipHoles: briefs.length > 0 }), mc.sketch);
  const verdict = briefVerdict({ briefs, sourceNums, extra: mc.extra, model, drawing, geom: mc.geom, deriv: mc.deriv });
  // kolo 10 (a21g, V9-7): změny zadání do předávací zprávy
  const bd = await import("../w25a21g/brief-diff");
  const log = bd.briefChangeLog(origs); // kolo 13 (a21j): doplněk není přepis zadání
  const changes = [...(await import("../w25a21j/brief-amend")).amendLines(amends, bd.changeDiff), ...bd.changeLogLines(log)];
  // kolo 11 (a21h): nepřečtená věta zadání a přepis zadání pozdějším zadáním → K POTVRZENÍ
  const realized = [...(mc.realized ?? []), ...(await import("../w28vety/slot-sizes")).keySlotSizes(doc), ...(await journalDims(live)).flatMap((x) => x.values), ...out.flatMap((r) => (r.value !== undefined ? [r.value] : []))];
  (await import("../w25a21h/brief-guard")).guardVerdict(verdict, { briefs, realized, log });
  (await import("../w25a21k/brief-cue")).cueVerdict(verdict, briefs); // kolo 14 (a21k): věta bez čísla, které kontrola nerozumí
  (await import("../w25a21m/brief-vague")).vagueVerdict(verdict, briefs, amends.map((a) => a.text), !!doc.refList); // kolo 15 (a21m): věta bez rozpoznané změny; kolo 17 (verd): příloha jen s předlohou
  (await import("../w25a21n/change-open")).openChangeVerdict(verdict, briefs); // kolo 16b (a21n): slovo změny bez rozpoznané hodnoty
  (await import("../w25a21m/pocket-depth")).dropReadPocketSentences(verdict, briefs); // kolo 15 (a21m): změnu hloubky kapsy nese nález kapsy
  (await import("../w25a21i/brief-named")).namedVerdict(verdict, briefs, doc); // kolo 12 (a21i): Hirth, drážkování, rýhování… = K POTVRZENÍ
  (await import("../w26m1/pocet-prvku")).repeatVerdict(verdict, briefs, doc); // vlna 26 (M1): „16 lopatek“ bez lopatek v modelu
  (await import("../w25pravda18/hook")).pravdaVerdict(verdict, { briefs, doc, mc, model, prodSheet: _prodSheet, sourceNums }); // kolo 18 (pravda): každá hodnota má zdroj
  const changeSum = (await import("../w25verd17/amend-revision")).amendSummary(amends, bd.changeDiff, log?.later.length ?? 0); // kolo 17 (verd, AG17-08)
  return { rows: out, verdict, ...(changes.length ? { changes } : {}), briefs, ...(changeSum.n ? { changeSum } : {}) };
}
