"use client";
/** TV27-01: formulář hranolu, jehlanu, klínu a prstence – rozměry, poloha, osa a operace stejně jako u kvádru a válce. */
import { tr } from "@/cad/i18n";
import type { Direction } from "@/cad/refs";
import { PRISM, PYRAMID, PRIM_EXTS, TORUS, WEDGE, circumR, sizeFromR, type SizeBy } from "@/cad/w27tvary/solids";
import { primAsNative } from "@/cad/w27tvary/script";
import { AxisDirField, PositionField } from "../forms/more-forms";
import { Check, Field, Info, Num, Seg, selectCls } from "../props";
import { registerIcon } from "../ext/icons";
import { registerExtUi, type ExtFormProps } from "../ext/registry";
import { ModeField } from "./mode-field";

const fmt = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");
/** hlavy šroubů ISO 4014 / 4017: závit → otvor klíče a výška hlavy */
const HEADS: [string, number, number][] = [["M4", 7, 2.8], ["M5", 8, 3.5], ["M6", 10, 4], ["M8", 13, 5.3], ["M10", 16, 6.4], ["M12", 18, 7.5], ["M16", 24, 10], ["M20", 30, 12.5], ["M24", 36, 15], ["M30", 46, 18.7]];

export function ShapeForm({ f, doc, onChange, setFeature }: ExtFormProps) {
  const d = f.data ?? {};
  const v = (k: string) => (typeof d[k] === "number" ? (d[k] as number) : 0);
  const num = (k: string, label: string, o: { min?: number; hint?: string; suffix?: string; step?: number } = {}) => <Num key={k} label={label} value={v(k)} bind={`${f.id}:data.${k}`} min={o.min} hint={o.hint} suffix={o.suffix} step={o.step} onChange={(x) => onChange({ [k]: x })} />;
  const g = primAsNative(f);
  // společná pole primitiv zapisují position / positionRef / axis / dirDef – tady patří do dat prvku
  const place = (p: Record<string, unknown>) => {
    const out: Record<string, unknown> = {};
    if ("position" in p) out.at = p.position;
    if ("positionRef" in p) out.atRef = p.positionRef;
    if (p.axis) out.axis = { kind: "axis", axis: p.axis };
    if ("dirDef" in p) out.axis = p.dirDef ?? ({ kind: "axis", axis: g.axis } as Direction);
    onChange(out);
  };
  const poly = f.ext === PRISM || f.ext === PYRAMID;
  const by = (d.sizeBy === "corners" || d.sizeBy === "side" ? d.sizeBy : "flats") as SizeBy;
  const n = Math.round(v("n"));
  const okN = n >= 3 && n <= 100;
  const setBy = (b: SizeBy) => {
    // jiný způsob měření nesmí změnit tvar – číslo se přepočte
    const conv = (x: number) => (okN && x > 0 ? Math.round(sizeFromR(n, circumR(n, x, by), b) * 1e6) / 1e6 : x);
    onChange({ sizeBy: b, size: conv(v("size")), ...(f.ext === PYRAMID ? { top: conv(v("top")) } : {}) });
  };
  const R = okN && v("size") > 0 ? circumR(n, v("size"), by) : 0;
  return (
    <div className="space-y-3" data-shape-form={f.ext}>
      {poly && (
        <>
          <div>
            <Num label={tr("Počet hran")} value={v("n")} suffix="" min={3} max={100} step={1} bind={`${f.id}:data.n`} check={(x) => (Number.isInteger(x) && x >= 3 && x <= 100 ? null : tr("celé číslo 3 až 100"))} onChange={(x) => onChange({ n: x })} />
            <div className="mt-1 flex gap-1" data-n-quick>
              {[3, 4, 5, 6, 8, 12].map((k) => (
                <button key={k} type="button" aria-pressed={n === k} aria-label={tr("{0} hran", k)} onClick={() => onChange({ n: k, ...(f.ext === PYRAMID && (v("angle") === 45 || v("angle") === 0) ? { angle: k === 4 ? 45 : 0 } : {}) })} className={`min-h-8 flex-1 rounded border text-[12.5px] font-medium ${n === k ? "border-brand bg-brand/10 text-brand" : "border-[#cfd6de] hover:bg-[#f3f6f9]"}`}>
                  {k}
                </button>
              ))}
            </div>
          </div>
          <Seg label={tr("Rozměr se měří")} value={by} options={[{ v: "flats", l: tr("Přes plochy (klíč)") }, { v: "corners", l: tr("Přes rohy") }, { v: "side", l: tr("Délka strany") }]} onChange={setBy} />
          {num("size", f.ext === PYRAMID ? tr("Rozměr dole") : by === "flats" ? tr("Přes plochy (klíč)") : by === "corners" ? tr("Přes rohy") : tr("Délka strany"), { min: 0 })}
          {f.ext === PYRAMID && num("top", tr("Rozměr nahoře (0 = špička)"), { min: 0 })}
          {R > 0 && (
            <p className="text-[11.5px] text-ink-700/60" data-shape-derived>
              {tr("přes plochy {0} · přes rohy {1} · strana {2} mm", fmt(sizeFromR(n, R, "flats")), fmt(2 * R), fmt(sizeFromR(n, R, "side")))}
              {n % 2 ? ` · ${tr("lichý počet hran: přes plochy = dvojnásobek vzdálenosti boku od osy")}` : ""}
            </p>
          )}
          {num("height", tr("Výška"), { min: 0 })}
          {f.ext === PRISM && n === 6 && (
            <Field label={tr("Hlava šroubu podle normy (ISO 4014)")}>
              <select className={selectCls} aria-label={tr("Hlava šroubu podle normy (ISO 4014)")} value={HEADS.find(([, s, h]) => by === "flats" && s === v("size") && h === v("height"))?.[0] ?? ""} onChange={(e) => { const x = HEADS.find(([m]) => m === e.target.value); if (x) onChange({ sizeBy: "flats", size: x[1], height: x[2] }); }}>
                <option value="">{tr("— vlastní rozměr —")}</option>
                {HEADS.map(([m, s, h]) => <option key={m} value={m}>{tr("{0}: klíč {1}, výška {2}", m, fmt(s), fmt(h))}</option>)}
              </select>
            </Field>
          )}
          {num("angle", tr("Natočení kolem osy"), { suffix: "°", step: 15 })}
        </>
      )}
      {f.ext === WEDGE && <>{num("x", tr("Délka dole"), { min: 0 })}{num("top", tr("Délka nahoře (0 = ostrá hrana)"), { min: 0 })}{num("y", tr("Šířka"), { min: 0 })}{num("z", tr("Výška"), { min: 0 })}</>}
      {f.ext === TORUS && <>{num("outer", tr("Vnější průměr"), { min: 0 })}{num("section", tr("Průměr průřezu"), { min: 0 })}</>}
      <PositionField label={f.ext === TORUS ? tr("Střed") : f.ext === WEDGE ? tr("Roh dole") : tr("Střed dole")} value={g.position} refValue={g.positionRef} bind={`${f.id}:data.at`} set={place} />
      <AxisDirField axis={g.axis} dirDef={g.dirDef} set={place} />
      <Check label={tr("Obrátit směr")} value={d.axisFlip === true} onChange={(on) => onChange({ axisFlip: on || undefined })} />
      <ModeField f={f} doc={doc} onChange={onChange} setFeature={setFeature} />
      <Info>{tr("Rozměry můžete táhnout i šipkami přímo v modelu; klepnutím na číslo u šipky ho napíšete přesně.")}</Info>
    </div>
  );
}
// záložní kresby pro starší sadu ikon (sada B je v scripts/cad-icons/b-w27.mjs)
registerIcon("prim-prism", <><path d="M4 8l4-4h8l4 4-4 4H8z" /><path d="M4 8v8l4 4h8l4-4V8M8 12v8M16 12v8" /></>);
registerIcon("prim-pyramid", <><path d="M12 3L3 16l9 5 9-5z" /><path d="M12 3v18" /></>);
registerIcon("prim-wedge", <><path d="M3 6v12h12zM3 6l6-3 12 12-6 3" /></>);
registerIcon("prim-torus", <><ellipse cx="12" cy="12" rx="9" ry="6" /><ellipse cx="12" cy="11.5" rx="3.500" ry="1.800" /></>);
for (const e of PRIM_EXTS) registerExtUi(e, { Form: ShapeForm });
