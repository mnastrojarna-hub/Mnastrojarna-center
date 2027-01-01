"use client";
/**
 * Panel Součinitele letounu (vlna 28, LT28-08): podmínky letu → příkaz `součinitele …` nad otevřeným drakem; výsledek jako
 * tabulky, plochý obrázek a rozložení tlaku a vztlaku přímo na letounu ve 3D okně.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { cadLocale, tr } from "@/cad/i18n";
import { AERO_HEAD, aeroJudge, aeroKv, aeroLimits, aeroLines, aeroRows, aeroSvg, colorOf, DERIV_HEAD, derivRows, lastAero, scaleOf, setLastAero, type AeroReport } from "@/cad/w28drak/aero-text";
import type { AeroMap } from "@/cad/w28drak/aero";
import { nameOf } from "@/cad/w28drak/craft";
import { parseCraft } from "@/cad/w28drak/parse";
import { quiet } from "@/cad/w28hlaseni/quiet";
import { BANDS } from "@/cad/w28pevnost/picture";
import type { Stream } from "@/cad/w28tunel/field";
import type { CompareView } from "./compare-dialog";
import { Num } from "./props";
import { ProofOf, VerdictBox } from "./sim-verdict";
import { Btn, FloatPanel, Segmented, Toggle } from "./ui";
import { flowLayer } from "./w28tunel/flow-layer";

const AXES: [[number, number, number], [number, number, number], [number, number, number]] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** barevné panely na horní straně ploch a čára vztlaku nad nimi */
function scene(m: AeroMap, paint: boolean, lift: boolean) {
  const n = m.dcp.length;
  const sc = scaleOf(m.dcp);
  const t = new Uint32Array(6 * n);
  const c = new Float32Array(12 * n);
  for (let i = 0; i < n; i++) {
    t.set([0, 1, 2, 0, 2, 3].map((k) => 4 * i + k), 6 * i);
    for (let k = 0; k < 4; k++) c.set(colorOf(m.dcp[i], sc).map((v) => v / 255), 12 * i + 3 * k);
  }
  const line = (p: number[], band: number): Stream => ({ p: Float32Array.from(p), s: new Float32Array(p.length / 3).fill(band), t: Float32Array.from({ length: p.length / 3 }, (_, i) => i) });
  const streams: Stream[] = [];
  const top = Math.max(1e-9, ...m.lines.map((l) => Math.abs(l.load)));
  const reach = 0.2 * Math.max(...m.lines.map((l) => Math.abs(l.at[1])), 1);
  if (lift)
    for (const surf of ["wing", "htail", "vtail"]) {
      const ls = m.lines.filter((l) => l.surf === surf).sort((a, b) => (surf === "vtail" ? a.at[2] - b.at[2] : a.at[1] - b.at[1]));
      const tip = (l: (typeof ls)[number]) => l.at.map((v, k) => v + (l.n[k] * l.load * reach) / top);
      if (ls.length > 1) streams.push(line(ls.flatMap(tip), 0.95));
      for (const l of ls) streams.push(line([...l.at, ...tip(l)], 0.05));
    }
  return { axes: AXES, streams, slice: paint ? { x: m.x, t, c } : null, top: 1, move: false };
}

export function AeroPanel({ text, run, onView, onFit, onClose }: { /** zadání otevřeného draku; null = otevřený dokument drak není */ text: string | null; run: (line: string) => Promise<unknown> | unknown; onView: (v: CompareView | null) => void; onFit: (center: [number, number, number], radius: number) => void; onClose: () => void }) {
  const craft = useMemo(() => {
    try {
      return text === null ? null : parseCraft(text);
    } catch (e) {
      return quiet(e, "aero.craft", null);
    }
  }, [text]);
  const [by, setBy] = useState<"alpha" | "cl">("alpha");
  const [alpha, setAlpha] = useState(2);
  const [cl, setCl] = useState(0.5);
  const [speed, setSpeed] = useState(150);
  const [mach, setMach] = useState(0.4);
  const [useMach, setUseMach] = useState(false);
  const [h, setH] = useState(3000);
  const [beta, setBeta] = useState(0);
  const [defl, setDefl] = useState<Record<string, number>>({});
  const [files, setFiles] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState<string | null>(null);
  const [res, setRes] = useState<{ r: AeroReport; line: string } | null>(null);
  const [paint, setPaint] = useState(true);
  const [lift, setLift] = useState(true);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 440 : Math.min(440, window.innerWidth - 16)));
  const core = `součinitele ${by === "alpha" ? `náběh ${alpha}` : `vztlak ${cl}`} ${useMach ? `mach ${mach}` : `rychlost ${speed} m/s`} výška ${h} m${beta ? ` vybočení ${beta}` : ""}${Object.entries(defl).map(([k, v]) => ` výchylka "${k}" ${v}`).join("")}`;
  const line = `${core}${files ? " tabulka obrázek" : ""}${text === null ? "; ukázka" : ""}`;
  const view = useRef(onView);
  view.current = onView;
  const fit = useRef(onFit);
  fit.current = onFit;
  useEffect(() => () => view.current(null), []);
  const pic = useMemo(() => (res ? { svg: aeroSvg(res.r, 400), sc: scaleOf(res.r.map.dcp) } : null), [res]);
  useEffect(() => {
    if (!res || text === null || (!paint && !lift)) return view.current(null);
    view.current({ mesh: null, colors: null, ghosts: [], overlay: flowLayer(scene(res.r.map, paint, lift)) });
  }, [res, text, paint, lift]);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!res) return;
    result.current?.scrollIntoView({ block: "start" });
    if (text === null) return;
    const x = res.r.map.lines.map((l) => l.at);
    const mid = (k: number) => (Math.min(...x.map((p) => p[k])) + Math.max(...x.map((p) => p[k]))) / 2;
    fit.current([mid(0), 0, mid(2)], 0.62 * Math.max(...x.map((p) => Math.abs(p[1])), 1) * 2);
  }, [res, text]);
  const start = async () => {
    setBusy(true), setFail(null), setLastAero(null);
    const t = String(await run(line));
    const r = lastAero();
    setBusy(false);
    if (r) setRes({ r, line });
    else setFail(t.split("\n").find((l) => /^✗/.test(l.trim()))?.replace(/^\s*✗\s*/, "") ?? tr("Součinitele se nespočítaly; důvod je v protokolu."));
  };
  const n1 = (v: number) => v.toLocaleString(cadLocale(), { maximumFractionDigits: 1 });
  const table = (head: string[], rows: string[][], mark: Record<string, string>) => (
    <div className="mt-2 overflow-x-auto" {...mark}>
      <table className="w-full text-[11.5px] tabular-nums">
        <thead><tr>{head.map((x, i) => <th key={i} className={`border-b border-[#dde3ea] px-1.5 py-1 font-semibold ${i ? "text-right" : "text-left"}`}>{x}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]} className="border-b border-[#edf1f5]">{r.map((v, k) => <td key={k} className={`whitespace-nowrap px-1.5 py-1 ${k ? "text-right" : "text-left text-[#5b6776]"}`}>{v}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
  const num = (l: string, v: number, on: (x: number) => void, suffix: string, o: { step?: number; min?: number } = {}) => <Num label={l} suffix={suffix} length={false} value={v} onChange={on} {...o} />;
  const lines = res ? aeroLines(res.r).filter((l, i) => i && !l.includes(" | ") && l !== aeroLimits()) : [];
  return (
    <FloatPanel winId="aero" title={tr("Součinitele letounu")} tab={tr("Součinitele")} icon="aero" tone="tool" onClose={onClose} width={width}>
      <div data-aero-panel data-aero-state={busy ? "busy" : fail ? "error" : res ? (res.line === line ? aeroJudge(res.r).state : "old") : "ready"} data-aero-line={line} data-aero-cl={res?.r.t.at.CL} data-aero-margin={res?.r.t.margin} className={phone ? "max-h-[46vh] overflow-y-auto pr-1" : "max-h-[68vh] overflow-y-auto pr-1"}>
        {text === null && <p className="mb-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11.5px] leading-snug">{tr("Otevřený dokument není drak, spočítá se ukázkový letoun. Vlastní letoun nejdřív postavte v okně Drak letadla.")}</p>}
        <Segmented size="sm" value={by} options={[{ v: "alpha", l: tr("Úhel náběhu") }, { v: "cl", l: tr("Součinitel vztlaku") }]} onChange={(v) => setBy(v)} />
        <div className="mt-1 grid grid-cols-2 gap-x-2">
          {by === "alpha" ? num(tr("Náběh"), alpha, setAlpha, "°", { step: 0.5 }) : num(tr("Vztlak CL"), cl, setCl, "", { step: 0.05 })}
          {useMach ? num(tr("Machovo číslo"), mach, setMach, "", { step: 0.05, min: 0.01 }) : num(tr("Rychlost letu"), speed, setSpeed, "m/s", { min: 1, step: 5 })}
          {num(tr("Výška letu"), h, setH, "m", { min: 0, step: 500 })}
          {num(tr("Vybočení"), beta, setBeta, "°", { step: 1 })}
          {(craft?.ctrls ?? []).map((x) => <Num key={x.id} label={nameOf(x.id)} suffix="°" length={false} step={1} value={defl[x.id] ?? x.defl} onChange={(v) => setDefl({ ...defl, [x.id]: v })} />)}
        </div>
        <Toggle label={tr("Zadat Machovo číslo místo rychlosti")} checked={useMach} onChange={setUseMach} />
        <Toggle label={tr("Uložit i tabulku (JSON, CSV) a obrázek")} checked={files} onChange={setFiles} />
        {fail && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{fail}</p>}
        <Btn primary className="mt-2 w-full" disabled={busy} onClick={() => void start()}>{busy ? tr("Počítám součinitele…") : tr("Spočítat součinitele")}</Btn>
        {res && pic && (
          <div ref={result} data-aero-result className="mt-2 border-t border-[#edf1f5] pt-0.5">
            {res.line !== line && <p className="mt-1 text-[11.5px] text-amber-900">{tr("Zadání se změnilo; výsledek platí pro předchozí.")}</p>}
            <VerdictBox v={aeroJudge(res.r)} mark={{ "data-aero-verdict": "" }} />
            <ProofOf kind="aero" kv={aeroKv(res.r)} />
            {text !== null && (
              <div className="mt-1.5">
                <Toggle label={tr("Rozložení tlaku na plochách ve 3D")} checked={paint} onChange={setPaint} />
                {paint && (
                  <div aria-hidden data-aero-scale className="mb-1 mt-0.5">
                    <div className="flex h-3 overflow-hidden rounded">{BANDS.map((q, i) => <span key={i} className="flex-1" style={{ background: `rgb(${q.join(" ")})` }} />)}</div>
                    <div className="flex justify-between text-[10.5px] tabular-nums text-[#5b6776]"><span>Δcp {n1(pic.sc[0])}</span><span>{n1(pic.sc[1])}</span></div>
                  </div>
                )}
                <Toggle label={tr("Čára vztlaku nad plochami ve 3D")} checked={lift} onChange={setLift} />
              </div>
            )}
            <div data-aero-picture className="mt-1.5 overflow-hidden rounded border border-[#dde3ea] bg-white [&>svg]:mx-auto [&>svg]:h-auto [&>svg]:max-w-full" dangerouslySetInnerHTML={{ __html: pic.svg }} />
            {table(AERO_HEAD(), aeroRows(res.r.t), { "data-aero-table": "" })}
            {table(DERIV_HEAD(), derivRows(res.r.t), { "data-aero-deriv": "" })}
            <ul className="mt-1.5 space-y-0.5 text-[12px]">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
          </div>
        )}
        <p data-aero-warning className="mt-1.5 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11.5px] leading-snug text-amber-900">{aeroLimits()}</p>
      </div>
    </FloatPanel>
  );
}
