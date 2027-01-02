"use client";
/**
 * Panel Proudění v dílu (vlna 28, SI28-05): otvory dílu s čísly ve 3D okně, u každého vstup / výstup / zátka, tekutina a průtok; výpočet ve
 * vlastním vlákně se zrušením (`w28kanaly/`), tlak na stěnách kanálu, proudnice, řez rychlostí. Stejný výpočet jako příkaz `proudění`.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { cad, isCancelled } from "@/cad/client";
import { geometrySig } from "@/cad/engine/result-key";
import { cadLocale, tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { BANDS, linearColors, probeOf, strengthMesh } from "@/cad/w28pevnost/picture";
import type { ChannelOut, Port } from "@/cad/w28kanaly/job";
import type { Opening } from "@/cad/w28kanaly/openings";
import { channelLine, type ChannelRunCmd } from "@/cad/w28kanaly/parse";
import { cavityOf, channelReq, mediumFor, runChannel, type Cavity } from "@/cad/w28kanaly/request";
import { channelKv, channelLimits, channelNotes, channelRows, channelWhy, judge, openingText, paIn } from "@/cad/w28kanaly/text";
import type { Fluid } from "@/cad/w28potrubi/fluid";
import { NORMAL, slice, sliceRange, streamsFrom, valueAt, type SliceWay } from "@/cad/w28tunel/field";
import type { Quality, V3 } from "@/cad/w28tunel/job";
import { DESK, PHONE, TunnelInput } from "@/cad/w28tunel/request";
import { n3, pascal } from "@/cad/w28tunel/text";
import type { CompareView } from "./compare-dialog";
import { CalcTasks, type CalcStore } from "./calc-tasks";
import { reportGuiError } from "./gui-error-report";
import { Num } from "./props";
import { ProofOf, VerdictBox } from "./sim-verdict";
import { Btn, FloatPanel, Segmented, Toggle } from "./ui";
import { both, calm, flowLayer, tagLayer } from "./w28tunel/flow-layer";

type Role = "in" | "out" | "plug";
type Row = { role: Role; flow: number; bar: number };
type Done = { sig: string; r: ChannelOut; cmd: ChannelRunCmd; f: Fluid; body: Cavity; ports: Port[] };
const COLOR: Record<Role, string> = { in: "#1d4ed8", out: "#b91c1c", plug: "#64748b" };
const AXES: [V3, V3, V3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const SEEDS = 46;
/** výchozí zadání: první otvor je vstup, ostatní výstupy */
const first = (all: Opening[]): Record<number, Row> => Object.fromEntries(all.map((o, i) => [o.id, { role: i ? "out" : "in", flow: 10, bar: 0 }]));
/** body těsně uvnitř otvoru, odkud vyjdou proudnice */
function seeds(o: Opening, h: number, n: number): V3[] {
  const r = Math.max(...o.loop.map((p) => Math.hypot(...p.map((v, i) => v - o.at[i]))));
  const side: V3 = Math.abs(o.out[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const u0 = cross(o.out, side);
  const u = u0.map((v) => v / Math.hypot(...u0)) as V3;
  const w = cross(o.out, u);
  return Array.from({ length: n }, (_, k) => {
    const [a, q] = [2.39996 * k, 0.94 * r * Math.sqrt((k + 0.5) / n)];
    return o.at.map((v, i) => v - 0.6 * h * o.out[i] + q * (Math.cos(a) * u[i] + Math.sin(a) * w[i])) as V3;
  });
}

export function ChannelPanel({ doc, store, faces, run: say, onSelect, onView, onClose }: { doc: CadDoc; store: CalcStore; faces: number[]; run: (line: string) => unknown; onSelect: (faces: number[]) => void; onView: (v: CompareView | null) => void; onClose: () => void }) {
  const [kind, setKind] = useState<"water" | "oil" | "air">("water");
  const [temp, setTemp] = useState(20);
  const [vg, setVg] = useState(46);
  const [rows, setRows] = useState<Record<number, Row>>({});
  const [quality, setQuality] = useState<Quality>("normal");
  const [limit, setLimit] = useState(0);
  const [body, setBody] = useState<{ sig: string; c: Cavity } | null>(null);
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
  const [width] = useState(() => (typeof window === "undefined" ? 360 : Math.min(360, window.innerWidth - 16)));
  const stop = useRef<AbortController | null>(null);
  const began = useRef(0);
  const sig = geometrySig(doc);
  const stale = !!res && res.sig !== sig;
  const view = useRef(onView);
  view.current = onView;
  // zavřené okno: výpočet se ukončí i s pamětí a vrstva proudění zmizí
  useEffect(() => () => {
    stop.current?.abort();
    view.current(null);
  }, []);
  // otvory dílu – znovu po každé změně tvaru; zadání otvorů, které zůstaly, se nemění
  const model = useRef(doc);
  model.current = doc;
  useEffect(() => {
    let off = false;
    cavityOf(cad, model.current).then(
      (c) => {
        if (off) return;
        setBody({ sig, c });
        setRows((old) => (Object.keys(old).length === c.openings.length ? old : first(c.openings)));
      },
      (e) => {
        if (off || isCancelled(e)) return;
        if (e instanceof TunnelInput) return setErr(bare(e.message)); // zadání, které spočítat nejde – věta pro uživatele
        reportGuiError("model.channel", e);
        setErr(tr("Otvory dílu se nepodařilo najít."));
      },
    );
    return () => void (off = true);
  }, [sig]);
  const all = useMemo(() => (body?.sig === sig ? body.c.openings : []), [body, sig]);
  const row = (o: Opening): Row => rows[o.id] ?? { role: "plug", flow: 10, bar: 0 };
  const set = (o: Opening, p: Partial<Row>) => setRows((r) => ({ ...r, [o.id]: { ...row(o), ...p } }));
  const tags = useMemo(() => all.map((o) => ({ at: o.at, text: String(o.id), color: COLOR[rows[o.id]?.role ?? "plug"] })), [all, rows]);

  const drawn = useMemo(() => {
    const [m, f] = [res?.r.map, res?.r.field];
    if (!res || !m || !f) return null;
    const pa = { ...m, vm: m.vm.map((x) => paIn(x, res.r, res.f.rho)) };
    const lo = pa.vm.reduce((a, b) => Math.min(a, b), Infinity);
    const hi = pa.vm.reduce((a, b) => Math.max(a, b), -Infinity);
    const { mesh, colors } = strengthMesh(pa, 0, lo);
    const inlets = res.ports.filter((p) => p.flow !== undefined);
    const each = Math.round((phone ? SEEDS / 2 : SEEDS) / inlets.length);
    return { mesh, colors: linearColors(colors), at: probeOf(pa, mesh), lo, hi, streams: streamsFrom(f, inlets.flatMap((p) => seeds(p.opening, f.h, each))) };
  }, [res, phone]);
  const f = res?.r.field;
  const range = f && cut !== "none" ? sliceRange(f, cut) : null;
  const cutAt = range ? range[0] + at * (range[1] - range[0]) : 0;
  const top = res ? res.r.vMax / res.r.speed || 1 : 1;
  useEffect(() => {
    const signs = tagLayer(tags);
    if (!res || !drawn || stale || (!paint && !lines && cut === "none")) return view.current(tags.length ? { mesh: null, colors: null, ghosts: [], overlay: signs } : null);
    const { mesh: m } = res.body;
    view.current({
      mesh: drawn.mesh,
      colors: paint ? drawn.colors : Float32Array.from(drawn.colors, () => 0.55),
      ghosts: [{ key: "channel-body", vertices: m.vertices, normals: m.normals, triangles: m.triangles, color: "#8aa0b6", opacity: 0.16 }],
      overlay: both(flowLayer({ axes: AXES, streams: lines ? drawn.streams : [], slice: cut === "none" || !f ? null : slice(f, cut, cutAt, top), top, move, inside: true }, setMoving), signs),
      probe: (p) => {
        if (f && cut !== "none" && Math.abs(p[NORMAL[cut]] - cutAt) < 1e-3 * f.h + 1e-6) {
          const v = valueAt(f, p[0], p[1], p[2]);
          if (v) return `${n3(Math.hypot(v[0], v[1], v[2]) * res.r.speed)} m/s`;
        }
        const v = paint ? drawn.at(p) : null;
        return v === null ? null : pascal(v);
      },
    });
  }, [res, drawn, stale, paint, lines, move, cut, cutAt, f, top, tags]);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (res) result.current?.scrollIntoView({ block: "start" });
  }, [res]);

  const of = (r: Role) => all.filter((o) => row(o).role === r);
  const cmd: ChannelRunCmd = {
    k: "run",
    fluid: kind === "oil" ? { kind, vg, t: temp } : { kind, t: temp },
    inlets: of("in").map((o) => ({ at: { by: "n", n: o.id }, flow: row(o).flow / 60_000 })),
    outlets: of("out").map((o) => ({ at: { by: "n", n: o.id }, ...(row(o).bar ? { p: row(o).bar * 1e5 } : {}) })),
    ...(limit > 0 ? { limit: limit * 1e5 } : {}),
    quality,
    picture: false,
  };
  const ready = body?.sig === sig;
  const missing = !ready ? null : !all.length ? tr("Díl nemá otvor v rovné ploše, kterým by tekutina mohla téct.") : all.length < 2 ? tr("Díl má jediný otvor – tekutina potřebuje vstup i výstup.") : !cmd.inlets.length ? tr("Vyberte vstup.") : !cmd.outlets.length ? tr("Vyberte výstup.") : cmd.inlets.some((q) => !(q.flow! > 0)) ? tr("Zadejte průtok u každého vstupu.") : null;
  const start = async () => {
    if (!body) return;
    const c = new AbortController();
    stop.current = c;
    began.current = Date.now();
    setPart(0);
    setErr(null);
    setSent(false);
    try {
      const fl = mediumFor(cmd);
      const q = channelReq(cmd, fl, body.c, phone ? PHONE : DESK);
      const r = await runChannel(q, { signal: c.signal, progress: (p) => !c.signal.aborted && setPart(p) });
      if (r.why) setErr(bare(channelWhy(r)));
      else {
        setAt(0.5);
        setRes({ sig, r, cmd, f: fl, body: body.c, ports: q.ports });
      }
    } catch (e) {
      if (isCancelled(e)) return; // zrušil uživatel
      if (e instanceof TunnelInput) return setErr(bare(e.message)); // zadání, které spočítat nejde – věta pro uživatele
      reportGuiError("model.channel", e);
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
  const v = res ? judge(res.r, res.cmd, res.f) : null;
  const num = (l: string, val: number, on: (x: number) => void, suffix: string, min?: number) => <Num label={l} suffix={suffix} length={false} value={val} onChange={on} {...(min === undefined ? {} : { min })} />;
  const tick = (x: number) => x.toLocaleString(cadLocale(), { maximumSignificantDigits: 3 });
  const scale = (a: string, b: string, mark: Record<string, string>) => (
    <div aria-hidden {...mark} className="mb-1 mt-0.5">
      <div className="flex h-3 overflow-hidden rounded">{BANDS.map((q, i) => <span key={i} className="flex-1" style={{ background: `rgb(${q.join(" ")})` }} />)}</div>
      <div className="flex justify-between text-[10.5px] tabular-nums text-[#5b6776]"><span>{a}</span><span>{b}</span></div>
    </div>
  );
  return (
    <FloatPanel winId="channel" title={tr("Proudění v dílu")} tab={tr("Proudění")} icon="channel" tone="tool" onClose={onClose} width={width}>
      <div data-channel-panel data-channel-state={busy ? "busy" : err ? "error" : stale ? "stale" : res ? "done" : ready ? "empty" : "reading"} data-channel-dp={res?.r.loss} data-channel-err={res?.r.err} data-channel-ms={res?.r.ms} data-channel-streams={drawn?.streams.length} data-channel-moving={moving && !!res && !stale ? "1" : undefined} className={phone ? "max-h-[40vh] overflow-y-auto pr-1" : "max-h-[64vh] overflow-y-auto pr-1"}>
        <fieldset disabled={busy} className="disabled:opacity-60">
          <Segmented size="sm" value={kind} options={[{ v: "water", l: tr("Voda") }, { v: "oil", l: tr("Olej") }, { v: "air", l: tr("Vzduch") }]} onChange={(k) => { setKind(k); setTemp(k === "oil" ? 40 : 20); }} />
          <div className="mt-1 grid grid-cols-2 gap-x-2">
            {num(tr("Teplota"), temp, setTemp, "°C")}
            {kind === "oil" ? num(tr("Viskozitní třída (ISO VG)"), vg, setVg, "", 2) : num(tr("Dovolená ztráta (0 = nezadáno)"), limit, setLimit, "bar", 0)}
            {kind === "oil" && num(tr("Dovolená ztráta (0 = nezadáno)"), limit, setLimit, "bar", 0)}
          </div>
          <p className="mb-1 mt-1 text-[12px] font-medium">{tr("Otvory dílu")}</p>
          {!ready && !err && <p className="text-[12px] text-[#5b6776]">{tr("Hledám otvory…")}</p>}
          <ul className="space-y-1">
            {all.map((o) => {
              const q = row(o);
              const on = faces.length > 0 && faces.some((i) => i === o.face || o.inner.includes(i));
              return (
                <li key={o.id} data-opening={o.id} data-role={q.role} className={`rounded border px-1.5 py-1 ${on ? "border-brand" : "border-[#dfe5ec]"}`}>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => onSelect(o.inner.length ? o.inner : [o.face])} title={tr("Ukázat otvor v modelu")} className="flex min-h-8 min-w-0 flex-1 items-center gap-1.5 text-left text-[12px]">
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: COLOR[q.role] }}>{o.id}</span>
                      <span className="truncate">{openingText(o)}</span>
                    </button>
                    <div className="w-[196px] shrink-0"><Segmented size="sm" value={q.role} options={[{ v: "in", l: tr("Vstup") }, { v: "out", l: tr("Výstup") }, { v: "plug", l: tr("Zátka") }]} onChange={(r) => set(o, { role: r })} /></div>
                  </div>
                  {q.role === "in" && num(tr("Průtok"), q.flow, (x) => set(o, { flow: x }), "l/min", 0)}
                  {q.role === "out" && num(tr("Přetlak na výstupu"), q.bar, (x) => set(o, { bar: x }), "bar")}
                </li>
              );
            })}
          </ul>
          <p className="mb-1 mt-1.5 text-[12px] font-medium">{tr("Jemnost výpočtu")}</p>
          <Segmented size="sm" value={quality} options={[{ v: "quick", l: tr("Rychlý") }, { v: "normal", l: tr("Běžný") }, { v: "fine", l: tr("Jemný") }]} onChange={(q) => setQuality(q)} />
          <p className="mt-1 text-[11px] leading-snug text-[#5b6776]">{tr("Krátký kanál: rychlý desítky sekund, běžný asi minutu. Dlouhý nebo členitý trvá déle, nejvýš {0} min. Počítá se vedle, s modelem můžete dál pracovat.", Math.round((phone ? PHONE : DESK).seconds[quality] / 60))}</p>
        </fieldset>
        {missing && <p className="mt-2 text-[12px] text-[#8a5300]">{missing}</p>}
        {busy ? (
          <div className="mt-2" data-channel-progress={part}>
            <div role="progressbar" aria-valuenow={Math.round(part * 100)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded bg-[#e3e8ee]"><div className="h-full bg-brand" style={{ width: `${Math.max(2, part * 100)}%` }} /></div>
            <p className="mt-1 text-[12px] text-[#5b6776]">{tr("Počítám proudění: {0} %", Math.round(part * 100))}{left !== null ? `, ${tr("zbývá nejvýš {0} s", Math.ceil(left / 5) * 5)}` : ""}</p>
            <Btn onClick={() => stop.current?.abort()} className="mt-1 w-full">{tr("Zrušit výpočet")}</Btn>
          </div>
        ) : (
          <Btn primary disabled={!ready || !!missing} onClick={() => void start()} className="mt-2 w-full">{tr("Spočítat proudění")}</Btn>
        )}
        {err && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{err}</p>}
        {stale && !busy && <p data-vystraha="pozor" className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[12px]">{tr("Díl se od výpočtu změnil – spočítejte znovu.")}</p>}
        {res && v && drawn && !stale && !busy && (
          <div ref={result} data-channel-result className="mt-2 border-t border-[#edf1f5] pt-0.5">
            <VerdictBox v={v} mark={{ "data-channel-verdict": "" }} />
            <ProofOf kind="channel" kv={channelKv(res.r, res.ports, res.f, v)} />
            <table className="mt-1.5 w-full text-[12px]">
              <tbody>
                {channelRows(res.r, res.ports).map(([a, b]) => (
                  <tr key={a} className="border-b border-[#edf1f5]"><td className="py-1 pr-2 text-[#5b6776]">{a}</td><td className="py-1 text-right tabular-nums">{b}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="mt-1.5">
              <Toggle label={tr("Tlak na stěnách")} checked={paint} onChange={setPaint} />
              {paint && scale(pascal(drawn.lo), pascal(drawn.hi), { "data-channel-pressure": "" })}
              <Toggle label={tr("Proudnice")} checked={lines} onChange={setLines} />
              {lines && !calm() && <Toggle label={tr("Pohyb po proudnicích")} checked={move} onChange={setMove} />}
              {lines && calm() && <p className="text-[11px] text-[#5b6776]">{tr("Pohyb je vypnutý, protože máte v systému omezené animace.")}</p>}
              {lines && move && !calm() && !moving && <p className="text-[11px] text-[#5b6776]">{tr("Pohyb se zastavil – zařízení ho nestíhá kreslit.")}</p>}
              <p className="mb-1 mt-1 text-[12px] font-medium">{tr("Řez rychlostí")}</p>
              <Segmented size="sm" value={cut} options={[{ v: "none", l: tr("Žádný") }, { v: "front", l: tr("Kolmo na X") }, { v: "side", l: tr("na Y") }, { v: "top", l: tr("na Z") }]} onChange={(q) => { setCut(q); setAt(0.5); }} />
              {range && <input type="range" min={0.02} max={0.98} step={0.01} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label={tr("Poloha řezu")} className="mt-1 h-8 w-full accent-brand" />}
              {(lines || cut !== "none") && scale("0", `${tick(res.r.vMax)} m/s`, { "data-channel-speed": "" })}
              <p className="text-[11px] text-[#5b6776]">{phone ? tr("Klepněte na díl nebo na řez – ukáže se hodnota v místě.") : tr("Najeďte myší na díl nebo na řez – ukáže se hodnota v místě.")}</p>
            </div>
            <ul className="mt-1.5 space-y-0.5 text-[11.5px] leading-snug text-[#26303b]">
              {channelNotes(res.r, res.cmd, res.f, res.body.openings, res.ports).map((t, i) => <li key={i}>{t}</li>)}
              <li>{channelLimits()}</li>
            </ul>
            <Btn className="mt-2 w-full" disabled={sent} title={tr("Příkaz se spočítá znovu a výsledek se zapíše do protokolu.")} onClick={() => (setSent(true), void say(channelLine(res.cmd)))}>{sent ? tr("Zapsáno do protokolu") : tr("Zapsat do protokolu")}</Btn>
          </div>
        )}
        <CalcTasks kind="channel" doc={doc} done={stale ? null : res} kv={res && v ? channelKv(res.r, res.ports, res.f, v) : ""} store={store} />
      </div>
    </FloatPanel>
  );
}
function bare(t: string): string {
  return t.replace(/^[^:]+: /, "");
}
