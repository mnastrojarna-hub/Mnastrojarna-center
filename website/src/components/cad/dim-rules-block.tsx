"use client";

/**
 * Pravidla kót pro člověka (vlna 24, R18a / R18b – cad/drawing-dimrules.ts) v panelu „Kontrola kót“: stejné nálezy jako agent
 * dostane u `výkres stav` a exportu, ale nic se nezakazuje – nabídka opravy jedním klepnutím:
 *  - uzavřený řetězec kót → „Udělat pomocnou“ (jestliže zůstanou určující rozměry listu),
 *  - funkční / tolerovaná kóta v závorce → „Odebrat závorku“,
 *  - rozporný řetězec (součet dílčích ≠ celková) → jen výpis (přepsaný text opraví uživatel).
 */
import { useMemo } from "react";
import { dimAuxGuard } from "@/cad/drawing-dimcheck";
import { dimRuleIssues } from "@/cad/drawing-dimrules";
import { annRef } from "@/cad/w25e/ann-ids";
import { tr } from "@/cad/i18n";
import type { DrawingOptions, DrawingResult } from "@/cad/drawing";
import type { CadDoc, DrawingAnnotation } from "@/cad/types";
import { cn } from "@/lib/cn";

export function DimRulesBlock({ doc, out, ann, opts, onAux, onDrop }: { doc: CadDoc; out: DrawingResult | null; ann: DrawingAnnotation[]; opts: Partial<DrawingOptions>; onAux: (id: string, aux: boolean) => void; onDrop: (id: string) => void }) {
  const issues = useMemo(() => dimRuleIssues(out?.views ?? [], ann, { agent: false, functional: opts.dimFunctional, canMakeAux: out ? dimAuxGuard(doc, out, ann, opts) : undefined }), [doc, out, ann, opts]);
  /** stálé číslo kóty jako v textu nálezu (po smazání jiné kóty se neposouvá) */
  const no = (id: string) => annRef(ann, ann.findIndex((a) => a.id === id));
  return (
    <div data-dim-rules={issues.length} className="mt-1.5 border-t border-ink-700/10 pt-1">
      <p className="font-semibold leading-snug">{issues.length ? tr("Řetězce a závorky kót: {0} nálezů", issues.length) : tr("Řetězce a závorky kót: v pořádku (závorka jen u pomocné kóty, žádný uzavřený řetězec)")}</p>
      {issues.map((x, i) => (
        <div key={i} data-dim-rule={x.code} className="mt-1 rounded border border-brand/25 bg-[#fff7f6] p-1.5">
          <p className={cn("leading-snug", x.code === "drawing.dim-chain-conflict" ? "text-brand" : "text-[#8a5a00]")}>⚠ {x.text}</p>
          {x.fix && (
            <button
              type="button"
              data-dim-rule-fix={x.fix.id}
              onClick={() => onAux(x.fix!.id, x.fix!.aux)}
              className="mt-1 min-h-[36px] rounded-md bg-brand px-3 py-1 text-[12px] font-semibold text-white shadow hover:bg-brand-600"
            >
              {x.fix.aux ? tr("Udělat pomocnou: a{0} do závorky", no(x.fix.id).slice(1)) : tr("Odebrat závorku u a{0}", no(x.fix.id).slice(1))}
            </button>
          )}
          {x.drop && (
            <button type="button" data-dim-rule-drop={x.drop} onClick={() => onDrop(x.drop!)} className={cn("mt-1 min-h-[36px] rounded-md border border-brand/40 bg-white px-3 py-1 text-[12px] font-semibold text-brand hover:bg-brand/5", x.fix && "ml-1")}>
              {tr("Odebrat {0}", no(x.drop))}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
