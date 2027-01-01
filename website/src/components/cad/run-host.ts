/**
 * Běhy v aplikaci (vlna 22, body 12 a 22h) – prohlížečová strana RunTrackeru (engine/run-queue.ts):
 *
 *  * `appRuns` – jediná fronta běhů stránky: textové příkazy (konzole, `window.mcad.run`) i úlohy exportu (menu,
 *    `window.mcad.exportFile`) – nikdy dva běhy enginu najednou; `window.mcad.runs()` je vypíše, `cancelRun(id)` zruší;
 *  * `textRun` – běh skriptu ve frontě s identitou (`id`, `inputRev`) a zrušením (signál + Zrušit výpočtu v jádře);
 *    zrušený čekající běh vrátí protokol ✗ run.cancelled v požadovaném formátu (nic se neprovedlo);
 *  * `outputGate` – uložit / export / sdílet počkají na frontu a stavbu modelu (chip „Čekám na dokončení výpočtu…“
 *    se Zrušit, run-chip.tsx), nebo se zruší;
 *  * `motionHold` – pokyny pohybové studie z běhu (`pohyb přehrát`) se doručí až po zápisu dokumentu běhu, s razítkem
 *    běhu (`run`: id, klíč dokumentu, revize) – panel pohybu tak nikdy nespočítá starou studii ze starého dokumentu;
 *  * `consoleRuns` – výsledek běhu konzole podle id (přežije zavření konzole; znovu otevřená konzole ho ukáže).
 */
import { tr } from "@/cad/i18n";
import { scriptLineCount, type RunApiOptions } from "@/cad/engine/run-options";
import { loadTextEngine } from "@/cad/w28rychlost/text-engine";
import { inputRevOf, isRunCancelled, RunTracker, type RunEntry, type RunHandle, type RunSource, type RunStamp } from "@/cad/engine/run-queue";
import { modelRev } from "@/cad/engine/result-key";
import type { CadDoc } from "@/cad/types";
import { warmDoc } from "@/cad/w28rychlost/warm-asm";
import { demandApi } from "@/cad/w28omezeni/gate";
import type { RunReport } from "@/cad/engine/protocol-types";
import type { MotionSignal } from "@/cad/asm-agent-kin";

/** fronta běhů stránky (prohlížeč: jedna na kartu) */
export const appRuns = new RunTracker({ prefix: "r", keep: 50 });

/** popis běhu: první neprázdný řádek skriptu (JSON dokument = „JSON“) */
export function runLabel(text: string): string {
  const t = text.trim();
  if (t.startsWith("{")) return tr("dokument JSON");
  return (t.split(/\r?\n/).find((l) => l.trim()) ?? "").trim().slice(0, 80);
}

/** protokol běhu zrušeného dřív, než začal (✗ run.cancelled; dokument beze změny) v požadovaném formátu */
export async function cancelledText(id: string, text: string, o: RunApiOptions = {}, lang?: RunReport["lang"]): Promise<string> {
  const [{ formatRun }, { ReportBuilder }] = await Promise.all([loadTextEngine(), import("@/cad/engine/protocol")]);
  const rb = new ReportBuilder({ lang: lang ?? "cs", lines: scriptLineCount(text) });
  rb.code("run.cancelled", { line: null });
  rb.run = { id, inputRev: "-", state: "cancelled" };
  const r = { ...rb.finish({}), console: tr("✗ Běh {0} zrušen dřív, než začal – nic se neprovedlo, dokument zůstal beze změny.", id) };
  return formatRun(r, o);
}

export type TextRunDeps = {
  /** klíč a dokument aktivní záložky (revize vstupu se bere při startu běhu – po doběhnutí dřívějších) */
  docKey(): string;
  present(): CadDoc;
  /** zrušení výpočtu v jádře (tlačítko Zrušit) – běžící běh pak skončí ✗ run.cancelled */
  cancelKernel(): void;
  /** provedení skriptu (engine) se signálem zrušení a identitou běhu; vrací text a zda engine běh zrušil */
  exec(signal: AbortSignal, stamp: RunStamp): Promise<{ text: string; cancelled: boolean; /** report běhu (konzole: historie, filtr, JSON – bod 15) */ report?: RunReport }>;
};

/**
 * Běh skriptu ve frontě `tracker`. `signal` = zrušení zvenku (`window.mcad.run(text, { signal })`), `onQueued` = id běhu
 * hned po zařazení (konzole si ho pamatuje). Vrací text protokolu (zrušený čekající běh = protokol ✗ run.cancelled).
 */
export async function textRun(tracker: RunTracker, text: string, o: { source: RunSource; signal?: AbortSignal; onQueued?: (id: string) => void; format?: RunApiOptions; lang?: RunReport["lang"] }, deps: TextRunDeps): Promise<string> {
  let report: RunReport | undefined;
  const at = Date.now();
  const h: RunHandle<string> = tracker.enqueue({ kind: "script", source: o.source, label: runLabel(text), onCancel: () => deps.cancelKernel() }, async (ctl) => {
    await warmDoc(deps.present()); // revize velké sestavy po kouscích (VE28-02)
    const d = deps.present();
    const key = deps.docKey();
    const stamp: RunStamp = { id: ctl.id, inputRev: inputRevOf(key, d) };
    ctl.set({ doc: d.name, docKey: key, inputRev: stamp.inputRev });
    const r = await deps.exec(ctl.signal, stamp);
    ctl.finish(r.cancelled ? "cancelled" : "done");
    if (r.report) report = r.report;
    return r.text;
  });
  o.onQueued?.(h.id);
  const ext = o.signal;
  if (ext) {
    if (ext.aborted) tracker.cancel(h.id);
    else ext.addEventListener("abort", () => tracker.cancel(h.id), { once: true });
  }
  const meta = { input: text, label: runLabel(text), at, source: o.source };
  try {
    const out = await h.done;
    consoleRuns.set(h.id, out, { ...meta, ...(report ? { report } : {}) });
    return out;
  } catch (e) {
    if (!isRunCancelled(e)) throw e;
    const out = await cancelledText(h.id, text, o.format, o.lang);
    consoleRuns.set(h.id, out, meta);
    return out;
  }
}

/* ───────────────────────── výsledky běhů pro konzoli ───────────────────────── */

/**
 * Výsledek běhu (vlna 22, bod 15 – historie běhů konzole): text, report (záznamy se stabilními id, dokumenty, odkazy),
 * vstup, popis a čas. Nový běh předchozí protokol nepřepíše – drží se posledních `HISTORY_MAX` běhů v pořadí vzniku.
 */
export type RunRecord = { id: string; text: string; input?: string; label?: string; at: number; source?: RunSource; report?: RunReport };
export const HISTORY_MAX = 20;

/** výsledky běhů podle id (posledních 20) – konzole je najde i po zavření a novém otevření; `list()` = historie běhů */
class RunOutputs {
  private readonly m = new Map<string, RunRecord>();
  private readonly subs = new Set<() => void>();
  private ver = 0;
  set(id: string, text: string, meta: Omit<RunRecord, "id" | "text" | "at"> & { at?: number } = {}) {
    this.m.delete(id);
    this.m.set(id, { id, text, at: meta.at ?? Date.now(), ...meta });
    while (this.m.size > HISTORY_MAX) this.m.delete(this.m.keys().next().value!);
    this.ver++;
    this.subs.forEach((f) => f());
  }
  get(id: string | null | undefined): string | undefined {
    return id ? this.m.get(id)?.text : undefined;
  }
  /** celý záznam běhu (report, vstup, čas) */
  record(id: string | null | undefined): RunRecord | undefined {
    return id ? this.m.get(id) : undefined;
  }
  /** historie běhů, nejnovější první (`source` = jen konzole / jen API) */
  list(source?: RunSource): RunRecord[] {
    return [...this.m.values()].filter((r) => !source || r.source === source).reverse();
  }
  /** číslo verze (useSyncExternalStore) */
  get version(): number {
    return this.ver;
  }
  subscribe(f: () => void) {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
}
export const consoleRuns = new RunOutputs();

/* ───────────────────────── uložit / export / sdílet čekají na dokončený stav ───────────────────────── */

export type GateWait = { id: string; what: string; label: string; since: number; cancel: () => void };

/**
 * Brána výstupů: akce (uložit, export, sdílet) počká, až doběhne fronta běhů a stavba modelu; mezitím má řádek „Čekám na
 * dokončení výpočtu…“ se Zrušit. Zrušení = akce se neprovede (vrací false). Čekat může víc různých akcí naráz (OK27-08 – dřív
 * třetí export zrušil druhý); jen táž akce znovu (dvojklik na Uložit) nahradí svou dřívější.
 */
export class OutputGate {
  private waits: GateWait[] = [];
  private seq = 0;
  version = 0;
  private readonly subs = new Set<() => void>();
  subscribe(f: () => void) {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  private emit() {
    this.version++;
    this.subs.forEach((f) => f());
  }
  list(): readonly GateWait[] {
    return this.waits;
  }
  /** nejnovější čekající akce */
  get state(): GateWait | null {
    return this.waits[this.waits.length - 1] ?? null;
  }
  /** `busy()` = je na co čekat; `ready()` = slib dokončení (fronta + stavba); `title` = popis řádku (formát a soubor) */
  async wait(what: string, busy: () => boolean, ready: () => Promise<void>, title?: string): Promise<boolean> {
    if (!busy()) return true;
    const label = title ?? what;
    this.waits.find((w) => w.label === label)?.cancel();
    let cancel!: () => void;
    const cancelled = new Promise<false>((r) => (cancel = () => r(false)));
    const me: GateWait = { id: `g${++this.seq}`, what, label, since: Date.now(), cancel };
    this.waits = [...this.waits, me];
    this.emit();
    try {
      return await Promise.race([ready().then(() => true as const), cancelled]);
    } finally {
      this.waits = this.waits.filter((w) => w !== me);
      this.emit();
    }
  }
  /** zruší nejnovější čekající akci */
  cancel(): boolean {
    this.state?.cancel();
    return !!this.state;
  }
}
export const outputGate = new OutputGate();

/* ───────────────────────── pokyny pohybové studie až po zápisu dokumentu ───────────────────────── */

/**
 * Razítko pokynu pohybové studie: z jakého běhu je a pro jaký dokument (klíč + revize modelu po zápisu běhu). Panel
 * pohybu (balík M) pokyn provede jen tehdy, když `signalMatches(stamp, klíč, dokument)` – jinak je „nahrazen“.
 */
export type SignalStamp = { id: string; docKey: string; rev: string };
export const signalMatches = (st: SignalStamp | undefined, docKey: string, doc: CadDoc): boolean => !st || (st.docKey === docKey && st.rev === modelRev(doc));

/** pokyny z běhu se drží, dokud běh nezapíše dokument (konec běhu), pak se doručí s razítkem */
export class SignalHold<S extends object> {
  private held: S[] = [];
  private depth = 0;
  begin(): void {
    this.depth++;
  }
  /** během běhu podrží, jinak hned doručí */
  push(sig: S, deliver: (s: S) => void): void {
    if (this.depth > 0) this.held.push(sig);
    else deliver(sig);
  }
  /** konec běhu: doručí podržené pokyny s razítkem (dokument běhu už je zapsaný) */
  end(deliver: (s: S) => void, stamp?: SignalStamp): void {
    if (this.depth > 0) this.depth--;
    if (this.depth > 0) return;
    const h = this.held;
    this.held = [];
    for (const s of h) deliver(stamp ? ({ ...s, run: stamp } as S) : s);
  }
  get pending(): number {
    return this.held.length;
  }
}

/* ───────────────────────── window.mcad: snímky ───────────────────────── */

/** běhy pro automatizaci (`window.mcad.runs()`; `kind` = jen jeden druh) */
export const runsSnapshot = (kind?: RunEntry["kind"]) => appRuns.list(kind).map((e) => appRuns.snapshot(e));

/** pokyny pohybové studie z textových běhů (`pohyb přehrát`, `pohyb krok`) – doručí se až po zápisu dokumentu běhu */
export const motionSignalHold = new SignalHold<MotionSignal>();

/**
 * POH-media (vlna 24, kolo 4): snímky PNG / video WebM z textu `pohyb export …` ukládá panel Pohyb až po zápisu dokumentu běhu
 * (3D okno). Běh, který export vyžádal, na jeho dokončení počká a soubor zapíše do SVÉHO protokolu – záznam s počtem snímků
 * a SHA-256, `files[]` (název, velikost, SHA-256) a řádek F, stejně jako soubory exportu modelu.
 */
export type MotionMedia = { ok: boolean; kind: "png" | "webm"; file: string | null; bytes: number; sha256: string | null; frames: number; seconds: number | null; text: string };
/** jak dlouho běh na export snímků / videa čeká (výpočet studie + vykreslení snímků ve 3D okně) */
export const MEDIA_WAIT_S = 180;
const mediaSubs = new Set<(m: MotionMedia) => void>();
/** panel Pohyb: export snímků / videa skončil (i neúspěšně) */
export const motionMediaDone = (m: MotionMedia): void => [...mediaSubs].forEach((f) => f(m));
/**
 * běhy, které už zapsaly dokument a jen čekají na soubor z panelu Pohyb – panel na ně nečeká (jinak by export čekal na běh
 * a běh na export až do vypršení)
 */
const mediaWaiting = new Set<string>();
export const runAwaitsMedia = (id: string): boolean => mediaWaiting.has(id);
/** další dokončený export (odběr hned – export začne až po doručení pokynů); `null` = nedoběhl do `ms` nebo běh zrušen */
export function nextMotionMedia(ms: number, signal?: AbortSignal, runId?: string): Promise<MotionMedia | null> {
  if (runId) mediaWaiting.add(runId);
  return new Promise((resolve) => {
    const fin = (m: MotionMedia | null) => {
      if (runId) mediaWaiting.delete(runId);
      mediaSubs.delete(sub);
      clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
      resolve(m);
    };
    const sub = (m: MotionMedia) => fin(m);
    const stop = () => fin(null);
    const timer = setTimeout(stop, ms);
    signal?.addEventListener("abort", stop, { once: true });
    mediaSubs.add(sub);
  });
}
/** výsledek exportu do protokolu běhu: ✓ / ✗ záznam, soubor v `files[]` (řádek F); nedoběhl = ⚠ s odkazem na lastExport */
export function mediaIntoRun(r: RunReport, m: MotionMedia | null, waitedS: number, doc: string): void {
  const text = m ? m.text.replace(/^[✓⚠✗ℹ]\s*/u, "") : tr("export snímků / videa nedoběhl do {0} s – výsledek: window.mcad.motion().lastExport", waitedS);
  const level = !m ? "warn" : !m.ok ? "error" : /^⚠/u.test(m.text) ? "warn" : /^ℹ/u.test(m.text) ? "note" : "ok";
  r.entries.push({ line: null, level, code: "motion.export", text, doc, ...(m ? { data: { file: m.file, bytes: m.bytes, sha256: m.sha256, frames: m.frames, seconds: m.seconds } } : {}) });
  // text konzole (výchozí protokol window.mcad.run) dostane týž řádek
  if (r.console !== undefined) r.console = `${r.console.replace(/\n+$/, "")}\n${{ ok: "✓", note: "ℹ", warn: "⚠", error: "✗" }[level]} ${text}`;
  if (level === "ok") r.counts.ok++;
  else if (level === "note") r.counts.notes++;
  else if (level === "warn") r.counts.warnings++;
  else {
    r.counts.errors++;
    r.ok = false;
  }
  if (m?.ok && m.file) r.files.push({ name: m.file, format: m.file.split(".").pop() ?? m.kind, bytes: m.bytes, sha256: m.sha256 ?? "", doc });
}

/* ───────────────────────── window.mcad: bariéra a čekání ───────────────────────── */

/** metody, které vytvářejí výstup z dokumentu – počkají na dokončený stav (fronta běhů + stavba), nebo skončí chybou */
export const API_WAIT = new Set(["save", "exportFile", "exportDrawing", "share", "script"]);
/** metody bez vztahu k dokumentu (stav, nápověda, ovládání běhů) – bez bariéry */
export const API_PLAIN = new Set(["version", "lang", "missing", "guide", "commands", "history", "progress", "cancel", "cancelRun", "runs", "computes", "exports", "pending", "idle", "perf", "hints", "settings", "attachments", "openConsole"]);

/**
 * Obalí `window.mcad`: každé volání nejdřív zapíše rozepsané změny (bariéra, 22e/22f); výstupy (uložit, export, sdílet,
 * skript) navíc počkají na dokončený stav (bod 12) – zrušené čekání (chip Zrušit) = chyba s důvodem, nic se nezapíše.
 */
export function guardApi<T extends object>(api: T, o: { flush: (why: string) => void; wait: (what: string, title?: string) => Promise<boolean> }): T {
  const out: Record<string, unknown> = { ...(api as Record<string, unknown>) };
  for (const [k, v] of Object.entries(api as Record<string, unknown>)) {
    if (typeof v !== "function" || API_PLAIN.has(k)) continue;
    const raw = v as (...a: unknown[]) => unknown;
    const fn = (...a: unknown[]) => (demandApi(k, a[0]), raw(...a)); // omezený odkaz (SO28): dokument ani soubor nevydá
    out[k] = API_WAIT.has(k)
      ? async (...a: unknown[]) => {
          o.flush(`api:${k}`);
          // dva různé exporty naráz čekají oba (OK27-08)
          if (!(await o.wait(k, typeof a[0] === "string" && a[0].length < 9 ? `${k} ${a[0]}` : undefined))) throw new Error(tr("{0}: neprovedeno – čekání na dokončení výpočtu bylo zrušeno", k));
          return fn(...a);
        }
      : (...a: unknown[]) => {
          o.flush(`api:${k}`);
          return fn(...a);
        };
  }
  return out as T;
}
