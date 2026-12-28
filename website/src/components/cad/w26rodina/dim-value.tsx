"use client";
/**
 * Přepis rozměru kóty na výkrese (R26-03) s dotazem „Změnit i model?“. Změna výkresu sama model nemění: buď se se souhlasem změní
 * rozměr v modelu (a výkres se přepočítá), nebo jen text kóty – ten pak s modelem nesedí a dialog to řekne předem.
 */
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { plainNumber } from "@/lib/decimal";
import { tr } from "@/cad/i18n";
import { evalExpr } from "@/cad/params";
import type { CadDoc } from "@/cad/types";
import { modelDims, setModelDim, type DimKindIn, type ModelDim } from "@/cad/w26rodina/model-dims";
import { noteBug } from "@/cad/w28hlaseni/quiet";

const show = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const parse = (t: string): number | null => {
  const p = plainNumber(t);
  if (p !== null) return p;
  try {
    return evalExpr(t.replace(/(\d),(\d)/g, "$1.$2"));
  } catch (bug0) {
    noteBug(bug0, "dim-value.parse");
    return null;
  }
};

export function DimValueDialog({ doc, kind, value, label, issued, onModel, onText, onClose }: { doc: CadDoc; kind: DimKindIn; value: number; label: string; /** vydaný list se nepřepisuje potichu */ issued?: string; onModel: (fn: (d: CadDoc) => CadDoc, v: number) => void; onText: (v: number) => void; onClose: () => void }) {
  const [text, setText] = useState(show(value));
  const [pick, setPick] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const hits = useMemo(() => modelDims(doc, kind, value), [doc, kind, value]);
  const n = parse(text);
  const changed = n !== null && n > 0 && Math.abs(n - value) > 1e-6;
  const model = (m: ModelDim | undefined) => {
    if (!m || !changed) return;
    try {
      setModelDim(doc, m, n); // chyba se ukáže tady, ne až po zápisu
    } catch (e) {
      return setErr((e as Error).message);
    }
    onModel((d) => setModelDim(d, m, n), n);
    onClose();
  };
  const btn = "min-h-9 rounded border px-3 py-1.5 text-[13px] font-semibold disabled:opacity-40 max-sm:min-h-11";
  return (
    <div className="fixed inset-0 z-[95] grid place-items-center bg-black/35 p-3" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        role="dialog"
        aria-modal
        aria-label={tr("Změnit rozměr {0}", label)}
        data-dim-value
        onSubmit={(e) => {
          e.preventDefault();
          if (hits.length) model(hits[pick]);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") onClose();
        }}
        className="cad-okno-telo cad-male w-[min(420px,100%)] rounded-xl border p-5 text-[13px] text-[#1f2933] shadow-2xl"
      >
        <h2 className="mb-2 text-[15px] font-bold">{tr("Změnit rozměr {0}", label)}</h2>
        <label className="flex items-center gap-2">
          {tr("Nová hodnota")}
          <input data-dim-value-input autoFocus inputMode="decimal" value={text} onFocus={(e) => e.target.select()} onChange={(e) => (setText(e.target.value), setErr(null))} className="min-h-9 w-28 rounded border border-[#8a95a3] px-2 text-[15px] font-semibold max-sm:min-h-11" />
          {kind === "angle" ? "°" : "mm"}
        </label>
        <p className="mb-1 mt-3 font-semibold">{tr("Změnit i model?")}</p>
        {hits.length ? (
          <div role="radiogroup" className="max-h-40 overflow-y-auto">
            {hits.map((h, i) => (
              <label key={`${h.featureId}${h.path}`} data-dim-value-hit={h.path} className={cn("flex min-h-8 cursor-pointer items-center gap-2 rounded px-1 max-sm:min-h-11", i === pick && "bg-[#eef2f6]")}>
                {hits.length > 1 && <input type="radio" name="hit" checked={i === pick} onChange={() => setPick(i)} />}
                {h.label}
              </label>
            ))}
            {hits.length > 1 && <p className="mt-1 text-[12px] text-[#5b6776]">{tr("Tuto hodnotu má v modelu víc rozměrů, vyberte správný.")}</p>}
          </div>
        ) : (
          <p className="text-[#5b6776]">{doc.kind === "assembly" ? tr("Rozměr sestavy určují její díly. Změňte ho v kartě dílu.") : tr("Tento rozměr v modelu neurčuje jedno číslo. Změňte ho přímo v modelu.")}</p>
        )}
        {issued && <p className="mt-2 text-[#b45309]">{tr("List je vydaný jako rev. {0}. Vydaný soubor zůstane beze změny, po úpravě vydejte novou revizi.", issued)}</p>}
        {err && (
          <p role="alert" className="mt-2 font-semibold text-[#c22f27]">
            {err}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="submit" data-dim-value-model disabled={!hits.length || !changed} className={cn(btn, "border-brand bg-brand text-white")}>
            {tr("Změnit i model")}
          </button>
          <button type="button" data-dim-value-text disabled={!changed} onClick={() => (onText(n!), onClose())} className={cn(btn, "border-[#cfd6de] bg-white")} title={tr("Kóta pak ukazuje jiné číslo, než má model. Kontrola výkresu to ohlásí.")}>
            {tr("Jen text na výkrese")}
          </button>
          <button type="button" onClick={onClose} className={cn(btn, "border-transparent")}>
            {tr("Zpět")}
          </button>
        </div>
        <p className="mt-2 text-[12px] text-[#5b6776]">{tr("Jen text: kóta pak ukazuje jiné číslo, než má model. Kontrola výkresu to ohlásí.")}</p>
      </form>
    </div>
  );
}
