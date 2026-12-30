/**
 * Rodina souborů dílu a sestavy (R26): Model → STEP → Výkres → PDF → DXF / náčrt, ve stálém pořadí a s poctivým stavem.
 *
 *  * `familyMembers` – členové jednoho dokumentu a jejich stav vůči modelu a výkresu (zdroj: záznamy exportů a vydání listů,
 *    cad/doc-outputs.ts). Co program neví, je „neověřeno“, nikdy „aktuální“;
 *  * `updatePlan` – které soubory je potřeba přepsat a které čekají na rozhodnutí člověka (vydaný výkres);
 *  * `familyCards` – karty horní řady: jedna karta = jeden díl nebo sestava, díly ze sestavy hned za ní.
 *
 * Čisté funkce bez prohlížeče – stejné v aplikaci, v textových příkazech i v CLI.
 */
import { originName } from "../asm-refresh";
import { exportState, fmtDate, fmtTime, formatName, modelId, nextRev, sameModel, sheetsChanged, type ModelId } from "../doc-outputs";
import { outdatedSheets } from "../w28start/sheet-outdated";
import { sheetBehind } from "../w28bezvykresu/sheet-state";
import { tr } from "../i18n";
import type { CadDoc, ExportFailRecord, ExportRecord } from "../types";

/* ───────────────────────── členové ───────────────────────── */

/** pořadí členů je stálé; `x:stl` … = další formáty, jen když existují */
export type MemberId = "model" | "step" | "drawing" | "pdf" | "dxf" | `x:${string}`;
/**
 * current = odpovídá modelu i výkresu · stale = starší · none = neexistuje · unknown = program to neví (starší záznam) ·
 * revision = vydaný výkres, změna potřebuje novou revizi · error = poslední export neprošel · external = soubor změnil jiný program
 */
export type MemberState = "current" | "stale" | "none" | "unknown" | "revision" | "error" | "external";
export type Member = {
  id: MemberId;
  label: string;
  icon: string;
  state: MemberState;
  /** krátký stav pod názvem */
  note: string;
  /** celá věta (vysvětlivka, protokol) */
  detail: string;
  rec?: ExportRecord;
  fail?: ExportFailRecord;
  /** výkres: počet listů a z toho vydaných */
  sheets?: { total: number; issued: number };
};

const ICON: Record<string, string> = { step: "compStep", drawing: "drawing", pdf: "plotPdf", dxf: "dxfOut", dwg: "dwgExport", svg: "exportSvg", png: "exportPng" };
export const memberIcon = (f: string): string => ICON[f] ?? "export";

export const stateText = (s: MemberState): string =>
  s === "current" ? tr("aktuální") : s === "stale" ? tr("neaktuální") : s === "none" ? tr("není") : s === "unknown" ? tr("neověřeno") : s === "revision" ? tr("nová revize?") : s === "error" ? tr("chyba") : tr("změněno jinde");

/** klíč souboru rodiny: tentýž druh výstupu (formát a listy) = jeden člen, novější záznam nahrazuje starší */
const slotOf = (r: Pick<ExportRecord, "what" | "format" | "sheets" | "src">) => `${r.what}|${r.format}|${(r.sheets ?? []).join(",")}${r.src ? `|${r.src.name}|${r.src.cmd ?? ""}` : ""}`;
/** nejnovější záznam každého výstupu (starší soubory pod jiným názvem už rodina nehlídá – jsou v seznamu Exporty) */
export function latestRecords(doc: CadDoc): ExportRecord[] {
  const m = new Map<string, ExportRecord>();
  for (const r of doc.outputs ?? []) {
    const k = slotOf(r);
    m.delete(k);
    m.set(k, r);
  }
  return [...m.values()];
}

/** listy záznamu, které v dokumentu jsou */
const sheetsOf = (doc: CadDoc, r: ExportRecord) => (r.sheets ?? []).flatMap((id) => doc.drawings?.find((s) => s.id === id) ?? []);

export type Release = "none" | "revision" | "newFile";
/**
 * Pojistka vydaného výkresu (R26-06): soubor vydané revize se nepřepisuje. `revision` = list je vydaný a od vydání se změnil
 * model nebo výkres → nejdřív nová revize; `newFile` = nová revize už vydaná je → soubor vznikne vedle starého; jinak `none`.
 */
export function releaseOf(doc: CadDoc, r: ExportRecord, id: ModelId = modelId(doc)): Release {
  if (r.what !== "drawing" || !r.rev) return "none";
  const issued = sheetsOf(doc, r).filter((s) => s.issued);
  if (!issued.length) return "none";
  if (issued.some((s) => !sameModel(s.issued!, id))) return "revision";
  if (issued.some((s) => s.issued!.rev !== r.rev)) return "newFile";
  return sheetsChanged(doc, r) || r.revStale ? "revision" : "none";
}

/** listy souboru výkresu, které nesou jiné tolerance než model – stejně starý je i soubor z nich (BD28-16) */
export const behindIn = (doc: CadDoc, r: Pick<ExportRecord, "what" | "sheets">) => (r.what === "drawing" ? (doc.drawings ?? []).filter((s) => (!r.sheets?.length || r.sheets.includes(s.id)) && sheetBehind(doc, s)) : []);

/** stav jednoho souboru: záznam proti nynějšímu modelu a výkresu */
export function recordState(doc: CadDoc, r: ExportRecord, id: ModelId = modelId(doc)): MemberState {
  if (exportState(doc, r, id) === "stale") return releaseOf(doc, r, id) === "revision" ? "revision" : "stale";
  const old = behindIn(doc, r);
  if (old.length) return r.rev && old.some((s) => s.issued) ? "revision" : "stale";
  return r.what === "drawing" && r.sheets?.length && !r.sheetSig ? "unknown" : "current";
}

const when = (iso: string) => `${fmtDate(iso)} ${fmtTime(iso)}`.trim();
function recordDetail(doc: CadDoc, r: ExportRecord, st: MemberState): string {
  const head = tr("{0} „{1}“ z {2}", formatName(r.format), r.file, when(r.at)) + (r.src ? ` · ${r.src.name}` : "") + (r.rev ? ` · ${tr("rev. {0}", r.rev)}` : "");
  if (st === "current") return `${head} – ${r.what !== "drawing" ? tr("odpovídá modelu") : tr("odpovídá modelu i výkresu")}`;
  if (st === "unknown") return `${head} – ${tr("starší záznam, program neví, jestli se výkres od exportu nezměnil")}`;
  if (st === "revision") {
    const s = sheetsOf(doc, r).find((x) => x.issued);
    return `${head} – ${tr("výkres je vydaný jako rev. {0} a od té doby se změnil. Vydaný soubor program nepřepíše, vydejte rev. {1}", s?.issued?.rev ?? r.rev ?? "?", nextRev(s?.issued?.rev ?? r.rev))}`;
  }
  if (exportState(doc, r) === "current") return `${head} – ${tr("výkres má jiné tolerance než model")}`;
  return `${head} – ${r.what === "model" && sameModel(r, modelId(doc)) ? tr("tolerance nebo barvy se od exportu změnily") : sameModel(r, modelId(doc)) ? tr("výkres se od exportu změnil") : tr("model se od exportu změnil")}`;
}

/** horší stav vyhrává (více souborů téhož formátu) */
const RANK: MemberState[] = ["error", "external", "revision", "stale", "unknown", "current", "none"];

/** soubory změněné jiným programem (id záznamu) – zjišťuje jen prohlížeč s přístupem k souboru a CLI ve složce výstupu */
export type FamilyExtra = { external?: ReadonlySet<string>; /** kóty bez opory v nynějším modelu (popisy) */ lost?: readonly string[] };

function fileMember(doc: CadDoc, id: ModelId, mid: MemberId, label: string, formats: readonly string[], extra: FamilyExtra, what?: ExportRecord["what"]): Member {
  const recs = latestRecords(doc).filter((r) => formats.includes(r.format) && (!what || r.what === what));
  const fails = (doc.exportFailures ?? []).filter((f) => f.state === "error" && formats.includes(f.format));
  const fail = fails[fails.length - 1];
  const icon = memberIcon(recs[recs.length - 1]?.format ?? formats[0]);
  const base = { id: mid, label, icon };
  const states = recs.map((r) => ({ r, st: extra.external?.has(r.id) ? ("external" as const) : recordState(doc, r, id) })).sort((a, b) => RANK.indexOf(a.st) - RANK.indexOf(b.st));
  const top = states[0];
  // chyba platí, dokud po ní nevznikl novější soubor
  if (fail && (!recs.length || recs.every((r) => r.at < fail.at)))
    return { ...base, state: "error", note: stateText("error"), detail: tr("Export {0} neprošel: {1}", label, fail.error) + (top ? ` ${tr("Dřívější soubor „{0}“ zůstal beze změny.", top.r.file)}` : ""), fail, ...(top ? { rec: top.r } : {}) };
  if (!top) return { ...base, state: "none", note: stateText("none"), detail: tr("{0} zatím není – klepnutím vytvořit", label) };
  const more = recs.length > 1 ? ` (${recs.length})` : "";
  const detail = top.st === "external" ? tr("Soubor „{0}“ mezitím změnil jiný program. Program ho bez dotazu nepřepíše.", top.r.file) : recordDetail(doc, top.r, top.st);
  return { ...base, state: top.st, note: stateText(top.st) + more, detail, rec: top.r };
}

export const listsText = (n: number): string => (n === 1 ? tr("1 list") : n >= 2 && n <= 4 ? tr("{0} listy", n) : tr("{0} listů", n));

/** členové rodiny ve stálém pořadí */
export function familyMembers(doc: CadDoc, extra: FamilyExtra = {}): Member[] {
  if (doc.kind === "draft") return [{ id: "model", label: tr("Náčrt"), icon: "draft2d", state: "current", note: "2D", detail: tr("2D výkres – kreslí se přímo") }];
  const id = modelId(doc);
  const asm = doc.kind === "assembly";
  const out: Member[] = [{ id: "model", label: tr("Model"), icon: asm ? "asm" : "part", state: "current", note: asm ? tr("sestava") : tr("díl"), detail: tr("Model „{0}“ · revize {1}", doc.name, id.rev) }];
  out.push(fileMember(doc, id, "step", "STEP", ["step"], extra, "model"));
  const sheets = doc.drawings ?? [];
  if (!sheets.length) out.push({ id: "drawing", label: tr("Výkres"), icon: "drawing", state: "none", note: stateText("none"), detail: tr("Výkres zatím není – klepnutím založit"), sheets: { total: 0, issued: 0 } });
  else {
    const issued = sheets.filter((s) => s.issued);
    const od = outdatedSheets(doc, id);
    const behind = sheets.filter((s) => sheetBehind(doc, s));
    const old = issued.filter((s) => !sameModel(s.issued!, id) || behind.includes(s));
    // BD28-16: list počítaný ze starší revize nebo se staršími tolerancemi je neaktuální, dokud ho člověk neaktualizuje
    const lost = extra.lost ?? [];
    const state: MemberState = old.length ? "revision" : lost.length || od.length || behind.length ? "stale" : "current";
    const lists = listsText(sheets.length);
    out.push({
      id: "drawing",
      label: tr("Výkres"),
      icon: "drawing",
      state,
      note: state === "current" && issued.length ? `${lists} · ${tr("rev. {0}", issued[issued.length - 1].issued!.rev)}` : state === "current" ? lists : old.length || !lost.length ? `${lists} · ${stateText(state)}` : tr("kóty bez opory ({0})", lost.length),
      detail:
        `${tr("Výkres")}: ${lists}` +
        (issued.length ? ` · ${tr("vydáno {0}", issued.map((s) => `„${s.name}“ ${tr("rev. {0}", s.issued!.rev)}`).join(", "))}` : "") +
        (old.length ? ` – ${tr("model nebo jeho tolerance se od vydání změnily, vydejte novou revizi")}` : lost.length ? ` – ${tr("kótám zmizela geometrie: {0}. Otevřete výkres a přichyťte je znovu, nebo je smažte.", lost.slice(0, 5).join(", "))}` : od.length ? ` – ${tr("model se změnil, výkres je z jeho starší revize ({0})", od.map((x) => x.sheet.name).join(", "))}` : behind.length ? ` – ${tr("tolerance v modelu a na výkresu se liší ({0})", behind.map((s) => s.name).join(", "))}` : ""),
      sheets: { total: sheets.length, issued: issued.length },
    });
  }
  out.push(fileMember(doc, id, "pdf", "PDF", ["pdf"], extra));
  out.push(fileMember(doc, id, "dxf", (doc.outputs ?? []).some((r) => r.format === "dwg") && !(doc.outputs ?? []).some((r) => r.format === "dxf") ? "DWG" : "DXF", ["dxf", "dwg"], extra));
  const rest = [...new Set(latestRecords(doc).map((r) => r.format))].filter((f) => !["step", "pdf", "dxf", "dwg"].includes(f));
  for (const f of rest) out.push(fileMember(doc, id, `x:${f}`, formatName(f), [f], extra));
  return out;
}

/* ───────────────────────── co přepsat ───────────────────────── */

export type UpdateItem = { rec: ExportRecord; release: Release };
export type UpdatePlan = { /** listy k přepočtu (nevydané) */ sheets: number; /** soubory, které se přepíšou */ files: UpdateItem[]; /** vydané výkresy, které čekají na novou revizi */ blocked: UpdateItem[] };
export function updatePlan(doc: CadDoc): UpdatePlan {
  if (doc.kind === "draft") return { sheets: 0, files: [], blocked: [] };
  const id = modelId(doc);
  const items = latestRecords(doc)
    .filter((r) => exportState(doc, r, id) === "stale")
    .map((rec) => ({ rec, release: releaseOf(doc, rec, id) }));
  return { sheets: outdatedSheets(doc, id).filter((x) => !x.sheet.issued).length, files: items.filter((x) => x.release !== "revision"), blocked: items.filter((x) => x.release === "revision") };
}

/** název souboru nové revize vedle vydané („Deska_vykres.pdf“ → „Deska_vykres_revB.pdf“) – vydaný soubor zůstane */
export function revisionFileName(file: string, rev: string): string {
  const m = /^(.*?)(?:_rev[A-Za-z0-9]+)?(\.[^.]+)$/.exec(file);
  return m ? `${m[1]}_rev${rev}${m[2]}` : `${file}_rev${rev}`;
}

/* ───────────────────────── karty ───────────────────────── */

export type CardTab = {
  id: string;
  kind: "part" | "assembly" | "drawing" | "draft";
  title: string;
  docId: string;
  doc: CadDoc;
  srcTabId?: string;
  /** úprava dílu přímo v sestavě: sestavy, ze kterých se do dílu vstoupilo (první = nejvyšší) */
  stack?: readonly CadDoc[];
};
export type Card = {
  /** id záložky dokumentu */
  id: string;
  title: string;
  kind: "part" | "assembly" | "draft";
  /** zanoření pod sestavou (0 = samostatně) */
  depth: number;
  /** karta sestavy, pod kterou stojí */
  parentId?: string;
  /** otevřené sestavy, ve kterých je díl použitý */
  usedIn: string[];
  /** id záložky výkresu, je-li otevřený */
  drawingTab?: string;
};

const key = (s: string | undefined) => (s ?? "").trim().toLowerCase();
const usedMemo = new WeakMap<CadDoc, { c: CadDoc["components"]; n: number; parts: Set<string>; asms: Set<string> }>();
/** názvy dílů a podsestav přímo v sestavě */
function usedNames(asm: CadDoc) {
  const m = usedMemo.get(asm);
  if (m && m.c === asm.components && m.n === (asm.components?.length ?? 0)) return m;
  const r = { c: asm.components, n: asm.components?.length ?? 0, parts: new Set<string>(), asms: new Set<string>() };
  for (const c of asm.components ?? []) {
    if (c.source.kind === "part") r.parts.add(key(originName(c)));
    else if (c.source.kind === "asm") r.asms.add(key(c.origin?.part ?? c.source.doc.name)).add(key(c.name));
  }
  r.parts.delete("");
  r.asms.delete("");
  usedMemo.set(asm, r);
  return r;
}

/** Karty horní řady: sestava, hned za ní její otevřené podsestavy a díly; ostatní v pořadí otevření. */
export function familyCards(tabs: readonly CardTab[]): Card[] {
  const docs = tabs.filter((t) => t.kind !== "drawing");
  const top = (t: CardTab): CadDoc => t.stack?.[0] ?? t.doc;
  const asms = docs.filter((t) => top(t).kind === "assembly");
  const usedIn = new Map<string, string[]>();
  for (const t of docs) {
    const d = top(t);
    const n = key(d.name);
    usedIn.set(t.id, n && d.kind !== "draft" ? asms.filter((a) => a.id !== t.id && (d.kind === "assembly" ? usedNames(top(a)).asms : usedNames(top(a)).parts).has(n)).map((a) => a.id) : []);
  }
  const out: Card[] = [];
  const done = new Set<string>();
  const add = (t: CardTab, depth: number, parentId?: string) => {
    if (done.has(t.id)) return;
    done.add(t.id);
    const d = top(t);
    out.push({
      id: t.id,
      title: d.name,
      kind: d.kind === "assembly" ? "assembly" : d.kind === "draft" ? "draft" : "part",
      depth,
      ...(parentId ? { parentId } : {}),
      usedIn: usedIn.get(t.id)!,
      ...(tabs.find((x) => x.kind === "drawing" && x.srcTabId === t.id) ? { drawingTab: tabs.find((x) => x.kind === "drawing" && x.srcTabId === t.id)!.id } : {}),
    });
    if (d.kind !== "assembly") return;
    // podsestavy před díly: každá podsestava drží své díly u sebe
    const kids = docs.filter((x) => usedIn.get(x.id)!.includes(t.id));
    for (const x of kids.filter((k) => top(k).kind === "assembly")) add(x, depth + 1, t.id);
    for (const x of kids.filter((k) => top(k).kind !== "assembly")) {
      // díl použitý i v podsestavě otevřené v téže skupině stojí u ní (nejbližší sestava), jinak tady
      add(x, depth + 1, t.id);
    }
  };
  for (const t of docs) if (!usedIn.get(t.id)!.length) add(t, 0);
  for (const t of docs) add(t, 0); // kruh v názvech (sestava ve své podsestavě) – nic se neztratí
  // pořadí skupin podle první otevřené karty skupiny se nemění: kořeny jsou v pořadí otevření
  return out;
}

/** cesta karty: Sestava › Podsestava › Díl (id karet od nejvyšší) */
export function cardPath(cards: readonly Card[], id: string): Card[] {
  const out: Card[] = [];
  for (let c = cards.find((x) => x.id === id); c && !out.includes(c); c = cards.find((x) => x.id === c!.parentId)) out.unshift(c);
  return out;
}
/** kořen skupiny karty (nejvyšší sestava) */
export const cardRoot = (cards: readonly Card[], id: string): string => cardPath(cards, id)[0]?.id ?? id;

/** další / předchozí v kruhu */
export const stepIn = <T,>(list: readonly T[], at: number, dir: 1 | -1): T | undefined => (list.length ? list[(((at + dir) % list.length) + list.length) % list.length] : undefined);
