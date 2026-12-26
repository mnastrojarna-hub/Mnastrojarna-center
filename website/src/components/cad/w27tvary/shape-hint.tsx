"use client";
/** MG27-09: tvar, který těleso nemění – proč a jedno tlačítko, které to napraví (v okně, ještě před OK). */
import { tr } from "@/cad/i18n";
import type { BuildResult, Feature, Vec3 } from "@/cad/types";
import { isShape, startShape } from "@/cad/w27tvary/start";
import { CadIcon } from "../cad-icons";

export function ShapeHint({ f, result, text, onPlace }: { f: Feature; result: BuildResult | null; text?: string; onPlace: (p: Partial<Feature>) => void }) {
  const st = result?.status.find((s) => s.id === f.id);
  const box = result?.metrics?.bbox as [Vec3, Vec3] | undefined;
  if (!isShape(f) || st?.effect?.level !== "none" || !box) return <>⚠ {text}</>;
  const mode = String(f.type === "ext" ? f.data?.mode : (f as Extract<Feature, { type: "box" }>).mode);
  const [why, fix, tip] =
    mode === "cut"
      ? [tr("Tvar se tělesa nedotýká, takže nic neodebere."), tr("Zapustit do tělesa"), tr("Posune tvar doprostřed vrchu dílu a do poloviny ho zapustí.")]
      : mode === "intersect"
        ? [tr("Celé těleso leží uvnitř tvaru, takže průnik nic neořízne."), tr("Zapustit do tělesa"), tr("Posune tvar doprostřed vrchu dílu a do poloviny ho zapustí.")]
        : [tr("Tvar leží celý uvnitř tělesa, takže nic nepřidá."), tr("Posadit na vrch"), tr("Posune tvar na vrch dílu, doprostřed.")];
  const place = () => {
    const g = startShape(f, box).f;
    onPlace((g.type === "ext" ? { data: g.data } : { position: (g as Extract<Feature, { type: "box" }>).position }) as Partial<Feature>);
  };
  return (
    <span data-shape-hint={mode} className="flex items-center gap-2">
      <span className="min-w-0 flex-1 leading-[1.3]">⚠ {why}</span>
      <button type="button" data-shape-seat title={tip} onClick={place} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-amber-600/40 bg-white px-2 text-[12px] font-medium text-amber-900 hover:bg-amber-50">
        <CadIcon name="body-place" tone="pattern" className="h-4 w-4" /> {fix}
      </button>
    </span>
  );
}
