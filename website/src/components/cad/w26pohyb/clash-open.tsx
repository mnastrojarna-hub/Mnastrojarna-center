"use client";
/**
 * Vlna 26 N22-03 – neúplná kontrola kolizí v panelu: pokrytí v %, dvojice (u studie úseky) bez výsledku s důvodem,
 * „Pokračovat“ (počítá jen zbytek) a tabulka CSV. Stejná data jako `kolize pokračovat`, `pohyb pokračovat`, `kolize export`.
 */
import { useState } from "react";
import type { InterferenceStats } from "@/cad/asm-kernel";
import { leafLabel, entryClashes, nf } from "@/cad/clash-report";
import { tr } from "@/cad/i18n";
import type { MotionResult } from "@/cad/motion";
import { clearanceOf } from "@/cad/motion-clearance";
import type { CadDoc } from "@/cad/types";
import { clashCsv, coverageText, motionRows, openWhy, segWhy, staticRows, type ClashRow } from "@/cad/w26pohyb/clash-run";
import { RESUME_S, resumable } from "@/cad/w26pohyb/motion-open";
import { NumField } from "../w25gui18/num-field";
import type { ClashPanelEntry } from "../clash-view";

const btn = "min-h-9 rounded border border-[#cfd6de] bg-white px-2.5 text-[12px] hover:bg-[#f3f6f9] disabled:opacity-50";
const SHOWN = 30;

function saveCsv(doc: CadDoc, rows: ClashRow[]) {
  const url = URL.createObjectURL(new Blob([clashCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${doc.name}-kolize.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** statická kontrola: pokrytí a dvojice bez výsledku */
export function ClashOpen({ entry, doc, busy, onResume }: { entry: ClashPanelEntry; doc: CadDoc; busy: boolean; onResume: () => void }) {
  const st = (entry.res as { stats?: InterferenceStats }).stats;
  if (!st) return null;
  const n = st.openCount ?? 0;
  const open = st.open ?? [];
  return (
    <div data-clash-coverage={coverageText(st)} data-clash-open={n} className="mt-1.5 space-y-1 text-[11px]">
      <p className={open.length ? "rounded bg-[#fff4e5] px-2 py-1 leading-snug text-[#8a5300]" : "text-[#5b6776]"}>
        {tr("Pokrytí {0} z {1} dvojic", coverageText(st), st.pairs)}
        {n > 0 && tr(" – {0} dvojic nebylo zkontrolováno, výsledek není „bez kolizí“", n)}
      </p>
      {open.length > 0 && (
        <details data-clash-open-list>
          <summary className="cursor-pointer py-1 text-[#4a5664]">{tr("Dvojice bez výsledku ({0})", open.length)}</summary>
          <ul className="max-h-40 space-y-0.5 overflow-y-auto">
            {open.slice(0, SHOWN).map((o, i) => (
              <li key={i}>
                {leafLabel(doc, o.aPath)} × {leafLabel(doc, o.bPath)} <span className="text-[#8a95a3]">{openWhy(o.why)}</span>
              </li>
            ))}
            {open.length > SHOWN && <li className="text-[#8a95a3]">{tr("… a dalších {0} (celý seznam v tabulce CSV)", open.length - SHOWN)}</li>}
          </ul>
        </details>
      )}
      <div className="flex flex-wrap gap-1.5">
        {n > 0 && (
          <button type="button" data-clash-resume disabled={busy} onClick={onResume} className={btn}>
            {tr("Pokračovat v kontrole")}
          </button>
        )}
        <button type="button" data-clash-csv disabled={busy} onClick={() => saveCsv(doc, staticRows(doc, entryClashes(entry, doc), st))} className={btn}>
          {tr("Tabulka CSV")}
        </button>
      </div>
    </div>
  );
}

/** pohybová studie: neurčené úseky mezi polohami */
export function MotionOpen({ res, doc, busy, onResume, onStep }: { res: MotionResult; doc: CadDoc; busy: boolean; onResume: (seconds: number) => void; onStep: (i: number) => void }) {
  const [sec, setSec] = useState(RESUME_S);
  if (!res.collisionsChecked) return null;
  const open = clearanceOf(res).sweep?.open ?? [];
  const more = !!resumable(res);
  return (
    <div data-motion-open={open.length} className="space-y-1 text-[11px]">
      {open.length > 0 && (
        <details data-motion-open-list>
          <summary className="cursor-pointer py-1 text-[#4a5664]">{tr("Nepotvrzené úseky mezi polohami ({0})", open.length)}</summary>
          <ul className="max-h-40 space-y-0.5 overflow-y-auto">
            {open.slice(0, SHOWN).map((o, i) => (
              <li key={i}>
                <button type="button" data-motion-open-at={o.k0} onClick={() => onStep(o.k0)} className="w-full rounded px-1 py-1 text-left hover:bg-[#f3f6f9]">
                  {leafLabel(doc, [o.a])} × {leafLabel(doc, [o.b])} · {nf(o.t0, 3)}–{nf(o.t1, 3)} s{o.gap !== undefined ? ` · ${tr("mezera")} ${nf(o.gap, 3)} mm` : ""}
                  <span className="block text-[#8a95a3]">{segWhy(o.why)}</span>
                </button>
              </li>
            ))}
            {open.length > SHOWN && <li className="text-[#8a95a3]">{tr("… a dalších {0} (celý seznam v tabulce CSV)", open.length - SHOWN)}</li>}
          </ul>
        </details>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        {more && (
          <>
            <button type="button" data-motion-resume disabled={busy} onClick={() => onResume(sec)} className={btn}>
              {tr("Pokračovat v neurčených úsecích")}
            </button>
            <label className="flex items-center gap-1">
              {tr("nejvýš [s]")}
              <NumField data-motion-resume-s min={1} value={sec} onValue={setSec} className="min-h-9 w-16 rounded border border-[#cfd6de] px-1" />
            </label>
          </>
        )}
        <button type="button" data-motion-clash-csv disabled={busy} onClick={() => saveCsv(doc, motionRows(doc, res))} className={btn}>
          {tr("Kolize studie do CSV")}
        </button>
      </div>
    </div>
  );
}
