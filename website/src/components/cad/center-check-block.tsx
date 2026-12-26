"use client";
/**
 * Středy oblouků (R16, vlna 24 kolo 3) v panelu „Kontrola kót – co chybí“: kolik oříznutých / koncových oblouků má určený
 * střed (značka + poloha ve dvou osách), co chybí, a tlačítko, které doplní chybějící značky středu svázané s oblouky.
 * Poloha středu se doplní kótou (nástroj Kóta: ke středu nebo k vrcholu oblouku) – nic se nevkládá naslepo.
 */
import { useMemo } from "react";
import type { DrawingOptions, PlacedView } from "@/cad/drawing";
import { centerCheck, centerItemText } from "@/cad/drawing-centers";
import { centerMarkAnn } from "@/cad/drawing-centers-cmd";
import { tr } from "@/cad/i18n";
import type { DrawingAnnotation } from "@/cad/types";

export function CenterCheckBlock({ views, ann, opts, onAdd }: { views: PlacedView[]; ann: DrawingAnnotation[]; opts: DrawingOptions; onAdd: (made: DrawingAnnotation[]) => void }) {
  const r = useMemo(() => centerCheck(views, ann, opts), [views, ann, opts]);
  if (!r.total) return null;
  const noMark = r.items.filter((q) => q.missing.includes("mark"));
  return (
    <div data-center-check={`${r.ok}/${r.total}`} className="mt-2 border-t border-ink-700/10 pt-1.5">
      <p className="font-semibold">{tr("Středy oblouků (R16): {0}/{1} určeno", r.ok, r.total)}</p>
      {r.items.length > 0 && (
        <ul className="mt-0.5 space-y-0.5 text-amber-900">
          {r.items.slice(0, 8).map((q) => (
            <li key={`${q.view}:${q.c.join()}:${q.r}`} data-center-item>
              ⚠ {centerItemText(q)}
            </li>
          ))}
        </ul>
      )}
      {noMark.length > 0 && (
        <button type="button" data-center-add onClick={() => onAdd(noMark.map((q) => centerMarkAnn({ key: q.view }, { c: [q.c[0], -q.c[1] || 0], r: q.r })))} className="mt-1 w-full rounded-md border-2 border-brand/60 px-2 py-1 text-[11.5px] font-semibold text-brand hover:bg-brand/5">
          {tr("Doplnit značky středu ({0})", noMark.length)}
        </button>
      )}
      {r.items.some((q) => q.missing.some((m) => m !== "mark")) && <p className="mt-1 text-[10.5px] leading-snug text-ink-700/55">{tr("Polohu středu doplňte nástrojem Kóta – od hrany ke středu oblouku nebo k jeho vrcholu.")}</p>}
    </div>
  );
}
