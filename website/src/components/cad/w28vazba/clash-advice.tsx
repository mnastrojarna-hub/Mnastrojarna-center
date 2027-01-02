"use client";
/** ZV28-05: u kolize v panelu „Proč a jak opravit“ – příčina, plochy a rada vyzkoušená na přesných tělesech; Provést ji zapíše. */
import { useState } from "react";
import { cad } from "@/cad/client";
import { pathA, pathB, type ClashGroup } from "@/cad/clash-report";
import type { ClashDetail } from "@/cad/clash-class";
import { tr } from "@/cad/i18n";
import type { CadDoc } from "@/cad/types";
import { adviceLines, causeText, fixCommands, fixText } from "@/cad/w28vazba/kolize-text";
import type { ClashAdvice } from "@/cad/w28vazba/kolize-typ";

const pair = (x: ClashDetail) => ({ a: x.a, b: x.b, volume: x.volume, aPath: pathA(x), bPath: pathB(x) });

export function ClashAdviceBox({ g, doc, known, onRun }: { g: ClashGroup; doc: CadDoc; /** všechny dvojice kontroly */ known: readonly ClashDetail[]; /** provede příkazy rady a kontrolu zopakuje */ onRun?: (text: string) => void }) {
  const [state, setState] = useState<"off" | "busy" | "none" | { a: ClashAdvice; doc: CadDoc }>("off");
  const ask = () => {
    setState("busy");
    cad.clashAdvice(doc, [pair(g.items[0])], known.map(pair)).then((l) => setState(l[0] ? { a: l[0], doc } : "none"), () => setState("none"));
  };
  if (state === "off" || state === "busy")
    return (
      <button type="button" data-clash-why disabled={state === "busy"} onClick={ask} className="mt-0.5 min-h-7 rounded border border-[#cfd6de] px-1.5 py-0.5 text-[10.5px] hover:bg-white disabled:opacity-60">
        {state === "busy" ? tr("Hledám příčinu a zkouším opravu…") : tr("Proč a jak opravit")}
      </button>
    );
  if (state === "none") return <p data-clash-why-none className="mt-0.5 text-[10.5px] leading-snug text-[#7a5600]">{tr("Příčinu se nepodařilo určit – podívej se na místo průniku.")}</p>;
  const { a } = state;
  // poznámky rady („pozor: …“) a věta, že posun nestačí, jsou stejné jako v textu
  const notes = adviceLines(doc, a).slice(a.fixes.length + 1);
  return (
    <div data-clash-advice={a.cause} className="mt-1 space-y-1 border-l-2 border-[#9fb3c8] pl-2 text-[11px] leading-snug">
      <p className="font-medium">{tr("nejspíš: {0}", causeText(a))}</p>
      {a.fixes.map((f, i) => {
        const cmd = fixCommands(doc, f);
        return (
          <div key={i} data-clash-fix={f.kind} className="flex items-start gap-1.5">
            <span className="min-w-0 flex-1">{i ? `${tr("nebo")} ` : ""}{fixText(doc, f)}</span>
            {cmd.length > 0 && onRun && (
              <button type="button" data-clash-fix-run disabled={state.doc !== doc} title={cmd.join("\n")} onClick={() => onRun(`${cmd.join("\n")}\nkolize`)} className="min-h-7 shrink-0 rounded border border-[#cfd6de] bg-white px-1.5 text-[10.5px] hover:bg-[#f3f6f9] disabled:opacity-50">
                {tr("Provést")}
              </button>
            )}
          </div>
        );
      })}
      {a.fixes.length > 0 && <p className="text-[10.5px] text-[#5b6776]">{tr("Vyzkoušeno: po opravě se tyhle dva díly neprotínají.")}</p>}
      {notes.map((t) => <p key={t} className="text-[10.5px] text-[#7a5600]">{t.trim()}</p>)}
    </div>
  );
}
