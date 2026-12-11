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
import { briefAllowsDiscretion, briefOfLine, briefVerdict, derivedSet, inBase, journalDims, numbersOf, type BriefVerdict } from "./brief-check";

const fmt = (n: number) => String(Math.round(n * 1e4) / 1e4).replace(".", ",");

/** `zadání "…"` – zapíše se do deníku zakázky (řádek skriptu); bez zakázky chyba (deník není) */
export async function briefOp(ctx: OpCtx, text: string): Promise<void> {
  const job = activeJob(runOf(ctx).doc);
  const nums = [...new Set(numbersOf(text).filter((v) => v > 0))];
  // bez zakázky (i přehrání deníku v čisté relaci – doklad původu) se zadání jen přečte: deník není, předat bez zakázky nikdy HOTOVO
  if (!job) return sayKv(ctx, kv([["brief", nums.length], ["job", "none"]]), tr('ℹ zadání bez zakázky se s ničím neporovná – patří do zakázky (deník): zakázka začít model "název" (CLI mncad start), pak zadání "…"'));
  const disc = briefAllowsDiscretion([text]);
  sayKv(ctx, kv([["brief", nums.length], ["discretion", disc ? 1 : 0], ["job", job.id]]),
    tr("✓ zadání zapsáno do deníku zakázky {0} – rozměry v zadání: {1}", job.id, nums.length ? nums.map(fmt).join(", ") : "—"),
    disc
      ? tr("Zadání dovoluje rozměry dle uvážení: předat je jen vypíše jako „doplněno agentem“.")
      : tr("Předat porovná každý rozměr modelu a výkresu se zadáním (a s předlohou): rozměr, který v nich není, je „doplněno agentem“ / „rozměr bez zdroje“ → K POTVRZENÍ (A21). Rozměr, který chybí, nedoplňuj potichu – zeptej se (R23)."));
}

/** řádky deníku zakázky + nezapsané řádky běhu před `předat` (bez řádků s ✗ / STOP – ty nic nepostavily) */
const lineOf = (e: JobLogEntry) => (e.src ?? e.cmd).trim();

/**
 * Krok A21 v `předat`: vrátí upravené řádky kót (kóta listu bez předlohy, ale ze zadání = zadal uživatel) a verdikt.
 * null = dokument nemá zakázku (bez deníku se nic neporovnává).
 */
export async function briefForDeliver(doc: CadDoc, rows: DimRow[], pending: readonly JobLogEntry[], /** dokument má výrobní list (ne jen kontrolní výkres předlohy) */ prodSheet: boolean): Promise<{ rows: DimRow[]; verdict: BriefVerdict } | null> {
  const job = activeJob(doc);
  if (!job) return null;
  const all = [...job.journal, ...pending];
  const lines = all.map(lineOf);
  const briefs = lines.map(briefOfLine).filter((x): x is string => x !== null);
  const built = all.filter((e) => e.result !== "error" && e.result !== "stop").map(lineOf);
  const sourceNums = (doc.refList?.items ?? []).filter((x) => x.kind === "dim" && typeof x.num === "number" && x.read !== "illegible").map((x) => x.num as number);
  // zapsané zdroje kót (odvozeno, zadal uživatel, změna, odhad) jsou zdůvodněné – i jejich hodnoty v deníku (upravit … po změně)
  const recorded = Object.values(dimSourcesOf(doc).entries).flatMap((e) => [e.value, e.to, e.from].filter((x): x is number => typeof x === "number"));
  const set = derivedSet([...briefs.flatMap(numbersOf), ...recorded]);
  const out = rows.map((r) => (r.status === "unjustified" && r.why === "no-orig" && r.value !== undefined && inBase(r.value, set) ? { ...r, src: "user" as const, status: "ok" as const, note: tr("zadání v deníku zakázky") } : r));
  const drawing = out.filter((r) => r.src === "model" && r.value !== undefined).map((r) => ({ label: `${r.label} (${r.ann})`, value: r.value as number }));
  // výrobní list je úplný popis rozměrů modelu (R8, kóty změřené z modelu) – deník se čte jen bez něj
  const verdict = briefVerdict({ briefs, sourceNums, extra: recorded, model: prodSheet ? [] : await journalDims(built), drawing });
  return { rows: out, verdict };
}
