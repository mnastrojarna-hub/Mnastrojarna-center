"use client";
/**
 * Panel Pevnost (vlna 28, MO28-08): podpory a zatížení se zadají na vybrané plochy, jádro spočítá napětí, posunutí a kmity
 * (`cad.strength`, w28pevnost/) a model se obarví podle napětí. Stejný výpočet jako textový příkaz `pevnost`.
 */
import { useEffect, useRef, useState } from "react";
import { cad } from "@/cad/client";
import { geometrySig } from "@/cad/engine/result-key";
import { cadLocale, tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import type { StrengthOut } from "@/cad/w28pevnost/job";
import { mechOf, type MechGiven } from "@/cad/w28pevnost/material";
import type { V3 } from "@/cad/w28pevnost/mesh";
import { freeSpin, hasLoads, type StrengthCmd } from "@/cad/w28pevnost/parse";
import { BANDS, linearColors, probeOf, showScale, strengthMesh } from "@/cad/w28pevnost/picture";
import { strengthReq } from "@/cad/w28pevnost/request";
import { noMechText, strengthKv, strengthLines, unsettled, verdictOf, whyText } from "@/cad/w28pevnost/text";
import type { CompareView } from "./compare-dialog";
import { ProofOf } from "./sim-verdict";
import { CalcTasks, type CalcStore } from "./calc-tasks";
import { reportGuiError } from "./gui-error-report";
import { Num } from "./props";
import { Btn, FloatPanel, Toggle } from "./ui";

type Kind = "fixed" | "slide" | "force" | "pressure" | "moment" | "spin" | "blades" | "gravity" | "heat";
type Row = { kind: Kind; faces: number[]; v: V3; axis: 0 | 1 | 2; /** jen část plochy v mm */ part?: { axis: 0 | 1 | 2; a: number; b: number } };
/** druhy, které patří k plochám */
const ON_FACE: readonly Kind[] = ["fixed", "slide", "force", "pressure", "moment", "blades"];
const kindLabel = (k: Kind): string =>
  ({ fixed: tr("Vetknutí"), slide: tr("Posuvná podpora"), force: tr("Síla"), pressure: tr("Tlak"), moment: tr("Moment"), spin: tr("Otáčky"), blades: tr("Tah lopatek"), gravity: tr("Vlastní tíha"), heat: tr("Ohřátí") })[k];
const start = (k: Kind): V3 => (k === "force" ? [0, 0, -1000] : k === "pressure" ? [1, 0, 0] : k === "moment" ? [0, 0, 10] : k === "spin" ? [3000, 0, 0] : k === "blades" ? [12, 0.1, 100] : k === "heat" ? [50, 0, 0] : [0, 0, 0]);
const AX = ["X", "Y", "Z"] as const;

function cmdOf(rows: readonly Row[], modes: boolean, cycles: number, reversed: boolean, given: MechGiven): StrengthCmd {
  const c: StrengthCmd = { fixed: [], slide: [], force: [], pressure: [], moment: [], load: reversed ? "reversed" : "pulsating", surface: "machined", given, picture: false, ...(modes ? { modes: 6 } : {}), ...(cycles ? { cycles } : {}) };
  for (const r of rows) {
    const rule = [...r.faces.map(String), ...(r.part && r.part.a !== r.part.b ? ["část", "xyz"[r.part.axis], String(r.part.a), String(r.part.b)] : [])];
    if (r.kind === "fixed") c.fixed.push(rule);
    else if (r.kind === "slide") c.slide.push(rule);
    else if (r.kind === "force") c.force.push({ rule, f: r.v });
    else if (r.kind === "pressure") c.pressure.push({ rule, p: r.v[0] });
    else if (r.kind === "moment") c.moment.push({ rule, m: r.v });
    else if (r.kind === "spin") c.spin = { rpm: r.v[0], d: [0, 1, 2].map((k) => (k === r.axis ? 1 : 0)) as V3, p: [0, 0, 0] };
    else if (r.kind === "blades") (c.blades ??= []).push({ rule, count: Math.round(r.v[0]), kg: r.v[1], r: r.v[2] });
    else if (r.kind === "gravity") c.accel = [0, 1, 2].map((k) => (k === r.axis ? -9.81 : 0)) as V3;
    else c.dT = r.v[0];
  }
  return c;
}

export function StrengthPanel({ doc, store, faces, onSelect, onView, onClose }: { doc: CadDoc; store: CalcStore; faces: number[]; onSelect: (faces: number[]) => void; onView: (v: CompareView | null) => void; onClose: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [modes, setModes] = useState(false);
  const [cycles, setCycles] = useState(0);
  const [reversed, setReversed] = useState(false);
  const [given, setGiven] = useState<MechGiven>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<{ sig: string; r: StrengthOut; cmd: StrengthCmd } | null>(null);
  const [show, setShow] = useState(true);
  const [phone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const [width] = useState(() => (typeof window === "undefined" ? 340 : Math.min(340, window.innerWidth - 16)));
  const sig = geometrySig(doc);
  const mech = mechOf(doc, given);
  const base = mechOf(doc);
  const stale = !!res && res.sig !== sig;
  const view = useRef(onView);
  view.current = onView;
  // barevná mapa v 3D okně: jen platný výsledek a zapnuté zobrazení; zavření panelu ji sundá
  useEffect(() => {
    const m = res && !stale && show ? res.r.map : undefined;
    if (!m) return view.current(null);
    const { mesh, colors } = strengthMesh(m, showScale(m));
    const at = res?.r.stat ? probeOf(m, mesh) : null;
    view.current({
      mesh,
      colors: linearColors(colors),
      ghosts: [],
      ...(at ? { probe: (p: readonly number[]) => { const v = at(p); return v === null ? null : `${v.toLocaleString(cadLocale(), { maximumSignificantDigits: 3 })} MPa`; } } : {}),
    });
  }, [res, stale, show]);
  useEffect(() => () => view.current(null), []);
  // výsledek je pod zadáním – po výpočtu se k němu okno posune (na mobilu by zůstal schovaný)
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (res && !busy) result.current?.scrollIntoView({ block: "start" });
  }, [res, busy]);

  const add = (kind: Kind) => {
    setShow(false);
    setRows((q) => [...q.filter((r) => ON_FACE.includes(kind) || r.kind !== kind), { kind, faces: ON_FACE.includes(kind) ? faces : [], v: start(kind), axis: 2 }]);
  };
  const patch = (i: number, p: Partial<Row>) => setRows((q) => q.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const cmd = cmdOf(rows, modes, cycles, reversed, given);
  const missing = !mech ? noMechText(doc.materialName ?? doc.material ?? "?") : cmd.blades?.length && !cmd.spin ? tr("Lopatky táhnou jen za otáčení – přidejte Otáčky.") : !hasLoads(cmd) && !modes ? tr("Přidejte zatížení.") : hasLoads(cmd) && !freeSpin(cmd) && !cmd.fixed.length && !cmd.slide.length ? tr("Přidejte podporu – čím je díl držený.") : null;
  const run = async () => {
    if (!mech) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await cad.strength(doc, strengthReq(cmd, mech, (rule) => rule.map(Number)));
      if (r.why) setErr(whyText(r.why, r.bad).replace(/^[^:]+: /, "")); // přehled zadání zůstává, uživatel ho doplní
      else {
        setRes({ sig, r, cmd });
        onSelect([]); // červeně podbarvený výběr by v mapě vypadal jako největší napětí
        setShow(true);
      }
    } catch (e) {
      reportGuiError("model.strength", e);
      setErr(tr("Výpočet se nepovedl. Zkuste ho spustit znovu."));
    } finally {
      setBusy(false);
    }
  };
  const v = res && mech ? verdictOf(res.r, mech, res.cmd) : null;
  const max = res?.r.stat?.vm.v ?? 0;
  const danger = v?.safety !== undefined && v.safety < 1;
  const comps = (i: number, r: Row, unit: string) => (
    <div className="grid grid-cols-3 gap-1">
      {AX.map((a, k) => (
        <Num key={a} label={a} suffix={unit} length={false} value={r.v[k]} onChange={(x) => patch(i, { v: r.v.map((o, q) => (q === k ? x : o)) as V3 })} />
      ))}
    </div>
  );
  const axis = (i: number, r: Row) => (
    <select aria-label={tr("Osa")} value={r.axis} onChange={(e) => patch(i, { axis: Number(e.target.value) as Row["axis"] })} className="min-h-8 w-full rounded border border-[#cfd6de] bg-white px-2 text-[12px]">
      {AX.map((a, k) => (
        <option key={a} value={k}>{r.kind === "gravity" ? tr("směr −{0}", a) : tr("osa {0}", a)}</option>
      ))}
    </select>
  );
  return (
    <FloatPanel winId="strength" title={tr("Pevnost")} icon="strength" tone="tool" onClose={onClose} width={width}>
      <div data-strength-panel data-strength-state={busy ? "busy" : err ? "error" : stale ? "stale" : res ? "done" : "empty"} data-strength-max={res?.r.stat ? max : undefined} data-strength-safety={v?.safety} className={phone ? "max-h-[38vh] overflow-y-auto pr-1" : "max-h-[62vh] overflow-y-auto pr-1"}>
        <p className="text-[12px] text-[#5b6776]">{faces.length ? tr("Vybrané plochy: {0}", faces.map((f) => `F${f + 1}`).join(", ")) : tr("Vyberte v modelu plochu a zvolte, co na ni působí.")}</p>
        <div className="mt-1 grid grid-cols-2 gap-1">
          {(["fixed", "slide", "force", "pressure", "moment", "spin", "blades", "gravity", "heat"] as const).map((k) => (
            <Btn key={k} disabled={ON_FACE.includes(k) && !faces.length} title={ON_FACE.includes(k) && !faces.length ? tr("nejdřív vyberte plochu") : undefined} onClick={() => add(k)} className="!px-2 !py-1 text-[12px]">
              + {kindLabel(k)}
            </Btn>
          ))}
        </div>
        <ul className="mt-2 space-y-1.5">
          {rows.map((r, i) => (
            <li key={i} data-strength-row={r.kind} className="rounded border border-[#dde3ea] px-2 py-1.5">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <button type="button" className="min-h-8 text-left font-medium" title={tr("Ukázat v modelu")} onClick={() => { setShow(false); onSelect(r.faces); }}>
                  {kindLabel(r.kind)} {r.faces.map((f) => `F${f + 1}`).join(", ")}
                </button>
                <button type="button" aria-label={tr("Odebrat")} className="min-h-8 min-w-8 text-[15px] text-[#6b7785] hover:text-brand" onClick={() => setRows((q) => q.filter((_, k) => k !== i))}>×</button>
              </div>
              {r.kind === "force" && comps(i, r, "N")}
              {r.kind === "moment" && comps(i, r, tr("N·m"))}
              {r.kind === "pressure" && <Num label={tr("Tlak na plochu")} suffix="MPa" step={0.1} value={r.v[0]} onChange={(x) => patch(i, { v: [x, 0, 0] })} />}
              {r.kind === "heat" && <Num label={tr("O kolik se ohřeje")} suffix="°C" value={r.v[0]} onChange={(x) => patch(i, { v: [x, 0, 0] })} />}
              {r.kind === "spin" && <Num label={tr("Otáčky (osa prochází počátkem)")} suffix="1/min" min={0} step={100} value={r.v[0]} onChange={(x) => patch(i, { v: [x, 0, 0] })} />}
              {r.kind === "blades" && (
                <>
                  <Num label={tr("Počet lopatek")} suffix={tr("ks")} min={2} step={1} value={r.v[0]} onChange={(x) => patch(i, { v: [x, r.v[1], r.v[2]] })} />
                  <Num label={tr("Hmotnost jedné lopatky")} suffix="kg" min={0} step={0.01} value={r.v[1]} onChange={(x) => patch(i, { v: [r.v[0], x, r.v[2]] })} />
                  <Num label={tr("Poloměr těžiště od osy")} suffix="mm" min={0} step={1} value={r.v[2]} onChange={(x) => patch(i, { v: [r.v[0], r.v[1], x] })} />
                </>
              )}
              {(r.kind === "spin" || r.kind === "gravity") && axis(i, r)}
              {ON_FACE.includes(r.kind) && r.kind !== "blades" && (
                <>
                  <label className="mt-1 flex min-h-8 items-center gap-2 text-[12px]">
                    <input type="checkbox" data-strength-part checked={!!r.part} onChange={(e) => patch(i, { part: e.target.checked ? { axis: 2, a: 0, b: 50 } : undefined })} />
                    {tr("Jen část plochy")}
                  </label>
                  {r.part && (
                    <div className="grid grid-cols-3 gap-1">
                      <select aria-label={tr("Osa")} value={r.part.axis} onChange={(e) => patch(i, { part: { ...r.part!, axis: Number(e.target.value) as Row["axis"] } })} className="min-h-8 w-full self-end rounded border border-[#cfd6de] bg-white px-2 text-[12px]">
                        {AX.map((a, k) => <option key={a} value={k}>{a}</option>)}
                      </select>
                      <Num label={tr("od")} suffix="mm" value={r.part.a} onChange={(x) => patch(i, { part: { ...r.part!, a: x } })} />
                      <Num label={tr("do")} suffix="mm" value={r.part.b} onChange={(x) => patch(i, { part: { ...r.part!, b: x } })} />
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
        <details className="mt-2 border-t border-[#edf1f5] pt-1.5" open={!base?.re && !base?.brittle}>
          <summary className="cursor-pointer text-[12px] font-medium">{tr("Materiál: {0}", base?.name ?? doc.materialName ?? "?")}</summary>
          <div className="mt-1 space-y-1">
            {!base && <Num label={tr("Modul pružnosti E")} suffix="GPa" min={0} value={(given.E ?? 0) / 1000} onChange={(x) => setGiven((g) => ({ ...g, E: x > 0 ? x * 1000 : undefined }))} />}
            <Num label={tr("Mez kluzu Re")} suffix="MPa" min={0} value={given.re ?? base?.re ?? 0} onChange={(x) => setGiven((g) => ({ ...g, re: x > 0 ? x : undefined }))} />
            <Num label={tr("Pevnost Rm")} suffix="MPa" min={0} value={given.rm ?? base?.rm ?? 0} onChange={(x) => setGiven((g) => ({ ...g, rm: x > 0 ? x : undefined }))} />
          </div>
        </details>
        <details className="mt-2 border-t border-[#edf1f5] pt-1.5">
          <summary className="cursor-pointer text-[12px] font-medium">{tr("Únava a kmity")}</summary>
          <Num label={tr("Počet cyklů (0 = nepočítat)")} suffix="" min={0} step={100000} value={cycles} onChange={(x) => setCycles(Math.max(0, Math.round(x)))} />
          <Toggle label={tr("Střídavé zatížení (tah a tlak)")} checked={reversed} onChange={setReversed} />
          <Toggle label={tr("Spočítat vlastní kmity")} checked={modes} onChange={setModes} />
        </details>
        {missing && <p className="mt-2 text-[12px] text-[#8a5300]">{missing}</p>}
        <Btn primary disabled={!!missing || busy} onClick={() => void run()} className="mt-2 w-full">{busy ? tr("Počítám…") : tr("Spočítat pevnost")}</Btn>
        {err && <p role="alert" className="mt-2 rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{err}</p>}
        {stale && <p data-vystraha="pozor" className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[12px]">{tr("Díl se od výpočtu změnil – spočítejte znovu.")}</p>}
        {res && mech && !stale && !busy && (
          <div ref={result} data-strength-result className="mt-2 border-t border-[#edf1f5] pt-1.5">
            {v?.safety !== undefined && (
              <p data-strength-verdict className={`text-[13px] font-semibold ${danger ? "text-brand-600" : "text-[#26303b]"}`}>
                {danger ? tr("Nevydrží: bezpečnost {0}", v.safety.toLocaleString(cadLocale(), { maximumFractionDigits: 2 })) : tr("Bezpečnost {0}", v.safety.toLocaleString(cadLocale(), { maximumFractionDigits: 2 }))}
              </p>
            )}
            {v && unsettled(res.r, v) && <p className="mt-1 text-[12px] text-[#8a5300]">{tr("Špička napětí není ustálená: ostrý vnitřní roh zaoblete podle skutečného dílu.")}</p>}
            <ProofOf kind="strength" kv={strengthKv(res.r, mech, res.cmd, v)} />
            {res.r.map && (
              <>
                <Toggle label={tr("Barevná mapa v modelu")} checked={show} onChange={setShow} />
                {show && res.r.stat && (
                  <div aria-hidden className="mb-1">
                    <div className="flex h-3 overflow-hidden rounded">{BANDS.map((c, i) => <span key={i} className="flex-1" style={{ background: `rgb(${c.join(" ")})` }} />)}</div>
                    <div className="flex justify-between text-[10.5px] text-[#5b6776]">
                      <span>0</span>
                      <span>{(max / 2).toLocaleString(cadLocale(), { maximumSignificantDigits: 3 })}</span>
                      <span>{max.toLocaleString(cadLocale(), { maximumSignificantDigits: 3 })} MPa</span>
                    </div>
                    <p className="text-[11px] text-[#5b6776]">{phone ? tr("Klepněte na díl – ukáže se hodnota v místě. Plochy vybírejte s vypnutou mapou.") : tr("Najeďte myší na díl – ukáže se hodnota v místě.")}</p>
                  </div>
                )}
              </>
            )}
            <ul className="space-y-0.5 text-[11.5px] leading-snug text-[#26303b]">
              {strengthLines(res.r, mech, res.cmd, v, doc.name).map((t, i) => <li key={i}>{t.trim()}</li>)}
            </ul>
          </div>
        )}
        <CalcTasks kind="strength" doc={doc} done={stale ? null : res} kv={res && mech ? strengthKv(res.r, mech, res.cmd, v) : ""} store={store} />
      </div>
    </FloatPanel>
  );
}
