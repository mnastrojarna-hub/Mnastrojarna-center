"use client";
/**
 * Rodina souborů dílu a sestavy v aplikaci (R26): z otevřených karet a dokumentu složí horní řadu a pruh členů, vytvoří chybějící
 * soubor, přepíše zastaralé a hlídá pojistky. Stavy a plán: cad/w26rodina/family.ts; přístup k souborům: file-links.ts.
 *
 * Pravidla přepisu (R26-02, -03, -06):
 *  * sám se přepíše jen soubor, který program zapsal, má k němu povolení a nikdo ho mezitím nezměnil; jinak „Aktualizovat vše“;
 *  * až po uložení, nebo po chvíli klidu; u velké sestavy jen po uložení; nikdy při běžícím výpočtu;
 *  * vydaný výkres se nepřepíše, nabídne se nová revize a soubor vznikne vedle vydaného;
 *  * nový obsah se zapíše, až když je hotový a prošel kontrolou – chyba starý soubor nezničí.
 */
import { quietExports } from "../run-chip";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc, DrawingDoc, ExportFormat, ExportRecord, Feature } from "@/cad/types";
import type { DrawingExportFormat } from "@/cad/drawing-export";
import type { DrawingExtras } from "@/cad/drawing-agent";
import type { Settings } from "@/cad/settings";
import { formatName, modelId, recordExport, reexportCmd } from "@/cad/doc-outputs";
import { drawingKey, drawingLabel, drawingSets } from "@/cad/drawing-sets";
import { failText, recordExportFailure } from "@/cad/export-failures";
import { linkForTab, originName, staleCopies, type AsmLookup, type PartLookup } from "@/cad/asm-refresh";
import { familyCards, familyMembers, latestRecords, recordState, releaseOf, revisionFileName, stepIn, updatePlan, type CardTab, type Member, type MemberId, type UpdateItem } from "@/cad/w26rodina/family";
import { paintDoc } from "@/cad/asm-color";
import { internBlobs } from "@/cad/blobs";
import { isAutomation } from "@/lib/automation";
import { pickSaveTarget, writeSaved, type SavedFile } from "@/lib/save-file";
import { askConfirm } from "../ask-dialog";
import type { CadIconName } from "../cad-icons";
import type { RMenuEntry } from "../ribbon";
import { exportRun, recordExportJob, type ExportRunDeps } from "../export-run";
import type { RunTracker } from "@/cad/engine/run-queue";
import type { CardsProps, StripProps } from "./family-bar";
import { bindRecords, diskState, linkOf, mayWrite, setLink } from "./file-links";
import { sheetMemory } from "./view-memory";
import { OpCancelled, queueOp, type OpAction } from "@/cad/w27oznameni/ops";
import { fileButtons } from "../w27oznameni/save-op";
import { discardEmptyTarget } from "../export-discard";
import { outdated } from "@/cad/w28provazani/links";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { openUpdate } from "../w28provazani/open";

type Tab = { id: string; kind: CardTab["kind"]; title: string; docId: string; hist: { present: CadDoc }; srcTabId?: string };
type Stack = { asm: CadDoc; key: string }[];

export type FamilyEnv = {
  tabs: Tab[];
  tabId: string;
  doc: CadDoc;
  docId: string;
  stack: Stack;
  stackOf: (docId: string) => Stack | undefined;
  /** výkres je na ploše */
  drawing: boolean;
  hasBody: boolean;
  /** velká sestava: soubory se přepisují jen po uložení */
  big: boolean;
  prefs: Settings;
  applySettings: (s: Settings) => void;
  present: () => CadDoc;
  key: () => string;
  /** běží výpočet, výstup nebo rozepsaná úprava – automatika počká */
  busy: () => boolean;
  runs: RunTracker;
  exportDeps: (mime?: string) => ExportRunDeps;
  extras: () => DrawingExtras;
  wait: (what: string, title?: string) => Promise<boolean>;
  flush: () => void;
  run: (text: string) => Promise<unknown>;
  partOf: PartLookup;
  asmOf: AsmLookup;
  activate: (id: string) => void;
  close: (id: string) => void;
  /** co jde založit (tlačítko + u karet) */
  newMenu: () => RMenuEntry[];
  /** aktivní díl do sestavy: bez otevřené sestavy rovnou, jinak nabídka; null = není co vložit */
  toAsm: (() => RMenuEntry[]) | null;
  newDrawing: () => Promise<void> | void;
  openDrawing: () => void;
  leave: () => void;
  openDoc: (d: CadDoc) => string;
  rename: (v: string) => void;
  renameDone: () => void;
  commitWith: (fn: (d: CadDoc) => CadDoc) => void;
  liveWith: (fn: (d: CadDoc) => CadDoc) => void;
  /** záznam skutečnosti (export) do dokumentu `docId`, i když už je na ploše jiný */
  record: (docId: string, fn: (d: CadDoc) => CadDoc) => void;
  writeDrawings: (d: DrawingDoc[], o: { key: string; record: boolean }) => void;
  exportModel: (f: ExportFormat) => Promise<void>;
  dots: CardsProps["dots"];
  flash: (m: string) => void;
};

const safeName = (s: string) => (s || "vykres").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_").slice(0, 60);

const NONE: string[] = [];
/** klid po poslední změně, než se soubory přepíšou samy */
const QUIET_MS = 8000;
const mimeOf = (f: string) => (f === "step" ? "application/step" : f === "stl" ? "model/stl" : f === "3mf" ? "model/3mf" : "application/octet-stream");
/** obsah dokumentu bez záznamů o souborech */
const contentOf = (d: CadDoc) => JSON.stringify({ ...d, outputs: undefined, exportFailures: undefined, calcs: undefined });

/** co udělá načtení změněného souboru (jediný dotaz) */
const loadBody = (d: CadDoc) => (d.features.some((f) => f.type !== "import") ? tr("Prvky modelu nahradí těleso ze souboru. Výkres a údaje dílu zůstanou a přepočítají se. Zpět (Ctrl+Z) vrátí původní prvky.") : tr("Načíst ho jako nový tvar dílu? Výkres a ostatní soubory se přepočítají podle něj."));

export function useFamily(env: FamilyEnv) {
  const E = useRef(env);
  E.current = env;
  const { doc, docId, tabs, tabId } = env;
  const [busy, setBusy] = useState<string | null>(null);
  const [external, setExternal] = useState<ReadonlySet<string>>(new Set());
  const [linkVer, setLinkVer] = useState(0);
  const running = useRef(false);
  const saved = useRef(new Map<string, CadDoc>());
  /** co se samo nepovedlo (záznam → stav dokumentu): znovu až po další změně, ne dokola */
  const tried = useRef(new Map<string, string>());
  /** kde karta naposledy byla: model, nebo výkres */
  const place = useRef(new Map<string, "model" | "drawing">());
  const auto = env.prefs.familyAuto === true;
  const autoParts = env.prefs.familyParts === true;

  /* ── karty ── */
  const activeTab = tabs.find((t) => t.id === tabId);
  const activeCard = activeTab?.kind === "drawing" && activeTab.srcTabId ? activeTab.srcTabId : tabId;
  const cardTabs: CardTab[] = tabs.map((t) => {
    const mine = t.docId === docId || t.id === activeCard;
    const st = mine ? env.stack : env.stackOf(t.docId);
    return { id: t.id, kind: t.kind, title: t.title, docId: t.docId, doc: mine ? doc : t.hist.present, ...(t.srcTabId ? { srcTabId: t.srcTabId } : {}), ...(st?.length ? { stack: st.map((x) => x.asm) } : {}) };
  });
  const cards = familyCards(cardTabs);
  const view: MemberId = env.drawing ? "drawing" : "model";
  place.current.set(activeCard, view as "model" | "drawing");

  const go = (id: string) => {
    if (id === activeCard) return;
    const c = cards.find((x) => x.id === id);
    E.current.activate(place.current.get(id) === "drawing" && c?.drawingTab ? c.drawingTab : id);
  };

  /* ── soubory ── */
  // R26-02: po změně modelu se zkontrolují kóty výkresu, i když není otevřený (u velké sestavy až při otevření / exportu)
  const [lostAt, setLost] = useState<{ doc: string; list: string[] }>({ doc: "", list: [] });
  const lost = lostAt.doc === docId ? lostAt.list : NONE;
  const sig = useMemo(() => (doc.kind !== "draft" && doc.drawings?.some((s) => !s.issued && s.annotations?.length) ? modelId(doc).sig : ""), [doc]);
  const anns = lost.length ? doc.drawings : undefined; // při ztracených kótách i po úpravě výkresu
  useEffect(() => {
    if (!sig) return setLost((o) => (o.list.length ? { doc: docId, list: [] } : o));
    if (env.big) return;
    let live = true;
    let t = setTimeout(async function look() {
      if (E.current.busy()) return void (t = setTimeout(look, 1000));
      const d = E.current.present();
      try {
        const { lostDims } = await import("./drawing-file");
        const list = await lostDims(d, E.current.extras());
        if (live) setLost((o) => (o.doc === docId && !o.list.length && !list.length ? o : { doc: docId, list }));
      } catch (bug0) {
        noteBug(bug0, "use-family.t");
        // list nejde spočítat (prázdný model) – o kótách se nic netvrdí, chybu ukáže otevřený výkres
      }
    }, 1200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [sig, docId, env.big, anns]);
  const members = useMemo(() => {
    void linkVer;
    return familyMembers(doc, { external, lost });
  }, [doc, external, linkVer, lost]);
  const plan = useMemo(() => updatePlan(doc), [doc]);

  const checkDisk = useCallback(async () => {
    const recs = latestRecords(E.current.present()).filter((r) => linkOf(r));
    const bad = new Set<string>();
    for (const r of recs) if ((await diskState(linkOf(r)!)) === "changed") bad.add(r.id);
    setExternal((old) => (old.size === bad.size && [...bad].every((x) => old.has(x)) ? old : bad));
    return bad;
  }, []);
  useEffect(() => {
    void bindRecords(doc.outputs ?? []).then((ch) => ch && setLinkVer((v) => v + 1));
  }, [doc.outputs]);

  /** nový tvar dílu ze souboru STEP: výkres, název a údaje zůstanou, vymění se jen geometrie (jeden krok Zpět) */
  const loadShape = async (file: File, own?: ExportRecord, asked = false) => {
    const env0 = E.current;
    const key = env0.key();
    env0.flash(tr("Načítám {0}…", file.name));
    try {
      const { prepareImport } = await import("@/cad/formats/import");
      const res = await prepareImport(file);
      if (res.kind !== "body") return env0.flash(res.kind === "assembly" ? tr("Soubor {0} obsahuje sestavu – otevřete ho ve vlastní kartě.", file.name) : res.kind === "unsupported" ? res.message : tr("Soubor {0} neobsahuje těleso.", file.name));
      if (E.current.key() !== key) return env0.flash(tr("Mezitím je otevřený jiný dokument – načtení zrušeno."));
      const cur = E.current.present();
      const imports = cur.features.filter((f) => f.type === "import");
      const only = imports.length === 1 ? imports[0] : undefined;
      const f = { id: only?.id ?? Math.random().toString(36).slice(2, 10), name: `Import ${res.fileName}`, type: "import", fileName: res.fileName, format: res.format, data: res.data, ...(res.ref ? { ref: true } : {}) } as Feature;
      if (!asked && !only && cur.features.length && !(await askConfirm(tr("Načíst tvar ze souboru {0}?", file.name), { body: tr("Prvky modelu nahradí těleso ze souboru. Výkres a údaje dílu zůstanou a přepočítají se. Zpět (Ctrl+Z) vrátí původní prvky."), ok: tr("Načíst") }))) return;
      E.current.commitWith((d) => internBlobs({ ...d, ...paintDoc(res.paint), features: only ? d.features.map((x) => (x.id === only.id ? f : x)) : [f] }));
      if (own) {
        const at = new Date().toISOString();
        const l = linkOf(own);
        const rec = recordExport(E.current.present(), { what: "model", format: own.format, file: own.file, at }).rec;
        if (l) setLink(rec.id, { ...l, mtime: file.lastModified, size: file.size });
        // záznam až nad dokumentem s novým tvarem: soubor teď modelu odpovídá
        setTimeout(() => E.current.record(key, (d) => recordExport(d, { what: "model", format: own.format, file: own.file, at }).doc), 0);
      }
      env0.flash(tr("Tvar dílu načten ze souboru {0}. Výkres a soubory se přepočítají podle něj.", file.name));
    } catch (e) {
      env0.flash(failText(e));
    }
  };
  const pickShape = () => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = ".step,.stp,.iges,.igs,.brep";
    i.dataset.familyFile = "";
    i.style.display = "none";
    i.onchange = () => {
      const f = i.files?.[0];
      i.remove();
      if (f) void loadShape(f);
    };
    document.body.appendChild(i);
    i.click();
  };
  const offered = useRef(new Set<string>());
  const loadRef = useRef(loadShape);
  loadRef.current = loadShape;
  // návrat do okna: soubor mohl mezitím změnit jiný program (R26-04)
  useEffect(() => {
    const on = () => {
      if (document.visibilityState === "hidden" || running.current) return;
      void checkDisk().then(async (bad) => {
        const d = E.current.present();
        const r = latestRecords(d).find((x) => bad.has(x.id) && x.format === "step");
        const l = r && linkOf(r);
        if (!r || !l || d.kind === "assembly") return;
        const file = await l.handle.getFile();
        const k = `${r.id}|${file.lastModified}|${file.size}`;
        if (offered.current.has(k)) return;
        offered.current.add(k);
        if (await askConfirm(tr("Soubor {0} změnil jiný program", r.file), { body: loadBody(d), ok: tr("Načíst nový tvar"), cancel: tr("Nechat být") })) await loadRef.current(file, r, true);
      });
    };
    window.addEventListener("focus", on);
    return () => window.removeEventListener("focus", on);
  }, [checkDisk]);

  const extrasOf = () => E.current.extras();

  /** jeden soubor do cíle; vrací text chyby, nebo null */
  const produce = async (d: CadDoc, key: string, r: Pick<ExportRecord, "what" | "format" | "sheets">, target: SavedFile, mode: "auto" | "click", onData?: (data: BlobPart, mime: string) => void): Promise<string | null> => {
    const env0 = E.current;
    const fail = (error: string, phase?: string) => {
      env0.record(key, (cur) => recordExportFailure(cur, { format: r.format, file: target.name, state: "error", error, modelRev: modelId(d).rev, ...(phase ? { phase } : {}) }));
      return `${formatName(r.format)}: ${error}`;
    };
    try {
      if (r.what === "model") {
        const deps = { ...env0.exportDeps(mimeOf(r.format)), doc: () => d, docKey: () => key };
        const h = exportRun(env0.runs, { format: r.format as Parameters<typeof exportRun>[1]["format"], label: `${formatName(r.format)} · ${target.name}`, source: "menu", target }, deps);
        if (mode === "auto") quietExports.add(h.id);
        const job = await h.done;
        if (!job.data) return fail(job.check?.line ?? tr("soubor nebyl zapsán"), "verify");
        env0.record(key, (cur) => recordExportJob(cur, { format: r.format, file: target.name, job, id: h.id, ms: env0.runs.get(h.id)?.ms }).doc);
        return null;
      }
      const { makeDrawingFile } = await import("./drawing-file");
      const f = await makeDrawingFile(d, r.format as DrawingExportFormat, r.sheets ?? [], extrasOf());
      if (f.mismatch) return fail(tr("soubor neodpovídá listu: {0}", f.mismatch));
      if (f.lost.length && mode === "auto") return tr("{0} se sám nepřepsal: kóty bez opory v modelu ({1})", formatName(r.format), f.lost.slice(0, 3).join(", "));
      onData?.(f.data as BlobPart, f.mime);
      await writeSaved(target, f.data as BlobPart, f.mime);
      // přepočítané listy zapsat, jen když je mezitím nikdo neupravil (ani rozepsaně v otevřeném výkresu)
      if (f.drawings) {
        const now = E.current.key() === key ? E.current.present() : null;
        if (!now || (now.drawings === d.drawings && !E.current.busy())) env0.writeDrawings(f.drawings, { key, record: false });
      }
      env0.record(key, (cur) => recordExport(cur, { what: "drawing", format: r.format, file: target.name, sheets: f.sheets, sheetSig: f.sheetSig, from: d, ...(f.rev ? { rev: f.rev } : {}) }).doc);
      return f.lost.length ? tr("⚠ {0} zapsáno, ale kóty nemají oporu v modelu: {1}", target.name, f.lost.slice(0, 3).join(", ")) : null;
    } catch (e) {
      if (e instanceof OpCancelled) throw e;
      return fail(failText(e));
    }
  };

  /** DXF skici nebo rozvinu: zopakuje se příkaz, který soubor vytvořil (BD28-17); vrací text chyby, nebo null */
  const sketchAgain = async (r: ExportRecord, key: string): Promise<string | null> => {
    const cmd = reexportCmd(E.current.present(), r);
    if (!cmd) return tr("{0} „{1}“: rozvin vybraných ploch zadejte po změně modelu znovu (čísla ploch se mění)", formatName(r.format), r.file);
    const had = new Set((E.current.present().outputs ?? []).map((x) => x.id));
    const out = String(await E.current.run(cmd));
    await new Promise((f) => setTimeout(f, 30));
    if (E.current.key() !== key || E.current.present().outputs?.some((x) => !had.has(x.id))) return null;
    return `${formatName(r.format)} „${r.file}“: ${out.split("\n").find((l) => /^\s*[✗⚠]/.test(l))?.trim() ?? tr("soubor nebyl zapsán")}`;
  };

  /** přepíše zastaralé soubory; auto = jen to, co jde bez otázky */
  const update = async (mode: "auto" | "click", pick?: ExportRecord | readonly string[]): Promise<void> => {
    const only = pick && "id" in pick ? pick : undefined;
    const ids = pick && !("id" in pick) ? new Set(pick) : null;
    if (running.current) return;
    running.current = true;
    const msgs: string[] = [];
    let done = 0;
    let down = 0;
    try {
      const env0 = E.current;
      env0.flush();
      const key = env0.key();
      let items: UpdateItem[] = updatePlan(env0.present()).files;
      const blocked = updatePlan(env0.present()).blocked.filter((x) => !only || x.rec.id === only.id);
      // vydaný výkres: co se změní a novou revizi potvrdí člověk v okně (BD28-16)
      if (mode === "click" && !ids && blocked.length) {
        openUpdate();
        if (only) return;
      }
      if (ids) items = latestRecords(env0.present()).filter((x) => ids.has(x.id)).map((rec) => ({ rec, release: releaseOf(env0.present(), rec) }));
      if (only) items = items.some((x) => x.rec.id === only.id) ? items.filter((x) => x.rec.id === only.id) : [{ rec: only, release: "none" }];
      if (mode === "auto") {
        const state = contentOf(env0.present());
        const ready: UpdateItem[] = [];
        for (const x of items) {
          const l = linkOf(x.rec);
          if (!l || x.rec.what === "sketch" || x.release !== "none" || tried.current.get(x.rec.id) === state) continue;
          if ((await mayWrite(l, false)) && (await diskState(l)) === "same") ready.push(x);
        }
        items = ready;
        if (!items.length) return void checkDisk();
      }
      if (!items.length) return;
      if (!(await env0.wait(tr("aktualizace souborů")))) return;
      for (const [i, x] of items.entries()) {
        if (E.current.key() !== key) break; // na ploše je jiný dokument – zbytek zůstane označený jako zastaralý
        const d = E.current.present();
        setBusy(tr("Aktualizuji {0} ({1}/{2})", formatName(x.rec.format), i + 1, items.length));
        if (x.rec.what === "sketch") {
          const err = await sketchAgain(x.rec, key);
          if (err) msgs.push(err);
          else done++, down++;
          continue;
        }
        const l = linkOf(x.rec);
        let target: SavedFile = { name: x.rec.file, handle: null };
        if (x.release === "newFile") {
          const rev = String(d.drawings?.find((s) => s.id === x.rec.sheets?.[0])?.issued?.rev ?? "");
          const t = await pickSaveTarget(revisionFileName(x.rec.file, rev), "application/octet-stream");
          if (!t) continue;
          target = t;
        } else if (l && (await mayWrite(l, mode === "click"))) {
          const st = await diskState(l);
          if (st === "changed" && !(await askConfirm(tr("Soubor {0} mezitím změnil jiný program", l.name), { body: tr("Přepsat ho podle nynějšího modelu a výkresu? Změny z jiného programu se ztratí."), ok: tr("Přepsat"), cancel: tr("Nepřepisovat"), danger: true }))) continue;
          if (st !== "gone") target = { name: l.name, handle: l.handle };
        }
        if (!target.handle) down++;
        const err = await produce(d, key, x.rec, target, mode);
        if (err) {
          msgs.push(err);
          if (mode === "auto") tried.current.set(x.rec.id, contentOf(d));
        }
        if (!err || err.startsWith("⚠")) done++;
        await new Promise((r) => setTimeout(r, 0)); // záznam se zapíše do dokumentu dřív, než se vezme další soubor
      }
      const head = done ? (down ? tr("Soubory vytvořeny znovu ({0}) – najdete je ve Stažených, původní soubor prohlížeč přepsat nemůže.", done) : tr("✓ Soubory aktualizovány: {0}", done)) : "";
      const text = [head, ...msgs].filter(Boolean).join(" · ");
      if (text) env0.flash(text);
      void checkDisk();
    } finally {
      running.current = false;
      setBusy(null);
    }
  };
  const updateRef = useRef(update);
  updateRef.current = update;

  /* ── automatika: po uložení, nebo po chvíli klidu ── */
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const arm = useCallback((ms: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(function tick() {
      timer.current = null;
      if (E.current.prefs.familyAuto !== true) return;
      if (running.current || E.current.busy()) return void (timer.current = setTimeout(tick, 2000));
      void updateRef.current("auto");
    }, ms);
  }, []);
  const todo = plan.files.length;
  /** všechno, co po změně neodpovídá (i výkres, údaje u ploch a cizí DXF) – tlačítko pruhu */
  const old = useMemo(() => (doc.kind === "draft" ? [] : outdated(doc)), [doc]);
  useEffect(() => {
    if (auto && todo && !env.big) arm(QUIET_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- klid se měří od poslední změny dokumentu
  }, [doc, auto, todo, env.big, linkVer]);
  /** dokument se uložil (Ctrl+S, `uložit`): soubory hned */
  const onSaved = useCallback(
    (id: string, d: CadDoc) => {
      saved.current.set(id, d);
      if (id === E.current.key()) arm(50);
    },
    [arm],
  );

  /* ── nový soubor výkresu ── */
  const createDrawingFile = async (format: DrawingExportFormat) => {
    const env0 = E.current;
    env0.flush();
    const d = env0.present();
    if (!d.drawings?.length) {
      env0.flash(tr("{0} se dělá z výkresu. Výkres je založený – upravte ho a klepněte na {0} znovu.", formatName(format)));
      return void env0.newDrawing();
    }
    const last = sheetMemory.last(d.drawings.map((s) => s.id));
    const group = drawingKey(d.drawings.find((s) => s.id === last) ?? d.drawings[0]);
    const sheets = d.drawings.filter((s) => drawingKey(s) === group).map((s) => s.id);
    const base = safeName(d.name) + (drawingSets(d).length > 1 ? `_${safeName(drawingLabel(group))}` : "");
    const many = sheets.length > 1 && format !== "pdf";
    const target = await pickSaveTarget(many ? `${base}_vykres_${format}_listy.zip` : `${base}_vykres.${format}`, format === "pdf" ? "application/pdf" : many ? "application/zip" : "application/octet-stream");
    if (!target) return;
    const key = env0.key();
    // každý soubor má svůj řádek a pořadí ve frontě; dřív se druhé klepnutí během prvního souboru beze slova zahodilo (OK27-08)
    let written = false;
    await queueOp("drawing", { title: `${formatName(format)} · ${target.name}`, kernel: ["drawing", "build", "asmParts"] }, async (h, alive) => {
      for (; running.current; alive()) await new Promise((r) => setTimeout(r, 120));
      running.current = true;
      setBusy(tr("Vytvářím {0}…", formatName(format)));
      let actions: OpAction[] = [];
      try {
        if (!(await env0.wait(tr("export {0}", formatName(format)), `${formatName(format)} · ${target.name}`))) return h.cancelled();
        alive();
        const now = E.current.key() === key ? E.current.present() : d; // mezitím přepnutá záložka: soubor je z dokumentu, kde vznikl požadavek
        const err = await produce(now, key, { what: "drawing", format, sheets }, target, "click", (data, mime) => {
          alive();
          written = true;
          h.set({ cancel: undefined, text: tr("zápis souboru") });
          actions = fileButtons({ name: target.name, mime, data });
        });
        if (!err) h.done({ text: tr("Uloženo: {0}", target.name), actions });
        else if (err.startsWith("⚠")) h.warn({ text: err, actions });
        else h.fail(err);
      } finally {
        running.current = false;
        setBusy(null);
      }
    });
    if (!written) void discardEmptyTarget(target);
  };

  const openFile = async (r: ExportRecord) => {
    const l = linkOf(r);
    if (!l) return;
    try {
      const url = URL.createObjectURL(await l.handle.getFile());
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      E.current.flash(failText(e));
    }
  };

  const create = (id: MemberId) => {
    const env0 = E.current;
    if (id === "model") return env0.drawing ? env0.activate(activeCard) : undefined;
    if (!env0.hasBody && !env0.present().drawings?.length) return env0.flash(tr("Nejdřív vymodelujte díl – z prázdného modelu soubor nevznikne."));
    if (id === "drawing") return env0.drawing ? undefined : env0.present().drawings?.length ? env0.openDrawing() : void env0.newDrawing();
    if (id === "pdf" || id === "dxf") return void createDrawingFile(id);
    if (id === "step") return void env0.exportModel("step");
    return undefined;
  };

  const menuOf = (m: Member): RMenuEntry[] => {
    const r = m.rec;
    const part = doc.kind !== "assembly" && doc.kind !== "draft";
    const ext = !!r && external.has(r.id);
    const st = r ? recordState(doc, r) : undefined;
    const out: RMenuEntry[] = [{ divider: true, label: r?.file ?? m.label }];
    if (m.fail || !r) out.push({ id: "again", label: tr("Zkusit export {0} znovu", m.label), icon: m.icon as CadIconName, hint: m.fail?.error, onClick: () => (r ? void update("click", r) : m.fail && m.id !== "pdf" && m.id !== "dxf" ? void E.current.exportModel(m.fail.format as ExportFormat) : create(m.id)) });
    else if (st === "revision") out.push({ id: "rev", label: tr("Vydat novou revizi a vytvořit soubor"), icon: "drawing", hint: m.detail, onClick: () => void update("click", r) });
    else out.push({ id: "upd", label: st === "stale" ? tr("Aktualizovat soubor") : tr("Zapsat soubor znovu"), icon: "fileRefresh", hint: m.detail, onClick: () => void update("click", r) });
    if (r && ext && m.id === "step" && part) out.push({ id: "load", label: tr("Načíst změněný soubor jako nový tvar"), icon: "fmt-step", hint: tr("Výkres a ostatní soubory se přepočítají podle něj."), onClick: () => void linkOf(r)!.handle.getFile().then((f) => loadShape(f, r)) });
    if (r) out.push({ id: "saveAs", label: tr("Uložit jako…"), icon: "saveAs", onClick: () => (r.what === "model" ? void E.current.exportModel(r.format as ExportFormat) : void createDrawingFile(r.format as DrawingExportFormat)) });
    if (r && linkOf(r) && m.id === "pdf") out.push({ id: "open", label: tr("Otevřít soubor"), icon: "open", onClick: () => void openFile(r) });
    if (m.id === "step" && part) out.push({ id: "swap", label: tr("Vyměnit tvar dílu ze souboru STEP…"), icon: "fmt-step", hint: tr("Výkres, název a údaje dílu zůstanou, vymění se jen geometrie."), onClick: pickShape });
    return out;
  };

  /* ── díly sestavy ── */
  const partOf = env.partOf;
  const asmOf = env.asmOf;
  const changed = useMemo(() => (doc.kind === "assembly" && !env.stack.length ? staleCopies(doc, partOf, asmOf) : []), [doc, tabs, env.stack.length]); // eslint-disable-line react-hooks/exhaustive-deps -- díly v kartách = tabs
  const take = async () => {
    await E.current.run("sestava obnovit vše");
  };
  // R26-05: po zapnutí se změny dílů převezmou samy při přechodu na sestavu; díl upravený i v sestavě jen na klepnutí
  // + volba uložená v sestavě (`sestava obnovit samo ano`, MG27-05); kopie bez otisku se samy nepřepisují
  const canTake = (autoParts || doc.autoRefresh === true) && changed.length > 0 && changed.every((x) => !x.local.length && !x.legacy);
  useEffect(() => {
    if (!canTake) return;
    const t = setTimeout(function go2() {
      if (!E.current.busy()) void E.current.run("sestava obnovit vše");
    }, 600);
    return () => clearTimeout(t);
  }, [canTake, docId]);

  const parts = useMemo(() => {
    const m = new Map<string, StripProps["parts"][number]>();
    if (doc.kind !== "assembly") return [];
    for (const c of doc.components ?? []) {
      if (c.source.kind === "file") continue;
      const sub = c.source.kind === "asm";
      const label = sub ? c.name : (originName(c) ?? c.name);
      const k = `${sub}|${label.toLowerCase()}`;
      const old = m.get(k);
      if (old) old.hint = tr("{0} ks", Number(/\d+/.exec(old.hint ?? "1")?.[0] ?? 1) + 1);
      else m.set(k, { id: c.id, label, icon: sub ? "asm" : "part", open: tabs.some((t) => (t.kind === "assembly") === sub && t.kind !== "drawing" && t.kind !== "draft" && t.docId !== docId && t.hist.present.name.trim().toLowerCase() === label.trim().toLowerCase()), hint: tr("{0} ks", 1) });
    }
    return [...m.values()].sort((a, b) => (a.icon === b.icon ? 0 : a.icon === "asm" ? -1 : 1));
  }, [doc, tabs, docId]);
  const openPart = (id: string) => {
    const env0 = E.current;
    env0.flush();
    const cur = env0.present();
    const l = linkForTab(cur, id);
    if (!l) return;
    const sub = l.doc.kind === "assembly";
    const open = env0.tabs.find((t) => t.kind === (sub ? "assembly" : "part") && t.docId !== env0.key() && t.hist.present.name.trim().toLowerCase() === l.doc.name.trim().toLowerCase());
    // propojení se zapíše, jen když ho komponenta ještě nemá – jinak by zapomnělo, že se díl v kartě mezitím změnil
    if (!cur.components?.find((c) => c.id === id)?.origin) env0.liveWith((d) => (d === cur ? l.asm : (linkForTab(d, id)?.asm ?? d)));
    // karta převezme sestavu i s propojením (zápis výše se jinak při přepnutí ztratí)
    setTimeout(() => {
      if (open) return E.current.activate(open.id);
      E.current.openDoc(l.doc);
      setTimeout(() => saved.current.set(E.current.key(), E.current.present()), 0);
    }, 0);
  };

  /* ── zavření celé rodiny ── */
  const close = async (id: string) => {
    const env0 = E.current;
    env0.flush();
    const t = env0.tabs.find((x) => x.id === id);
    if (!t) return;
    const d = t.docId === env0.key() ? env0.present() : t.hist.present;
    const s = saved.current.get(t.docId);
    const has = !!(d.features.length || d.components?.length || d.drawings?.length || d.draft);
    const dirty = has && !(s && (s === d || contentOf(s) === contentOf(d)));
    if (dirty && !isAutomation() && !(await askConfirm(tr("Zavřít „{0}“ bez uložení?", d.name), { body: d.drawings?.length ? tr("Model i jeho výkres mají neuložené změny.") : tr("Dokument má neuložené změny."), ok: tr("Zavřít bez uložení"), cancel: tr("Zpět"), danger: true }))) return;
    place.current.delete(id);
    saved.current.delete(t.docId);
    E.current.close(id);
  };

  /** dokument právě otevřený ze souboru .mcad = uložený */
  const opened = () => void saved.current.set(E.current.key(), E.current.present());

  const title = tabs.find((t) => t.id === activeCard) ? doc.name : "";
  const top = env.stack[env.stack.length - 1]?.asm.name;
  const cardsProps: CardsProps = {
    cards,
    activeId: activeCard,
    name: title,
    ...(top ? { inAsm: top } : {}),
    ...(doc.activeConfig ? { config: doc.configs?.find((c) => c.id === doc.activeConfig)?.name } : {}),
    pending: (id) => {
      const t = cardTabs.find((x) => x.id === id);
      if (!t) return 0;
      return id === activeCard ? old.length : t.doc.kind === "draft" ? 0 : outdated(t.doc).length;
    },
    dots: env.dots,
    onRename: env.rename,
    onRenameDone: env.renameDone,
    onActivate: go,
    onClose: (id) => void close(id),
    newMenu: env.newMenu,
  };
  const stripProps: StripProps = {
    toAsm: env.toAsm,
    cards,
    activeId: activeCard,
    members,
    view,
    context: env.stack.map((x) => x.asm.name),
    name: title,
    onCard: go,
    onLeave: env.leave,
    onMember: create,
    menuOf,
    parts,
    onPart: openPart,
    changed: changed.length,
    onTake: () => void take(),
    todo: old.filter((x) => !x.issued).length,
    blocked: old.filter((x) => x.issued).length,
    onUpdate: openUpdate,
    busy,
    autoMenu: () => [
      { divider: true, label: tr("Dělat samo") },
      { id: "files", label: tr("Přepisovat zastaralé soubory"), icon: "fileRefresh", active: auto, hint: tr("po uložení nebo po chvíli klidu, když to prohlížeč dovolí"), onClick: () => env.applySettings({ ...env.prefs, familyAuto: !auto }) },
      { id: "parts", label: tr("Převzít změny dílů do sestavy"), icon: "asm", active: autoParts || doc.autoRefresh === true, hint: tr("při přechodu na sestavu; vypnuto = program to jen nabídne"), onClick: () => {
        const on = autoParts || doc.autoRefresh === true;
        env.applySettings({ ...env.prefs, familyParts: !on });
        if (on && doc.autoRefresh) void E.current.run("sestava obnovit samo ne");
      } },
    ],
    auto,
  };
  const keys = {
    card: (dir: 1 | -1) => {
      const n = stepIn(cards, cards.findIndex((c) => c.id === activeCard), dir);
      if (n) go(n.id);
    },
    member: () => create(view === "drawing" ? "model" : "drawing"),
    up: () => {
      if (env.stack.length) return env.leave();
      const p = cards.find((c) => c.id === activeCard)?.parentId;
      if (p) go(p);
    },
  };
  return { cards: cardsProps, strip: stripProps, keys, onSaved, update, close, go, create, members, plan, openPart, opened };
}
export type Family = ReturnType<typeof useFamily>;
