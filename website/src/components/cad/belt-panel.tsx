"use client";
/**
 * Panel Řemenový pohon (vlna 28, RE28-04): počet klínových řemenů nebo šířka HTD, předpětí a síla na hřídel. Počítá se hned při psaní
 * (w28remen/), stejně jako textový příkaz `řemenový pohon`; do protokolu jde výpočet jako tentýž příkaz.
 */
import { useMemo, useState } from "react";
import { tr } from "@/cad/i18n";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { verdictOf } from "@/cad/w28potrubi/text";
import { isTiming, loadText, LOADS, solveBelt, type BeltIn, type Load } from "@/cad/w28remen/belt";
import { beltLine } from "@/cad/w28remen/parse";
import { T_NAMES, V_NAMES } from "@/cad/w28remen/rating";
import { beltKv, beltLimits, beltRows } from "@/cad/w28remen/text";
import { Num } from "./props";
import { ProofOf, VerdictBox } from "./sim-verdict";
import { Btn, Field, FloatPanel, Segmented, selectCls, Toggle } from "./ui";

/** 0 = nezadáno, zvolí program */
type Form = { profile: BeltIn["profile"]; p: number; n1: number; n2: number; w1: number; w2: number; by: "a" | "L"; a: number; L: number; load: Load; hours: number; hard: boolean; c2: number; have: number };
const FORM: Form = { profile: "SPA", p: 5.5, n1: 1450, n2: 720, w1: 0, w2: 0, by: "a", a: 500, L: 1600, load: "medium", hours: 16, hard: false, c2: 0, have: 0 };
const some = (v: number) => (v ? v : undefined);

function beltIn(f: Form): BeltIn {
  const t = isTiming(f.profile);
  const q: BeltIn = {
    // obě řemenice určují převod samy
    profile: f.profile, p: f.p, n1: f.n1, n2: f.n2 || undefined, w1: some(f.w1), w2: some(f.w2), a: f.by === "a" ? f.a : undefined, L: f.by === "L" ? f.L : undefined,
    load: f.load, hours: f.hours, hard: f.hard || undefined, c2: some(f.c2), ...(t ? { width: some(f.have) } : { count: some(f.have) }),
  };
  return Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined)) as BeltIn;
}

export function BeltPanel({ run, onClose }: { run: (line: string) => unknown; onClose: () => void }) {
  const [f, setF] = useState<Form>(FORM);
  const [sent, setSent] = useState(false);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 400 : Math.min(400, window.innerWidth - 16)));
  const set = (p: Partial<Form>) => (setSent(false), setF((o) => ({ ...o, ...p })));
  const t = isTiming(f.profile);
  const out = useMemo(() => {
    try {
      const q = beltIn(f);
      return { in: q, r: solveBelt(q) };
    } catch (e) {
      noteBug(e, "belt-panel.solve");
      return { err: (e as Error).message.replace(/^[^:]+: /, "") };
    }
  }, [f]);
  const N = (label: string, v: number, on: (x: number) => void, suffix: string, o: { step?: number; max?: number; hint?: string } = {}) => <Num label={label} suffix={suffix} length={false} min={0} value={v} onChange={on} {...o} />;
  const v = out.r && verdictOf(out.r.checks);
  return (
    <FloatPanel winId="belt" title={tr("Řemenový pohon")} tab={tr("Řemeny")} icon="beltCalc" tone="tool" onClose={onClose} width={width}>
      <div data-belt-panel data-belt-state={out.err ? "error" : v?.state} data-belt-count={out.r?.n} data-belt-width={out.r?.width} className={phone ? "max-h-[52vh] overflow-y-auto pr-1" : "max-h-[68vh] overflow-y-auto pr-1"}>
        <Segmented size="sm" value={t ? "t" : "v"} options={[{ v: "v", l: tr("Klínové řemeny") }, { v: "t", l: tr("Ozubený řemen") }]} onChange={(x) => set({ profile: x === "t" ? "8M" : "SPA", w1: 0, w2: 0, have: 0 })} />
        <div className="grid grid-cols-2 gap-x-2">
          <Field label={tr("Profil řemene")}>
            <select className={selectCls} value={f.profile} onChange={(e) => set({ profile: e.target.value as Form["profile"], w1: 0, w2: 0, have: 0 })}>
              {(t ? T_NAMES : V_NAMES).map((x) => <option key={x} value={x}>{t ? `HTD ${x}` : x}</option>)}
            </select>
          </Field>
          {N(tr("Výkon"), f.p, (p) => set({ p }), "kW", { step: 0.5 })}
          {N(tr("Otáčky hnací"), f.n1, (n1) => set({ n1 }), tr("ot/min"), { step: 10 })}
          {N(tr("Otáčky hnané"), f.n2, (n2) => set({ n2 }), tr("ot/min"), { step: 10 })}
          {N(t ? tr("Zuby hnací (0 = zvolit)") : tr("Řemenice hnací (0 = zvolit)"), f.w1, (w1) => set({ w1: t ? Math.round(w1) : w1 }), t ? "" : "mm")}
          {N(t ? tr("Zuby hnané (0 = zvolit)") : tr("Řemenice hnaná (0 = zvolit)"), f.w2, (w2) => set({ w2: t ? Math.round(w2) : w2 }), t ? "" : "mm")}
          <Field label={tr("Zadáno")}>
            <select className={selectCls} value={f.by} onChange={(e) => set({ by: e.target.value as Form["by"] })}>
              <option value="a">{tr("osová vzdálenost")}</option>
              <option value="L">{tr("délka řemene")}</option>
            </select>
          </Field>
          {f.by === "a" ? N(tr("Osová vzdálenost"), f.a, (a) => set({ a }), "mm", { step: 10 }) : N(tr("Délka řemene"), f.L, (L) => set({ L }), "mm", { step: 10 })}
          <Field label={tr("Zátěž")}>
            <select className={selectCls} value={f.load} onChange={(e) => set({ load: e.target.value as Load })}>{LOADS.map((l) => <option key={l} value={l}>{loadText(l)}</option>)}</select>
          </Field>
          {N(tr("Hodin denně"), f.hours, (h) => set({ hours: Math.max(1, Math.min(24, h)) }), "h", { max: 24 })}
          {N(tr("Provozní součinitel (0 = podle zátěže)"), f.c2, (c2) => set({ c2 }), "", { step: 0.1 })}
          {N(t ? tr("Šířka řemene (0 = zvolit)") : tr("Počet řemenů (0 = spočítat)"), f.have, (x) => set({ have: t ? x : Math.round(x) }), t ? "mm" : "×")}
        </div>
        <Toggle label={tr("Těžký rozběh (drtič, kompresor, velká setrvačnost)")} checked={f.hard} onChange={(hard) => set({ hard })} />
        {out.err && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{out.err}</p>}
        {v && <VerdictBox v={v} mark={{ "data-belt-verdict": "" }} />}
        {out.r && (
          <>
            <ProofOf kind="belt" kv={beltKv(out.r, out.in)} />
            <table data-belt-result className="mt-2 w-full text-[11.5px] tabular-nums">
              <tbody>
                {beltRows(out.r, out.in).map(([a, b]) => (
                  <tr key={a} className="border-b border-[#edf1f5]">
                    <td className="px-1.5 py-1 align-top text-[#5b6776]">{a}</td>
                    <td className="px-1.5 py-1 text-right align-top">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="mt-1.5 space-y-0.5 text-[11.5px] leading-snug text-[#5b6776]">
              {out.r.notes.map((x) => <li key={x}>{x}</li>)}
              <li>{beltLimits(out.r)}</li>
            </ul>
            <Btn className="mt-2 w-full" disabled={sent} onClick={() => (setSent(true), void run(beltLine(out.in)))}>{sent ? tr("Zapsáno do protokolu") : tr("Zapsat do protokolu")}</Btn>
          </>
        )}
      </div>
    </FloatPanel>
  );
}
