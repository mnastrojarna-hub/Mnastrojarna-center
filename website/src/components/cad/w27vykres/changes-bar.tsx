"use client";
/** Vlna 27 (VM27-08): co na listu změnila změna modelu – pruh nad listem a oranžové označení změněných kót (na výkres se netiskne). */
import { annotationShapes } from "@/cad/drawing-boxsel";
import type { DrawingResult } from "@/cad/drawing";
import { shortId } from "@/cad/drawing-marks";
import { tr } from "@/cad/i18n";
import type { DrawingAnnotation, SheetChange } from "@/cad/types";
import { changeText } from "@/cad/w27vykres/changes";
import { viewOf } from "@/cad/w27vykres/view-changes";

export function ChangesBar({ items, ann, onPick, onDone }: { items: SheetChange[]; ann: DrawingAnnotation[]; onPick: (id: string) => void; onDone: () => void }) {
  if (!items.length) return null;
  const ref = (id: string) => {
    const i = ann.findIndex((a) => a.id === id);
    return i < 0 ? "" : shortId(i, ann);
  };
  return (
    <div data-sheet-changes={items.length} className="flex max-h-24 shrink-0 flex-wrap items-center gap-1.5 overflow-y-auto border-b border-amber-300 bg-amber-50 px-3 py-1.5 text-[12.5px] text-amber-950">
      <strong>{tr("Změna modelu na listu ({0}):", items.length)}</strong>
      {items.slice(0, 12).map((c) =>
        c.kind === "gone" ? (
          <span key={c.id} data-change="gone" className="rounded-md border border-amber-300 px-2 py-0.5 line-through">
            {changeText(c)}
          </span>
        ) : (
          <button key={c.id} type="button" data-change={c.kind} onClick={() => onPick(c.id)} title={tr("Vybrat na listu")} className="min-h-7 rounded-md border border-amber-400 bg-white px-2 hover:bg-amber-100">
            {changeText(c, ref(c.id))}
          </button>
        ),
      )}
      {items.length > 12 && <span>{tr("a dalších {0}", items.length - 12)}</span>}
      <button type="button" data-changes-done onClick={onDone} className="ml-auto min-h-8 rounded-md bg-amber-600 px-3 font-semibold text-white hover:bg-amber-700">
        {tr("Vzít na vědomí")}
      </button>
    </div>
  );
}

export function ChangeMarks({ items, res, ann, px }: { items: SheetChange[]; res: DrawingResult; ann: DrawingAnnotation[]; px: number }) {
  const ids = new Set(items.map((c) => c.id));
  const views = items.flatMap((c) => res.views.filter((v) => v.key === viewOf(c)));
  return (
    <g data-change-marks fill="rgba(245,158,11,.16)" stroke="#d97706" strokeWidth={1.5 * px}>
      {views.map((v) => (
        <rect key={v.key} data-change-view={v.key} fill="none" strokeDasharray={`${6 * px} ${4 * px}`} x={v.px - 2} y={v.py - 2} width={v.w * v.s + 4} height={v.h * v.s + 4} rx={1} />
      ))}
      {annotationShapes(res, ann.filter((a) => ids.has(a.id))).map((s) => {
        const p = [...(s.rects ?? []).flatMap((r) => [[r.x0, r.y0], [r.x1, r.y1]])];
        if (!p.length) return null;
        const [x, y] = [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1]))];
        return <rect key={s.id} x={x - 1.2} y={y - 1.2} width={Math.max(...p.map((q) => q[0])) - x + 2.4} height={Math.max(...p.map((q) => q[1])) - y + 2.4} rx={1} />;
      })}
    </g>
  );
}
