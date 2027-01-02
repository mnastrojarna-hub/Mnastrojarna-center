"use client";
/** ZV28-09: u chyby prvku ve formuláři „Proč a jak opravit“ – hrany, které překážejí, a největší hodnota, která se postavila. */
import { useCallback, useEffect, useState } from "react";
import { cad } from "@/cad/client";
import { tr } from "@/cad/i18n";
import type { CadDoc, Feature } from "@/cad/types";
import { noteBug } from "@/cad/w28hlaseni/quiet";
import { canAdvise, featureAdvice, featureAdviceLines, type FeatureAdvice } from "@/cad/w28vazba/prvek";

const btn = "min-h-8 rounded border border-[#cfd6de] bg-white px-2 py-0.5 text-[11.5px] text-[#272425] hover:bg-[#f3f6f9] disabled:opacity-60";

/**
 * Poslední dotaz. Formulář hned po otevření dopočítá náhled a tento box přitom na okamžik zmizí – odpověď se proto drží
 * mimo něj a znovu zobrazený box na ni naváže. Klíčem je obsah prvku: po jeho změně stará rada neplatí.
 */
let asked: { key: string; answer: Promise<FeatureAdvice | null> } | null = null;
const keyOf = (doc: CadDoc, f: Feature) => `${doc.name}|${JSON.stringify(f)}`;

export function FeatureAdviceBox({ f, doc, error, onPatch }: { f: Feature; doc: CadDoc; error?: string; onPatch: (p: Partial<Feature>) => void }) {
  const key = keyOf(doc, f);
  const [got, setGot] = useState<{ key: string; a: FeatureAdvice | null } | null>(null);
  const [busy, setBusy] = useState("");
  const follow = useCallback((q: NonNullable<typeof asked>) => {
    setBusy(q.key);
    void q.answer.then((a) => {
      setGot({ key: q.key, a });
      setBusy((b) => (b === q.key ? "" : b));
    });
  }, []);
  useEffect(() => {
    if (asked?.key === key) follow(asked);
  }, [key, follow]);
  if (!canAdvise(f, { error })) return null;
  const ask = () => {
    asked = { key, answer: featureAdvice(doc, f, cad).then((a) => a ?? null, (bug) => (noteBug(bug, "feature-advice.ask"), null)) };
    follow(asked);
  };
  if (got?.key !== key || !got.a)
    return got?.key === key ? (
      <p data-feature-why-none className="mt-1 text-[11.5px]">{tr("Příčinu se nepodařilo určit – zkuste menší hodnotu nebo méně hran.")}</p>
    ) : (
      <button type="button" data-feature-why disabled={busy === key} onClick={ask} className={`mt-1 ${btn}`}>
        {busy === key ? tr("Hledám příčinu a zkouším opravu…") : tr("Proč a jak opravit")}
      </button>
    );
  const a = got.a;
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
