/**
 * Příkazy výkresu (volby listu, Chytré kóty, tolerance, razítko, listy, stav, export): výkres se počítá v jádře hostitele,
 * doplňky razítka (hmotnost, kusovník, pozice) z postavených dílů (`drawExtras`), soubor exportu jde do `host.files`.
 *
 * Nálezy příkazu (řádky „! …“ a hlášení výkresu `res.issues` – cad/drawing-issues.ts, 5.2 č. 32–33) mají kód podle druhu
 * (nezávisle na jazyce); řádky ✗ / ⚠, které k nim příkaz připsal, nahradí v konzoli řádek s kódem:
 * * `výkres stav` / `výkres export` = pozorování hotového stavu listu → hned na řádku (řez mimo těleso ✗);
 * * výpočet listu po ostatních příkazech (`computed`: řez mimo těleso, pohledy se nevejdou, tabulka děr přes pohled …)
 *   a mezistavy bloku (překryv / přesah rámečku nové nebo upravené poznámky, vynechané Chytré kóty) rozhodne konec bloku
 *   příkazů výkresu nebo běhu (engine/drawing-track.ts) – další `výkres …` je může opravit (kap. 5.3);
 * * starší zápis odsazení řezu (vlna 15, B5) = automatický výklad vstupu → hned ⚠ `drawing.section-legacy`, v přísném
 *   režimu ✗ (výjimka `přísně kromě drawing.section-legacy` zůstane ⚠); kontrola tolerancí → ⚠ `drawing.tolerance-missing` za každý rozměr; ostatní nálezy příkazu (razítko,
 *   funkční rozměr bez kóty, přeurčený řetěz) → ⚠ `drawing.warning`.
 */
import type { DrawingCompute } from "../../drawing-agent";
import { deferredIssue, issueLine } from "../../drawing-issues";
import { b64ToBytes } from "../../blobs";
import { breathe } from "../../w28rychlost/breathe";
import { drawExtras } from "../asm-status";
import { runOf } from "../run-doc";
import { drawingKv } from "../kv";
import { drawingMemo, sheetIssue, sheetIssueText, sheetLabel } from "../sheet-eval";
import { acceptLine, noteLine, sheetTail } from "../accept";
import { asmHooks, coded, sayKv, type OpHandler } from "./util";
import { reportMaterialConflicts, reportStaleCopies } from "../bom-notes";
import { modelId } from "../../doc-outputs";
import { docLimit } from "../../w28tarify/limit";
import { staleData } from "../outputs-ops";
import { inputFile } from "./reference";
import { designationNote, materialOpen, materialOpenLine, noteText } from "../../material-designation";
import { recordDrawingLine } from "../../w25replay/resolve-drawing";

/** texty zadání zakázky z deníku a z řádků běžícího skriptu */
async function briefTextsOf(ctx: Parameters<OpHandler<"drawingCmd">>[1]): Promise<string[]> {
  const job = runOf(ctx).doc.job;
  const [{ pendingOf }, { briefsOfLines }, { parseBriefLine }] = await Promise.all([import("../provenance-replay"), import("../../w25a21j/brief-amend"), import("../../w25gui/brief-check")]);
  return briefsOfLines([...(job?.journal ?? []), ...(await pendingOf(ctx))].map((e) => (e.src ?? e.cmd).trim()), parseBriefLine).texts;
}

export const drawingCmdOp: OpHandler<"drawingCmd"> = async (op, ctx) => {
  const r = runOf(ctx);
  // označené plochy / základny ze starší revize modelu: před výpočtem listu se zkusí dohledat podle geometrie (bod 18, kolo 7b)
  // – nalezené ℹ functional.refound a kontrola kót s nimi počítá; nenalezené ⚠ functional.lost a zůstávají „nezkontrolováno“
  if (r.doc.kind !== "assembly" && r.doc.kind !== "draft" && r.doc.functional?.some((m) => m.face && m.rev)) {
    const { refindMarks } = await import("./functional");
    const rf = await refindMarks(ctx, r.doc);
    if (rf.refound) {
      r.doc = rf.doc;
      r.changed = true;
    }
  }
  const { applyDrawingCmd, activeSheetIndex } = await import("../../drawing-agent");
  const kernel = ctx.host.kernel;
  const extras = await drawExtras(ctx.ws, kernel, r.doc, { ...asmHooks(ctx), flat: ctx.host.ui?.bomFlat?.() ?? true });
  await breathe();
  const compute: DrawingCompute = drawingMemo(kernel); // tentýž list se v bloku příkazů / při vyhodnocení bloku nepočítá znovu
  const res = await applyDrawingCmd(r.doc, op.cmd, compute, { extras: () => extras, tabs: () => ctx.ws.listDocs(), input: (n) => inputFile(ctx.host.inputs, n), brief: () => briefTextsOf(ctx) });
  await breathe();
  r.doc = res.doc;
  r.changed = r.changed || res.changed;
  for (const x of res.files ?? []) await ctx.host.files.write({ name: x.name, mime: "application/json", data: new TextEncoder().encode(x.text), doc: r.doc.name, format: "json" });
  // vlna 25 kolo 6: QR posledního odkazu / dnešní datum → deterministický tvar řádku pro přehrání deníku (w25replay)
  recordDrawingLine(ctx.report.entries, ctx.line, op.cmd, r.srcLines?.[ctx.line - 1] ?? "", r.doc, activeSheetIndex(r.doc));
  r.openDrawingAfter = r.openDrawingAfter || res.open;
  if (res.close) [r.openDrawingAfter, r.closeDrawingAfter] = [false, true]; // VY-010: výkres zavřít (poslední slovo běhu má přednost)
  else if (res.open) r.closeDrawingAfter = false;
  // list sestavy s kusovníkem: kopie dílu starší než díl v záložce = ⚠ s příkazem obnovy (bod 22g, jednou za běh)
  if (r.doc.kind === "assembly") reportStaleCopies(ctx, r.doc);
  // razítko / kusovník listu s označením materiálu jiné třídy než hustota (hmotnost v razítku z ní) – ⚠, jednou za běh (22g,
  // kolo 7b); `výkres razítko materiál=…` má hlášku vlastní (níže)
  if (!(op.cmd.k === "title" && op.cmd.fields.material !== undefined)) reportMaterialConflicts(ctx, r.doc);
  const issues = res.issues ?? [];
  // řádky hlášení (✗ / ⚠ výpočtu listu, ⚠ kontroly tolerancí po rozměrech) – v konzoli je nahradí řádek s kódem níže / na konci bloku
  const issueLines = new Set(issues.map(issueLine));
  // hranice tarifu u vlastního razítka (AG28-07): místo řádku textu záznam se strojovými údaji
  const limit = op.cmd.k === "views" && op.cmd.cmd.op === "tlayout" ? docLimit(r.doc, [r.doc.drawings?.[activeSheetIndex(r.doc)]?.id ?? ""]) : null;
  if (limit) {
    issueLines.add(`ℹ ${limit.tell_user}`);
    coded(ctx, "plan.limit", { args: [limit.tell_user], data: limit });
  }
  const observe = op.cmd.k === "status" || op.cmd.k === "export";
  // 22i: příkaz, který list mění, je jen přijatý (ℹ „… – výsledek po vyhodnocení listu níže“) – ✓ listu nebo jeho ✗/⚠ přijde
  // po vyhodnocení (engine/drawing-track.ts). Pozorování (stav, export, kontrola tolerancí) hlásí výsledek hned; má-li na
  // témže řádku ✗ (řez mimo těleso), jeho ✓ se nepíše.
  const checks = observe || op.cmd.k === "tolcheck";
  const failsNow = observe && issues.some((x) => !deferredIssue(x) && x.kind === "section-miss");
  const shown = res.log.filter((l) => !l.startsWith("! ") && !issueLines.has(l.trimStart()));
  sayKv(ctx, drawingKv(r.doc, activeSheetIndex(r.doc)), ...(checks ? (failsNow ? shown.map(noteLine) : shown) : shown.map((l) => (res.changed ? acceptLine(l, sheetTail()) : noteLine(l)))));
  // `výkres razítko materiál="…"`: rozpoznaná třída = ℹ material.class, jinak hustota jen předpokládaná = ⚠ (bod 22g, kolo 7 –
  // stejné hlášky jako příkaz `materiál …`; dřív razítko textem nechalo hustotu cizí třídy bez jediného slova)
  if (op.cmd.k === "title" && op.cmd.fields.material !== undefined && r.doc.kind !== "assembly") {
    const note = designationNote(r.doc.materialName, r.doc.material);
    if (note && !(r.doc.density && note.code === "material.density-assumed")) coded(ctx, note.code, { args: note.args, ...(note.unknown ? { text: noteText(note) } : {}) });
    else if (materialOpen(r.doc.materialName)) sayKv(ctx, drawingKv(r.doc, activeSheetIndex(r.doc)), materialOpenLine()); // Q26-14d
  }
  for (const x of issues) {
    if (deferredIssue(x)) {
      (r.drawIssues ??= []).push({ line: ctx.line, issue: x });
      continue;
    }
    if (x.computed && !observe) continue; // výpočet listu po příkazu: vyhodnocení listu na konci bloku / běhu
    if (x.kind === "section-legacy") {
      coded(ctx, "drawing.section-legacy", { text: x.text, ...(x.data ? { data: x.data } : {}), ...(ctx.strict?.escalates("drawing.section-legacy", ctx.line) ? { level: "error" as const } : {}) });
      continue;
    }
    if (x.kind === "stale") {
      // vydaný list ze starší revize modelu (vlna 22, bod 20): ⚠; nové vydání se stejným písmenem po změně v přísném režimu ✗
      coded(ctx, "drawing.stale", { args: [x.text], data: staleData(x.sheetId ?? "", modelId(r.doc)), ...(op.cmd.k === "issue" && ctx.strict?.escalates("drawing.stale", ctx.line) ? { level: "error" as const } : {}) });
      continue;
    }
    if (x.kind === "tolerance-missing") {
      coded(ctx, "drawing.tolerance-missing", { text: x.text, ...(x.data ? { data: x.data } : {}) });
      continue;
    }
    const idx = x.sheetId ? (r.doc.drawings?.findIndex((s) => s.id === x.sheetId) ?? -1) : activeSheetIndex(r.doc);
    const si = sheetIssue(x, (x.data?.sheetName as string | undefined) || sheetLabel(r.doc, Math.max(0, idx)));
    coded(ctx, si.code, { text: sheetIssueText(si), ...(si.level ? { level: si.level } : {}), ...(si.data ? { data: si.data } : {}) }); // řez mimo těleso = ✗ (B5)
  }
  if (res.file) await ctx.host.files.write({ name: res.file.name, mime: res.file.mime, data: b64ToBytes(res.file.base64), doc: r.doc.name, format: res.file.name.split(".").pop()?.toLowerCase() ?? "bin" }); // výkres export …
};
