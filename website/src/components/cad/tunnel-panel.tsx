"use client";
/**
 * Panel Aerodynamický tunel (vlna 28, SI28-04): tekutina, rychlost a směr proudu, výpočet ve vlastním vlákně se zrušením
 * (`w28tunel/`), tlak na povrchu jako barevná mapa, proudnice, řez rychlostí. Stejný výpočet jako textový příkaz `tunel`.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { cad, isCancelled } from "@/cad/client";
import { geometrySig } from "@/cad/engine/result-key";
import { cadLocale, tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { BANDS, linearColors, probeOf, strengthMesh } from "@/cad/w28pevnost/picture";
import { NORMAL, slice, sliceRange, streams, toFlow, toModel, valueAt, type SliceWay } from "@/cad/w28tunel/field";
import type { Quality, TunnelOut, V3 } from "@/cad/w28tunel/job";
import { tunnelLine, type TunnelCmd } from "@/cad/w28tunel/parse";
import { bodyOf, DESK, mediumOf, paOf, PHONE, runTunnel, TunnelInput, tunnelReq, type Medium } from "@/cad/w28tunel/request";
import { judge, n3, pascal, tunnelKv, tunnelLimits, tunnelNotes, tunnelRows, tunnelWhy } from "@/cad/w28tunel/text";
import type { CompareView } from "./compare-dialog";
import { CalcTasks, type CalcStore } from "./calc-tasks";
import { reportGuiError } from "./gui-error-report";
import { Num } from "./props";
import { ProofOf, VerdictBox } from "./sim-verdict";
import { Btn, Field, FloatPanel, Segmented, selectCls, Toggle } from "./ui";
import { calm, flowLayer } from "./w28tunel/flow-layer";

const AXES = ["+X", "-X", "+Y", "-Y", "+Z", "-Z"] as const;
type Axis = (typeof AXES)[number];
const vec = (a: Axis): V3 => [0, 1, 2].map((k) => ("XYZ"[k] === a[1] ? (a[0] === "-" ? -1 : 1) : 0)) as V3;
type Done = { sig: string; r: TunnelOut; cmd: TunnelCmd; m: Medium; names?: string[] };

export function TunnelPanel({ doc, store, run: say, onView, onFit, onClose }: { doc: CadDoc; store: CalcStore; run: (line: string) => unknown; onView: (v: CompareView | null) => void; onFit: (center: V3, radius: number) => void; onClose: () => void }) {
  const [kind, setKind] = useState<"air" | "water">("air");
  const [temp, setTemp] = useState(20);
  const [speed, setSpeed] = useState(20);
  const [kmh, setKmh] = useState(false);
  const [dir, setDir] = useState<Axis>("+X");
  const [up, setUp] = useState<Axis>("+Z");
  const [quality, setQuality] = useState<Quality>("normal");
  const [limit, setLimit] = useState(0);
  const [area, setArea] = useState(0);
  const [part, setPart] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Done | null>(null);
  const [paint, setPaint] = useState(true);
  const [lines, setLines] = useState(true);
  const [move, setMove] = useState(true);
  const [moving, setMoving] = useState(false);
  const [cut, setCut] = useState<SliceWay | "none">("none");
  const [at, setAt] = useState(0.5);
  const [sent, setSent] = useState(false);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 350 : Math.min(350, window.innerWidth - 16)));
  const stop = useRef<AbortController | null>(null);
  const began = useRef(0);
  const sig = geometrySig(doc);
  const stale = !!res && res.sig !== sig;
  const view = useRef(onView);
  view.current = onView;
  const fit = useRef(onFit);
  fit.current = onFit;
  // zavřené okno: výpočet se ukončí i s pamětí a vrstva proudění zmizí
  useEffect(() => () => {
    stop.current?.abort();
    view.current(null);
  }, []);

  const body = useMemo(() => {
    const m = res?.r.map;
    if (!res || !m) return null;
    const pa = { ...m, vm: m.vm.map((x) => paOf(x, res.m, res.cmd.speed)) };
    const lo = pa.vm.reduce((a, b) => Math.min(a, b), Infinity);
    const hi = pa.vm.reduce((a, b) => Math.max(a, b), -Infinity);
    const { mesh, colors } = strengthMesh(pa, 0, lo);
    const box = { lo: [Infinity, Infinity, Infinity] as V3, hi: [-Infinity, -Infinity, -Infinity] as V3 };
    for (let i = 0; i < m.x.length; i += 3) {
      const p = toFlow(res.r.axes, m.x.subarray(i, i + 3));
      for (let k = 0; k < 3; k++) {
        box.lo[k] = Math.min(box.lo[k], p[k]);
        box.hi[k] = Math.max(box.hi[k], p[k]);
      }
    }
    return { mesh, colors: linearColors(colors), at: probeOf(pa, mesh), lo, hi, box, streams: res.r.field ? streams(res.r.field, box, phone ? 42 : 80) : [] };
  }, [res, phone]);
  const f = res?.r.field;
  const range = f && cut !== "none" ? sliceRange(f, cut) : null;
  const cutAt = range ? range[0] + at * (range[1] - range[0]) : 0;
  const top = res?.r.vMax || 1;
  useEffect(() => {
    if (!res || !body || stale || (!paint && !lines && cut === "none")) return view.current(null);
    const grey = Float32Array.from(body.colors, () => 0.42);
    const face = cut === "none" || !f ? null : slice(f, cut, cutAt, top);
    view.current({
      mesh: body.mesh,
      colors: paint ? body.colors : grey,
      ghosts: [],
      overlay: flowLayer({ axes: res.r.axes, streams: lines ? body.streams : [], slice: face, top, move }, setMoving),
      probe: (p) => {
        const q = toFlow(res.r.axes, p);
        if (f && cut !== "none" && Math.abs(q[NORMAL[cut]] - cutAt) < 1e-3 * f.h + 1e-6) {
          const v = valueAt(f, ...q);
          if (v) return `${n3(Math.hypot(v[0], v[1], v[2]) * res.cmd.speed)} m/s`;
        }
        const v = paint ? body.at(p) : null;
        return v === null ? null : pascal(v);
      },
    });
  }, [res, body, stale, paint, lines, move, cut, cutAt, f, top]);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!res || !body) return;
    result.current?.scrollIntoView({ block: "start" });
    const { lo, hi } = body.box;
    const size = Math.max(hi[1] - lo[1], hi[2] - lo[2], 0.5 * (hi[0] - lo[0]));
    fit.current(toModel(res.r.axes, [(lo[0] + hi[0]) / 2 + 0.5 * size, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]), 0.6 * Math.hypot(...hi.map((v, i) => v - lo[i])) + 0.7 * size);
  }, [res, body]);

  const cmd: TunnelCmd = { fluid: { kind, t: temp }, speed: kmh ? speed / 3.6 : speed, dir: vec(dir), up: vec(up), quality, picture: false, ...(limit > 0 ? { limit } : {}), ...(area > 0 ? { area: area / 1e4 } : {}) };
  const bare = (t: string) => t.replace(/^[^:]+: /, "");
  const missing = !(speed > 0) ? tr("Zadejte rychlost proudu.") : dir[1] === up[1] ? tr("Směr nahoru nesmí být stejný jako směr proudu.") : null;
  const start = async () => {
    const c = new AbortController();
    stop.current = c;
    began.current = Date.now();
    setPart(0);
    setErr(null);
    setSent(false);
    try {
      const m = mediumOf(cmd.fluid);
      const b = await bodyOf(cad, doc);
      const r = await runTunnel(tunnelReq(cmd, m, b, phone ? PHONE : DESK), { signal: c.signal, progress: (p) => !c.signal.aborted && setPart(p) });
      if (r.why) setErr(bare(tunnelWhy(r.why)));
      else {
        setAt(0.5);
        setRes({ sig, r, cmd, m, ...(b.names ? { names: b.names } : {}) });
      }
    } catch (e) {
      if (isCancelled(e)) return; // zrušil uživatel
      if (e instanceof TunnelInput) return setErr(bare(e.message)); // zadání, které spočítat nejde – věta pro uživatele
      reportGuiError("model.tunnel", e);
      setErr(tr("Výpočet se nepovedl. Zkuste ho spustit znovu."));
    } finally {
      if (stop.current === c) {
        stop.current = null;
        setPart(null);
      }
    }
  };
  const busy = part !== null;
  const left = busy && part > 0.08 ? ((Date.now() - began.current) / 1000) * (1 / part - 1) : null;
  const v = res ? judge(res.r, res.cmd, res.m) : null;
  const num = (l: string, val: number, on: (x: number) => void, suffix: string, o: { step?: number; min?: number } = {}) => <Num label={l} suffix={suffix} length={false} value={val} onChange={on} {...o} />;
  const tick = (x: number) => x.toLocaleString(cadLocale(), { maximumSignificantDigits: 3 });
  const pick = (l: string, val: Axis, on: (a: Axis) => void) => (
    <Field label={l}>
      <select className={selectCls} value={val} onChange={(e) => on(e.target.value as Axis)}>
        {AXES.map((a) => <option key={a} value={a}>{a}</option>)}
      </select>
    </Field>
  );
  const scale = (a: string, b: string, c: string, mark: Record<string, string>) => (
    <div aria-hidden {...mark} className="mb-1 mt-0.5">
      <div className="flex h-3 overflow-hidden rounded">{BANDS.map((q, i) => <span key={i} className="flex-1" style={{ background: `rgb(${q.join(" ")})` }} />)}</div>
      <div className="flex justify-between text-[10.5px] tabular-nums text-[#5b6776]"><span>{a}</span><span>{b}</span><span>{c}</span></div>
    </div>
  );
  return (
    <FloatPanel winId="tunnel" title={tr("Aerodynamický tunel")} tab={tr("Tunel")} icon="tunnel" tone="tool" onClose={onClose} width={width}>
      <div data-tunnel-panel data-tunnel-state={busy ? "busy" : err ? "error" : stale ? "stale" : res ? "done" : "empty"} data-tunnel-cd={res?.r.cd} data-tunnel-re={res?.r.re} data-tunnel-ms={res?.r.ms} data-tunnel-bytes={res?.r.bytes} data-tunnel-moving={moving && !!res && !stale ? "1" : undefined} className={phone ? "max-h-[40vh] overflow-y-auto pr-1" : "max-h-[64vh] overflow-y-auto pr-1"}>
        <fieldset disabled={busy} className="disabled:opacity-60">
          <Segmented size="sm" value={kind} options={[{ v: "air", l: tr("Vzduch") }, { v: "water", l: tr("Voda") }]} onChange={(k) => setKind(k)} />
          <div className="mt-1 grid grid-cols-2 gap-x-2">
            {num(tr("Rychlost proudu"), speed, setSpeed, kmh ? "km/h" : "m/s", { min: 0 })}
            {num(tr("Teplota"), temp, setTemp, "°C")}
            {pick(tr("Proud míří"), dir, setDir)}
            {pick(tr("Nahoru je"), up, setUp)}
            {num(tr("Dovolený odpor (0 = nezadáno)"), limit, setLimit, "N", { min: 0 })}
            {num(tr("Vztažná plocha (0 = průmět)"), area, setArea, "cm²", { min: 0 })}
          </div>
          <Toggle label={tr("Rychlost v km/h")} checked={kmh} onChange={(on) => { setKmh(on); setSpeed((s) => Number((on ? s * 3.6 : s / 3.6).toPrecision(4))); }} />
          <p className="mb-1 mt-1 text-[12px] font-medium">{tr("Jemnost výpočtu")}</p>
          <Segmented size="sm" value={quality} options={[{ v: "quick", l: tr("Rychlý") }, { v: "normal", l: tr("Běžný") }, { v: "fine", l: tr("Jemný") }]} onChange={(q) => setQuality(q)} />
          <p className="mt-1 text-[11px] leading-snug text-[#5b6776]">{tr("Kompaktní díl: rychlý desítky sekund, běžný asi minutu, jemný několik minut. Plochý nebo dlouhý díl trvá několikrát déle, nejvýš {0} min. Počítá se vedle, s modelem můžete dál pracovat.", Math.round((phone ? PHONE : DESK).seconds[quality] / 60))}</p>
        </fieldset>
        {missing && <p className="mt-2 text-[12px] text-[#8a5300]">{missing}</p>}
        {busy ? (
          <div className="mt-2" data-tunnel-progress={part}>
            <div role="progressbar" aria-valuenow={Math.round(part * 100)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded bg-[#e3e8ee]"><div className="h-full bg-brand" style={{ width: `${Math.max(2, part * 100)}%` }} /></div>
            <p className="mt-1 text-[12px] text-[#5b6776]">{tr("Počítám proudění: {0} %", Math.round(part * 100))}{left !== null ? `, ${tr("zbývá nejvýš {0} s", Math.ceil(left / 5) * 5)}` : ""}</p>
            <Btn onClick={() => stop.current?.abort()} className="mt-1 w-full">{tr("Zrušit výpočet")}</Btn>
          </div>
        ) : (
          <Btn primary disabled={!!missing} onClick={() => void start()} className="mt-2 w-full">{tr("Spustit tunel")}</Btn>
        )}
        {err && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{err}</p>}
        {stale && !busy && <p data-vystraha="pozor" className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[12px]">{tr("Díl se od výpočtu změnil – spočítejte znovu.")}</p>}
        {res && v && body && !stale && !busy && (
          <div ref={result} data-tunnel-result className="mt-2 border-t border-[#edf1f5] pt-0.5">
            <VerdictBox v={v} mark={{ "data-tunnel-verdict": "" }} />
            <ProofOf kind="tunnel" kv={tunnelKv(res.r, res.cmd, res.m, v)} />
            <table className="mt-1.5 w-full text-[12px]">
              <tbody>
                {tunnelRows(res.r, res.cmd, res.m).map(([a, b]) => (
                  <tr key={a} className="border-b border-[#edf1f5]"><td className="py-1 pr-2 text-[#5b6776]">{a}</td><td className="py-1 text-right tabular-nums">{b}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="mt-1.5">
              <Toggle label={tr("Tlak na povrchu")} checked={paint} onChange={setPaint} />
              {paint && scale(tick(body.lo), "", `${tick(body.hi)} Pa`, { "data-tunnel-pressure": "" })}
              <Toggle label={tr("Proudnice")} checked={lines} onChange={setLines} />
              {lines && !calm() && <Toggle label={tr("Pohyb po proudnicích")} checked={move} onChange={setMove} />}
              {lines && calm() && <p className="text-[11px] text-[#5b6776]">{tr("Pohyb je vypnutý, protože máte v systému omezené animace.")}</p>}
              {lines && move && !calm() && !moving && <p className="text-[11px] text-[#5b6776]">{tr("Pohyb se zastavil – zařízení ho nestíhá kreslit.")}</p>}
              <p className="mb-1 mt-1 text-[12px] font-medium">{tr("Řez rychlostí")}</p>
              <Segmented size="sm" value={cut} options={[{ v: "none", l: tr("Žádný") }, { v: "side", l: tr("Svislý") }, { v: "top", l: tr("Vodorovný") }, { v: "front", l: tr("Napříč") }]} onChange={(q) => { setCut(q); setAt(q === "front" ? 0.55 : 0.5); }} />
              {range && <input type="range" min={0.02} max={0.98} step={0.01} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label={tr("Poloha řezu")} className="mt-1 h-8 w-full accent-brand" />}
              {(lines || cut !== "none") && scale("0", "", `${tick(top * res.cmd.speed)} m/s`, { "data-tunnel-speed": "" })}
              <p className="text-[11px] text-[#5b6776]">{phone ? tr("Klepněte na díl nebo na řez – ukáže se hodnota v místě.") : tr("Najeďte myší na díl nebo na řez – ukáže se hodnota v místě.")}</p>
            </div>
            <ul className="mt-1.5 space-y-0.5 text-[11.5px] leading-snug text-[#26303b]">
              {tunnelNotes(res.r, res.cmd, res.m, res.names).map((t, i) => <li key={i}>{t}</li>)}
              <li>{tunnelLimits()}</li>
            </ul>
            <Btn className="mt-2 w-full" disabled={sent} title={tr("Příkaz se spočítá znovu a výsledek se zapíše do protokolu.")} onClick={() => (setSent(true), void say(tunnelLine(res.cmd)))}>{sent ? tr("Zapsáno do protokolu") : tr("Zapsat do protokolu")}</Btn>
          </div>
        )}
        <CalcTasks kind="tunnel" doc={doc} done={stale ? null : res} kv={res && v ? tunnelKv(res.r, res.cmd, res.m, v) : ""} store={store} />
      </div>
    </FloatPanel>
  );
}
