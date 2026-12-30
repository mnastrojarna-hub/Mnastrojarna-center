"use client";
/** Závěr výpočtu (vlna 28, SI28-14): vyhovuje, vyhovuje s výhradou, nevyhovuje a proč, nebo neposouzeno. */
import type { Verdict } from "@/cad/w28potrubi/text";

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
