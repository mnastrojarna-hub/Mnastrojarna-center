"use client";
/**
 * Přesná kontrola platnosti tělesa ve stavovém řádku (vlna 22, bod 22a): po stavbě většího tělesa proběhne jen rychlá kontrola BRepCheck –
 * čip to říká („platné · rychlá kontrola“) a tlačítkem spustí přesnou (operace jádra `validity`, stejná jako `kontrola přesně`
 * v konzoli a CLI). Výsledek platí jen pro geometrii, pro kterou vznikl (otisk `geometrySig` – po změně modelu zmizí).
 * Stav pro e2e: `data-validity` = fast | running | exact-ok | exact-bad | skipped | error.
 */
import { guiAdvice } from "@/cad/gui-advice"; // vlna 26 (AU26-07): tlačítko místo textového příkazu
import { useState } from "react";
import { cad } from "@/cad/client";
import { geometrySig } from "@/cad/engine/result-key";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { EXACT_MAX_FACES, validityText, type ValidityResult } from "@/cad/validity";

type Shown = { sig: string; v: ValidityResult | null; error?: string };

export function ValidityChip({ doc, fast, exact, dark }: { doc: CadDoc; fast: boolean; /** výsledek stavby už je z přesné kontroly (MT28-17) */ exact?: boolean; dark?: boolean }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const sig = geometrySig(doc);
  const cur = shown && shown.sig === sig ? shown : null;
  const run = async () => {
    setRunning(sig);
    try {
      const v = await cad.validity(doc, EXACT_MAX_FACES);
      setShown({ sig, v });
    } catch (e) {
      setShown({ sig, v: null, error: guiAdvice((e as Error)?.message ?? String(e)) });
    } finally {
      setRunning(null);
    }
  };
  const state = running === sig ? "running" : !cur ? (exact ? (fast ? "exact-ok" : "exact-bad") : "fast") : cur.error ? "error" : cur.v?.method === "exact" ? (cur.v.valid ? "exact-ok" : "exact-bad") : "skipped";
  // pointer-events-auto: řádek čipů nad náhledem je pointer-events-none (klik by jinak dostalo plátno a přesná kontrola by nešla spustit)
  // stejný podklad jako sousední štítky (rozměry, objem, materiál) – čitelné i v tmavém vzhledu nad světlým pozadím scény
  const cls = `pointer-events-auto rounded-md border px-2 py-0.5 backdrop-blur ${state === "exact-bad" || state === "error" ? "border-brand/40 bg-brand/15 text-brand-600" : dark ? "border-white/15 bg-black/30" : "border-[#c9d1da] bg-white/85"}`;
  const label =
    state === "running"
      ? tr("Přesná kontrola platnosti…")
      : state === "exact-ok"
        ? tr("platné · přesná kontrola")
        : state === "exact-bad"
          ? cur?.v ? tr("NEPLATNÉ · přesná kontrola ({0} ploch)", cur.v.badFaces) : tr("NEPLATNÉ · přesná kontrola")
          : state === "skipped"
            ? tr("přesná kontrola neprovedena")
            : state === "error"
              ? tr("přesná kontrola selhala")
              : fast
                ? tr("platné · rychlá kontrola")
                : tr("NEPLATNÉ · rychlá kontrola");
  const title = cur?.v ? validityText(cur.v, fast) : cur?.error ? cur.error : exact ? tr("Přesná kontrola platnosti proběhla sama po stavbě. Kliknutím ji zopakujete i s výpisem vadných ploch.") : tr("Po stavbě proběhla rychlá kontrola platnosti (BRepCheck). Kliknutím spustíte přesnou kontrolu (odchylka hran od ploch počítaná přesně). Rychlou kontrolu uloženou v historii modelu přidá Nástroje › Kontrola geometrie.");
  return (
    <button type="button" data-tap="wide" data-validity={state} className={cls} title={title} disabled={state === "running"} onClick={() => void run()}>
      {label}
    </button>
  );
}
