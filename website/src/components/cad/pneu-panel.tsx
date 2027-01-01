"use client";
/**
 * Okno Pneumatika (vlna 28, LT28-03, PN28-05): válec v čase, návrh válce, nádoba a sled kroků. Počítá se samo po každé změně ve
 * vlastním vlákně, stejně jako textový příkaz `pneumatika`; do protokolu jde výpočet jako tentýž příkaz.
 */
import { useEffect, useMemo, useState } from "react";
import { getLang, tr } from "@/cad/i18n";
import { CadCancelled } from "@/cad/kernel-client";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { DM3SBAR, fromQn, hose as hoseOf, nozzle, series, type Orifice } from "@/cad/w28pneu/air";
import { pneuLine } from "@/cad/w28pneu/line";
import { B0, CD0, springOf, type PneuCmd } from "@/cad/w28pneu/parse";
import type { Center, CylSpec } from "@/cad/w28pneu/sim";
import { stepText, type Step } from "@/cad/w28pneu/steps";
import { askPneu, type PneuView } from "@/cad/w28pneu/view";
import { Num } from "./props";
import { VerdictBox } from "./sim-verdict";
import { Btn, Field, FloatPanel, Segmented, selectCls, Toggle } from "./ui";

/** délky v mm a m, tlaky v bar, vodivost v dm³/(s·bar), 0 = nezadáno */
type Air = { p: number; by: "C" | "Qn"; C: number; qn: number; b: number; shift: number; hose: number; len: number; thrOut: number; thrIn: number };
type Cyl = { D: number; d: number; stroke: number; mass: number; angle: number; f: number; pull: boolean };
type Valve = "5/2" | "3/2" | Center;
type One = Cyl & { valve: Valve; f0: number; f1: number; soft: number; stop: number; tank: number; feed: number; limit: number; impact: number; rate: number };
type Plan = { f: number; pull: boolean; stroke: number; time: number; p: number; mass: number; angle: number; reserve: number; series: "" | "iso15552" | "iso6432"; guided: boolean; hose: number; len: number; cushion: number; rate: number };
type Tank = { V: number; fill: boolean; p: number; from: number; to: number; by: "nozzle" | "C"; d: number; cd: number; C: number; b: number; hose: number; len: number; limit: number };
type Tab = "cylinder" | "design" | "tank" | "steps";
type Err = { err: string };
const AIR: Air = { p: 6, by: "C", C: 5, qn: 750, b: B0, shift: 20, hose: 6, len: 2, thrOut: 1, thrIn: 1 };
const CYL: Cyl = { D: 50, d: 20, stroke: 200, mass: 5, angle: 0, f: 0, pull: false };
const ONE: One = { ...CYL, valve: "5/2", f0: 0, f1: 0, soft: 20, stop: 100, tank: 0, feed: 0, limit: 0, impact: 0, rate: 0 };
const PLAN: Plan = { f: 500, pull: false, stroke: 200, time: 0.5, p: 6, mass: 10, angle: 0, reserve: 30, series: "", guided: false, hose: 6, len: 2, cushion: 0, rate: 20 };
const TANK: Tank = { V: 10, fill: true, p: 6, from: 0, to: 5, by: "nozzle", d: 2, cd: CD0, C: 1, b: B0, hose: 0, len: 2, limit: 0 };
const IDS = "ABCDEF";

const valveOf = (a: Air): Orifice => ({ C: a.by === "C" ? a.C * DM3SBAR : fromQn(a.qn / 60_000, a.b), b: a.b });
const spec = (a: Air, c: Cyl): CylSpec => ({
  D: c.D / 1000, d: c.d / 1000, stroke: c.stroke / 1000, mass: c.mass,
  ...(c.angle ? { angle: c.angle } : {}),
  ...(c.f ? { load: { f: c.f, pull: c.pull } } : {}),
  valve: { ...valveOf(a), shift: a.shift / 1000 },
  ...(a.hose ? { hose: { d: a.hose / 1000, l: a.len } } : {}),
  ...(a.thrOut || a.thrIn ? { throttle: { ...(a.thrOut ? { out: a.thrOut * DM3SBAR } : {}), ...(a.thrIn ? { in: a.thrIn * DM3SBAR } : {}) } } : {}),
});
function oneCmd(a: Air, o: One): PneuCmd {
  const c = spec(a, o);
  const middle = o.valve === "closed" || o.valve === "vented" || o.valve === "pressure";
  if (o.valve === "3/2") c.spring = o.f0 || o.f1 ? { f0: o.f0, f1: Math.max(o.f0, o.f1) } : springOf(c.D, a.p * 1e5);
  if (middle) c.valve.center = o.valve as Center;
  return {
    k: "cylinder", chart: false,
    job: {
      c,
      s: { p: a.p * 1e5, ...(o.tank ? { tank: o.tank / 1000, ...(o.feed ? { feed: { C: o.feed * DM3SBAR, b: B0 } } : { cut: true }) } : {}) },
      ...(o.soft ? { soft: o.soft / 1000 } : {}),
      ...(middle && o.stop ? { stopAt: o.stop / 1000 } : {}),
      ...(o.limit ? { limit: o.limit } : {}),
      ...(o.impact ? { impact: o.impact } : {}),
      ...(o.rate ? { rate: o.rate } : {}),
    },
  };
}
const planCmd = (q: Plan): PneuCmd => ({
  k: "design", chart: false,
  in: {
    f: q.f, pull: q.pull, stroke: q.stroke / 1000, p: q.p * 1e5, mass: q.mass, use: 1 - q.reserve / 100,
    ...(q.time ? { time: q.time } : {}), ...(q.angle ? { angle: q.angle } : {}), ...(q.series ? { series: q.series } : {}), ...(q.guided ? { mount: "guided" } : {}),
    ...(q.hose ? { hose: { d: q.hose / 1000, l: q.len } } : {}), ...(q.cushion ? { cushion: q.cushion / 1000 } : {}), ...(q.rate ? { rate: q.rate } : {}),
  },
});
function tankCmd(q: Tank): PneuCmd {
  const o = q.by === "C" ? { C: q.C * DM3SBAR, b: q.b } : nozzle((Math.PI * (q.d / 1000) ** 2) / 4, q.cd);
  return {
    k: "tank", chart: false,
    in: { V: q.V / 1000, fill: q.fill, p: q.p * 1e5, ...(q.fill && q.from ? { from: q.from * 1e5 } : {}), ...(q.to ? { to: q.to * 1e5 } : {}), o: q.hose ? series(o, hoseOf(q.hose / 1000, q.len)) : o, ...(q.limit ? { limit: q.limit } : {}) },
  };
}
const stepCmd = (a: Air, cyls: readonly Cyl[], seq: readonly Step[], wait: number, limit: number): PneuCmd | null =>
  seq.length ? { k: "steps", chart: false, job: { s: { p: a.p * 1e5 }, cyls: cyls.map((c, i) => ({ id: IDS[i], c: spec(a, c) })), steps: seq.map((s, i) => (wait && i < seq.length - 1 ? { ...s, wait } : s)), ...(limit ? { limit } : {}) } } : null;

/** výsledek patří k řádku, ze kterého vznikl; starší výpočet se při změně zadání ukončí */
function useAnswer(cmd: PneuCmd | null, width: number): { view: PneuView | null; err: string | null; busy: boolean } {
  const line = useMemo(() => (cmd ? pneuLine(cmd) : ""), [cmd]);
  const [got, setGot] = useState<{ line: string; out: PneuView | Err } | null>(null);
  useEffect(() => {
    if (!cmd) return;
    const stop = new AbortController();
    const wait = setTimeout(() => {
      askPneu({ cmd, lang: getLang(), width }, stop.signal).then(
        (out) => setGot({ line, out }),
        (e: unknown) => {
          if (e instanceof CadCancelled) return;
          noteBug(e, "pneu-panel.solve");
          setGot({ line, out: { err: (e as Error).message.replace(/^[^:]+: /, "") } });
        },
      );
    }, 250);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [cmd, line, width]);
  if (!cmd || !got) return { view: null, err: null, busy: !!cmd };
  return "err" in got.out ? { view: null, err: got.out.err, busy: got.line !== line } : { view: got.out, err: null, busy: got.line !== line };
}

export function PneuPanel({ run, onClose }: { run: (line: string) => unknown; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("cylinder");
  const [air, setAir] = useState<Air>(AIR);
  const [one, setOne] = useState<One>(ONE);
  const [plan, setPlan] = useState<Plan>(PLAN);
  const [tank, setTank] = useState<Tank>(TANK);
  const [cyls, setCyls] = useState<Cyl[]>([CYL, { ...CYL, D: 32, d: 12, stroke: 100, mass: 1 }]);
  const [seq, setSeq] = useState<Step[]>([["A", true], ["B", true], ["B", false], ["A", false]].map(([id, out]) => ({ moves: [{ id: id as string, out: out as boolean }] })));
  const [both, setBoth] = useState(false);
  const [wait, setWait] = useState(0);
  const [limit, setLimit] = useState(0);
  const [graph, setGraph] = useState(false);
  const [sent, setSent] = useState("");
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 420 : Math.min(420, window.innerWidth - 16)));
  const cmd = useMemo(() => (tab === "cylinder" ? oneCmd(air, one) : tab === "design" ? planCmd(plan) : tab === "tank" ? tankCmd(tank) : stepCmd(air, cyls, seq, wait, limit)), [tab, air, one, plan, tank, cyls, seq, wait, limit]);
  const { view, err, busy } = useAnswer(cmd, 420);
  const line = cmd ? pneuLine({ ...cmd, chart: graph }) : "";

  const N = (label: string, v: number, on: (x: number) => void, suffix: string, o: { step?: number; min?: number; max?: number; hint?: string } = {}) => <Num label={label} suffix={suffix} length={false} min={0} value={v} onChange={on} {...o} />;
  const A = (p: Partial<Air>) => setAir((o) => ({ ...o, ...p }));
  const O = (p: Partial<One>) => setOne((o) => ({ ...o, ...p }));
  const P = (p: Partial<Plan>) => setPlan((o) => ({ ...o, ...p }));
  const T = (p: Partial<Tank>) => setTank((o) => ({ ...o, ...p }));
  const grid = "grid grid-cols-2 gap-x-2";
  const more = (title: string, body: React.ReactNode, open = false) => (
    <details className="mt-1 border-t border-[#edf1f5] pt-1.5" open={open || undefined}>
      <summary className="cursor-pointer text-[12px] font-medium max-sm:py-1.5">{title}</summary>
      <div className={grid}>{body}</div>
    </details>
  );
  const cylinder = (c: Cyl, on: (p: Partial<Cyl>) => void) => (
    <>
      {N(tr("Průměr pístu"), c.D, (D) => on({ D }), "mm")}
      {N(tr("Průměr pístnice"), c.d, (d) => on({ d }), "mm")}
      {N(tr("Zdvih"), c.stroke, (stroke) => on({ stroke }), "mm", { step: 10 })}
      {N(tr("Hmotnost břemene"), c.mass, (mass) => on({ mass }), "kg")}
    </>
  );
  const angle = (v: number, on: (angle: number) => void) => N(tr("Sklon (90 = vysouvá nahoru)"), v, on, "°", { min: -90, max: 90, step: 15 });
  const supply = (
    <>
      {N(tr("Přetlak zdroje"), air.p, (p) => A({ p }), "bar", { step: 0.5 })}
      <Field label={tr("Průtok rozvodiče zadán")}>
        <select className={selectCls} value={air.by} onChange={(e) => A({ by: e.target.value as Air["by"] })}>
          <option value="C">{tr("vodivostí C")}</option>
          <option value="Qn">{tr("průtokem Qn")}</option>
        </select>
      </Field>
      {air.by === "C" ? N(tr("Rozvodič C"), air.C, (C) => A({ C }), "dm³/(s·bar)", { step: 0.5 }) : N(tr("Rozvodič Qn"), air.qn, (qn) => A({ qn }), "l/min", { step: 50 })}
      {N(tr("Kritický poměr b"), air.b, (b) => A({ b: Math.min(0.9, b) }), "", { step: 0.05, max: 0.9 })}
    </>
  );
  const pipes = (
    <>
      {N(tr("Hadice, vnitřní ⌀ (0 = bez)"), air.hose, (hose) => A({ hose }), "mm")}
      {N(tr("Délka hadice"), air.len, (len) => A({ len }), "m", { step: 0.5 })}
      {N(tr("Škrcení při vysouvání (0 = bez)"), air.thrOut, (thrOut) => A({ thrOut }), "dm³/(s·bar)", { step: 0.1 })}
      {N(tr("Škrcení při zasouvání (0 = bez)"), air.thrIn, (thrIn) => A({ thrIn }), "dm³/(s·bar)", { step: 0.1 })}
      {N(tr("Přestavení rozvodiče"), air.shift, (shift) => A({ shift }), "ms", { step: 5 })}
    </>
  );
  const middle = one.valve === "closed" || one.valve === "vented" || one.valve === "pressure";
  const at = (id: string): boolean => seq.flatMap((s) => s.moves).filter((m) => m.id === id).at(-1)?.out ?? false;
  const push = (id: string, out: boolean) => {
    const last = seq.at(-1);
    setSeq(both && last && !last.moves.some((m) => m.id === id) ? [...seq.slice(0, -1), { moves: [...last.moves, { id, out }] }] : [...seq, { moves: [{ id, out }] }]);
  };

  return (
    <FloatPanel winId="pneu" title={tr("Pneumatika")} icon="pneu" tone="tool" onClose={onClose} width={width}>
      <div data-pneu-panel data-pneu-state={busy ? "busy" : err ? "error" : (view?.verdict.state ?? "empty")} data-pneu-time={view?.time} className={phone ? "max-h-[56vh] overflow-y-auto pr-1" : "max-h-[72vh] overflow-y-auto pr-1"}>
        <Segmented size="sm" value={tab} options={[{ v: "cylinder", l: tr("Válec") }, { v: "design", l: tr("Návrh") }, { v: "tank", l: tr("Nádoba") }, { v: "steps", l: tr("Kroky") }]} onChange={setTab} />
        {tab === "cylinder" && (
          <>
            <div className={grid}>
              {cylinder(one, O)}
              {supply}
              <Field label={tr("Typ rozvodiče")}>
                <select className={selectCls} value={one.valve} onChange={(e) => O({ valve: e.target.value as Valve })}>
                  <option value="5/2">{tr("5/2, dvojčinný válec")}</option>
                  <option value="closed">{tr("5/3, střed zavřený")}</option>
                  <option value="vented">{tr("5/3, střed odvětraný")}</option>
                  <option value="pressure">{tr("5/3, střed pod tlakem")}</option>
                  <option value="3/2">{tr("3/2, jednočinný válec s pružinou")}</option>
                </select>
              </Field>
              {middle && N(tr("Zastavit v poloze (0 = nezastavit)"), one.stop, (stop) => O({ stop }), "mm", { step: 10 })}
              {one.valve === "3/2" && N(tr("Pružina zasunuto (0 = 10 % síly)"), one.f0, (f0) => O({ f0 }), "N", { step: 5 })}
              {one.valve === "3/2" && N(tr("Pružina vysunuto"), one.f1, (f1) => O({ f1 }), "N", { step: 5 })}
              {N(tr("Dovolená doba zdvihu (0 = nezadáno)"), one.limit, (v) => O({ limit: v }), "s", { step: 0.1 })}
              {N(tr("Tlumení v konci (0 = bez)"), one.soft, (soft) => O({ soft }), "mm")}
            </div>
            {more(tr("Hadice, škrcení a přestavení"), pipes)}
            {more(tr("Zátěž, vzdušník a meze"), (
              <>
                {N(tr("Síla proti pohybu"), one.f, (f) => O({ f }), "N", { step: 50 })}
                {angle(one.angle, (v) => O({ angle: v }))}
                {N(tr("Vzdušník (0 = stálý tlak)"), one.tank, (v) => O({ tank: v }), "l")}
                {one.tank > 0 && N(tr("Přívod do vzdušníku C"), one.feed, (feed) => O({ feed }), "dm³/(s·bar)", { step: 0.5 })}
                {N(tr("Dovolený dopad (0 = nezadáno)"), one.impact, (impact) => O({ impact }), "m/s", { step: 0.1 })}
                {N(tr("Dvojzdvihů za minutu"), one.rate, (rate) => O({ rate }), "/min", { step: 5 })}
              </>
            ))}
            {one.f > 0 && <Toggle label={tr("Síla působí proti zasouvání")} checked={one.pull} onChange={(pull) => O({ pull })} />}
          </>
        )}
        {tab === "design" && (
          <>
            <div className={grid}>
              {N(tr("Potřebná síla"), plan.f, (f) => P({ f }), "N", { step: 50 })}
              {N(tr("Hmotnost břemene"), plan.mass, (mass) => P({ mass }), "kg")}
              {N(tr("Zdvih"), plan.stroke, (stroke) => P({ stroke }), "mm", { step: 10 })}
              {N(tr("Doba zdvihu (0 = nezadáno)"), plan.time, (time) => P({ time }), "s", { step: 0.1 })}
              {N(tr("Přetlak zdroje"), plan.p, (p) => P({ p }), "bar", { step: 0.5 })}
              {angle(plan.angle, (v) => P({ angle: v }))}
              {N(tr("Rezerva síly"), plan.reserve, (v) => P({ reserve: Math.min(95, v) }), "%", { step: 5, max: 95 })}
              <Field label={tr("Řada válců")}>
                <select className={selectCls} value={plan.series} onChange={(e) => P({ series: e.target.value as Plan["series"] })}>
                  <option value="">{tr("nejmenší vhodná")}</option>
                  <option value="iso15552">ISO 15552 (⌀32–320)</option>
                  <option value="iso6432">ISO 6432 (⌀8–25)</option>
                </select>
              </Field>
            </div>
            <Toggle label={tr("Sílu potřebuji při zasouvání")} checked={plan.pull} onChange={(pull) => P({ pull })} />
            <Toggle label={tr("Břemeno je vedené (kratší vzpěrná délka)")} checked={plan.guided} onChange={(guided) => P({ guided })} />
            {more(tr("Hadice, tlumení a cykly"), (
              <>
                {N(tr("Hadice, vnitřní ⌀ (0 = bez)"), plan.hose, (hose) => P({ hose }), "mm")}
                {N(tr("Délka hadice"), plan.len, (len) => P({ len }), "m", { step: 0.5 })}
                {N(tr("Délka tlumení válce (0 = nezadáno)"), plan.cushion, (cushion) => P({ cushion }), "mm")}
                {N(tr("Dvojzdvihů za minutu"), plan.rate, (rate) => P({ rate }), "/min", { step: 5 })}
              </>
            ))}
          </>
        )}
        {tab === "tank" && (
          <>
            <div className="mt-2"><Segmented size="sm" value={tank.fill ? "fill" : "empty"} options={[{ v: "fill", l: tr("Plnění") }, { v: "empty", l: tr("Vyprázdnění") }]} onChange={(v) => T(v === "fill" ? { fill: true, to: 5 } : { fill: false, to: 1 })} /></div>
            <div className={grid}>
              {N(tr("Objem nádoby"), tank.V, (V) => T({ V }), "l")}
              {N(tank.fill ? tr("Přetlak zdroje") : tr("Přetlak v nádobě"), tank.p, (p) => T({ p }), "bar", { step: 0.5 })}
              {tank.fill && N(tr("Přetlak na začátku"), tank.from, (from) => T({ from }), "bar", { step: 0.5 })}
              {N(tr("Přetlak na konci (0 = 95 %)"), tank.to, (to) => T({ to }), "bar", { step: 0.5 })}
              <Field label={tr("Průchod vzduchu")}>
                <select className={selectCls} value={tank.by} onChange={(e) => T({ by: e.target.value as Tank["by"] })}>
                  <option value="nozzle">{tr("tryska nebo otvor")}</option>
                  <option value="C">{tr("ventil s vodivostí C")}</option>
                </select>
              </Field>
              {tank.by === "nozzle" ? (
                <>
                  {N(tr("Průměr trysky"), tank.d, (d) => T({ d }), "mm", { step: 0.1 })}
                  {N(tr("Výtokový součinitel"), tank.cd, (cd) => T({ cd: Math.min(1, cd) }), "", { step: 0.05, max: 1 })}
                </>
              ) : (
                <>
                  {N(tr("Vodivost C"), tank.C, (C) => T({ C }), "dm³/(s·bar)", { step: 0.1 })}
                  {N(tr("Kritický poměr b"), tank.b, (b) => T({ b: Math.min(0.9, b) }), "", { step: 0.05, max: 0.9 })}
                </>
              )}
              {N(tr("Hadice, vnitřní ⌀ (0 = bez)"), tank.hose, (hose) => T({ hose }), "mm")}
              {tank.hose > 0 && N(tr("Délka hadice"), tank.len, (len) => T({ len }), "m", { step: 0.5 })}
              {N(tr("Dovolený čas (0 = nezadáno)"), tank.limit, (v) => T({ limit: v }), "s", { step: 1 })}
            </div>
          </>
        )}
        {tab === "steps" && (
          <>
            <ol className="mt-2 flex flex-wrap items-center gap-1" data-pneu-steps={seq.map(stepText).join(" ")} aria-label={tr("Sled kroků")}>
              {seq.map((s, i) => (
                <li key={i} className="rounded border border-[#cfd6de] px-2 py-1 text-[12px] font-semibold tabular-nums">{stepText(s)}</li>
              ))}
              {seq.length > 0 && <li><button type="button" aria-label={tr("Smazat poslední krok")} className="min-h-8 min-w-8 text-[15px] text-[#6b7785] hover:text-brand" onClick={() => setSeq(seq.slice(0, -1))}>×</button></li>}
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
                <li key={i} data-pneu-cylinder={IDS[i]} className="rounded border border-[#dde3ea] px-2 py-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <b>{tr("Válec {0}", IDS[i])}</b>
                    {i > 0 && i === cyls.length - 1 && <button type="button" aria-label={tr("Odebrat válec {0}", IDS[i])} className="min-h-8 min-w-8 text-[15px] text-[#6b7785] hover:text-brand" onClick={() => {
                      setCyls(cyls.slice(0, -1));
                      setSeq(seq.map((s) => ({ moves: s.moves.filter((m) => m.id !== IDS[i]) })).filter((s) => s.moves.length));
                    }}>×</button>}
                  </div>
                  <div className={grid}>{cylinder(c, (p) => setCyls(cyls.map((q, k) => (k === i ? { ...q, ...p } : q))))}</div>
                </li>
              ))}
            </ol>
            {cyls.length < IDS.length && <Btn className="mt-1.5 w-full !py-1 text-[12px] max-sm:!py-2" onClick={() => setCyls([...cyls, { ...cyls[cyls.length - 1] }])}>{tr("+ další válec")}</Btn>}
            <div className={grid}>
              {supply}
              {N(tr("Prodleva mezi kroky"), wait, setWait, "s", { step: 0.1 })}
              {N(tr("Dovolená doba cyklu (0 = nezadáno)"), limit, setLimit, "s", { step: 0.5 })}
            </div>
            {more(tr("Hadice, škrcení a přestavení"), pipes)}
          </>
        )}
        {!cmd && <p className="mt-2 text-[12px] text-[#5b6776]">{tr("Přidejte první krok tlačítkem nahoře.")}</p>}
        {busy && !view && !err && <p className="mt-2 text-[12px] text-[#5b6776]">{tr("Počítám…")}</p>}
        {cmd && err && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{err}</p>}
        {cmd && view && (
          <div data-pneu-result className={busy ? "opacity-50" : ""}>
            <VerdictBox v={view.verdict} mark={{ "data-pneu-verdict": "" }} />
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-[11.5px] tabular-nums">
                {view.head.length > 0 && <thead><tr>{view.head.map((h, i) => <th key={i} className={`border-b border-[#dde3ea] px-1.5 py-1 font-semibold ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>}
                <tbody>
                  {view.rows.map((r, i) => <tr key={i} className="border-b border-[#edf1f5]">{r.map((c, k) => <td key={k} className={`px-1.5 py-1 align-top ${k ? "text-right" : "text-left text-[#5b6776]"}`}>{c}</td>)}</tr>)}
                </tbody>
              </table>
            </div>
            {view.facts.length > 0 && <ul className="mt-1.5 space-y-0.5 text-[12px]">{view.facts.map((t, i) => <li key={i}>{t}</li>)}</ul>}
            {view.chart && <div data-pneu-chart className="mt-1.5 overflow-hidden rounded border border-[#dde3ea] [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: view.chart }} />}
            <ul className="mt-1.5 space-y-0.5 text-[11.5px] leading-snug text-[#5b6776]">{view.notes.map((t, i) => <li key={i}>{t}</li>)}</ul>
            {view.chart && <Toggle label={tr("Uložit i graf jako obrázek")} checked={graph} onChange={setGraph} />}
            <Btn className="mt-2 w-full" disabled={busy || sent === line} onClick={() => (setSent(line), void run(line))}>{sent === line ? tr("Zapsáno do protokolu") : tr("Zapsat do protokolu")}</Btn>
          </div>
        )}
      </div>
    </FloatPanel>
  );
}
