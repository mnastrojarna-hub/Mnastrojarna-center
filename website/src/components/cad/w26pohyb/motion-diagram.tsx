"use client";
/** Vlna 26 N22-11: diagram vybraných kanálů studie v panelu Pohyb – společný kurzor, rozbalení úhlu, soubor SVG (= `pohyb diagram kanály …`). */
import { useMemo, useState } from "react";
import { tr } from "@/cad/i18n";
import type { MotionResult } from "@/cad/motion";
import { MAX_CHANNELS, diagramSvg, motionChannels, moves, pickChannels } from "@/cad/w26pohyb/motion-diagram";
import type { CadDoc } from "@/cad/types";

export function MotionDiagram({ res, doc, step, onStep, save }: { res: MotionResult; doc: CadDoc; step: number; onStep: (i: number) => void; save: (name: string, data: string, mime: string) => void }) {
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string[] | null>(null);
  const [unwrap, setUnwrap] = useState(false);
  const all = useMemo(() => (open ? motionChannels(res, doc) : []), [open, res, doc]);
  const [still, setStill] = useState(false);
  const names = sel?.filter((n) => all.some((c) => c.name === n)) ?? all.filter(moves).slice(0, 3).map((c) => c.name);
  const chs = names.length ? pickChannels(all, names, unwrap) : [];
  const t = res.steps[Math.min(step, res.steps.length - 1)]?.t ?? 0;
  const d = chs.length ? diagramSvg(chs, { w: 360, band: 150, font: 11, cursor: t }) : null;
  return (
    <details data-motion-diagram open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} className="rounded border border-[#e3e8ee] p-1.5">
      <summary className="cursor-pointer select-none py-1 text-[12px] font-semibold">{tr("Diagram kanálů")}</summary>
      {open && (
        <div className="space-y-1.5">
          <div className="flex max-h-40 flex-col overflow-y-auto rounded border border-[#e3e8ee]">
            {all.filter((c) => still || moves(c) || names.includes(c.name)).map((c) => (
              <label key={`${c.name}|${c.unit}`} className="flex min-h-9 items-center gap-2 px-2 text-[12px] hover:bg-[#f4f6f8]">
                <input type="checkbox" data-diagram-channel={c.name} className="h-4 w-4 accent-[#E03930]" checked={names.includes(c.name)} disabled={!names.includes(c.name) && names.length >= MAX_CHANNELS} onChange={(e) => setSel(e.target.checked ? [...names, c.name] : names.filter((n) => n !== c.name))} />
                <span className="min-w-0 break-words">
                  {c.name}
                  {c.unit ? ` [${c.unit}]` : ""}
                </span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
            <label className="flex min-h-9 items-center gap-1.5">
              <input type="checkbox" data-diagram-unwrap className="h-4 w-4 accent-[#E03930]" checked={unwrap} onChange={(e) => setUnwrap(e.target.checked)} />
              {tr("Rozbalit úhel (přes 360°)")}
            </label>
            <label className="flex min-h-9 items-center gap-1.5">
              <input type="checkbox" data-diagram-still className="h-4 w-4 accent-[#E03930]" checked={still} onChange={(e) => setStill(e.target.checked)} />
              {tr("i neměnné kanály")}
            </label>
            <button type="button" data-diagram-svg disabled={!chs.length} onClick={() => save(`${doc.name || tr("sestava")}-diagram.svg`, diagramSvg(chs, { title: tr("{0} – diagram pohybu", doc.name || tr("sestava")) }).svg, "image/svg+xml")} className="min-h-9 rounded-md border border-[#cfd6de] bg-white px-3 font-semibold disabled:opacity-40">
              {tr("Uložit SVG")}
            </button>
          </div>
          {d ? (
            <div
              data-diagram-plot
              title={tr("Klepnutím přejdete na krok v daném čase")}
              className="cursor-crosshair overflow-x-auto rounded border border-[#e3e8ee] bg-white [&>svg]:h-auto [&>svg]:w-full"
              onClick={(e) => {
                const r = (e.currentTarget.firstElementChild ?? e.currentTarget).getBoundingClientRect();
                const x = ((e.clientX - r.left) / r.width) * d.box.w;
                const at = d.box.t0 + ((x - d.box.x0) / (d.box.x1 - d.box.x0)) * (d.box.t1 - d.box.t0);
                let k = 0;
                res.steps.forEach((s, i) => Math.abs(s.t - at) < Math.abs(res.steps[k].t - at) && (k = i));
                onStep(k);
              }}
              dangerouslySetInnerHTML={{ __html: d.svg }}
            />
          ) : (
            <p className="text-[12px] text-[#6b7785]">{tr("Vyberte kanály.")}</p>
          )}
        </div>
      )}
    </details>
  );
}
