"use client";
/**
 * AU28-15: úlohy výpočtu uložené s modelem v okně výpočtu. Hotový výsledek se uloží sám; seznam ukáže, co platí a co se po
 * změně modelu musí spočítat znovu. Nový výpočet jde stejnou cestou jako text (`výpočty přepočítat u2`).
 */
import { useEffect, useRef, useState } from "react";
import { cad } from "@/cad/client";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import type { CalcKind } from "@/cad/w28protokol/proof";
import { facesIn, markFaces, named } from "@/cad/w28ulohy/faces";
import { calcCurrent, calcResult, recordCalc } from "@/cad/w28ulohy/tasks";
import { reportGuiError } from "./gui-error-report";

export type CalcStore = { /** změna dokumentu mimo historii */ keep: (fn: (d: CadDoc) => CadDoc) => void; run: (text: string) => unknown };

export function CalcTasks({ kind, doc, done, kv, store }: { kind: CalcKind; doc: CadDoc; /** právě platný výsledek okna */ done: { cmd: unknown } | null; kv: string; store: CalcStore }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const now = useRef({ doc, kv, store });
  now.current = { doc, kv, store };
  useEffect(() => {
    if (!done) return;
    const at = now.current;
    const cmd = named(done.cmd);
    const save = (faces?: ReturnType<typeof markFaces>) => at.store.keep((d) => recordCalc(d, { op: { k: kind, cmd }, kv: at.kv, at: new Date().toISOString(), ...(faces ? { faces } : {}) }));
    if (!facesIn(cmd).length) return save();
    void cad.topology(at.doc).then((t) => save(markFaces(cmd, t?.faces ?? [])), (e) => reportGuiError("model.calc-tasks", e));
  }, [done, kind]);
  const list = (doc.calcs ?? []).filter((t) => t.op.k === kind);
  if (!list.length) return null;
  const go = async (id: string, text: string) => {
    setBusy(id);
    setErr(null);
    try {
      const out = String(await store.run(text));
      const bad = out.split("\n").find((l) => l.startsWith("✗"));
      if (bad) setErr(bad.slice(1).trim());
    } catch (e) {
      reportGuiError("model.calc-tasks", e);
      setErr(tr("Výpočet se nepovedl. Zkuste ho spustit znovu."));
    } finally {
      setBusy(null);
    }
  };
  return (
    <section data-calc-tasks aria-label={tr("Uložené s modelem")} className="mt-2 border-t border-[#edf1f5] pt-1.5">
      <h3 className="text-[12px] font-semibold text-[#26303b]">{tr("Uložené s modelem")}</h3>
      <ul className="text-[12px] leading-snug">
        {list.map((t) => {
          const ok = calcCurrent(doc, t);
          return (
            <li key={t.id} data-calc-task={t.id} data-calc-state={ok ? "current" : "stale"} className="border-b border-[#edf1f5] py-1">
              <span className="block break-words text-[#26303b]">{calcResult(t)}</span>
              <span className={ok ? "text-emerald-800" : "text-[#8a5300]"}>{ok ? tr("Platí pro současný model") : tr("Model se od výpočtu změnil")}</span>
              <span className="float-right flex gap-3">
                {!ok && <button type="button" disabled={!!busy} className="min-h-6 underline disabled:opacity-50 max-sm:min-h-[44px]" onClick={() => void go(t.id, `výpočty přepočítat ${t.id}`)}>{busy === t.id ? tr("Počítám…") : tr("Spočítat znovu")}</button>}
                <button type="button" disabled={!!busy} className="min-h-6 text-[#5b6776] underline disabled:opacity-50 max-sm:min-h-[44px]" onClick={() => void go(t.id, `výpočty smazat ${t.id}`)}>{tr("Smazat")}</button>
              </span>
            </li>
          );
        })}
      </ul>
      {err && <p role="alert" className="mt-1 text-[12px] text-brand-600">{err}</p>}
    </section>
  );
}
