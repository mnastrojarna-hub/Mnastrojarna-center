"use client";
/** Výsledek měření velkým písmem u měřeného místa (DD27-04); jedním klepnutím z něj je kóta. Na telefonu dole vedle tlačítek pohledu, jen to hlavní. */
import { forwardRef } from "react";
import { tr } from "@/cad/i18n";
import type { Measurement } from "@/cad/draft/w27vykres2d/measure";
import { toScreen, type View } from "@/cad/draft/render";
import { CadIcon } from "../../cad-icons";

export const MeasureCard = forwardRef<HTMLDivElement, { m: Measurement; onDim: () => void; onScale: (() => void) | null; onClose: () => void }>(function MeasureCard({ m, onDim, onScale, onClose }, ref) {
  return (
    <div
      ref={ref}
      role="status"
      data-measure-card={m.kind}
      className="absolute z-[16] w-[250px] rounded-xl border border-[#d3cfd0] bg-white p-3 text-[#272425] shadow-2xl max-sm:!bottom-3 max-sm:!left-2 max-sm:!right-[64px] max-sm:!top-auto max-sm:w-auto max-sm:p-2.5"
      style={{ left: 12, top: 60 }}
    >
      <button type="button" onClick={onClose} aria-label={tr("Zavřít")} className="absolute right-1 top-1 grid h-10 w-10 place-items-center rounded-lg text-[#5a5859] hover:bg-[#eeecec]">
        <CadIcon name="x" className="h-4 w-4" />
      </button>
      <p className="pr-8 text-[12.5px] font-medium text-[#5a5859]">{m.label}</p>
      <p data-measure-value className="text-[28px] font-bold leading-tight tabular-nums">{m.text}</p>
      {m.rows.length > 0 && (
        <dl className="mt-1 space-y-0.5 text-[13px] max-sm:hidden">
          {m.rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-[#5a5859]">{k}</dt>
              <dd className="font-medium tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {m.warn && <p className="mt-1.5 rounded-lg bg-[#fff8e6] px-2 py-1 text-[12.5px] leading-snug text-[#7a4a00]">{m.warn}</p>}
      <div className="mt-2 flex gap-1.5">
        {m.dim && (
          <button type="button" data-measure-dim onClick={onDim} className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#c92e26] px-2 text-[13px] font-bold text-white hover:bg-[#b3271f]">
            {tr("Udělat kótu")}
          </button>
        )}
        {onScale && (
          <button type="button" data-measure-scale onClick={onScale} title={tr("Míra ve skutečnosti nesouhlasí – opravit měřítko výkresu")} className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-[#d3cfd0] px-2 text-[13px] font-medium leading-tight hover:bg-[#f3f2f2]">
            {tr("Nesedí? Měřítko")}
          </button>
        )}
      </div>
    </div>
  );
});

/** umístí kartu k měřenému místu (volá se při každém překreslení, takže se drží výkresu i při posunu) */
export function placeCard(el: HTMLElement | null, m: Measurement, v: View) {
  if (!el) return;
  const [x, y] = toScreen(v, m.at);
  const [w, h] = [el.offsetWidth || 250, el.offsetHeight || 150];
  let left = x + 26;
  if (left + w > v.w - 70) left = x - w - 26;
  left = Math.max(8, Math.min(left, v.w - w - 70));
  const top = Math.max(56, Math.min(y - h / 2, v.h - h - 8));
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}

/** zvýraznění měřené čáry na plátně */
export function drawMeasured(g: CanvasRenderingContext2D, m: { a?: [number, number]; b?: [number, number]; at: [number, number] }, v: View) {
  const k = v.dpr;
  g.save();
  g.strokeStyle = "#ff8a1f";
  g.fillStyle = "#ff8a1f";
  g.lineWidth = 3 * k;
  g.lineCap = "round";
  const P = (p: [number, number]) => toScreen(v, p).map((q) => q * k) as [number, number];
  if (m.a && m.b) {
    const [a, b] = [P(m.a), P(m.b)];
    g.beginPath();
    g.moveTo(a[0], a[1]);
    g.lineTo(b[0], b[1]);
    g.stroke();
    for (const q of [a, b]) {
      g.beginPath();
      g.arc(q[0], q[1], 4.5 * k, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    const a = P(m.at);
    g.beginPath();
    g.arc(a[0], a[1], 5 * k, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
