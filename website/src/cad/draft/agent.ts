/**
 * 2D výkres pro AI agenty: textové příkazy `2d …` (cs), `2d …` / `draft …` (en), `2d …` / `zeichnen …` (de)
 * a JavaScript API `window.mcad.draft(text)` se strukturovaným výsledkem. Příkaz za předponou je libovolný příkaz
 * 2D výkresu (jako na příkazovém řádku: `2d čára 0,0 100,0 @0,50`), více příkazů na řádku odděluje „;“.
 */
import { newRadiusLines } from "../w26pohyb/radius-label";
import { tr } from "../i18n";
import { checksSource, draftOutdatedText, isSourceCmd, runSourceCmd, sourceLine, sourceState } from "../w26vykres/draft-source";
import type { CadDoc } from "../types";
import "./index";
import { runScriptAsync, splitScript, tokenize, type DraftPart } from "./commands";
import { setDraftDocs } from "./w27vykres2d/compare";
import { withFeatures } from "./w27vykres2d/part-doc";
import { draftLine, draftUndoLine, setDraftStatusHook } from "./prefix";
import { emptyDraftDoc, isDraftDoc, normalizeDraftDoc } from "./doc";
import { pruneSelection, sessionFor, type DraftCmdResult } from "./session";
import { draftStatus, draftStatusText, type DraftStatus } from "./status";
import { parseUnits } from "./units";
import { draftDimTextHints, draftExportGuard, draftNotesGuard, stampDraftAgent, type DraftNotesFinding } from "./agent-notes";
import { loadedDraftText } from "./notes-sort";
import type { DraftModel, DraftUnits } from "./model";
import { drawsByHand, handDrawn, handText, isPurposeCmd, MANUAL_CODE, purposeText, purposeWarns, PURPOSE_CODE, runPurposeCmd, type HandState, type NearModel } from "../w27rucne/manual-draft";

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss");

/** příkazy, které z výkresu dělají výstup */
const OUTPUT_W = /^-?(tisk|tisknout|plot|print|drucken|export\S*|dxfout|saveas|ulozit-jako)$/;
const NEW = ["novy", "nova", "new", "neu"];

export { draftLine, draftUndoLine };

/**
 * ST28-04: odmítnutý příkaz spotřebuje čísla objektů, která by založil. Skript psaný předem počítá s čísly podle pořadí
 * příkazů – bez toho by každý další příkaz ukazoval na jiný objekt.
 */
const keepSeq = (kept: DraftModel, rejected: DraftModel): DraftModel => (rejected.seq > kept.seq ? { ...kept, seq: rejected.seq } : kept);

/** sběr strukturovaných výsledků pro window.mcad.draft */
let collector: DraftCmdResult[] | null = null;
/** běh window.mcad.draft změnil dokument (počká se na jeho zápis v aplikaci) */
let collectorChanged = false;

/**
 * `logSrc[i]` = index řádku vstupního textu (dělení „\n“), ze kterého je `log[i]` – dávka navazujících řádků `2d …`
 * je jedna operace enginu, ale protokol ukazuje skutečný řádek skriptu (TXT-04).
 */
/** kód záznamu protokolu pro řádek výpisu 2D příkazu (jinak msg.error / msg.warn podle značky) */
export type DraftLogCode = string;
export type DraftApplyResult = { doc: CadDoc; changed: boolean; newDoc?: CadDoc; /** díl, do kterého přibyla skica z výkresu (DD27-10) */ into?: { from: CadDoc; doc: CadDoc }; log: string[]; logSrc: number[]; results: DraftCmdResult[]; logCode?: Record<number, DraftLogCode> };

/**
 * Provede text 2D příkazů nad dokumentem (bez GUI). `2d nový [název] [mm|cm|m|in]` založí nový výkres (newDoc –
 * aplikace ho otevře v nové záložce); ostatní příkazy pracují s otevřeným 2D výkresem.
 */
export async function applyDraftText(doc: CadDoc, text: string, env: { /** otevřené dokumenty (N20-10: revize zdrojového modelu listu) */ docs?: () => CadDoc[]; now?: () => number; /** model ze vstupů a výstupní složky (MG27-13) */ nearModel?: () => Promise<NearModel | null> } = {}): Promise<DraftApplyResult> {
  if (env.docs) setDraftDocs(env.docs);
  const log: string[] = [];
  const logSrc: number[] = [];
  const results: DraftCmdResult[] = [];
  const logCode: Record<number, DraftLogCode> = {}; // kolo 18 (fronta): ✗ pravidel textu nese vlastní kód (drawing.note-*), ne msg.error
  let cur = doc;
  let newDoc: CadDoc | undefined;
  let changed = false;
  let into: DraftApplyResult["into"];
  // MG27-13: ruční kreslení modelu – STOP se zapíše jednou, další kreslicí příkazy listu se neprovedou
  let near: Promise<NearModel | null> | undefined;
  const handOf = (d: CadDoc): Promise<HandState | null> => handDrawn(d as Parameters<typeof handDrawn>[0], env.docs?.() ?? [], env.nearModel ? () => (near ??= env.nearModel!()) : undefined);
  const stopped = new Set<string>();
  // řádky vstupu zvlášť (splitScript dělí stejně: „\n“, pak „;“ mimo uvozovky) – každý záznam protokolu zná svůj řádek
  const items = text.split(/\r?\n/).flatMap((raw, src) => splitScript(raw).map((line) => ({ line, src })));
  let prevSrc = 0;
  for (const { line, src } of items) {
    while (logSrc.length < log.length) logSrc.push(prevSrc);
    prevSrc = src;
    const t = tokenize(line);
    if (NEW.includes(fold(t[0] ?? ""))) {
      let units: DraftUnits | undefined;
      const nameParts: string[] = [];
      for (const w of t.slice(1)) {
        const u = parseUnits(w);
        if (u) units = u;
        else nameParts.push(w);
      }
      newDoc = emptyDraftDoc(nameParts.join(" ") || tr("Nový 2D výkres"), { units });
      cur = newDoc;
      log.push(tr("✓ nový 2D výkres „{0}“ ({1}) – nová záložka", newDoc.name, newDoc.draft!.vars.units));
      continue;
    }
    if (!isDraftDoc(cur)) {
      const msg = tr("otevřený dokument „{0}“ není 2D výkres – nejdřív „2d nový“ nebo přepněte na záložku s 2D výkresem", cur.name);
      log.push(`✗ ${msg}`);
      results.push({ cmd: t[0] ?? "", input: line, ok: false, log: [], error: msg, created: [], changed: [], deleted: [] });
      continue;
    }
    // N20-10: list a jeho zdrojový model
    if (isSourceCmd(t[0])) {
      try {
        const r = runSourceCmd(cur, t.slice(1), env.docs?.() ?? [], new Date(env.now?.() ?? Date.now()).toISOString());
        log.push(...r.log);
        if (r.doc !== cur) {
          cur = r.doc as typeof cur;
          if (newDoc) newDoc = cur;
          else changed = true;
        }
        results.push({ cmd: "SOURCE", input: line, ok: true, log: r.log, created: [], changed: [], deleted: [], data: { source: cur.draftSource ?? null } });
      } catch (e) {
        log.push(`✗ ${(e as Error).message}`);
        results.push({ cmd: "SOURCE", input: line, ok: false, log: [], error: (e as Error).message, created: [], changed: [], deleted: [] });
      }
      continue;
    }
    if (isPurposeCmd(t[0])) {
      try {
        const r = runPurposeCmd(cur, t.slice(1));
        for (const l of r.log) if (log.push(l) && r.code) logCode[log.length - 1] = r.code;
        if (r.doc !== cur) {
          cur = r.doc as typeof cur;
          if (newDoc) newDoc = cur;
          else changed = true;
        }
        results.push({ cmd: "PURPOSE", input: line, ok: true, log: r.log, created: [], changed: [], deleted: [], data: { purpose: cur.draft?.ext?.purpose ?? null } });
      } catch (e) {
        log.push(`✗ ${(e as Error).message}`);
        results.push({ cmd: "PURPOSE", input: line, ok: false, log: [], error: (e as Error).message, created: [], changed: [], deleted: [] });
      }
      continue;
    }
    if (OUTPUT_W.test(fold(t[0] ?? ""))) {
      const h = await handOf(cur);
      if (h) {
        const msg = tr("výstup odmítnut – {0}", handText(h));
        logCode[log.push(`✗ ${msg}`) - 1] = MANUAL_CODE;
        results.push({ cmd: t[0] ?? "", input: line, ok: false, log: [], error: msg, created: [], changed: [], deleted: [] });
        continue;
      }
      const u = cur.draft.ext?.purpose;
      if (purposeWarns(u, env.docs?.() ?? [])) logCode[log.push(`⚠ ${purposeText(u)}`) - 1] = PURPOSE_CODE;
    }
    if (cur.draftSource && checksSource(t[0])) {
      const st = sourceState(cur, env.docs?.() ?? []);
      const old = draftOutdatedText(st);
      if (old) logCode[log.push(`⚠ ${old}`) - 1] = "draft.outdated";
      else log.push(tr("· {0}", sourceLine(st)));
    }
    const model = cur.draft as DraftModel;
    const s = sessionFor(model);
    // export textovou cestou (vlna 23): 2D výkres s porušením pravidel textu agenta se nezapíše; text ze souboru z disku = ⚠ (D1)
    if (["export", "exportovat", "exportieren", "dxfout", "saveas"].includes(fold(t[0] ?? ""))) {
      const g = draftExportGuard(model);
      if (g.bad.length) {
        const msg = tr("export odmítnut – {0}{1}", g.bad[0].text, g.bad.length > 1 ? tr(" (a dalších {0} nálezů – 2d stav)", g.bad.length - 1) : "");
        log.push(`✗ ${t[0]}: ${tr("pravidla výkresu pro agenty – {0}", msg)}`);
        results.push({ cmd: t[0] ?? "", input: line, ok: false, log: [], error: msg, created: [], changed: [], deleted: [] });
        continue;
      }
      if (g.loaded.length) log.push(`⚠ ${loadedDraftText(g.loaded)}`);
    }
    const r0 = await runScriptAsync(model, s, line, { interactive: false, ui: { docName: () => cur.name } }); // kolo 16 (CLI16-02): soubor podle dokumentu
    // co příkaz agenta zapsal nebo změnil, je text agenta (D1)
    const r = r0.model !== model ? { ...r0, model: stampDraftAgent(model, r0.model) } : r0;
    const res = r.results[0];
    const byHand = !!res?.ok && r.model !== model && drawsByHand(res.cmd, res.created.length);
    if (byHand) {
      const h = await handOf(cur);
      if (h) {
        const msg = handText(h);
        cur = { ...cur, draft: keepSeq(model, r.model) };
        if (!stopped.has(model.id)) logCode[log.push(`✗ ${msg}`) - 1] = MANUAL_CODE;
        stopped.add(model.id);
        results.push({ ...res, ok: false, error: msg, created: [], changed: [], deleted: [] });
        continue;
      }
    }
    // pravidla textu výkresu pro agenty (vlna 23 – cad/draft/agent-notes.ts): text, který by je porušil, se nepřijme
    if (res?.ok && r.model !== model) {
      const bad = draftNotesGuard(model, r.model);
      if (bad.length) {
        cur = { ...cur, draft: keepSeq(model, r.model) };
        const msg = `${bad[0].text}${bad.length > 1 ? tr(" (a dalších {0})", bad.length - 1) : ""}`;
        log.push(`✗ ${res.cmd}: ${tr("pravidla výkresu pro agenty – {0}", msg)}`);
        logCode[log.length - 1] = bad[0].code;
        results.push({ ...res, ok: false, error: msg, created: [], changed: [], deleted: [] });
        continue;
      }
    }
    results.push(...r.results);
    if (res) {
      if (res.ok) {
        // Q26-12: ⚠ příkazu s vlastním kódem (`data.logCodes`: text řádku → kód) – ne msg.warn bez kódu
        const lc = res.data?.logCodes as Record<string, string> | undefined;
        for (const l of res.log.length ? res.log : [tr("✓ {0}", res.cmd)]) {
          log.push(l);
          if (lc?.[l]) logCode[log.length - 1] = lc[l];
        }
      }
      else log.push(`✗ ${res.cmd}: ${res.error}`);
      // vlna 26 (Q26-05): varování tisku z prostoru modelu nese vlastní kód (dřív msg.warn – v hlášení „varování: *“)
      const pw = res.ok ? res.log.indexOf(String(res.data?.plotSpaceWarn ?? "\u0000")) : -1;
      if (pw >= 0) logCode[log.length - res.log.length + pw] = "draft.plot-space-mismatch";
      const nm = res.data?.newModel as DraftModel | undefined;
      if (nm) {
        newDoc = normalizeDraftDoc({ ...emptyDraftDoc(String(res.data?.name ?? tr("Výkres"))), draft: nm });
        cur = newDoc;
        delete res.data!.newModel;
        continue;
      }
      const part = res.ok ? (res.data?.part as DraftPart | undefined) : undefined;
      if (part) {
        const from = part.into ? (env.docs?.() ?? []).find((d) => d.name === part.into && !isDraftDoc(d) && d.kind !== "assembly") : undefined;
        if (part.into && !from) {
          const msg = tr("díl „{0}“ není otevřený", part.into);
          log.push(`✗ ${msg}`);
          Object.assign(results[results.length - 1], { ok: false, error: msg });
          continue;
        }
        const d = withFeatures(from ?? null, part.name, part.features);
        if (from) into = { from, doc: d };
        else newDoc = d;
        log.push(from ? tr("✓ skica přidána do dílu „{0}“", d.name) : tr("✓ nový díl „{0}“ ze skicy výkresu – nová záložka", d.name));
        cur = d;
        continue;
      }
    }
    if (res?.ok && r.model !== model) for (const l of newRadiusLines(model, r.model, log)) logCode[log.push(l) - 1] = "draft.radius-label"; // N21-04: i po úpravě textu nebo oblouku
    if (res?.ok && r.model !== model) log.push(...draftDimTextHints(model, r.model)); // Q26-10: text tvaru kóty → rada „kótujte“
    if (r.model !== model) {
      cur = { ...cur, draft: r.model, ...(byHand ? { draftHand: { n: (cur.draftHand?.n ?? 0) + 1 } } : {}) };
      if (!newDoc) changed = true;
      else newDoc = cur;
      pruneSelection(s, r.model);
    }
  }
  while (logSrc.length < log.length) logSrc.push(prevSrc);
  if (collector) {
    collector.push(...results);
    collectorChanged = collectorChanged || changed || !!newDoc;
  }
  return { doc: newDoc || into ? doc : cur, changed: into ? false : changed, newDoc, ...(into ? { into } : {}), log, logSrc, results, ...(Object.keys(logCode).length ? { logCode } : {}) };
}

/** výsledek window.mcad.draft */
export type DraftApiResult = { ok: boolean; log: string; results: DraftCmdResult[]; status: DraftStatus | null; doc: string };

/**
 * window.mcad.draft(text): každý řádek / příkaz za „;“ je 2D příkaz (předpona „2d“ se doplní). Provede se stejnou cestou
 * jako textové příkazy (historie, nová záložka) a vrátí strukturované výsledky + stav výkresu.
 */
export async function draftApi(text: string, run: (t: string) => Promise<string>, getDoc: () => CadDoc): Promise<DraftApiResult> {
  const lines = splitScript(text).map((l) => (draftLine(l) !== null ? l : `2d ${l}`));
  collector = [];
  collectorChanged = false;
  const before = getDoc();
  let log = "";
  try {
    log = await run(lines.join("\n"));
  } finally {
    // výsledky se sbírají i při výjimce
  }
  const results = collector ?? [];
  collector = null;
  // zápis do dokumentu se v aplikaci projeví až po vykreslení – počkat (nejvýš 2 s), ať stav odpovídá výsledkům
  const changes = collectorChanged;
  for (let i = 0; changes && i < 80 && getDoc() === before; i++) await new Promise((r) => setTimeout(r, 25));
  const d = getDoc();
  return {
    ok: results.every((r) => r.ok) && !/^✗/m.test(log),
    log,
    results,
    status: isDraftDoc(d) ? draftStatus(d.draft, sessionFor(d.draft)) : null,
    doc: d.name,
  };
}

/** textový stav 2D dokumentu (konec protokolu textových příkazů, stav v konzoli) */
export function draftDocStatus(d: CadDoc): string {
  return isDraftDoc(d) ? draftStatusText(d.draft, sessionFor(d.draft), d.name) : "";
}

setDraftStatusHook(draftDocStatus);

/** window.mcad.draftImport: DXF / DWG jako nový 2D výkres (otevře ho aplikace) */
export async function draftImportApi(file: { name: string; base64?: string; text?: string }, open: (d: CadDoc) => void): Promise<{ ok: boolean; note: string; status: DraftStatus }> {
  const { draftImport, fromB64 } = await import("./io");
  const bytes = file.base64 !== undefined ? fromB64(file.base64) : new TextEncoder().encode(file.text ?? "");
  const r = await draftImport(file.name, bytes);
  const d = normalizeDraftDoc({ ...emptyDraftDoc(file.name.replace(/\.[^.]+$/, "")), draft: r.model });
  open(d);
  return { ok: true, note: r.note, status: draftStatus(d.draft!, sessionFor(d.draft!)) };
}
