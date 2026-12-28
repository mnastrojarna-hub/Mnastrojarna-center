/**
 * Provedení příkazů předlohy (parse.ts) nad dokumentem – bez Reactu: přístup k jádru (výkres modelu = promítnuté
 * pohledy), k připojeným souborům a ke stažení dostane zvenku (`RefEnv`). Výsledek: řádky protokolu, případně změněný
 * dokument (`doc.reference`) nebo nový dokument (předloha jako 2D výkres v nové záložce), data pro API.
 */
import { tr } from "../i18n";
import { b64ToBytes, bytesToB64 } from "../blobs";
import { emptyDraftDoc } from "../draft/doc";
import type { CadDoc } from "../types";
import { checkDims, compareGeo, modelGeo, refGeo, type Align, type Geo, type ModelEnt } from "./compare";
import { viewGeometry } from "./extract";
import { loadReference, type LoadOpts } from "./load";
import { viewName, type ModelViewKey, type RefCmd } from "./parse";
import { modelPrint } from "./print";
import { referenceStore, type RefState } from "./store";
import { compareLines, dimCheckLines, extractLines, statusLines } from "./text";
import { buildControlSheet, controlLines } from "./control";
import { IMAGE_MAX_BYTES, imageMime, imageSize, inventoryFromExtract, inventorySummary, itemLine, manualItems, readName, statusName, type RefInventory, type RefItem } from "./inventory";
import { protocolCsv, protocolLines, protocolOk } from "./protocol";
import { controlSheetOf } from "./print";
import { refSource, refState } from "./gate";
import type { RefCompare, RefDimCheck, RefDocInfo, RefView } from "./types";
import { docSection, pairName, unpairedLine, ViewPairer, type PairView, type Unpaired, type ViewPair } from "../w26pohyb/view-pairs"; // vlna 26 N21-01
import { annIndexOf, annRef } from "../w25e/ann-ids";
import { quiet } from "../w28hlaseni/quiet"; // vlna 25 kolo 5: stálá id kót

type DrawingLike = { views: { key: string; ents?: ModelEnt[] }[] };
export type RefEnv = {
  /** výkres modelu (jádro – cad.drawing) */
  drawing: (doc: CadDoc, meta: { name: string; material: string }, opts: Record<string, unknown>) => Promise<DrawingLike>;
  /** připojený soubor podle názvu (konzole → Připojit soubor…) */
  file?: (name: string) => { name: string; bytes: Uint8Array } | null;
  /** seznam připojených souborů pro hlášku */
  attached?: () => string;
  /** stažení souboru bez dialogu (obrázek překryvu SVG) */
  download?: (name: string, bytes: Uint8Array, mime: string) => Promise<void>;
  load?: LoadOpts;
  /** hmotnost a kusovník sestavy (jako razítko výkresu) – protokol porovná hmotnost a kusovník předlohy */
  extras?: (doc: CadDoc) => Promise<{ massKg?: number; massAssumedKg?: number; massOpen?: string; bom?: { pos: number; name: string; qty: number; material?: string }[] }>;
  /** kdo kontrolní výkres zakládá (agent = textová cesta, user = GUI) */
  by?: "agent" | "user";
  /** kontrolní výkres se stane aktivním listem (další `výkres kóta …` jde na něj) */
  activate?: (sheetId: string) => void;
};
/** `warn` = protokol s NESHODA / CHYBÍ (⚠ reference.unverified v protokolu běhu) */
export type RefResult = { log: string[]; doc?: CadDoc; newDoc?: CadDoc; data?: unknown; warn?: string };

const docRef = (d: CadDoc) => d.reference;
const withRef = (d: CadDoc, r: RefDocInfo | undefined): CadDoc => {
  const { reference: _old, ...rest } = d;
  void _old;
  return r ? { ...rest, reference: r } : rest;
};
const safe = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(0, 50);

/** bajty souboru z dat příkazu (data URL / base64) nebo z připojených souborů */
function fileBytes(cmd: Extract<RefCmd, { kind: "load" }>, env: RefEnv): { bytes: Uint8Array; name: string } {
  if (cmd.data) {
    try {
      return { bytes: b64ToBytes(cmd.data.replace(/^data:[^,]*,/, "")), name: cmd.name };
    } catch {
      throw new Error(tr("předloha „{0}“: data nejsou base64 ani data URL", cmd.name));
    }
  }
  const f = env.file?.(cmd.name);
  if (!f) throw new Error(tr("předloha „{0}“: soubor není připojený – připojte ho v konzoli tlačítkem „Připojit soubor…“ (nebo window.mncad.attach) a zopakujte příkaz; připojené: {1}", cmd.name, env.attached?.() || "—") + (/\.\w{2,4}$/.test(cmd.name) ? "" : tr(" (příkazy předlohy: stav, výtah, kontrola kót, otevřít, odebrat)")));
  // název připojeného souboru (zadaný i bez přípony nebo jiným písmem) – podle něj se předloha znovu najde po obnovení
  return { bytes: f.bytes, name: f.name };
}

/** načtená předloha dokumentu – z paměti, nebo znovu z připojeného souboru téhož obsahu */
async function current(doc: CadDoc, env: RefEnv, dims = false): Promise<RefState> {
  const info = docRef(doc);
  // „kontrola kót“ bez předlohy: nejspíš hledaná kontrola kót výkresu (tlačítko Kontrola kót / Maßprüfung, řádek výkres stav)
  if (!info && dims) throw new Error(tr("k dokumentu není připojená předloha – předloha kontrola kót porovnává kóty připojeného výkresu zákazníka s modelem; kontrolu kót vlastního výkresu (očekávané rozměry na listu, tlačítko Kontrola kót) vypíše výkres stav – řádek „Kontrola kót“"));
  if (!info) throw new Error(tr("k dokumentu není připojená předloha – předloha \"výkres.dwg\" (soubor připojte v konzoli tlačítkem „Připojit soubor…“)"));
  const st = referenceStore.get(info.id);
  if (st) return st;
  const f = env.file?.(info.name);
  if (f) {
    const again = await loadReference(info.name, f.bytes, env.load);
    if (again.info.id === info.id) return referenceStore.put({ ...again, info: { ...again.info, checks: info.checks } });
  }
  throw new Error(tr("předloha „{0}“ je zapsaná v dokumentu, ale soubor v této relaci není načtený – připojte ho znovu a zadejte předloha \"{0}\"", info.name));
}

/** promítnuté pohledy modelu (jádro) */
async function modelViews(doc: CadDoc, env: RefEnv, keys: ModelViewKey[], hidden: boolean, tol: number): Promise<Map<ModelViewKey, Geo>> {
  if (doc.kind === "draft") throw new Error(tr("porovnání s předlohou potřebuje 3D díl nebo sestavu (otevřený dokument je 2D výkres)"));
  if (!doc.features.length && !doc.components?.length) throw new Error(tr("model je prázdný – není co porovnat"));
  const views = { front: false, top: false, left: false, right: false, back: false, bottom: false, iso: false } as Record<string, boolean>;
  for (const k of keys) views[k] = true;
  const r = await env.drawing(doc, { name: doc.name, material: doc.materialName ?? doc.material }, { views, hidden, dimensions: "none", section: null, centerLines: false, balloons: false, holeTable: false, scale: 1, sheet: "auto" });
  const out = new Map<ModelViewKey, Geo>();
  for (const k of keys) {
    const v = r.views.find((x) => x.key === k);
    if (v?.ents?.length) out.set(k, modelGeo(v.ents, { hidden, tol }));
  }
  return out;
}

/** otisk modelu – výsledky kontrol platí jen pro model se stejným otiskem (print.ts) */
export { modelPrint };

/** měřítko geometrie pohledu předlohy (jednotky výkresu na 1 mm) z měřítka zadaného příkazem (1:2 → 0,5 × jednotky listu) */
const viewScale = (st: RefState, rv: RefView, scale?: number) => (scale === undefined ? undefined : scale * (st.extract.sheets.find((s) => s.n === rv.sheet)?.unitPerMm ?? 1));

/** pohledy předlohy k porovnání (zadaný, nebo všechny na listu / v předloze) */
function refViews(st: RefState, c: { refView?: string; sheet?: number }): RefView[] {
  const ex = st.extract;
  if (c.refView) {
    const v = ex.views.find((x) => x.id === c.refView);
    if (!v) throw new Error(tr("pohled předlohy {0} není – pohledy: {1}", c.refView, ex.views.map((x) => x.id).join(", ") || "—"));
    return [v];
  }
  const vs = ex.views.filter((v) => c.sheet === undefined || v.sheet === c.sheet);
  if (!vs.length) throw new Error(c.sheet !== undefined ? tr("na listu {0} předlohy nejsou pohledy", c.sheet) : tr("v předloze nejsou pohledy (geometrie)"));
  return vs;
}

/** jen viditelné hrany modelu (předloha v pohledu skryté hrany nekreslí) */
const visibleGeo = (g: Geo): Geo => {
  const segs = g.segs.filter((x) => !x.hidden);
  return segs.length === g.segs.length ? g : { ...g, segs };
};

/**
 * Nejlepší shoda pohledu modelu s pohledy předlohy. `hidden`: true = se skrytými hranami, false = bez nich,
 * undefined = podle předlohy (pohled předlohy bez skrytých hran → jen viditelné hrany modelu). Zadaný pohled (N.M)
 * se porovná bez kontroly velikosti; `scale` = měřítko pohledu předlohy zadané příkazem.
 */
function bestMatch(st: RefState, mod: Geo, view: ModelViewKey, cands: RefView[], tol: number, hidden: boolean | undefined, align?: Partial<Align>, o: { forced?: boolean; scale?: number } = {}): { cmp: RefCompare; rv: RefView; geo: Geo; mod: Geo } | null {
  let best: { cmp: RefCompare; rv: RefView; geo: Geo; mod: Geo } | null = null;
  const mw = mod.box.x1 - mod.box.x0;
  const mh = mod.box.y1 - mod.box.y0;
  for (const rv0 of cands) {
    const gs = viewScale(st, rv0, o.scale);
    const rv: RefView = gs ? { ...rv0, geomScale: gs } : rv0;
    const w = rv.w / (rv.geomScale || 1);
    const h = rv.h / (rv.geomScale || 1);
    const fits = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, 0.03 * Math.max(a, b));
    if (!o.forced && cands.length > 1 && !align?.dx && !((fits(w, mw) && fits(h, mh)) || (fits(w, mh) && fits(h, mw)))) continue;
    const geo = refGeo(viewGeometry(st.model, st.extract, rv.id), rv, { hidden: hidden !== false, tol });
    if (!geo.segs.length) continue;
    const visibleOnly = hidden === undefined && !geo.segs.some((x) => x.hidden) && mod.segs.some((x) => x.hidden);
    const m = visibleOnly ? visibleGeo(mod) : mod;
    const cmp = compareGeo(geo, m, { tol, align, view: viewName(view), refView: rv.id + (rv.label ? ` ${rv.label}` : ""), anySize: o.forced });
    if (!cmp) continue;
    if (visibleOnly) cmp.visibleOnly = true;
    if (o.forced) cmp.forced = true;
    if (gs) cmp.scale = gs;
    if (!best || cmp.coverage + cmp.modelCoverage > best.cmp.coverage + best.cmp.modelCoverage) best = { cmp, rv, geo, mod: m };
  }
  return best;
}

/**
 * Kontrola kót předlohy proti modelu (`předloha kontrola kót`, kontrolní výkres): každý pohled předlohy s kótami → nejlépe
 * odpovídající pohled modelu, u výkresu více dílů jen list, který modelu odpovídá nejlépe.
 */
async function dimChecks(st: RefState, doc: CadDoc, env: RefEnv, cmd: { view?: ModelViewKey; refView?: string; sheet?: number; tol?: number; scale?: number; /** nic nespárované = prázdný výsledek, ne chyba (kontrolní výkres, protokol) */ soft?: boolean }) {
  const tol = cmd.tol ?? 0.06;
  const keys: ModelViewKey[] = cmd.view ? [cmd.view] : ["front", "top", "left", "right", "back", "bottom"];
  const mvs = await modelViews(doc, env, keys, true, tol);
  const cands = refViews(st, cmd);
  // každý pohled předlohy s kótami → nejlépe odpovídající pohled modelu (pokrytí aspoň 50 %)
  const found: ViewPair[] = [];
  const lost: Unpaired[] = [];
  // vlna 26 N21-01: řez proti řezu modelu, detail proti výřezu, ruční přiřazení (jen bez výslovně zadaného pohledu modelu)
  const manual = docRef(doc)?.pairs ?? {};
  const pairer = new ViewPairer(st, doc, env.drawing, mvs, tol);
  for (const rv of cands) {
    if (!st.extract.dims.some((d) => d.view === rv.id)) continue;
    let pick: ViewPair | null = null;
    for (const [k, g] of mvs) {
      const b = bestMatch(st, g, k, [rv], tol, undefined, undefined, { forced: !!cmd.refView, scale: cmd.scale });
      if (b && b.cmp.coverage >= 50 && (!pick || b.cmp.coverage > pick.cmp.coverage)) pick = { view: k, rv: b.rv, cmp: b.cmp, mod: b.mod };
    }
    let seen = pick?.cmp.coverage ?? 0;
    if (!cmd.view && !cmd.scale && (manual[rv.id] || !pick || pick.cmp.coverage < 80 || /^(?:[A-Z]$|[A-Z]-[A-Z]$|DETAIL|EINZELHEIT|ŘEZ|REZ|SECTION|SCHNITT)/i.test(rv.label ?? ""))) {
      const r = await pairer.pair(rv, pick, manual[rv.id]);
      pick = r.pair;
      seen = r.coverage;
    }
    if (pick) found.push(pick);
    else if (!manual[rv.id]?.none) lost.push({ rv, coverage: seen });
  }
  if (!found.length && !cmd.soft) throw new Error(tr("žádný pohled předlohy s kótami neodpovídá pohledům modelu (pokrytí pod 50 %) – porovnat předloha pohled přední ukáže, co nesedí") + (lost.length ? `\n${unpairedLine(lost)}` : ""));
  // výkres s více díly: jen list, který modelu odpovídá nejlépe (nejlepší pohled oběma směry; shoda názvu v razítku
  // rozhoduje při shodě) – kóty jiných dílů by daly falešné ✗ i ✓; jiný list: kontrola kót list N
  const sheetsOf = [...new Set(found.map((p) => p.rv.sheet))];
  let sheet = cmd.sheet;
  if (sheet === undefined && !cmd.refView && sheetsOf.length > 1) {
    const norm = (x?: string) => (x ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
    const dn = norm(doc.name);
    const score = (n: number) => {
      const ss = found.filter((p) => p.rv.sheet === n).map((p) => Math.min(p.cmp.coverage, p.cmp.modelCoverage)).sort((a, b) => b - a);
      const t = st.extract.sheets.find((s) => s.n === n)?.title;
      const named = [t?.name, t?.number].some((x) => norm(x).length >= 3 && (dn.includes(norm(x)) || norm(x).includes(dn)));
      return { best: ss[0] ?? 0, second: ss[1] ?? 0, named };
    };
    sheet = sheetsOf.sort((a, b) => {
      const A = score(a);
      const B = score(b);
      return B.best + (B.named ? 2 : 0) - (A.best + (A.named ? 2 : 0)) || B.second - A.second || a - b;
    })[0];
  }
  const pairs = sheet === undefined ? found : found.filter((p) => p.rv.sheet === sheet);
  const results: { view: PairView; pair: ViewPair; rv: RefView; rows: RefDimCheck[] }[] = [];
  for (const p of pairs) {
    // body kót i na skrytých hranách modelu (řez předlohy ukazuje zahloubení, které je v pohledu modelu skryté)
    const rows = checkDims(st.extract.dims.filter((d) => d.view === p.rv.id), p.rv, (p.section || p.partial ? undefined : mvs.get(p.view as ModelViewKey)) ?? p.mod, { rot: p.cmp.align.rot, mirror: p.cmp.align.mirror, dx: p.cmp.align.dx, dy: p.cmp.align.dy }, { tol });
    results.push({ view: p.view, pair: p, rv: p.rv, rows });
  }
  return { results, sheet, sheetsOf, unpaired: lost.filter((x) => sheet === undefined || x.rv.sheet === sheet) };
}

const stamp = () => new Date().toISOString().slice(0, 19).replace("T", " ");

/** provedení příkazu předlohy */
export async function runReferenceCmd(cmd: RefCmd, doc: CadDoc, env: RefEnv): Promise<RefResult> {
  switch (cmd.kind) {
    case "load": {
      const { bytes, name } = fileBytes(cmd, env);
      // fotografie / sken předlohy: obrázek k ručnímu soupisu (R12), ne výkres k výtahu
      const mime = imageMime(bytes);
      if (mime) return photoLoad(doc, name, bytes, mime);
      const st = referenceStore.put(await loadReference(name, bytes, env.load));
      const info: RefDocInfo = { ...st.info, ...(docRef(doc)?.id === st.info.id && docRef(doc)?.checks ? { checks: docRef(doc)!.checks } : {}), ...(docRef(doc)?.id === st.info.id && docRef(doc)?.pairs ? { pairs: docRef(doc)!.pairs } : {}) };
      st.info = info;
      referenceStore.setLast({ kind: "status", info, extract: st.extract });
      const log = statusLines(st);
      log[0] = log[0].replace(/^✓ /, `✓ ${tr("připojeno")}: `);
      if (st.note) log.push(`· ${st.note.length > 600 ? `${st.note.slice(0, 600)} …` : st.note}`);
      return { log, doc: withRef(doc, info), data: { info, extract: st.extract } };
    }
    case "status": {
      // soupis z fotografie / skenu bez připojeného souboru: stav soupisu a protokolu
      if (!docRef(doc) && doc.refList) return { log: inventoryStateLines(doc), data: doc.refList };
      const st = await current(doc, env);
      referenceStore.setLast({ kind: "status", info: st.info, extract: st.extract });
      return { log: [...statusLines({ ...st, info: docRef(doc) ?? st.info }, doc.kind === "draft" ? undefined : modelPrint(doc)), ...inventoryStateLines(doc)], data: { info: st.info, extract: st.extract, ...(doc.refList ? { inventory: doc.refList } : {}) } };
    }
    case "extract": {
      const st = await current(doc, env);
      const lines = extractLines(st.extract, cmd.what, cmd);
      referenceStore.setLast({ kind: "extract", what: cmd.what, extract: st.extract });
      return { log: lines.length ? lines : [tr("· nic (filtr list / pohled)")], data: st.extract };
    }
    case "open": {
      const st = await current(doc, env);
      const nd: CadDoc = { ...emptyDraftDoc(tr("Předloha {0}", st.info.name.replace(/\.[^.]+$/, ""))), draft: st.model };
      return { log: [tr("✓ předloha „{0}“ otevřena jako 2D výkres v nové záložce (jen k prohlížení; změny předlohu v dokumentu nemění)", st.info.name)], newDoc: nd };
    }
    case "remove": {
      const info = docRef(doc);
      // kolo 4 (OPP2-5): agent předlohu neodebere – jinak jedním příkazem obejde kontrolu 1 : 1 (R12); odebere ji člověk
      if (env.by === "agent" && refSource(doc)) throw new Error(tr("{0}: agent předlohu neodebere – výkres podle předlohy se ověřuje protokolem 1 : 1 (R12); nesouhlasí-li model s předlohou, opravte model / výkres, nebo rozhodne člověk (panel Kontrola podle předlohy → Odebrat)", refSource(doc)!));
      if (!info) {
        if (!doc.refList) return { log: [tr("· k dokumentu není připojená předloha")] };
        const { refList: _l, ...rest } = doc;
        void _l;
        return { log: [tr("✓ soupis předlohy „{0}“ a protokol odebrány z dokumentu – kontrola R12 se už nevyžaduje", doc.refList.source)], doc: rest };
      }
      referenceStore.delete(info.id);
      const { refList: _l, ...rest } = withRef(doc, undefined);
      void _l;
      return { log: [tr("✓ předloha „{0}“ odebrána z dokumentu", info.name) + (doc.refList ? tr(" (i soupis a protokol – kontrola R12 se už nevyžaduje)") : "")], doc: rest };
    }
    case "inventory":
      return inventoryCmd(cmd, doc, env);
    case "item":
      return itemCmd(cmd, doc, env);
    case "control":
      return controlCmd(cmd, doc, env);
    case "protocol":
      return protocolCmd(cmd, doc, env);
    case "compare": {
      const st = await current(doc, env);
      const tol = cmd.tol ?? 0.06;
      const mv = (await modelViews(doc, env, [cmd.view], cmd.hidden !== false, tol)).get(cmd.view);
      if (!mv) throw new Error(tr("pohled {0} modelu je prázdný", viewName(cmd.view)));
      const best = bestMatch(st, mv, cmd.view, refViews(st, cmd), tol, cmd.hidden, cmd.align, { forced: !!cmd.refView, scale: cmd.scale });
      if (!best && cmd.refView) throw new Error(tr("pohled předlohy {0} se s pohledem {1} modelu ({2} × {3} mm) nepodařilo sesouhlasit – zkuste měřítko 1:N, otočení 90 / zrcadlit nebo posun dx dy", cmd.refView, viewName(cmd.view), +(mv.box.x1 - mv.box.x0).toFixed(2), +(mv.box.y1 - mv.box.y0).toFixed(2)));
      if (!best) throw new Error(tr("žádný pohled předlohy{0} neodpovídá velikostí pohledu {1} modelu ({2} × {3} mm) – zadejte pohled předlohy (N.M), měřítko 1:N nebo posun", cmd.sheet !== undefined ? tr(" na listu {0}", cmd.sheet) : "", viewName(cmd.view), +(mv.box.x1 - mv.box.x0).toFixed(2), +(mv.box.y1 - mv.box.y0).toFixed(2)));
      const svgName = `porovnani-${safe(viewName(cmd.view))}-${best.rv.id}.svg`;
      if (env.download) await env.download(svgName, new TextEncoder().encode(best.cmp.svg), "image/svg+xml");
      st.lastCompare = best.cmp;
      const info: RefDocInfo = { ...(docRef(doc) ?? st.info) };
      info.checks = { ...info.checks, compare: { ...info.checks?.compare, [cmd.view]: { refView: best.rv.id, coverage: best.cmp.coverage, modelCoverage: best.cmp.modelCoverage, at: stamp(), model: modelPrint(doc) } } };
      st.info = info;
      referenceStore.setLast({ kind: "compare", ...best.cmp });
      return { log: compareLines(best.cmp, env.download ? svgName : undefined), doc: withRef(doc, info), data: best.cmp };
    }
    case "checkDims": {
      const st = await current(doc, env, true);
      const { results, sheet, sheetsOf, unpaired } = await dimChecks(st, doc, env, cmd);
      const pairs = results;
      const log: string[] = [];
      const all: RefDimCheck[] = [];
      for (const p of pairs) {
        all.push(...p.rows);
        log.push(...dimCheckLines(pairName(p.pair), p.rv.id + (p.rv.label ? ` ${p.rv.label}` : ""), p.rows));
      }
      const ok = all.filter((r) => r.ok).length;
      const bad = all.filter((r) => !r.ok && r.how !== "none" && r.how !== "unchecked").length;
      const skipped = all.filter((r) => r.how === "none").length;
      const unchecked = all.filter((r) => r.how === "unchecked").length;
      st.lastDims = all;
      const info: RefDocInfo = { ...(docRef(doc) ?? st.info) };
      info.checks = { ...info.checks, dims: { ok, bad, skipped, unchecked, at: stamp(), ...(sheet !== undefined ? { sheet } : {}), model: modelPrint(doc) } };
      st.info = info;
      referenceStore.setLast({ kind: "dims", ok, bad, skipped, unchecked, ...(sheet !== undefined ? { sheet } : {}), rows: all.map((r) => ({ id: r.dim.id, view: r.dim.view, text: r.dim.text, value: r.dim.value, model: r.model, ok: r.ok, how: r.how, note: r.note })) });
      const mark = bad ? "✗" : skipped || !ok ? "⚠" : "✓";
      if (pairs.length > 1) log.push(tr("{0} celkem: {1} ✓, {2} ✗, {3} bez bodu v modelu, {4} nekontrolováno ({5} pohledů)", mark, ok, bad, skipped, unchecked, pairs.length));
      const others = sheetsOf.filter((n) => n !== sheet);
      if (sheet !== undefined && cmd.sheet === undefined && others.length) log.push(tr("· kontrolován list {0} (odpovídá modelu nejlépe); kóty listů {1} se nekontrolovaly – kontrola kót list N", sheet, others.join(", ")));
      if (unpaired.length && !cmd.refView && !cmd.view) log.push(unpairedLine(unpaired));
      return { log, doc: withRef(doc, info), data: referenceStore.last() };
    }
    case "assign":
      return assignCmd(cmd, doc, env);
  }
}

/** `předloha pohled 1.2 = řez A-A` – ruční přiřazení pohledu předlohy (vlna 26 N21-01) */
async function assignCmd(cmd: Extract<RefCmd, { kind: "assign" }>, doc: CadDoc, env: RefEnv): Promise<RefResult> {
  const st = await current(doc, env);
  const rv = refViews(st, { refView: cmd.refView })[0];
  const info: RefDocInfo = { ...(docRef(doc) ?? st.info) };
  const target = { ...cmd.to };
  if (cmd.docSection) {
    const sec = docSection(doc);
    if (!sec) throw new Error(tr("předloha pohled {0} = řez {1}: na výkresech modelu řez není – zadejte rovinu (řez XZ Y=…) nebo ho založte (výkres řez XZ …)", rv.id, cmd.docSection));
    target.section = sec;
  }
  const keep = { ...info.pairs };
  if (cmd.auto) delete keep[rv.id];
  else keep[rv.id] = target;
  info.pairs = keep;
  if (cmd.auto || target.none) {
    st.info = info;
    return { log: [cmd.auto ? tr("✓ pohled předlohy {0}: ruční přiřazení zrušeno", rv.id) : tr("✓ pohled předlohy {0} se s modelem neporovnává (přiřazeno: nic)", rv.id)], doc: withRef(doc, info) };
  }
  const mvs = await modelViews(doc, env, ["front", "top", "left", "right", "back", "bottom"], true, 0.06);
  const { pair } = await new ViewPairer(st, doc, env.drawing, mvs, 0.06).pair(rv, null, target);
  if (!pair) throw new Error(tr("pohled předlohy {0} se s modelem nepodařilo sesouhlasit – zkontrolujte rovinu řezu a měřítko (předloha pohled {0} = … 2:1)", rv.id));
  st.info = info;
  return { log: [tr("✓ pohled předlohy {0} = {1}: předloha pokryta modelem {2} %, model předlohou {3} % – dál předloha kontrola kót, předloha kontrolní výkres", rv.id, pairName(pair), pair.cmp.coverage, pair.cmp.modelCoverage), ...(pair.cmp.coverage < 50 ? [tr("⚠ shoda je pod 50 % – pohled a model si neodpovídají, nebo má pohled jiné měřítko")] : [])], doc: withRef(doc, info), data: pair.cmp };
}

// ---------------------------------------------------------------- soupis, kontrolní výkres, protokol (vlna 24, R12)

/** řádky soupisu: souhrn podle druhů a čitelnosti, položky */
export function inventoryLines(inv: RefInventory, max = 80): string[] {
  const rd = (r: RefItem["read"]) => inv.items.filter((x) => x.read === r).length;
  const out = [tr("✓ soupis předlohy „{0}“: {1} položek ({2}) – čitelnost: {3} {4}, {5} {6}, {7} {8}", inv.source, inv.items.length, inventorySummary(inv) || "—", readName("sure"), rd("sure"), readName("likely"), rd("likely"), readName("illegible"), rd("illegible"))];
  for (const it of inv.items.slice(0, max)) out.push(`  ${itemLine(it)}`);
  if (inv.items.length > max) out.push(tr("· … dalších {0} položek (předloha soupis výpis)", inv.items.length - max));
  return out;
}

/** stav soupisu a protokolu na řádku `předloha stav` */
function inventoryStateLines(doc: CadDoc): string[] {
  const inv = doc.refList;
  const st = refState(doc);
  if (!inv) return st.need ? [`⚠ ${st.why}`] : [];
  const p = inv.protocol;
  const head = tr("· soupis předlohy: {0} položek ({1}){2}", inv.items.length, inventorySummary(inv) || "—", controlSheetOf(doc) ? tr(", kontrolní výkres „{0}“", controlSheetOf(doc)!.name) : "");
  if (st.ok) return [head, tr("✓ protokol 1 : 1 ({0}): SHODA {1}, NEČITELNÉ {2} – ověřeno", p!.at, p!.counts.match, p!.counts.illegible)];
  return [head, `✗ ${st.why}`];
}

/** list předlohy pro soupis: zadaný, list poslední kontroly kót, jediný list s kótami */
function inventorySheet(doc: CadDoc, st: RefState, cmd: { sheet?: number }): number | undefined {
  if (cmd.sheet !== undefined) {
    if (!st.extract.sheets.some((s) => s.n === cmd.sheet)) throw new Error(tr("předloha nemá list {0} – listy: {1}", cmd.sheet, st.extract.sheets.map((s) => s.n).join(", ")));
    return cmd.sheet;
  }
  const dims = docRef(doc)?.checks?.dims?.sheet;
  if (dims !== undefined) return dims;
  const withData = [...new Set([...st.extract.dims.map((d) => d.sheet), ...st.extract.titles.map((t) => t.sheet)])];
  if (withData.length > 1) throw new Error(tr("předloha má {0} listů s kótami / razítkem ({1}) – soupis jednoho dílu: předloha soupis list N (nebo nejdřív předloha kontrola kót – vybere list, který odpovídá modelu)", withData.length, withData.join(", ")));
  return undefined;
}

async function inventoryCmd(cmd: Extract<RefCmd, { kind: "inventory" }>, doc: CadDoc, env: RefEnv): Promise<RefResult> {
  // kolo 4 (OPP2-22): `předloha soupis výpis` bez soupisu u připojeného výkresu soupis založí a vypíše celý
  if (!docRef(doc) || (cmd.list && doc.refList)) {
    if (!doc.refList) throw new Error(tr("soupis předlohy zatím není – připojte výkres DWG / DXF / PDF (předloha \"výkres.dxf\") a zadejte předloha soupis, u fotografie / skenu zapište položky ručně: předloha položka kóta \"40\" …"));
    return { log: inventoryLines(doc.refList, cmd.list ? 1000 : 80), data: doc.refList };
  }
  const st = await current(doc, env);
  const sheet = inventorySheet(doc, st, cmd);
  const inv = inventoryFromExtract(st.extract, { sheet, keep: doc.refList });
  const log = inventoryLines(inv, cmd.list ? 1000 : 80);
  if (sheet !== undefined) log[0] += tr(" (list {0})", sheet);
  log.push(tr("· další krok: model podle předlohy, pak předloha kontrolní výkres a předloha protokol; nečitelnou položku označte: předloha položka PN nečitelné"));
  return { log, doc: { ...doc, refList: inv }, data: inv };
}

/** `předloha "foto.jpg"`: fotografie / sken předlohy uložená u soupisu (položky se zapisují ručně, místo = podíl obrázku) */
function photoLoad(doc: CadDoc, name: string, bytes: Uint8Array, mime: string): RefResult {
  if (bytes.length > IMAGE_MAX_BYTES) throw new Error(tr("fotografie předlohy „{0}“ má {1} MB – nejvýš {2} MB (zmenšete ji)", name, (bytes.length / 1048576).toFixed(1), IMAGE_MAX_BYTES / 1048576));
  const size = imageSize(bytes, mime);
  const image = { name, src: `data:${mime};base64,${bytesToB64(bytes)}`, ...(size ? size : {}) };
  const cur = doc.refList;
  const inv: RefInventory = cur ? { ...cur, image, ...(cur.items.length ? {} : { source: name }) } : { source: name, items: [], seq: 0, image };
  const px = size ? ` (${size.w} × ${size.h} px)` : "";
  return {
    log: [
      tr("✓ fotografie předlohy „{0}“{1} u soupisu ({2} položek)", name, px, inv.items.length),
      tr("· soupis z fotografie zapisujte ručně: předloha položka kóta \"40\" [tolerance H7] [pohled přední] [místo 0,42 0,30] – místo = podíl šířky a výšky obrázku zleva shora; v aplikaci panel Kontrola podle předlohy (klik do obrázku)"),
    ],
    doc: { ...doc, refList: inv },
    data: { name, mime, ...(size ? size : {}), bytes: bytes.length },
  };
}

const numOf = (s: string) => {
  const v = parseFloat(s.replace(/^[^0-9]*/, "").replace(",", "."));
  return Number.isFinite(v) ? v : undefined;
};

/**
 * Kolo 4 (OPP2-1 … OPP2-4): co agent u položky soupisu nesmí – soupis předlohy je úplný výčet a hodnoty předlohy se podle
 * modelu nepřepisují (R12 / R13). Položka vytažená z výkresu (DWG / DXF / PDF) a položka, kterou už porovnal protokol, se
 * agentovi nemaže, nepřepisuje ani neprohlašuje za nečitelnou (jistě přečtená); rozhodne člověk v panelu. Null = smí.
 */
function agentItemBan(it: RefItem, inv: RefInventory, what: "del" | "value" | "illegible"): string | null {
  const row = inv.protocol?.rows.find((r) => r.id === it.id);
  const auto = it.src === "auto";
  if (what === "illegible") {
    if (auto && it.read === "sure") return tr("položku {0} soupis přečetl z výkresu „{1}“ jako jistou – nečitelná není", it.id, inv.source);
    if (row && row.status !== "illegible") return tr("položka {0} už je v protokolu porovnaná ({1}) – nečitelnou ji po porovnání prohlásit nejde", it.id, statusName(row.status));
    if (it.bind) return tr("položka {0} už má kótu kontrolního výkresu (hodnota z modelu je vidět) – nečitelnou ji pak prohlásit nejde", it.id);
    return null;
  }
  if (auto) return tr("položka {0} je vytažená z výkresu „{1}“ – hodnotu předlohy agent nemění ani nemaže", it.id, inv.source);
  if (row) return tr("položka {0} už je v protokolu porovnaná ({1}) – po porovnání ji agent nemění ani nemaže", it.id, statusName(row.status));
  // přepis podle modelu: položka s přiřazenou kótou kontrolního výkresu (hodnota modelu je vidět) – překlep opravte hned po zápisu
  if (it.bind) return tr("položka {0} už má kótu kontrolního výkresu – hodnotu předlohy podle modelu agent nemění ani nemaže (překlep opravte hned po zápisu položky)", it.id);
  return null;
}

function itemCmd(cmd: Extract<RefCmd, { kind: "item" }>, doc: CadDoc, env: RefEnv): RefResult {
  const agent = env.by === "agent";
  const ban = (it: RefItem, inv: RefInventory, what: "del" | "value" | "illegible") => {
    const why = agent ? agentItemBan(it, inv, what) : null;
    if (why) throw new Error(tr("{0} – soupis předlohy je úplný výčet a hodnoty předlohy se podle modelu nepřepisují (R12 / R13); nesouhlasí-li, opravte model / výkres, nebo rozhodne člověk (panel Kontrola podle předlohy)", why));
  };
  if (cmd.spec) {
    const spec = { ...cmd.spec };
    // u fotografie / skenu (bez připojeného výkresu) je místo podíl šířky a výšky obrázku
    if (spec.at && !docRef(doc) && spec.at.every((v) => v >= 0 && v <= 1)) spec.atRel = true;
    const { inv, added } = manualItems(doc.refList, spec, docRef(doc)?.name ?? tr("fotografie"));
    return { log: [tr("✓ položka soupisu: {0}", added.map(itemLine).join(" · ")), tr("· soupis: {0} položek ({1})", inv.items.length, inventorySummary(inv))], doc: { ...doc, refList: inv }, data: added };
  }
  const inv = doc.refList;
  if (!inv) throw new Error(tr("soupis předlohy zatím není – předloha soupis nebo předloha položka …"));
  const it = inv.items.find((x) => x.id === cmd.id);
  if (!it) throw new Error(tr("položka {0} v soupisu není – položky: {1}", cmd.id ?? "?", inv.items.map((x) => x.id).slice(0, 40).join(", ")));
  if (cmd.del) {
    ban(it, inv, "del");
    const gone = new Set([it.id, ...inv.items.filter((x) => x.of === it.id).map((x) => x.id)]);
    const next = { ...inv, items: inv.items.filter((x) => !gone.has(x.id)) };
    return { log: [tr("✓ položka {0} smazána ze soupisu{1}", it.id, gone.size > 1 ? tr(" (i tolerance {0})", [...gone].filter((x) => x !== it.id).join(", ")) : "")], doc: { ...doc, refList: next } };
  }
  let x: RefItem = { ...it };
  const notes: string[] = [];
  if (cmd.ann) {
    if (it.kind !== "dim") throw new Error(tr("předloha položka {0} kóta: kótu kontrolního výkresu lze přiřadit jen položce druhu kóta", it.id));
    const s = controlSheetOf(doc);
    if (!s) throw new Error(tr("kontrolní výkres zatím není – předloha kontrolní výkres (pak kóty přidejte příkazem výkres kóta … a přiřaďte)"));
    const m = /^a(\d+)$/i.exec(cmd.ann);
    const ann = m ? s.annotations[annIndexOf(s.annotations, cmd.ann)] : s.annotations.find((a) => a.id === cmd.ann);
    if (!ann || ann.type !== "dim") throw new Error(tr("kóta {0} na kontrolním výkresu „{1}“ není – kóty: {2}", cmd.ann, s.name, s.annotations.map((a, i) => (a.type === "dim" ? annRef(s.annotations, i) : "")).filter(Boolean).join(", ") || "—"));
    // kolo 4 (OPP2-7): jedna kóta = jedna položka předlohy
    const other = inv.items.find((y) => y.id !== it.id && y.bind === ann.id);
    if (other) throw new Error(tr("kóta {0} už patří položce {1} – každá položka předlohy má vlastní kótu kontrolního výkresu (přidejte kótu: výkres kóta …)", cmd.ann, other.id));
    x = { ...x, bind: ann.id };
    notes.push(tr("kóta {0} kontrolního výkresu", cmd.ann));
  }
  if (cmd.read) {
    if (cmd.read === "illegible") ban(it, inv, "illegible");
    x = { ...x, read: cmd.read, edit: tr("čitelnost zadána ručně") };
    notes.push(readName(cmd.read));
  }
  if (cmd.at) {
    x = { ...x, at: cmd.at, ...(!docRef(doc) && cmd.at.every((v) => v >= 0 && v <= 1) ? { atRel: true } : {}) };
    notes.push(tr("místo {0}", cmd.at.join(" ")));
  }
  if (cmd.value !== undefined) {
    ban(it, inv, "value");
    const n = numOf(cmd.value);
    x = { ...x, value: x.kind === "dim" && n !== undefined ? cmd.value : cmd.value, ...(n !== undefined && (x.kind === "dim" || x.kind === "rough" || x.kind === "mass") ? { num: n } : {}), edit: tr("hodnota upravena ručně (předloha „{0}“)", it.value) };
    notes.push(tr("hodnota {0}", cmd.value));
  }
  const next = { ...inv, items: inv.items.map((y) => (y.id === it.id ? x : y)) };
  return { log: [tr("✓ položka {0}: {1}", it.id, notes.join(", ")), `  ${itemLine(x)}`], doc: { ...doc, refList: next }, data: x };
}

/** položky nespárovaných pohledů předlohy (protokol je vykáže jako NESPÁROVÁNO, ne CHYBÍ) */
function markUnpaired(inv: RefInventory, un: Unpaired[]): RefInventory {
  const ids = new Set(un.map((x) => x.rv.id));
  return {
    ...inv,
    items: inv.items.map((x) => {
      const { unpaired: _u, ...rest } = x;
      void _u;
      return x.src === "auto" && (x.kind === "dim" || x.of) && x.view && ids.has(x.view) ? { ...rest, unpaired: true } : rest;
    }),
  };
}

async function controlCmd(cmd: Extract<RefCmd, { kind: "control" }>, doc: CadDoc, env: RefEnv): Promise<RefResult> {
  if (doc.kind === "draft") throw new Error(tr("kontrolní výkres potřebuje 3D díl nebo sestavu (otevřený dokument je 2D výkres)"));
  if (!doc.features.length && !doc.components?.length) throw new Error(tr("model je prázdný – nejdřív vymodelujte díl podle předlohy"));
  let inv = doc.refList;
  let st: RefState | null = null;
  const pre: string[] = [];
  if (docRef(doc)) {
    st = await current(doc, env);
    if (!inv) {
      inv = inventoryFromExtract(st.extract, { sheet: inventorySheet(doc, st, cmd) });
      pre.push(tr("· soupis předlohy založen: {0} položek ({1})", inv.items.length, inventorySummary(inv)));
    }
  }
  if (!inv) throw new Error(tr("soupis předlohy zatím není – předloha soupis (DWG / DXF / PDF) nebo předloha položka … (fotografie, sken)"));
  const listOf = inv.items.find((x) => x.sheet !== undefined)?.sheet;
  const dc = st && inv.items.some((x) => x.kind === "dim" && x.refDim) ? await dimChecks(st, doc, env, { sheet: cmd.sheet ?? listOf, soft: true }) : null;
  const checks = (dc?.results ?? []).map((r) => ({ view: r.view, refView: r.rv.id, rows: r.rows, ...(r.pair.section ? { section: r.pair.section } : {}) }));
  inv = markUnpaired(inv, dc?.unpaired ?? []);
  if (dc?.unpaired.length) pre.push(unpairedLine(dc.unpaired));
  const r = await buildControlSheet(doc, inv, checks, (d, meta, opts) => env.drawing(d, meta as never, opts as Record<string, unknown>) as never, { by: env.by ?? "agent" });
  env.activate?.(r.sheet.id);
  return { log: [...pre, ...controlLines(r)], doc: r.doc, data: { sheet: r.sheet.id, placed: r.placed.map((x) => x.id), nomodel: r.nomodel.map((x) => x.id), unplaced: r.unplaced.map((x) => x.id) } };
}

async function protocolCmd(cmd: Extract<RefCmd, { kind: "protocol" }>, doc0: CadDoc, env: RefEnv): Promise<RefResult> {
  let doc = doc0;
  // vlna 26 N21-01: protokol bez kontrolního výkresu – nejdřív párování pohledů, ať nespárovaný pohled není „chybí“
  const auto = doc.refList?.items.filter((x) => x.src === "auto" && x.kind === "dim" && x.refDim) ?? [];
  if (docRef(doc) && doc.kind !== "draft" && doc.features.length && auto.length && auto.every((x) => !x.bind && !x.mview && !x.unpaired)) {
    const st = await current(doc, env).catch((bug0) => quiet(bug0, "run.st", null));
    const un = st ? await dimChecks(st, doc, env, { sheet: auto[0].sheet, soft: true }).catch((bug0) => quiet(bug0, "run.un", null)) : null;
    if (un) doc = { ...doc, refList: markUnpaired(doc.refList!, un.unpaired) };
  }
  const inv0 = doc.refList;
  if (!inv0?.items.length) throw new Error(tr("soupis předlohy zatím není – předloha soupis (DWG / DXF / PDF) nebo předloha položka … (fotografie, sken); pak předloha kontrolní výkres"));
  const s = controlSheetOf(doc);
  const extras = env.extras && doc.kind !== "draft" ? await env.extras(doc).catch((bug0) => quiet(bug0, "run.extras", {})) : {};
  // týž výpočet jako přepočet protokolu v bráně exportu (proto-doc.ts – kolo 4, OPP2-8)
  const { docProtocol } = await import("./proto-doc");
  const { p, sheetOut, title } = await docProtocol(doc, env.drawing as never, extras, stamp());
  const inv: RefInventory = { ...inv0, protocol: p };
  const nextDoc: CadDoc = { ...doc, refList: inv };
  const log = protocolLines(p, { source: inv.source, sheet: s?.name, all: cmd.all });
  if (p.counts.unpaired) log.splice(1, 0, tr("⚠ NESPÁROVÁNO {0} kót: jejich pohled předlohy nemá protějšek v modelu (pohledy {1}) – přiřaďte ho: předloha pohled N.M = přední | řez XZ [Y=…] | řez A-A | detail přední [2:1] | nic, pak předloha kontrolní výkres", p.counts.unpaired, [...new Set(inv.items.filter((x) => x.unpaired).map((x) => x.view))].join(", ")));
  if (!s) log.splice(1, 0, tr("⚠ kontrolní výkres zatím není – kóty se porovnaly jen s modelem (předloha kontrolní výkres)"));
  if (cmd.format && env.download) {
    const base = safe(`${doc.name}_protokol_1-1`);
    if (cmd.format === "csv") {
      await env.download(`${base}.csv`, new TextEncoder().encode(protocolCsv(p, inv)), "text/csv;charset=utf-8");
      log.push(tr("· protokol CSV: {0}", `${base}.csv`));
    } else {
      const { protocolPdf } = await import("./protocol-pdf");
      await env.download(`${base}.pdf`, await protocolPdf(p, inv, { title: title.name || doc.name, source: inv.source, ...(sheetOut ? { attach: [sheetOut] } : {}) }), "application/pdf");
      log.push(tr("· protokol PDF: {0}{1}", `${base}.pdf`, protocolOk(p) ? "" : tr(" (vodoznak „pracovní – neověřeno“)")));
    }
  }
  const ok = protocolOk(p);
  if (ok && refState(nextDoc).ok) log.push(tr("· výkres podle předlohy je ověřený – export jako hotový je povolen (do další změny modelu, soupisu nebo kontrolního výkresu)"));
  return { log, doc: nextDoc, data: p, ...(ok ? {} : { warn: tr("protokol 1 : 1 – NESHODA {0}, CHYBÍ {1}: pracovní – neověřeno", p.counts.mismatch, p.counts.missing) + (p.counts.unpaired ? tr(" (NESPÁROVÁNO {0})", p.counts.unpaired) : "") }) };
}
