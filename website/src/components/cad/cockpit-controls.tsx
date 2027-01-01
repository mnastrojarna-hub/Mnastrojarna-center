"use client";
/** Řídidla okna Kabina letadla (LT28-11): knipl, pedály, plyn, klapky, podvozek, brzda, vyvážení a autopilot myší i dotykem. */
import { useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import type { Lever } from "@/cad/w28kabina/fly";
import type { Push, State } from "@/cad/w28kabina/live";
import { fix, type Units } from "@/cad/w28kabina/panel";
import type { Readings } from "@/cad/w28kabina/read";
import type { LogInfo } from "@/cad/w28let/log";
import { More } from "./motion-answer";
import { inputCls } from "./ui";
import { formulaCommitProps, numText } from "./w25gui18/num-field";

const RAD = Math.PI / 180;
export type Sent = Partial<Record<Lever, number>>;
const r2 = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100 + 0;

/** plocha, po které se táhne prstem; po puštění se vrátí do středu */
function Pad({ x, y, onMove, className, label, mark }: { x: number; y?: number; onMove: (x: number, y: number) => void; className: string; label: string; mark: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<[number, number] | null>(null);
  const from = useRef<[number, number]>([0, 0]);
  const at = (e: React.PointerEvent): [number, number] => {
    const q = ref.current!.getBoundingClientRect();
    // pohyb se počítá od místa dotyku, takže první dotek letadlem necukne
    return [r2((e.clientX - from.current[0]) / (q.width / 2 - 18)), y === undefined ? 0 : r2((e.clientY - from.current[1]) / (q.height / 2 - 18))];
  };
  const go = (v: [number, number] | null) => (setDrag(v), onMove(...(v ?? [0, 0])));
  const [px, py] = drag ?? [x, y ?? 0];
  return (
    <div
      ref={ref} role="group" aria-label={label} {...{ [mark]: "" }} className={`relative touch-none select-none rounded-xl border-2 border-[#8f8b8c] bg-[#f6f5f5] ${className}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = [e.clientX, e.clientY];
        go([0, 0]);
      }}
      onPointerMove={(e) => drag && go(at(e))} onPointerUp={() => go(null)} onPointerCancel={() => go(null)}
    >
      <span className="pointer-events-none absolute left-1/2 top-2 bottom-2 w-px bg-[#c4bfc0]" />
      {y !== undefined && <span className="pointer-events-none absolute left-2 right-2 top-1/2 h-px bg-[#c4bfc0]" />}
      <span className="pointer-events-none absolute h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand shadow" style={{ left: `calc(18px + (100% - 36px) * ${(px + 1) / 2})`, top: `calc(18px + (100% - 36px) * ${(py + 1) / 2})` }} />
    </div>
  );
}
const small = "min-h-9 rounded-lg border border-[#cfd6de] bg-white px-2.5 text-[12.5px] font-medium hover:bg-[#eef2f6] max-sm:min-h-[44px]";

export function Controls({ s, info, act, ap, trim, sent, units, now }: { s: State; info?: LogInfo; act: (k: Lever, v: number) => void; ap: (a: Push) => void; trim: (d: number) => void; sent: Sent; units: Units; now: Readings | null }) {
  const l = s.levers;
  const [goal, setGoal] = useState<{ h: string; psi: string; V: string }>({ h: "", psi: "", V: "" });
  const c = info?.ctrls ?? {};
  const label = (t: string, v: string) => <span className="flex justify-between gap-2 text-[12px] text-[#272425]"><span>{t}</span><b className="tabular-nums">{v}</b></span>;
  const slide = (k: Lever, t: string, v: number, max: number, step: number, show: string) => (
    <label className="block" data-cockpit-lever={k}>
      {label(t, show)}
      <input type="range" aria-label={t} className="h-8 w-full accent-[#c92e26] max-sm:h-11" min={0} max={max} step={step} value={v} onChange={(e) => act(k, Number(e.target.value))} />
    </label>
  );
  const thr = s.speed ? l.throttle : (sent.throttle ?? l.throttle);
  const M = units === "metric";
  const num = (t: string): number | undefined => ((v) => (Number.isFinite(v) ? v : undefined))(numText(t));
  const set = () => {
    const [h, psi, V] = [num(goal.h), num(goal.psi), num(goal.V)];
    ap({ k: "ap", ...(h === undefined ? {} : { h: M ? h : h * 0.3048 }), ...(psi === undefined ? {} : { psi: psi * RAD }), ...(V === undefined ? {} : { V: M ? V / 3.6 : (V * 1852) / 3600 }) });
  };
  const cell = (k: keyof typeof goal, t: string, u: string, ph: string) => (
    <label className="block min-w-0 text-[11.5px]">{t} <span className="text-[#5b6776]">{u}</span>
      <input className={inputCls} inputMode="decimal" value={goal[k]} maxLength={24} placeholder={ph} onChange={(e) => setGoal((g) => ({ ...g, [k]: e.target.value }))} {...formulaCommitProps(goal[k], (v) => setGoal((g) => ({ ...g, [k]: v })))} />
    </label>
  );
  const wide = M ? 3.6 : 3600 / 1852;
  return (
    <div data-cockpit-controls className="mt-2 rounded-lg border border-[#dde3ea] bg-white p-2 sticky -bottom-4 z-10 max-sm:-bottom-3 max-sm:shadow-[0_-4px_12px_rgb(0_0_0/0.12)]">
      {s.refused && !s.ap && <p role="status" data-cockpit-refused className="mb-1 text-[12.5px] font-semibold text-brand-600">{s.refused}</p>}
      <div className="grid grid-cols-[150px_1fr] gap-3 sm:grid-cols-[170px_minmax(180px,1fr)_minmax(180px,1fr)_minmax(230px,1.2fr)]">
        <div>
          <Pad mark="data-cockpit-stick" label={tr("Knipl a volant: táhnout dolů = přitáhnout, do stran = naklonit")} x={l.wheel} y={l.stick} className="aspect-square w-full" onMove={(x, y) => (act("wheel", x), act("stick", y))} />
          <p className="mt-0.5 text-center text-[11.5px] text-[#5b6776]">{tr("knipl – dolů přitáhnout")}</p>
        </div>
        <div className="min-w-0 space-y-1">
          {label(tr("Pedály"), l.pedals ? `${fix(Math.abs(100 * l.pedals))} % ${l.pedals > 0 ? tr("vpravo") : tr("vlevo")}` : "0 %")}
          <Pad mark="data-cockpit-pedals" label={tr("Pedály: do stran")} x={l.pedals} className="h-11 w-full" onMove={(x) => act("pedals", x)} />
          {slide("throttle", tr("Plyn"), thr, 1, 0.01, `${fix(100 * thr)} %${s.speed ? ` ${tr("drží autopilot")}` : ""}`)}
          <div className="flex gap-1.5">
            <button type="button" aria-pressed={l.brake > 0} data-cockpit-brake className={`${small} flex-1 ${l.brake > 0 ? "!border-brand !bg-brand/10" : ""}`} onClick={() => act("brake", l.brake > 0 ? 0 : 1)}>{l.brake > 0 ? tr("Brzdy zapnuté") : tr("Brzdy")}</button>
            <button type="button" aria-pressed={s.ap} data-cockpit-ap className={`${small} flex-1 sm:hidden ${s.ap ? "!border-brand !bg-brand/10" : ""}`} onClick={() => ap({ k: s.ap ? "off" : "ap" })}>{tr("Autopilot")}</button>
          </div>
        </div>
        <div className="max-sm:hidden">{rest()}</div>
        <div className="max-sm:hidden">{pilot()}</div>
      </div>
      <div className="sm:hidden"><More title={tr("Klapky, podvozek, vyvážení a autopilot")}><div className="col-span-2 max-h-[34vh] space-y-2 overflow-y-auto">{rest()}{pilot()}</div></More></div>
    </div>
  );
  function rest() {
    const flaps = sent.flaps ?? l.flaps;
    return (
      <div className="space-y-1">
        {c.f ? slide("flaps", tr("Klapky"), Math.round(flaps / RAD) * RAD, c.f[1], RAD, `${fix(flaps / RAD)}°`) : label(tr("Klapky"), tr("letadlo nemá"))}
        {c.s && slide("spoilers", tr("Rušiče"), sent.spoilers ?? l.spoilers, c.s[1], RAD, `${fix((sent.spoilers ?? l.spoilers) / RAD)}°`)}
        <div className="flex flex-wrap items-center gap-1.5">
          {info?.gear !== false && <button type="button" aria-pressed={l.gear > 0} data-cockpit-gear className={`${small} flex-1 whitespace-nowrap`} onClick={() => act("gear", l.gear ? 0 : 1)}>{l.gear ? tr("Zasunout podvozek") : tr("Vysunout podvozek")}</button>}
          <span className="flex items-center gap-1 text-[12px]">{tr("Vyvážení")}
            <button type="button" aria-label={tr("Vyvážit na příď")} className={small} onClick={() => trim(-0.01)}>−</button>
            <b className="min-w-[46px] text-center tabular-nums">{fix(100 * l.trim, 1)} %</b>
            <button type="button" aria-label={tr("Vyvážit na ocas")} className={small} onClick={() => trim(0.01)}>+</button>
          </span>
        </div>
      </div>
    );
  }
  function pilot() {
    const g = s.goal;
    return (
      <div className="space-y-1.5" data-cockpit-pilot>
        <div className="flex items-center justify-between gap-2 text-[12px]">
          <b>{tr("Autopilot")}</b>
          <span className="text-right tabular-nums">{s.ap ? `${fix(M ? g.h : g.h / 0.3048)} ${M ? "m" : "ft"}, ${((Math.round(g.psi / RAD) % 360) + 360) % 360}°${s.speed ? `, ${fix(g.V * wide)} ${M ? "km/h" : "kt"}` : ""}` : tr("vypnutý")}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {cell("h", tr("Výška"), M ? "m" : "ft", now?.alt === undefined ? "" : fix(now.alt / (M ? 1 : 0.3048)))}
          {cell("psi", tr("Kurz"), "°", now?.hdg === undefined ? "" : String(Math.round(now.hdg / RAD) % 360))}
          {cell("V", tr("Rychlost"), M ? "km/h" : "kt", "")}
        </div>
        <div className="flex gap-1.5">
          <button type="button" data-cockpit-ap-set className={`${small} flex-1`} onClick={set}>{s.ap ? tr("Nastavit") : tr("Zapnout")}</button>
          <button type="button" data-cockpit-ap-off disabled={!s.ap && !s.speed} className={`${small} flex-1 disabled:opacity-40`} onClick={() => ap({ k: "off" })}>{tr("Vypnout")}</button>
        </div>
        <p className="text-[11px] leading-snug text-[#5b6776] max-sm:hidden">{tr("Klávesy: šipky knipl, A D pedály, W S plyn, F V klapky, R T vyvážení, G podvozek, B brzda, P autopilot, mezerník pauza.")}</p>
      </div>
    );
  }
}
