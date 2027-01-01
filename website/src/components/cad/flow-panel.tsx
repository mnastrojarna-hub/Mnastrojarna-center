"use client";
/**
 * Panel Potrubí a hydraulika (vlna 28, SI28-02): tlaková ztráta z úseků, čerpadlo a hydraulický válec. Počítá se hned při psaní
 * (w28potrubi/), stejně jako textové příkazy `potrubí` a `hydraulika válec`; do protokolu jde výpočet jako tentýž příkaz.
 */
import { useMemo, useState } from "react";
import { cadLocale, tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { curveChart } from "@/cad/w28potrubi/curve";
import { solveCylinder, type CylIn } from "@/cad/w28potrubi/cylinder";
import { LOCAL, ROUGH, solvePipe, type Fitting, type LocalId, type PipeIn, type RoughId, type Section } from "@/cad/w28potrubi/flow";
import { VG, type FluidSpec } from "@/cad/w28potrubi/fluid";
import { flowLine } from "@/cad/w28potrubi/line";
import type { FlowCmd } from "@/cad/w28potrubi/parse";
import { bar, cylKv, cylLimits, cylRows, lpm, n3, pipeKv, pipeLimits, SECTION_HEAD, sectionRows, verdictOf, watt } from "@/cad/w28potrubi/text";
import { hasTube, withTube } from "@/cad/w28potrubi/tube";
import { Num } from "./props";
import { ProofOf, VerdictBox } from "./sim-verdict";
import { Btn, Field, FloatPanel, Segmented, selectCls, Toggle } from "./ui";

/** délky v mm a m, tlaky v bar, 0 = nezadáno */
type Sec = { d: number; l: number; rise: number; rough: RoughId | "own"; eps: number; fittings: Fitting[]; suction: boolean; tube: boolean };
type Form = {
  fluid: FluidSpec["kind"]; t: number; vg: number; rho: number; mu: number; M: number;
  mode: "q" | "v" | "drop"; value: number; normal: boolean;
  pin: number; pout: number; allow: number; vmax: number; pump: boolean; eta: number; npsh: number;
};
type Cyl = { D: number; d: number; p: number; back: number; q: number; stroke: number; eta: number; need: number; pull: boolean };
const SEC: Sec = { d: 25, l: 10, rise: 0, rough: "steel", eps: 0.045, fittings: [], suction: false, tube: false };
const FORM: Form = { fluid: "water", t: 20, vg: 46, rho: 1000, mu: 1, M: 28, mode: "q", value: 50, normal: false, pin: 0, pout: 0, allow: 0, vmax: 0, pump: false, eta: 0, npsh: 0 };
const CYL: Cyl = { D: 63, d: 36, p: 160, back: 0, q: 40, stroke: 400, eta: 0, need: 0, pull: false };

const roughLabel = (k: RoughId): string =>
  ({ steel: tr("ocel nová"), stainless: tr("nerez"), drawn: tr("tažená trubka, měď"), plastic: tr("plast"), hose: tr("hadice"), zinc: tr("pozinkovaná"), iron: tr("litina"), rust: tr("zrezivělá ocel") })[k];
export const fitLabel = (k: LocalId): string =>
  ({ elbow: tr("Koleno 90°"), elbowThread: tr("Koleno 90° závitové"), elbow45: tr("Koleno 45°"), teeRun: tr("T-kus přímo"), teeBranch: tr("T-kus do odbočky"), ball: tr("Kulový ventil"), gate: tr("Šoupátko"), globe: tr("Sedlový ventil"), angle: tr("Rohový ventil"), check: tr("Zpětná klapka"), inlet: tr("Vtok z nádrže, ostrý"), inletRound: tr("Vtok z nádrže, zaoblený"), exit: tr("Výtok do nádrže"), K: tr("Vlastní součinitel K"), Kv: tr("Kv z katalogu (m³/h)") })[k];
const some = (v: number) => (v ? v : undefined);

function pipeIn(f: Form, secs: readonly Sec[]): PipeIn {
  const gas = f.fluid === "air" || f.fluid === "gas";
  const mu = f.mu / 1000;
  const fluid: FluidSpec = f.fluid === "water" || f.fluid === "air" ? { kind: f.fluid, t: f.t } : f.fluid === "oil" ? { kind: "oil", vg: f.vg, t: f.t } : f.fluid === "gas" ? { kind: "gas", t: f.t, M: f.M, mu } : { kind: "liquid", rho: f.rho, mu };
  const P = (v: number) => (v ? { v: v * 1e5 } : undefined)?.v;
  const pump = f.pump && !gas;
  return {
    fluid,
    sections: secs.map((s): Section => ({ d: s.d / 1000, l: s.l, rise: s.rise, eps: (s.rough === "own" ? s.eps : ROUGH[s.rough]) / 1000, fittings: s.fittings, ...(s.suction && pump ? { suction: true } : {}), ...(s.tube ? { tube: true } : {}) })),
    ...(f.mode === "q" ? { q: { v: f.value / 60_000, ...(gas && f.normal ? { normal: true } : {}) } } : f.mode === "v" ? { v: f.value } : { drop: f.value * 1e5 }),
    ...(f.pin ? { pin: P(f.pin) } : {}),
    ...(f.pout ? { pout: P(f.pout) } : {}),
    ...(f.allow ? { allow: P(f.allow) } : {}),
    ...(f.vmax ? { vmax: f.vmax } : {}),
    ...(pump ? { pump: { eta: some(f.eta / 100), npsh: some(f.npsh) } } : {}),
  };
}
const cylIn = (c: Cyl): CylIn => ({ D: c.D / 1000, d: c.d / 1000, p: c.p * 1e5, back: c.back * 1e5, q: some(c.q / 60_000), stroke: some(c.stroke / 1000), eta: some(c.eta / 100), ...(c.need ? { need: { f: c.need * 1000, pull: c.pull } } : {}) });

/** tabulka: první sloupec popisky, další úseky nebo směry */
function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-[11.5px] tabular-nums">
        <thead>
          <tr>{head.map((h, i) => <th key={i} className={`border-b border-[#dde3ea] px-1.5 py-1 font-semibold ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-[#edf1f5]">{r.map((c, k) => <td key={k} className={`px-1.5 py-1 align-top ${k ? "text-right" : "text-left text-[#5b6776]"}`}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function FlowPanel({ doc, run, onClose }: { doc?: CadDoc; run: (line: string) => unknown; onClose: () => void }) {
  const [tab, setTab] = useState<"pipe" | "cylinder">("pipe");
  const [f, setF] = useState<Form>(FORM);
  const [secs, setSecs] = useState<Sec[]>(() => [hasTube(doc) ? { ...SEC, tube: true } : SEC]);
  const [cyl, setCyl] = useState<Cyl>(CYL);
  const [sent, setSent] = useState(false);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 400 : Math.min(400, window.innerWidth - 16)));
  const set = (p: Partial<Form>) => (setSent(false), setF((o) => ({ ...o, ...p })));
  const setC = (p: Partial<Cyl>) => (setSent(false), setCyl((o) => ({ ...o, ...p })));
  const patch = (i: number, p: Partial<Sec>) => (setSent(false), setSecs((q) => q.map((s, k) => (k === i ? { ...s, ...p } : s))));
  const gas = f.fluid === "air" || f.fluid === "gas";
  const pump = f.pump && !gas;
  const tube = hasTube(doc);

  const out = useMemo(() => {
    try {
      if (tab === "cylinder") {
        const c = cylIn(cyl);
        return { cmd: { k: "cylinder", in: c } as FlowCmd, cyl: solveCylinder(c), ram: c };
      }
      const raw = pipeIn(f, secs);
      const t = withTube(raw, doc);
      const r = solvePipe(t.in);
      return { cmd: { k: "pipe", in: raw, chart: false } as FlowCmd, pipe: r, used: t.in, note: t.note };
    } catch (e) {
      noteBug(e, "flow-panel.solve");
      return { err: (e as Error).message.replace(/^[^:]+: /, "").replace(/ – (potrubí|hydraulika) .*$/, "") };
    }
  }, [tab, f, secs, cyl, doc]);

  const N = (label: string, v: number, on: (x: number) => void, suffix: string, o: { step?: number; min?: number; hint?: string } = {}) => <Num label={label} suffix={suffix} length={false} min={0} value={v} onChange={on} {...o} />;
  const section = (s: Sec, i: number) => (
    <li key={i} data-flow-section={i + 1} className="rounded border border-[#dde3ea] px-2 py-1.5">
      <div className="flex items-center justify-between text-[12px]">
        <b>{pump ? (s.suction ? tr("Úsek {0} – sání", i + 1) : tr("Úsek {0} – výtlak", i + 1)) : tr("Úsek {0}", i + 1)}</b>
        {secs.length > 1 && <button type="button" aria-label={tr("Odebrat úsek {0}", i + 1)} className="min-h-8 min-w-8 text-[15px] text-[#6b7785] hover:text-brand" onClick={() => (setSent(false), setSecs((q) => q.filter((_, k) => k !== i)))}>×</button>}
      </div>
      {tube && <Toggle label={tr("Rozměry z trubky v dílu")} checked={s.tube} onChange={(v) => patch(i, { tube: v })} />}
      {pump && (i === 0 || secs[i - 1].suction) && <Toggle label={tr("Před čerpadlem (sání)")} checked={s.suction} onChange={(v) => patch(i, { suction: v })} />}
      <div className="grid grid-cols-2 gap-x-2">
        {!s.tube && N(tr("Vnitřní průměr"), s.d, (d) => patch(i, { d }), "mm")}
        {!s.tube && N(tr("Délka"), s.l, (l) => patch(i, { l }), "m")}
        {N(tr("Převýšení"), s.rise, (rise) => patch(i, { rise }), "m", { min: undefined })}
        <Field label={tr("Stěna trubky")}>
          <select className={selectCls} value={s.rough} onChange={(e) => patch(i, { rough: e.target.value as Sec["rough"] })}>
            {(Object.keys(ROUGH) as RoughId[]).map((k) => <option key={k} value={k}>{`${roughLabel(k)} (${ROUGH[k].toLocaleString(cadLocale(), { maximumFractionDigits: 4 })} mm)`}</option>)}
            <option value="own">{tr("vlastní drsnost")}</option>
          </select>
        </Field>
        {s.rough === "own" && N(tr("Drsnost"), s.eps, (eps) => patch(i, { eps }), "mm", { step: 0.01 })}
      </div>
      {s.fittings.map((q, k) => {
        const fit = (p: Partial<Fitting>) => patch(i, { fittings: s.fittings.map((o, j) => (j === k ? { ...o, ...p } : o)) });
        return (
          <div key={k} data-flow-fitting={q.id} className="flex items-end gap-2 border-t border-[#edf1f5] pt-1 text-[12px]">
            <span className="flex-1 pb-2.5">{fitLabel(q.id)}{q.id !== "K" && q.id !== "Kv" ? ` (K ${LOCAL[q.id].toLocaleString(cadLocale())})` : ""}</span>
            {(q.id === "K" || q.id === "Kv") && <span className="w-20">{N(q.id, q.v ?? 1, (v) => v > 0 && fit({ v }), "", { step: 0.1 })}</span>}
            <span className="w-20">{N(tr("Počet"), q.n, (n) => fit({ n: Math.max(1, Math.round(n)) }), "×", { min: 1 })}</span>
            <button type="button" aria-label={tr("Odebrat odpor")} className="mb-1 min-h-8 min-w-8 text-[15px] text-[#6b7785] hover:text-brand" onClick={() => patch(i, { fittings: s.fittings.filter((_, j) => j !== k) })}>×</button>
          </div>
        );
      })}
      <select aria-label={tr("Přidat koleno, ventil nebo jiný odpor")} value="" onChange={(e) => e.target.value && patch(i, { fittings: [...s.fittings, { id: e.target.value as LocalId, n: 1, ...(e.target.value === "K" ? { v: 1 } : e.target.value === "Kv" ? { v: 10 } : {}) }] })} className={`${selectCls} mt-1`}>
        <option value="">{tr("+ koleno, ventil, jiný odpor…")}</option>
        {([...Object.keys(LOCAL), "Kv", "K"] as LocalId[]).map((k) => <option key={k} value={k}>{fitLabel(k)}</option>)}
      </select>
    </li>
  );
  const v = out.pipe ? verdictOf(out.pipe.checks) : out.cyl ? verdictOf(out.cyl.checks) : null;
  const head = SECTION_HEAD();
  const rows = out.pipe ? sectionRows(out.pipe, out.used!) : [];
  return (
    <FloatPanel winId="flow" title={tr("Potrubí a hydraulika")} tab={tr("Potrubí")} icon="flow" tone="tool" onClose={onClose} width={width}>
      <div data-flow-panel data-flow-state={out.err ? "error" : v?.state} data-flow-loss={out.pipe?.loss} data-flow-force={out.cyl?.out.force} className={phone ? "max-h-[52vh] overflow-y-auto pr-1" : "max-h-[68vh] overflow-y-auto pr-1"}>
        <Segmented size="sm" value={tab} options={[{ v: "pipe", l: tr("Potrubí") }, { v: "cylinder", l: tr("Hydraulický válec") }]} onChange={(x) => (setSent(false), setTab(x))} />
        {tab === "pipe" ? (
          <>
            <div className="grid grid-cols-2 gap-x-2">
              <Field label={tr("Kapalina nebo plyn")}>
                <select className={selectCls} value={f.fluid} onChange={(e) => {
                  const fluid = e.target.value as Form["fluid"];
                  set({ fluid, t: fluid === "oil" ? 40 : 20, ...(fluid === "air" || fluid === "gas" ? { pin: f.pin || 6, normal: true } : {}) });
                }}>
                  <option value="water">{tr("Voda")}</option>
                  <option value="oil">{tr("Hydraulický olej")}</option>
                  <option value="air">{tr("Vzduch")}</option>
                  <option value="liquid">{tr("Vlastní kapalina")}</option>
                  <option value="gas">{tr("Vlastní plyn")}</option>
                </select>
              </Field>
              {f.fluid !== "liquid" && N(tr("Teplota"), f.t, (t) => set({ t }), "°C", { min: undefined })}
              {f.fluid === "oil" && (
                <Field label={tr("Třída ISO VG")}>
                  <select className={selectCls} value={f.vg} onChange={(e) => set({ vg: Number(e.target.value) })}>{VG.map((x) => <option key={x} value={x}>{x}</option>)}</select>
                </Field>
              )}
              {f.fluid === "liquid" && N(tr("Hustota"), f.rho, (rho) => set({ rho }), "kg/m³")}
              {f.fluid === "gas" && N(tr("Molární hmotnost"), f.M, (M) => set({ M }), "g/mol")}
              {(f.fluid === "liquid" || f.fluid === "gas") && N(tr("Viskozita"), f.mu, (mu) => set({ mu }), "mPa·s", { step: 0.1 })}
              <Field label={tr("Zadáno")}>
                <select className={selectCls} value={f.mode} onChange={(e) => set({ mode: e.target.value as Form["mode"], value: { q: 50, v: 2, drop: 0.5 }[e.target.value as Form["mode"]] })}>
                  <option value="q">{tr("průtok")}</option>
                  <option value="v">{tr("rychlost")}</option>
                  <option value="drop">{tr("rozdíl tlaku k dispozici")}</option>
                </select>
              </Field>
              {N(f.mode === "q" ? tr("Průtok") : f.mode === "v" ? tr("Rychlost") : tr("Rozdíl tlaku"), f.value, (value) => set({ value }), f.mode === "q" ? (gas && f.normal ? "Nl/min" : "l/min") : f.mode === "v" ? "m/s" : "bar", { step: f.mode === "q" ? 5 : 0.1 })}
            </div>
            {gas && f.mode === "q" && <Toggle label={tr("Průtok v normálních litrech (0 °C, 1,013 bar)")} checked={f.normal} onChange={(normal) => set({ normal })} />}
            <ol className="mt-1 space-y-1.5">{secs.map(section)}</ol>
            <Btn className="mt-1.5 w-full !py-1 text-[12px]" onClick={() => (setSent(false), setSecs((q) => [...q, { ...q[q.length - 1], fittings: [], rise: 0, tube: false, suction: false }]))}>{tr("+ další úsek (jiný průměr)")}</Btn>
            {!gas && <Toggle label={tr("Kapalinu žene čerpadlo")} checked={f.pump} onChange={(p) => set({ pump: p, ...(p && f.mode === "drop" ? { mode: "q", value: 50 } : {}) })} />}
            {pump && (
              <div className="grid grid-cols-2 gap-x-2">
                {N(tr("Účinnost čerpadla"), f.eta, (eta) => set({ eta: Math.min(100, eta) }), "%")}
                {N(tr("NPSH čerpadla"), f.npsh, (npsh) => set({ npsh }), "m", { step: 0.1 })}
              </div>
            )}
            <details className="mt-1 border-t border-[#edf1f5] pt-1.5" open={gas || undefined}>
              <summary className="cursor-pointer text-[12px] font-medium">{tr("Tlaky a meze (0 = nezadáno)")}</summary>
              <div className="grid grid-cols-2 gap-x-2">
                {N(tr("Přetlak na vstupu"), f.pin, (pin) => set({ pin }), "bar", { step: 0.5, min: undefined })}
                {N(tr("Potřebný přetlak na konci"), f.pout, (pout) => set({ pout }), "bar", { step: 0.5 })}
                {N(tr("Dovolená ztráta"), f.allow, (allow) => set({ allow }), "bar", { step: 0.1 })}
                {N(tr("Dovolená rychlost"), f.vmax, (vmax) => set({ vmax }), "m/s", { step: 0.5 })}
              </div>
            </details>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-x-2">
              {N(tr("Průměr pístu"), cyl.D, (D) => setC({ D }), "mm")}
              {N(tr("Průměr pístnice"), cyl.d, (d) => setC({ d }), "mm")}
              {N(tr("Tlak"), cyl.p, (p) => setC({ p }), "bar", { step: 5 })}
              {N(tr("Protitlak"), cyl.back, (back) => setC({ back }), "bar")}
              {N(tr("Průtok"), cyl.q, (q) => setC({ q }), "l/min", { step: 5 })}
              {N(tr("Zdvih"), cyl.stroke, (stroke) => setC({ stroke }), "mm", { step: 10 })}
              {N(tr("Účinnost (0 = bez tření)"), cyl.eta, (eta) => setC({ eta: Math.min(100, eta) }), "%")}
              {N(tr("Potřebná síla (0 = nezadáno)"), cyl.need, (need) => setC({ need }), "kN")}
            </div>
            {cyl.need > 0 && <Toggle label={tr("Sílu potřebuji při zasouvání")} checked={cyl.pull} onChange={(pull) => setC({ pull })} />}
          </>
        )}
        {out.err && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{out.err}</p>}
        {v && <VerdictBox v={v} mark={{ "data-flow-verdict": "" }} />}
        {out.pipe && <ProofOf kind="flow" kv={pipeKv(out.pipe)} />}
        {out.cyl && <ProofOf kind="flow" kv={cylKv(out.cyl, out.ram)} />}
        {out.pipe && (
          <div data-flow-result>
            <Table head={[tr("Výsledek"), ...rows.map((r) => tr("Úsek {0}", r[0]))]} rows={head.slice(1).map((h, k) => [h, ...rows.map((r) => r[k + 1])])} />
            <ul className="mt-1.5 space-y-0.5 text-[12px]">
              <li><b>{tr("Ztráta celkem {0}", bar(out.pipe.loss))}</b>{out.pipe.rise ? ` + ${tr("převýšení {0}", bar(out.pipe.rise))}` : ""}{` · ${tr("průtok {0}", lpm(out.pipe.q))}`}{out.pipe.qn === undefined ? "" : ` (${tr("{0} Nl/min", n3(out.pipe.qn * 60_000))})`}</li>
              {out.pipe.pump && <li>{tr("Čerpadlo: tlak {0} (výška {1} m), hydraulický výkon {2}", bar(out.pipe.pump.dp), n3(out.pipe.pump.head), watt(out.pipe.pump.hydraulic))}{out.pipe.pump.shaft === undefined ? "" : `, ${tr("příkon na hřídeli {0}", watt(out.pipe.pump.shaft))}`}</li>}
              {out.pipe.pump?.npsha !== undefined && <li>{tr("Sání: NPSH k dispozici {0} m", n3(out.pipe.pump.npsha))}</li>}
            </ul>
            <div data-flow-chart className="mt-1.5 overflow-hidden rounded border border-[#dde3ea] [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: curveChart(out.pipe, out.used!, { width: 400, height: 250 }) }} />
          </div>
        )}
        {out.cyl && <Table head={[tr("Výsledek"), tr("Vysouvání"), tr("Zasouvání")]} rows={cylRows(out.cyl)} />}
        {out.cyl?.hydraulic !== undefined && <p className="mt-1 text-[12px]">{tr("Hydraulický příkon {0}", watt(out.cyl.hydraulic))}</p>}
        {!out.err && (
          <>
            <ul className="mt-1.5 space-y-0.5 text-[11.5px] leading-snug text-[#5b6776]">
              {[...(out.note ? [out.note] : []), ...(out.pipe ?? out.cyl)!.notes].map((t, i) => <li key={i}>{t}</li>)}
              <li>{out.pipe ? pipeLimits() : cylLimits()}</li>
            </ul>
            <Btn className="mt-2 w-full" disabled={sent} onClick={() => (setSent(true), void run(flowLine(out.cmd!)))}>{sent ? tr("Zapsáno do protokolu") : tr("Zapsat do protokolu")}</Btn>
          </>
        )}
      </div>
    </FloatPanel>
  );
}
