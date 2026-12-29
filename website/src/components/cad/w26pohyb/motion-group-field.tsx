"use client";
/** Vlna 26 N22-04 – kolize pohybu jen ve skupině dílů: výběr zaškrtnutím, díly spojené vazbami doplní cad/w26pohyb/motion-group.ts */
import { useState } from "react";
import { tr } from "@/cad/i18n";
import type { CadDoc, MotionStudy } from "@/cad/types";
import { groupLines, groupOf } from "@/cad/w26pohyb/motion-group";

export function MotionGroupField({ doc, study, onStudy }: { doc: CadDoc; study: MotionStudy; onStudy: (s: Partial<MotionStudy>) => void }) {
  const [open, setOpen] = useState(!!study.group?.length);
  const [q, setQ] = useState("");
  const picked = new Set(study.group ?? []);
  const all = groupOf(doc, study);
  const comps = (doc.components ?? []).filter((c) => !c.hidden && (!q || c.name.toLowerCase().includes(q.toLowerCase())));
  const set = (ids: string[]) => onStudy({ group: ids.length ? ids : undefined });
  return (
    <div data-motion-group={all?.size ?? 0} className="space-y-1">
      <label className="flex min-h-9 items-center gap-2">
        <input
          type="checkbox"
          data-motion-group-on
          className="accent-[#E03930]"
          checked={open}
          onChange={(e) => {
            setOpen(e.target.checked);
            if (!e.target.checked) set([]);
          }}
        />
        {tr("Kolize jen ve skupině dílů")}
      </label>
      {open && (
        <div className="space-y-1 pl-5">
          {(doc.components?.length ?? 0) > 12 && (
            <input data-motion-group-find value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Najít díl")} className="min-h-9 w-full rounded border border-[#cfd6de] px-2 text-[12px]" />
          )}
          <ul className="max-h-48 overflow-y-auto rounded border border-[#e3e8ee]">
            {comps.map((c) => (
              <li key={c.id}>
                <label className="flex min-h-9 items-center gap-2 px-2 text-[12px] hover:bg-[#f3f6f9]">
                  <input
                    type="checkbox"
                    data-motion-group-comp={c.name}
                    className="accent-[#E03930]"
                    checked={picked.has(c.id)}
                    onChange={(e) => set(e.target.checked ? [...picked, c.id] : [...picked].filter((x) => x !== c.id))}
                  />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  {all?.has(c.id) && !picked.has(c.id) && <span className="text-[10.5px] text-[#5b6776]">{tr("doplněno vazbou")}</span>}
                </label>
              </li>
            ))}
          </ul>
          {groupLines(doc, study).map((l, i) => (
            <p key={i} data-motion-group-note className="text-[11px] leading-snug text-[#4a5664]">
              {l.trim()}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
