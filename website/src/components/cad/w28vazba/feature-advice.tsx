"use client";
/** ZV28-09: u chyby prvku ve formuláři „Proč a jak opravit“ – hrany, které překážejí, a největší hodnota, která se postavila. */
import { useState } from "react";
import { cad } from "@/cad/client";
import { tr } from "@/cad/i18n";
import type { CadDoc, Feature } from "@/cad/types";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { canAdvise, featureAdvice, featureAdviceLines, type FeatureAdvice } from "@/cad/w28vazba/prvek";

const btn = "min-h-8 rounded border border-[#cfd6de] bg-white px-2 py-0.5 text-[11.5px] text-[#272425] hover:bg-[#f3f6f9] disabled:opacity-60";

export function FeatureAdviceBox({ f, doc, error, onPatch }: { f: Feature; doc: CadDoc; error?: string; onPatch: (p: Partial<Feature>) => void }) {
  const [state, setState] = useState<"off" | "busy" | "none" | { a: FeatureAdvice; f: Feature }>("off");
  if (!canAdvise(f, { error })) return null;
  const ask = () => {
    setState("busy");
    featureAdvice(doc, f, cad).then((a) => setState(a ? { a, f } : "none"), (bug) => {
      noteBug(bug, "feature-advice.ask");
      setState("none");
    });
  };
  // po změně prvku stará rada neplatí
  if (typeof state === "string" || state.f !== f)
    return state === "none" ? (
      <p data-feature-why-none className="mt-1 text-[11.5px]">{tr("Příčinu se nepodařilo určit – zkuste menší hodnotu nebo méně hran.")}</p>
    ) : (
      <button type="button" data-feature-why disabled={state === "busy"} onClick={ask} className={`mt-1 ${btn}`}>
        {state === "busy" ? tr("Hledám příčinu a zkouším opravu…") : tr("Proč a jak opravit")}
      </button>
    );
  const { a } = state;
  const notes = featureAdviceLines(a).slice(0, -a.cmds.length || undefined);
  return (
    <div data-feature-advice={a.cause} className="mt-1 space-y-1 border-l-2 border-[#9fb3c8] pl-2 text-[11.5px] leading-snug text-[#272425]">
      {notes.map((t) => <p key={t}>{t.trim()}</p>)}
      <div className="flex flex-wrap gap-1.5">
        {a.patches.map((p, i) => (
          <button key={i} type="button" data-feature-fix title={a.cmds[i]} onClick={() => onPatch(p)} className={btn}>
            {"edges" in p ? tr("Vynechat hrany, které neprojdou") : "position" in p ? tr("Posunout do tělesa") : tr("Použít {0} mm", String(a.max).replace(".", ","))}
          </button>
        ))}
      </div>
    </div>
  );
}
