"use client";
/**
 * Panel Zatížení křídla (vlna 28, LT28-13): návrhové rychlosti a materiál → příkaz `zatížení …` nad otevřeným drakem; obálka,
 * průběhy po rozpětí, tabulka případů a předání kusu nosníku do výpočtu pevnosti.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import { CASE_HEAD, caseRows, lastLoad, loadJudge, loadKv, loadLimits, loadLines, loadSvg, setLastLoad, SPAN_HEAD, spanRows, sparLines, type LoadReport } from "@/cad/w28zatizeni/text";
import { parseCraft } from "@/cad/w28drak/parse";
import { quiet } from "@/cad/w28hlaseni/quiet";
import { Num } from "./props";
import { ProofOf, VerdictBox } from "./sim-verdict";
import { raiseSheet } from "./w27okna/sheet-tabs";
import { Btn, Field, FloatPanel, inputCls, selectCls, Toggle } from "./ui";

/** má křídlo otevřeného draku nosníky? (ukázka je má, i když je zadání nejmenuje) */
function boned(text: string): boolean {
  try {
    return parseCraft(text).surfs.some((f) => f.box);
  } catch (e) {
    return quiet(e, "zatížení – zadání draku", true);
  }
}

export function WingLoadPanel({ text, run, onClose }: { /** zadání otevřeného draku; null = otevřený dokument drak není */ text: string | null; run: (line: string) => Promise<unknown> | unknown; onClose: () => void }) {
  const [rule, setRule] = useState<"" | "23" | "25">("");
  const [own, setOwn] = useState(true);
  const [v, setV] = useState({ VC: 160, VD: 200, h: 0, cl: 1.4, flights: 40_000, notch: 3 });
  const [mat, setMat] = useState("EN AW-7075-T6");
  const [files, setFiles] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const [busy, setBusy] = useState<"load" | "part" | "fea" | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const [res, setRes] = useState<{ rep: LoadReport; line: string; craft: string } | null>(null);
  const [fea, setFea] = useState<string[] | null>(null);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 440 : Math.min(440, window.innerWidth - 16)));
  const line = `zatížení${rule ? ` předpis ${rule}` : ""}${own ? ` VC ${v.VC} m/s VD ${v.VD} m/s` : ""} výška ${v.h} m CLmax ${v.cl}${mat.trim() ? ` materiál "${mat.trim().replace(/["„“]/g, "")}"` : ""} lety ${v.flights} vrub ${v.notch}`;
  const svg = useMemo(() => (res ? loadSvg(res.rep.r, 400) : ""), [res]);
  const box = useRef<HTMLDivElement>(null);
  const first = res?.line;
  useEffect(() => void (first && box.current?.scrollIntoView({ block: "start" })), [first]);
  // díl pro pevnost se otevře v nové záložce a může přinést jiné okno; výsledek zůstane vidět
  useEffect(() => {
    if (!res) return;
    const t = window.setTimeout(() => raiseSheet(tr("Zatížení")), 300);
    return () => window.clearTimeout(t);
  }, [res, fea]);
  const go = async (kind: "load" | "part") => {
    setBusy(kind), setFail(null), setFea(null), setLastLoad(null);
    const l = kind === "load" ? `${line}${files ? " tabulka obrázek" : ""}` : `${line} díl${at === null ? "" : ` ${at} %`}`;
    const t = String(await run(l));
    const rep = lastLoad();
    setBusy(null);
    if (rep) setRes({ rep, line, craft: text ?? "" });
    else setFail(t.split("\n").find((x) => /^✗/.test(x.trim()))?.replace(/^\s*✗\s*/, "") ?? tr("Zatížení se nespočítalo; důvod je v protokolu."));
  };
  const strength = async (l: string) => {
    setBusy("fea"), setFea(null);
    const t = String(await run(l)).split("\n").map((x) => x.trim()).filter(Boolean);
    setBusy(null);
    const i = t.findIndex((x) => /MPa/.test(x));
    setFea(i < 0 ? [t.find((x) => x.startsWith("✗")) ?? tr("Pevnost se nespočítala; důvod je v protokolu.")] : t.slice(i, i + 4));
  };
  const num = (k: keyof typeof v, label: string, unit: string, step: number, min: number) => <Num label={label} suffix={unit} length={false} step={step} min={min} value={v[k]} onChange={(x) => setV({ ...v, [k]: x })} />;
  const table = (head: string[], rows: string[][], mark: Record<string, string>) => (
    <div className="mt-2 overflow-x-auto" {...mark}>
      <table className="w-full text-[11.5px] tabular-nums">
        <thead><tr>{head.map((x, i) => <th key={i} className={`border-b border-[#dde3ea] px-1.5 py-1 font-semibold ${i ? "text-right" : "text-left"}`}>{x}</th>)}</tr></thead>
        <tbody>{rows.map((r, j) => <tr key={j} className="border-b border-[#edf1f5]">{r.map((c, k) => <td key={k} className={`whitespace-nowrap px-1.5 py-1 ${k ? "text-right" : "text-left text-[#5b6776]"}`}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
  const spar = res?.rep.spar;
  const skip = new Set([loadLimits(), ...(spar ? sparLines(spar) : [])]);
  const old = !!res && (res.line !== line || (text !== null && res.craft !== "" && res.craft !== text));
  return (
    <FloatPanel winId="wingload" title={tr("Zatížení křídla")} tab={tr("Zatížení")} icon="wingload" tone="tool" onClose={onClose} width={width}>
      <div data-wingload-panel data-wingload-state={busy ? "busy" : fail ? "error" : res ? (old ? "old" : loadJudge(res.rep.r).state) : "ready"} data-wingload-line={line} data-wingload-moment={res?.rep.r.top.r[0].M} className={phone ? "max-h-[46vh] overflow-y-auto pr-1" : "max-h-[68vh] overflow-y-auto pr-1"}>
        {text === null && !res && <p className="mb-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11.5px] leading-snug">{tr("Otevřený dokument není drak. Postavte ho v okně Drak letadla a u křídla zapněte nosníky a žebra.")}</p>}
        {text !== null && !boned(text) && <p className="mb-1 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11.5px] leading-snug">{tr("Křídlo nemá nosníky; spočítá se jen s potahem. Nosníky přidáte v okně Drak letadla u křídla.")}</p>}
        <Field label={tr("Předpis")}>
          <select className={selectCls} value={rule} onChange={(e) => setRule(e.target.value as "" | "23" | "25")}>
            <option value="">{tr("podle hmotnosti letadla")}</option>
            <option value="25">{tr("25 – velká letadla")}</option>
            <option value="23">{tr("23 – malá letadla (znění 2011)")}</option>
          </select>
        </Field>
        <Toggle label={tr("Zadat návrhové rychlosti (jinak odhad)")} checked={own} onChange={setOwn} />
        <div className="mt-1 grid grid-cols-2 gap-x-2">
          {own && num("VC", tr("Cestovní VC"), "m/s", 5, 5)}
          {own && num("VD", tr("Střemhlavá VD"), "m/s", 5, 5)}
          {num("h", tr("Výška letu"), "m", 500, 0)}
          {num("cl", tr("Největší vztlak CLmax"), "", 0.1, 0.5)}
          {num("flights", tr("Žádaný počet letů"), "", 1000, 1)}
          {num("notch", tr("Vrubový součinitel"), "", 0.5, 1)}
        </div>
        <Field label={tr("Materiál křídla")}><input className={inputCls} value={mat} maxLength={40} spellCheck={false} onChange={(e) => setMat(e.target.value)} /></Field>
        <Toggle label={tr("Uložit i tabulku (CSV) a obrázek")} checked={files} onChange={setFiles} />
        {fail && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{fail}</p>}
        <Btn primary className="mt-2 w-full" disabled={!!busy || text === null} onClick={() => void go("load")}>{busy === "load" ? tr("Počítám zatížení…") : tr("Spočítat zatížení")}</Btn>
        {res && (
          <div ref={box} data-wingload-result className="mt-2 border-t border-[#edf1f5] pt-0.5">
            {old && <p className="mt-1 text-[11.5px] text-amber-900">{tr("Zadání se změnilo; výsledek platí pro předchozí.")}</p>}
            <VerdictBox v={loadJudge(res.rep.r)} mark={{ "data-wingload-verdict": "" }} />
            <ProofOf kind="wingload" kv={loadKv(res.rep)} />
            <div data-wingload-picture className="mt-1.5 overflow-hidden rounded border border-[#dde3ea] bg-white [&>svg]:mx-auto [&>svg]:h-auto [&>svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
            {res.rep.r.box && (
              <div data-wingload-part className="mt-2 rounded border border-[#dde3ea] px-2 py-1.5">
                <b className="text-[12px]">{tr("Nosník do výpočtu pevnosti")}</b>
                <Toggle label={tr("Nejvíc namáhané místo")} checked={at === null} onChange={(on) => setAt(on ? null : 30)} />
                {at !== null && <Num label={tr("Místo od trupu ke konci")} suffix="%" length={false} step={5} min={0} value={at} onChange={setAt} />}
                {text !== null && <Btn className="mt-1 w-full" disabled={!!busy} onClick={() => void go("part")}>{busy === "part" ? tr("Vyrábím díl…") : tr("Vytvořit díl pro pevnost")}</Btn>}
                {spar && (
                  <>
                    <ul data-wingload-spar className="mt-1 space-y-0.5 break-words text-[12px]">{sparLines(spar).map((l, i) => <li key={i}>{l}</li>)}</ul>
                    {text === null && <Btn className="mt-1 w-full" disabled={!!busy} onClick={() => void strength(spar.line)}>{busy === "fea" ? tr("Počítám pevnost…") : tr("Spočítat pevnost dílu")}</Btn>}
                    {fea && <ul data-wingload-fea className="mt-1 space-y-0.5 break-words rounded bg-[#f4f7fa] px-2 py-1 text-[12px]">{fea.map((l, i) => <li key={i}>{l}</li>)}</ul>}
                  </>
                )}
              </div>
            )}
            {table(CASE_HEAD(res.rep.r), caseRows(res.rep.r), { "data-wingload-table": "" })}
            {table(SPAN_HEAD(res.rep.r), spanRows(res.rep.r), { "data-wingload-span": "" })}
            <ul className="mt-1.5 space-y-0.5 text-[12px]">{loadLines(res.rep).filter((l, i) => i && !l.includes(" | ") && !skip.has(l)).map((l, i) => <li key={i}>{l}</li>)}</ul>
          </div>
        )}
        <p data-wingload-warning className="mt-1.5 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-[11.5px] leading-snug text-amber-900">{loadLimits()}</p>
      </div>
    </FloatPanel>
  );
}
