"use client";
/** Okno Opravit měřítko (DD27-05): známá míra → skutečná velikost, osy, rozsah, náhled ve výkresu a potvrzení (jeden krok Zpět). */
import { useEffect, useMemo, useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import { extents } from "@/cad/draft/status";
import type { DraftModel } from "@/cad/draft/model";
import { shopNumber } from "@/cad/draft/w27vykres2d/measure";
import { factorsFor, guessFromDims, guessScale, refDir, rescale, shopParse, type RescaleAxes, type Rescaled, type ScaleRef } from "@/cad/draft/w27vykres2d/rescale";
import { Choices, Win2D, WIN_BTN, WIN_LABEL, WIN_OK, WIN_WARN } from "./win2d";

const Axis = ({ x, y }: { x: boolean; y: boolean }) => (
  <svg viewBox="0 0 34 24" className="h-6 w-9" aria-hidden>
    <rect x="9" y="4" width="16" height="12" fill="none" stroke="#6c6d6f" strokeWidth="1.6" />
    {x && <path d="M7 20.500H27M10 18l-3 2.500 3 2.500M24 18l3 2.500-3 2.500" fill="none" stroke="#c92e26" strokeWidth="1.8" />}
    {y && <path d="M30.500 3V17M28 6l2.500-3 2.500 3M28 14l2.500 3 2.500-3" fill="none" stroke="#c92e26" strokeWidth="1.8" />}
  </svg>
);

export function ScaleWin({ model, refm, sel, onPick, onPreview, onApply, onClose }: { model: DraftModel; refm: ScaleRef | null; sel: string[]; onPick: () => void; onPreview: (m: DraftModel | null) => void; onApply: (line: string) => void; onClose: () => void }) {
  const [txt, setTxt] = useState("");
  const [axes, setAxes] = useState<RescaleAxes>("both");
  const [scope, setScope] = useState<"all" | "sel">("all");
  const [mode, setMode] = useState<"geometry" | "labels">("geometry");
  const [fix, setFix] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const auto = useMemo(() => (refm ? null : guessFromDims(model)), [model, refm]);
  useEffect(() => {
    if (!refm) return;
    setTxt("");
    const d = refDir(refm);
    setAxes((a) => (a === "x" && d === "v" ? "y" : a === "y" && d === "h" ? "x" : a));
    // na telefonu klávesnice nevyskočí sama – zakryla by výkres
    if (window.matchMedia("(pointer: fine)").matches) setTimeout(() => input.current?.focus(), 0);
  }, [refm]);
  const cur = refm ? refm.len * (refm.lfac ?? 1) : 0;
  const real = shopParse(txt);
  const calc = useMemo((): { r: Rescaled; kx: number; ky: number } | { err: string } | null => {
    if (!refm || !(real > 0)) return txt.trim() ? { err: tr("Napište číslo, například 120 nebo 25,4") } : null;
    try {
      const lf = refm.lfac ?? 1;
      const f = factorsFor(mode === "labels" ? { ...refm, len: cur, dx: refm.dx * lf, dy: refm.dy * lf } : refm, real, axes);
      const ids = scope === "sel" ? sel : undefined;
      return { ...f, r: rescale(model, { ...f, ids, mode, fixTexts: fix, ...(refm.lfac ? { lfac: refm.lfac } : {}), ...(ids ? (refm.a ? { base: refm.a } : {}) : { units: "mm" }) }) };
    } catch (e) {
      return { err: (e as Error).message };
    }
  }, [refm, real, txt, axes, scope, mode, fix, model, sel, cur]);
  const pre = useRef(onPreview);
  pre.current = onPreview;
  useEffect(() => {
    const t = setTimeout(() => pre.current(calc && "r" in calc ? calc.r.model : null), 200);
    return () => clearTimeout(t);
  }, [calc]);
  useEffect(() => () => pre.current(null), []);

  const line = () => {
    if (!refm || !calc || !("r" in calc)) return "";
    const n = (v: number) => v.toFixed(15).replace(/\.?0+$/, "");
    // zapíše se přímo násobek: stejný výsledek jako náhled, v protokolu i historii je vidět
    const o = [scope === "sel" ? "jen-vybrané" : "", mode === "labels" ? "jen-kóty" : "", fix ? "opravit-texty" : "", scope === "sel" && refm.a ? `od-bodu ${n(refm.a[0])},${n(refm.a[1])}` : ""].filter(Boolean);
    return `opravit-měřítko ${o.join(" ")} ${refm.lfac && refm.lfac !== 1 ? `míra-kóty ${n(refm.lfac)} ` : ""}poměr ${n(calc.kx)} ${n(calc.ky)}`.replace(/\s+/g, " ");
  };
  const ok = !!calc && "r" in calc;
  const g = ok ? guessScale(calc.kx !== 1 ? calc.kx : calc.ky) : null;
  const k = ok ? (calc.kx !== 1 ? calc.kx : calc.ky) : 1;
  const exact = g && Math.abs(k / g.k - 1) < 1e-9;
  const size = (m: DraftModel) => {
    const b = extents(m, m.entities);
    return b ? `${shopNumber(b.x1 - b.x0)} × ${shopNumber(b.y1 - b.y0)}` : "–";
  };
  const typedBad = ok ? calc.r.dims.filter((d) => !d.ok).length : 0;
  const dir = refm ? refDir(refm) : "any";
  const apply = () => ok && onApply(line());

  return (
    <Win2D
      id="scale"
      title={tr("Opravit měřítko")}
      icon="scaleFix"
      onClose={onClose}
      footer={
        refm ? (
          <>
            <button type="button" className={WIN_BTN} onClick={onPick} data-scale-pick>
              {tr("Jiná míra")}
            </button>
            <button type="button" className={WIN_OK} disabled={!ok} onClick={apply} data-scale-ok>
              {tr("Opravit")}
            </button>
          </>
        ) : null
      }
    >
      {!refm ? (
        <div className="space-y-3 leading-snug">
          <p className="text-[14px]">{tr("Klikněte ve výkresu na kótu nebo čáru, u které znáte skutečnou míru. Nebo klikněte na dva body.")}</p>
          {auto && (
            <button type="button" data-scale-auto onClick={() => onApply("opravit-měřítko samo")} className="w-full rounded-lg border border-[#c92e26] bg-[#fdf0ef] p-2.5 text-left hover:bg-[#fbe4e2]">
              <b className="block text-[14px]">{tr("Opravit podle čísel kót")}</b>
              <span className="text-[12.5px] text-[#46434a]">{tr("Podle {0} kót: {1}", auto.dims, auto.label)}</span>
            </button>
          )}
        </div>
      ) : (
        <div>
          <div className="flex items-baseline justify-between gap-2 text-[13px]">
            <span className="text-[#5a5859]">{tr("Teď ve výkresu")}</span>
            <b className="text-[16px] tabular-nums" data-scale-now>
              {refm.label}
            </b>
          </div>
          <label className="mt-2 block">
            <span className="text-[13px] font-semibold">{tr("Skutečná míra v mm")}</span>
            <input
              ref={input}
              data-scale-real
              inputMode="text"
              autoComplete="off"
              value={txt}
              placeholder={shopNumber(cur)}
              onChange={(e) => setTxt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                apply();
              }}
              className="mt-1 h-12 w-full rounded-lg border-2 border-[#8a8788] bg-white px-3 text-[20px] font-bold tabular-nums outline-none focus:border-[#c92e26]"
            />
          </label>
          {calc && "err" in calc && (
            <p className="mt-1.5 text-[12.5px] font-medium text-[#b91c1c]" data-scale-err>
              {calc.err}
            </p>
          )}
          {ok && (
            <p className="mt-1.5 text-[13px] leading-snug" data-scale-guess>
              <b className="tabular-nums">{shopNumber(k, 4)}×</b>
              {g ? ` · ${g.label}` : ""}
              {g && !exact && g.k !== 1 && (
                <button type="button" data-scale-exact className="ml-2 min-h-[32px] rounded-md border border-[#c92e26] px-2 text-[12.5px] font-semibold text-[#b3271f] hover:bg-[#fdf0ef]" onClick={() => setTxt(String(+((mode === "labels" ? cur : refm.len) * g.k).toPrecision(12)).replace(".", ","))}>
                  {tr("Použít přesně {0}×", shopNumber(g.k, 4))}
                </button>
              )}
            </p>
          )}
          <span className={WIN_LABEL}>{tr("Které osy")}</span>
          <Choices
            attr="axes"
            value={axes}
            onPick={setAxes}
            items={[
              { id: "both", label: tr("Obě stejně"), pic: <Axis x y /> },
              { id: "x", label: tr("Jen X"), pic: <Axis x y={false} />, disabled: dir === "v", why: tr("Tahle míra je svislá. Pro osu X vyberte vodorovnou.") },
              { id: "y", label: tr("Jen Y"), pic: <Axis x={false} y />, disabled: dir === "h", why: tr("Tahle míra je vodorovná. Pro osu Y vyberte svislou.") },
            ]}
          />
          <span className={WIN_LABEL}>{tr("Co opravit")}</span>
          <Choices attr="mode" value={mode} onPick={setMode} items={[{ id: "geometry", label: tr("Výkres i kóty") }, { id: "labels", label: tr("Jen čísla kót"), sub: tr("čáry zůstanou") }]} />
          <div className="h-1.5" />
          <Choices attr="scope" value={scope} onPick={setScope} items={[{ id: "all", label: tr("Celý výkres") }, { id: "sel", label: tr("Jen vybrané"), sub: String(sel.length), disabled: !sel.length, why: tr("Nejdřív ve výkresu něco vyberte") }]} />
          {ok && (
            <div className="mt-3 rounded-lg bg-[#f6f5f5] p-2.5 text-[13px]" data-scale-preview>
              <div className="flex justify-between gap-2">
                <span className="text-[#5a5859]">{tr("Rozměr výkresu")}</span>
                <span className="text-right tabular-nums">
                  {size(model)} → <b data-scale-size>{size(calc.r.model)}</b>
                </span>
              </div>
              {calc.r.dims.slice(0, 5).map((d) => (
                <div key={d.id} className="flex justify-between gap-2">
                  <span className="text-[#5a5859]">{d.typed ? tr("Kóta psaná ručně") : tr("Kóta")}</span>
                  <span className="tabular-nums">
                    {d.typed ?? d.before} → <b className={d.ok ? undefined : "text-[#b91c1c]"}>{d.typed && !fix ? d.typed : d.after}</b>
                  </span>
                </div>
              ))}
              {calc.r.dims.length > 5 && <p className="text-[12px] text-[#5a5859]">{tr("a dalších {0} kót", calc.r.dims.length - 5)}</p>}
            </div>
          )}
          {ok && calc.r.notes.length > 0 && (
            <div className={`${WIN_WARN} mt-2`} data-scale-notes>
              {calc.r.notes.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </div>
          )}
          {ok && (typedBad > 0 || !fix) && (
            <label className="mt-2 flex min-h-[44px] items-center gap-2.5 text-[13px]">
              <input type="checkbox" className="h-5 w-5" checked={fix} onChange={(e) => setFix(e.target.checked)} data-scale-fix />
              {tr("Ručně psané kóty, které nesedí, přepsat na skutečnou míru")}
            </label>
          )}
        </div>
      )}
    </Win2D>
  );
}
