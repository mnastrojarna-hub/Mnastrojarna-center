/**
 * Vlna 26 (stopa menu, AU26-03): JEDEN PRAVDIVÝ VERDIKT LISTU.
 *
 * Zamítnutý příkaz výkresu (✗ – razítko, tolerance, kóta …) list nezmění, takže brána výstupu ho viděla jako list bez vady
 * a napsala „HOTOVO pro výrobu – audit bez ✗“ vedle ✗ téhož běhu na témže listu: údaj, který zadavatel chtěl, na výkresu
 * chybí. Tady se zamítnuté změny listu evidují po celý běh a jdou do otevřených bodů VŠECH cest k souboru výkresu
 * (`výkres export`, `výkres ověřit výstup`, `předat`, soubory konce běhu `--formats`, HTTP, MCP, konzole aplikace).
 * Bod zmizí, jakmile tutéž věc zapíše pozdější příkaz běhu. Příkazy, které list jen čtou (stav, kontrola, export), se
 * nepočítají – jejich nález list nemění a hlásí ho sám list.
 *
 * AU28-24: bod patří jen dokumentu, ve kterém vznikl. Zakázka má víc dokumentů (díly, sestavy) pod jedním číslem, proto je klíčem
 * název dokumentu (přejmenování v běhu ho přenese) a u nepřečteného řádku dokument, do kterého řádek psal.
 *
 * Dokument se zakázkou nese body dál (`CadJob.refused`, zápis na konci běhu i u zastaveného přísného běhu): nový běh jen
 * s `předat` by jinak z téhož listu udělal HOTOVO. Bod zruší oprava téže věci, `předat odblokovat` (zapíše se do deníku),
 * nebo nová zakázka.
 */
import { parseAgentText, type AgentOp } from "../agent";
import { docAt } from "../w28behy/file-state";
import type { DrawingCmd } from "../agent-drawing";
import type { CadDoc } from "../types";
import { jobOf, type CadJob } from "../job";
import { tr } from "../i18n";

type Refused = { keys: string[]; line: number; doc: string; sheet: string | null; cmd: string; why: string };
type Run = { report: object; list: Refused[]; /** aktivní dokument po jednotlivých řádcích běhu (AU28-24) */ at: { line: number; doc: string }[]; /** poslední úspěšný příkaz výkresu podle slova za „výkres“ */ okWords: Map<string, number>; src?: readonly string[]; /** zakázky, jejichž dřívější body už běh převzal */ seeded: Set<string>; /** řádek `předat odblokovat` – dřívější nečitelné řádky neplatí */ withdrawnAt?: number };
const RUNS = new WeakMap<object, Run>();

const READ_ONLY = new Set<DrawingCmd["k"]>(["status", "export", "tolcheck", "dimcheck", "close"]);

/** co příkaz na listu zapisuje (klíče); null = list nemění */
export function sheetWriteKeys(op: AgentOp): string[] | null {
  if (op.k === "meta") {
    const p = (op as unknown as { patch?: Record<string, unknown> }).patch;
    return p && "materialName" in p ? ["title:material"] : null;
  }
  if (op.k !== "drawingCmd") return null;
  const c = op.cmd;
  if (READ_ONLY.has(c.k)) return null;
  if (c.k === "title") {
    const f = Object.keys(c.fields);
    return f.length ? f.map((x) => `title:${x}`) : null; // prázdné = výpis razítka
  }
  if (c.k === "meta") return [`title:${c.field}`];
  if (c.k === "tol") return [`tol:${c.target}`];
  if (c.k === "sheet" || c.k === "drawings") return c.op === "list" ? null : [`${c.k}:${c.op}`];
  if (c.k === "mark") return [`mark:${(c.mark as { type?: string }).type ?? ""}`];
  if (c.k === "rev") return [`rev:${c.rev}`];
  return [c.k];
}

function runOfReport(ws: object, report: object): Run {
  let r = RUNS.get(ws);
  if (!r || r.report !== report) RUNS.set(ws, (r = { report, list: [], at: [], okWords: new Map(), seeded: new Set() }));
  return r;
}

type DocRef = { name: string; job?: unknown; drawings?: CadDoc["drawings"] };
/** klíč dokumentu: název bez ohledu na velikost písmen (číslo zakázky je společné všem jejím dokumentům) */
const keyOf = (d: DocRef): string => d.name.trim().toLowerCase();
const ofDoc = (x: Refused, d: DocRef): boolean => x.doc === keyOf(d);
const seedKey = (id: string, d: DocRef): string => `${id}|${keyOf(d)}`;
const savedOf = (d: DocRef): Refused[] => {
  const r = jobOf(d)?.refused;
  return Array.isArray(r) ? r.filter((x) => Array.isArray(x?.keys) && typeof x.cmd === "string" && (!x.doc || x.doc === keyOf(d) || (!!x.sheet && !!d.drawings?.some((s) => s.id === x.sheet)))).map((x) => ({ ...x, keys: [...x.keys], doc: keyOf(d) })) : [];
};
/** body dřívějších běhů zakázky převezme běh jednou – dál platí jen jeho seznam */
function seed(run: Run, d: DocRef): void {
  const id = jobOf(d)?.id;
  if (!id || run.seeded.has(seedKey(id, d))) return;
  run.seeded.add(seedKey(id, d));
  run.list.unshift(...savedOf(d));
}

/** nový běh (jiný report) začíná bez bodů minulého běhu */
export function beginSheetRun(ws: object | undefined, report: object): void {
  if (ws) runOfReport(ws, report);
}

const DRAW_WORD = /^\s*(?:výkres|vykres|drawing|zeichnung)\s+(\S+)/i;
const word = (src: string | undefined): string | null => DRAW_WORD.exec(src ?? "")?.[1].toLowerCase().slice(0, 5) ?? null;

export type OpOutcome = { ws: object; report: object & { entries: readonly { level: string; code?: string; text: string; line: number | null }[] }; line: number; srcLines?: readonly string[]; doc: Pick<CadDoc, "name" | "drawings" | "job" | "kind">; sheet: string | null; error?: unknown };

/** zapíše výsledek operace (volá runEngineOp): ✗ = zamítnutá změna listu, úspěch = tatáž věc je zapsaná */
export function noteSheetOp(op: AgentOp, o: OpOutcome): void {
  const run = runOfReport(o.ws, o.report);
  if (o.srcLines) run.src = o.srcLines;
  const key = keyOf(o.doc);
  const was = run.at.at(-1)?.doc;
  if (o.error === undefined && was && was !== key && op.k === "meta" && (op as unknown as { patch?: { name?: string } }).patch?.name) {
    // přejmenování aktivního dokumentu: jeho body jdou s ním
    for (const x of run.list) if (x.doc === was) x.doc = key;
    for (const x of run.at) if (x.doc === was) x.doc = key;
    for (const [k, v] of [...run.okWords]) if (k.startsWith(`${was}|`)) run.okWords.set(`${key}|${k.slice(was.length + 1)}`, v);
    const id = jobOf(o.doc)?.id;
    if (id) run.seeded.add(seedKey(id, o.doc));
  }
  run.at.push({ line: o.line, doc: key });
  seed(run, o.doc);
  // list sestavy kóty dílů nedoplňuje: `výkres dokótovat` tu nemá co zapsat, zadání splní náhradní `výkres kontrola kót`
  if (o.error === undefined && o.doc.kind === "assembly" && op.k === "drawingCmd" && op.cmd.k === "dimcheck") run.list = run.list.filter((x) => !(ofDoc(x, o.doc) && x.keys.every((k) => k === "dimfill")));
  const keys = sheetWriteKeys(op);
  if (!keys) return;
  const src = (o.srcLines?.[o.line - 1] ?? "").trim();
  // ✗ bez výjimky: jen zamítnutí s vlastním kódem na řádku; vyhodnocení listu (řez mimo těleso …) nese list sám
  if (o.error === undefined) {
    const w = word(src);
    const done = new Set(w ? [...keys, `word:${w}`] : keys);
    run.list = run.list.map((x) => (ofDoc(x, o.doc) ? { ...x, keys: x.keys.filter((k) => !done.has(k)) } : x)).filter((x) => x.keys.length);
    if (w) run.okWords.set(`${key}|${w}`, o.line);
    return;
  }
  // materiál se do razítka tiskne jen u dokumentu s výkresem
  if (op.k === "meta" && !o.doc.drawings?.length) return;
  const why = o.error instanceof Error ? o.error.message : String(o.error);
  run.list.push({ keys, line: o.line, doc: keyOf(o.doc), sheet: o.sheet, cmd: src.slice(0, 80) || `L${o.line}`, why: why.slice(0, 160) });
}

/**
 * Otevřené body listů dokumentu `d` ze zamítnutých změn běhu (`ids` = exportované listy, prázdné = všechny): zamítnuté
 * příkazy a řádky `výkres …`, kterým zápis nerozuměl (✗ parse.error).
 */
export function refusedSheetPoints(ws: object, d: Pick<CadDoc, "name" | "drawings" | "job">, ids: readonly string[] = []): string[] {
  const run = RUNS.get(ws);
  if (run) seed(run, d);
  const text = (line: number, cmd: string, why: string) => tr("zamítnutá změna výkresu není na listu (řádek {0}: {1}) – {2}; oprav ji a zadej znovu", line, `„${cmd}“`, why);
  const out = (run ? run.list : savedOf(d))
    .filter((x) => ofDoc(x, d) && (!ids.length || x.sheet === null || ids.includes(x.sheet) || !d.drawings?.some((s) => s.id === x.sheet)))
    .map((x) => text(x.line, x.cmd, x.why));
  if (run) out.push(...unread(run, d).map((x) => text(x.line, x.cmd, x.why)));
  return [...new Set(out)];
}

/** řádky `výkres …` běhu psané do dokumentu `d`, kterým zápis nerozuměl a žádný pozdější příkaz téhož slova je nenahradil */
function unread(run: Run, d: DocRef): Omit<Refused, "doc">[] {
  const out: Omit<Refused, "doc">[] = [];
  for (const e of (run.report as OpOutcome["report"]).entries) {
    if (e.level !== "error" || !e.code?.startsWith("parse.") || e.line === null || e.line < (run.withdrawnAt ?? 0)) continue;
    const last = run.at.filter((x) => x.line < e.line!).at(-1);
    // řádek teprve přijde (✗ zápisu je známé předem): mezi tím může běh přejít na jiný dokument – rozhodne text skriptu
    const ahead = last && run.at.at(-1) === last ? parseAgentText((run.src ?? []).map((l, i) => (i >= last.line && i < e.line! - 1 ? l : "")).join("\n")).ops : [];
    const moved = ahead.some((o) => o.k === "new" || o.k === "asm" || o.k === "open" || o.k === "doc");
    const doc = moved ? docAt(ahead, e.line)?.trim().toLowerCase() : last?.doc; // neznámý dokument = bod platí všem
    if (doc && doc !== keyOf(d)) continue; // řádek před prvním příkazem nejde přiřadit – zůstane otevřený všem
    const src = run.src?.[e.line - 1]?.trim();
    const w = word(src);
    if (w && !((run.okWords.get(`${keyOf(d)}|${w}`) ?? 0) > e.line)) out.push({ keys: [`word:${w}`], line: e.line, sheet: null, cmd: src!.slice(0, 80), why: e.text.slice(0, 160) });
  }
  return out;
}

/** `předat odblokovat`: agent od zamítnutých změn výslovně ustoupil – vrátí jejich příkazy (do protokolu), body zmizí */
export function withdrawRefused(ws: object, d: DocRef, line: number): string[] {
  const run = RUNS.get(ws);
  if (!run) return [];
  seed(run, d);
  const gone = [...run.list.filter((x) => ofDoc(x, d)), ...unread(run, d).filter((x) => x.line < line)].map((x) => x.cmd);
  run.list = run.list.filter((x) => !ofDoc(x, d));
  run.withdrawnAt = line;
  return [...new Set(gone)];
}

const SAVED_MAX = 20;
/** konec běhu: nevyřešené body do zakázek dokumentů (na místě, jako deník – bez kroku historie); `present` = aktivní dokument */
export function saveRefused(ws: object, report: object, docs: readonly (DocRef | null | undefined)[], present: DocRef, srcLines: readonly string[]): void {
  const run = runOfReport(ws, report);
  run.src ??= srcLines;
  const byJob = new Map<CadJob, NonNullable<CadJob["refused"]>>(); // dokumenty zakázky mohou sdílet jeden záznam zakázky
  for (const d of new Set([...docs, present])) {
    const job: CadJob | null = jobOf(d);
    if (!d || !job || (job.ended && !job.refused)) continue;
    seed(run, d);
    const left = [...run.list.filter((x) => ofDoc(x, d)), ...(run.at.length || d === present ? unread(run, d) : [])].slice(-SAVED_MAX);
    byJob.set(job, [...(byJob.get(job) ?? []), ...left.map(({ keys, line, sheet, cmd, why }) => ({ keys, line, sheet, cmd, why, doc: keyOf(d) }))]);
  }
  for (const [job, list] of byJob) {
    const left = [...new Map(list.map((x) => [JSON.stringify(x), x])).values()];
    if (left.length) job.refused = left;
    else delete job.refused;
  }
}
