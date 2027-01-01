"use client";
/**
 * Okno Kabina letadla (vlna 28, LT28-11): živé řízení a přehrání záznamu. Výpočet běží ve vlákně (w28kabina/live.worker), okno jen
 * kreslí přístroje ze záznamu a posílá povely. Kreslí se mimo React, aby 30 obrázků za sekundu zvládl i mobil.
 */
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { cadLocale, tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { CYCLE } from "@/cad/w28let/form";
import { parseCraft } from "@/cad/w28drak/parse";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { FlightError } from "@/cad/w28let/plane";
import type { Lever } from "@/cad/w28kabina/fly";
import type { Push } from "@/cad/w28kabina/live";
import { begin, setupText, typical, type Begin } from "@/cad/w28kabina/form";
import { cardColor, fix, GAUGES, type Ctx, type Look, type Units } from "@/cad/w28kabina/panel";
import { cockpitLine, cockpitUsage, parseCockpitLine, word, type CockpitCmd } from "@/cad/w28kabina/parse";
import { readingsAt, STD, type Readings } from "@/cad/w28kabina/read";
import { limits, readingKv } from "@/cad/w28kabina/run";
import { readLog, Session } from "@/cad/w28kabina/session";
import { Controls, type Sent } from "./cockpit-controls";
import { Btn, Field, inputCls, Modal, Segmented, selectCls, Toggle } from "./ui";
import { ProofOf } from "./sim-verdict";
import { useDrawn } from "./use-drawn";
import { formulaCommitProps, numText } from "./w25gui18/num-field";

const RAD = Math.PI / 180;
/** kolikrát za sekundu se kreslí a kolikrát se obnoví tlačítka a texty */
const DRAW = 1000 / 30;
const TELL = 200;
const SPRING = new Set<Lever>(["stick", "wheel", "pedals"]);
const KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

/** odkud je letadlo a jeho motory */
function craftNote(d: { text: string; w: { total: number } }): string {
  const t = (d.w.total / 1000).toLocaleString(cadLocale(), { maximumFractionDigits: 2 });
  return d.text.includes("[") ? tr("Letadlo z otevřeného draku, {0} t, s motory z jeho zadání.", t) : tr("Letadlo z otevřeného draku, {0} t. Tah motorů je odhad z jejich hmotnosti, pokud ho nezadáte oběhem.", t);
}
/** má otevřený drak klapky? neplatný text řekne sám výpočet */
function flapped(open: CadDoc | null): boolean {
  try {
    return parseCraft(String(open?.generator?.params.text ?? "")).ctrls.some((c) => c.kind === "flap");
  } catch (e) {
    noteBug(e, "cockpit-panel.flaps");
    return false;
  }
}
export function CockpitPanel({ craft: open3d, run, onClose }: { /** otevřený drak; null = otevřený dokument drak není */ craft: CadDoc | null; run: (line: string) => unknown; onClose: () => void }) {
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [form, setForm] = useState<Begin>(() => begin(phone));
  const [units, setUnits] = useState<Units>("metric");
  const [qnh, setQnh] = useState("1013.25");
  const [note, setNote] = useState("");
  const [setupOpen, setSetupOpen] = useState(true);
  const [s] = useState(() => new Session());
  const [, tell] = useReducer((n: number) => n + 1, 0);
  const now = useRef<Readings | null>(null);
  const cmdRef = useRef<CockpitCmd | null>(null);
  const live = useRef<Record<string, SVGGElement | null>>({});
  const card = useRef<Record<string, SVGSVGElement | null>>({});
  const box = useRef<HTMLDivElement>(null);
  const keys = useRef(new Set<string>());
  /** co ruka právě drží na klávesnici: knipl a volant −1 až 1 */
  const hand = useRef({ stick: 0, wheel: 0, pedals: 0 });
  const sent = useRef<Sent>({});
  const touched = useRef(0);
  const [look, setLook] = useState<Look>("light");

  const pa = useMemo(() => {
    const v = numText(qnh);
    return v >= 850 && v <= 1100 ? Math.round(v * 100) : null;
  }, [qnh]);
  const patch = (p: Partial<Begin>) => setForm((o) => ({ ...o, ...p }));
  const got = useMemo((): { cmd: CockpitCmd | null; err?: string; fix?: string } => {
    try {
      const t = form.from === "text" ? form.text.trim() : setupText(form, form.plane === "craft" ? flapped(open3d) : undefined);
      if (!t) return { cmd: null };
      const cmd = parseCockpitLine(form.from === "text" && /^(kabina|cockpit)\b/i.test(t) ? t : `${word("cockpit")} ${t}`);
      if (cmd?.craft && !open3d) return { cmd: null, err: tr("otevřený dokument není drak"), fix: tr("postavte letoun v okně Drak letadla nebo příkazem drak ukázka") };
      return { cmd };
    } catch (e) {
      if (!(e instanceof FlightError)) noteBug(e, "cockpit-panel.parse");
      return { cmd: null, err: e instanceof FlightError ? e.what : (e as Error).message, fix: e instanceof FlightError ? e.fix : undefined };
    }
  }, [form, open3d]);
  const wants = !!got.cmd?.craft;
  const { plane, fail } = useDrawn(open3d, wants, run);
  const canFly = !!got.cmd && (!wants || !!plane);

  /** povel; stejná hodnota se znovu neposílá */
  const act = useCallback((k: Lever, v: number) => {
    if (s.mode !== "live" || (SPRING.has(k) && sent.current[k] === v)) return;
    sent.current[k] = v;
    touched.current = performance.now();
    s.act([{ k, v }]);
  }, [s]);
  const auto = (a: Push) => {
    sent.current = {};
    s.act([a]);
  };
  const start = () => {
    if (!got.cmd || !canFly) return;
    cmdRef.current = got.cmd;
    sent.current = {};
    hand.current = { stick: 0, wheel: 0, pedals: 0 };
    setNote("");
    setSetupOpen(false);
    if (got.cmd.qnh !== STD) setQnh(String(got.cmd.qnh / 100));
    if (got.cmd.units !== "metric") setUnits(got.cmd.units);
    s.start(got.cmd, plane ? { text: plane.text, w: plane.w } : undefined);
    tell();
    box.current?.focus();
  };
  const x = useMemo((): Ctx => {
    const max = cmdRef.current?.bounds.find((b) => b.key === "cas")?.max;
    return { units, look, ...(s.log?.info ? { info: s.log.info } : {}), ...(max === undefined || s.mode === "file" ? {} : { vmax: max }) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [units, look, s.log, s.mode === "file"]);
  const shown = useRef({ x, pa });
  shown.current = { x, pa };
  useEffect(() => {
    for (const k in live.current) live.current[k]?.removeAttribute("data-was");
  }, [x]);

  // ── smyčka kreslení
  useEffect(() => {
    let id = 0;
    let [last, drew, told] = [performance.now(), 0, 0];
    const was: Record<string, string> = {};
    let mode = s.mode;
    const loop = (t: number) => {
      id = requestAnimationFrame(loop);
      if (t - drew < DRAW - 2) return;
      const dt = Math.min(0.25, Math.max(0, (t - last) / 1000));
      last = t;
      drew = t;
      holdKeys(dt);
      const at = s.frame(dt);
      const { x: ctx, pa: p } = shown.current;
      const due = t - told > TELL || s.mode !== mode;
      if (s.tape && s.log?.rows.length) {
        const r = (now.current = readingsAt(s.tape, at, { qnh: p ?? STD, bounds: s.mode === "file" ? [] : cmdRef.current?.bounds }));
        for (const g of GAUGES) {
          const el = live.current[g.id];
          if (!el) continue;
          const html = g.live(r, ctx);
          if (was[g.id] !== html || !el.firstChild) el.innerHTML = was[g.id] = html;
          if (due) card.current[g.id]?.setAttribute("aria-label", `${g.name()}: ${g.say(r, ctx)}`);
        }
        if (due) box.current?.setAttribute("data-cockpit-kv", readingKv(r));
      }
      if (!due) return;
      told = t;
      // dokud let povel nepotvrdí, ukazuje se poslaná hodnota; pak platí, co hlásí výpočet
      if (t - touched.current > 400) for (const k in sent.current) if (!SPRING.has(k as Lever)) delete sent.current[k as Lever];
      mode = s.mode;
      setLook(document.documentElement.dataset.mcadTheme === "dark" ? "dark" : "light");
      tell();
    };
    /** šipky a A/D: výchylka narůstá, dokud je klávesa dole, po puštění se vrací do středu */
    const holdKeys = (dt: number) => {
      if (s.mode !== "live") return;
      const k = keys.current;
      const h = hand.current;
      const go = (v: number, to: number) => (to ? Math.max(-1, Math.min(1, v + to * 0.9 * dt)) : Math.abs(v) < 3 * dt ? 0 : v - Math.sign(v) * 3 * dt);
      for (const [name, minus, plus] of [["stick", "ArrowUp", "ArrowDown"], ["wheel", "ArrowLeft", "ArrowRight"], ["pedals", "KeyA", "KeyD"]] as const) {
        const want = (k.has(plus) ? 1 : 0) - (k.has(minus) ? 1 : 0);
        if (!want && !h[name]) continue;
        // opačný směr začíná ze středu
        if (want && h[name] * want < 0) h[name] = 0;
        h[name] = go(h[name], want);
        act(name, Math.round(h[name] * 100) / 100 + 0);
      }
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [s, act]);
  useEffect(() => () => s.stop(), [s]);

  const st = s.state;
  const isLive = s.mode === "live";
  const r = now.current;
  const key = (e: React.KeyboardEvent, down: boolean) => {
    if ((e.target as HTMLElement).closest("input, textarea, select") || e.ctrlKey || e.metaKey || e.altKey) return;
    const c = e.code;
    const mine = KEYS.includes(c) || ["KeyA", "KeyD", "KeyW", "KeyS", "KeyG", "KeyB", "KeyP", "KeyF", "KeyV", "KeyR", "KeyT"].includes(c) || (c === "Space" && e.target === box.current);
    if (!mine) return;
    e.preventDefault();
    e.stopPropagation();
    if (!down) {
      keys.current.delete(c);
      if (c === "KeyB") act("brake", 0);
      return;
    }
    if (c === "Space") return e.repeat ? undefined : toggle();
    if (!isLive || !st) return;
    keys.current.add(c);
    const l = st.levers;
    const ctrl = s.log?.info?.ctrls;
    if (c === "KeyW" || c === "KeyS") act("throttle", step(sent.current.throttle ?? l.throttle, c === "KeyW" ? 0.05 : -0.05, 0, 1));
    if (c === "KeyR" || c === "KeyT") trim(c === "KeyT" ? 0.005 : -0.005);
    if ((c === "KeyF" || c === "KeyV") && ctrl?.f) act("flaps", step(sent.current.flaps ?? l.flaps, (c === "KeyF" ? 5 : -5) * RAD, 0, ctrl.f[1]));
    if (e.repeat) return;
    if (c === "KeyG") act("gear", l.gear ? 0 : 1);
    if (c === "KeyB") act("brake", 1);
    if (c === "KeyP") auto({ k: st.ap ? "off" : "ap" });
  };
  const step = (v: number, d: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v + d));
  const trim = (d: number) => st && act("trim", Math.round(step(st.levers.trim, d, -1, 1) * 1000) / 1000);
  const toggle = () => {
    if (isLive) s.pause();
    else if (s.mode === "paused" && !s.playing && s.t >= s.last - 0.01) resume();
    else if (s.log) s.play(!s.playing);
    tell();
  };
  const resume = () => {
    sent.current = {};
    s.resume();
    tell();
    box.current?.focus();
  };
  const line = (): string => {
    const c = cmdRef.current;
    if (!c || s.mode === "file") return "";
    const extra = [...(pa && pa !== STD ? [`qnh ${pa / 100} hPa`] : []), ...(units === "aviation" ? [cockpitUnits()] : [])];
    return cockpitLine([c.setup, ...extra].join("; "), s.acts, s.n);
  };
  const save = () => {
    if (!s.log) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(s.log)], { type: "application/json" }));
    a.download = `${tr("let_záznam")}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };
  const open = async (f: File | undefined) => {
    if (!f) return;
    try {
      s.open(readLog(await f.text()));
      cmdRef.current = null;
      setSetupOpen(false);
      setNote("");
    } catch (e) {
      setNote((e as Error).message);
    }
    tell();
  };
  const close = () => {
    if (!isLive) return onClose();
    s.pause();
    setNote(tr("Let je pozastavený. Dalším stiskem Zavřít se okno zavře a záznam se zahodí."));
    tell();
  };
  const input = (label: string, value: string, on: (v: string) => void, hint?: string) => (
    <Field label={label} hint={hint}>
      <input className={inputCls} value={value} maxLength={40} spellCheck={false} autoCapitalize="off" onChange={(e) => on(e.target.value)} />
    </Field>
  );
  const pick = <T extends string>(label: string, value: T, options: [T, string][], on: (v: T) => void) => (
    <Field label={label}>
      <select className={selectCls} value={value} onChange={(e) => on(e.target.value as T)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
    </Field>
  );
  const show = (
    <div className="ml-auto flex items-center gap-2 max-sm:ml-0 max-sm:mt-2" data-cockpit-show>
      <label className="flex items-center gap-1.5 text-[12px]" title={tr("Tlak, od kterého měří výškoměr")}>QNH
        <input aria-label={tr("Tlak pro výškoměr v hPa")} aria-invalid={pa === null} className={`${inputCls} !w-[82px] ${pa === null ? "!border-brand" : ""}`} inputMode="decimal" value={qnh} maxLength={24} {...formulaCommitProps(qnh, setQnh)} onChange={(e) => setQnh(e.target.value)} />hPa
      </label>
      <div className="w-[150px]"><Segmented size="sm" value={units} options={[{ v: "metric", l: "km/h · m" }, { v: "aviation", l: "kt · ft" }]} onChange={setUnits} /></div>
    </div>
  );
  const slow = isLive && st && st.rate < 0.95;
  const replaying = !!s.log && !isLive && s.mode !== "starting";
  const ready = s.mode === "paused" || s.mode === "ended";

  return (
    <Modal title={tr("Kabina letadla")} icon="cockpit" onClose={close} width="max-w-[1260px]">
      <div
        ref={box} tabIndex={0} data-cockpit data-cockpit-mode={s.mode} data-cockpit-t={s.t.toFixed(2)} data-cockpit-last={s.last} data-cockpit-rate={st?.rate.toFixed(2)} className="outline-none"
        onKeyDown={(e) => key(e, true)} onKeyUp={(e) => key(e, false)} onBlur={() => keys.current.clear()}
      >
        {!isLive && <details open={setupOpen} className={`rounded-lg border border-[#dde3ea] px-3 ${setupOpen ? "pb-2" : ""}`} data-cockpit-setup>
          <summary className="cursor-pointer py-2 text-[13px] font-semibold" onClick={(e) => (e.preventDefault(), setSetupOpen((v) => !v))}>{tr("Začátek letu")}</summary>
          <div className="grid gap-x-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2"><Segmented value={form.from} options={[{ v: "air", l: tr("Ve vzduchu") }, { v: "runway", l: tr("Na dráze") }, { v: "approach", l: tr("Na přiblížení") }, { v: "text", l: tr("Příkaz") }]} onChange={(from) => patch({ from })} /></div>
            {form.from !== "text" && <div className="sm:col-span-2 max-sm:mt-2"><Segmented value={form.plane} options={[{ v: "sample", l: tr("Dopravní letadlo") }, { v: "light", l: tr("Malé letadlo") }, { v: "craft", l: tr("Z draku") }]} onChange={(plane) => patch({ plane, ...typical(plane), ...(plane === "light" ? { hydro: false } : {}) })} /></div>}
          </div>
          {form.from === "text" ? (
            <Field label={tr("Zadání letu nebo celý příkaz kabina i s povely")}>
              <textarea className={`${inputCls} !h-auto resize-y`} rows={4} value={form.text} maxLength={400_000} spellCheck={false} autoCapitalize="off" placeholder={cockpitUsage()} onChange={(e) => patch({ text: e.target.value.replace(/\n/g, " ") })} />
            </Field>
          ) : (
            <div className="grid grid-cols-2 items-end gap-x-3 sm:grid-cols-4 lg:grid-cols-6">
              {form.from === "air" && input(tr("Výška letu"), form.h, (h) => patch({ h }), "m")}
              {form.from === "air" && input(tr("Rychlost letu"), form.speed, (speed) => patch({ speed }), "m/s")}
              {form.from === "approach" && input(tr("Výška nad dráhou"), form.high, (high) => patch({ high }), "m")}
              {input(tr("Vítr"), form.wind, (wind) => patch({ wind }), "m/s")}
              {form.wind.trim() && input(tr("Odkud fouká"), form.windFrom, (windFrom) => patch({ windFrom }), "°")}
              {pick(tr("Kormidla"), form.hydro ? "1" : "", [["", tr("Prosté servo")], ["1", tr("Hydraulika")]], (v) => patch({ hydro: !!v }))}
              {form.hydro && pick(tr("Ztráta tlaku"), form.lost, [["", tr("žádná")], ["A", tr("okruh {0}", "A")], ["B", tr("okruh {0}", "B")], ["AB", tr("oba okruhy")]], (lost) => patch({ lost }))}
              {form.hydro && form.lost && input(tr("V čase"), form.lostT, (lostT) => patch({ lostT }), "s")}
              {input(tr("Vysadí motor číslo"), form.fail, (fail) => patch({ fail }))}
              {form.fail.trim() && input(tr("V čase"), form.failT, (failT) => patch({ failT }), "s")}
            </div>
          )}
          {wants && !plane && <p data-cockpit-weigh className="mt-1 text-[12px] text-[#5b6776]">{fail ?? tr("Vážím model draku…")}</p>}
          {form.plane === "craft" && plane && <p data-cockpit-craft className="mt-1 text-[12px] text-[#5b6776]">{craftNote(plane)}</p>}
          {form.from !== "text" && form.plane !== "light" && (
            <div data-cockpit-cycle>
              <Toggle label={tr("Motory počítat z oběhu (Točivé stroje)")} checked={form.cycle !== undefined} onChange={(on) => patch({ cycle: on ? CYCLE() : undefined })} />
              {form.cycle !== undefined && <Field label={tr("Jeden motor: průtok, obtok, stlačení, teplota")}><textarea className={`${inputCls} !h-auto resize-y`} rows={2} maxLength={600} spellCheck={false} autoCapitalize="off" value={form.cycle} onChange={(e) => patch({ cycle: e.target.value.replace(/\n/g, " ") })} /></Field>}
            </div>
          )}
          {got.err && <p role="alert" className="mt-1 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{got.err}{got.fix && <span className="block text-[#26303b]">{tr("Oprava: {0}", got.fix)}</span>}</p>}
        </details>}

        <div className="mt-2 flex flex-wrap items-center gap-2" data-cockpit-bar>
          {!isLive && <Btn primary={s.mode !== "paused"} disabled={!canFly || s.mode === "starting"} onClick={start}>{s.mode === "starting" ? tr("Připravuji…") : s.log && s.mode !== "file" ? tr("Letět znovu") : tr("Letět")}</Btn>}
          {isLive && <Btn onClick={toggle}>{tr("Pozastavit")}</Btn>}
          {s.mode === "paused" && <Btn primary onClick={resume}>{tr("Pokračovat v letu")}</Btn>}
          {!isLive && (
            <label className="cad-btn inline-flex cursor-pointer items-center rounded-lg border border-[#cfd6de] bg-white px-3 py-1.5 text-[13px] font-medium hover:bg-[#eef2f6]">
              {tr("Otevřít záznam")}
              <input type="file" accept=".json,application/json" className="sr-only" data-cockpit-open onChange={(e) => (void open(e.target.files?.[0]), (e.target.value = ""))} />
            </label>
          )}
          <span className="min-w-[88px] text-[14px] font-semibold tabular-nums" data-cockpit-clock>{fix(s.t, 1)} s</span>
          {!phone && show}
        </div>
        {s.error && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12.5px] text-brand-600">{s.error.text}{s.error.fix && <span className="block text-[#26303b]">{tr("Oprava: {0}", s.error.fix)}</span>}</p>}
        {note && <p role="status" className="mt-2 rounded bg-[#f6f5f5] px-2 py-1 text-[12.5px] text-[#272425]" data-cockpit-note>{note}</p>}
        {slow && <p role="status" data-cockpit-slow className="mt-2 rounded border border-[#d9a441] px-2 py-1 text-[12.5px] text-[#272425]">{tr("Počítač nestíhá: let běží {0}× pomaleji než ve skutečnosti. Výpočet zůstává přesný.", fix(1 / Math.max(0.05, st.rate), 1))}</p>}
        {st?.end && ready && <p role="status" data-cockpit-end className="mt-2 rounded bg-brand/10 px-2 py-1 text-[13px] font-semibold text-brand-600">{st.end.text}</p>}
        {r && s.log && (
          <ul data-cockpit-warn aria-live="polite" className="mt-2 flex min-h-[28px] flex-wrap items-center gap-1.5 text-[13px] font-semibold">
            {r.warn.map((w) => <li key={w.id} data-warn={w.id} className={`rounded px-2 py-0.5 ${w.level === "warn" ? "bg-brand text-white" : "border-2 border-[#d9a441] text-[#272425]"}`}>{w.text}</li>)}
            {!r.warn.length && <li className="font-normal text-[#5b6776]">{tr("bez výstrah")}</li>}
            {r.doubts.length > 0 && <li data-cockpit-doubt className="rounded border border-[#8f8b8c] px-2 py-0.5 font-normal text-[#272425]">{tr("jen orientační: {0}", r.doubts.join(", "))}</li>}
          </ul>
        )}

        {s.log && (
          <div data-cockpit-gauges className="mx-auto mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4 lg:max-w-[max(780px,calc((88vh-424px)*3))] lg:grid-cols-6">
            {GAUGES.map((g) => (
              <svg key={g.id} ref={(el) => void (card.current[g.id] = el)} data-gauge={g.id} role="img" aria-label={g.name()} viewBox="0 0 200 200" className="block w-full rounded-lg border border-[#dde3ea]" style={{ background: cardColor(look), fontFamily: "Roboto, Arial, sans-serif", fontVariantNumeric: "tabular-nums" }}>
                <g dangerouslySetInnerHTML={{ __html: g.face(x) }} />
                <g ref={(el) => void (live.current[g.id] = el)} data-live="" />
              </svg>
            ))}
          </div>
        )}

        {phone && show}
        {replaying && (
          <div data-cockpit-replay className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-[#dde3ea] px-3 py-2">
            <Btn onClick={() => (s.play(!s.playing), tell())}>{s.playing ? tr("Zastavit přehrávání") : tr("Přehrát záznam")}</Btn>
            <input type="range" aria-label={tr("Čas záznamu")} data-cockpit-seek className="h-8 min-w-[180px] flex-1 accent-[#c92e26]" min={s.first} max={s.last} step={0.05} value={s.t} onChange={(e) => (s.seek(Number(e.target.value)), tell())} />
            <select aria-label={tr("Rychlost přehrávání")} className={`${selectCls} !w-[84px]`} value={s.speed} onChange={(e) => ((s.speed = Number(e.target.value)), tell())}>{[0.25, 0.5, 1, 2, 4, 8].map((v) => <option key={v} value={v}>{fix(v, v < 1 ? 2 : 0)}×</option>)}</select>
          </div>
        )}
        {isLive && st && <Controls s={st} info={s.log?.info} act={act} ap={auto} trim={trim} sent={sent.current} units={units} now={r} />}

        {ready && s.n > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-2" data-cockpit-save>
            <Btn onClick={save}>{tr("Uložit záznam")}</Btn>
            <Btn onClick={() => void navigator.clipboard.writeText(line()).then(() => setNote(tr("Příkaz zkopírován. Zopakuje tento let se stejnými údaji.")), () => setNote(tr("Kopírování prohlížeč nepovolil, příkaz je pod tlačítky.")))}>{tr("Kopírovat příkaz")}</Btn>
            <Btn onClick={() => (void run(line()), setNote(tr("Příkaz se počítá, výsledek bude v protokolu.")))}>{tr("Zapsat do protokolu")}</Btn>
            <details className="w-full text-[12px]">
              <summary className="cursor-pointer py-1 max-sm:py-2.5">{tr("Příkaz, který let zopakuje")}</summary>
              <textarea readOnly aria-label={tr("Příkaz, který let zopakuje")} data-cockpit-line className={`${inputCls} !h-auto font-mono !text-[11.5px]`} rows={3} value={line()} />
            </details>
          </div>
        )}
        {r && <ProofOf kind="cockpit" kv={readingKv(r)} />}
        <p className="mt-2 text-[11.5px] leading-snug text-[#5b6776]">{limits()}</p>
      </div>
    </Modal>
  );
}
const cockpitUnits = (): string => ({ kabina: "jednotky letecké" } as Record<string, string>)[word("cockpit")] ?? (word("time") === "zeit" ? "einheiten luftfahrt" : "units aviation");
