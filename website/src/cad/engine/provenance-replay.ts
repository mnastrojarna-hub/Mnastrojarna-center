/**
 * Přehrání deníku zakázky v čisté relaci (vlna 25, kap. 4a.3 plánu – A10). Deník (`CadDoc.job.journal`) je skript nativních
 * příkazů; tady se spustí znovu v novém paměťovém prostoru (`MemoryWorkspace`) se stejným jádrem, bez vstupních souborů
 * hostitele a bez aplikace, a výsledek se porovná s originálem:
 *
 *  - díl: objem, povrch, obálka, počet ploch / hran / těles (cad/provenance.ts `geoPrint`, otisk `geoFingerprint`);
 *  - list výkresu (díl s výkresem, 2D výkres): kóty listu (texty vrstvy kót s polohou – `dimsFingerprint`);
 *  - soubor výstupu (`zakázka ověřit "výstup" "deník"`, CLI `mcad overit`): STEP se načte a změří, PDF / DXF se přečte zpět
 *    a porovná s listy přehraného modelu (R19 – drawing-outgate.ts `verifyFile`), .mcad se postaví; štítek ve výstupu
 *    (hlavička STEP, razítko listu, komentář DXF) musí patřit témuž deníku.
 *
 * Výsledek přehrání drží jen tato relace (`rememberProof`); štítek výstupu se z něj počítá v `originFor`.
 */
import { ownExt } from "../w28jmeno/old-name";
import { draftOutputDiff } from "../w26vyroba/draft-origin";
import { fileOriginOf, OLD_ORIGIN_PROP, ORIGIN_PROP } from "../w26vyroba/origin-file";
import { tr } from "../i18n";
import { jobOf, journalOf, type CadJob } from "../job";
import { lineOwn, nestedJournalImports, verdictCode, dimsFingerprint, docImports, dxfOriginOf, geoDiff, geoFingerprint, geoPrint, journalFingerprint, originOf, parseJournalText, parseOriginMachine, outputOriginKey, outputOriginOf, parseSheetStamp, proofFor, rememberOutputOrigin, rememberProof, replayScript, runsFingerprint, pdfOriginOf, stepOriginOf, truncateRuns, type GeoPrint, type Origin, type OwnDoc, type Proof, type ReplayRun, type StampInfo } from "../provenance";
import type { JobLogEntry } from "../job";
import type { CadDoc } from "../types";
import { memoryFileSink, memoryFileSource, MissingInputError, type EngineHost } from "./host";
import { parseGenesis } from "../job-genesis";
import { MemoryWorkspace } from "./memory-workspace";
import { modelRev } from "./result-key";
import { asmSumDiff, asmTreeDiff, embeddedDocs, matchOwn } from "./asm-proof";
import { alignedKernel } from "../w25step19/replay-reuse";
import type { Workspace } from "./workspace";
import { noteBug, quiet } from "../w28hlaseni/quiet";
import { sliceJournal } from "../w28behy/replay-slice";

/** nejvíc řádků deníku, které se přehrají automaticky před exportem (větší deník = jen příkazem `zakázka ověřit`) */
export const AUTO_REPLAY_MAX_LINES = 400;

const isPart = (d: CadDoc) => (d.kind ?? "part") === "part";
const hasSheets = (d: CadDoc) => d.kind === "draft" || !!d.drawings?.length;

/** otisk geometrie dílu z jádra; null = díl bez tělesa / jiný dokument */
export async function geoOf(kernel: EngineHost["kernel"], d: CadDoc): Promise<GeoPrint | null> {
  if (!isPart(d) || !d.features.length) return null;
  const res = await kernel.build(d);
  const m = res?.metrics;
  if (!m || m.solids === 0) return null;
  return geoPrint({ volume: m.volume, area: m.area, bbox: m.bbox as unknown as number[][], faces: m.faces, edges: m.edges, solids: m.solids ?? 1 });
}

/** otisk kót listů dokumentu (všechny listy jako `výkres export … dokument`); null = dokument nemá list */
export async function dimsOf(host: EngineHost, ws: Workspace, d: CadDoc): Promise<{ fp: string; n: number; list: string[] } | null> {
  if (!hasSheets(d)) return null;
  const { drawingGateSheets } = await import("./files");
  const g = await drawingGateSheets({ kernel: host.kernel, ws, ...(host.fonts ? { fonts: host.fonts } : {}) }, d, "doc");
  return dimsFingerprint(g.sheets.flatMap((s) => s.out.texts));
}

/** vlastní dokumenty pro přehrání: `files` = co otevřou řádky `otevřít "….mcad"` v pořadí (null = řádek se vynechá, dokument vytvořil týž deník), `pre` = otevřené před během (`--open`) */
export type OwnSupply = { files: (CadDoc | null)[]; pre: CadDoc[]; reasons: string[]; /** otevřené dokumenty bez vlastního deníku – vysvětlení, proč je přehrání nenajde */ bare: string[] };
/** soubory se podávají v pořadí řádků – tentýž název může v deníku znamenat pokaždé jiný stav */
function ownSource(own: OwnSupply): EngineHost["inputs"] {
  const queue = own.files.filter((d): d is CadDoc => !!d);
  let at = 0;
  return {
    list: () => [],
    async read(name) {
      const d = OWN_FILE.test(name) ? queue[at++] : undefined;
      if (!d) throw new MissingInputError(name, []);
      return { name, data: new TextEncoder().encode(JSON.stringify(d)) };
    },
  };
}
const OWN_FILE = /\.(mn?cad|json)$/i;

/** je deník `a` začátkem deníku `b`? (dokument vznikl touž historií, přehrání ho vytvoří samo) */
const prefixOf = (a: readonly ReplayRun[], b: readonly ReplayRun[]): boolean => {
  const [x, y] = [a, b].map((rs) => rs.flatMap((r) => r.lines));
  return x.length > 0 && x.length <= y.length && x.every((l, i) => l === y[i]);
};

/**
 * Vlastní dokumenty deníku (vlna 27, MG27-03): ke každému řádku `otevřít "….mcad"` najde dokument vložený v sestavě (jinak
 * soubor ze vstupů hostitele) a DOLOŽÍ ho přehráním jeho vlastního deníku. Co se doložit nedá, jde do `reasons` = NEOVĚŘENO.
 * `history` = celý deník (přehrává se jen `runs`): dokument vzniklý touž historií se nedokládá zvlášť.
 */
async function supplyOwn(host: EngineHost, ws: Workspace, doc: CadDoc | null, jobId: string, runs: readonly ReplayRun[], recs: readonly OwnDoc[], trail: readonly string[], history: readonly ReplayRun[], brief: boolean): Promise<OwnSupply> {
  const out: OwnSupply = { files: [], pre: [], reasons: [], bare: [] };
  const embedded = doc ? embeddedDocs(doc) : [];
  const opened = runs.flatMap((r) => r.lines.flatMap(lineOwn)).map((file, i): OwnDoc => (recs[i]?.file === file ? recs[i] : { file }));
  const used = new Set<CadDoc>();
  const prove = async (e: CadDoc, label: string): Promise<boolean> => {
    const job = jobOf(e);
    if (!job) return out.reasons.push(tr("vložený dokument „{0}“ nemá deník – jeho původ nejde doložit", label)), false;
    const fp = journalFingerprint(job);
    const key = `${job.id}|${fp}|${modelRev(e)}`;
    if (trail.includes(key)) return out.reasons.push(tr("vložený dokument „{0}“ se odkazuje sám na sebe", label)), false;
    const p = proofFor(job.id, fp, modelRev(e)) ?? (await proveDoc(host, ws, e, [...trail, key], brief));
    if (!p.ok) out.reasons.push(tr("vložený dokument „{0}“ není ověřený: {1}", label, p.reasons.slice(0, 2).join("; ")));
    return p.ok;
  };
  for (const own of opened) {
    let e = matchOwn(own, embedded);
    if (!e) {
      const { readDocument } = await import("./open-file");
      e = await readDocument(host, own.file).then((r) => r.doc).catch((bug0) => quiet(bug0, "provenance-replay.supplyOwn", null));
    }
    if (!e) {
      out.reasons.push(tr("soubor „{0}“ z deníku není v sestavě ani po ruce – jeho původ nejde doložit", own.file));
      out.files.push(null);
      continue;
    }
    used.add(e);
    const ej = jobOf(e);
    if (ej && ej.id === jobId && prefixOf(replayScript(ej.journal).runs, history)) {
      out.files.push(null);
      out.bare.push(e.name);
    }
    else out.files.push((await prove(e, e.name)) ? e : null);
  }
  // dokumenty otevřené mimo deník (CLI --open, tlačítko Otevřít) a vložené řádkem `vložit "název"`
  const text = runs.map((r) => r.lines.join("\n")).join("\n");
  for (const c of doc?.components ?? []) {
    if (c.source.kind === "file" || used.has(c.source.doc)) continue;
    const e = c.source.doc;
    const ej = jobOf(e);
    if (used.has(e) || out.pre.some((x) => x.name === e.name && modelRev(x) === modelRev(e))) continue;
    if (!ej || ej.id === jobId || !text.includes(`"${e.name}"`)) continue;
    if (opened.some((o) => matchOwn(o, [e]))) continue;
    if (await prove(e, e.name)) out.pre.push(e);
  }
  return out;
}

/** hostitel přehrání: jádro a písma originálu, žádné vstupní soubory, žádná aplikace, sdílení ani zápis souborů ven */
const replayHost = (host: EngineHost, own?: OwnSupply): EngineHost => ({ kernel: host.kernel, files: memoryFileSink(), inputs: own ? ownSource(own) : memoryFileSource({}), ...(host.fonts ? { fonts: host.fonts } : {}), ...(host.textFont ? { textFont: host.textFont } : {}), ...(host.now ? { now: host.now } : {}) });

/** dokument přehrání odpovídající originálu: stejný název a druh (poslední záložka), jinak aktivní */
function replayDocFor(ws: MemoryWorkspace, name: string, kind: CadDoc["kind"]): CadDoc | null {
  const k = kind ?? "part";
  const tabs = ws.tabs();
  for (let i = tabs.length - 1; i >= 0; i--) {
    const d = ws.docOf(tabs[i].id);
    if (d && d.name.toLowerCase() === name.toLowerCase() && (d.kind ?? "part") === k) return d;
  }
  return null;
}

export type ReplayOutcome = { ws: MemoryWorkspace; doc: CadDoc | null; errors: string[]; lines: number; runs: number };

/** řádky `otevřít` dokumentu, který vytvořil týž deník: jen přepnutí na jeho záložku */
function withoutKnown(runs: readonly ReplayRun[], own: OwnSupply): ReplayRun[] {
  let i = 0;
  return runs.map((r) => ({ at: r.at, lines: r.lines.filter((l) => (lineOwn(l).length ? own.files[i++] !== null : true)) })).filter((r) => r.lines.length);
}

/** přehraje běhy deníku v čisté relaci; `name` / `kind` = dokument, který se má porovnat */
export async function replayRuns(host: EngineHost, runs0: readonly ReplayRun[], name: string, kind: CadDoc["kind"], align?: CadDoc, own?: OwnSupply): Promise<ReplayOutcome> {
  let runs = own ? withoutKnown(runs0, own) : [...runs0];
  const { runScript } = await import("./run");
  const ws = new MemoryWorkspace();
  // N19-21: id prvků přehrání sladěná s modelem → mezipaměť stavby díl podruhé nestaví (w25step19/replay-reuse.ts)
  const h0 = replayHost(host, own);
  const h = align ? { ...h0, kernel: alignedKernel(h0.kernel, align) } : h0;
  const errors: string[] = [];
  let lines = 0;
  // počátek deníku (cad/job-genesis.ts): prázdný dokument téhož názvu přímo – `nový díl "Nový díl"` by v čisté relaci
  // dostal číslovaný název („Nový díl 2“), výchozí název se příkazem znovu použít nedá
  const g = runs[0]?.lines[0] !== undefined ? parseGenesis(runs[0].lines[0]) : null;
  if (g) {
    const { newPartDoc } = await import("../settings");
    const { emptyAssembly } = await import("../assembly");
    await ws.openInTab(g.kind === "assembly" ? emptyAssembly(g.name) : newPartDoc(g.name), { origin: "new" });
    lines++;
    runs = [{ ...runs[0], lines: runs[0].lines.slice(1) }, ...runs.slice(1)].filter((r) => r.lines.length);
  }
  if (own?.pre.length) {
    const back = ws.tabs().find((t) => t.active)?.id;
    for (const d of own.pre) await ws.openInTab(d, { reuseEmpty: false, origin: "open" });
    if (back) await ws.activate(back);
  }
  // vlna 25 kolo 6: přehrání nevidí stav procesu (poslední odkaz běhu pro `výkres qr`) – v novém procesu by chyběl
  const { sandboxReplayGlobals } = await import("../w25replay/replay-sandbox");
  const restore = sandboxReplayGlobals();
  try {
    for (const r of runs) {
      lines += r.lines.length;
      const rep = await runScript(ws, r.lines.join("\n"), h, {});
      for (const e of rep.entries) if (e.level === "error" && !verdictCode(e.code)) errors.push(`${e.line === null ? "L-" : `L${e.line}`} ${e.code ?? ""} ${e.text}`.trim());
    }
  } finally {
    restore();
    host.ui?.restoreKernel?.();
  }
  return { ws, doc: replayDocFor(ws, name, kind), errors, lines, runs: runs0.length };
}

/**
 * Přehrání deníku zakázky dokumentu a porovnání s dokumentem. Výsledek si relace zapamatuje (`rememberProof`) – štítek
 * výstupů ho pak čte (`originFor`). `brief` (automaticky před exportem, AU28-10): u dílu se nejdřív přehraje jen jeho vlastní
 * historie bez ostatních dílů zakázky; když výsledek nesedí, celý deník.
 */
export async function proveDoc(host: EngineHost, ws: Workspace, doc: CadDoc, trail: readonly string[] = [], brief = false): Promise<Proof> {
  const job = journalOf(doc) as CadJob;
  const journal = journalFingerprint(job);
  const rev = modelRev(doc);
  const full = replayScript(job.journal);
  const slice = brief && isPart(doc) ? sliceJournal(full.runs, full.own, doc.name) : null;
  const base: string[] = [];
  if (job.dropped) base.push(tr("deník je neúplný – {0} nejstarších řádků vypuštěno nad limit", job.dropped));
  const foreign = [...new Set([...full.imports, ...docImports(doc), ...nestedJournalImports(doc)])];
  if (foreign.length) base.push(tr("model obsahuje import: {0}", foreign.join(", ")));
  const geo = await geoOf(host.kernel, doc);
  const dims = doc.kind === "draft" ? null : await dimsOf(host, ws, doc).catch((bug0) => quiet(bug0, "provenance-replay.dims", null));
  const attempt = async (s: Pick<typeof full, "runs" | "own" | "lines">) => {
    const reasons = [...base];
    const own = await supplyOwn(host, ws, doc, job.id, s.runs, s.own, trail.length ? trail : [`${job.id}|${journal}|${rev}`], full.runs, brief);
    reasons.push(...own.reasons);
    let replayGeo: GeoPrint | null = null;
    let replayDims: { fp: string } | null = null;
    // nedoložený vložený dokument nebo cizí soubor: výsledek je jasný, přehrání velké sestavy se neplýtvá
    const hopeless = own.reasons.length > 0 || (foreign.length > 0 && doc.kind === "assembly");
    const rp: ReplayOutcome = hopeless ? { ws: new MemoryWorkspace(), doc: null, errors: [], lines: s.lines, runs: s.runs.length } : await replayRuns(host, s.runs, doc.name, doc.kind, doc, own);
    if (hopeless) void 0;
    else if (rp.errors.length) reasons.push(tr("přehrání deníku hlásí ✗: {0}", rp.errors.slice(0, 3).join("; ")), ...bareHint(own, rp));
    if (hopeless) void 0;
    else if (!rp.doc) reasons.push(tr("přehrání deníku nevytvořilo dokument „{0}“ – část modelu vznikla mimo deník (GUI, soubor, jiný dokument)", doc.name));
    else {
      replayGeo = await geoOf(alignedKernel(host.kernel, doc), rp.doc);
      // historie mimo deník (obsah dokumentu před začátkem zakázky, GUI bez deníku) – i když nemá těleso (skica, pomocná rovina)
      if (doc.features.length !== rp.doc.features.length) reasons.push(tr("přehrání: prvků ve stromu {0} × {1} – část historie vznikla mimo deník zakázky", doc.features.length, rp.doc.features.length));
      if (geo || replayGeo) {
        if (!geo || !replayGeo) reasons.push(tr("přehrání: těleso {0} × {1}", geo ? tr("je") : tr("není"), replayGeo ? tr("je") : tr("není")));
        else {
          const d = geoDiff(geo, replayGeo);
          if (d.length) reasons.push(tr("geometrie přehrání se liší: {0}", d.join(", ")));
        }
      }
      // sestava (vlna 27, MG27-03): každý díl a jeho poloha, ne jen počet prvků
      if (doc.kind === "assembly") {
        const d = await asmTreeDiff(host.kernel, doc, rp.doc);
        if (d.length) reasons.push(tr("sestava se liší od přehrání deníku: {0}", d.join(", ")));
      }
      // samostatný 2D výkres (vlna 26, N19-20) nemá listy modelu – porovná se celý obsah výkresu, ne kóty listů
      if (doc.kind === "draft") {
        if (modelRev(doc) !== modelRev(rp.doc)) reasons.push(tr("přehrání: 2D výkres se liší od dokumentu – část vznikla mimo deník zakázky"));
      } else if (hasSheets(doc) || hasSheets(rp.doc)) {
        replayDims = await dimsOf({ ...host, kernel: alignedKernel(host.kernel, doc) }, rp.ws, rp.doc).catch((bug0) => quiet(bug0, "provenance-replay.proveDoc", null));
        if ((dims?.fp ?? "-") !== (replayDims?.fp ?? "-")) reasons.push(tr("kóty výkresu přehrání se liší ({0} × {1} kót)", dims?.n ?? 0, (replayDims as { n?: number } | null)?.n ?? 0));
      }
    }
    return { reasons, replayGeo, replayDims: replayDims as { fp: string } | null, rp };
  };
  let got = slice ? await attempt(slice) : null;
  if (!got || got.reasons.length > base.length) got = await attempt(full);
  const { reasons, replayGeo, replayDims, rp } = got;
  const proof: Proof = {
    ok: !reasons.length,
    job: job.id,
    journal,
    rev,
    geo: geo ? geoFingerprint(geo) : null,
    replayGeo: replayGeo ? geoFingerprint(replayGeo) : null,
    dims: dims?.fp ?? null,
    replayDims: replayDims?.fp ?? null,
    lines: rp.lines,
    runs: rp.runs,
    reasons,
    at: new Date(host.now ? host.now() : Date.now()).toISOString(),
  };
  rememberProof(proof);
  return proof;
}

/** otevřený soubor bez vlastního deníku převzal zakázku běhu, přehrání ho ale nevytvoří – řekni to srozumitelně */
const bareHint = (own: OwnSupply, rp: ReplayOutcome): string[] => {
  const have = new Set(rp.ws.tabs().map((t) => t.title));
  return own.bare.filter((n) => !have.has(n)).map((n) => tr("vložený dokument „{0}“ nemá deník – jeho původ nejde doložit", n));
};

/** štítek původu dokumentu po přehrání této relace (bez přehrání) */
export const originFor = (doc: CadDoc | null | undefined): Origin => originOf(doc, doc ? modelRev(doc) : null);

/** štítky výstupů z `ensureProof` (zakázka + revize modelu → štítek včetně řádků běhu, které ještě nejsou v deníku) – cad/provenance.ts */
const exportKey = (doc: CadDoc) => outputOriginKey(jobOf(doc)?.id, modelRev(doc));

/**
 * Štítek pro zápis výstupu dokumentu (STEP, PDF, DXF, sdílení): ten, který před exportem připravil `ensureProof` (zná i řádky
 * právě běžícího skriptu), jinak štítek z dokumentu. Dokument bez zakázky a bez importu štítek nedostane (null) – výstup bez
 * štítku NATIVNÍ se nepřijímá, starší výstupy tak zůstávají bajtově stejné. Deník, který si vede CLI samo (KT28-20), štítek
 * přidá, až když se přehráním ověří.
 */
export function exportOriginFor(doc: CadDoc | null | undefined): Origin | null {
  if (!doc) return null;
  const o = outputOriginOf(exportKey(doc)) ?? originFor(doc);
  return jobOf(doc) || docImports(doc).length || o.kind === "native" ? o : null;
}

/** dokument se zakázkou doplněnou o řádky právě běžícího skriptu (deník se zapisuje až na konci běhu) */
export function withPending(doc: CadDoc, pending: readonly JobLogEntry[]): CadDoc {
  const job = jobOf(doc);
  return job && pending.length ? { ...doc, job: { ...job, journal: [...job.journal, ...pending] } } : doc;
}

/** řádky deníků vložených dokumentů jiných zakázek, které by se musely přehrát také (každá zakázka jednou – nejdelší deník) */
function nestedLines(doc: CadDoc, jobId: string): number {
  if (doc.kind !== "assembly") return 0;
  const by = new Map<string, number>();
  for (const e of embeddedDocs(doc)) {
    const j = jobOf(e);
    if (!j || j.id === jobId || proofFor(j.id, journalFingerprint(j), modelRev(e))) continue;
    by.set(j.id, Math.max(by.get(j.id) ?? 0, j.journal.length));
  }
  return [...by.values()].reduce((s, n) => s + n, 0);
}

/**
 * Před exportem / sdílením: dokument se zakázkou, bez importu a bez přehrání pro nynější revizi se přehraje sám (deník do
 * AUTO_REPLAY_MAX_LINES řádků), aby výstup nesl štítek podle skutečnosti. `pending` = řádky běžícího skriptu před tímto
 * příkazem. Vrací štítek (a zapamatuje ho pro zápis výstupu – `exportOriginFor`).
 */
export async function ensureProof(host: EngineHost, ws: Workspace, doc0: CadDoc, pending: readonly JobLogEntry[] = []): Promise<Origin> {
  const doc = withPending(doc0, pending);
  let o = originFor(doc);
  const job = jobOf(doc);
  if (o.kind === "undetermined" && job && !job.dropped && o.lines + nestedLines(doc, job.id) <= AUTO_REPLAY_MAX_LINES && !proofFor(job.id, o.journal ?? "", o.rev ?? "")) {
    await proveDoc(host, ws, doc, [], true);
    o = originFor(doc);
  }
  if (job || o.imports.length) rememberOutputOrigin(exportKey(doc0), o);
  return o;
}

/** řádky deníku běžícího skriptu před řádkem `line` (jako `journalRows` na konci běhu) */
export async function pendingRows(srcLines: readonly string[], line: number, entries: readonly import("./protocol-types").Entry[]): Promise<JobLogEntry[]> {
  const { parseAgentText } = await import("../agent");
  const { journalRows, jobStartLine } = await import("./job-run");
  const ops = parseAgentText(srcLines.join("\n")).ops.filter((o) => o.line < line);
  const start = jobStartLine(ops);
  const rows = journalRows(ops, entries, srcLines, "pending", null);
  return start === null ? rows : rows.filter((r) => r.line !== null && r.line >= start);
}

/** háček příkazů výstupu (ops/out.ts): štítek pro dokument běhu včetně řádků skriptu před tímto příkazem */
export async function ensureForOutput(ctx: import("./ops/util").OpCtx): Promise<void> {
  const { runOf } = await import("./run-doc");
  const doc = runOf(ctx).doc;
  if (!jobOf(doc) && !docImports(doc).length) return;
  await ensureProof(ctx.host, ctx.ws, doc, await pendingOf(ctx));
}

/** řádky běžícího skriptu před příkazem `ctx.line` (deník se zapíše až na konci běhu) */
export async function pendingOf(ctx: import("./ops/util").OpCtx): Promise<JobLogEntry[]> {
  const { runOf } = await import("./run-doc");
  return pendingRows(runOf(ctx).srcLines ?? [], ctx.line, ctx.report.entries);
}

/* ───────────────────────── ověření souboru výstupu ───────────────────────── */

export type FileVerdict = {
  /** kolo 10 (msg2): název ověřeného dílu (přehraný deník, jinak dokument výstupu) – výpis `= … value "<díl>"`, ne prázdná záložka relace */
  doc?: string;
  kind: "native" | "imported" | "undetermined";
  /** výstup nesouhlasí s deníkem (jiná geometrie / kóty / štítek z jiného deníku, upravený soubor) */
  mismatch: boolean;
  format: string;
  imports: string[];
  /** otisk deníku (u výstupu se štítkem jen řádků platných v okamžiku exportu) */
  journal: string;
  job: string | null;
  /** štítek přečtený z výstupu (null = výstup štítek nemá) */
  stamp: StampInfo | null;
  geo: string | null;
  replayGeo: string | null;
  lines: number;
  runs: number;
  reasons: string[];
  /** výstup proti POSLEDNÍ revizi deníku (vlna 25 kolo 4, engine/output-latest.ts); null = výstup bez počtu řádků ve štítku */
  latest?: import("./output-latest").LatestInfo | null;
};

const extOf = (name: string) => ownExt((/\.([^.]+)$/.exec(name)?.[1] ?? "").toLowerCase());

type JournalIn = { runs: ReplayRun[]; own: OwnDoc[]; imports: string[]; lines: number; id: string; dropped: boolean; doc: CadDoc | null };

/** deník ze souboru: dokument .mcad se zakázkou, nebo text skriptu (`zakázka deník`) */
async function journalFrom(host: EngineHost, name: string): Promise<JournalIn> {
  const ext = extOf(name);
  if (ext === "mcad" || ext === "json") {
    const { readDocument } = await import("./open-file");
    const { doc } = await readDocument(host, name);
    const job = journalOf(doc);
    if (!job) throw new Error(tr("„{0}“ nemá zakázku – deník chybí (zakázka začít)", name));
    const s = replayScript(job.journal);
    return { runs: s.runs, own: s.own, imports: [...new Set([...s.imports, ...docImports(doc), ...nestedJournalImports(doc)])], lines: s.lines, id: job.id, dropped: !!job.dropped, doc };
  }
  const f = await host.inputs.read(name);
  const p = parseJournalText(new TextDecoder().decode(f.data));
  return { runs: p.runs, own: [], imports: p.imports, lines: p.lines, id: p.id ?? "-", dropped: p.dropped, doc: null };
}

/** štítek z výstupu ještě před přehráním (počet řádků deníku v okamžiku exportu) */
async function stampOf(format: string, data: Uint8Array): Promise<StampInfo | null> {
  if (format === "step" || format === "stp") return stepOriginOf(data);
  if (format === "svg" || format === "png") return fileOriginOf(format, data);
  if (format === "dwg") return parseOriginMachine((await import("../draft/io/files")).dwgProperty(data, ORIGIN_PROP) ?? (await import("../draft/io/files")).dwgProperty(data, OLD_ORIGIN_PROP) ?? "");
  if (format === "dxf") {
    const c = fileOriginOf(format, data) ?? dxfOriginOf(new TextDecoder().decode(data.subarray(0, 4096)));
    if (c) return c;
  }
  if (format === "pdf") {
    const c = pdfOriginOf(data); // tisk 2D výkresu
    if (c) return c;
  }
  if (format === "pdf" || format === "dxf") {
    const { readDrawingFile } = await import("../drawing-readback");
    try {
      const pages = await readDrawingFile(format, data, [{ w: 0, h: 0 }]);
      for (const p of pages) for (const t of p.texts) {
        const st = parseSheetStamp(t.s);
        if (st) return st;
      }
    } catch (bug0) {
      noteBug(bug0, "provenance-replay.stampOf");
      /* nečitelný soubor – rozhodne zpětné čtení níže */
    }
  }
  return null;
}

/**
 * `zakázka ověřit "výstup" "deník"` / `mcad overit <výstup> <deník>`: přehraje deník v čisté relaci (u výstupu se štítkem
 * jen řádky platné v okamžiku exportu) a porovná výstup. NATIVNÍ jen když deník nemá import, přehrání projde bez ✗, výstup
 * odpovídá přehranému modelu / listu a jeho štítek patří témuž deníku.
 */
export async function verifyOutputFile(host: EngineHost, outputName: string, journalName: string): Promise<FileVerdict> {
  const j = await journalFrom(host, journalName);
  const out = await host.inputs.read(outputName);
  const format = extOf(out.name);
  if (!["step", "stp", "pdf", "dxf", "dwg", "svg", "png", "mcad", "json"].includes(format)) throw new Error(tr("ověřit původ: formát „{0}“ – ověřit jde STEP, PDF, DXF, DWG, SVG, PNG a .mcad", format || out.name));
  const reasons: string[] = [];
  let mismatch = false;
  const stamp = await stampOf(format, out.data);
  // výstup vznikl po N řádcích deníku – přehraje se právě tolik (pozdější práce v zakázce výstup nezneplatní)
  let runs = j.runs;
  if (stamp?.lines !== null && stamp?.lines !== undefined) {
    if (stamp.lines > j.lines) {
      mismatch = true;
      reasons.push(tr("štítek výstupu uvádí {0} řádků deníku, deník jich má {1}", stamp.lines, j.lines));
    } else runs = truncateRuns(j.runs, stamp.lines);
  }
  const fp = runsFingerprint(j.id, runs);
  if (stamp?.journal && stamp.journal !== fp) {
    mismatch = true;
    reasons.push(tr("štítek výstupu patří jinému deníku nebo byla historie změněna ({0} × {1})", stamp.journal, fp));
  }
  if (stamp?.job && j.id !== "-" && stamp.job !== j.id) {
    mismatch = true;
    reasons.push(tr("štítek výstupu patří zakázce {0}, deník zakázce {1}", stamp.job, j.id));
  }
  const imports = [...new Set([...j.imports, ...(stamp?.imports ?? [])])];
  let outDoc: CadDoc | null = null;
  let outGeo: GeoPrint | null = null;
  if (format === "step" || format === "stp" || format === "mcad" || format === "json") {
    const { readDocument } = await import("./open-file");
    outDoc = (await readDocument(host, outputName)).doc;
    if (format === "mcad" || format === "json") {
      const oj = journalOf(outDoc);
      if (!oj) reasons.push(tr("výstup .mcad nemá zakázku"));
      else if (journalFingerprint(oj) !== runsFingerprint(j.id, j.runs)) {
        mismatch = true;
        reasons.push(tr("deník ve výstupu není zadaný deník – historie byla změněna"));
      }
      imports.push(...docImports(outDoc), ...nestedJournalImports(outDoc));
    }
    outGeo = await geoOf(host.kernel, outDoc);
  }
  const name = j.doc?.name ?? (format === "mcad" || format === "json" ? (outDoc?.name ?? "") : "");
  const kind = j.doc?.kind ?? (format === "mcad" || format === "json" ? outDoc?.kind : undefined);
  const own = await supplyOwn(host, new MemoryWorkspace(), j.doc ?? (format === "mcad" || format === "json" ? outDoc : null), j.id, runs, j.own, [], runs, false);
  reasons.push(...own.reasons);
  const rp = await replayRuns(host, runs, name, kind, undefined, own);
  // deník jako text nezná název dokumentu – porovná se dokument, který přehrání nechalo aktivní
  const doc = rp.doc ?? (rp.ws.tabs().length ? rp.ws.present() : null);
  if (rp.errors.length) reasons.push(tr("přehrání deníku hlásí ✗: {0}", rp.errors.slice(0, 3).join("; ")));
  const replayGeo = doc ? await geoOf(host.kernel, doc) : null;
  if (["pdf", "dxf", "dwg", "svg", "png"].includes(format)) {
    if (!doc || !hasSheets(doc)) {
      mismatch = true;
      reasons.push(tr("přehraný model nemá list výkresu – výstup {0} z tohoto deníku nevznikl", format.toUpperCase()));
    } else if (format === "png") {
      reasons.push(tr("obrázek PNG se s výkresem porovnat nedá – ověřen je jen štítek a deník"));
    } else if (doc.kind === "draft") {
      const e = await draftOutputDiff(doc, out.name, format, out.data);
      if (e) {
        mismatch = true;
        reasons.push(tr("výstup neodpovídá přehranému 2D výkresu: {0}", e));
      }
    } else if (format !== "pdf" && format !== "dxf") {
      reasons.push(tr("{0} výkresu z modelu se zpětně neporovnává – ověřte PDF nebo DXF téhož listu", format.toUpperCase()));
    } else {
      const { drawingGateSheets } = await import("./files");
      const { verifyFile } = await import("../drawing-outgate");
      const g = await drawingGateSheets({ kernel: host.kernel, ws: rp.ws, ...(host.fonts ? { fonts: host.fonts } : {}) }, doc, "doc");
      const fonts = host.fonts ? await host.fonts() : undefined;
      const v = await verifyFile(g.sheets, format, out.data, { extra: g.extra, ...(fonts ? { fonts } : {}) });
      if (v.check.state === "mismatch") {
        mismatch = true;
        reasons.push(tr("list výstupu neodpovídá přehranému modelu: {0}", v.check.errors.slice(0, 3).join("; ")));
      } else if (v.check.state === "unverified") reasons.push(v.check.line);
    }
  } else if (outDoc?.kind === "draft" || doc?.kind === "draft") {
    if (!outDoc || !doc || outDoc.kind !== doc.kind || modelRev(outDoc) !== modelRev(doc)) {
      mismatch = true;
      reasons.push(tr("přehrání: 2D výkres se liší od dokumentu – část vznikla mimo deník zakázky"));
    }
  } else if (outDoc && doc && (outDoc.kind === "assembly" || doc.kind === "assembly")) {
    // vlna 27 (MG27-03): sestava se dřív neporovnala vůbec – rozhodl jen štítek
    const d = format === "mcad" || format === "json" ? await asmTreeDiff(host.kernel, outDoc, doc) : (await asmSumDiff(host.kernel, outDoc, doc)).diff;
    if (d.length) {
      mismatch = true;
      reasons.push(tr("geometrie výstupu se liší od přehraného deníku: {0}", d.join(", ")));
    }
  } else if (outGeo || replayGeo) {
    if (!outGeo || !replayGeo) {
      mismatch = true;
      reasons.push(tr("přehrání: těleso {0} × {1}", outGeo ? tr("je") : tr("není"), replayGeo ? tr("je") : tr("není")));
    } else {
      // STEP po převodu: počty ploch / hran se mohou lišit švy – rozhoduje objem, povrch a obálka
      const d = geoDiff(outGeo, replayGeo).filter((x) => format === "mcad" || format === "json" || !/^(ploch|hran|faces|edges|Flächen|Kanten)/.test(x));
      if (d.length) {
        mismatch = true;
        reasons.push(tr("geometrie výstupu se liší od přehraného deníku: {0}", d.join(", ")));
      }
    }
  }
  if (stamp?.kind === "native" && imports.length) {
    mismatch = true;
    reasons.push(tr("výstup tvrdí NATIVNÍ, deník ale obsahuje import"));
  }
  if (!stamp && format !== "mcad" && format !== "json") reasons.push(tr("výstup nenese štítek původu (exportováno bez zakázky nebo mimo MCAD)"));
  if (j.dropped) reasons.push(tr("deník je neúplný – nejstarší řádky vypuštěny nad limit"));
  const imp = [...new Set(imports)];
  const clean = !mismatch && !own.reasons.length && !rp.errors.length && !j.dropped && !!doc && (!!stamp || format === "mcad" || format === "json");
  const verdict: FileVerdict["kind"] = imp.length ? "imported" : clean ? "native" : "undetermined";
  // není poslední revize (rN/rM)? – jen u výstupu, který jinak sedí (engine/output-latest.ts)
  const latest = !mismatch && format !== "mcad" && format !== "json" ? await (await import("./output-latest")).latestOf(host, { runs: j.runs, lines: j.lines, at: stamp?.lines ?? null, stampRev: stamp?.rev ?? null, format, name, kind, outGeo, data: out.data }) : null;
  const docName = doc?.name || name || outDoc?.name || "";
  return { ...(docName ? { doc: docName } : {}), latest, kind: verdict, mismatch, format, imports: imp, journal: fp, job: j.id === "-" ? null : j.id, stamp, geo: outGeo ? geoFingerprint(outGeo) : null, replayGeo: replayGeo ? geoFingerprint(replayGeo) : null, lines: rp.lines, runs: rp.runs, reasons: verdict === "native" ? [] : reasons };
}

export { parseOriginMachine };
