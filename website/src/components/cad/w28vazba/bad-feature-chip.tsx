"use client";
/** ZV28-08: „1 prvek s chybou“ pod modelem je tlačítko – jedním klikem otevře první vadný prvek, kde je příčina i oprava. */
import { tr } from "@/cad/i18n";
import type { Feature, FeatureStatus } from "@/cad/types";

export function BadFeatureChip({ kind, states, features, onOpen, children }: { kind: "error" | "warn"; states: readonly FeatureStatus[]; features: readonly Feature[]; onOpen: (f: Feature) => void; children: React.ReactNode }) {
  const f = features.find((x) => states.some((s) => s.id === x.id));
  if (!f) return <>{children}</>;
  return (
    <button type="button" data-bad-feature={kind} title={tr("Otevřít „{0}“ – proč a jak opravit", f.name)} onClick={() => onOpen(f)} className="pointer-events-auto text-left underline decoration-dotted underline-offset-2">
      {children}
    </button>
  );
}
