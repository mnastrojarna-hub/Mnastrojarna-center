"use client";
/** Upozornění ve sdílení (BD28-16): odkaz by odešel s výkresem nebo soubory staršími než model. */
import { useMemo } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { outdated, outdatedText } from "@/cad/w28provazani/links";
import { Btn } from "../ui";
import { openUpdate } from "./open";

export function ShareOutdated({ doc, onClose }: { doc: CadDoc; onClose: () => void }) {
  const l = useMemo(() => (doc.kind === "draft" ? [] : outdated(doc)), [doc]);
  if (!l.length) return null;
  return (
    <div role="alert" data-share-outdated={l.length} className="grid gap-2 rounded-md border-2 border-[#e9b949] bg-[#fffaf0] p-3 leading-relaxed">
      <p className="font-semibold text-[#8a5a00]">{tr("Něco v projektu je starší než model")}</p>
      <p className="text-[12px] text-[#6b5a2a] [overflow-wrap:anywhere]">{outdatedText(l)}</p>
      <Btn className="min-h-11 justify-self-start sm:min-h-9" onClick={() => (onClose(), openUpdate())}>
        {tr("Zkontrolovat a aktualizovat")}
      </Btn>
    </div>
  );
}
