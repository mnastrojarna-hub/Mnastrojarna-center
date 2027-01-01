"use client";
/** Závěr výpočtu (vlna 28, SI28-14): vyhovuje, vyhovuje s výhradou, nevyhovuje a proč, nebo neposouzeno. */
import { tr } from "@/cad/i18n";
import type { Verdict } from "@/cad/w28potrubi/text";
import { proofsOf, type CalcKind, type Proof } from "@/cad/w28protokol/proof";

export function VerdictBox({ v, mark }: { v: Verdict; mark?: Record<string, string> }) {
  const look = { ok: "border-emerald-300 bg-emerald-50 text-emerald-900", bad: "border-brand/40 bg-brand/10 text-brand-600", warn: "border-amber-300 bg-amber-50 text-amber-900", open: "border-[#cfd6de] bg-[#eef2f6] text-[#26303b]" }[v.state];
  const [head, ...rest] = v.text.split(": ");
  return (
    <div role="status" data-verdict={v.state} {...mark} className={`mt-2 rounded border px-2 py-1.5 text-[12px] leading-snug ${look}`}>
      <b>{head}</b>
      {rest.length > 0 && <span className="block">{rest.join(": ")}</span>}
    </div>
  );
}

const TONE: Record<Proof["state"], string> = { verified: "bg-emerald-600 text-white", outside: "bg-amber-500 text-black", unverified: "bg-[#5b6776] text-white" };
/** protokol ověřeného výsledku (LT28-01): stav je vidět hned, nejistota, rozsah a předpoklady po rozbalení */
export function ProofBox({ proof, dim }: { proof: readonly Proof[]; /** výsledek se právě přepočítává */ dim?: boolean }) {
  return (
    <div data-proof className={`mt-1.5 space-y-1 ${dim ? "opacity-50" : ""}`} aria-label={tr("Ověření výpočtu")} role="group">
      {proof.map((p) => (
        <details key={p.calc} data-proof-calc={p.calc} data-proof-state={p.state} className="rounded border border-[#dde3ea] bg-white text-[12px]">
          <summary className="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-0.5 px-2 py-1 leading-snug max-sm:min-h-[44px]">
            <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ${TONE[p.state]}`}>{p.head}</span>
            <span className="min-w-0 flex-1 text-[#26303b]">{p.title}</span>
            <span aria-hidden className="text-[#5b6776]">▾</span>
          </summary>
          <dl className="border-t border-[#edf1f5] px-2 py-1 leading-snug">
            {p.rows.map(([a, b]) => (
              <div key={a} className="py-0.5">
                <dt className="inline text-[#5b6776]">{a}: </dt>
                <dd className="inline break-words text-[#26303b]">{b}</dd>
              </div>
            ))}
          </dl>
        </details>
      ))}
    </div>
  );
}
/** protokol ze strojového řádku výsledku */
export const ProofOf = ({ kind, kv }: { kind: CalcKind; kv: string }) => <ProofBox proof={proofsOf(kind, kv)} />;
