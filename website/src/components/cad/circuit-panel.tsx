"use client";
/**
 * Panel Elektrický obvod (vlna 28, LT28-04 a LT28-05): seznam prvků s uzly a hodnotami, schéma, výsledky a graf. Ze seznamu se složí
 * příkaz `obvod …` a počítá se z něj (w28obvody/) – okno i text proto dají vždy totéž.
 */
import { useDeferredValue, useMemo, useState } from "react";
import { tr } from "@/cad/i18n";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { eng } from "@/cad/w28obvody/fmt";
import { CHOICES, example, exampleName, formLine, GROUPS, KINDS, newRow, rowName, rowText, TEXTS, type ExampleId, type FormKind, type Row, type Setup } from "@/cad/w28obvody/form";
import { CircuitError } from "@/cad/w28obvody/net";
import { parseCircuitLine } from "@/cad/w28obvody/parse";
import { schemeSvg, waveSvg } from "@/cad/w28obvody/picture";
import { solveCircuit } from "@/cad/w28obvody/solve";
import { balanceText, bodeText, circuitKv, circuitLimits, circuitWarning, elCells, elHead, judge, logicText, motorText, nodeCells, nodeHead, partText, statesText, wireText } from "@/cad/w28obvody/text";
import { n3 } from "@/cad/w28potrubi/text";
import { Num } from "./props";
import { ProofOf, VerdictBox } from "./sim-verdict";
import { Btn, Field, FloatPanel, inputCls, Segmented, selectCls, Toggle } from "./ui";

/** nejdelší výpočet při psaní; delší se dopočítá zápisem do protokolu */
const LIVE_MS = 1500;
const EXAMPLES: ExampleId[] = ["feed", "rc", "three", "dcmotor", "start3", "rectifier", "amp", "invert", "osc", "pid", "program"];

function Table({ head, rows, mark }: { head: string[]; rows: string[][]; mark: Record<string, string> }) {
  return (
    <div className="mt-2 overflow-x-auto" {...mark}>
      <table className="w-full text-[11.5px] tabular-nums">
        <thead>
          <tr>{head.map((h, i) => <th key={i} className={`border-b border-[#dde3ea] px-1.5 py-1 font-semibold ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => <tr key={i} className="border-b border-[#edf1f5]">{r.map((c, k) => <td key={k} className={`whitespace-nowrap px-1.5 py-1 align-top ${k ? "text-right" : "text-left text-[#5b6776]"}`}>{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

export function CircuitPanel({ run, onClose }: { run: (line: string) => unknown; onClose: () => void }) {
  const [first] = useState(() => example("feed"));
  const [rows, setRows] = useState<Row[]>(first.rows);
  const [set, setSet] = useState<Setup>(first.setup);
  const [open, setOpen] = useState<number | null>(null);
  const [sent, setSent] = useState(false);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 440 : Math.min(440, window.innerWidth - 16)));
  const patch = (id: number, p: Partial<Row>) => (setSent(false), setRows((q) => q.map((r) => (r.id === id ? { ...r, ...p } : r))));
  const setup = (p: Partial<Setup>) => (setSent(false), setSet((o) => ({ ...o, ...p })));
  const line = useDeferredValue(formLine(rows, set));

  const out = useMemo(() => {
    let net;
    try {
      net = parseCircuitLine(line)!.net;
      const r = solveCircuit(net, { ms: LIVE_MS });
      return { net, r, scheme: schemeSvg(net, { width: width - 34 }), wave: waveSvg(r, [], { width: 420, height: 190 }) };
    } catch (e) {
      if (!(e instanceof CircuitError)) noteBug(e, "circuit-panel.solve");
      const bad = e instanceof CircuitError ? e : null;
      const where = (bad?.where ?? "").replace(/^[^:]+: /, "");
      return { net, scheme: net?.els.length ? schemeSvg(net, { width: width - 34 }) : null, where, err: bad ? `${where}: ${bad.what}` : (e as Error).message, fix: bad?.fix };
    }
  }, [line, width]);
  const v = out.r ? judge(out.r) : null;
  const wrong = (r: Row) => !!out.where?.split(/[,\s]+/).some((w) => w === rowName(r) || w.startsWith(`${rowName(r)}.`));

  const edit = (r: Row) => {
    const k = KINDS[r.kind];
    const label = (i: number) => (k.pins ? k.pins()[i] : r.kind === "T" ? [tr("Primár +"), tr("Primár −"), tr("Sekundár +"), tr("Sekundár −")][i] : r.kind === "net3" ? ["L1", "L2", "L3", "N"][i] : r.kind === "A" ? ["U", "V", "W"][i] : i ? tr("Do uzlu") : tr("Z uzlu"));
    return (
      <div className="border-t border-[#edf1f5] px-2 pb-1.5">
        <div className={`grid gap-x-2 ${k.nodes.length < 3 ? "grid-cols-2" : k.nodes.length === 4 || !k.pins && k.nodes.length > 2 ? "grid-cols-4" : "grid-cols-3"}`}>
          {r.nodes.map((n, i) => (
            <Field key={i} label={label(i)}>
              <input className={inputCls} value={n} maxLength={24} autoCapitalize="characters" spellCheck={false} onChange={(e) => patch(r.id, { nodes: r.nodes.map((x, j) => (j === i ? e.target.value : x)) })} />
            </Field>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-x-2">
          {(TEXTS[r.kind] ?? []).map((x) => (
            <div key={x.k} className={x.wide ? "col-span-2" : ""}>
              <Field label={x.label()} hint={x.hint?.()}>
                <input className={inputCls} value={r.o[x.k]} maxLength={200} autoCapitalize="characters" spellCheck={false} onChange={(e) => patch(r.id, { o: { ...r.o, [x.k]: e.target.value } })} />
              </Field>
            </div>
          ))}
          {(CHOICES[r.kind] ?? []).map((c) => (
            <Field key={c.k} label={c.label()}>
              <select className={selectCls} value={r.o[c.k]} onChange={(e) => patch(r.id, { o: { ...r.o, [c.k]: e.target.value } })}>{c.of().map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
            </Field>
          ))}
          {k.fields.filter((x) => r.kind !== "S" || r.o.s === "close" || r.o.s === "open").map((x) => (
            <Num key={x.k} label={x.label()} suffix={x.unit} length={false} step={x.step} min={x.signed ? undefined : 0} hint={x.zero?.()} value={r.v[x.k]} onChange={(val) => patch(r.id, { v: { ...r.v, [x.k]: val } })} />
          ))}
        </div>
      </div>
    );
  };
  const svg = (html: string, mark: Record<string, string>) => <div {...mark} className="mt-1.5 overflow-x-auto rounded border border-[#dde3ea] bg-white [&>svg]:mx-auto [&>svg]:h-auto [&>svg]:max-w-full" dangerouslySetInnerHTML={{ __html: html }} />;
  const end = out.r?.run?.cut;
  return (
    <FloatPanel winId="circuit" title={tr("Elektrický obvod")} tab={tr("El. obvod")} icon="circuit" tone="tool" onClose={onClose} width={width}>
      <div data-circuit-panel data-circuit-state={out.err ? "error" : v?.state} data-circuit-line={line} data-circuit-nodes={out.r?.nodes.map((n) => `${n.name}:${n.u}`).join(",")} className={phone ? "max-h-[52vh] overflow-y-auto pr-1" : "max-h-[68vh] overflow-y-auto pr-1"}>
        <Field label={tr("Začít ukázkou")}>
          <select className={selectCls} value="" onChange={(e) => {
            const x = example(e.target.value as ExampleId);
            setRows(x.rows), setSet(x.setup), setOpen(null), setSent(false);
          }}>
            <option value="">{tr("vyberte obvod, hodnoty pak upravíte…")}</option>
            {EXAMPLES.map((k) => <option key={k} value={k}>{exampleName(k)}</option>)}
          </select>
        </Field>
        <ol className="mt-1 space-y-1">
          {rows.map((r) => (
            <li key={r.id} data-circuit-row={r.name} className={`rounded border ${wrong(r) ? "border-brand bg-brand/5" : "border-[#dde3ea]"}`}>
              <div className="flex items-stretch text-[12px]">
                <button type="button" aria-expanded={open === r.id} title={KINDS[r.kind].label()} className="flex min-h-9 min-w-0 flex-1 items-center gap-2 px-2 py-1 text-left max-sm:min-h-[44px]" onClick={() => setOpen(open === r.id ? null : r.id)}>
                  <b className="min-w-7 shrink-0">{rowName(r)}</b>
                  <span className="max-w-[45%] shrink-0 truncate text-[#5b6776]">{r.nodes.join(" – ")}</span>
                  <span className="min-w-0 flex-1 truncate text-right">{rowText(r)}</span>
                  <span aria-hidden className="shrink-0 text-[#8a95a3]">{open === r.id ? "▴" : "▾"}</span>
                </button>
                <button type="button" aria-label={tr("Odebrat {0}", rowName(r))} className="min-w-9 shrink-0 text-[15px] text-[#6b7785] hover:text-brand max-sm:min-w-[44px]" onClick={() => (setSent(false), setRows((q) => q.filter((x) => x.id !== r.id)))}>×</button>
              </div>
              {open === r.id && edit(r)}
            </li>
          ))}
        </ol>
        <select aria-label={tr("Přidat prvek")} value="" className={`${selectCls} mt-1.5`} onChange={(e) => {
          const r = newRow(e.target.value as FormKind, rows);
          setRows((q) => [...q, r]), setOpen(r.id), setSent(false);
        }}>
          <option value="">{tr("+ zdroj, odpor, vodič, motor, dioda, zesilovač…")}</option>
          {GROUPS.map((g) => <optgroup key={g.label()} label={g.label()}>{g.kinds.map((k) => <option key={k} value={k}>{KINDS[k].label()}</option>)}</optgroup>)}
        </select>
        <p className="mt-1 text-[11px] leading-snug text-[#5b6776]">{tr("Prvky se spojí tam, kde mají stejné jméno uzlu. Uzel 0 (nebo N) je zem. U zdroje je první uzel plus.")}</p>
        <div className="mt-1.5 border-t border-[#edf1f5] pt-1.5">
          <Segmented size="sm" value={set.sweep ? "f" : set.time ? "t" : "s"} options={[{ v: "s", l: tr("Ustálený stav") }, { v: "t", l: tr("Průběh v čase") }, { v: "f", l: tr("Frekvence") }]} onChange={(m) => setup({ time: m === "t", sweep: m === "f" })} />
          <div className="grid grid-cols-2 gap-x-2">
            {set.time && <Num label={tr("Délka výpočtu")} suffix="ms" length={false} min={0} step={10} value={set.ms} onChange={(ms) => ms > 0 && setup({ ms })} />}
            {set.sweep && <Num label={tr("Od kmitočtu")} suffix="Hz" length={false} min={0} step={10} value={set.f1} onChange={(f1) => f1 > 0 && setup({ f1 })} />}
            {set.sweep && <Num label={tr("Do kmitočtu")} suffix="Hz" length={false} min={0} step={1000} value={set.f2} onChange={(f2) => f2 > 0 && setup({ f2 })} />}
            {set.sweep && (
              <Field label={tr("Výstupní uzel")} hint={tr("prázdné = poslední")}>
                <input className={inputCls} value={set.out} maxLength={12} autoCapitalize="characters" spellCheck={false} onChange={(e) => setup({ out: e.target.value })} />
              </Field>
            )}
            {rows.some((r) => r.kind === "state") && <Num label={tr("Krok programu")} suffix="ms" length={false} min={0} step={0.1} value={set.step} onChange={(step) => step > 0 && setup({ step })} />}
            <Num label={tr("Dovolený úbytek")} suffix="%" length={false} min={0} step={0.5} hint={tr("0 = nezadáno")} value={set.drop} onChange={(drop) => setup({ drop })} />
            <Field label={tr("Zkrat v uzlu")} hint={tr("prázdné = ne")}>
              <input className={inputCls} value={set.short} maxLength={12} autoCapitalize="characters" spellCheck={false} onChange={(e) => setup({ short: e.target.value })} />
            </Field>
            {set.short.trim() && <Num label={tr("Vypnout nejpozději do")} suffix="s" length={false} min={0} step={0.1} value={set.trip} onChange={(trip) => trip > 0 && setup({ trip })} />}
          </div>
          {set.time && <Toggle label={tr("Začít z ustáleného stavu (jinak z klidu)")} checked={set.steady} onChange={(steady) => setup({ steady })} />}
        </div>
        {out.err && (
          <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">
            {out.err}
            {out.fix && <span className="block text-[#26303b]">{tr("Oprava: {0}", out.fix)}</span>}
          </p>
        )}
        {v && <VerdictBox v={v} mark={{ "data-circuit-verdict": "" }} />}
        {out.r && end === undefined && <ProofOf kind="circuit" kv={circuitKv(out.r)} />}
        {end !== undefined && <p className="mt-1 text-[11.5px] text-amber-900">{tr("Delší výpočet dokončí tlačítko Zapsat do protokolu.")}</p>}
        {out.scheme && svg(out.scheme, { "data-circuit-scheme": "" })}
        {out.r && (
          <div data-circuit-result>
            <Table mark={{ "data-circuit-table": "nodes" }} head={nodeHead(out.r)} rows={out.r.nodes.map((n) => nodeCells(out.r!, n))} />
            <Table mark={{ "data-circuit-table": "els" }} head={elHead(out.r)} rows={out.r.els.map((e) => elCells(out.r!, e))} />
            <ul className="mt-1.5 space-y-0.5 text-[12px]">
              {out.r.drop && <li><b>{tr("Úbytek ve vedení {0} ({1} %)", eng(out.r.drop.u, "V"), n3(out.r.drop.pct))}</b></li>}
              {out.r.bode && bodeText(out.r).map((t, i) => <li key={i} data-circuit-bode><b>{t}</b></li>)}
              {out.r.parts.map((q) => <li key={q.name} data-circuit-part={q.name}>{partText(q)}</li>)}
              {out.r.logic.map((q) => <li key={q.name} data-circuit-logic={q.name}>{logicText(q)}</li>)}
              {out.r.states && <li data-circuit-states>{statesText(out.r)}</li>}
              {out.r.motors.map((m) => <li key={m.name}>{motorText(m)}</li>)}
              {out.r.wires.map((w) => <li key={w.name}>{wireText(w)}</li>)}
              <li>{balanceText(out.r)}</li>
            </ul>
            {out.wave && svg(out.wave, { "data-circuit-chart": "" })}
            <ul className="mt-1.5 space-y-0.5 text-[11.5px] leading-snug text-[#5b6776]">
              {out.r.notes.map((t, i) => <li key={i}>{t}</li>)}
              <li>{circuitLimits(out.r)}</li>
            </ul>
          </div>
        )}
        <p data-circuit-warning className="mt-1.5 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11.5px] leading-snug text-amber-900">{circuitWarning()}</p>
        {out.r && <Btn className="mt-2 w-full" disabled={sent} onClick={() => (setSent(true), void run(formLine(rows, set)))}>{sent ? tr("Zapsáno do protokolu") : tr("Zapsat do protokolu")}</Btn>}
      </div>
    </FloatPanel>
  );
}
