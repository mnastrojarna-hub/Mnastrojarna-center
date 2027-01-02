"use client";

/**
 * Dialog „Skript od AI asistenta“ (vlna 27, PL26-01): odkaz `/cad#m=<kód>` skript vyzvedne, hned přepočítá a ukáže, jak to
 * dopadlo. Výsledek (jen text protokolu) se zašifrovaný vrátí asistentovi – jeho nástroj `stav`.
 */
import { tr } from "@/cad/i18n";
import type { KernelApi } from "@/cad/engine/kernel";
import { liveStoreBase } from "@/cad/live/config";
import { PhpStore } from "@/cad/live/php";
import { clearShareStash } from "@/cad/share-entry";
import type { CadDoc } from "@/cad/types";
import type { CadProgress } from "@/cad/client";
import { workText } from "@/cad/w28vazba/prubeh";
import { RunMeter } from "@/cad/w28vazba/udalosti";
import { loadScriptJob, putResult, type JobResult, type ScriptJob, type ScriptLink } from "@/cad/w27mcp/link";
import { copyText } from "@/lib/clipboard";
import { writeSaved } from "@/lib/save-file";
import { useEffect, useRef, useState } from "react";
import { reportGuiError } from "../gui-error-report";
import { Btn, Modal } from "../ui";
import { resultOf, runLinkedScript, shotOf, type ScriptOutcome } from "./script-run";
import { quiet } from "@/cad/w28hlaseni/quiet";

export type ScriptLinkDeps = {
  kernel: KernelApi;
  cancelKernel(): void;
  /** počká, až aplikace dostaví otevřený dokument (jádro je společné) */
  idle(): Promise<void>;
  /** otevře dokument v nové záložce; poslední zůstane aktivní */
  open(d: CadDoc): Promise<void>;
  /** odběr průběhu jádra */
  onProgress?(f: (p: CadProgress | null) => void): () => void;
  /** po běhu jádro zase patří otevřenému dokumentu */
  restoreKernel(): void;
};
type Phase = "load" | "run" | "done" | "lost";

/** jak často stránka asistentovi hlásí průběh */
const BEAT_MS = 8000;

/** výchozí úložiště slotů; null = vypnuté */
const store = () => {
  const b = liveStoreBase();
  return b ? new PhpStore(b) : null;
};

export function ScriptLinkDialog({ link, deps, onClose }: { link: ScriptLink; deps: ScriptLinkDeps; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>("load");
  const [job, setJob] = useState<ScriptJob | null>(null);
  const [out, setOut] = useState<ScriptOutcome | null>(null);
  const [step, setStep] = useState("");
  const [sent, setSent] = useState<boolean | null>(null);
  const [view, setView] = useState<"log" | "script">("log");
  const [copied, setCopied] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const started = useRef(false);
  const depsRef = useRef(deps);
  depsRef.current = deps;

  useEffect(() => {
    if (started.current) return; // vývojový dvojí průchod efektů nesmí skript spustit dvakrát
    started.current = true;
    const send = async (r: JobResult, tries?: number) => {
      const s = store();
      return "code" in link && s ? putResult(s, link.code, r, tries).catch((bug0) => quiet(bug0, "script-link.send", false)) : false;
    };
    void (async () => {
      const s = store();
      const j = await loadScriptJob(s ?? new PhpStore("/cad/share/"), link).catch((bug0) => quiet(bug0, "script-link.j", null));
      if (!j) return setPhase("lost");
      setJob(j);
      setPhase("run");
      const ac = new AbortController();
      abort.current = ac;
      const at = Date.now();
      // ZV28-04: dialog i asistent vidí, kolik je hotovo a kolik zbývá; zápisy jdou po jednom, poslední je vždy výsledek
      const meter = new RunMeter();
      let sending: Promise<unknown> = send({ v: 1, state: "running", at });
      let told = at;
      const offKernel = depsRef.current.onProgress?.((p) => p && p.phase !== "start" && meter.event({ t: "progress", op: p.op, index: p.index, total: p.total, name: p.name, ...(p.phase === "mesh" ? { phase: "mesh" } : {}) }, Date.now()));
      const beat = setInterval(() => {
        const now = Date.now();
        const work = meter.state(now);
        setStep(work ? workText(work) : "");
        if (!work || now - told < BEAT_MS) return;
        told = now;
        sending = sending.then(() => send({ v: 1, state: "running", at, work, beat: now }, 1));
      }, 1000);
      let r: ScriptOutcome;
      try {
        await depsRef.current.idle();
        r = await runLinkedScript(j, { kernel: depsRef.current.kernel, cancelKernel: depsRef.current.cancelKernel, signal: ac.signal, meter });
      } catch (e) {
        reportGuiError("open.script", e);
        r = { ok: false, cancelled: false, text: `✗ ${(e as Error).message}`, report: null, docs: [], active: 0, files: [] };
      }
      clearInterval(beat);
      offKernel?.();
      await sending;
      // po jednom (záložka se musí promítnout do stavu aplikace), aktivní dokument běhu jako poslední, ať zůstane vidět
      const order = [...r.docs.filter((_, i) => i !== r.active), ...(r.docs[r.active] ? [r.docs[r.active]] : [])];
      for (const d of order) await depsRef.current.open(d);
      if (!order.length) depsRef.current.restoreKernel();
      clearShareStash(); // F5 už skript znovu nespouští – dokumenty jsou v záložkách
      setOut(r);
      setPhase("done");
      setSent(await send(resultOf(r, Date.now())));
    })();
  }, [link]);

  const title = job?.title ? tr("Skript od AI asistenta – {0}", job.title) : tr("Skript od AI asistenta");
  const close = () => {
    abort.current?.abort();
    if (phase === "lost") clearShareStash();
    onClose();
  };
  const c = out?.report?.counts;
  return (
    <Modal
      title={title}
      icon="agent"
      onClose={close}
      width="max-w-2xl"
      footer={
        phase === "run" ? (
          <Btn onClick={() => abort.current?.abort()}>{tr("Zastavit výpočet")}</Btn>
        ) : (
          <>
            {out && (
              <Btn
                onClick={() => {
                  void copyText(view === "log" ? out.text : (job?.script ?? "")).then(() => setCopied(true));
                }}
              >
                {copied ? tr("Zkopírováno") : view === "log" ? tr("Kopírovat protokol") : tr("Kopírovat skript")}
              </Btn>
            )}
            <Btn primary onClick={close}>
              {out?.docs.length ? tr("Zobrazit model") : tr("Zavřít")}
            </Btn>
          </>
        )
      }
    >
      <div className="grid gap-3 text-[13px] leading-snug" data-script-link={phase} data-script-ok={out ? String(out.ok) : undefined} data-script-sent={sent === null ? undefined : String(sent)}>
        {phase === "load" && <p role="status">{tr("Načítám skript…")}</p>}
        {phase === "lost" && <p role="alert">{tr("Skript se nepodařilo načíst: odkaz vypršel (platí 10 dní), je neúplný, nebo teď nejde spojení. Požádejte asistenta o nový odkaz.")}</p>}
        {phase === "run" && (
          <p role="status">
            {tr("MCAD počítá model podle skriptu…")} <span data-script-work className="text-[#5b6673]">{step}</span>
          </p>
        )}
        {out && (
          <>
            <p role="status" className={out.ok ? "font-semibold text-[#176b3a]" : "font-semibold text-brand"}>
              {out.cancelled ? tr("Výpočet byl zastaven.") : out.ok ? tr("Skript proběhl bez chyby.") : tr("Skript neproběhl celý – co se nepovedlo, je v protokolu.")}
              {c && <span className="ml-2 font-normal text-[#5b6673]">{tr("hotovo {0} · varování {1} · chyby {2}", c.ok, c.warnings, c.errors)}</span>}
            </p>
            {out.files.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {out.files.map((f) => (
                  <Btn key={f.name} onClick={() => void writeSaved({ name: f.name, handle: null }, f.data as BlobPart, f.mime)}>
                    {tr("Uložit {0}", f.name)}
                  </Btn>
                ))}
              </div>
            )}
            <div className="flex gap-2" role="tablist">
              {(["log", "script"] as const).map((v) => (
                <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => (setView(v), setCopied(false))} className={`rounded-md px-3 py-1.5 text-[12.5px] max-sm:min-h-[44px] ${view === v ? "bg-[#e6ebf0] font-semibold" : "hover:bg-[#eef2f6]"}`}>
                  {v === "log" ? tr("Protokol") : tr("Skript")}
                </button>
              ))}
            </div>
            <pre tabIndex={0} className="max-h-[45vh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#dfe4ea] bg-[#f7f9fb] p-3 font-mono text-[12px]">
              {view === "log" ? out.text : job?.script}
            </pre>
            {sent !== null && <p className="text-[12px] text-[#5b6673]">{sent ? (shotOf(out).shot ? tr("Protokol a obrázek místa chyby, o který skript požádal, dostal asistent zpět.") : tr("Výsledek (jen tento protokol) dostal asistent zpět.")) : tr("Výsledek se asistentovi nevrátil sám – zkopírujte mu protokol.")}</p>}
          </>
        )}
        {phase !== "lost" && !out && <p className="text-[12px] text-[#5b6673]">{tr("Skript se počítá stranou: vaše otevřené dokumenty, soubory ani nastavení nevidí a nemění.")}</p>}
      </div>
    </Modal>
  );
}
