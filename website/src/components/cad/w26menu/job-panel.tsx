"use client";
/**
 * Vlna 26, AU26-06: panel „Zakázka a předání“. Záložky jdou postupem práce: Zakázka (začít, zadání, deník) → Podle předlohy →
 * Zdroje kót → Kontroly → Díry a válce → Předání. Panel nic nepočítá: každé tlačítko pošle tentýž textový příkaz jako agent
 * (`CMD` v cad/w26menu/panel-cmd.ts) přes `run` a ukáže jeho protokol česky / anglicky / německy s cestami v menu.
 * Na telefonu je to spodní list na výšku 70 % – model zůstává vidět.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { attachedFiles } from "@/cad/attached-files";
import { getLang, tr } from "@/cad/i18n";
import { JOB_KINDS, jobKindLabel, jobOf, journalOf, type JobKind } from "@/cad/job";
import { briefsOfLines } from "@/cad/w25a21j/brief-amend";
import { parseBriefLine } from "@/cad/w25gui/brief-check";
import { dimSourcesOf, stateName } from "@/cad/dim-source";
import type { CadDoc } from "@/cad/types";
import { UI } from "@/cad/w26menu/gui-advice-job";
import { CMD, dimRowsOf, readResult, strictText, type DimAction, type MeasureList, type PanelResult, type VerifyFormat, type VerifyScope } from "@/cad/w26menu/panel-cmd";
import { copyText } from "@/lib/clipboard";
import { cn } from "@/lib/cn";
import { CadIcon } from "../cad-icons";
import { reportGuiError } from "../gui-error-report";
import { Btn, Toggle } from "../ui";
import { closeJobPanel, openJobPanel, type JobTab } from "./store";
import { noteBug } from "@/cad/w28hlaseni/quiet";

type Props = { doc: CadDoc; tab: JobTab; run: (text: string) => Promise<string> };
type Do = (cmd: string, o?: { quiet?: boolean }) => Promise<PanelResult>;

const STRICT_KEY = "mn-cad-panel-strict";
const FIELD = "w-full rounded border border-[#cfd6de] bg-white px-2 py-1.5 text-[12.5px] outline-none focus:border-brand";
const TABS: { id: JobTab; label: () => string }[] = [
  { id: "job", label: UI.job },
  { id: "template", label: UI.template },
  { id: "dims", label: UI.sources },
  { id: "checks", label: UI.checks },
  { id: "lists", label: UI.lists },
  { id: "handover", label: UI.handover },
];

export function JobPanel({ doc, tab, run }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  /** výsledek patří záložce, kde vznikl – přepnutí záložky ho neukáže jako výsledek jiné akce */
  const [res, setRes] = useState<{ tab: JobTab; cmd: string; r: PanelResult } | null>(null);
  const [strict, setStrict] = useState(() => {
    try {
      return localStorage.getItem(STRICT_KEY) === "1";
    } catch (bug0) {
      noteBug(bug0, "job-panel.JobPanel");
      return false;
    }
  });
  const [except, setExcept] = useState("");
  const exec: Do = async (cmd, o) => {
    setBusy(cmd);
    if (!o?.quiet) setRes(null);
    let r: PanelResult;
    try {
      r = readResult(await run(strictText(cmd, strict, except)), tr("panelu Předání"));
    } catch (e) {
      r = { ok: false, files: [], lines: [{ level: "error", text: e instanceof Error ? e.message : String(e) }] };
    }
    setBusy(null);
    setRes({ tab, cmd, r });
    return r;
  };
  const shown = res && res.tab === tab ? res : null;
  return (
    <section
      data-job-panel={tab}
      data-busy={busy ? 1 : undefined}
      aria-label={tr("Zakázka a předání")}
      className="cad-okno-telo cad-male fixed inset-x-0 bottom-0 z-[60] flex h-[70vh] flex-col rounded-t-xl border border-[#cfd6de] bg-white text-[12.5px] text-[#26303b] shadow-2xl sm:inset-x-auto sm:bottom-9 sm:right-3 sm:top-[190px] sm:h-auto sm:w-[420px] sm:rounded-md"
    >
      <header className="flex items-center gap-2 border-b border-[#e3e8ee] px-3 py-1.5">
        <CadIcon name="table" tone="file" className="h-4 w-4" />
        <p className="flex-1 font-semibold">{tr("Zakázka a předání")}</p>
        <button type="button" data-job-close onClick={closeJobPanel} className="rounded p-1.5 text-[#6b7785] hover:bg-[#eef2f6]" aria-label={tr("Zavřít")}>
          <CadIcon name="x" className="h-4 w-4" />
        </button>
      </header>
      <nav role="tablist" className="grid shrink-0 grid-cols-3 gap-1 border-b border-[#e3e8ee] px-2 py-1">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={t.id === tab} data-job-tab={t.id} onClick={() => openJobPanel(t.id)} className={cn("min-h-[30px] truncate rounded px-1.5 py-1 text-[12px]", t.id === tab ? "bg-brand text-white" : "hover:bg-[#eef2f6]")}>
            {t.label()}
          </button>
        ))}
      </nav>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {tab === "job" && <JobTabView doc={doc} go={exec} busy={!!busy} />}
        {tab === "template" && <TemplateTab doc={doc} go={exec} busy={!!busy} />}
        {tab === "dims" && <DimsTab doc={doc} go={exec} busy={!!busy} />}
        {tab === "checks" && <ChecksTab doc={doc} go={exec} busy={!!busy} />}
        {tab === "lists" && <ListsTab go={exec} busy={!!busy} />}
        {tab === "handover" && <HandoverTab doc={doc} go={exec} busy={!!busy} message={shown?.r.message} />}
        {busy && (
          <p role="status" data-job-busy className="rounded bg-[#eef2f6] px-2 py-1.5">
            {tr("Pracuji… výpočet jde zrušit tlačítkem u ukazatele výpočtu.")}
          </p>
        )}
        {shown && !busy && <ResultView r={shown.r} />}
      </div>
      <footer className="shrink-0 border-t border-[#e3e8ee] px-3 py-1">
        <span data-job-strict>
          <Toggle
            label={tr("Přísný režim")}
            hint={tr("první varování nebo chyba akci zastaví a dokument zůstane beze změny")}
            checked={strict}
            onChange={(v) => {
              setStrict(v);
              try {
                localStorage.setItem(STRICT_KEY, v ? "1" : "0");
              } catch (bug0) {
                noteBug(bug0, "job-panel.JobPanel.2");
                /* soukromé okno */
              }
            }}
          />
        </span>
        {strict && <input value={except} onChange={(e) => setExcept(e.target.value)} data-job-except placeholder={tr("výjimky (kódy hlášek, nepovinné): hole., drawing.overlap")} aria-label={tr("Výjimky přísného režimu")} className={cn(FIELD, "mb-1")} />}
      </footer>
    </section>
  );
}

/* ───────────────────────── společné kousky ───────────────────────── */

function Box({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-2 rounded border border-[#e3e8ee] p-2.5">
      <p className="font-semibold">{title}</p>
      {hint && <p className="text-[11.5px] leading-snug text-[#6b7785]">{hint}</p>}
      {children}
    </div>
  );
}
function Act({ id, children, ...p }: { id: string; children: ReactNode; onClick: () => void; disabled?: boolean; primary?: boolean; danger?: boolean; title?: string }) {
  return (
    <span data-job-act={id} className="inline-block">
      <Btn {...p} className="min-h-[34px]">
        {children}
      </Btn>
    </span>
  );
}
const TONE = { error: "border-brand/30 bg-brand/10 text-brand-600", warn: "border-amber-500/40 bg-amber-500/10 text-amber-900", ok: "border-emerald-600/25 bg-emerald-50 text-emerald-900", note: "border-[#e3e8ee] bg-[#f7f9fb] text-[#4a5664]" } as const;
const MARK = { error: "✗", warn: "⚠", ok: "✓", note: "ℹ" } as const;

function ResultView({ r }: { r: PanelResult }) {
  const notes = r.lines.filter((x) => x.level === "note");
  // výsledek je pod formulářem záložky – po doběhnutí ho ukázat (u dlouhé záložky Kontroly by zůstal mimo okno)
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void box.current?.scrollIntoView({ block: "nearest" }); // novější Chromium vrací Promise – efekt ji nesmí vrátit
  }, [r]);
  const main = r.lines.filter((x) => x.level !== "note");
  const row = (x: PanelResult["lines"][number], i: number) => (
    <div key={i} data-job-line={x.level} className={cn("break-words rounded border px-2 py-1.5", TONE[x.level])}>
      <span className="font-semibold">{MARK[x.level]}</span> {x.text}
      {x.more && (
        <details className="mt-1" open={x.more.split("\n").length <= 14}>
          <summary className="cursor-pointer text-[11.5px]">{tr("Podrobnosti")}</summary>
          <pre className="mt-1 whitespace-pre-wrap break-words font-sans text-[11.5px] leading-snug">{x.more}</pre>
        </details>
      )}
    </div>
  );
  return (
    <div ref={box} data-job-result={r.ok ? "ok" : "error"} role="status" aria-live="polite" className="space-y-1.5">
      {main.slice(0, 60).map(row)}
      {main.length > 60 && <p>{tr("a dalších {0} řádků", main.length - 60)}</p>}
      {!main.length && !notes.length && <p>{tr("Hotovo, bez hlášení.")}</p>}
      {r.files.length > 0 && <p data-job-files>{tr("Uložené soubory: {0}", r.files.join(", "))}</p>}
      {notes.length > 0 && (
        <details open={!main.length || notes.length <= 6}>
          <summary className="cursor-pointer text-[11.5px] text-[#6b7785]">{tr("Poznámky ({0})", notes.length)}</summary>
          <div className="mt-1 space-y-1">{notes.slice(0, 40).map(row)}</div>
        </details>
      )}
    </div>
  );
}

/** soubor z disku → přiložený soubor příkazů (jen v paměti karty); vrací název pro příkaz */
async function attach(f: File): Promise<string> {
  attachedFiles.add({ name: f.name, mime: f.type || "application/octet-stream", data: new Uint8Array(await f.arrayBuffer()) });
  return f.name;
}
function FilePick({ id, label, accept, value, onPick }: { id: string; label: string; accept?: string; value: string; onPick: (name: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState("");
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Btn onClick={() => ref.current?.click()}>{label}</Btn>
      <input
        ref={ref}
        type="file"
        accept={accept}
        className="hidden"
        data-job-file={id}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) attach(f).then((n) => (setErr(""), onPick(n)), (x: unknown) => (reportGuiError("console.job-attach", x), setErr(tr("Soubor „{0}“ se nepodařilo načíst.", f.name) + ` ${x instanceof Error ? x.message : ""}`)));
        }}
      />
      <span className="min-w-0 break-all text-[11.5px] text-[#4a5664]">{value || tr("žádný soubor")}</span>
      {err && <span className="w-full text-brand">{err}</span>}
    </div>
  );
}

/* ───────────────────────── záložky ───────────────────────── */

const dateTime = (iso: string) => new Date(iso).toLocaleString(getLang(), { dateStyle: "short", timeStyle: "short" });

function JobTabView({ doc, go, busy }: { doc: CadDoc; go: Do; busy: boolean }) {
  const job = jobOf(doc);
  const log = journalOf(doc); // i deník, který si vedlo CLI samo (KT28-20)
  const active = !!job && !job.ended;
  const [kind, setKind] = useState<JobKind>(doc.kind === "assembly" ? "assembly" : "model");
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [amend, setAmend] = useState("");
  // bez memo: engine zapisuje do deníku téhož objektu zakázky
  const texts = briefsOfLines((job?.journal ?? []).map((e) => e.src ?? e.cmd), parseBriefLine).texts;
  return (
    <>
      {job && (
        <div data-job-state={active ? "active" : "ended"} className="rounded border border-[#e3e8ee] bg-[#f7f9fb] px-2.5 py-2">
          <p className="font-semibold">
            {job.title || doc.name} · {jobKindLabel(job.kind)}
          </p>
          <p className="text-[11.5px] text-[#6b7785]">
            {job.id} · {tr("začata {0}", dateTime(job.started))}
            {job.ended ? ` · ${tr("ukončena {0}", dateTime(job.ended))}` : ""}
          </p>
          {job.blocked && <p className="mt-1 text-brand">{tr("Blokováno: {0}", job.blocked.reason)}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            <Act id="status" disabled={busy} onClick={() => void go(CMD.status())}>
              {tr("Stav zakázky")}
            </Act>
            {active && (
              <Act id="end" disabled={busy} danger onClick={() => void go(CMD.end())}>
                {tr("Ukončit zakázku")}
              </Act>
            )}
          </div>
        </div>
      )}
      {!active && (
        <Box title={tr("Začít zakázku")} hint={tr("Zakázka vede deník všech kroků a při předání porovná model a výkres se zadáním. Začněte ji před modelováním.")}>
          <label className="block">
            {tr("Druh práce")}
            <select data-job-kind value={kind} onChange={(e) => setKind(e.target.value as JobKind)} className={FIELD}>
              {JOB_KINDS.map((k) => (
                <option key={k} value={k}>
                  {jobKindLabel(k)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            {tr("Název (nepovinný)")}
            <input data-job-title value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} className={FIELD} />
          </label>
          {(doc.features.length > 0 || !!doc.components?.length) && <p data-job-late className="text-[11.5px] text-amber-800">{tr("Model už existuje: deník začne až teď a původ dřívějších kroků se při předání nedoloží.")}</p>}
          <Act id="start" primary disabled={busy} onClick={() => void go(CMD.start(kind, title))}>
            {tr("Začít zakázku")}
          </Act>
        </Box>
      )}
      {active && (
        <Box title={tr("Zadání")} hint={tr("Napište nebo vložte zadání přesně tak, jak přišlo. Předání podle něj zkontroluje každý rozměr.")}>
          {texts.length > 0 && (
            <ul data-job-briefs={texts.length} className="list-disc space-y-0.5 pl-4 text-[11.5px]">
              {texts.map((t, i) => (
                <li key={i} className="break-words">
                  {t}
                </li>
              ))}
            </ul>
          )}
          <textarea data-job-brief value={brief} rows={3} onChange={(e) => setBrief(e.target.value)} aria-label={tr("Text zadání")} placeholder={tr("Deska 80 × 50 × 10, díra Ø8 skrz…")} className={FIELD} />
          <Act id="brief" primary={!texts.length} disabled={busy || !brief.trim()} onClick={() => void go(CMD.brief(brief)).then((r) => r.ok && setBrief(""))}>
            {texts.length ? tr("Nahradit zadání") : tr("Zapsat zadání")}
          </Act>
          {texts.length > 0 && (
            <>
              <textarea data-job-amend value={amend} rows={2} onChange={(e) => setAmend(e.target.value)} aria-label={tr("Doplněk zadání")} placeholder={tr("Dodatečný pokyn zákazníka – původní zadání platí dál")} className={FIELD} />
              <Act id="amend" primary disabled={busy || !amend.trim()} onClick={() => void go(CMD.amend(amend)).then((r) => r.ok && setAmend(""))}>
                {tr("Doplnit zadání")}
              </Act>
            </>
          )}
        </Box>
      )}
      {log && (
        <details data-job-journal={log.journal.length} className="rounded border border-[#e3e8ee] p-2.5">
          <summary className="cursor-pointer font-semibold">{tr("Deník ({0})", log.journal.length + (log.dropped ?? 0))}</summary>
          <ol className="mt-1.5 max-h-52 space-y-0.5 overflow-y-auto text-[11.5px]">
            {[...log.journal]
              .slice(-200)
              .reverse()
              .map((e, i) => (
                <li key={i} className="flex gap-1.5">
                  <span className={e.result === "error" || e.result === "stop" ? "text-brand" : e.result === "warn" ? "text-amber-700" : "text-emerald-700"}>{e.result === "error" || e.result === "stop" ? "✗" : e.result === "warn" ? "⚠" : "✓"}</span>
                  <span className="shrink-0 text-[#6b7785]">{dateTime(e.at)}</span>
                  <code className="min-w-0 break-words font-mono text-[11px]">{e.cmd}</code>
                </li>
              ))}
          </ol>
          <div className="mt-2">
            <Act id="journal" disabled={busy} onClick={() => void go(CMD.journal())}>
              {tr("Uložit deník do souboru")}
            </Act>
          </div>
        </details>
      )}
    </>
  );
}

function TemplateTab({ doc, go, busy }: { doc: CadDoc; go: Do; busy: boolean }) {
  const [file, setFile] = useState("");
  const name = file || doc.reference?.name || "";
  const step2 = !!doc.reference && doc.features.length > 0;
  return (
    <Box
      title={tr("Podle výkresu zákazníka")}
      hint={step2 ? tr("Předloha je načtená a model existuje: tlačítko teď porovná kóty s předlohou jednu po druhé.") : tr("Vyberte výkres zákazníka. MCAD ho načte a sepíše jeho kóty, pak díl vymodelujte a klikněte na totéž tlačítko znovu – porovná se kóta po kótě.")}
    >
      <FilePick id="template" label={tr("Vybrat výkres…")} accept=".dxf,.dwg,.pdf,.png,.jpg,.jpeg" value={name} onPick={setFile} />
      <div className="flex flex-wrap gap-2">
        <Act id="redraw" primary disabled={busy || !name} onClick={() => void go(CMD.redraw(name))} title={tr("model, kontrolní výkres a protokol 1 : 1")}>
          {tr("Překreslit")}
        </Act>
        <Act id="modelfrom" disabled={busy || !name} onClick={() => void go(CMD.modelFrom(name))} title={tr("jen model a kontrola jeho rozměrů")}>
          {tr("Vymodelovat")}
        </Act>
      </div>
      {doc.reference && <p className="text-[11.5px] text-[#6b7785]">{tr("Tabulka položek předlohy je v okně výkresu › Kontrola podle předlohy.")}</p>}
    </Box>
  );
}

const DIM_ACTIONS: { v: DimAction; l: () => string; ask?: () => string }[] = [
  { v: "user", l: () => tr("Zadal uživatel"), ask: () => tr("kdo a kdy") },
  { v: "derived", l: () => tr("Odvozeno výpočtem"), ask: () => tr("výpočet, např. z P3 − P5") },
  { v: "customer", l: () => tr("Doplní zákazník") },
  { v: "customer-tol", l: () => tr("Doplní zákazník – jen toleranci") },
  { v: "customer-pos", l: () => tr("Doplní zákazník – jen toleranci polohy") },
  { v: "estimate", l: () => tr("Odhad se souhlasem"), ask: () => tr("kdo souhlasil a kdy") },
  { v: "change", l: () => tr("Záměrná změna"), ask: () => tr("50→45, důvod, kdo") },
  { v: "clear", l: () => tr("Zrušit zapsaný zdroj") },
];

function DimsTab({ doc, go, busy }: { doc: CadDoc; go: Do; busy: boolean }) {
  const [rows, setRows] = useState<ReturnType<typeof dimRowsOf> | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [act, setAct] = useState<DimAction>("customer");
  const [text, setText] = useState("");
  const sheets = doc.drawings ?? [];
  const multi = sheets.length > 1;
  const read = (r: PanelResult) => setRows(dimRowsOf(r.lines.map((x) => x.more ?? "").join("\n"), multi));
  const load = () => go(CMD.dimSources()).then(read);
  const ask = DIM_ACTIONS.find((x) => x.v === act)?.ask;
  const save = async (ann: string, sheet?: string) => {
    const n = sheet ? sheets.findIndex((s) => s.name === sheet) + 1 : 0;
    const r = await go(`${n > 0 ? `${CMD.sheet(n)}\n` : ""}${CMD.dimSource(ann, act, text)}`);
    if (!r.ok) return;
    setPick(null);
    setText("");
    read(await go(CMD.dimSources(), { quiet: true }));
  };
  return (
    <Box title={tr("Zdroje kót")} hint={tr("U každé kóty je vidět, odkud její hodnota je. Kótě bez zdroje ho zapište – jinak výkres nepůjde předat jako hotový.")}>
      {!sheets.length && <p className="text-amber-800">{tr("Dokument zatím nemá výkres – vytvořte ho tlačítkem Nový výkres.")}</p>}
      <Act id="dims" primary={!rows} disabled={busy || !sheets.length} onClick={() => void load()}>
        {rows ? tr("Načíst znovu") : tr("Vypsat zdroje kót")}
      </Act>
      {rows && (
        <ul data-dim-rows={rows.length} className="max-h-64 space-y-1 overflow-y-auto">
          {rows.map((x) => {
            const id = `${x.sheet ?? ""}|${x.ann}`;
            return (
              <li key={id} data-dim-row={x.ann} data-dim-open={x.open ? 1 : undefined} className={cn("rounded border px-2 py-1", x.open ? "border-amber-400 bg-amber-50" : "border-[#e3e8ee]")}>
                <button type="button" className="min-h-[30px] w-full text-left" onClick={() => setPick(pick === id ? null : id)} aria-expanded={pick === id}>
                  <span className="font-mono text-[11px] text-[#6b7785]">{x.sheet ? `${x.sheet} · ` : ""}{x.ann}</span> {x.text}
                </button>
                {pick === id && (
                  <div className="space-y-1.5 pb-1">
                    <select data-dim-action value={act} onChange={(e) => setAct(e.target.value as DimAction)} aria-label={tr("Zdroj kóty")} className={FIELD}>
                      {DIM_ACTIONS.map((a) => (
                        <option key={a.v} value={a.v}>
                          {a.l()}
                        </option>
                      ))}
                    </select>
                    {ask && <input data-dim-text value={text} onChange={(e) => setText(e.target.value)} placeholder={ask()} aria-label={ask()} className={FIELD} />}
                    <Act id="dimset" primary disabled={busy || (!!ask && !text.trim())} onClick={() => void save(x.ann, x.sheet)}>
                      {tr("Zapsat zdroj")}
                    </Act>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Box>
  );
}

function ChecksTab({ doc, go, busy }: { doc: CadDoc; go: Do; busy: boolean }) {
  const asm = doc.kind === "assembly";
  const empty = asm ? !doc.components?.length : !doc.features.length;
  const [step, setStep] = useState(false);
  const [fmt, setFmt] = useState<VerifyFormat>("pdf");
  const [scope, setScope] = useState<VerifyScope>("active");
  const [file, setFile] = useState("");
  const [url, setUrl] = useState("");
  const [pass, setPass] = useState("");
  const [out, setOut] = useState("");
  const [journal, setJournal] = useState("");
  return (
    <>
      <Box title={asm ? tr("Tělesa sestavy") : tr("Těleso dílu")} hint={tr("Úplná kontrola geometrie jádrem, i nad 400 ploch. U složitých dílů trvá desítky sekund.")}>
        <label className="flex min-h-[30px] items-center gap-2">
          <input type="checkbox" data-check-step checked={step} onChange={(e) => setStep(e.target.checked)} /> {tr("i soubor STEP přečtený zpět")}
        </label>
        <div className="flex flex-wrap gap-2">
          <Act id="exact" primary disabled={busy || empty} onClick={() => void go(CMD.exact(step))}>
            {step ? tr("Zkontrolovat přesně i soubor STEP") : tr("Zkontrolovat těleso přesně")}
          </Act>
          {asm && (
            <Act id="asmcheck" primary disabled={busy || empty} onClick={() => void go(CMD.assembly())} title={tr("vazby, kolize, neukotvené a neplatné díly")}>
              {tr("Zkontrolovat sestavu")}
            </Act>
          )}
        </div>
      </Box>
      <Box title={tr("Výstup výkresu")} hint={tr("Soubor výkresu se přečte zpět a porovná s listem – kóty, texty, značky a čáry.")}>
        <div className="flex flex-wrap gap-2">
          <select data-verify-format value={fmt} onChange={(e) => setFmt(e.target.value as VerifyFormat)} aria-label={tr("Formát")} className={cn(FIELD, "!w-auto")}>
            {(["pdf", "dxf", "dwg", "svg"] as const).map((x) => (
              <option key={x} value={x}>
                {x.toUpperCase()}
              </option>
            ))}
          </select>
          <select data-verify-scope value={scope} onChange={(e) => setScope(e.target.value as VerifyScope)} aria-label={tr("Listy")} className={cn(FIELD, "!w-auto")}>
            <option value="active">{tr("otevřený list")}</option>
            <option value="all">{tr("všechny listy výkresu")}</option>
            <option value="doc">{tr("všechny výkresy dokumentu")}</option>
          </select>
        </div>
        <FilePick id="verify" label={tr("Hotový soubor… (nepovinné)")} accept=".pdf,.dxf,.dwg,.svg,.zip" value={file} onPick={setFile} />
        <Act id="outcheck" primary disabled={busy || !doc.drawings?.length} title={doc.drawings?.length ? undefined : tr("Dokument zatím nemá výkres – vytvořte ho tlačítkem Nový výkres.")} onClick={() => void go(CMD.verifyOutput(file ? "" : fmt, scope, file))}>
          {tr("Ověřit výstup výkresu")}
        </Act>
      </Box>
      <Box title={tr("Sdílený odkaz")} hint={tr("Otevře odkaz jako příjemce a řekne, co uvidí a do kdy platí. Prázdné pole = poslední sdílený odkaz.")}>
        <input data-check-url value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" aria-label={tr("Odkaz nebo kód")} className={FIELD} />
        <input data-check-pass value={pass} onChange={(e) => setPass(e.target.value)} placeholder={tr("heslo (jen u chráněného odkazu)")} aria-label={tr("Heslo odkazu")} className={FIELD} />
        <Act id="linkcheck" primary disabled={busy} onClick={() => void go(CMD.verifyLink(url, pass))}>
          {tr("Ověřit odkaz")}
        </Act>
      </Box>
      <Box title={tr("Původ dílu")} hint={tr("Deník zakázky se přehraje v čisté relaci a výsledek se porovná s modelem. S vybraným souborem ověří hotový výstup.")}>
        <FilePick id="origin-out" label={tr("Výstup… (nepovinné)")} accept=".step,.stp,.pdf,.dxf,.mcad,.mncad" value={out} onPick={setOut} />
        {out && <FilePick id="origin-journal" label={tr("Deník…")} accept=".txt,.mcad,.mncad" value={journal} onPick={setJournal} />}
        <Act id="origin" primary disabled={busy || (!out && !journalOf(doc))} title={journalOf(doc) ? undefined : tr("Dokument nemá zakázku – deník začíná tlačítkem Začít zakázku.")} onClick={() => void go(CMD.origin(out, journal))}>
          {tr("Ověřit původ")}
        </Act>
        {!journalOf(doc) && !out && <p className="text-[11.5px] text-[#6b7785]">{tr("Dokument nemá zakázku – deník začíná tlačítkem Začít zakázku.")}</p>}
      </Box>
    </>
  );
}

const LISTS: { v: MeasureList; l: () => string }[] = [
  { v: "holes", l: () => tr("Díry") },
  { v: "cylinders", l: () => tr("Válce") },
  { v: "datums", l: () => tr("Pomocné prvky") },
  { v: "body", l: () => tr("Těleso") },
];
function ListsTab({ go, busy }: { go: Do; busy: boolean }) {
  return (
    <Box title={tr("Změřit najednou")} hint={tr("Vypíše všechny díry (průměr, hloubka, osa, střed), vnější válce, nebo pomocné osy, body a souřadné systémy.")}>
      <div className="flex flex-wrap gap-2">
        {LISTS.map((x) => (
          <Act key={x.v} id={`measure-${x.v}`} disabled={busy} onClick={() => void go(CMD.measure(x.v))}>
            {x.l()}
          </Act>
        ))}
      </div>
    </Box>
  );
}

function HandoverTab({ doc, go, busy, message }: { doc: CadDoc; go: Do; busy: boolean; message?: string }) {
  const job = jobOf(doc);
  const blocked = job && !job.ended ? job.blocked : undefined;
  const last = dimSourcesOf(doc).handover;
  const [o, setO] = useState({ pdf: true, step: false, link: false });
  const [reason, setReason] = useState("");
  const [copied, setCopied] = useState("");
  const noJob = !job || !!job.ended;
  return (
    <>
      {noJob && (
        <p className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-amber-900">
          {tr("Dokument nemá otevřenou zakázku: předání nedoloží původ a nevyjde jako hotové.")}{" "}
          <button type="button" className="underline" onClick={() => openJobPanel("job")}>
            {tr("Začít zakázku")}
          </button>
        </p>
      )}
      {last && (
        <p data-handover-state={last.state} className="rounded border border-[#e3e8ee] bg-[#f7f9fb] px-2 py-1.5">
          {tr("Poslední předání {0}: {1}, otevřených bodů {2}", dateTime(last.at), stateName(last.state), last.open)}
        </p>
      )}
      {blocked ? (
        <Box title={tr("Zakázka je blokovaná")} hint={blocked.reason}>
          <Act id="unblock" primary disabled={busy} onClick={() => void go(CMD.unblock())}>
            {tr("Zrušit blokaci a předat")}
          </Act>
        </Box>
      ) : (
        <>
          <Box title={tr("Předat výsledek")} hint={tr("Zkontroluje model, výkres a zadání, vytvoří zvolené soubory a sestaví předávací zprávu.")}>
            {(
              [
                ["pdf", tr("PDF výkres")],
                ["step", tr("STEP model")],
                ["link", tr("sdílený odkaz")],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className="flex min-h-[30px] items-center gap-2">
                <input type="checkbox" data-deliver={k} checked={o[k]} onChange={(e) => setO({ ...o, [k]: e.target.checked })} /> {l}
              </label>
            ))}
            <Act id="deliver" primary disabled={busy} onClick={() => void go(CMD.deliver(o))}>
              {tr("Předat")}
            </Act>
          </Box>
          <Box title={tr("Nejde dokončit?")} hint={tr("Zakázka se označí jako blokovaná a výstupy se nevydají, dokud blokaci nezrušíte.")}>
            <textarea data-job-reason rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tr("co chybí, např. výkres protikusu od zákazníka")} aria-label={tr("Důvod blokace")} className={FIELD} />
            <Act id="block" danger disabled={busy || !reason.trim()} onClick={() => void go(CMD.block(reason)).then((r) => r.handover && setReason(""))}>
              {tr("Označit jako blokované")}
            </Act>
          </Box>
        </>
      )}
      {message && (
        <Box title={tr("Předávací zpráva")}>
          <pre data-handover-message className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words rounded bg-[#f7f9fb] p-2 font-sans text-[12px]">
            {message}
          </pre>
          <Act id="copymsg" onClick={() => void copyText(message).then((ok) => setCopied(ok ? tr("Zpráva zkopírována.") : tr("Kopírování se nezdařilo.")))}>
            {tr("Kopírovat zprávu")}
          </Act>
          {copied && <span className="ml-2">{copied}</span>}
        </Box>
      )}
    </>
  );
}
