"use client";
/**
 * Štítek původu na stránce sdíleného odkazu (vlna 25, A10 – cad/share-origin.ts). Ukáže štítek, který odesílatel uvedl
 * (NATIVNÍ / S IMPORTEM / NEOVĚŘENO – jen jako „uvádí odesílatel“), a tlačítko Ověřit: deník zakázky z odkazu se přehraje
 * v čisté relaci (`zakázka ověřit`) a u odkazu z úložiště na webu se ověří podpis serveru. „NATIVNÍ – ověřeno přehráním“
 * se ukáže jen, když přehrání dá native a podpis (je-li) platí.
 */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import { originLabel } from "@/cad/provenance";
import { payloadOrigin, shareSignature, type ShareSignature } from "@/cad/share-origin";
import { reportGuiError } from "./gui-error-report"; // vlna 25 kolo 4 (gui, A19): chyby akcí GUI → hlášení

type State = { busy: boolean; verdict?: "native" | "imported" | "undetermined"; sig?: ShareSignature; text?: string };

export function ShareOriginBadge({ origin, storeId, run }: { origin?: string; storeId?: string; run: (text: string) => Promise<string> }) {
  const [st, setSt] = useState<State>({ busy: false });
  const claimed = payloadOrigin(origin);
  const verify = async () => {
    setSt({ busy: true });
    try {
      const out = await run("zakázka ověřit");
      // krátký protokol: `= Ln origin "…" verdict=…`; textový výstup: řádek `origin=… job=…`
      const m = /verdict=(native|imported|undetermined)\b/.exec(out) ?? /^\s*origin=(native|imported|undetermined)\s+job=/m.exec(out);
      const sig = storeId ? await shareSignature(storeId) : undefined;
      let verdict = (m?.[1] ?? "undetermined") as State["verdict"];
      // podpis serveru: neplatný podpis / jiný štítek než v obsahu = NEOVĚŘENO, i když přehrání prošlo
      if (verdict === "native" && sig?.signed && (!sig.valid || (origin && sig.origin !== origin))) verdict = "undetermined";
      const why = !m ? out.split("\n").find((l) => l.startsWith("✗")) ?? "" : "";
      setSt({ busy: false, verdict, ...(sig ? { sig } : {}), text: why });
    } catch (e) {
      setSt({ busy: false, verdict: "undetermined", text: (e as Error).message });
      reportGuiError("share.origin", e);
    }
  };
  const tone = (k?: string) => (k === "native" ? "border-[#9fd3ae] bg-[#eefaf1] text-[#1d6b34]" : k === "imported" ? "border-[#f0d28a] bg-[#fff8e6] text-[#7a5500]" : "border-[#cfd6de] bg-white text-[#4b5563]");
  const shown = st.verdict ?? null;
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2" data-testid="share-origin">
      {shown ? (
        <span className={`whitespace-nowrap rounded border px-1.5 py-0.5 font-medium ${tone(shown)}`} data-origin={shown}>
          {originLabel({ kind: shown, imports: shown === "imported" ? (claimed?.imports ?? []) : [] })}
        </span>
      ) : claimed ? (
        <span className={`whitespace-nowrap rounded border px-1.5 py-0.5 ${tone("claimed")}`} data-origin="claimed" title={tr("štítek uvádí odesílatel – platí až po ověření přehráním")}>
          {tr("uvádí: {0}", originLabel({ kind: claimed.kind, imports: claimed.imports }))}
        </span>
      ) : (
        <span className={`whitespace-nowrap rounded border px-1.5 py-0.5 ${tone()}`} data-origin="none">
          {tr("NEOVĚŘENO")}
        </span>
      )}
      {st.sig?.signed ? <span className="whitespace-nowrap text-[11px] text-[#6b7785]">{st.sig.valid ? tr("podpis serveru platí") : tr("podpis serveru NEPLATÍ ({0})", st.sig.why ?? "-")}</span> : null}
      {st.text ? <span className="max-w-[18rem] truncate text-[11px] text-[#9b1c1c]" title={st.text}>{st.text}</span> : null}
      <button type="button" disabled={st.busy || !claimed?.job} onClick={() => void verify()} title={claimed?.job ? tr("přehraje deník zakázky v čisté relaci a porovná model; ověří podpis serveru") : tr("dokument nemá zakázku – deník k přehrání chybí")} className="whitespace-nowrap rounded border border-[#cfd6de] bg-white px-2 py-0.5 hover:border-brand/50 disabled:opacity-50">
        {st.busy ? tr("Ověřuji…") : tr("Ověřit")}
      </button>
    </span>
  );
}
