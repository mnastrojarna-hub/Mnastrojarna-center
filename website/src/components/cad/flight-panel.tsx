"use client";
/**
 * Panel Let letadla (vlna 28, LT28-09 a 10): letadlo, let nebo vzlet a přistání, vítr, řízení s hydraulikou a autopilotem, zásahy, výsledek s grafy. Z polí se složí
 * příkaz `let …` a počítá se z něj ve vlákně (w28let/) – okno i text proto dají vždy totéž.
 */
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { cadLocale, getLang, tr } from "@/cad/i18n";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { modelRev } from "@/cad/engine/result-key";
import type { CadDoc } from "@/cad/types";
import { lastReport, setLastReport } from "@/cad/w28drak/text";
import type { Drawn } from "@/cad/w28let/craft";
import { channelText, example, exampleName, EXAMPLES, formLine, inPercent, say, SHOWN, shownRig, START, type ExampleId, type MoveRow, type PlaneForm, type Setup } from "@/cad/w28let/form";
import { FlightError } from "@/cad/w28let/plane";
import { parseFlightLine, type FlightCmd } from "@/cad/w28let/parse";
import { signalName } from "@/cad/w28let/result";
import { askFlight } from "@/cad/w28let/view";
import { AnswerView, More, useAnswer } from "./motion-answer";
import { VerdictBox } from "./sim-verdict";
import { raiseSheet } from "./w27okna/sheet-tabs";
import { Btn, Field, FloatPanel, inputCls, Segmented, selectCls, Toggle } from "./ui";

/** vzor zápisu v jazyce programu */
const rigHint = (): string => `${say("circuit")} A 207 bar 120 l/min ${say("acc")} 5 l`;

export function FlightPanel({ craft: open, run, onClose }: { /** otevřený drak; null = otevřený dokument drak není */ craft: CadDoc | null; run: (line: string) => unknown; onClose: () => void }) {
  const [set, setSet] = useState<Setup>(START);
  const [graph, setGraph] = useState(false);
  const [record, setRecord] = useState(false);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 460 : Math.min(460, window.innerWidth - 16)));
  const patch = (p: Partial<Setup>) => setSet((o) => ({ ...o, ...p }));
  const line = useDeferredValue(formLine(set));
  const got = useMemo((): { cmd: FlightCmd | null; err?: string; fix?: string } => {
    try {
      return { cmd: parseFlightLine(line) };
    } catch (e) {
      if (!(e instanceof FlightError)) noteBug(e, "flight-panel.parse");
      return { cmd: null, err: e instanceof FlightError ? e.what : (e as Error).message, fix: e instanceof FlightError ? e.fix : undefined };
    }
  }, [line]);
  const craft = useMemo(() => open && { text: String(open.generator?.params.text ?? ""), rev: modelRev(open) }, [open]);
  // letadlo z draku: model se jednou zváží a znovu, když se změní
  const [drawn, setDrawn] = useState<(Drawn & { rev: string }) | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const runNow = useRef(run);
  runNow.current = run;
  const wants = !!set.craft && !!craft && drawn?.rev !== craft.rev;
  useEffect(() => {
    if (!wants || !craft) return;
    let live = true;
    setFail(null);
    setLastReport(null);
    void Promise.resolve(runNow.current("drak hmotnost; bez kolizí")).then((t) => {
      if (!live) return;
      const w = lastReport()?.w;
      if (w) setDrawn({ text: craft.text, rev: craft.rev, w: { total: w.total, model: w.model, given: w.given, cog: w.cog, I: w.I, bad: w.bad } });
      else setFail(String(t).split("\n").find((l) => /^✗/.test(l.trim()))?.replace(/^\s*✗\s*/, "") ?? tr("Drak se nepodařilo zvážit; důvod je v protokolu."));
    });
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wants, craft?.rev]);
  // stavba a vážení draku otevře i okno Kolize; na mobilu by zakrylo výsledek letu, na který uživatel čeká
  const weighed = drawn?.rev;
  useEffect(() => {
    if (!weighed) return;
    const t = window.setTimeout(() => raiseSheet(tr("Let")), 300);
    return () => window.clearTimeout(t);
  }, [weighed]);
  const plane = set.craft && craft && drawn?.rev === craft.rev ? drawn : null;
  const cmd = set.craft && !plane ? null : got.cmd;
  const ask = useCallback((cmd: FlightCmd, signal: AbortSignal) => askFlight({ cmd, ...(plane && cmd.craft ? { drawn: { text: plane.text, w: plane.w } } : {}), lang: getLang(), width: width - 24 }, signal), [width, plane]);
  const a = useAnswer(cmd, plane ? `${line} #${plane.rev}` : line, ask, "flight-panel.solve");
  const input = (label: string, value: string, on: (v: string) => void, hint?: string) => (
    <Field label={label} hint={hint}>
      <input className={inputCls} value={value} maxLength={200} spellCheck={false} autoCapitalize="off" onChange={(e) => on(e.target.value)} />
    </Field>
  );
  const area = (label: string, k: keyof PlaneForm, hint?: string) => (
    <Field label={label} hint={hint}>
      <textarea className={`${inputCls} !h-auto resize-y`} rows={set.plane[k].length > 90 ? 4 : 2} value={set.plane[k]} maxLength={2000} spellCheck={false} autoCapitalize="off" onChange={(e) => setSet((o) => ({ ...o, plane: { ...o.plane, [k]: e.target.value.replace(/\n/g, " ") } }))} />
    </Field>
  );
  const pick = <T extends string>(label: string, value: T, options: [T, string][], on: (v: T) => void) => (
    <Field label={label}>
      <select className={selectCls} value={value} onChange={(e) => on(e.target.value as T)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </Field>
  );
  const move = (id: number, p: Partial<MoveRow>) => setSet((o) => ({ ...o, moves: o.moves.map((m) => (m.id === id ? { ...m, ...p } : m)) }));
  const fly = set.kind === "fly";
  const shown = [...SHOWN, ...shownRig(set.rig)];
  const ready = cmd ? formLine(set, { chart: graph, record }) : "";
  return (
    <FloatPanel winId="flight" title={tr("Let letadla")} tab={tr("Let")} icon="flight" tone="tool" onClose={onClose} width={width}>
      <div data-flight-panel data-flight-state={got.err || fail ? "error" : set.craft && !plane ? (craft ? "busy" : "none") : a.busy ? "busy" : a.err ? "error" : a.view?.verdict.state} data-flight-line={line} className={phone ? "max-h-[56vh] overflow-y-auto pr-1" : "max-h-[70vh] overflow-y-auto pr-1"}>
        <Field label={tr("Začít ukázkou")}>
          <select className={selectCls} value="" onChange={(e) => setSet((o) => ({ ...example(e.target.value as ExampleId), ...(o.craft && e.target.value !== "light" && e.target.value !== "cables" ? { craft: true, thrust: o.thrust } : {}) }))}>
            <option value="">{tr("vyberte let, hodnoty pak upravíte…")}</option>
            {EXAMPLES.map((k) => <option key={k} value={k}>{exampleName(k)}</option>)}
          </select>
        </Field>
        {cmd && a.view && <div className={a.busy ? "opacity-50" : ""}><VerdictBox v={a.view.verdict} mark={{ "data-flight-verdict": "" }} /></div>}
        <div className="py-1.5"><Segmented value={set.craft ? "craft" : set.own ? "own" : "sample"} options={[{ v: "sample", l: tr("Ukázkové") }, { v: "craft", l: tr("Z draku") }, { v: "own", l: tr("Vlastní") }]} onChange={(v) => patch({ own: v === "own", craft: v === "craft", ...(v === "craft" && !set.craft ? { h: "3000", speed: "" } : {}) })} /></div>
        {set.craft && (
          <div data-flight-craft className="rounded border border-[#dde3ea] px-2 pb-1.5">
            <p className="pt-1.5 text-[11.5px] leading-snug text-[#5b6776]">
              {fail ?? (!craft ? tr("Otevřený dokument není drak. Postavte letoun v okně Drak letadla, pak se sem načte.") : !plane ? tr("Vážím model draku…") : tr("Hmotnost, těžiště, setrvačnost a součinitele jsou z otevřeného draku, {0} t.", (plane.w.total / 1000).toLocaleString(cadLocale(), { maximumFractionDigits: 2 })))}
            </p>
            {input(tr("Tah jednoho motoru"), set.thrust ?? "", (thrust) => patch({ thrust }), tr("kN, prázdné = odhad z hmotnosti motoru"))}
          </div>
        )}
        {set.own && (
          <div data-flight-plane className="rounded border border-[#dde3ea] px-2 pb-1.5">
            <p className="pt-1.5 text-[11px] leading-snug text-[#5b6776]">{tr("Polohy: dozadu od přídě, doprava, nahoru. Víc motorů, nádrží a noh oddělte středníkem; souměrně = dvojice vlevo a vpravo.")}</p>
            <div className="grid grid-cols-2 gap-x-2">
              {input(tr("Hmotnost bez paliva"), set.plane.mass, (mass) => setSet((o) => ({ ...o, plane: { ...o.plane, mass } })))}
              {input(tr("Těžiště X Y Z"), set.plane.cog, (cog) => setSet((o) => ({ ...o, plane: { ...o.plane, cog } })))}
            </div>
            {input(tr("Setrvačnost Ixx Iyy Izz"), set.plane.inertia, (inertia) => setSet((o) => ({ ...o, plane: { ...o.plane, inertia } })), "kg·m²")}
            {area(tr("Křídlo: plocha, rozpětí, tětiva"), "wing")}
            {area(tr("Součinitele"), "coef", tr("na radián"))}
            {area(tr("Motory: tah, poloha, druh"), "engines")}
            <More title={tr("Palivo, rozsah kormidel, podvozek")}>
              <div className="col-span-2">{area(tr("Nádrže"), "fuel")}{area(tr("Rozsah kormidel"), "controls", "°")}{area(tr("Nohy podvozku"), "legs")}</div>
            </More>
          </div>
        )}
        <div className="py-1.5"><Segmented value={set.kind} options={[{ v: "fly", l: tr("Let ve výšce") }, { v: "takeoff", l: tr("Vzlet") }, { v: "landing", l: tr("Přistání") }]} onChange={(kind) => patch({ kind, ...(kind === "landing" ? { speed: "" } : kind === "fly" && !set.speed ? { speed: "150" } : {}) })} /></div>
        <div className="grid grid-cols-2 gap-x-2">
          {fly && input(tr("Výška letu"), set.h, (h) => patch({ h }), "m")}
          {set.kind !== "takeoff" && input(tr("Rychlost"), set.speed, (speed) => patch({ speed }), fly ? tr("m/s nebo M 0.8") : tr("prázdné = podle hmotnosti"))}
          {fly && input(tr("Náklon"), set.bank, (bank) => patch({ bank }), "°")}
          {fly && input(tr("Sklon dráhy"), set.slope, (slope) => patch({ slope }), "°")}
          {!fly && input(tr("Délka dráhy k dispozici"), set.runway, (runway) => patch({ runway }), "m")}
          {input(tr("Klapky"), set.flaps, (flaps) => patch({ flaps }), "°")}
          {!set.own && input(tr("Palivo na začátku"), set.fuel, (fuel) => patch({ fuel }), tr("t, prázdné = plné"))}
          {fly && input(tr("Doba letu"), set.time, (time) => patch({ time }), tr("s, prázdné = jen vyvážení"))}
        </div>
        <More title={tr("Vítr, poryv a porucha motoru")}>
          {input(tr("Vítr"), set.wind, (wind) => patch({ wind }), "m/s")}
          {input(tr("Odkud fouká"), set.from, (from) => patch({ from }), tr("°, 360 = sever"))}
          {pick(tr("Poryv"), set.gust, [["", tr("bez poryvu")], ["up", tr("svislý")], ["side", tr("boční")], ["head", tr("proti letu")]], (gust) => patch({ gust }))}
          {set.gust && input(tr("Síla poryvu"), set.gustV, (gustV) => patch({ gustV }), "m/s")}
          {set.gust && input(tr("Délka náběhu poryvu"), set.gustL, (gustL) => patch({ gustL }), "m")}
          {set.gust && input(tr("Začátek poryvu"), set.gustT, (gustT) => patch({ gustT }), "s")}
          {input(tr("Vysadí motor číslo"), set.fail, (fail) => patch({ fail }))}
          {set.fail && input(tr("V čase"), set.failT, (failT) => patch({ failT }), "s")}
          {input(tr("Odchylka teploty"), set.temp, (temp) => patch({ temp }), "°C")}
        </More>
        <div className="py-1.5"><Segmented value={set.rig} options={[{ v: "", l: tr("Prosté servo") }, { v: "signal", l: tr("Signál a hydraulika") }, { v: "cable", l: tr("Táhla rukou") }]} onChange={(rig) => patch({ rig, ...(rig ? {} : { show: "", bound: { s: "", max: "", min: "" } }) })} /></div>
        {set.rig && (
          <div data-flight-rig className="rounded border border-[#dde3ea] px-2 pb-1.5">
            {fly && <Toggle label={tr("Autopilot drží výšku, kurz a rychlost")} checked={set.pilot} onChange={(pilot) => patch({ pilot })} />}
            {fly && set.pilot && (
              <div className="grid grid-cols-3 items-end gap-x-2">
                {input(tr("Nová výška"), set.pilotH, (pilotH) => patch({ pilotH }), "m")}
                {input(tr("Nový kurz"), set.pilotPsi, (pilotPsi) => patch({ pilotPsi }), "°")}
                {input(tr("Nová rychlost"), set.pilotV, (pilotV) => patch({ pilotV }), "m/s")}
              </div>
            )}
            {fly && <Toggle label={tr("Tlumič vybočení")} checked={set.damper} onChange={(damper) => patch({ damper })} />}
            {set.rig === "signal" && (
              <div className="grid grid-cols-2 gap-x-2">
                {pick(tr("Ztráta tlaku"), set.lost, [["", tr("žádná")], ["A", tr("okruh {0}", "A")], ["B", tr("okruh {0}", "B")], ["AB", tr("oba okruhy")]], (lost) => patch({ lost }))}
                {set.lost ? input(tr("V čase"), set.lostT, (lostT) => patch({ lostT }), "s") : input(tr("Zpoždění signálu"), set.delay, (delay) => patch({ delay }), "ms")}
              </div>
            )}
            <More title={tr("Okruhy, válce a kormidla")}>
              <div className="col-span-2">
                <Field label={tr("Zápis částí oddělených středníkem")}>
                  <textarea className={`${inputCls} !h-auto resize-y`} rows={3} value={set.rigText} maxLength={2000} spellCheck={false} autoCapitalize="off" placeholder={rigHint()} onChange={(e) => patch({ rigText: e.target.value.replace(/\n/g, " ") })} />
                </Field>
                <p className="text-[11px] leading-snug text-[#5b6776]">{tr("Prázdné = velikost kormidel, válců a čerpadel se odhadne z velikosti letadla.")}</p>
              </div>
            </More>
          </div>
        )}
        {fly && (
          <ol className="mt-1.5 space-y-1" aria-label={tr("Zásahy do řízení")}>
            {set.moves.map((m) => (
              <li key={m.id} data-flight-move className="rounded border border-[#dde3ea] px-2 pb-1">
                <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-x-2">
                  {pick(tr("Čím"), m.ch, ([...(set.rig ? (["stick", "wheel", "pedals"] as const) : []), "elevator", "aileron", "rudder", "throttle", "flaps", "spoilers"] as const).map((c) => [c, channelText(c)]), (ch) => move(m.id, { ch }))}
                  {pick(tr("Jak"), m.how, [["step", tr("skok")], ["pulse", tr("pulz")], ["doublet", tr("tam a zpět")]], (how) => move(m.id, { how }))}
                  <button type="button" aria-label={tr("Odebrat zásah")} className="mb-1.5 min-h-9 min-w-9 text-[15px] text-[#6b7785] hover:text-brand max-sm:min-h-[44px] max-sm:min-w-[44px]" onClick={() => patch({ moves: set.moves.filter((q) => q.id !== m.id) })}>×</button>
                </div>
                <div className="grid grid-cols-3 items-end gap-x-2">
                  {input(tr("O kolik"), m.v, (v) => move(m.id, { v }), inPercent(m.ch) ? "%" : "°")}
                  {input(tr("V čase"), m.at, (at) => move(m.id, { at }), "s")}
                  {input(tr("Jak dlouho"), m.for, (v) => move(m.id, { for: v }), "s")}
                </div>
              </li>
            ))}
          </ol>
        )}
        {fly && <Btn className="mt-1.5 w-full !py-1 text-[12px] max-sm:!py-2" onClick={() => patch({ moves: [...set.moves, { id: 1 + Math.max(0, ...set.moves.map((m) => m.id)), ch: "elevator", how: "pulse", v: "-1", at: "1", for: "2" }], time: set.time || "30" })}>{tr("+ zásah do řízení")}</Btn>}
        <More title={tr("Mez a sledované veličiny")}>
          {pick(tr("Mez: veličina"), set.bound.s, [["", "–"], ...shown.map((k): [string, string] => [k, signalName(k)])], (s) => patch({ bound: { ...set.bound, s } }))}
          {input(tr("Nejvýš"), set.bound.max, (max) => patch({ bound: { ...set.bound, max } }))}
          {input(tr("Nejméně"), set.bound.min, (min) => patch({ bound: { ...set.bound, min } }))}
          <div className="col-span-2 flex flex-wrap gap-1 py-1.5" role="group" aria-label={tr("Sledované veličiny")}>
            {shown.map((k) => {
              const on = set.show.split(" ").includes(k);
              return <button key={k} type="button" aria-pressed={on} className={`rounded border px-2 py-1 text-[11.5px] max-sm:min-h-[40px] ${on ? "border-brand bg-brand/10" : "border-[#cfd6de]"}`} onClick={() => patch({ show: (on ? set.show.split(" ").filter((q) => q !== k) : [...set.show.split(" "), k]).filter(Boolean).join(" ") })}>{signalName(k)}</button>;
            })}
          </div>
        </More>
        {got.err && (
          <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">
            {got.err}
            {got.fix && <span className="block text-[#26303b]">{tr("Oprava: {0}", got.fix)}</span>}
          </p>
        )}
        {(!fly || got.cmd?.job.time) && <Toggle label={tr("Uložit i záznam letu pro přístroje a pohyb ve 3D")} checked={record} onChange={setRecord} />}
        <AnswerView a={a} mark="flight" line={ready} graph={graph} onGraph={setGraph} run={run} top />
      </div>
    </FloatPanel>
  );
}
