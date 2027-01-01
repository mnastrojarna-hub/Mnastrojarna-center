"use client";
/**
 * Okno Točivé stroje (vlna 28, SI28-08): vrtule, ventilátor, kompresory, turbína, čerpadlo a dvouproudový motor. Pole se skládají do řádku
 * `stroj …` (w28stroje/form.ts) a počítá se z něj ve vlákně; rozměry vrtule a ventilátoru jdou vzít i z otevřeného dílu.
 */
import { useCallback, useMemo, useState } from "react";
import { getLang, tr } from "@/cad/i18n";
import { fields, formLine, kinds, limits, start, type Cut, type FieldDef, type Form, type Kind, type Row, type Stage } from "@/cad/w28stroje/form";
import type { Part } from "@/cad/w28stroje/measure";
import { parseTurboLine, type GoalId, type TurboCmd } from "@/cad/w28stroje/parse";
import { askTurbo, type TurboView } from "@/cad/w28stroje/view";
import { AnswerView, More, useAnswer } from "./motion-answer";
import { Num } from "./props";
import { ProofBox, VerdictBox } from "./sim-verdict";
import { Btn, Field, FloatPanel, selectCls, Toggle } from "./ui";

/** povrch otevřeného dílu dodá aplikace, lopatky se v něm změří ve vlákně */
export type GetPart = () => Promise<Part>;
const grid = "grid grid-cols-2 gap-x-2";

/** pořadové číslo podoby dokumentu */
const stamps = new WeakMap<object, number>();
let count = 0;
const stamp = (doc: object): number => {
  if (!stamps.has(doc)) stamps.set(doc, ++count);
  return stamps.get(doc)!;
};

export function TurboPanel({ run, part, doc, onClose }: { run: (line: string) => unknown; part: GetPart; /** otevřený dokument: po jeho změně se lopatky měří znovu */ doc: object; onClose: () => void }) {
  const [kind, setKind] = useState<Kind>("prop");
  const [forms, setForms] = useState<Partial<Record<Kind, Form>>>({});
  const [graph, setGraph] = useState(false);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 460 : Math.min(460, window.innerWidth - 16)));
  const form = forms[kind] ?? start(kind);
  const put = (p: Partial<Form>) => setForms((o) => ({ ...o, [kind]: { ...(o[kind] ?? start(kind)), ...p } }));
  const line = formLine(kind, form);
  const read = useMemo((): { cmd: TurboCmd | null; err: string | null } => {
    try {
      return { cmd: parseTurboLine(line), err: null };
    } catch (e) {
      // neúplné zadání: věta bez názvu příkazu a bez vzoru zápisu
      return { cmd: null, err: (e as Error).message.replace(/^([^:]+: ){1,2}/, "").replace(/ – .*$/, "") };
    }
  }, [line]);
  const ask = useCallback(
    async (cmd: TurboCmd, signal: AbortSignal) => {
      const from = (cmd.k === "prop" || cmd.k === "fan") && cmd.blades.from ? await part() : undefined;
      return askTurbo({ line, part: from, lang: getLang(), width: width - 24 }, signal);
    },
    [line, part, width],
  );
  const got = useAnswer(read.cmd, form.from ? `${line}#${stamp(doc)}` : line, ask, "turbo-panel.solve");
  const a = read.err ? { view: null, err: read.err, busy: false } : got;
  const view = a.view as TurboView | null;

  const bladed = kind === "prop" || kind === "fan";
  const staged = kind === "axial" || kind === "turbine";
  const defs = fields(kind).filter((d) => !(form.from && ["D", "hub", "n"].includes(d.id)) && !(kind === "fan" && d.id === "dp" && !form.net) && !(kind === "engine" && !form.fly && ["h", "M", "x"].includes(d.id)));
  const num = (d: FieldDef) => <Num key={d.id} label={d.label} suffix={d.unit} length={false} value={form.num[d.id] ?? d.v} min={d.min} max={d.max} step={d.step ?? 1} onChange={(v) => put({ num: { ...form.num, [d.id]: v } })} />;
  const N = (label: string, suffix: string, v: number, on: (x: number) => void, o: { min?: number; max?: number; step?: number } = {}) => <Num label={label} suffix={suffix} length={false} min={0} step={1} value={v} onChange={on} {...o} />;
  const cut = (i: number, p: Partial<Cut>) => put({ cuts: form.cuts.map((c, k) => (k === i ? { ...c, ...p } : c)) });
  const stage = (i: number, p: Partial<Stage>) => put({ stages: form.stages.map((s, k) => (k === i ? { ...s, ...p } : s)) });
  const row = (title: string, r: Row, on: (r: Row) => void) => (
    <div className="mt-1">
      <b className="text-[11.5px]">{title}</b>
      <div className={grid}>
        {N(tr("Lopatek"), "", r.n, (n) => on({ ...r, n }), { min: 3, max: 300 })}
        {N(tr("Tětiva"), "mm", r.c, (c) => on({ ...r, c }))}
        {N(tr("Úhel na vstupu"), "°", r.in, (x) => on({ ...r, in: x }), { min: -80, max: 80 })}
        {N(tr("Úhel na výstupu"), "°", r.out, (x) => on({ ...r, out: x }), { min: -80, max: 80 })}
      </div>
    </div>
  );
  const drop = (label: string, on: () => void) => <button type="button" aria-label={label} className="min-h-8 min-w-8 text-[15px] text-[#6b7785] hover:text-brand max-sm:min-h-[44px] max-sm:min-w-[44px]" onClick={on}>×</button>;
  const card = "mt-1.5 rounded border border-[#dde3ea] px-2 py-1.5";
  const ls = limits(kind);
  const limit = ls.find((l) => l.id === form.limit.id);
  const state = a.busy ? "busy" : a.err ? "error" : view?.verdict.state;
  return (
    <FloatPanel winId="turbo" title={tr("Točivé stroje")} tab={tr("Stroje")} icon="turbo" tone="tool" onClose={onClose} width={width}>
      <div data-turbo-panel data-turbo-state={state} data-turbo-line={line} className={phone ? "max-h-[56vh] overflow-y-auto pr-1" : "max-h-[70vh] overflow-y-auto pr-1"}>
        <Field label={tr("Stroj")}>
          <select data-turbo-kind className={selectCls} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
            {kinds().map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </Field>
        {view && (
          <div className={a.busy ? "opacity-50" : ""}>
            <VerdictBox v={view.verdict} mark={{ "data-turbo-verdict": "" }} />
            <ProofBox proof={view.proof} />
            {view.picture && <div data-turbo-picture className="mt-1.5 overflow-hidden rounded border border-[#dde3ea] bg-white [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: view.picture }} />}
          </div>
        )}
        {bladed && <Toggle label={tr("Rozměry lopatek z otevřeného dílu")} checked={form.from} onChange={(from) => put({ from })} />}
        {kind === "fan" && <Toggle label={tr("Průtok najít podle odporu sítě")} checked={form.net} onChange={(net) => put({ net })} />}
        {kind === "engine" && <Toggle label={tr("Spočítat bod letu, ne jen návrh")} checked={form.fly} onChange={(fly) => put({ fly })} />}
        <div className={grid}>{defs.filter((d) => !d.more).map(num)}</div>
        {bladed && (
          <Field label={tr("Profil lopatky")}>
            <select className={selectCls} value={form.foil} onChange={(e) => put({ foil: e.target.value })}>
              {["clark-y", "4412", "0012"].map((v) => <option key={v} value={v}>{v === "clark-y" ? "Clark Y" : `NACA ${v}`}</option>)}
            </select>
          </Field>
        )}
        {bladed && !form.from && (
          <div data-turbo-cuts className={card}>
            <b className="text-[12px]">{tr("Lopatka od náboje ke špičce")}</b>
            {form.cuts.map((c, i) => (
              <div key={i} className="flex items-end gap-1">
                <div className="grid flex-1 grid-cols-3 gap-x-2">
                  {N(tr("Poloměr"), "%", c.r, (r) => cut(i, { r }), { max: 100, step: 5 })}
                  {N(tr("Tětiva"), "mm", c.c, (v) => cut(i, { c: v }), { step: 5 })}
                  {N(tr("Úhel"), "°", c.a, (v) => cut(i, { a: v }), { min: -30, max: 90 })}
                </div>
                {form.cuts.length > 1 && drop(tr("Odebrat řez {0}", i + 1), () => put({ cuts: form.cuts.filter((_, k) => k !== i) }))}
              </div>
            ))}
            <Btn className="mt-1 w-full !py-1 text-[12px] max-sm:!py-2" onClick={() => {
              const s = [...form.cuts].sort((x, y) => x.r - y.r);
              const [p, q] = [s.at(-2) ?? { ...s[0], r: 0 }, s.at(-1)!];
              put({ cuts: [...s.slice(0, -1), { r: Math.round((p.r + q.r) / 2), c: Math.round((p.c + q.c) / 2), a: Math.round((p.a + q.a) / 2) }, q] });
            }}>{tr("+ další řez")}</Btn>
          </div>
        )}
        {staged && form.stages.map((s, i) => (
          <div key={i} data-turbo-stage={i + 1} className={card}>
            <div className="flex items-center justify-between text-[12px]">
              <b>{tr("Stupeň {0}", i + 1)}</b>
              {form.stages.length > 1 && drop(tr("Odebrat stupeň {0}", i + 1), () => put({ stages: form.stages.filter((_, k) => k !== i) }))}
            </div>
            {N(tr("Kolikrát za sebou"), "×", s.times, (times) => stage(i, { times }), { min: 1, max: 30 })}
            {kind === "turbine" && row("Stator", s.stator, (stator) => stage(i, { stator }))}
            {row("Rotor", s.rotor, (rotor) => stage(i, { rotor }))}
            {kind === "axial" && row("Stator", s.stator, (stator) => stage(i, { stator }))}
          </div>
        ))}
        {staged && <Btn className="mt-1.5 w-full !py-1 text-[12px] max-sm:!py-2" onClick={() => put({ stages: [...form.stages, { ...form.stages.at(-1)!, times: 1 }] })}>{tr("+ další stupeň")}</Btn>}
        {kind === "radial" && <Toggle label={tr("Difuzor s lopatkami")} checked={form.vaned} onChange={(vaned) => put({ vaned })} />}
        <div className={grid}>
          <Field label={tr("Požadavek")}>
            <select data-turbo-limit className={selectCls} value={form.limit.id} onChange={(e) => put({ limit: { ...form.limit, id: e.target.value as GoalId | "" } })}>
              <option value="">{tr("bez požadavku")}</option>
              {ls.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </Field>
          {limit && N(tr("Hodnota"), limit.unit, form.limit.v, (v) => put({ limit: { ...form.limit, v } }))}
        </div>
        <More title={tr("Další údaje")}>
          {defs.filter((d) => d.more).map(num)}
          {(staged || kind === "radial") && (
            <Field label={tr("Plyn")}>
              <select className={selectCls} value={form.gas} onChange={(e) => put({ gas: e.target.value })}>
                <option value="vzduch">{tr("vzduch")}</option>
                <option value="spaliny">{tr("spaliny")}</option>
                <option value="argon">{tr("argon")}</option>
              </select>
            </Field>
          )}
          {kind === "fan" && <Toggle label={tr("Rozváděcí lopatky za kolem")} checked={form.guide} onChange={(guide) => put({ guide })} />}
        </More>
        {view?.tables.map((t) => (
          <details key={t.title} data-turbo-table className="mt-1 border-t border-[#edf1f5] pt-1.5">
            <summary className="cursor-pointer text-[12px] font-medium max-sm:py-1.5">{t.title}</summary>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] tabular-nums">
                <thead><tr>{t.head.map((h, i) => <th key={i} className="border-b border-[#dde3ea] px-1 py-1 text-right font-semibold">{h}</th>)}</tr></thead>
                <tbody>{t.rows.map((r, i) => <tr key={i} className="border-b border-[#edf1f5]">{r.map((c, k) => <td key={k} className="whitespace-nowrap px-1 py-1 text-right">{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </details>
        ))}
        {!!view?.hand.length && (
          <details data-turbo-hand className="mt-1 border-t border-[#edf1f5] pt-1.5">
            <summary className="cursor-pointer text-[12px] font-medium max-sm:py-1.5">{tr("Řádek pro další výpočty")}</summary>
            {view.hand.map((h) => <div key={h.line} className="mt-1 text-[11.5px]"><span className="text-[#5b6776]">{h.to}</span><code className="block select-all break-words rounded bg-[#f3f5f8] px-2 py-1">{h.line}</code></div>)}
          </details>
        )}
        <AnswerView a={a} mark="turbo" line={read.cmd ? `${line}${graph ? "; graf" : ""}` : read.err ? line : ""} graph={graph} onGraph={setGraph} run={run} top />
      </div>
    </FloatPanel>
  );
}
