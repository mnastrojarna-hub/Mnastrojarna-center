/**
 * Vazby sestavy v konfliktu s DŮVODEM jako stav dokumentu (VER6-SLOT-NACTENI, vlna 24 kolo 10). Výpis `sestava vazby` / `sestava`
 * už důvod uváděl (RPL-VAZ-slot, kolo 6), ale načtený model s uloženou vazbou Drážka F9+F9 (tatáž plocha) prošel `stav` i
 * `kontrola sestava` jako `OK warn=0` jen s „Vazby: 2 (1 ok, 1 konflikt)“. Teď – stejně jako ztracené reference (lost-refs.ts):
 *
 *  * `stav` a `kontrola sestava` → ⚠ `mate.in-conflict` za každou vazbu v konfliktu, s důvodem z téže funkce jako výpis
 *    (asm-agent.ts `storedMateConflicts`); řádek „Vazby:“ stavu i text kontroly důvod uvedou;
 *  * konec běhu (záznam bez řádku, nebo na řádku `stav`, je-li posledním příkazem) → totéž, když se množina konfliktů od konce
 *    minulého běhu změnila – načtený dokument (otevřít / `--open` / JSON řádek dokumentu / relace) tak ⚠ vydá hned;
 *  * v jednom běhu jednou za vazbu (stejný text) – `stav` + `kontrola sestava` + konec běhu ji nezopakují.
 */
import { mateConflictLine } from "../agent-asm";
import type { AsmStatus } from "../agent";
import type { CadDoc } from "../types";
import { ensureLeaves, ensureMateStatus, mateConflictsOf } from "./asm-status";
import { coded, type OpCtx } from "./ops/util";
import { docKeyOf } from "./run-doc";

type Why = NonNullable<AsmStatus["mateConflicts"]>[number];

/** vazby v konfliktu dokumentu s důvodem (díly postavené, stav vazeb pod klíčem dokumentu) */
export async function docMateConflicts(ctx: OpCtx, doc: CadDoc): Promise<Why[]> {
  if (doc.kind !== "assembly" || !(doc.mates ?? []).length) return [];
  const key = docKeyOf(ctx);
  await ensureLeaves(ctx.ws, ctx.host.kernel, doc);
  const st = await ensureMateStatus(ctx.ws, ctx.host.kernel, doc, key);
  return mateConflictsOf(ctx.ws, ctx.host.kernel, doc, st);
}

/** množina konfliktů na konci minulého běhu nad týmž prostorem (`ws.asm`) a klíčem dokumentu */
const lastSeen = new WeakMap<object, Map<string, string>>();
const keyOf = (c: Why) => `${c.no} ${c.mate}`;

/**
 * ⚠ mate.in-conflict za vazby `items` (viz hlavička). `end` = konec běhu: jen při změně množiny od minulého běhu (nebo když je
 * posledním příkazem `stav` – výslovný dotaz nikdy tiše „OK“), na řádku `statusLine`, jinak bez řádku.
 */
export function reportMateConflicts(ctx: OpCtx, doc: CadDoc, items: readonly Why[], o: { end?: boolean; statusLine?: number | null } = {}): void {
  const line = o.end ? (o.statusLine ?? null) : ctx.line;
  if (o.end) {
    let m = lastSeen.get(ctx.ws.asm);
    if (!m) lastSeen.set(ctx.ws.asm, (m = new Map()));
    const key = docKeyOf(ctx);
    const prev = m.get(key) ?? "";
    const now = items.map(keyOf).join("\n");
    m.set(key, now);
    if (prev === now && line === null) return;
  } else {
    // `stav` / `kontrola sestava` uprostřed běhu: konec běhu stejnou množinu znovu nehlásí
    let m = lastSeen.get(ctx.ws.asm);
    if (!m) lastSeen.set(ctx.ws.asm, (m = new Map()));
    m.set(docKeyOf(ctx), items.map(keyOf).join("\n"));
  }
  for (const c of items) {
    const args = [c.no, c.mate, c.why];
    // tatáž vazba se stejným důvodem už v tomto běhu hlášená – neopakovat; platí i pro ⚠ výpisu `sestava vazby` / `sestava`
    // (conflictNotes – týž text, jiný kód): konec běhu po výpisu by jinak tutéž ⚠ vydal podruhé (int5, korpus 66-motion-conflict)
    if (ctx.report.entries.some((e) => (e.code === "mate.in-conflict" || e.level === "warn") && (!e.doc || e.doc === doc.name) && e.text.includes(c.why) && e.text.includes(c.mate))) continue;
    if (!o.end) coded(ctx, "mate.in-conflict", { args });
    else if (ctx.log) ctx.log.coded(line, "mate.in-conflict", { doc: doc.name, args });
    else ctx.report.code("mate.in-conflict", { line, doc: doc.name, args });
  }
}

/** text konfliktu do řádku stavu / kontroly (bez úvodního ⚠) */
export const conflictText = (c: Why) => mateConflictLine(c).replace(/^⚠\s*/, "");
