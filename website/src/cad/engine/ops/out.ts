/**
 * Výstupy textového skriptu (balík B3; dřív jen v aplikaci – agent-out-host.ts): `uložit`, `export`, `výkres export`,
 * `skica export dxf`, `sdílet`, `odkaz` – stejně v prohlížeči, v CLI i v `mcad serve`. Soubor jde vždy hostiteli
 * (`host.files`, FileSink: prohlížeč = stažení bez dialogu, CLI = `--out`, serve = paměť relace); STEP / BREP se před
 * doručením znovu načte jádrem a porovná s modelem. Neplatný soubor se nedoručí; odkaz = řádek O
 * s `mode=self|store|link` podle skutečného výsledku (engine/share-out.ts). `… base64` = soubor se nezapíše, jeho obsah
 * jde do protokolu (konzole `BASE64 "<soubor>" <bajty>B <data>`, záznam `= … file` s daty v `detail`); `… odkaz` = soubor
 * zašifrovaný v úložišti odkazů, protokol vypíše odkaz na stránku ke stažení (`= … file … url=`, share-file.ts).
 *
 * Konzole prohlížeče dostane tytéž řádky jako dřív (w11, e2e cad-agent-out); stručný protokol záznamy s kódem.
 */
import { fileLogLine, fmtBytes, formatLabel, FORMAT_EXT, outFileName, type OutCmd, type OutDelivery, type OutDrawingFormat } from "../../agent-out";
import { stepLabel } from "../../w28bezvykresu/pmi-check";
import { cadLocale, tr } from "../../i18n";
import { materialConflictLines } from "../../material-designation";
import { groupShareCode, SHARE_DEFAULT_DAYS } from "../../share";
import type { CadDoc } from "../../types";
import { drawExtras } from "../asm-status";
import { drawingMemo } from "../sheet-eval";
import { sheetStateText } from "../../w26vykres/attach";
import type { Code, CodeEntryInit } from "../codes";
import { assertDrawable, bytesToBase64, drawingGateSheets, drawingOutput, hasDrawings, isEmptyDoc, OUT_BASE64_MAX, OUT_MIME, plainName, projectFile, sheetScope, sketchDxf, type DrawEnv } from "../files";
import { sha256Hex } from "../host";
import { findComp } from "../../agent-asm";
import { componentDoc } from "../../w26vykon/sub-export";
import { quote } from "../protocol";
import { rollText } from "../../rollback";
import type { OutFile } from "../protocol-types";
import { docKeyOf, runOf } from "../run-doc";
import { exactBeforeExport } from "../validity-store";
import { isVolumeFormat, solidVerdict } from "../../solid-export";
import { modelSolids } from "../solid-check";
import { failedShareText, lastShareLink, rememberLink, shareInfo, shareStarted, shareWithPolicy, type LastLink } from "../share-out";
import { asmHooks, coded, type OpCtx, type OpHandler } from "./util";
import { exportModelRev, runExportJob } from "../export-job";
import { failedPhaseOf, failText, recordExportFailure } from "../../export-failures";
import { CadCancelled } from "../../kernel-client";
import { outputsCmd, recordOutput, warnStaleExport } from "../outputs-ops";
import { shareContent, shareContentText, shareLinkKv, verifyKv, type ShareContent } from "../share-content";
import { modelId, sameModel } from "../../doc-outputs";
import { issueArgs, sameSheetFinding, sheetIssueText, sheetLabel, sheetWarningCode } from "../sheet-eval";
import { staleCopyText } from "../../asm-refresh";
import { staleIn } from "../../w25asm17/stale-guard";
import { directFileUrl, isFileLink, rememberQrTarget } from "../../share-file-verify";
import { qrLinkCmd, verifyFileLinkCmd } from "../link-qr";
import { refusedSheetPoints } from "../../w26menu/refused-sheet";
import { noteBug } from "../../w28hlaseni/quiet"; // AU26-03
import { demand, rightForCmd, rightForFile } from "../../w28omezeni/gate";
import { honestNote, rightsText } from "../../w28omezeni/rights";
import { limitFor } from "../../w28omezeni/freeze-env";
import { rightsCmd } from "../../w28omezeni/op";

/* ───────────────────────── zápis do konzole a reportu ───────────────────────── */

type Emit = {
  /** řádky konzole prohlížeče beze změny (do reportu nic) */
  console(...lines: string[]): void;
  /** ✓ do reportu (počítá se) */
  ok(text: string): void;
  /** hláška s kódem do reportu a její řádek do konzole (`indent` + symbol + text) */
  code(code: Code, o?: CodeEntryInit & { indent?: string }): void;
};

function emitter(ctx: OpCtx): Emit {
  const doc = runOf(ctx).doc.name;
  const push = (text: string) => ctx.log?.body.push({ line: ctx.line, text });
  return {
    console: (...lines) => lines.forEach(push),
    ok: (text) => void ctx.report.ok(ctx.line, text, doc),
    code(code, o = {}) {
      const { indent = "", ...init } = o;
      const e = ctx.report.code(code, { line: ctx.line, doc, ...init });
      push(`${indent}${e.level === "error" ? "✗" : e.level === "warn" ? "⚠" : "ℹ"} ${e.text}`);
    },
  };
}

/** popis výstupu do protokolu (bez „staženo“ – CLI zapisuje do složky, serve do paměti) */
const okText = (what: string, name: string, bytes: number, label: string) => `${what}: ${name} · ${fmtBytes(bytes)} · ${label}`;

type Out = { name: string; mime: string; data: Uint8Array; format: string };

/**
 * Doručí soubor: hostiteli (`host.files.write`, název může dostat „ (2)“), jako base64 do protokolu, nebo zašifrovaný do
 * úložiště odkazů s odkazem na stránku ke stažení (share-file.ts). Vrací zapsaný soubor (řádek F) – u base64 / odkazu jen
 * popis bez cesty; null = nedoručeno (✗ out.too-big, share.store-unavailable, share.rejected).
 */
async function deliver(ctx: OpCtx, e: Emit, f: Out, what: string, label: string, how: "file" | OutDelivery, weak: false | "note" | "check" | "findings" = false): Promise<OutFile | null> {
  demand(rightForFile(f.name)); // i base64 v protokolu a odkaz na soubor (SO28)
  const doc = runOf(ctx).doc.name;
  // `weak` (22c, 22i kolo 6): zápis souboru, o jehož výsledku rozhodne až kontrola níže (STEP / BREP se zpětným načtením,
  // model bez tělesa, volné plochy) – soubor je zapsaný, ale zápis se nepočítá mezi ✓ (ℹ „zapsáno – kontrola níže“); ✓ nese
  // jen kontrola, ⚠ / ✗ kontroly pak nestojí pod zeleným řádkem
  // „check“ = výsledek nese kontrola zpětným načtením níže (věta „zapsáno, kontrola níže“); „note“ = jen ℹ (nález složení
  // následuje / zazněl výš); „findings“ = výkres s nálezy listu, které následují (22i kolo 7: „zapsáno, nálezy níže“)
  const tail = weak === "check" ? [tr("zapsáno, kontrola níže"), tr("kontrola níže")] : weak === "findings" ? [tr("zapsáno, nálezy níže"), tr("nálezy níže")] : null;
  const done = (text: string) => (weak ? void ctx.report.code("msg.note", { line: ctx.line, doc, text: tail ? `${text} – ${tail[0]}` : text }) : e.ok(text));
  const sym = (line: string) => (weak ? `${line.replace(/^✓/, "ℹ")}${tail ? ` · ${tail[1]}` : ""}` : line);
  if (how === "link") {
    const { shareFile, FileStoreError } = await import("../../share-file");
    try {
      const hs = ctx.host.share;
      const r = await shareFile(f, hs ? { store: hs.store } : {});
      const exp = new Date(r.exp);
      e.console(sym(tr("✓ {0}: {1} · {2} · {3} – v úložišti, odkaz ke stažení platí do {4}", what, f.name, fmtBytes(f.data.length), label, exp.toLocaleDateString(cadLocale(), { day: "numeric", month: "numeric", year: "numeric" }))), `URL: ${r.url}`);
      // vlna 25 A09: přímý odkaz na PDF (stránka ho po dešifrování rovnou otevře) a cíl pro `odkaz qr`
      const pdf = f.mime === "application/pdf";
      if (pdf) e.console(`PDF: ${directFileUrl(r.url)}`);
      rememberQrTarget({ url: pdf ? directFileUrl(r.url) : r.url, name: f.name.replace(/\.[^.]+$/, ""), kind: "file", mime: f.mime });
      done(okText(what, f.name, f.data.length, label));
      const sha256 = await sha256Hex(f.data);
      ctx.report.measure(ctx.line, "file", `name=${quote(f.name)} format=${f.format} bytes=${f.data.length} sha256=${sha256} url=${r.url}${pdf ? ` pdf=${directFileUrl(r.url)}` : ""} exp=${exp.toISOString().slice(0, 10)}`, { doc, data: { name: f.name, mime: f.mime, bytes: f.data.length, sha256, url: r.url, exp: r.exp, ...(pdf ? { pdf: directFileUrl(r.url) } : {}) } });
      return { name: f.name, format: f.format, bytes: f.data.length, sha256, doc, url: r.url };
    } catch (err) {
      if (!(err instanceof FileStoreError)) throw err;
      if (err.unavailable) e.code("share.store-unavailable", { text: err.message });
      else e.code("share.rejected", { args: [err.message] });
      return null;
    }
  }
  if (how === "base64") {
    if (f.data.length > OUT_BASE64_MAX) {
      e.code("out.too-big", { args: [f.name, f.data.length, OUT_BASE64_MAX] });
      return null;
    }
    const b64 = bytesToBase64(f.data);
    const sha256 = await sha256Hex(f.data);
    e.console(sym(tr("✓ {0}: {1} · {2} · {3} – jako base64 v protokolu ({4} znaků)", what, f.name, fmtBytes(f.data.length), label, b64.length)), `BASE64 ${quote(f.name)} ${f.data.length}B ${b64}`);
    done(okText(what, f.name, f.data.length, label));
    ctx.report.measure(ctx.line, "file", `name=${quote(f.name)} format=${f.format} bytes=${f.data.length} sha256=${sha256} base64=${b64.length}`, { doc, detail: b64, data: { name: f.name, mime: f.mime, bytes: f.data.length, sha256, base64: b64 } });
    return { name: f.name, format: f.format, bytes: f.data.length, sha256, doc, base64: b64 };
  }
  const file = await ctx.host.files.write({ name: f.name, mime: f.mime, data: f.data, doc, format: f.format });
  e.console(sym(fileLogLine(what, file.name, f.data.length, label)));
  done(okText(what, file.name, f.data.length, label));
  return file;
}

/* ───────────────────────── uložit, export ───────────────────────── */

async function saveProject(ctx: OpCtx, e: Emit, cmd: { name?: string; deliver?: OutDelivery }, what: string): Promise<void> {
  // kolo 19 (pravda, N19-17): deník zakázky v souboru až po tento řádek (w25pravda19/save-journal.ts) – ne starší než model
  const d = (await import("../../w25pravda19/save-journal")).docWithRunJournal(ctx.report, runOf(ctx).doc, ctx.line ?? null);
  await (await import("../../blobs")).ensureDocBlobs(d); // vlna 26: sestava z mezipaměti – data dílů se dotahují na pozadí
  const unsent = cmd.deliver ? [] : (ctx.host.unsentReports?.() ?? []); // vlna 28: jen do souboru na disk, ne k odkazu
  const waiting = ("reports" in unsent ? unsent.reports : unsent).length;
  const p = projectFile(d, (await import("../../w25g/project-name")).projectFileName(cmd.name, d.name), unsent, await (await import("../files")).docShapes(d, ctx.ws, ctx.host.kernel));
  if (waiting) e.console(tr("ℹ projekt nese {0} neodeslaných hlášení chyb – po otevření v MCADu na webu se odešlou samy; napiš člověku jejich počet", waiting));
  p.data = await (await import("../../w28rychlost/pack-file")).packProject(p.data);
  const f = await deliver(ctx, e, p, what, formatLabel("mcad"), cmd.deliver ?? "file");
  if (!f) return;
  f.modelRev = p.modelRev; // revize modelu v souboru i v řádku F (vlna 22, bod 12)
  if (!cmd.deliver) ctx.host.ui?.saved?.(d);
  const names = await import("../../w28audit/file-names");
  names.rememberFile(ctx.ws, p.name, d.name);
  const check = tr("  ✓ kontrola: projekt jde znovu otevřít – „{0}“, {1} {2}", p.docName, p.count, p.asm ? tr("komponent") : tr("prvků"));
  e.console(check);
  e.ok(check.trim().replace(/^✓\s*/, ""));
  const other = names.otherNameText(p.name, d.name);
  if (other) e.console(`  ${other}`);
  if (p.lost.length) e.code("out.lost-imports", { args: [p.lost.join(", ")] });
}

async function export3d(ctx: OpCtx, e: Emit, cmd: Extract<OutCmd, { kind: "export" }>): Promise<void> {
  if (cmd.format === "mcad") return saveProject(ctx, e, cmd, tr("export MCAD"));
  if (cmd.format === "step" && (runOf(ctx).doc.mbd?.on || runOf(ctx).doc.functional?.length)) {
    const { settleMarks } = await import("../../w28bezvykresu/op");
    await settleMarks(ctx, (await import("./functional")).mbdGeo(ctx));
  }
  const d = runOf(ctx).doc;
  const fmt = cmd.format;
  const FMT = fmt.toUpperCase();
  // fáze úlohy pro hostitele (CLI --progress, hlídač – vlna 22 kolo 6, bod 22h): „přestavba modelu“ PŘED stavbou, kterou
  // spustí složení modelu a kontrola níže (dřív se fáze ohlásila až po řádcích build i/n); opakovaná fáze se nehlásí znovu
  let lastPhase = "";
  const phase = (p: string) => {
    if (p !== lastPhase) ctx.host.phase?.(`export:${fmt}`, p);
    lastPhase = p;
  };
  if (d.kind !== "draft") phase("model");
  // objemový formát (STEP, BREP, STL, 3MF – 22c): složení modelu – bez tělesa je export ✗ out.no-solid, ne ✓
  const ms = isVolumeFormat(fmt) ? await modelSolids(ctx.host.kernel, ctx.ws, d, asmHooks(ctx)) : null;
  const noSolid = ms?.solids === 0;
  // objemový formát: přesná kontrola platnosti před exportem (do 400 ploch sama, jinak řekne, že proběhla jen rychlá – 22a);
  // model bez tělesa ji nepotřebuje („těleso platné“ by u ploch klamalo)
  const pre = (fmt === "step" || fmt === "brep") && cmd.check !== false && !noSolid ? await exactBeforeExport(ctx.host.kernel, ctx.ws, docKeyOf(ctx), d) : null;
  const name = outFileName(cmd.name, plainName(d.name), FORMAT_EXT[fmt]);
  // zpětná kontrola souboru (STEP / BREP): o výsledku exportu rozhodne až ona → zápis je ℹ, ne ✓ (22i kolo 6); volné plochy
  // vedle tělesa jsou známé už před zápisem → také ℹ (⚠ out.free-surfaces následuje)
  const checked = (fmt === "step" || fmt === "brep") && cmd.check !== false;
  const weak = checked ? ("check" as const) : noSolid || (ms?.free ?? 0) > 0 ? ("note" as const) : false;
  // přísný režim (22c kolo 6): nález, který běh zastaví, nesmí nechat soubor na disku – nález známý před zápisem (složení
  // modelu, přesná kontrola modelu) soubor nezapíše vůbec; kontrola zpětným načtením proběhne PŘED zápisem nad daty
  // a při nálezu, který zastaví, se soubor nezapíše (dřív STOP exit 2 a soubor s check=fail zůstal ve složce)
  const stops = (code: string) => !!ctx.strict?.escalates(code, ctx.line);
  const unwritten = (text: string) => tr("soubor nezapsán (přísný režim zastaví běh) – {0}", text);
  const verdict0 = ms ? solidVerdict(ms, FMT, "model", ms.parts) : null;
  if (verdict0 && stops(verdict0.code)) {
    e.code(verdict0.code, { text: unwritten(verdict0.text), level: verdict0.level });
    return;
  }
  if (pre?.level === "warn" && stops("geom.exact-invalid")) {
    e.code("geom.exact-invalid", { args: [d.name, unwritten(pre.text)] });
    return;
  }
  const strictCheck = checked && !!ctx.strict?.at(ctx.line).on;
  // export jako úloha s fázemi (vlna 22, bod 22h – engine/export-job.ts): přestavba modelu, převod, zápis, kontrola
  // zpětným načtením; pořadí řádků protokolu jako dřív (soubor, pak kontrola); fáze hlásí hostitel (CLI --progress, běh v GUI)
  const t0 = Date.now();
  const job = await runExportJob(
    d,
    fmt,
    {
      kernel: ctx.host.kernel,
      phase,
      // nález kontroly zpětným načtením, který zastaví přísný běh: soubor se nezapíše a fáze „zápis“ se neohlásí
      hold: (check) => !check.ok && stops(check.code ?? "out.check-failed"),
      write: (data) => deliver(ctx, e, { name, mime: OUT_MIME[fmt], data, format: fmt }, tr("export {0}", fmt.toUpperCase()), fmt === "step" ? stepLabel(data) : formatLabel(fmt), cmd.deliver ?? "file", weak),
    },
    // přísný režim: platnost souboru i nad mezí ploch (22c kolo 7 – dřív nad 3000 ploch nezkontrolována ani v přísném běhu)
    { check: cmd.check !== false, fullCheck: strictCheck, ...(ms?.parts ? { parts: ms.parts } : {}) },
  ).catch((err: unknown) => {
    // neúspěšný / zrušený export zůstane v dokumentu (bod 22h kolo 7 – cad/export-failures.ts): fáze, chyba, revize, čas
    const r = runOf(ctx);
    if (r.doc.kind !== "draft") {
      const cancelled = err instanceof CadCancelled;
      r.doc = recordExportFailure(r.doc, { format: fmt, file: name, state: cancelled ? "cancelled" : "error", phase: failedPhaseOf(err), error: failText(err), modelRev: exportModelRev(d), ms: Date.now() - t0 });
      r.changed = true;
    }
    throw err;
  });
  const f = job.out;
  const prePrint = () => {
    if (!pre) return;
    // volné plochy vedle tělesa (známé před zápisem): „těleso platné“ platí jen pro tělesa, soubor nese i plochy – žádné ✓
    // hned nad ⚠ out.free-surfaces téhož exportu (oponentura kola 6, var/c1), jen ℹ s týmž textem
    if (pre.level === "ok" && (ms?.free ?? 0) > 0) e.code("msg.note", { text: pre.text, indent: "  " });
    else if (pre.level === "ok") {
      e.console(`  ✓ ${pre.text}`);
      e.ok(pre.text);
    } else if (pre.level === "warn") e.code("geom.exact-invalid", { args: [d.name, pre.text], indent: "  " });
    else e.code("msg.note", { text: pre.text, indent: "  " });
  };
  if (!job.data) {
    const c = job.check;
    const code = c.code ?? "out.check-failed";
    const detail = c.line.replace(/^[✓⚠✗ℹ]\s*/, "");
    const text = stops(code) ? unwritten(detail) : `${detail} – ${tr("soubor nebyl zapsán")}`;
    const r = runOf(ctx);
    r.doc = recordExportFailure(r.doc, { format: fmt, file: name, state: "error", phase: "verify", error: failText(text), modelRev: job.modelRev, ms: Date.now() - t0 });
    r.changed = true;
    prePrint();
    e.code(code, { text, level: c.unusable || c.level === "error" ? "error" : "warn" });
    return;
  }
  if (!f) return;
  // záznam exportu s revizí modelu (bod 20) a záznamem úlohy (22h: stav, čas, fáze, kontrola – trvale v dokumentu); kontrola
  // zpětným načtením se doplní níže, až je známá (záznam téhož formátu a souboru se přepíše)
  const jobMs = job.phases.reduce((a, p) => a + p.ms, 0);
  const note = (check?: { ok: boolean; text: string; unchecked?: boolean; sha256?: string }) => recordOutput(ctx, { what: "model", format: fmt, file: f.name, job: { state: "done", ms: jobMs, phases: job.phases, ...(check ? { check } : {}) } });
  note();
  f.modelRev = job.modelRev;
  f.phases = job.phases;
  prePrint();
  if ((fmt !== "step" && fmt !== "brep") || cmd.check === false) {
    if (fmt === "step" || fmt === "brep") e.console(tr("  – kontrola {0} vynechána („bez kontroly“)", FMT));
    // bez zpětného čtení (síť, „bez kontroly“): složení modelu – ✗ bez tělesa / ⚠ plochy mimo tělesa (22c)
    const v = ms ? solidVerdict(ms, FMT, "model", ms.parts) : null;
    if (v) {
      e.code(v.code, { text: v.text, indent: "  ", level: v.level });
      f.check = { ok: false, text: v.text };
      note(f.check);
    } else if (fmt === "stl" && cmd.check !== false && job.data) {
      // vlna 25 kolo 8 (jobfix, ver7 P3): STL zpětným čtením (počet trojúhelníků, objem, obálka proti modelu) – J export=ok
      const sc = await (await import("../../w25jobfix/stl-readback")).stlFileCheck(ctx.host.kernel, d, job.data);
      if (sc) {
        f.check = sc;
        note(f.check);
        if (sc.ok) {
          e.console(`  ✓ ${sc.text}`);
          e.ok(sc.text);
        } else e.code("out.check-failed", { text: sc.text, indent: "  ", level: "warn" });
      }
    }
    return;
  }
  const c = (await import("../../w25pravda19/file-exact")).withFileExact(ctx.ws, docKeyOf(ctx), d, job.check!, fmt); // kolo 19 (pravda, N19-14)
  const text = c.line.replace(/^[✓⚠✗ℹ]\s*/, "");
  // N19-21: výsledek kontroly patří k otisku zkontrolovaného souboru (JSON files[].check.sha256, záznam výstupu zakázky)
  f.check = { ok: c.ok, text, ...(c.ok && c.level === "note" ? { unchecked: true } : {}), ...(f.sha256 ? { sha256: f.sha256 } : {}) };
  note(f.check);
  if (c.ok && c.level === "note") e.code("msg.note", { text, indent: "  " }); // platnost souboru nezkontrolována – ℹ, ne ✓
  else if (c.ok) {
    e.console(`  ${c.line}`);
    e.ok(text);
  } else e.code(c.code ?? "out.check-failed", { text, indent: "  ", level: c.level === "error" || Number.isNaN(c.volumeDiffPct) ? "error" : "warn" });
}

/* ───────────────────────── výkres, skica ───────────────────────── */

async function exportDrawingCmd(ctx: OpCtx, e: Emit, cmd: Extract<OutCmd, { kind: "drawing" }>): Promise<void> {
  const d = runOf(ctx).doc;
  assertDrawable(d); // 2D výkres / prázdný model → ✗ s důvodem
  // PNG je rastr přes canvas – jen v prohlížeči
  if (cmd.format === "png" && typeof document === "undefined") return coded(ctx, "host.app-only", { args: [tr("výkres export png – v příkazovém řádku vyexportujte list jako PDF, SVG nebo DXF (výkres export pdf)")] });
  // „vše“ u sestavy s výkresy dílů v komponentách = všechny listy dokumentu (files.ts `sheetScope`)
  const scope = sheetScope(d, cmd.sheet);
  // nálezy tohoto exportu od prvního řádku: i ⚠ výchozího listu (22c kolo 7 – oponentura: dřív se `before` bralo až za ním,
  // takže přísný běh zastavil na drawing.default-sheet, a soubor se přesto zapsal / řádek „nezapsán“ jmenoval jiný nález)
  const before = ctx.report.entries.length;
  if (!d.drawings?.length && !(scope === "doc" && hasDrawings(d))) e.code("drawing.default-sheet");
  const env: DrawEnv = { kernel: ctx.host.kernel, ws: ctx.ws, flat: ctx.host.ui?.bomFlat?.() ?? true, hooks: asmHooks(ctx), ...(ctx.host.fonts ? { fonts: ctx.host.fonts } : {}) };
  const ids = await exportedSheetIds(d, scope);
  // otevřené body hostitele pro stav výstupu (R21): neplatné těleso modelu, vydaný list ze starší revize modelu
  const p = await drawingOutput(env, d, cmd.format, cmd.sheet, cmd.name, await hostOpenPoints(ctx, d, ids));
  // vydaný list ze starší revize modelu: soubor by nesl staré písmeno revize s jiným obsahem → ⚠ drawing.stale, přísně ✗ bez zápisu (bod 20)
  warnStaleExport(ctx, d, ids);
  if (ctx.report.entries.slice(before).some((x) => x.code === "drawing.stale" && x.level === "error")) return;
  const FMT = cmd.format.toUpperCase();
  const many = scope === "doc" || (scope === "all" && !!d.drawings?.length) || (p.sheets ?? 1) > 1;
  const one = typeof cmd.sheet === "number" || (typeof cmd.sheet === "string" && cmd.sheet !== "all" && cmd.sheet !== "doc");
  const what = many ? tr("výkres {0}, listů {1}", FMT, p.sheets ?? 1) : one ? tr("výkres {0}, list {1}", FMT, cmd.sheet as string | number) : tr("výkres {0}", FMT);
  const label = formatLabel(cmd.format) + (p.files ? ` · ZIP: ${p.files.join(", ")}` : "") + (p.width ? ` ${p.width} × ${p.height} px` : "");
  // nálezy exportu se rozhodnou PŘED zápisem (22i / 22c kolo 7): soubor výkresu s ⚠ / ✗ listu není ✓ („✓ výkres PDF“ nad
  // ⚠ „Výkres nemá nepředepsané tolerance“), ale ℹ „zapsáno, nálezy níže“; v přísném úseku nález, který běh zastaví, soubor
  // nezapíše vůbec (dřív STOP exit 2 a PDF zůstal ve složce, řádek F)
  type Finding = { code: Code; init: CodeEntryInit; unwritten: string };
  const findings: Finding[] = [];
  // 22g (kolo 6): výkres sestavy z kopie dílu starší než díl v záložce – řádek exportu to řekne sám (jako `--formats`),
  // ne jen dřívější řádek změny dílu / listu; údaje v souboru jsou z vložení
  if (d.kind === "assembly")
    for (const sc of staleIn(d, ctx.ws)) findings.push({ code: "asm.stale-copy", init: { text: tr("{0} sestavy se zapisuje z kopie dílu: {1}", FMT, staleCopyText(sc)) }, unwritten: staleCopyText(sc) });
  // neúplné kóty listu (bod 18) = ⚠ drawing.dims-incomplete, ostatní varování listu ⚠ drawing.warning
  // řez mimo těleso (22i kolo 6): ✗ drawing.section-miss jako u příkazu výkresu – a když ho protokol pro týž list už má
  // (příkaz `výkres řez …`, konec bloku), podruhé se nehlásí (dřív navíc ⚠ drawing.warning s odznakem bez kódu řezu)
  const labels = ids.map((sid) => sheetLabel(d, d.drawings?.findIndex((x) => x.id === sid) ?? 0));
  let missOwned: boolean | null = null; // listy exportu, které běh měnil: nález řezu nese řádek příkazu výkresu
  let elsewhere = ctx.report.entries.slice(before).some((x) => x.code === "drawing.stale"); // ⚠ zastaralého listu nad zápisem
  for (const w of p.warnings) {
    const wc = sheetWarningCode(w.text);
    if (wc === "drawing.section-miss") {
      const cands = w.sheet ? [w.sheet] : labels.length ? labels : [sheetLabel(d, 0)];
      const known = () => cands.some((sheet) => ctx.report.entries.some((x) => sameSheetFinding(x, { code: wc, doc: d.name, text: sheetIssueText({ code: wc, sheet, text: w.text }) })));
      if (!known() && missOwned === null) {
        missOwned = false;
        for (const sid of ids) if (ctx.draw && (await ctx.draw.reportNow(sid, [wc]))) missOwned = true;
      }
      // nález už na jiném řádku (příkaz řezu, konec bloku): soubor ho nese také – zápis není ✓, jen se neopakuje
      if (known()) {
        elsewhere = true;
        continue;
      }
      findings.push({ code: wc, init: { args: issueArgs(wc, cands[0]!, w.text), level: "error" }, unwritten: sheetIssueText({ code: wc, sheet: cands[0]!, text: w.text }) });
      continue;
    }
    const text = w.sheet ? `${w.sheet}: ${w.text}` : w.text;
    findings.push({ code: wc === "drawing.dims-incomplete" ? "drawing.dims-incomplete" : "drawing.warning", init: { text }, unwritten: text });
  }
  // 22g (kolo 7b): označení materiálu jiné třídy než hustota (hmotnost v razítku / kusovníku) – i u výkresu dílu; nález
  // exportu jako ostatní (zápis není ✓ nad ⚠, přísný běh soubor nezapíše – 22i)
  for (const x of materialConflictLines(d)) {
    const text = tr("{0}: {1}", FMT, x.text);
    findings.push({ code: "material.class-conflict", init: { text }, unwritten: text });
  }
  const unwritten = (text: string) => tr("soubor nezapsán (přísný režim zastaví běh) – {0}", text);
  // vyhodnocení listu na konci běhu nesmí nad nálezy listu z tohoto exportu napsat „✓ … bez nálezů“ (22i kolo 7)
  // (u více listů jen listy, které text nálezu jmenuje – „List 2: …“ / „(listy: „List 2“)“; bez jména všechny listy exportu)
  if (findings.length && ctx.line) {
    const named = ids.filter((_, i) => findings.some((x) => x.unwritten.startsWith(`${labels[i]}: `) || x.unwritten.includes(`„${labels[i]}“`)));
    const all = findings.some((x) => !labels.some((l) => x.unwritten.startsWith(`${l}: `) || x.unwritten.includes(`„${l}“`)));
    ctx.draw?.exportFindings?.(ids.length > 1 && !all ? named : ids, ctx.line);
  }
  const rest = (skip?: Finding) => {
    for (const x of findings) if (x !== skip) e.code(x.code, { ...(x.code === "asm.stale-copy" ? { text: x.unwritten } : x.init), indent: "  " });
  };
  // nález, který tento export už ohlásil (⚠ výchozího listu, řez mimo těleso na řádku příkazu výkresu, ⚠ zastaralého listu
  // s výjimkou) a přísný běh na něm zastaví: soubor se nezapíše a řádek jmenuje TENTÝŽ nález, na kterém běh stojí
  // (první ⚠/✗ záznamů exportu – stejně jako hlavička STOP / Σ stop=); nálezy listu pod ním beze změny
  const fresh = ctx.strict?.hit(ctx.report.entries.slice(before), ctx.line);
  if (fresh) {
    e.code("msg.note", { text: unwritten(fresh.text) });
    rest();
    return;
  }
  const stopper = findings.find((x) => !!ctx.strict?.escalates(x.code, ctx.line));
  if (stopper) {
    // přísný režim: soubor se nezapíše, nález, který běh zastaví, to řekne; ostatní nálezy listu beze změny
    e.code(stopper.code, { text: unwritten(stopper.unwritten), ...(stopper.init.level ? { level: stopper.init.level } : {}) });
    rest(stopper);
    return;
  }
  // stav výstupu „pracovní“ (R21) není zelený zápis: ℹ „zapsáno, nálezy níže“ a pod ním ⚠ se seznamem otevřených bodů
  const weak = findings.length || p.gate?.state.state === "pracovní" ? ("findings" as const) : elsewhere ? ("note" as const) : false;
  const f = await deliver(ctx, e, p, what, label, cmd.deliver ?? "file", weak);
  if (f) f.sheets = p.sheets ?? 1;
  if (f) rememberOut(ctx, [f.name, p.name], { data: p.data, format: cmd.format, ...(cmd.sheet !== undefined ? { sheet: cmd.sheet } : {}) });
  if (f) {
    const rev = ids.length === 1 ? ((d.drawings?.find((s) => s.id === ids[0])?.meta as { revision?: string } | undefined)?.revision ?? "") : "";
    // soubor zastaralého vydaného listu nese staré písmeno revize s jiným obsahem – záznam to nese (bod 20)
    const mid = modelId(d);
    const revStale = ids.some((sid) => { const s = d.drawings?.find((x) => x.id === sid); return !!s?.issued && !sameModel(s.issued, mid); });
    recordOutput(ctx, { what: "drawing", format: cmd.format, file: f.name, ...(ids.length ? { sheets: ids } : {}), ...(rev ? { rev } : {}), ...(revStale ? { revStale } : {}) });
  }
  // nálezy listu se hlásí i bez doručení souboru (✗ out.too-big …); kopie dílu v sestavě jen u zapsaného souboru
  for (const x of findings) if (f || x.code !== "asm.stale-copy") e.code(x.code, { ...x.init, indent: "  " });
  // výstupní brána (R19 / R21): soubor přečtený zpět a porovnaný s listem, stav výstupu hotovo / pracovní s otevřenými body
  if (f && p.gate) {
    const { gateEntries } = await import("../../drawing-outgate");
    // Q26-07: záznam ověření nese formát a soubor – verdikt `export=` podle něj pozná, který soubor je ověřený
    for (const g of gateEntries(p.gate)) e.code(g.code, { args: g.args, indent: "  ", ...(g.code === "drawing.output-verified" ? { data: { format: cmd.format, file: f.name } } : {}) });
    const tdn = (await import("../../w25cli16/title-defaults-note")).titleDefaultsNote(d, ids); // kolo 16 (CLI16-04)
    if (tdn) e.code("drawing.title-defaults", { args: [tdn], indent: "  " });
    const limit = (await import("../../w28tarify/limit")).docLimit(d, ids); // AG28-07
    if (limit) e.code("plan.limit", { args: [limit.tell_user], data: limit, indent: "  " });
  }
}

/* ───────────────────────── kontrola hotového výstupu (vlna 24, R19) ───────────────────────── */

/** `výkres náhled kontrolní` (vlna 26, N22-08): PDF „jen pro kontrolu“ – není výstup pro výrobu, do záznamu exportů se nepíše */
async function checkPreviewCmd(ctx: OpCtx, e: Emit, cmd: Extract<OutCmd, { kind: "checkPreview" }>): Promise<void> {
  const d = runOf(ctx).doc;
  const { checkPreview } = await import("../../w26vykres/check-preview");
  const extras = await drawExtras(ctx.ws, ctx.host.kernel, d, { ...asmHooks(ctx), flat: ctx.host.ui?.bomFlat?.() ?? true });
  const p = await checkPreview(d, drawingMemo(ctx.host.kernel), extras, (n, w) => ctx.ws.findPart(n, w));
  const { drawingsToPdf } = await import("../../pdf");
  const blob = await drawingsToPdf(p.sheets, tr("Kontrolní náhled – {0}", d.name), ctx.host.fonts ? await ctx.host.fonts() : undefined);
  const base = (cmd.name ?? `${d.name}`).replace(/\.pdf$/i, "");
  const f: Out = { name: outFileName(`${base}_JEN-PRO-KONTROLU`, "nahled", ["pdf"]), mime: "application/pdf", data: new Uint8Array(await blob.arrayBuffer()), format: "pdf-check" };
  if (!(await deliver(ctx, e, f, tr("kontrolní náhled, listů {0}", p.sheets.length), tr("PDF jen pro kontrolu – není pro výrobu"), cmd.deliver ?? "file", "note"))) return;
  if (d.kind !== "assembly") return void e.code("msg.note", { text: p.open.length ? tr("otevřených bodů {0} – seznam je na konci PDF", p.open.length) : tr("bez otevřených bodů – výrobní PDF udělá výkres export pdf") });
  e.code("msg.note", { text: p.missing.length ? tr("díly bez platného výkresu ({0}): {1}", p.missing.length, p.missing.map((m) => `${m.name} – ${sheetStateText(m)}`).join("; ")) : tr("každý vyráběný díl má výkres ze stejné geometrie; jestli jsou ty výkresy úplné, řekne výkres stav vše") });
}

type OutSheet = number | string | "all" | "doc";
type RunFile = { data: Uint8Array; format: OutDrawingFormat; sheet?: OutSheet };
/** soubory výkresu zapsané během (klíč = protokol běhu): `výkres ověřit výstup "soubor"` je přečte zpět */
const runFiles = new WeakMap<object, Map<string, RunFile>>();
function rememberOut(ctx: OpCtx, names: readonly string[], f: RunFile): void {
  let m = runFiles.get(ctx.report);
  if (!m) runFiles.set(ctx.report, (m = new Map()));
  for (const n of names) m.set(n, f);
}

/** soubor ke kontrole: zapsaný tímto během, jinak přiložený (CLI --in, přílohy) – podle názvu bez ohledu na velikost písmen */
async function outCheckSource(ctx: OpCtx, file: string): Promise<{ name: string; data: Uint8Array; format?: OutDrawingFormat; sheet?: OutSheet }> {
  const low = file.toLowerCase();
  const base = (n: string) => n.slice(Math.max(n.lastIndexOf("/"), n.lastIndexOf("\\")) + 1).toLowerCase();
  const mem = runFiles.get(ctx.report) ?? new Map<string, RunFile>();
  const hit = mem.get(file) ?? [...mem].find(([n]) => n.toLowerCase() === low || base(n) === base(low))?.[1];
  if (hit) return { name: file, ...hit };
  const names = ctx.host.inputs.list();
  const n = names.find((x) => x === file) ?? names.find((x) => x.toLowerCase() === low) ?? names.find((x) => base(x) === base(low));
  if (!n) throw new Error(tr("výkres ověřit výstup: soubor „{0}“ není mezi soubory tohoto běhu ani přiloženými ({1}) – nejdřív „výkres export …“, nebo soubor přiložte", file, [...mem.keys(), ...names].join(", ") || "—"));
  const r = await ctx.host.inputs.read(n);
  return { name: r.name, data: r.data };
}

/** formát souborů v ZIP (DXF / DWG / SVG / PNG po listech) */
async function zipFormat(data: Uint8Array): Promise<OutDrawingFormat> {
  const { readZip } = await import("../../formats/zip");
  const first = readZip(data)[0]?.name ?? "";
  const ext = first.slice(first.lastIndexOf(".") + 1).toLowerCase();
  if (ext === "dxf" || ext === "dwg" || ext === "svg" || ext === "png") return ext;
  throw new Error(tr("výkres ověřit výstup: ZIP neobsahuje listy výkresu (DXF / DWG / SVG) – „{0}“", first || "—"));
}

/** N20-03: 2D dokument – vytištěné PDF zpětným čtením, DXF / DWG zpětným otevřením (dřív příkaz 2D dokument odmítl) */
async function draftOutCheckCmd(ctx: OpCtx, e: Emit, doc: string, model: import("../../draft/model").DraftModel, cmd: Extract<OutCmd, { kind: "outcheck" }>): Promise<void> {
  const { lastPrint, verifyDraftPrint } = await import("../../w26pohyb/draft-outcheck");
  const format = cmd.format ?? (cmd.file ? (cmd.file.split(".").pop()?.toLowerCase() as OutDrawingFormat) : "pdf");
  if (format !== "pdf") throw new Error(tr("výkres ověřit výstup: u 2D dokumentu se ověřuje tisk PDF – 2d tisk, pak výkres ověřit výstup pdf (soubor DXF / DWG zkontroluje jeho otevření: --open soubor)"));
  let src: { name: string; data: Uint8Array; req?: import("../../draft/layout/cmd-plot").PlotRequest } | null = cmd.file ? lastPrint(cmd.file) : lastPrint();
  if (!src && cmd.file) src = await outCheckSource(ctx, cmd.file);
  if (!src) throw new Error(tr("výkres ověřit výstup: z dokumentu „{0}“ se zatím nic nevytisklo – 2d tisk (nebo 2d export-pdf), pak výkres ověřit výstup pdf", doc));
  const r = await verifyDraftPrint(model, src);
  if (r.ok) e.code("drawing.output-verified", { args: [r.line], data: { format: "pdf" } });
  else e.code("drawing.output-mismatch", { text: r.line });
}

/**
 * `výkres ověřit výstup [formát] [list N|vše|dokument] ["soubor"]` (R19): soubor exportu se přečte ZPĚT a porovná s listem;
 * bez souboru se list vyexportuje do paměti stejnou branou jako `výkres export` (rozdíl = ✗ drawing.output-mismatch).
 * Vypíše počty po listech a stav výstupu (R21): ✓ jen soubor shodný s listem a HOTOVO, jinak ℹ / ⚠ / ✗ s výpisem.
 */
async function outCheckCmd(ctx: OpCtx, e: Emit, cmd: Extract<OutCmd, { kind: "outcheck" }>): Promise<void> {
  const d = runOf(ctx).doc;
  if (d.kind === "draft" && d.draft) return draftOutCheckCmd(ctx, e, d.name, d.draft, cmd); // vlna 26 (N20-03)
  assertDrawable(d);
  const env: DrawEnv = { kernel: ctx.host.kernel, ws: ctx.ws, flat: ctx.host.ui?.bomFlat?.() ?? true, hooks: asmHooks(ctx), ...(ctx.host.fonts ? { fonts: ctx.host.fonts } : {}) };
  const src = cmd.file ? await outCheckSource(ctx, cmd.file) : null;
  const format: OutDrawingFormat = cmd.format ?? src?.format ?? (src ? await zipFormat(src.data) : "pdf");
  const sheet0 = cmd.sheet ?? src?.sheet;
  const ids = await exportedSheetIds(d, sheetScope(d, sheet0));
  const open = await hostOpenPoints(ctx, d, ids);
  const { verifyFile, stateText } = await import("../../drawing-outgate");
  const { countsLine } = await import("../../drawing-outcheck");
  let gate: import("../../drawing-outgate").OutGate;
  if (src) {
    const gs = await drawingGateSheets(env, d, sheet0);
    const fonts = format === "pdf" && ctx.host.fonts ? await ctx.host.fonts() : undefined;
    gate = await verifyFile(gs.sheets, format, src.data, { extra: [...gs.extra, ...open], ...(fonts ? { fonts } : {}), ...(gs.bomRows !== undefined ? { bomRows: gs.bomRows } : {}) });
  } else {
    if (format === "png" && typeof document === "undefined") return coded(ctx, "host.app-only", { args: [tr("výkres ověřit výstup png")] });
    // export do paměti stejnou branou jako `výkres export` – rozdíl souboru proti listu vyhodí ✗ drawing.output-mismatch
    const p = await drawingOutput(env, d, format, sheet0, undefined, open);
    if (!p.gate) throw new Error(tr("výkres ověřit výstup: formát {0} nemá kontrolu výstupu", format.toUpperCase()));
    gate = p.gate;
  }
  const what = src ? `${format.toUpperCase()} „${src.name}“` : format.toUpperCase();
  const sheets = gate.check.sheets ?? [];
  if (sheets.length > 1) e.console(...sheets.map((x) => `  ${x.name}: ${countsLine([x])}`));
  if (gate.check.state === "mismatch") e.code("drawing.output-mismatch", { text: tr("výstup {0} neodpovídá listu (zpětné čtení): {1}", what, gate.check.errors.join("; ")) });
  else if (gate.check.state === "ok" && gate.state.state === "hotovo") {
    // ✓ do protokolu i do konzole prohlížeče (výchozí protokol window.mcad.run ukazuje konzoli – výsledek kontroly v ní musí být)
    const line = src ? tr("{0}: {1}", src.name, gate.check.line) : gate.check.line;
    e.console(`✓ ${line}`);
    e.ok(line);
  }
  else if (gate.check.state === "ok") e.code("drawing.output-verified", { args: [src ? tr("{0}: {1}", src.name, gate.check.line) : gate.check.line] });
  const { outStateCode, outStateLine } = await import("../../drawing-confirm"); // vlna 25 kolo 4: jen kóty „?“ (R23) = ℹ K POTVRZENÍ
  e.code(outStateCode(gate.state), { args: [outStateLine(gate.state, stateText(gate.state))], indent: "  " });
  const tdn = (await import("../../w25cli16/title-defaults-note")).titleDefaultsNote(d, ids); // kolo 16 (CLI16-04)
  if (tdn) e.code("drawing.title-defaults", { args: [tdn], indent: "  " });
  const limit = (await import("../../w28tarify/limit")).docLimit(d, ids); // AG28-07
  if (limit) e.code("plan.limit", { args: [limit.tell_user], data: limit, indent: "  " });
}

/**
 * Otevřené body výstupu výkresu, které zná jen hostitel (R21): model není platné těleso (přesná kontrola, jinak rychlá po
 * stavbě – STEP by nebyl platný) a vydaný list ze starší revize modelu (shoda modelu a výkresu neověřena).
 */
async function hostOpenPoints(ctx: OpCtx, d: CadDoc, ids: readonly string[]): Promise<string[]> {
  const out: string[] = [];
  if (d.kind !== "assembly" && d.kind !== "draft" && d.features.length) {
    const { validityOf } = await import("../validity-store");
    const exact = validityOf(ctx.ws, docKeyOf(ctx), d);
    let valid: boolean | null | undefined = exact?.valid;
    if (valid === undefined || valid === null) {
      try {
        valid = (await ctx.host.kernel.build(d)).metrics?.valid;
      } catch {
        valid = undefined;
      }
    }
    if (valid === false) out.push(tr("model není platné těleso – STEP by nebyl platný; ověřte „kontrola přesně“ a opravte model"));
  }
  const mid = modelId(d);
  for (const sid of ids) {
    const s = d.drawings?.find((x) => x.id === sid);
    if (s?.issued && !sameModel(s.issued, mid)) out.push(tr("list „{0}“ byl vydán ze starší revize modelu – shoda modelu a výkresu neověřena (výkres vydat)", s.name));
  }
  out.push(...(await import("../../w25asm17/drawing-open")).asmDrawingOpenPoints(ctx.ws, docKeyOf(ctx), d)); // kolo 17 (asm, S17-02)
  out.push(...refusedSheetPoints(ctx.ws, d, ids)); // AU26-03: zamítnutá změna listu v tomto běhu
  return out;
}

/** id listů dokumentu `d` v rozsahu exportu (bez uloženého výkresu žádné; „doc“ = listy dokumentu, výkresy dílů z komponent ne) */
async function exportedSheetIds(d: CadDoc, scope: number | string | "all" | "doc" | undefined): Promise<string[]> {
  const list = d.drawings ?? [];
  if (!list.length) return [];
  if (scope === "doc") return list.map((s) => s.id);
  try {
    const { exportSheets } = await import("../../drawing-export");
    return exportSheets(d, scope).map((i) => list[i]?.id).filter((x): x is string => !!x);
  } catch (bug0) {
    noteBug(bug0, "out.exportedSheetIds");
    return [];
  }
}

async function exportSketch(ctx: OpCtx, e: Emit, cmd: Extract<OutCmd, { kind: "sketch" }>): Promise<void> {
  const d = runOf(ctx).doc;
  const { sketch, data } = sketchDxf(d, cmd.sketch, ctx.host.ui?.openSketchId?.());
  const name = outFileName(cmd.name, plainName(sketch.name), ["dxf"]);
  const f = await deliver(ctx, e, { name, mime: OUT_MIME.dxf, data, format: "dxf" }, tr("skica „{0}“", sketch.name), tr("{0}, {1} entit", formatLabel("sketch-dxf"), sketch.entities.length), cmd.deliver ?? "file");
  if (f) recordOutput(ctx, { what: "sketch", format: "dxf", file: f.name, src: { name: sketch.name, cmd: `skica export dxf "${sketch.name}"${cmd.name ? ` jako "${cmd.name}"` : ""}` } });
}

/* ───────────────────────── textový skript ───────────────────────── */

/**
 * `export skript [cs|en|de] ["název"]` (vlna 17, doc-script.ts): dokument jako textové příkazy `<název>.mcad.txt`; čísla
 * vybraných hran a ploch ověří jádro hostitele podle otisků (doc-script-fresh.ts) – stejně v aplikaci i v CLI.
 */
async function exportScript(ctx: OpCtx, e: Emit, cmd: Extract<OutCmd, { kind: "script" }>): Promise<void> {
  const d = runOf(ctx).doc;
  if (isEmptyDoc(d) && d.kind !== "draft") throw new Error(tr("export skript: dokument je prázdný – není co zapsat"));
  const [{ scriptOfDocWith }, { scriptCoverageText }] = await Promise.all([import("../../doc-script-fresh"), import("../../doc-script")]);
  const k = ctx.host.kernel;
  // doplňky razítka (kusovník a pozice sestavy) pro ověření upravených vygenerovaných pozic – jako příkazy výkresu (drawing-cmd.ts)
  const extras = (doc: CadDoc) => drawExtras(ctx.ws, k, doc, { ...asmHooks(ctx), flat: ctx.host.ui?.bomFlat?.() ?? true });
  const r = await scriptOfDocWith({ pickSigs: (before, f) => k.pickSigs(before, f), drawing: (doc, meta, o) => k.drawing(doc, meta, o), extras }, d, cmd.lang ? { lang: cmd.lang } : {});
  const name = outFileName(cmd.name, plainName(d.name), ["mcad.txt", "txt"]);
  const data = new TextEncoder().encode(r.text);
  const f = await deliver(ctx, e, { name, mime: "text/plain", data, format: "script" }, tr("textový skript"), tr("textové příkazy, {0} řádků", r.stats.lines), cmd.deliver ?? "file");
  if (!f) return;
  // vlna 25 kolo 7 (qr, ver6 P3): skript se ověří zpětným čtením (rozbor textu) – soubor má kontrolu jako STEP / PDF,
  // hlavička J pak nemá export=unchecked, zatímco předat řekne HOTOVO (w25g/script-readback.ts)
  await (await import("../../w25g/script-readback")).checkScriptFile(e, f, r.text);
  e.console(`  ${scriptCoverageText(r.stats)}`);
  if (r.fresh?.checked) e.console(`  ${tr("čísla vybraných hran a ploch ověřena jádrem podle otisků: {0} prvků, z toho {1} s jinými čísly než uloženými", r.fresh.checked, r.fresh.renumbered)}`);
  // AU28-12: nepřenesené kóty a značky jmenovitě – skript se nesmí brát jako úplná kopie výkresu
  if (r.lost.length) e.code("msg.warn", { text: tr("skript NENÍ úplná kopie: chybí v něm {0} ručních kót a značek – {1}. Celý dokument přenese soubor .mcad (uložit).", r.lost.length, r.lost.map((x) => `${x.kind} ${x.what} (${x.view})`).join(", ")), indent: "  ", data: { lost: r.lost } });
  for (const note of r.notes) e.code("msg.note", { text: note, indent: "  " });
}

/* ───────────────────────── sdílení ───────────────────────── */

const withTimeout = <T>(p: Promise<T>, ms: number, dflt: T) => Promise.race([p.catch(() => dflt), new Promise<T>((r) => setTimeout(() => r(dflt), ms))]);

/** řádky konzole o odkazu; adresa na samostatném řádku „URL: …“ (stejný tvar ve všech jazycích) */
async function linkLines(ctx: OpCtx, l: LastLink, head: string, content?: ShareContent): Promise<string[]> {
  const exp = l.exp ? new Date(l.exp).toLocaleDateString(cadLocale(), { day: "numeric", month: "numeric", year: "numeric" }) : tr("bez omezení");
  const clip = ctx.host.ui?.clipboard;
  const copied = clip ? await withTimeout(clip(l.url), 1500, false) : false;
  return [
    // mode=self je také úložiště (oprava w11: „v odkazu“ jen u dokumentu celého v adrese)
    tr("{0} – „{1}“ ({2}), platí do: {3}, {4}, {5} {6}", head, l.name, l.view === "drawing" ? tr("výkres") : tr("model"), exp, l.password ? tr("s heslem") : tr("bez hesla"), fmtBytes(l.bytes), l.mode === "link" ? tr("v odkazu") : tr("v úložišti")),
    `URL: ${l.url}`,
    // krátký odkaz (vlna 16): kód za # po čtveřicích k přečtení nebo opsání
    ...(l.rights ? [`  ${tr("příjemce smí: {0}", rightsText(l.rights))} – ${honestNote()}`] : []),
    ...(l.code ? [tr("  kód k přečtení nebo opsání: {0} ({1} znaků odkazu)", groupShareCode(l.code), l.url.length)] : []),
    // co odkaz obsahuje (vlna 22, bod 16) – stejný popis jako výpis `= … link … content=…`
    ...(content ? [tr("  obsah odkazu: {0}", shareContentText(content))] : []),
    ...(clip ? [copied ? tr("  (zkopírováno do schránky)") : tr("  (schránka není dostupná – adresu zkopírujte z protokolu)")] : []),
  ];
}

async function shareCmd(ctx: OpCtx, e: Emit, cmd: Extract<OutCmd, { kind: "share" }>): Promise<void> {
  const own = runOf(ctx).doc;
  shareStarted(own.name);
  const project = cmd.whole ? await import("../../w28projekt/whole") : null;
  const full = project?.wholeProject(own, ctx.ws) ?? null;
  if (project && full) {
    for (const t of [project.attachedText(full), project.bareText(full)]) if (t) e.code("msg.note", { text: t });
    if (full.lost.length) e.code("share.picked", { text: project.lostText(full) });
  }
  const all = full?.doc ?? own;
  const pick = cmd.pick ? await (await import("../../w28projekt/op")).pickedToShare(all, cmd.pick, !!cmd.agreed) : null;
  for (const n of pick?.notes ?? []) e.code("share.picked", { text: n });
  const d = pick?.doc ?? all;
  if (isEmptyDoc(d)) throw new Error(tr("Prázdný dokument nelze sdílet – nejdřív vytvořte nebo otevřete díl."));
  const view = cmd.view ?? "model";
  if (view === "drawing" && !d.drawings?.length) throw new Error(tr("sdílet výkres: dokument zatím nemá výkres – nejdřív „výkres A3 …“, nebo sdílejte model"));
  const hs = ctx.host.share;
  const r = await shareWithPolicy(
    d,
    {
      days: cmd.days === undefined ? SHARE_DEFAULT_DAYS : cmd.days,
      view,
      want: cmd.mode ?? "auto",
      shapes: async () => (await import("../files")).docShapes(d, ctx.ws, ctx.host.kernel), // VE28-17: příjemce díly nestaví
      ...(cmd.password ? { password: cmd.password } : {}),
      ...(cmd.from ? { from: cmd.from } : {}),
      ...(cmd.orLink ? { orLink: true } : {}),
      ...(hs ? { base: hs.base, store: hs.store } : {}),
      ...limitFor({ kernel: ctx.host.kernel, ws: ctx.ws, hooks: asmHooks(ctx) }, d, cmd.rights),
    },
    (n) => {
      // ℹ vypnutého úložiště jednou za běh (vlna 22, bod 16) – délka každého odkazu je v jeho výpisu `= … chars=`
      if (n.code === "share.store-off" && ctx.report.entries.some((x) => x.code === "share.store-off")) return;
      e.code(n.code, { ...(n.args ? { args: n.args } : {}), ...(n.text ? { text: n.text } : {}) });
    },
  );
  if (!r) return;
  const content = shareContent(d);
  // snímek dokumentu v odkazu (R20): `odkaz`, `odkaz ověřit` a konec běhu ho porovnají s dokumentem
  const { shareSnap } = await import("../../share-stale");
  const l: LastLink = { url: r.url, mode: r.mode, bytes: r.bytes, exp: r.exp, name: d.name, view, password: r.password, content, ...(pick ? {} : { snap: shareSnap(own) }), run: ctx.report, ...(r.rights ? { rights: r.rights } : {}), ...(r.code ? { code: r.code } : {}), ...(r.note ? { note: r.note } : {}), ...(r.id ? { id: r.id } : {}), ...(r.del ? { del: r.del } : {}) };
  rememberLink(l);
  // vlna 25 kolo 9 (msg): odkaz a zvolená platnost do zakázky – další proces je zná (w25msg/job-link.ts)
  (await import("../../w25msg/job-link")).rememberJobLink(ctx, { url: r.url, days: cmd.days === undefined ? SHARE_DEFAULT_DAYS : cmd.days, view, name: d.name });
  reportLink(ctx, l);
  if (project && !r.rights) await shareWhole(ctx, e, d, r.url, cmd.password);
  const lines = await linkLines(ctx, l, tr("✓ sdílený odkaz vytvořen"), content);
  e.console(...lines);
  e.ok(lines[0].replace(/^✓\s*/, ""));
  (await import("../../w28provazani/report")).tellOutdated(ctx, d); // BD28-16: odkaz odchází s neaktuálním výkresem nebo soubory
}

/** `sdílet celý projekt` (KT28-19): odkaz se hned otevře jako u příjemce a jeho díly, podsestavy a listy se spočítají */
async function shareWhole(ctx: OpCtx, e: Emit, d: CadDoc, url: string, password: string | undefined): Promise<void> {
  const { countKv, countText, projectCount, sameCount } = await import("../../w28projekt/whole");
  const { verifyShareLink } = await import("../../share-verify");
  const want = projectCount(d);
  const r = await verifyShareLink(url, password ? { password } : {});
  await (await import("../../w25mcpx/link-verified-mark")).rememberVerifiedLink(ctx, [url], ...(r.ok ? [] : [r.reason]));
  if (!r.ok) return e.code((await import("../../w25drw5/link-unverified")).linkFailCode(r.reason), { args: [r.reason, r.text] });
  const got = r.project;
  const same = sameCount(want, got);
  ctx.report.measure(ctx.line, "project", `want=${countKv(want)} link=${countKv(got)} complete=${same ? 1 : 0}`, { doc: d.name, data: { want, got } });
  if (!same) throw new Error(tr("odkaz není úplný – má být {0}; po otevření je {1}", countText(want), countText(got)));
  e.ok(tr("odkaz otevřen jako u příjemce a je úplný: {0}", countText(got)));
}

/**
 * Odkaz do reportu (vlna 22, bod 16): `shares[]` (každý odkaz běhu, `share` = poslední → řádek O) a výpis
 * `= L<n> link "<dokument>" url=… mode=… exp=… view=… pw=… bytes=… chars=… content=… comp=… parts=… sheets=… files=…`
 * – adresa každého `sdílet` zůstane v plném i stručném protokolu a v JSON, i když skript sdílí víckrát.
 */
function reportLink(ctx: OpCtx, l: LastLink): void {
  const info = { ...shareInfo(l), line: ctx.line, view: l.view, password: l.password, ...(l.rights ? { rights: l.rights } : {}), ...(l.content ? { content: l.content } : {}) };
  ctx.report.setShare(info);
  ctx.report.measure(ctx.line, "link", shareLinkKv(info, l.content), { doc: l.name, data: info });
}

async function linkCmd(ctx: OpCtx, e: Emit, cmd: Extract<OutCmd, { kind: "link" }>): Promise<void> {
  if (cmd.perm) return rightsCmd({ ctx, print: (x) => e.console(...x), ok: (t) => e.ok(t) }, cmd.perm);
  if (cmd.verify) return verifyLinkCmd(ctx, e, cmd.verify);
  if (cmd.act === "qr") return qrLinkCmd(ctx, e, (f, what, label) => deliver(ctx, e, f, what, label, "file")); // vlna 25 A09
  const l = lastShareLink();
  const failed = failedShareText(l?.url);
  if (failed) throw new Error(failed);
  if (!l) throw new Error(tr("zatím žádný sdílený odkaz – vytvořte ho příkazem „sdílet“"));
  if (cmd.act) return linkActCmd(ctx, e, l, cmd.act);
  reportLink(ctx, l);
  // R20: odkaz je snímek – dokument změněný po sdílení = ⚠ share.stale (odkaz se sám neaktualizuje), ne ✓
  const stale = await staleLinkText(ctx, l);
  const lines = await linkLines(ctx, l, stale ? tr("ℹ poslední sdílený odkaz") : tr("✓ poslední sdílený odkaz"), l.content);
  e.console(...lines);
  if (stale) e.code("share.stale", { args: [stale] });
  else e.ok(lines[0].replace(/^✓\s*/, ""));
}

/**
 * `odkaz kopírovat|zpráva|whatsapp|e-mail|zneplatnit` (vlna 24, kolo 4 – 2DSH-011 až 2DSH-018): tlačítka dialogu Sdílet
 * odkazem nad posledním odkazem běhu – pro díl, sestavu i samostatný 2D výkres stejně. Zpráva má týž text jako dialog
 * (share.ts `shareMessage`), WhatsApp a e-mail tytéž adresy (`https://wa.me/?text=…`, `mailto:?subject=…&body=…`) – agent je
 * otevře nebo předá. Schránka jen v aplikaci (v CLI ℹ ui.no-view + adresa v protokolu). Zneplatnit jde jen krátký odkaz
 * vlastního úložiště (jako tlačítko „Zneplatnit odkaz“) – odkaz s dokumentem v adrese nikde uložený není (✗ s důvodem).
 */
async function linkActCmd(ctx: OpCtx, e: Emit, l: LastLink, act: NonNullable<Extract<OutCmd, { kind: "link" }>["act"]>): Promise<void> {
  if (l.revoked) throw new Error(tr("odkaz {0} byl zneplatněn – nový vytvoří „sdílet“", l.url));
  if (act === "revoke") {
    if (l.mode !== "self" || !l.id || !l.del) {
      const why = l.mode === "link" ? tr("dokument je celý v adrese odkazu a nikde uložený není – platí do konce platnosti") : tr("odkaz není z vlastního úložiště webu (jen ten jde smazat tokenem)");
      throw new Error(tr("odkaz zneplatnit: tento odkaz zneplatnit nejde – {0}; příště „sdílet úložiště“", why));
    }
    const { revokeShare } = await import("../../share");
    const ok = await revokeShare({ mode: l.mode, id: l.id, del: l.del });
    if (!ok) throw new Error(tr("odkaz zneplatnit: úložiště neodpovědělo – zkuste to znovu (odkaz zatím platí)"));
    l.revoked = true;
    const text = tr("odkaz zneplatněn – šifrovaný dokument „{0}“ byl ze serveru smazán, odkaz {1} se už neotevře", l.name, l.url);
    e.console(`✓ ${text}`);
    e.ok(text);
    return;
  }
  const { shareMessage } = await import("../../share");
  const msg = shareMessage(l.name, { url: l.url, mode: l.mode, bytes: l.bytes, exp: l.exp, password: l.password });
  const stale = await staleLinkText(ctx, l);
  const clip = ctx.host.ui?.clipboard;
  const copyLine = async (text: string, what: string) => {
    if (!clip) return coded(ctx, "ui.no-view", { args: [tr("zkopírovat {0} do schránky", what)] });
    const ok = await withTimeout(clip(text), 1500, false);
    if (!ok) throw new Error(tr("kopírování do schránky se nezdařilo (prohlížeč ho nedovolil) – {0} je v protokolu výše", what));
    e.console(tr("  (zkopírováno do schránky)"));
  };
  const done = (text: string) => {
    if (stale) e.code("share.stale", { args: [stale] });
    else {
      e.console(`✓ ${text}`);
      e.ok(text);
    }
  };
  /*
   * Výsledek tlačítka do protokolu (vlna 24, kolo 6 – VER4-b-2DSH-012/017/018, REG4-3-1): konzole prohlížeče (`e.console`)
   * se do stručného / plného protokolu CLI a HTTP ani do JSON nepřenáší, proto adresa a zpráva jdou i jako výpis
   * `= L<n> link "<dokument>" act=copy|message|whatsapp|email chars=<n>` s řádky obsahu (stručný protokol, když se vejdou;
   * plný protokol a JSON `data` vždy celé).
   */
  const listing = (kind: typeof act, body: string, data: Record<string, string>) =>
    ctx.report.measure(ctx.line, "link", [`act=${kind} chars=${body.length}`, ...body.split("\n")].join("\n"), { doc: l.name, data: { act: kind, ...data } });
  if (act === "copy") {
    e.console(`URL: ${l.url}`);
    listing(act, l.url, { url: l.url });
    await copyLine(l.url, tr("odkaz"));
    return done(tr("odkaz „{0}“ ({1} znaků) připraven ke vložení do zprávy", l.name, l.url.length));
  }
  if (act === "message") {
    e.console(tr("Zpráva s odkazem:"), ...msg.split("\n").map((x) => `  ${x}`));
    listing(act, msg, { url: l.url, text: msg });
    await copyLine(msg, tr("zpráva s odkazem"));
    return done(tr("zpráva s odkazem na „{0}“ připravena ({1} znaků)", l.name, msg.length));
  }
  const url = act === "whatsapp" ? `https://wa.me/?text=${encodeURIComponent(msg)}` : `mailto:?subject=${encodeURIComponent(`Mnástrojárna CAD – ${l.name}`)}&body=${encodeURIComponent(msg)}`;
  e.console(act === "whatsapp" ? `WhatsApp: ${url}` : `E-mail: ${url}`);
  listing(act, url, { url: l.url, href: url, text: msg });
  done(act === "whatsapp" ? tr("zpráva s odkazem pro WhatsApp připravena – adresa výše otevře WhatsApp s vloženou zprávou") : tr("e-mail s odkazem připraven – adresa výše otevře poštovní program s předmětem a zprávou"));
}

/** text ⚠ share.stale pro odkaz `l` proti dokumentu téhož názvu v běhu / prostoru (null = odpovídá nebo dokument není) */
async function staleLinkText(ctx: OpCtx, l: Pick<LastLink, "snap" | "name">, o: { loose?: boolean } = {}): Promise<string | null> {
  if (!l.snap) return null;
  const cur = runOf(ctx).doc;
  const d = cur.name === l.name ? cur : (ctx.ws.findPart?.(l.name) ?? null);
  if (!d) return null;
  const { shareStaleText } = await import("../../share-stale");
  return shareStaleText(l.snap, d, o);
}

/**
 * `odkaz ověřit [<odkaz|kód>] [heslo X]` (vlna 22, bod 16 – share-verify.ts): odkaz se otevře jako u příjemce (úložiště
 * webu odkazu, dešifrování, rozbalení, kontrola dokumentu a platnosti) – nic se neotevře ani nezmění. Funkční odkaz = ✓
 * s režimem, platností a obsahem; nefunkční = ✗ share.link-broken s důvodem (useknutý / poškozený / heslo / platnost /
 * nenalezen / síť). Vždy výpis `= L<n> link url=… ok=1|0 …`. Bez adresy = poslední odkaz („sdílet“ v tomtéž běhu).
 */
async function verifyLinkCmd(ctx: OpCtx, e: Emit, v: { url?: string; password?: string }): Promise<void> {
  const last = async () => lastShareLink()?.url ?? (await import("../../w25msg/job-link")).persistedLinkUrl(runOf(ctx).doc);
  const failed = v.url ? null : failedShareText(await last());
  if (failed) throw new Error(failed);
  // vlna 25 kolo 9 (msg, ver8 P3): bez adresy i v novém procesu – odkaz zakázky / QR listu (w25msg/job-link.ts)
  const url = v.url ?? (await last());
  if (!url) throw new Error(tr("odkaz ověřit: chybí odkaz – zadejte odkaz nebo kód (odkaz ověřit https://…/s#KÓD), nebo nejdřív „sdílet“"));
  // integrace kola 12: s vypnutým úložištěm (ukázky selftestu, --share-store off, zkoušky) se odkaz mimo tento počítač přes síť neověřuje
  if ((await import("../../w25int12/link-offline")).verifyOffline(ctx.host.share, url)) throw new Error(tr("odkaz ověřit: úložiště odkazů je v tomto běhu vypnuté (--share-store off, zkouška) – odkaz mimo tento počítač se přes síť neověřuje; ověřte ho v běhu s úložištěm (--share-store <URL>)"));
  if (isFileLink(url)) return verifyFileLinkCmd(ctx, e, url); // vlna 25 A09: odkaz na soubor (PDF) jako příjemce
  const { verifyShareLink } = await import("../../share-verify");
  const r = await verifyShareLink(url, v.password ? { password: v.password } : {});
  const doc = r.ok ? r.content.doc : undefined;
  if (r.ok) {
    const exp = r.exp ? new Date(`${r.exp}T00:00:00Z`).toLocaleDateString(cadLocale(), { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" }) : tr("bez omezení");
    const where = r.mode === "link" ? tr("dokument v odkazu") : tr("v úložišti");
    const { countText } = await import("../../w28projekt/whole");
    const nested = r.project.sheets > r.content.sheets ? ` · ${tr("celý projekt: {0}", countText(r.project))}` : ""; // listy dílů a podsestav (KT28-19)
    const text = tr("odkaz se otevře ({0} znaků, {1}, platí do: {2}, {3}): {4}", r.chars, where, exp, r.view === "drawing" ? tr("výkres") : tr("model"), shareContentText(r.content)) + nested + (r.limit ? ` · ${tr("příjemce smí: {0}", rightsText(r.limit))}` : "");
    // R20: dokument v odkazu proti dokumentu téhož názvu – starší stav = ⚠ share.stale. Odkaz z tohoto běhu (`sdílet`) se
    // porovná stejně jako `odkaz` (snímek při sdílení, celý obsah – OPP2-15); cizí odkaz podle dokumentu, který nese
    // (revize modelu, výkresy, název, materiál, vlastnosti, popisy ploch)
    const own = lastShareLink();
    const stale = own?.snap && own.url === r.url ? await staleLinkText(ctx, own) : r.snap ? await staleLinkText(ctx, { snap: r.snap, name: r.content.doc }, { loose: true }) : null;
    if (stale) {
      e.console(`ℹ ${text}`);
      e.code("share.stale", { args: [stale] });
      await (await import("../../w25mcpx/link-verified-mark")).rememberVerifiedLink(ctx, [url, r.url], "stale"); // kolo 15 (drw6): poslední výsledek platí i mezi běhy
    } else {
      e.console(`✓ ${text}`);
      e.ok(text);
      await (await import("../../w25mcpx/link-verified-mark")).rememberVerifiedLink(ctx, [url, r.url]); // vlna 25 kolo 12 (mcpx): ověření přežije proces
    }
    // vlna 25 a15b (A21): stav předání jde s odkazem – K POTVRZENÍ / BLOKOVÁNO vidí i příjemce
    if (r.handover) {
      const { sharedHandoverText } = await import("../../share-handover");
      e.code("msg.note", { text: sharedHandoverText(r.handover) });
    }
  } else {
    e.code((await import("../../w25drw5/link-unverified")).linkFailCode(r.reason), { args: [r.reason, r.text] });
    await (await import("../../w25mcpx/link-verified-mark")).rememberVerifiedLink(ctx, [url, r.url], r.reason); // kolo 15 (drw6): neúspěch ruší dřívější ověření i mezi běhy
  }
  ctx.report.measure(ctx.line, "link", verifyKv(r.ok ? { ok: true, url: r.url, mode: r.mode, exp: r.exp, content: r.content, chars: r.chars } : { ok: false, url: r.url, reason: r.reason, chars: r.chars }), { ...(doc ? { doc } : {}), data: r });
}

/* ───────────────────────── příkaz ───────────────────────── */

export const outOp: OpHandler<"out"> = async (op, ctx) => {
  const e = emitter(ctx);
  const cmd = op.cmd;
  const need = rightForCmd(cmd); // omezený odkaz (SO28): odmítne se hned, ne až po výpočtu
  if (need) demand(need);
  // doklad původu (vlna 25, A10): dokument se zakázkou se před výstupem přehraje, výstup pak nese štítek podle skutečnosti
  if (cmd.kind === "export" || cmd.kind === "drawing" || cmd.kind === "share") await (await import("../provenance-replay")).ensureForOutput(ctx);
  // posuvník stromu (kolo 18, rollback.ts): výstup z vráceného modelu nikdy tiše jako úplný – ⚠ out.rolled-back (předat = BLOKOVÁNO)
  if ((cmd.kind === "export" && cmd.format !== "mcad") || cmd.kind === "drawing" || cmd.kind === "share") {
    const roll = rollText(runOf(ctx).doc);
    if (roll && (runOf(ctx).doc.kind ?? "part") === "part") coded(ctx, "out.rolled-back", { args: [roll, cmd.kind === "export" ? cmd.format.toUpperCase() : cmd.kind === "drawing" ? tr("výkres {0}", cmd.format.toUpperCase()) : tr("odkaz")] });
  }
  switch (cmd.kind) {
    // exporty · výstupy [zastaralé] · přepočítat vše (vlna 22, bod 20 – engine/outputs-ops.ts)
    case "exports":
    case "outputs":
    case "recompute":
    case "links": // aktualizovat výstupy (BD28-18)
    case "family": // rodina souborů (R26-07)
    case "partDrawings": // výkresy dílů (bod 19, kolo 7)
      return outputsCmd(ctx, cmd);
    case "save":
      return saveProject(ctx, e, cmd, tr("uloženo"));
    case "export": {
      if (!cmd.part) return export3d(ctx, e, cmd);
      // jen jedna komponenta sestavy (vlna 26, B5): vlastní dokument i klíč výsledků, sestava a její záznamy beze změny
      const d = runOf(ctx).doc;
      if (d.kind !== "assembly") throw new Error(tr("export podsestavy: otevřený dokument „{0}“ není sestava – celý model exportuje „export {1}“", d.name, cmd.format));
      const c = findComp(d, cmd.part);
      const sub: OpCtx = { ...ctx, run: { ...runOf(ctx), doc: { ...componentDoc(c), name: c.name }, openNew: true, tabbed: false, docId: `${docKeyOf(ctx)}:${c.id}` } as OpCtx["run"] };
      return export3d(sub, emitter(sub), cmd);
    }
    case "drawing":
      return exportDrawingCmd(ctx, e, cmd);
    case "checkPreview":
      return checkPreviewCmd(ctx, e, cmd);
    case "sketch":
      return exportSketch(ctx, e, cmd);
    case "share":
      return shareCmd(ctx, e, cmd);
    case "project": {
      const { projectCmd } = await import("../../w28projekt/op");
      const say = (level: "error" | "warn") => (text: string) => e.code(level === "error" ? "out.check-failed" : "drawing.warning", { text, level });
      return projectCmd(ctx, cmd, { console: (l) => e.console(l), item: (p) => void ctx.report.measure(ctx.line, "project", p, { doc: runOf(ctx).doc.name }), ok: (t) => e.ok(t), warn: say("warn"), error: say("error"), deliver: (f, what) => deliver(ctx, e, { ...f, format: f.format as Out["format"] }, what, "ZIP", "file") });
    }
    case "script":
      return exportScript(ctx, e, cmd);
    case "link":
      return linkCmd(ctx, e, cmd);
    case "outcheck":
      return outCheckCmd(ctx, e, cmd);
  }
};
