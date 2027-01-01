"use client";
/**
 * Panel Soustava (vlna 28, LT28-06): seznam prvků, schéma bloků, cíl a mez, výsledek s grafy. Ze seznamu se složí příkaz
 * `soustava …` a počítá se z něj ve vlákně (w28soustava/) – okno i text proto dají vždy totéž.
 */
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { getLang, tr } from "@/cad/i18n";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { EXAMPLES, exampleLine, exampleName, formLine, GROUPS, kindLabel, newRow, openLine, say, signalsOf, type ExampleId, type Row, type Setup } from "@/cad/w28soustava/form";
import { id, SysError, type El } from "@/cad/w28soustava/model";
import { parseSystemLine, sampleOf, type SystemCmd } from "@/cad/w28soustava/parse";
import { schemeSvg } from "@/cad/w28soustava/picture";
import { askSystem } from "@/cad/w28soustava/view";
import { wordOf, type Word } from "@/cad/w28soustava/words";
import { AnswerView, More, useAnswer } from "./motion-answer";
import { ProofBox, VerdictBox } from "./sim-verdict";
import { Field, FloatPanel, inputCls, selectCls } from "./ui";

/** hmotnost z otevřeného dílu doplní aplikace */
export type Fill = (els: readonly El[]) => Promise<{ els: El[]; notes: string[] }>;

export function SystemPanel({ run, fill, onClose }: { run: (line: string) => unknown; fill: Fill; onClose: () => void }) {
  const [first] = useState(() => openLine(exampleLine("mass")));
  const [rows, setRows] = useState<Row[]>(first.rows);
  const [set, setSet] = useState<Setup>(first.setup);
  const [open, setOpen] = useState<number | null>(null);
  const [graph, setGraph] = useState(false);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 460 : Math.min(460, window.innerWidth - 16)));
  const patch = (k: number, p: Partial<Row>) => setRows((q) => q.map((r) => (r.id === k ? { ...r, ...p } : r)));
  const line = useDeferredValue(formLine(rows, set));

  const got = useMemo((): { cmd: SystemCmd | null; scheme?: string; err?: string; fix?: string; where?: string } => {
    try {
      const cmd = parseSystemLine(line);
      return { cmd, scheme: cmd ? schemeSvg(cmd.sys.els) : undefined };
    } catch (e) {
      if (!(e instanceof SysError)) noteBug(e, "system-panel.parse");
      const bad = e instanceof SysError ? e : null;
      const where = (bad?.where ?? "").replace(/^[^:]+(: |$)/, "");
      return { cmd: null, where, err: bad ? `${where}${where && ": "}${bad.what}` : (e as Error).message, fix: bad?.fix };
    }
  }, [line]);
  const ask = useCallback(
    async (cmd: SystemCmd, signal: AbortSignal) => {
      const f = cmd.sys.els.some((e) => e.k === "mass" && e.from) ? await fill(cmd.sys.els) : null;
      return askSystem({ cmd: f ? { ...cmd, sys: { ...cmd.sys, els: f.els }, notes: [...f.notes, ...cmd.notes] } : cmd, lang: getLang(), width: width - 24 }, signal);
    },
    [fill, width],
  );
  const a = useAnswer(got.cmd, line, ask, "system-panel.solve");
  const hit = got.where ?? a.err ?? "";
  const wrong = (r: Row) => !!r.name && new RegExp(`(^|[^\\p{L}\\d_])${r.name.replace(/\W/g, "\\$&")}([^\\p{L}\\d_]|$)`, "u").test(hit.split(":")[0]);
  const names = signalsOf(rows, wordOf);
  const pickEl = (e: React.MouseEvent) => {
    const name = (e.target as Element).closest("[data-block]")?.getAttribute("data-block");
    const r = name && rows.find((q) => id(q.name) === id(name));
    if (r) setOpen(r.id);
  };
  const input = (label: string, value: string, on: (v: string) => void, hint?: string, list?: boolean) => (
    <Field label={label} hint={hint}>
      <input className={inputCls} value={value} maxLength={400} spellCheck={false} autoCapitalize="off" list={list ? "system-signals" : undefined} onChange={(e) => on(e.target.value)} />
    </Field>
  );
  const goal = (p: Partial<Setup["goal"]>) => setSet((o) => ({ ...o, goal: { ...o.goal, ...p } }));
  const bound = (p: Partial<Setup["bound"]>) => setSet((o) => ({ ...o, bound: { ...o.bound, ...p } }));
  const svg = "mt-1.5 overflow-x-auto rounded border border-[#dde3ea] bg-white [&>svg]:mx-auto [&>svg]:h-auto [&_[data-block]]:cursor-pointer";
  return (
    <FloatPanel winId="system" title={tr("Soustava v čase")} tab={tr("Soustava")} icon="system" tone="tool" onClose={onClose} width={width}>
      <div data-system-panel data-system-state={got.err || a.err ? "error" : a.busy ? "busy" : a.view?.verdict.state} data-system-line={line} className={phone ? "max-h-[56vh] overflow-y-auto pr-1" : "max-h-[70vh] overflow-y-auto pr-1"}>
        <Field label={tr("Začít ukázkou")}>
          <select className={selectCls} value="" onChange={(e) => {
            const x = openLine(exampleLine(e.target.value as ExampleId));
            setRows(x.rows), setSet(x.setup), setOpen(null);
          }}>
            <option value="">{tr("vyberte soustavu, hodnoty pak upravíte…")}</option>
            {EXAMPLES.map((k) => <option key={k} value={k}>{exampleName(k)}</option>)}
          </select>
        </Field>
        {got.scheme && <div data-system-scheme onClick={pickEl} className={`${svg} ${phone ? "[&>svg]:max-w-none" : "[&>svg]:max-w-full"}`} dangerouslySetInnerHTML={{ __html: got.scheme }} />}
        {got.cmd && a.view && <div className={a.busy ? "opacity-50" : ""}><VerdictBox v={a.view.verdict} mark={{ "data-system-verdict": "" }} /><ProofBox proof={a.view.proof} /></div>}
        <ol className="mt-1.5 space-y-1">
          {rows.map((r) => {
            const kind = wordOf(r.text.trim().split(/\s+/)[0]);
            return (
              <li key={r.id} data-system-row={r.name} className={`rounded border ${wrong(r) ? "border-brand bg-brand/5" : "border-[#dde3ea]"}`}>
                <div className="flex items-stretch text-[12px]">
                  <button type="button" aria-expanded={open === r.id} className="flex min-h-9 min-w-0 flex-1 items-center gap-2 px-2 py-1 text-left max-sm:min-h-[44px]" onClick={() => setOpen(open === r.id ? null : r.id)}>
                    <b className="min-w-7 shrink-0">{r.name}</b>
                    <span className="min-w-0 flex-1 truncate">{r.text}</span>
                    <span aria-hidden className="shrink-0 text-[#8a95a3]">{open === r.id ? "▴" : "▾"}</span>
                  </button>
                  <button type="button" aria-label={tr("Odebrat {0}", r.name)} className="min-w-9 shrink-0 text-[15px] text-[#6b7785] hover:text-brand max-sm:min-w-[44px]" onClick={() => setRows((q) => q.filter((x) => x.id !== r.id))}>×</button>
                </div>
                {open === r.id && (
                  <div className="border-t border-[#edf1f5] px-2 pb-1.5">
                    <div className="grid grid-cols-[5.5rem_1fr] gap-x-2">
                      {input(tr("Jméno"), r.name, (name) => patch(r.id, { name }))}
                      <Field label={kind ? kindLabel(kind) : tr("Vzoreček")}>
                        <textarea className={`${inputCls} !h-auto resize-y`} rows={r.text.length > 90 ? 4 : r.text.length > 42 ? 2 : 1} value={r.text} maxLength={1000} spellCheck={false} autoCapitalize="off" onChange={(e) => patch(r.id, { text: e.target.value.replace(/\n/g, " ") })} />
                      </Field>
                    </div>
                    {kind && <p className="mt-0.5 text-[11px] leading-snug text-[#5b6776]">{tr("Vzor: {0}", sampleOf(kind))}</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        <select aria-label={tr("Přidat prvek")} value="" className={`${selectCls} mt-1.5`} onChange={(e) => {
          const r = newRow(e.target.value as Word, rows);
          setRows((q) => [...q, r]), setOpen(r.id);
        }}>
          <option value="">{tr("+ zdroj, regulátor, hmota, pružina, válec, motor…")}</option>
          {GROUPS().map((g) => <optgroup key={g.title} label={g.title}>{g.kinds.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}</optgroup>)}
        </select>
        <p className="mt-1 text-[11px] leading-snug text-[#5b6776]">{tr("Prvek bere signál jménem jiného prvku. U tělesa je .x poloha a .v rychlost, u válce .pa tlak, u motoru .i proud. Hmotnost z modelu: hmota díl \"Název\".")}</p>
        <datalist id="system-signals">{names.map((n) => <option key={n} value={n} />)}</datalist>
        <div className="mt-1.5 grid grid-cols-2 gap-x-2 border-t border-[#edf1f5] pt-1.5">
          {input(tr("Délka výpočtu"), set.time, (time) => setSet((o) => ({ ...o, time })))}
          {input(tr("Cíl: signál"), set.goal.s, (s) => goal({ s }), undefined, true)}
          {input(tr("Má dosáhnout"), set.goal.to, (to) => goal({ to }))}
          {input(tr("Nejpozději do"), set.goal.by, (by) => goal({ by }))}
        </div>
        <More title={tr("Tolerance, přejezd, mez a sledované signály")}>
          {input(tr("Tolerance ±"), set.goal.tol, (tol) => goal({ tol }), tr("prázdné = 2 %"))}
          {input(tr("Dovolený přejezd"), set.goal.over, (over) => goal({ over }))}
          {input(tr("Mez: signál"), set.bound.s, (s) => bound({ s }), undefined, true)}
          {input(tr("Nejvýš"), set.bound.max, (max) => bound({ max }))}
          {input(tr("Nejméně"), set.bound.min, (min) => bound({ min }))}
          {input(tr("Sledovat"), set.show, (show) => setSet((o) => ({ ...o, show })), tr("jména s mezerou, prázdné = hlavní"))}
        </More>
        {got.err && (
          <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">
            {got.err}
            {got.fix && <span className="block text-[#26303b]">{tr("Oprava: {0}", got.fix)}</span>}
          </p>
        )}
        <AnswerView a={a} mark="system" line={got.cmd ? `${line}${graph ? `; ${say("chart")}; ${say("scheme")}` : ""}` : ""} graph={graph} onGraph={setGraph} run={run} top />
      </div>
    </FloatPanel>
  );
}
