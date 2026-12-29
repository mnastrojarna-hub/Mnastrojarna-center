"use client";
/**
 * Pomoc při sekání velké sestavy (vlna 27, VS27-01 až 04): hlídá plynulost otáčení, pozná příčinu (cad/w26vykon/slow-cause.ts) a
 * jednou pro každou sestavu nabídne jen to, co na ni platí. Tytéž volby jsou v Zobrazení → Odlehčit a v textu
 * (`zobraz odlehčit …`). Nic se nikam neposílá.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cad } from "@/cad/client";
import { cadLocale, tr } from "@/cad/i18n";
import { perfMark } from "@/cad/perf-log";
import { lightView, lightViewOff, onLightView, setLightView, type LightView } from "@/cad/w26vykon/light-view";
import { liteEnabled } from "@/cad/w26vykon/lite-idb";
import { helpFor, ScriptClock, SlowWatch, type SlowCause, type SlowHelp } from "@/cad/w26vykon/slow-cause";
import { CadIcon } from "../cad-icons";
import { scriptOwnsBuild } from "../gui-auto-report-browser";
import { Btn } from "../ui";

export const useLightView = (): LightView => useSyncExternalStore(onLightView, lightView, lightViewOff);

/** doba snímku pohybu a jeho kreslení – volá 3D okno */
let feed: ((dt: number, draw: number) => void) | null = null;
export const motionFrame = (dt: number, draw: number) => feed?.(dt, draw);

type Loaf = PerformanceEntry & { scripts?: { startTime: number; duration: number }[] };
/** práce stránky mezi snímky (Long Animation Frames); null = prohlížeč ji neměří (Safari, Firefox) */
function scriptMeter(): { clock: ScriptClock; stop: () => void } | null {
  const type = "long-animation-frame";
  if (typeof PerformanceObserver === "undefined" || !PerformanceObserver.supportedEntryTypes?.includes(type)) return null;
  const clock = new ScriptClock();
  const o = new PerformanceObserver((l) => {
    for (const e of l.getEntries() as Loaf[]) clock.report(e.startTime + e.duration, e.scripts ?? []);
  });
  o.observe({ type });
  return { clock, stop: () => o.disconnect() };
}
const memFill = (): number | null => {
  const m = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  return m?.jsHeapSizeLimit ? m.usedJSHeapSize / m.jsHeapSizeLimit : null;
};

type Props = {
  docKey: string;
  /** sestava je načtená a dost velká */
  active: boolean;
  /** díly, na které nezbyla paměť */
  held: number;
  /** viditelné normálie */
  std: number;
  /** vybraná komponenta, na kterou jde práci omezit */
  pick: { id: string; name: string } | null;
  /** karta „uložit do počítače“ */
  onDisk: () => void;
};

export function SlowCard(p: Props) {
  const view = useLightView();
  const [cause, setCause] = useState<SlowCause | null>(null);
  const [never, setNever] = useState(false);
  const asked = useRef(new Set<string>());
  const cur = useRef(p);
  cur.current = p;

  useEffect(() => setCause(null), [p.docKey]);
  useEffect(() => {
    if (!p.active || !view.ask) return;
    const w = new SlowWatch();
    const meter = scriptMeter();
    const tell = (c: SlowCause | null) => {
      const q = cur.current;
      if (!c || asked.current.has(q.docKey) || scriptOwnsBuild()) return;
      perfMark("ui.slow.cause", 0, { cause: c });
      const busy = cad.busy();
      if (!helpFor(c, { motion: lightView().motion, std: lightView().std ? 0 : q.std, focus: !!q.pick, disk: liteEnabled(), busy }).length) return;
      // jen jedna karta naráz: dokud visí otázka na uložení, počká se na další pomalé otáčení
      if (document.querySelector("[data-cloud-card]")) return;
      asked.current.add(q.docKey);
      setCause(c);
    };
    feed = (dt, draw) => {
      if (document.visibilityState !== "visible") return;
      const f = { dt, draw, busy: cad.busy() };
      for (const x of meter ? meter.clock.push({ ...f, end: performance.now() }) : [{ ...f, script: null }]) {
        const was = w.last;
        const c = w.frame(x);
        // podklady rozhodnutí do záznamu výkonu – i u nejisté příčiny, kdy se nic nenabízí
        if (w.last !== was && w.last) perfMark("ui.slow.window", w.last.ms, { cause: c ?? "", own: Math.round(w.last.own * 100), blind: Math.round(w.last.blind * 100), frames: w.last.frames });
        tell(c);
      }
    };
    const t = setInterval(() => tell(w.memory({ fill: memFill(), held: cur.current.held })), 5000);
    return () => {
      feed = null;
      meter?.stop();
      clearInterval(t);
    };
  }, [p.active, p.docKey, view.ask]);

  if (!cause) return null;
  const help = helpFor(cause, { motion: view.motion, std: view.std ? 0 : p.std, focus: !!p.pick && view.focus === null, disk: liteEnabled(), busy: cad.busy() });
  const close = () => {
    if (never) setLightView({ ask: false });
    setCause(null);
  };
  const act: Record<SlowHelp, { label: string; run: () => void }> = {
    motion: { label: tr("Odlehčit otáčení"), run: () => setLightView({ motion: true }) },
    std: { label: tr("Skrýt normálie ({0})", p.std.toLocaleString(cadLocale())), run: () => setLightView({ doc: p.docKey, std: true, ...(view.doc === p.docKey ? {} : { focus: null }) }) },
    focus: { label: tr("Ukázat jen „{0}“", p.pick?.name ?? ""), run: () => p.pick && setLightView({ doc: p.docKey, focus: p.pick.id, ...(view.doc === p.docKey ? {} : { std: false }) }) },
    disk: { label: tr("Uložit do počítače…"), run: p.onDisk },
    cancel: { label: tr("Zrušit výpočet"), run: () => void cad.cancel() },
  };
  return (
    <div data-slow-card={cause} role="status" className="absolute bottom-3 right-3 z-[35] w-[340px] max-w-[calc(100%-24px)] rounded-lg border border-[#d5dbe2] bg-white p-3 text-[12.5px] leading-relaxed text-[#26303b] shadow-xl">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{cause === "graphics" ? tr("Otáčení se seká: nestíhá grafika") : cause === "memory" ? tr("Dochází paměť") : tr("Seká se to kvůli běžícímu výpočtu")}</p>
          <p className="mt-1 text-[12px] text-[#4a5664]">
            {cause === "graphics"
              ? tr("Během otáčení se může kreslit jen část dílů, ty největší. Po zastavení se hned ukážou všechny, ostře jako teď.")
              : cause === "memory"
                ? tr("Hned pomůže ukázat jen část sestavy. Sestava uložená v počítači se příště otevře rychleji a s menší pamětí.")
                : tr("Po dokončení výpočtu bude otáčení zase plynulé. Výpočet můžete zrušit.")}
          </p>
        </div>
        <button type="button" onClick={close} aria-label={tr("Zavřít")} className="-mr-1 -mt-1 rounded p-1 text-[#6b7785] hover:bg-[#f3f6f9]">
          <CadIcon name="x" className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {help.map((h, i) => (
          <Btn key={h} primary={i === 0} onClick={() => { act[h].run(); close(); }}>
            <span data-slow-help={h} className="block max-w-[280px] truncate">{act[h].label}</span>
          </Btn>
        ))}
        <Btn onClick={close}>{tr("Teď ne")}</Btn>
      </div>
      <label className="mt-2 flex items-center gap-2 text-[12px] text-[#4a5664]">
        <input type="checkbox" data-slow-never checked={never} onChange={(e) => setNever(e.target.checked)} className="h-4 w-4 accent-[#E03930]" />
        {tr("Už se neptat")}
      </label>
    </div>
  );
}

/** pruh ve 3D okně: něco ze sestavy je skryté jen na obrazovce */
export function LightViewBar({ docKey, hidden, focusName }: { docKey: string; hidden: number; focusName: string | null }) {
  const v = useLightView();
  if (v.doc !== docKey || !hidden) return null;
  return (
    <div role="status" data-light-bar={hidden} className="absolute bottom-24 left-1/2 z-20 flex w-max max-w-[94%] -translate-x-1/2 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-[#cfd6de] bg-white/95 px-3 py-1.5 text-[12px] text-[#26303b] shadow sm:bottom-3">
      <span className="min-w-0 truncate">
        {focusName !== null ? tr("Vidět je jen „{0}“", focusName) : tr("Normálie jsou skryté")}
        {` · ${tr("skrytých dílů: {0}, v sestavě zůstávají", hidden.toLocaleString(cadLocale()))}`}
      </span>
      <button type="button" data-light-all onClick={() => setLightView({ std: false, focus: null })} className="whitespace-nowrap rounded border border-[#cfd6de] bg-white px-2 py-1 font-semibold hover:border-brand/50">
        {tr("Ukázat vše")}
      </button>
    </div>
  );
}
