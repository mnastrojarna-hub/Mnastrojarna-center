"use client";
/**
 * Panel Teplo v dílu (vlna 28, SI28-03): teploty, výkon, tok a proudění na vybraných plochách, jádro spočítá teplotu ustálenou nebo
 * v čase a na přání roztažení a napětí (`cad.heat`, w28teplo/); model se obarví. Stejný výpočet jako textový příkaz `teplo`.
 */
import { useEffect, useRef, useState } from "react";
import { cad } from "@/cad/client";
import { geometrySig } from "@/cad/engine/result-key";
import { cadLocale, tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { mechOf, type Mech } from "@/cad/w28pevnost/material";
import { BANDS, linearColors, probeOf, showScale, strengthMesh } from "@/cad/w28pevnost/picture";
import type { HeatOut } from "@/cad/w28teplo/job";
import { thermOf, type HeatGiven, type Therm } from "@/cad/w28teplo/material";
import { heatLine, type HeatBound, type HeatCmd } from "@/cad/w28teplo/parse";
import { HeatInput, heatReq, START, type Prepared } from "@/cad/w28teplo/request";
import { heatChart, heatKv, heatLines, heatWhy, judge, noMechText, noThermText } from "@/cad/w28teplo/text";
import type { CompareView } from "./compare-dialog";
import { CalcTasks, type CalcStore } from "./calc-tasks";
import { reportGuiError } from "./gui-error-report";
import { Num } from "./props";
import { ProofOf, VerdictBox } from "./sim-verdict";
import { Btn, Field, FloatPanel, Segmented, selectCls, Toggle } from "./ui";

type Kind = "temp" | "power" | "flux" | "conv" | "rest" | "source" | "fixed" | "slide";
/** `rest` = proudění na ostatních plochách, `source` = teplo v celém dílu */
type Row = { kind: Kind; faces: number[]; a: number; t: number };
const ON_FACE: readonly Kind[] = ["temp", "power", "flux", "conv", "fixed", "slide"];
const label = (k: Kind): string =>
  ({ temp: tr("Daná teplota"), power: tr("Výkon"), flux: tr("Tepelný tok"), conv: tr("Proudění"), rest: tr("Proudění na ostatní plochy"), source: tr("Zdroj v celém dílu"), fixed: tr("Vetknutí"), slide: tr("Posuvná podpora") })[k];
const START_A: Record<Kind, number> = { temp: 100, power: 100, flux: 5000, conv: 10, rest: 10, source: 50, fixed: 0, slide: 0 };
type Stress = "none" | "free" | "held";
type Unit = "s" | "min" | "h";
const SEC: Record<Unit, number> = { s: 1, min: 60, h: 3600 };
type Done = { sig: string; r: HeatOut; cmd: HeatCmd; p: Prepared; th: Therm; mech: Mech | null };

export function HeatPanel({ doc, store, faces, run: say, onSelect, onView, onClose }: { doc: CadDoc; store: CalcStore; faces: number[]; run: (line: string) => unknown; onSelect: (faces: number[]) => void; onView: (v: CompareView | null) => void; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [inTime, setInTime] = useState(false);
  const [time, setTime] = useState(10);
  const [unit, setUnit] = useState<Unit>("min");
  const [start, setStart] = useState(START);
  const [limit, setLimit] = useState(0);
  const [stress, setStress] = useState<Stress>("none");
  const [given, setGiven] = useState<HeatGiven>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<Done | null>(null);
  const [show, setShow] = useState(true);
  const [what, setWhat] = useState<"temp" | "stress">("temp");
  const [sent, setSent] = useState(false);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 350 : Math.min(350, window.innerWidth - 16)));
  const sig = geometrySig(doc);
  const base = thermOf(doc);
  const th = thermOf(doc, given);
  const name = doc.materialName ?? doc.material ?? "?";
  const stale = !!res && res.sig !== sig;
  const view = useRef(onView);
  view.current = onView;
  const onStress = what === "stress" && !!res?.r.stress;
  const map = res?.r.map && (onStress ? { ...res.r.map, vm: res.r.stress! } : res.r.map);
  const lo = onStress ? 0 : (res?.r.min.v ?? 0);
  const hi = onStress ? (res?.r.stat?.vm.v ?? 0) : (res?.r.max.v ?? 0);
  useEffect(() => {
    if (!map || stale || !show) return view.current(null);
    const { mesh, colors } = strengthMesh(map, showScale(map), lo);
    const at = probeOf(map, mesh);
    view.current({
      mesh,
      colors: linearColors(colors),
      ghosts: [],
      probe: (p) => {
        const v = at(p);
        return v === null ? null : onStress ? `${v.toLocaleString(cadLocale(), { maximumSignificantDigits: 3 })} MPa` : `${v.toLocaleString(cadLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} °C`;
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mapa i stupnice plynou z výsledku a volby
  }, [res, stale, show, onStress]);
  useEffect(() => () => view.current(null), []);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (res && !busy) result.current?.scrollIntoView({ block: "start" });
  }, [res, busy]);

  const add = (kind: Kind) => {
    setShow(false);
    setRows((q) => [...q.filter((r) => ON_FACE.includes(kind) || r.kind !== kind), { kind, faces: ON_FACE.includes(kind) ? faces : [], a: START_A[kind], t: 20 }]);
  };
  const patch = (i: number, p: Partial<Row>) => setRows((q) => q.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const rule = (r: Row) => r.faces.map(String);
  const bounds = rows.flatMap((r): HeatBound[] =>
    r.kind === "temp" ? [{ kind: "temp", rule: rule(r), t: r.a }] : r.kind === "power" ? [{ kind: "power", rule: rule(r), p: r.a }] : r.kind === "flux" ? [{ kind: "flux", rule: rule(r), q: r.a }] : r.kind === "conv" ? [{ kind: "conv", rule: rule(r), h: r.a, t: r.t }] : r.kind === "rest" ? [{ kind: "conv", rule: ["ostatní"], h: r.a, t: r.t }] : [],
  );
  const source = rows.find((r) => r.kind === "source")?.a;
  const held = rows.filter((r) => r.kind === "fixed" || r.kind === "slide");
  const cmd: HeatCmd = {
    bounds,
    ...(source ? { source } : {}),
    ...(inTime ? { time: time * SEC[unit] } : {}),
    ...(inTime || stress !== "none" ? { start } : {}),
    ...(limit ? { limit } : {}),
    given,
    picture: false,
    chart: false,
    ...(stress === "free" ? { stress: { free: true } } : stress === "held" ? { stress: { free: false, text: "", cmd: { fixed: rows.filter((r) => r.kind === "fixed").map(rule), slide: rows.filter((r) => r.kind === "slide").map(rule), force: [], pressure: [], moment: [], load: "pulsating", surface: "machined", given: {}, picture: false } } } : {}),
  };
  const bare = (t: string) => t.replace(/^[^:]+: /, "");
  const missing = !th
    ? bare(noThermText(name)).replace(/lambda= \(W\/mK\)/, "λ").replace(/c= \(J\/kgK\)/, "c")
    : !bounds.length && !source
      ? tr("Přidejte, co díl ohřívá nebo chladí.")
      : !inTime && !bounds.some((b) => b.kind === "temp" || b.kind === "conv")
        ? tr("Teplo nemá kudy odejít – přidejte proudění nebo danou teplotu, nebo počítejte v čase.")
        : inTime && !(time > 0)
          ? tr("Zadejte čas.")
          : stress === "held" && !held.length
            ? tr("Přidejte podporu – čím je díl držený.")
            : null;
  const run = async () => {
    if (!th) return;
    setBusy(true);
    setErr(null);
    setSent(false);
    try {
      const mech = cmd.stress ? mechOf(doc) : null;
      if (cmd.stress && !mech) return setErr(bare(noMechText(name)));
      const t = await cad.topology(doc);
      let p: Prepared;
      try {
        p = heatReq(cmd, th, mech, t?.faces.length ?? 0, (r) => r.map(Number));
      } catch (e) {
        if (!(e instanceof HeatInput)) throw e;
        return setErr(bare(e.message)); // zadání, které si odporuje (plocha dvakrát) – věta pro uživatele
      }
      const r = await cad.heat(doc, p.req);
      if (r.why) setErr(bare(heatWhy(r.why)));
      else {
        setRes({ sig, r, cmd, p, th, mech });
        onSelect([]);
        setShow(true);
        if (!r.stress) setWhat("temp");
      }
    } catch (e) {
      reportGuiError("model.heat", e);
      setErr(tr("Výpočet se nepovedl. Zkuste ho spustit znovu."));
    } finally {
      setBusy(false);
    }
  };
  const v = res ? judge(res.r, res.cmd, res.th, res.mech) : null;
  const chart = res ? heatChart(res.r, res.cmd, { width: 340, height: 220 }) : null;
  const num = (l: string, val: number, on: (x: number) => void, suffix: string, o: { step?: number; min?: number; hint?: string } = {}) => <Num label={l} suffix={suffix} length={false} value={val} onChange={on} {...o} />;
  const tick = (x: number) => x.toLocaleString(cadLocale(), { maximumFractionDigits: hi - lo < 5 ? 2 : hi - lo < 50 ? 1 : 0 });
  const list = (kinds: readonly Kind[]) => (
    <ul className="mt-2 space-y-1.5">
      {rows.map((r, i) =>
        !kinds.includes(r.kind) ? null : (
          <li key={i} data-heat-row={r.kind} className="rounded border border-[#dde3ea] px-2 py-1.5">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <button type="button" className="min-h-8 text-left font-medium" title={tr("Ukázat v modelu")} onClick={() => { setShow(false); onSelect(r.faces); }}>
                {label(r.kind)} {r.faces.map((f) => `F${f + 1}`).join(", ")}
              </button>
              <button type="button" aria-label={tr("Odebrat")} className="min-h-8 min-w-8 text-[15px] text-[#6b7785] hover:text-brand" onClick={() => setRows((q) => q.filter((_, k) => k !== i))}>×</button>
            </div>
            {r.kind === "temp" && num(tr("Teplota"), r.a, (a) => patch(i, { a }), "°C")}
            {r.kind === "power" && num(tr("Výkon do dílu (záporný odvádí)"), r.a, (a) => patch(i, { a }), "W")}
            {r.kind === "source" && num(tr("Výkon vznikající v dílu"), r.a, (a) => patch(i, { a }), "W")}
            {r.kind === "flux" && num(tr("Tok do dílu (záporný odvádí)"), r.a, (a) => patch(i, { a }), "W/m²", { step: 100 })}
            {(r.kind === "conv" || r.kind === "rest") && (
              <>
                <div className="grid grid-cols-2 gap-x-2">
                  {num(tr("Součinitel přestupu"), r.a, (a) => a > 0 && patch(i, { a }), "W/m²K", { min: 0 })}
                  {num(tr("Teplota okolí"), r.t, (t) => patch(i, { t }), "°C")}
                </div>
                <p className="text-[11px] leading-snug text-[#5b6776]">{tr("Klidný vzduch 5–10, ventilátor 20–100, proudící voda 500–5000 W/m²K.")}</p>
              </>
            )}
          </li>
        ),
      )}
    </ul>
  );
  const btn = (k: Kind, full = false) => (
    <Btn key={k} disabled={ON_FACE.includes(k) && !faces.length} title={ON_FACE.includes(k) && !faces.length ? tr("nejdřív vyberte plochu") : undefined} onClick={() => add(k)} className={`!px-2 !py-1 text-[12px] ${full ? "col-span-2" : ""}`}>
      + {label(k)}
    </Btn>
  );
  return (
    <FloatPanel winId="heat" title={tr("Teplo v dílu")} tab={tr("Teplo")} icon="heat" tone="tool" onClose={onClose} width={width}>
      <div data-heat-panel data-heat-state={busy ? "busy" : err ? "error" : stale ? "stale" : res ? "done" : "empty"} data-heat-max={res?.r.max.v} data-heat-min={res?.r.min.v} data-heat-vm={res?.r.stat?.vm.v} className={phone ? "max-h-[40vh] overflow-y-auto pr-1" : "max-h-[64vh] overflow-y-auto pr-1"}>
        <p className="text-[12px] text-[#5b6776]">{faces.length ? tr("Vybrané plochy: {0}", faces.map((f) => `F${f + 1}`).join(", ")) : tr("Vyberte v modelu plochu a zvolte, co na ni působí.")}</p>
        <div className="mt-1 grid grid-cols-2 gap-1">
          {(["temp", "power", "flux", "conv"] as const).map((k) => btn(k))}
          {btn("rest", true)}
          {btn("source", true)}
        </div>
        {list(["temp", "power", "flux", "conv", "rest", "source"])}
        <div className="mt-2 border-t border-[#edf1f5] pt-1.5">
          <Segmented size="sm" value={inTime ? "time" : "steady"} options={[{ v: "steady", l: tr("Ustálený stav") }, { v: "time", l: tr("Průběh v čase") }]} onChange={(x) => setInTime(x === "time")} />
          <div className="grid grid-cols-2 gap-x-2">
            {inTime && num(tr("Čas"), time, setTime, unit, { min: 0 })}
            {inTime && (
              <Field label={tr("Jednotka času")}>
                <select className={selectCls} value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
                  <option value="s">{tr("sekundy")}</option>
                  <option value="min">{tr("minuty")}</option>
                  <option value="h">{tr("hodiny")}</option>
                </select>
              </Field>
            )}
            {(inTime || stress !== "none") && num(tr("Výchozí teplota dílu"), start, setStart, "°C")}
            {num(tr("Dovolená teplota (0 = nezadáno)"), limit, setLimit, "°C", { step: 10 })}
          </div>
        </div>
        <div className="mt-2 border-t border-[#edf1f5] pt-1.5">
          <p className="mb-1 text-[12px] font-medium">{tr("Roztažení a tepelné napětí")}</p>
          <Segmented size="sm" value={stress} options={[{ v: "none", l: tr("Nepočítat") }, { v: "free", l: tr("Volný díl") }, { v: "held", l: tr("Podepřený") }]} onChange={(x) => setStress(x)} />
          {stress === "held" && (
            <>
              <div className="mt-1 grid grid-cols-2 gap-1">{btn("fixed")}{btn("slide")}</div>
              {list(["fixed", "slide"])}
            </>
          )}
        </div>
        <details className="mt-2 border-t border-[#edf1f5] pt-1.5" open={!base || undefined}>
          <summary className="cursor-pointer text-[12px] font-medium">{tr("Materiál: {0}", base?.name ?? name)}</summary>
          <div className="mt-1 grid grid-cols-2 gap-x-2">
            {num(tr("Vodivost λ"), given.lambda ?? base?.lambda ?? 0, (x) => setGiven((g) => ({ ...g, lambda: x > 0 ? x : undefined })), "W/mK", { min: 0 })}
            {num(tr("Měrné teplo c"), given.c ?? base?.c ?? 0, (x) => setGiven((g) => ({ ...g, c: x > 0 ? x : undefined })), "J/kgK", { min: 0, step: 10 })}
          </div>
        </details>
        {missing && <p className="mt-2 text-[12px] text-[#8a5300]">{missing}</p>}
        <Btn primary disabled={!!missing || busy} onClick={() => void run()} className="mt-2 w-full">{busy ? tr("Počítám…") : tr("Spočítat teplo")}</Btn>
        {err && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{err}</p>}
        {stale && <p data-vystraha="pozor" className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[12px]">{tr("Díl se od výpočtu změnil – spočítejte znovu.")}</p>}
        {res && v && !stale && !busy && (
          <div ref={result} data-heat-result className="mt-2 border-t border-[#edf1f5] pt-0.5">
            <VerdictBox v={v} mark={{ "data-heat-verdict": "" }} />
            <ProofOf kind="heat" kv={heatKv(res.r, res.cmd, res.th, v)} />
            <Toggle label={tr("Barevná mapa v modelu")} checked={show} onChange={setShow} />
            {show && (
              <div className="mb-1">
                {res.r.stress && <Segmented size="sm" value={what} options={[{ v: "temp", l: tr("Teplota") }, { v: "stress", l: tr("Napětí") }]} onChange={(x) => setWhat(x)} />}
                <div aria-hidden data-heat-legend className="mt-1">
                  <div className="flex h-3 overflow-hidden rounded">{BANDS.map((c, i) => <span key={i} className="flex-1" style={{ background: `rgb(${c.join(" ")})` }} />)}</div>
                  <div className="flex justify-between text-[10.5px] tabular-nums text-[#5b6776]">
                    <span>{tick(lo)}</span>
                    <span>{tick((lo + hi) / 2)}</span>
                    <span>{tick(hi)} {onStress ? "MPa" : "°C"}</span>
                  </div>
                </div>
                <p className="text-[11px] text-[#5b6776]">{phone ? tr("Klepněte na díl – ukáže se hodnota v místě. Plochy vybírejte s vypnutou mapou.") : tr("Najeďte myší na díl – ukáže se hodnota v místě.")}</p>
              </div>
            )}
            {chart && <div data-heat-chart className="my-1.5 overflow-hidden rounded border border-[#dde3ea] [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: chart }} />}
            <ul className="space-y-0.5 text-[11.5px] leading-snug text-[#26303b]">
              {heatLines(res.r, res.cmd, res.th, v, res.p, doc.name).slice(1).map((t, i) => <li key={i}>{t.replace(/^ℹ /, "").replace(/lambda=/, "λ").replace(/\bc=/, "c").trim()}</li>)}
            </ul>
            <Btn className="mt-2 w-full" disabled={sent} onClick={() => (setSent(true), void say(heatLine({ ...res.cmd, chart: !!res.cmd.time })))}>{sent ? tr("Zapsáno do protokolu") : tr("Zapsat do protokolu")}</Btn>
          </div>
        )}
        <CalcTasks kind="heat" doc={doc} done={stale ? null : res} kv={res && v ? heatKv(res.r, res.cmd, res.th, v) : ""} store={store} />
      </div>
    </FloatPanel>
  );
}
