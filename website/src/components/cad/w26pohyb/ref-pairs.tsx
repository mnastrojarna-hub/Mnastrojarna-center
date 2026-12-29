"use client";
/**
 * Vlna 26, N21-01: ruční přiřazení pohledu předlohy k pohledu / řezu / výřezu modelu v panelu Kontrola podle předlohy –
 * tentýž příkaz jako agent (`předloha pohled 1.2 = řez XZ Y=30`). Nespárované pohledy jsou vypsané napřed.
 */
import { useMemo, useState } from "react";
import { tr } from "@/cad/i18n";
import { referenceStore } from "@/cad/reference/store";
import type { CadDoc } from "@/cad/types";
import { evalNumText } from "@/cad/w25gui18/num-expr";
import { formulaCommitProps } from "@/components/cad/w25gui18/num-field";
import { cn } from "@/lib/cn";

const VIEWS: { v: string; l: () => string }[] = [
  { v: "přední", l: () => tr("přední") },
  { v: "horní", l: () => tr("horní") },
  { v: "levý", l: () => tr("levý") },
  { v: "pravý", l: () => tr("pravý") },
  { v: "zadní", l: () => tr("zadní") },
  { v: "spodní", l: () => tr("spodní") },
];
const PLANES = [
  { v: "XZ", ax: "Y" },
  { v: "YZ", ax: "X" },
  { v: "XY", ax: "Z" },
];

export function RefPairs({ doc, busy, act }: { doc: CadDoc; busy: boolean; act: (text: string) => Promise<void> }) {
  const views = useMemo(() => {
    const m = new Map<string, { n: number; un: boolean }>();
    for (const it of doc.refList?.items ?? []) {
      if (it.kind !== "dim" || !it.view || it.src !== "auto") continue;
      const v = m.get(it.view) ?? { n: 0, un: false };
      m.set(it.view, { n: v.n + 1, un: v.un || !!it.unpaired });
    }
    return [...m].map(([id, x]) => ({ id, ...x })).sort((a, b) => Number(b.un) - Number(a.un) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  }, [doc.refList]);
  const labels = (doc.reference ? referenceStore.get(doc.reference.id)?.extract.views : undefined) ?? [];
  const un = views.filter((v) => v.un);
  const [id, setId] = useState("");
  const [to, setTo] = useState("přední");
  const [coord, setCoord] = useState("");
  const [detail, setDetail] = useState(false);
  const [scale, setScale] = useState("");
  if (!views.length) return null;
  const cur = views.some((v) => v.id === id) ? id : views[0].id;
  const plane = PLANES.find((p) => `řez ${p.v}` === to);
  const badScale = !!scale.trim() && !/^\s*\d+([.,]\d+)?\s*:\s*\d+([.,]\d+)?\s*$/.test(scale);
  // souřadnice řezu přijme i vzorec (60/2, 23,5 i 23.5) – příkaz dostane výsledek
  const at = plane && coord.trim() ? evalNumText(coord) : null;
  const badCoord = !!at && !at.ok;
  const text = to === "nic" || to === "auto" ? to : `${detail ? "detail " : ""}${to}${plane && at?.ok ? ` ${plane.ax}=${at.value}` : ""}${scale.trim() ? ` ${scale.replace(/\s/g, "")}` : ""}`;
  const name = (v: string) => {
    const l = labels.find((x) => x.id === v)?.label;
    return l ? `${v} ${l}` : v;
  };
  const set = doc.reference?.pairs ?? {};
  return (
    <details data-ref-pairs open={un.length > 0 || undefined} className={cn("mt-2 rounded-md border p-2", un.length ? "border-amber-300 bg-amber-50/60" : "border-[#e3e8ee]")}>
      <summary className="cursor-pointer select-none py-1 font-semibold">{un.length ? tr("Nespárované pohledy předlohy: {0}", un.map((v) => name(v.id)).join(", ")) : tr("Přiřazení pohledů předlohy k modelu")}</summary>
      <p className="mt-1 text-[11px] leading-snug text-ink-700/70">{tr("Vyberte pohled předlohy a co mu v modelu odpovídá. Po přiřazení spusťte znovu 2. Kontrolní výkres a 3. Protokol.")}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <select data-ref-pair-view value={cur} onChange={(e) => setId(e.target.value)} className="min-h-8 rounded border border-[#cfd6de] bg-white px-1 py-1" aria-label={tr("Pohled předlohy")}>
          {views.map((v) => (
            <option key={v.id} value={v.id}>
              {`${v.un ? "⚠ " : ""}${name(v.id)} (${tr("kót {0}", v.n)})${set[v.id] ? ` · ${tr("ručně")}` : ""}`}
            </option>
          ))}
        </select>
        <span>=</span>
        <select data-ref-pair-to value={to} onChange={(e) => setTo(e.target.value)} className="min-h-8 rounded border border-[#cfd6de] bg-white px-1 py-1" aria-label={tr("Pohled nebo řez modelu")}>
          {VIEWS.map((v) => (
            <option key={v.v} value={v.v}>
              {v.l()}
            </option>
          ))}
          {PLANES.map((p) => (
            <option key={p.v} value={`řez ${p.v}`}>
              {tr("řez {0}", p.v)}
            </option>
          ))}
          <option value="nic">{tr("neporovnávat")}</option>
          <option value="auto">{tr("automaticky (zrušit přiřazení)")}</option>
        </select>
        {plane && <input data-ref-pair-coord value={coord} onChange={(e) => setCoord(e.target.value)} onBlur={formulaCommitProps(coord, setCoord).onBlur} placeholder={tr("{0} = (samo)", plane.ax)} aria-label={tr("Souřadnice roviny řezu {0}", plane.ax)} className={cn("min-h-8 w-24 rounded border px-2 py-1", badCoord ? "border-brand" : "border-[#cfd6de]")} />}
        {to !== "nic" && to !== "auto" && (
          <>
            <label className="flex min-h-8 items-center gap-1">
              <input data-ref-pair-detail type="checkbox" checked={detail} onChange={(e) => setDetail(e.target.checked)} />
              {tr("jen výřez (detail)")}
            </label>
            <input data-ref-pair-scale value={scale} onChange={(e) => setScale(e.target.value)} placeholder={tr("měřítko 2:1")} aria-label={tr("Vlastní měřítko pohledu předlohy")} className={cn("min-h-8 w-24 rounded border px-2 py-1", badScale ? "border-brand" : "border-[#cfd6de]")} />
          </>
        )}
        <button type="button" data-ref-pair-set disabled={busy || badScale || badCoord} onClick={() => void act(`předloha pohled ${cur} = ${text}`)} className="min-h-8 rounded-md bg-brand px-3 py-1 font-semibold text-white hover:bg-brand-600 disabled:opacity-40">
          {tr("Přiřadit")}
        </button>
      </div>
    </details>
  );
}
