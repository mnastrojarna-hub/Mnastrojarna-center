"use client";
/** Společné části oken Pneumatika a Hydraulika (vlna 28, LT28-02 a LT28-03): průběžný výpočet ve vlákně, výsledek a sled kroků. */
import { useEffect, useState } from "react";
import { tr } from "@/cad/i18n";
import { CadCancelled } from "@/cad/kernel-client";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { stepText, type Step } from "@/cad/w28pneu/steps";
import type { PneuView } from "@/cad/w28pneu/view";
import { ProofBox, VerdictBox } from "./sim-verdict";
import { Btn, Toggle } from "./ui";

export type Answer = { view: PneuView | null; err: string | null; busy: boolean };
type Err = { err: string };
/** výsledek patří k řádku, ze kterého vznikl; starší výpočet se při změně zadání ukončí */
export function useAnswer<C>(cmd: C | null, line: string, ask: (cmd: C, signal: AbortSignal) => Promise<PneuView>, place: string): Answer {
  const [got, setGot] = useState<{ line: string; out: PneuView | Err } | null>(null);
  useEffect(() => {
    if (!cmd) return;
    const stop = new AbortController();
    const wait = setTimeout(() => {
      ask(cmd, stop.signal).then(
        (out) => setGot({ line, out }),
        (e: unknown) => {
          if (e instanceof CadCancelled) return;
          noteBug(e, place);
          setGot({ line, out: { err: (e as Error).message.replace(/^[^:]+: /, "") } });
        },
      );
    }, 250);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [cmd, line, ask, place]);
  if (!cmd || !got) return { view: null, err: null, busy: !!cmd };
  return "err" in got.out ? { view: null, err: got.out.err, busy: got.line !== line } : { view: got.out, err: null, busy: got.line !== line };
}
/** závěr, tabulka, graf, předpoklady a zápis do protokolu; `mark` = předpona značek pro zkoušky */
export function AnswerView({ a, mark, line, graph, onGraph, run, top }: { a: Answer; mark: "pneu" | "hydro" | "system" | "flight" | "turbo" | "print"; /** řádek příkazu i se slovem graf */ line: string; graph: boolean; onGraph: (v: boolean) => void; run: (line: string) => unknown; /** závěr už okno ukazuje nahoře */ top?: boolean }) {
  const [sent, setSent] = useState("");
  const { view, err, busy } = a;
  const d = (s: string) => ({ [`data-${mark}-${s}`]: "" });
  return (
    <>
      {busy && !view && !err && <p className="mt-2 text-[12px] text-[#5b6776]">{tr("Počítám…")}</p>}
      {line && err && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{err}</p>}
      {line && view && (
        <div {...d("result")} className={busy ? "opacity-50" : ""}>
          {!top && <VerdictBox v={view.verdict} mark={d("verdict")} />}
          {!top && <ProofBox proof={view.proof} />}
          <Grid head={view.head} rows={view.rows} />
          {view.more?.map((t) => <section key={t.title} className="mt-2"><h4 className="text-[12px] font-semibold">{t.title}</h4><Grid head={t.head} rows={t.rows} /></section>)}
          {view.facts.length > 0 && <ul className="mt-1.5 space-y-0.5 text-[12px]">{view.facts.map((t, i) => <li key={i}>{t}</li>)}</ul>}
          {view.chart && <div {...d("chart")} className="mt-1.5 overflow-hidden rounded border border-[#dde3ea] [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: view.chart }} />}
          <ul className="mt-1.5 space-y-0.5 text-[11.5px] leading-snug text-[#5b6776]">{view.notes.map((t, i) => <li key={i}>{t}</li>)}</ul>
          {view.chart && <Toggle label={tr("Uložit i graf jako obrázek")} checked={graph} onChange={onGraph} />}
          <Btn className="mt-2 w-full" disabled={busy || sent === line} onClick={() => (setSent(line), void run(line))}>{sent === line ? tr("Zapsáno do protokolu") : tr("Zapsat do protokolu")}</Btn>
        </div>
      )}
    </>
  );
}
function Grid({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-[11.5px] tabular-nums">
        {head.length > 0 && <thead><tr>{head.map((h, i) => <th key={i} className={`border-b border-[#dde3ea] px-1.5 py-1 font-semibold ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>}
        <tbody>
          {rows.map((r, i) => <tr key={i} className="border-b border-[#edf1f5]">{r.map((c, k) => <td key={k} className={`px-1.5 py-1 align-top ${k ? "text-right" : "text-left text-[#5b6776]"}`}>{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
/** rozklad údajů, které většinou nejsou potřeba */
export function More({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="mt-1 border-t border-[#edf1f5] pt-1.5">
      <summary className="cursor-pointer text-[12px] font-medium max-sm:py-1.5">{title}</summary>
      <div className="grid grid-cols-2 gap-x-2">{children}</div>
    </details>
  );
}

export const IDS = "ABCDEF";
export const STEPS0: Step[] = [["A", true], ["B", true], ["B", false], ["A", false]].map(([id, out]) => ({ moves: [{ id: id as string, out: out as boolean }] }));
/** sled kroků klikáním a seznam válců; `fields` = pole jednoho válce */
export function StepEditor<C>({ mark, cyls, onCyls, seq, onSeq, fields }: { mark: "pneu" | "hydro"; cyls: C[]; onCyls: (c: C[]) => void; seq: Step[]; onSeq: (s: Step[]) => void; fields: (c: C, on: (p: Partial<C>) => void) => React.ReactNode }) {
  const [both, setBoth] = useState(false);
  const at = (id: string): boolean => seq.flatMap((s) => s.moves).filter((m) => m.id === id).at(-1)?.out ?? false;
  const push = (id: string, out: boolean) => {
    const last = seq.at(-1);
    onSeq(both && last && !last.moves.some((m) => m.id === id) ? [...seq.slice(0, -1), { moves: [...last.moves, { id, out }] }] : [...seq, { moves: [{ id, out }] }]);
  };
  return (
    <>
      <ol className="mt-2 flex flex-wrap items-center gap-1" {...{ [`data-${mark}-steps`]: seq.map(stepText).join(" ") }} aria-label={tr("Sled kroků")}>
        {seq.map((s, i) => (
          <li key={i} className="rounded border border-[#cfd6de] px-2 py-1 text-[12px] font-semibold tabular-nums">{stepText(s)}</li>
        ))}
        {seq.length > 0 && <li><button type="button" aria-label={tr("Smazat poslední krok")} className="min-h-8 min-w-8 text-[15px] text-[#6b7785] hover:text-brand" onClick={() => onSeq(seq.slice(0, -1))}>×</button></li>}
      </ol>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {cyls.map((_, i) => {
          const id = IDS[i];
          const out = !at(id);
          return <Btn key={id} className="!py-1 text-[12px] max-sm:!py-2" disabled={both && !!seq.at(-1)?.moves.some((m) => m.id === id)} onClick={() => push(id, out)}>{out ? tr("+ vysunout {0}", id) : tr("+ zasunout {0}", id)}</Btn>;
        })}
      </div>
      <Toggle label={tr("Přidat současně s posledním krokem")} checked={both} onChange={setBoth} />
      <ol className="mt-1 space-y-1.5">
        {cyls.map((c, i) => (
          <li key={i} {...{ [`data-${mark}-cylinder`]: IDS[i] }} className="rounded border border-[#dde3ea] px-2 py-1.5">
            <div className="flex items-center justify-between text-[12px]">
              <b>{tr("Válec {0}", IDS[i])}</b>
              {i > 0 && i === cyls.length - 1 && <button type="button" aria-label={tr("Odebrat válec {0}", IDS[i])} className="min-h-8 min-w-8 text-[15px] text-[#6b7785] hover:text-brand" onClick={() => {
                onCyls(cyls.slice(0, -1));
                onSeq(seq.map((s) => ({ moves: s.moves.filter((m) => m.id !== IDS[i]) })).filter((s) => s.moves.length));
              }}>×</button>}
            </div>
            <div className="grid grid-cols-2 gap-x-2">{fields(c, (p) => onCyls(cyls.map((q, k) => (k === i ? { ...q, ...p } : q))))}</div>
          </li>
        ))}
      </ol>
      {cyls.length < IDS.length && <Btn className="mt-1.5 w-full !py-1 text-[12px] max-sm:!py-2" onClick={() => onCyls([...cyls, { ...cyls[cyls.length - 1] }])}>{tr("+ další válec")}</Btn>}
    </>
  );
}
