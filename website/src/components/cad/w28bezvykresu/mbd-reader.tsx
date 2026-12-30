"use client";
/** Sdílený model bez výkresu (BD28-09): klepnutí na plochu ukáže velkým písmem, co pro ni platí. Jen čte, nic nemění. */
import { useEffect, useMemo, useState } from "react";
import type { FaceLite } from "@/cad/agent";
import { cad } from "@/cad/client";
import { geometrySig } from "@/cad/engine/result-key";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { factsLine } from "@/cad/w28bezvykresu/legend";
import { tableOf } from "@/cad/w28bezvykresu/sig";
import { factsOf, holeFaces } from "@/cad/w28bezvykresu/spec";
import { rowOf } from "@/cad/w28bezvykresu/table";
import { reportGuiError } from "../gui-error-report";

const num = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");

export function MbdReader({ doc, sel, onOpen }: { doc: CadDoc; sel: readonly number[]; onOpen: () => void }) {
  const [topo, setTopo] = useState<{ sig: string; faces: FaceLite[] } | null>(null);
  const [bad, setBad] = useState(false);
  const sig = geometrySig(doc);
  useEffect(() => {
    let live = true;
    cad.topology({ ...doc, activeBody: undefined })
      .then((t) => live && setTopo({ sig, faces: t?.faces ?? [] }))
      .catch((e) => {
        if (!live) return;
        reportGuiError("model.mbd", e);
        setBad(true);
      });
    return () => {
      live = false;
    };
    // plochy závisí jen na geometrii
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  const faces = topo?.sig === sig ? topo.faces : null;
  const { facts } = useMemo(() => (faces ? factsOf(doc, faces) : { facts: new Map() }), [doc, faces]);
  const holes = useMemo(() => (faces ? holeFaces(doc, faces) : new Map()), [doc, faces]);
  const general = [doc.mbd?.general?.tol, doc.mbd?.general?.ra].filter(Boolean).join(" · ");
  const f = faces?.find((x) => x.index === sel[sel.length - 1]);
  const own = f ? factsLine(facts.get(f.index)) : "";
  const color = f ? rowOf(tableOf(doc), facts.get(f.index))?.color : undefined;
  const kind = !f ? "" : f.cyl ? `${f.cyl.inner ? tr("díra") : tr("čep")} Ø${num(2 * f.cyl.r)}` : f.planar ? tr("rovina") : tr("plocha");
  return (
    <div data-mbd-reader={f ? `F${f.index + 1}` : ""} aria-live="polite" className="absolute inset-x-2 bottom-12 z-[12] mx-auto max-w-[430px] rounded-xl border border-[#cfd6de] bg-white px-3 py-2.5 text-[#26303b] shadow-lg">
      <div className="flex items-start gap-3">
        <span aria-hidden className="mt-0.5 h-9 w-3 shrink-0 rounded border border-black/20" style={{ background: color ?? "#e3e8ee" }} />
        <div className="min-w-0 flex-1">
          {bad ? (
            <p>{tr("Plochy dílu se nepodařilo načíst. Zavřete okno a otevřete ho znovu.")}</p>
          ) : !faces ? (
            <p>{tr("Čtu plochy dílu…")}</p>
          ) : f ? (
            <>
              <p className="text-[13px] text-[#5b6776]">{kind}{holes.get(f.index) ? ` · ${holes.get(f.index)!.name}` : ""}</p>
              <p data-mbd-reader-fact className="text-[20px] font-semibold leading-tight">{own || general || tr("bez předepsané tolerance")}</p>
              {!own && !!general && <p className="text-[13px] text-[#5b6776]">{tr("obecná tolerance")}</p>}
            </>
          ) : (
            <>
              <p className="text-[15px] font-medium">{tr("Klepněte na plochu a uvidíte její toleranci.")}</p>
              {!!general && <p className="text-[13px] text-[#5b6776]">{tr("Ostatní plochy: {0}", general)}</p>}
            </>
          )}
        </div>
        <button type="button" onClick={onOpen} data-mbd-reader-all className="min-h-10 shrink-0 rounded-lg border border-[#cfd6de] px-2.5 text-[13px] hover:bg-[#eef3f8]">{tr("Vše")}</button>
      </div>
    </div>
  );
}
