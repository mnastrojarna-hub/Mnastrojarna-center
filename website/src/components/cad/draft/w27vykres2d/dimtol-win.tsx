"use client";
/** Okno Tolerance kóty (DD27-13): stejné zadání jako ve výkresu z modelu (TolEdit), nahoře je vidět, co bude na výkresu. */
import { useEffect, useRef, useState } from "react";
import type { DDimension } from "@/cad/draft/annot/types";
import { layerLocked } from "@/cad/draft/layers";
import type { DraftModel } from "@/cad/draft/model";
import { UNITS } from "@/cad/draft/units";
import { dimLook, readDimTol } from "@/cad/draft/w27vykres2d/dim-tol2d";
import { tr } from "@/cad/i18n";
import { devTol, dimTolDeviations, fmtDimTol, type DimTol } from "@/cad/w27znacky/tolerance";
import { cn } from "@/lib/cn";
import { TolEdit } from "../../w27vykres/tol-edit";
import { Win2D, WIN_BTN, WIN_OK, WIN_WARN } from "./win2d";

const n4 = (v: number) => +v.toFixed(4);
const same = (a: DimTol | null, b: DimTol | null) => JSON.stringify(a) === JSON.stringify(b);

export function DimTolWin({ model, list, sel, onApply, onText, onClose }: { model: DraftModel; list: readonly { id: string; type: string }[]; sel: string[]; /** dá kótám toleranci (zápis, nebo „bez“); vrací chybu */ onApply: (ids: string[], value: string) => Promise<string | null>; /** úprava textu kóty */ onText: (id: string) => void; onClose: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  // „+0,1 / −0,1“ je v DWG totéž co ±0,1; dokud uživatel nevybere jinou kótu, zůstane mu zvolený způsob zadání
  const sent = useRef<{ key: string; tol: DimTol } | null>(null);
  // klik vedle nebo provedený příkaz výběr zruší – okno zůstane u poslední kóty
  const last = useRef<string[]>([]);
  // malý telefon: po volbě způsobu zadání se pole posunou do dohledu
  const body = useRef<HTMLDivElement>(null);
  const kindRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const k = body.current?.querySelector('[data-dw-volba="tol-kind"] [aria-pressed="true"]')?.getAttribute("data-v") ?? undefined;
    if (kindRef.current !== undefined && k !== kindRef.current) [...(body.current?.querySelectorAll("[data-dw-num]") ?? [])].at(-1)?.scrollIntoView({ block: "nearest" });
    kindRef.current = k;
  });
  const dims = list.filter((e) => e.type === "dimension") as unknown as DDimension[];
  const now = sel.filter((id) => dims.some((d) => d.id === id));
  if (now.length) last.current = now;
  const ids = last.current.filter((id) => dims.some((d) => d.id === id));
  const e = dims.find((d) => d.id === ids[0]);
  const title = tr("Tolerance kóty");
  const done = (
    <button type="button" className={WIN_OK} onClick={onClose} data-dimtol-ok>
      {tr("Hotovo")}
    </button>
  );
  if (!e)
    return (
      <Win2D id="dimtol" title={title} icon="dimTol" onClose={onClose}>
        <p className="text-[14px]" data-dimtol-pick>{tr("Klikněte ve výkresu na kótu, která má mít toleranci.")}</p>
      </Win2D>
    );
  const foot = (
    <>
      <button type="button" className={WIN_BTN} onClick={() => onText(e.id)} data-dimtol-text>
        {tr("Upravit text")}
      </button>
      {done}
    </>
  );
  const locked = ids.every((id) => layerLocked(model, dims.find((d) => d.id === id)!.layer));
  const key = ids.join(" ");
  const r = readDimTol(model, e);
  const s = sent.current;
  const kept = s && s.key === key && s.tol.kind === "dev" && same(devTol(s.tol.upper, s.tol.lower).tol ?? null, r.tol);
  const tol = kept ? s.tol : r.tol;
  const look = dimLook(model, e);
  const dev = r.tol && !r.angular ? dimTolDeviations(r.tol, r.nominal) : null;
  const unit = r.angular ? "°" : model.vars.units === "unitless" ? "mm" : UNITS[model.vars.units].label;
  const mm = unit === "mm";
  const apply = async (t: DimTol | null) => {
    sent.current = t ? { key, tol: t } : null;
    setErr(await onApply(ids, t ? fmtDimTol(t) : "bez"));
  };
  return (
    // na telefonu je náhled v záhlaví: v krátkém listu by při vyplňování odjel z dohledu
    <Win2D id="dimtol" title={title} icon="dimTol" onClose={onClose} footer={foot} extra={<Look look={look} className="px-2 text-[17px] sm:hidden" />}>
      <Look look={look} className="mb-2 min-h-[52px] px-2 text-[24px] max-sm:hidden" />
      <div ref={body} className="flex flex-col">
      <p className="mb-2 text-[12.5px] max-sm:order-last max-sm:mb-0 max-sm:mt-2" data-dimtol-info>
        {ids.length > 1 ? tr("Kót: {0}, tolerance bude na všech.", ids.length) : tr("Kóta {0}", e.id)}
        {dev && ` · ${tr("vyrobit od {0} do {1}", fmt(r.nominal + dev.lower), fmt(r.nominal + dev.upper))}`}
      </p>
      {locked && <p className={WIN_WARN}>{tr("Hladina „{0}“ je zamčená – odemkněte ji, pak půjde tolerance změnit.", e.layer)}</p>}
      {!locked && <TolEdit tol={tol} nominal={r.angular ? 0 : r.nominal} unit={unit} kinds={r.angular ? ["none", "sym", "dev"] : mm ? undefined : ["none", "sym", "dev", "limits"]} onChange={(t) => void apply(t)} />}
      {err && <p role="alert" className="cad-dw-chyba" data-dimtol-err>{err}</p>}
      </div>
    </Win2D>
  );
}
function Look({ look, className }: { look: ReturnType<typeof dimLook>; className: string }) {
  return (
    <div className={cn("flex shrink-0 items-center justify-center rounded-lg border border-[#d3cfd0] bg-white font-semibold text-[#272425]", className)} data-dimtol-look aria-label={tr("Náhled kóty")}>
      <span>{look.main}</span>
      {look.up !== undefined && (
        <span className="ml-0.5 flex flex-col text-[0.62em] leading-[1.15]">
          <span>{look.up}</span>
          <span>{look.lo}</span>
        </span>
      )}
    </div>
  );
}
const fmt = (v: number) => fmtDimTol({ kind: "sym", v: n4(v) }).slice(1);
