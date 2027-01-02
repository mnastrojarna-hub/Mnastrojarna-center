"use client";
/** U12: tlačítko Sestava › Značka svaru; samotný dialog se stáhne až s ním (VE28-11). */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { lazyPanel } from "./lazy-panel";

const AsmWeldDialog = lazyPanel("asm-weld-dialog", () => import("./asm-weld-dialog").then((m) => m.AsmWeldDialog));

export function useAsmWeld(o: { doc: CadDoc; isAsm: boolean; run: (text: string) => Promise<string>; flash: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const comps = o.doc.components ?? [];
  return {
    open,
    cancel: () => setOpen(false),
    dialog: open && o.isAsm ? <AsmWeldDialog doc={o.doc} run={o.run} flash={o.flash} onClose={() => setOpen(false)} /> : null,
    ribbonItem: { id: "asmWeld", label: tr("Značka svaru"), icon: "weld-symbol" as const, tone: "ref" as const, active: open, disabled: !o.isAsm || comps.length < 2, why: tr("Sestava potřebuje aspoň dva díly."), onClick: () => setOpen((v) => !v), hint: tr("ISO 2553 – klik na hranu spoje a na druhou komponentu; výkres sestavy značku nakreslí") },
  };
}
