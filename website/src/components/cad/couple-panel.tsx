"use client";
/**
 * Průvodce výpočtem (vlna 28, SI28-10 a SI28-14): čtyři kroky – proud, držení, teplo, kontrola a závěr. Zadání je celou dobu jeden
 * řádek příkazu `souběh` (w28soubeh/), okno ho jen skládá; výsledek řekne vyhovuje / nevyhovuje, kde a proč.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { cad, isCancelled } from "@/cad/client";
import { geometrySig } from "@/cad/engine/result-key";
import { cadLocale, tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import type { Opening } from "@/cad/w28kanaly/openings";
import { cavityOf } from "@/cad/w28kanaly/request";
import { openingText } from "@/cad/w28kanaly/text";
import { mechOf, type Mech } from "@/cad/w28pevnost/material";
import { BANDS, linearColors, probeOf, showScale, strengthMesh } from "@/cad/w28pevnost/picture";
import { checkInput, stops, type Issue, type Step } from "@/cad/w28soubeh/check";
import { couple, type CoupleOut, type Phase } from "@/cad/w28soubeh/couple";
import { coupleLine, parseCoupleLine, SAFETY, type CoupleCmd } from "@/cad/w28soubeh/parse";
import { coupleKv, coupleLimits, coupleNotes, coupleRows, judge } from "@/cad/w28soubeh/text";
import { thermOf, type Therm } from "@/cad/w28teplo/material";
import type { Quality, V3 } from "@/cad/w28tunel/job";
import { DESK, PHONE, TunnelInput } from "@/cad/w28tunel/request";
import { pascal } from "@/cad/w28tunel/text";
import type { CompareView } from "./compare-dialog";
import { CalcTasks, type CalcStore } from "./calc-tasks";
import { reportGuiError } from "./gui-error-report";
import { Num } from "./props";
import { ProofOf, VerdictBox } from "./sim-verdict";
import { Btn, Field, FloatPanel, Segmented, selectCls, Toggle } from "./ui";

const STEPS: readonly Step[] = ["flow", "hold", "heat", "limits"];
const AXES = ["+X", "-X", "+Y", "-Y", "+Z", "-Z"] as const;
type Kind = "air" | "water" | "oil";
type Hold = { slide: boolean; faces: number[] };
type Warm = { kind: "power" | "temp"; faces: number[]; v: number };
type Port = { role: "in" | "out" | "plug"; flow: number; bar: number };
type Done = { sig: string; r: CoupleOut; cmd: CoupleCmd; mech: Mech; therm: Therm | null };
type Map = "press" | "stress" | "temp";
const PHASE: Record<Phase, [number, number]> = { flow: [0, 0.8], heat: [0.8, 1], strength: [0.8, 1] };
const WORD = { air: "vzduch", water: "voda", oil: "olej 46" } as const;
const fs = (f: readonly number[]) => f.map((i) => `F${i + 1}`).join(";");
/** zadání z okna používá jen čísla ploch */
const facesOf = (r: readonly string[]): number[] => r.join(";").split(";").flatMap((s) => (/^F\d+$/i.test(s) ? [Number(s.slice(1)) - 1] : []));

export function CouplePanel({ doc, store, faces, run: say, onSelect, onView, onFit, onClose }: { doc: CadDoc; store: CalcStore; faces: number[]; run: (line: string) => unknown; onSelect: (faces: number[]) => void; onView: (v: CompareView | null) => void; onFit: (center: V3, radius: number) => void; onClose: () => void }) {
  const [step, setStep] = useState<Step>("flow");
  const [way, setWay] = useState<"out" | "in">("out");
  const [kind, setKind] = useState<Kind>("air");
  const [temp, setTemp] = useState(20);
  const [speed, setSpeed] = useState(20);
  const [kmh, setKmh] = useState(false);
  const [dir, setDir] = useState<(typeof AXES)[number]>("+X");
  const [high, setHigh] = useState(false);
  const [alt, setAlt] = useState(1000);
  const [quality, setQuality] = useState<Quality>("quick");
  const [cave, setCave] = useState<{ sig: string; list: Opening[]; why?: string } | null>(null);
  const [ports, setPorts] = useState<Record<number, Port>>({});
  const [hold, setHold] = useState<Hold[]>([]);
  const [warm, setWarm] = useState(false);
  const [start, setStart] = useState(20);
  const [watts, setWatts] = useState(0);
  const [warms, setWarms] = useState<Warm[]>([]);
  const [hot, setHot] = useState(0);
  const [safety, setSafety] = useState(SAFETY);
  const [move, setMove] = useState(0);
  const [part, setPart] = useState<{ phase: Phase; p: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Done | null>(null);
  const [show, setShow] = useState(true);
  const [what, setWhat] = useState<Map>("stress");
  const [sent, setSent] = useState(false);
  const [box, setBox] = useState<{ sig: string; min: V3; max: V3; count: number } | null>(null);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 360 : Math.min(360, window.innerWidth - 16)));
  const stop = useRef<AbortController | null>(null);
  const sig = geometrySig(doc);
  const stale = !!res && res.sig !== sig;
  const view = useRef(onView);
  view.current = onView;
  const model = useRef(doc);
  model.current = doc;
  useEffect(() => () => {
    stop.current?.abort();
    view.current(null);
  }, []);
  const bare = (t: string) => t.replace(/^[^:]+: /, "");
  // rozměry dílu pro kontrolu zadání
  useEffect(() => {
    let off = false;
    cad.topology(model.current).then((t) => !off && t && setBox({ sig, min: [...t.bbox[0]], max: [...t.bbox[1]], count: t.faces.length }), (e) => {
      if (!off && !isCancelled(e)) reportGuiError("model.couple", e);
    });
    return () => void (off = true);
  }, [sig]);
  // otvory kanálů, když tekutina teče dílem
  useEffect(() => {
    if (way !== "in") return;
    let off = false;
    cavityOf(cad, model.current).then(
      (c) => {
        if (off) return;
        setCave({ sig, list: c.openings });
        setPorts((old) => (Object.keys(old).length === c.openings.length ? old : Object.fromEntries(c.openings.map((o, i) => [o.id, { role: i === 0 ? "in" : i === 1 ? "out" : "plug", flow: 10, bar: 0 }]))));
      },
      (e) => {
        if (off || isCancelled(e)) return;
        if (e instanceof TunnelInput) return setCave({ sig, list: [], why: bare(e.message) });
        reportGuiError("model.couple", e);
        setErr(tr("Otvory dílu se nepodařilo najít."));
      },
    );
    return () => void (off = true);
  }, [way, sig]);

  const num = (v: number) => String(Number(v.toPrecision(8)));
  const open = cave?.sig === sig ? cave.list : [];
  const line = [
    "souběh",
    way === "out"
      ? `tunel ${WORD[kind === "oil" ? "water" : kind]} ${high && kind === "air" ? "" : num(temp)} rychlost ${num(kmh ? speed / 3.6 : speed)} m/s směr ${dir} ${{ quick: "rychle", normal: "", fine: "jemně" }[quality]}${high && kind === "air" ? ` výška ${num(alt)} m` : ""}`
      : `proudění ${WORD[kind]} ${num(temp)} ${open.map((o) => (ports[o.id]?.role === "in" ? `vstup ${o.id} průtok ${num(ports[o.id].flow)} l/min` : ports[o.id]?.role === "out" ? `výstup ${o.id}${ports[o.id].bar ? ` tlak ${num(ports[o.id].bar)} bar` : ""}` : "")).filter(Boolean).join(" ")} ${{ quick: "rychle", normal: "", fine: "jemně" }[quality]}`,
    warm || start !== 20 || hot ? `teplo ${warm ? `${warms.map((q) => `${q.kind === "power" ? "výkon" : "teplota"} ${fs(q.faces)} ${num(q.v)}`).join(" ")} ${watts ? `zdroj ${num(watts)}` : ""}` : ""} výchozí ${num(start)}${hot ? ` dovoleno ${num(hot)}` : ""}` : "",
    `pevnost ${hold.map((h) => `${h.slide ? "posuvná" : "podpora"} ${fs(h.faces)}`).join(" ")}`,
    `bezpečnost ${num(Math.max(1, safety))}`,
    move > 0 ? `průhyb ${num(move)} mm` : "",
  ].filter(Boolean).join(" ").replace(/\s+/g, " ");
  const mech = mechOf(doc);
  const therm = thermOf(doc);
  const known = box?.sig === sig ? box : null;
  /** zadání a jeho kontrola; co okno ještě nemá, hlásí jako chybějící */
  const input = useMemo((): { cmd: CoupleCmd | null; list: Issue[] } => {
    const list: Issue[] = [];
    if (!hold.length) list.push({ step: "hold", state: "bad", text: tr("chybí podpora – vyberte plochu, za kterou je díl držený") });
    if (way === "out" && !(speed > 0)) list.push({ step: "flow", state: "bad", text: tr("zadejte rychlost proudu") });
    if (way === "in" && (cave?.sig !== sig || cave.why || !cave.list.length)) list.push({ step: "flow", state: "bad", text: cave?.why ?? (cave?.sig === sig ? tr("díl nemá otvor, kterým by tekutina mohla téct") : tr("hledám otvory dílu")) });
    if (way === "in" && open.length && !open.some((o) => ports[o.id]?.role === "in")) list.push({ step: "flow", state: "bad", text: tr("zvolte otvor, kterým tekutina vtéká") });
    if (way === "in" && open.length && !open.some((o) => ports[o.id]?.role === "out")) list.push({ step: "flow", state: "bad", text: tr("zvolte otvor, kterým tekutina vytéká") });
    if (list.length) return { cmd: null, list };
    try {
      const cmd = parseCoupleLine(line)!;
      return { cmd, list: checkInput(cmd, { doc, mech, therm, faces: (r) => facesOf(r), count: known?.count ?? 0, box: known }) };
    } catch (e) {
      // rozepsané zadání: věta rozboru ukáže, co doplnit
      return { cmd: null, list: [{ step: "flow", state: "bad", text: bare((e as Error).message).split(" – ")[0] }] };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- materiál a zadání plynou z řádku, dokumentu a rozměrů
  }, [line, sig, known, cave, hold.length, doc.material, doc.materialName]);

  const map = !res ? null : what === "press" ? res.r.press : what === "temp" ? (res.r.heat?.map ?? null) : (res.r.strength.map ?? null);
  const span = useMemo(() => {
    if (!map) return [0, 1];
    let [lo, hi] = [Infinity, -Infinity];
    for (const v of map.vm) [lo, hi] = [Math.min(lo, v), Math.max(hi, v)];
    return [what === "stress" ? 0 : lo, hi];
  }, [map, what]);
  useEffect(() => {
    if (!map || stale || !show) return view.current(null);
    const { mesh, colors } = strengthMesh(map, what === "stress" ? showScale(map) : 0, span[0]);
    const at = probeOf(map, mesh);
    view.current({
      mesh,
      colors: linearColors(colors),
      ghosts: [],
      probe: (p) => {
        const v = at(p);
        return v === null ? null : what === "press" ? pascal(v) : `${v.toLocaleString(cadLocale(), { maximumSignificantDigits: 3 })} ${what === "temp" ? "°C" : "MPa"}`;
      },
    });
  }, [map, what, span, stale, show]);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (res) result.current?.scrollIntoView({ block: "start" });
  }, [res]);

  const go = async () => {
    const { cmd } = input;
    if (!cmd || !mech) return;
    const c = new AbortController();
    stop.current = c;
    setErr(null);
    setSent(false);
    setPart({ phase: "flow", p: 0 });
    let phase: Phase = "flow";
    const quit = () => void (phase !== "flow" && cad.cancel());
    c.signal.addEventListener("abort", quit);
    try {
      const r = await couple(cad, { doc, cmd, mech, therm, faces: (q) => facesOf(q), count: known?.count ?? 0, budget: phone ? PHONE : DESK }, { signal: c.signal, progress: (f, p) => { phase = f; if (!c.signal.aborted) setPart({ phase: f, p }); } });
      if (c.signal.aborted) return;
      setRes({ sig, r, cmd, mech, therm });
      onSelect([]);
      setShow(true);
      setWhat("stress");
    } catch (e) {
      if (isCancelled(e) || c.signal.aborted) return; // zrušil uživatel
      if (e instanceof TunnelInput) return setErr(bare(e.message)); // zadání, které spočítat nejde – věta pro uživatele
      reportGuiError("model.couple", e);
      setErr(tr("Výpočet se nepovedl. Zkuste ho spustit znovu."));
    } finally {
      if (stop.current === c) {
        stop.current = null;
        setPart(null);
      }
    }
  };
  const busy = part !== null;
  const done = part ? PHASE[part.phase][0] + (PHASE[part.phase][1] - PHASE[part.phase][0]) * part.p : 0;
  const v = res ? judge(res.r, res.cmd, res.mech, res.therm) : null;
  const field = (l: string, val: number, on: (x: number) => void, suffix: string, o: { step?: number; min?: number } = {}) => <Num label={l} suffix={suffix} length={false} value={val} onChange={on} {...o} />;
  const stepText: Record<Step, string> = { flow: tr("Proud"), hold: tr("Držení"), heat: tr("Teplo"), limits: tr("Závěr") };
  const mark = (s: Step): string => {
    const q = input.list.filter((x) => x.step === s);
    return q.some((x) => x.state === "bad") ? "bad" : q.some((x) => x.state === "warn") ? "warn" : q.length ? "ok" : "none";
  };
  const dot = { bad: "bg-brand", warn: "bg-amber-400", ok: "bg-emerald-500", none: "bg-[#cfd6de]" } as Record<string, string>;
  const ink = { bad: "text-brand-600", warn: "text-amber-900", ok: "text-emerald-800" } as const;
  const sign = { bad: "✗", warn: "!", ok: "✓" } as const;
  const gone = (on: () => void) => <button type="button" aria-label={tr("Odebrat")} className="min-h-8 min-w-8 text-[15px] text-[#6b7785] hover:text-brand" onClick={on}>×</button>;
  const pickFirst = !faces.length ? tr("Nejdřív vyberte plochu v modelu.") : undefined;
  const chosen = <p className="mb-1 text-[12px] text-[#5b6776]">{faces.length ? tr("Vybrané plochy: {0}", faces.map((f) => `F${f + 1}`).join(", ")) : tr("Vyberte v modelu plochu.")}</p>;
  const next = STEPS[STEPS.indexOf(step) + 1];
  const unitOf = { press: "Pa", temp: "°C", stress: "MPa" }[what];
  const tick = (x: number) => x.toLocaleString(cadLocale(), { maximumSignificantDigits: 3 });
  return (
    <FloatPanel winId="couple" title={tr("Průvodce výpočtem")} tab={tr("Průvodce")} icon="couple" tone="tool" onClose={onClose} width={width}>
      <div data-couple-panel data-couple-state={busy ? "busy" : err ? "error" : stale ? "stale" : res ? "done" : "empty"} data-couple-step={step} data-couple-line={line} data-couple-ready={input.cmd && !stops(input.list) ? "1" : undefined} data-couple-vm={res?.r.strength.stat?.vm.v} data-couple-pmax={res?.r.hi} className={phone ? "max-h-[40vh] overflow-y-auto pr-1" : "max-h-[64vh] overflow-y-auto pr-1"}>
        <div role="tablist" className="mb-2 grid grid-cols-4 gap-1">
          {STEPS.map((s, i) => (
            <button key={s} type="button" role="tab" aria-selected={step === s} data-couple-tab={s} data-couple-mark={mark(s)} onClick={() => setStep(s)} className={`min-h-9 rounded border px-1 text-[12px] ${step === s ? "border-brand font-semibold text-brand-600" : "border-[#cfd6de] text-[#26303b]"}`}>
              <span aria-hidden className={`mr-1 inline-block h-2 w-2 rounded-full ${dot[mark(s)]}`} />
              {i + 1} {stepText[s]}
            </button>
          ))}
        </div>
        <fieldset disabled={busy} className="disabled:opacity-60">
          {step === "flow" && (
            <>
              <Segmented size="sm" value={way} options={[{ v: "out", l: tr("Kolem dílu") }, { v: "in", l: tr("Uvnitř dílu") }]} onChange={(x) => { setWay(x); if (x === "out" && kind === "oil") setKind("water"); }} />
              <div className="mt-1.5"><Segmented size="sm" value={kind} options={[{ v: "air" as Kind, l: tr("Vzduch") }, { v: "water" as Kind, l: tr("Voda") }, ...(way === "in" ? [{ v: "oil" as Kind, l: tr("Olej VG 46") }] : [])]} onChange={(k) => setKind(k)} /></div>
              <div className="mt-1 grid grid-cols-2 gap-x-2">
                {way === "out" && field(tr("Rychlost proudu"), speed, setSpeed, kmh ? "km/h" : "m/s", { min: 0 })}
                {high && way === "out" && kind === "air" ? field(tr("Výška letu"), alt, setAlt, "m", { min: 0, step: 100 }) : field(tr("Teplota"), temp, setTemp, "°C")}
                {way === "out" && (
                  <Field label={tr("Proud míří")}>
                    <select className={selectCls} value={dir} onChange={(e) => setDir(e.target.value as (typeof AXES)[number])}>{AXES.map((a) => <option key={a} value={a}>{a}</option>)}</select>
                  </Field>
                )}
              </div>
              {way === "out" && <Toggle label={tr("Rychlost v km/h")} checked={kmh} onChange={(on) => { setKmh(on); setSpeed((s) => Number((on ? s * 3.6 : s / 3.6).toPrecision(4))); }} />}
              {way === "out" && kind === "air" && <Toggle label={tr("Vzduch podle výšky letu")} checked={high} onChange={setHigh} />}
              {way === "in" && (
                <ul className="mt-1.5 space-y-1.5">
                  {open.map((o) => {
                    const q = ports[o.id] ?? { role: "plug", flow: 10, bar: 0 };
                    const set = (p: Partial<Port>) => setPorts((x) => ({ ...x, [o.id]: { ...q, ...p } }));
                    return (
                      <li key={o.id} data-couple-port={o.id} className="rounded border border-[#dde3ea] px-2 py-1.5 text-[12px]">
                        <button type="button" className="min-h-8 font-medium" title={tr("Ukázat v modelu")} onClick={() => onFit([...o.at] as V3, 30)}>{tr("Otvor {0}", o.id)} · {openingText(o)}</button>
                        <Segmented size="sm" value={q.role} options={[{ v: "in", l: tr("Vstup") }, { v: "out", l: tr("Výstup") }, { v: "plug", l: tr("Zátka") }]} onChange={(role) => set({ role })} />
                        {q.role === "in" && field(tr("Průtok"), q.flow, (flow) => set({ flow }), "l/min", { min: 0 })}
                        {q.role === "out" && field(tr("Tlak za výstupem"), q.bar, (bar) => set({ bar }), "bar")}
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="mb-1 mt-1.5 text-[12px] font-medium">{tr("Jemnost výpočtu")}</p>
              <Segmented size="sm" value={quality} options={[{ v: "quick", l: tr("Rychlý") }, { v: "normal", l: tr("Běžný") }, { v: "fine", l: tr("Jemný") }]} onChange={(q) => setQuality(q)} />
            </>
          )}
          {step === "hold" && (
            <>
              {chosen}
              <div className="grid grid-cols-2 gap-1">
                <Btn disabled={!faces.length} title={pickFirst} onClick={() => { setShow(false); setHold((h) => [...h, { slide: false, faces }]); }}>{tr("Přidat vetknutí")}</Btn>
                <Btn disabled={!faces.length} title={pickFirst} onClick={() => { setShow(false); setHold((h) => [...h, { slide: true, faces }]); }}>{tr("Přidat posuvnou")}</Btn>
              </div>
              <ul className="mt-1.5 space-y-1">
                {hold.map((h, i) => (
                  <li key={i} data-couple-hold className="flex items-center justify-between rounded border border-[#dde3ea] px-2 text-[12px]">
                    <button type="button" className="min-h-8 text-left" title={tr("Ukázat v modelu")} onClick={() => { setShow(false); onSelect(h.faces); }}>{h.slide ? tr("Posuvná podpora") : tr("Vetknutí")} {h.faces.map((f) => `F${f + 1}`).join(", ")}</button>
                    {gone(() => setHold((q) => q.filter((_, k) => k !== i)))}
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-[11px] leading-snug text-[#5b6776]">{tr("Vetknutí drží plochu pevně (svar, sešroubování). Posuvná ji drží jen kolmo, díl se po ní může roztáhnout.")}</p>
              <p className="mt-1 text-[12px]">{tr("Materiál: {0}", doc.materialName ?? doc.material ?? "?")}</p>
            </>
          )}
          {step === "heat" && (
            <>
              <div className="grid grid-cols-2 gap-x-2">
                {field(tr("Výchozí teplota dílu"), start, setStart, "°C")}
                {field(tr("Dovolená teplota (0 = nezadáno)"), hot, setHot, "°C", { step: 10 })}
              </div>
              <Toggle label={tr("Díl ohřívá i něco jiného než tekutina")} checked={warm} onChange={setWarm} />
              {warm && (
                <>
                  {field(tr("Výkon vznikající v dílu"), watts, setWatts, "W", { min: 0 })}
                  {chosen}
                  <div className="grid grid-cols-2 gap-1">
                    <Btn disabled={!faces.length} title={pickFirst} onClick={() => { setShow(false); setWarms((q) => [...q, { kind: "power", faces, v: 50 }]); }}>{tr("Výkon na plochu")}</Btn>
                    <Btn disabled={!faces.length} title={pickFirst} onClick={() => { setShow(false); setWarms((q) => [...q, { kind: "temp", faces, v: 80 }]); }}>{tr("Daná teplota")}</Btn>
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {warms.map((h, i) => (
                      <li key={i} className="rounded border border-[#dde3ea] px-2 text-[12px]">
                        <div className="flex items-center justify-between"><span>{h.faces.map((f) => `F${f + 1}`).join(", ")}</span>{gone(() => setWarms((q) => q.filter((_, k) => k !== i)))}</div>
                        {field(h.kind === "power" ? tr("Výkon") : tr("Teplota"), h.v, (x) => setWarms((q) => q.map((r, k) => (k === i ? { ...r, v: x } : r))), h.kind === "power" ? "W" : "°C")}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <p className="mt-1.5 text-[11px] leading-snug text-[#5b6776]">{tr("Kolik tepla tekutina odvede, si program spočítá sám z rychlosti a tekutiny.")}</p>
            </>
          )}
          {step === "limits" && (
            <div className="grid grid-cols-2 gap-x-2">
              {field(tr("Žádaná bezpečnost"), safety, setSafety, "", { min: 1, step: 0.1 })}
              {field(tr("Dovolený průhyb (0 = nezadáno)"), move, setMove, "mm", { min: 0, step: 0.1 })}
            </div>
          )}
        </fieldset>
        <ul data-couple-issues className="mt-2 space-y-0.5 text-[11.5px] leading-snug">
          {input.list.filter((q) => step === "limits" || q.step === step).map((q, i) => (
            <li key={i} data-couple-issue={q.state} className={ink[q.state]}>
              <span aria-hidden className="mr-1 font-bold">{sign[q.state]}</span>
              {q.step !== step && q.state !== "ok" ? <button type="button" className="min-h-6 text-left underline" onClick={() => setStep(q.step)}>{q.text}</button> : q.text}
            </li>
          ))}
        </ul>
        {next && !busy && <Btn className="mt-2 w-full" onClick={() => setStep(next)}>{tr("Dál: {0}", stepText[next])}</Btn>}
        {busy ? (
          <div className="mt-2" data-couple-progress={done}>
            <div role="progressbar" aria-valuenow={Math.round(done * 100)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded bg-[#e3e8ee]"><div className="h-full bg-brand" style={{ width: `${Math.max(2, done * 100)}%` }} /></div>
            <p className="mt-1 text-[12px] text-[#5b6776]">{{ flow: tr("Počítám proudění"), heat: tr("Počítám teplo a pevnost"), strength: tr("Počítám pevnost") }[part.phase]} · {Math.round(done * 100)} %</p>
            <Btn onClick={() => stop.current?.abort()} className="mt-1 w-full">{tr("Zrušit výpočet")}</Btn>
          </div>
        ) : step === "limits" ? (
          <Btn primary disabled={!input.cmd || stops(input.list)} onClick={() => void go()} className="mt-2 w-full">{tr("Spočítat a posoudit")}</Btn>
        ) : null}
        {err && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{err}</p>}
        {stale && !busy && <p data-vystraha="pozor" className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[12px]">{tr("Díl se od výpočtu změnil – spočítejte znovu.")}</p>}
        {res && v && !stale && !busy && step === "limits" && (
          <div ref={result} data-couple-result className="mt-2 border-t border-[#edf1f5] pt-0.5">
            <VerdictBox v={{ state: v.state, text: v.text.split(": ")[0] }} mark={{ "data-couple-verdict": "" }} />
            <ProofOf kind="couple" kv={coupleKv(res.r, res.cmd, res.mech, v)} />
            <ul className="mt-1.5 space-y-1 text-[12px] leading-snug">
              {v.checks.map((q, i) => (
                <li key={i} data-couple-check={q.id} className={ink[q.state]}>
                  <span aria-hidden className="mr-1 font-bold">{sign[q.state]}</span>{q.text}
                  {q.at && <button type="button" className="ml-1 min-h-6 underline" onClick={() => onFit(q.at!.p, 0.25 * res.r.size)}>{tr("ukázat")}</button>}
                  {q.tip && q.state !== "ok" && <span className="block text-[#26303b]">{tr("Co s tím: {0}", q.tip)}</span>}
                </li>
              ))}
            </ul>
            <Toggle label={tr("Barevná mapa v modelu")} checked={show} onChange={setShow} />
            {show && (
              <>
                <Segmented size="sm" value={what} options={[{ v: "stress" as Map, l: tr("Napětí") }, { v: "press" as Map, l: tr("Tlak") }, ...(res.r.heat ? [{ v: "temp" as Map, l: tr("Teplota") }] : [])]} onChange={(x) => setWhat(x)} />
                <div aria-hidden data-couple-legend className="mb-1 mt-1">
                  <div className="flex h-3 overflow-hidden rounded">{BANDS.map((c, i) => <span key={i} className="flex-1" style={{ background: `rgb(${c.join(" ")})` }} />)}</div>
                  <div className="flex justify-between text-[10.5px] tabular-nums text-[#5b6776]"><span>{tick(span[0])}</span><span>{tick((span[0] + span[1]) / 2)}</span><span>{tick(span[1])} {unitOf}</span></div>
                </div>
              </>
            )}
            <table className="mt-1 w-full text-[12px]">
              <tbody>{coupleRows(res.r, v).map(([a, b]) => <tr key={a} className="border-b border-[#edf1f5]"><td className="py-1 pr-2 text-[#5b6776]">{a}</td><td className="py-1 text-right tabular-nums">{b}</td></tr>)}</tbody>
            </table>
            <ul className="mt-1.5 space-y-0.5 text-[11.5px] leading-snug text-[#26303b]">
              {coupleNotes(res.r).map((t, i) => <li key={i}>{t}</li>)}
              <li>{coupleLimits()}</li>
            </ul>
            <Btn className="mt-2 w-full" disabled={sent} title={tr("Příkaz se spočítá znovu a výsledek se zapíše do protokolu.")} onClick={() => (setSent(true), void say(coupleLine(res.cmd)))}>{sent ? tr("Zapsáno do protokolu") : tr("Zapsat do protokolu")}</Btn>
          </div>
        )}
        <CalcTasks kind="couple" doc={doc} done={stale ? null : res} kv={res && v ? coupleKv(res.r, res.cmd, res.mech, v) : ""} store={store} />
      </div>
    </FloatPanel>
  );
}
