"use client";
/**
 * Vlna 26 N20-06: „Pokračovat od řádku N“ v okně textových příkazů – po chybě stačí opravit řádek a pokračovat, řádky před ním se
 * znovu neprovedou (stav drží cad/w26pohyb/continue-run.ts).
 */
import { useSyncExternalStore } from "react";
import { tr } from "@/cad/i18n";
import { browserPoint } from "@/cad/w26pohyb/continue-run";
import { Btn } from "../ui";

export function ContinueRunButton({ runId, disabled, onRun }: { runId: string | null; disabled: boolean; onRun: () => void }) {
  const p = useSyncExternalStore(browserPoint.subscribe, browserPoint.get, () => null);
  if (!p || p.runId !== runId) return null;
  return (
    <Btn disabled={disabled} onClick={onRun} title={tr("Opravte řádek {0} v poli vlevo a pokračujte – řádky 1–{1} se znovu neprovedou, model se vrátí do stavu před řádkem {2}", p.errorLine, p.next - 1, p.next)}>
      <span data-run-continue={p.next}>{tr("Pokračovat od řádku {0}", p.next)}</span>
    </Btn>
  );
}
