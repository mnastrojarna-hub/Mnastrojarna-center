"use client";
/**
 * Hlídač stránky CADu (HL28-03): nic, co se v prohlížeči rozbije, nesmí zůstat bez hlášení. Běží už v zavaděči, před aplikací.
 * Chyba se nejdřív odloží do localStorage a teprve potom se načte hlásič – nahlásí se tedy i tehdy, když se CAD ani hlásič
 * nenačte (při dalším otevření). Odesílání, opakování a fronta: auto-report.ts. Logika bez DOM: cad/w28hlaseni/page-error.ts.
 */
import { Component, useEffect, type ReactNode } from "react";
import { tr } from "@/cad/i18n";
import { CAD_VERSION } from "@/cad/diagnostics";
import { kernelIssue, onKernelFail, type KernelFail } from "@/cad/w28hlaseni/kernel-fails";
import { takeBugsFromWorkers } from "@/cad/w28hlaseni/quiet";
import { BEAT_MS, deadBeats, isMissingChunk, pageError, pageIssue, sanePageErrors, type Beat, type PageError, type PageErrorKind } from "@/cad/w28hlaseni/page-error";

const STASH = "mcad.page-errors.v1";
const BEATS = "mcad.beats.v1";
const memory: PageError[] = [];

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(key: string, v: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}

let sending: Promise<void> | null = null;
async function sendStash(): Promise<void> {
  const { browserReporter } = await import("../auto-report-browser");
  const list = [...sanePageErrors(read(STASH)), ...memory.splice(0)];
  const rep = browserReporter();
  for (const p of list) {
    const i = pageIssue(p);
    rep.note(i.fp, i.report);
  }
  if (list.length) write(STASH, []);
  await rep.flush();
}
/** odloženo → fronta hlásiče → odeslat; neúspěch nechá všechno na příště */
function deliver(): void {
  sending ??= sendStash()
    .catch(() => undefined)
    .finally(() => {
      sending = null;
      if (memory.length || sanePageErrors(read(STASH)).length) setTimeout(deliver, 30_000);
    });
}

const seen = new Set<string>();
export function reportPageError(kind: PageErrorKind, e: unknown, where = ""): void {
  try {
    const p = pageError(kind, e, CAD_VERSION, where);
    if (!p) return;
    const fp = pageIssue(p).fp;
    if (seen.has(fp) || seen.size >= 30) return; // smyčka chyb nesmí zahltit příjem; různých chyb projde 30 na otevření
    seen.add(fp);
    if (!write(STASH, [...sanePageErrors(read(STASH)), p])) memory.push(p);
    deliver();
  } catch {
    /* hlášení nikdy nezastaví práci */
  }
}

const kernelSeen = new Set<string>();
/** chyba jádra mimo textový běh (ten si ji hlásí sám): klik, náhled ve formuláři, kontrola na pozadí */
async function reportKernelFail(f: KernelFail): Promise<void> {
  const i = kernelIssue(f, { source: "browser", version: CAD_VERSION, path: "gui" });
  if (kernelSeen.has(i.key) || kernelSeen.size >= 30) return;
  const [{ browserReporter }, { scriptOwnsBuild }] = await Promise.all([import("../auto-report-browser"), import("../gui-auto-report-browser")]);
  if (scriptOwnsBuild() || kernelSeen.has(i.key)) return;
  kernelSeen.add(i.key);
  const rep = browserReporter();
  if (rep.note(`${i.report.code}|${CAD_VERSION}|${i.key}`, i.report)) await rep.flush();
}

/** poslechy stránky, tep karty a odeslání fronty z minula (i po návratu připojení) */
export function PageWatch() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => {
      if (e.error || e.filename) reportPageError("error", e.error ?? { name: "Error", message: "" }, e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : "");
    };
    const onReject = (e: PromiseRejectionEvent) => reportPageError("promise", e.reason);
    const id = Math.random().toString(36).slice(2);
    const beats = () => (read(BEATS) ?? {}) as Record<string, Beat>;
    const beat = () => write(BEATS, { ...beats(), [id]: { t: Date.now(), v: CAD_VERSION, visible: document.visibilityState === "visible" } });
    const leave = () => {
      const { [id]: _mine, ...rest } = beats();
      write(BEATS, rest);
    };
    const { dead, keep } = deadBeats(beats(), Date.now());
    write(BEATS, keep);
    if (dead.length) write(STASH, [...sanePageErrors(read(STASH)), ...dead.map((b): PageError => ({ kind: "killed", version: b.v, name: "TabGone", text: "", at: "" }))]);
    beat();
    const offKernel = onKernelFail((f) => void reportKernelFail(f).catch(() => undefined));
    const offWorkers = takeBugsFromWorkers();
    const timer = setInterval(beat, BEAT_MS);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onReject);
    window.addEventListener("online", deliver);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", beat);
    document.addEventListener("visibilitychange", beat);
    const first = setTimeout(deliver, 4_000); // start CADu má přednost
    return () => {
      offKernel();
      offWorkers();
      clearInterval(timer);
      clearTimeout(first);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onReject);
      window.removeEventListener("online", deliver);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", beat);
      document.removeEventListener("visibilitychange", beat);
      leave();
    };
  }, []);
  return null;
}

/** pád vykreslení celé aplikace: místo bílé stránky vysvětlení a tlačítko, chyba se nahlásí sama */
export class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean; stale: boolean }> {
  state = { failed: false, stale: false };
  static getDerivedStateFromError(e: unknown) {
    return { failed: true, stale: isMissingChunk(e) };
  }
  componentDidCatch(error: unknown) {
    reportPageError("render", error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" data-page-failed className="fixed inset-0 grid place-items-center bg-white p-6 text-center text-[#26303b]">
        <div className="max-w-md space-y-4">
          <p className="text-lg font-semibold">{this.state.stale ? tr("Část programu se nestáhla.") : tr("MCAD se zastavil kvůli chybě programu.")}</p>
          <p className="text-sm">{this.state.stale ? tr("Mezitím nejspíš vyšla nová verze, nebo vypadlo připojení. Načtěte stránku znovu, nabídneme poslední uloženou práci.") : tr("Chyba se nahlásila sama. Po novém načtení nabídneme poslední uloženou práci.")}</p>
          <button type="button" className="rounded-md bg-brand px-5 py-3 font-medium text-white" onClick={() => window.location.reload()}>
            {tr("Načíst znovu")}
          </button>
        </div>
      </div>
    );
  }
}
