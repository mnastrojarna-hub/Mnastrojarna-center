"use client";
/**
 * Pruh okna omezeného odkazu (SO28): kdo ho poslal, co příjemce smí právě teď a kdo to může změnit. Listy výkresu jsou v odkazu
 * jako obraz – kreslí se jen přes `<img>`, kde skript z cizího SVG neběží.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { cadLocale, tr } from "@/cad/i18n";
import { copySharedLink } from "@/cad/w28omezeni/shield";
import { allowed, denyText, gateInfo, onDenied, onGate } from "@/cad/w28omezeni/gate";
import { rightsText, type SheetImage } from "@/cad/w28omezeni/rights";
import { leaveViewer } from "@/cad/w28omezeni/viewer";
import { Btn, Modal } from "../ui";
import { InfoBar } from "../w27oznameni/info-bars";

export type ViewerDoc = { url: string; from?: string; exp: number | null; sheets?: SheetImage[]; /** otevřít rovnou výkres */ drawing?: boolean };

export function ViewerBar({ view, onSave, onFlash }: { view: ViewerDoc | null; onSave: () => void; onFlash: (m: string) => void }) {
  const gate = useSyncExternalStore(onGate, gateInfo, () => null);
  const [sheets, setSheets] = useState(false);
  useEffect(() => {
    onDenied(onFlash);
    return () => onDenied(null);
  }, [onFlash]);
  useEffect(() => void (view?.drawing && setSheets(true)), [view]);
  // právo přidané nebo odebrané za běhu řekne samo
  const now = gate ? gate.rights.join(",") + (gate.silent ? "!" : "") + (gate.gone ? "x" : "") : "";
  const [told, setTold] = useState<string | null>(null);
  useEffect(() => {
    if (!view && !gateInfo()?.live) return setTold(null);
    if (told !== null && told !== now) onFlash(tr("Práva k odkazu se změnila – teď smíte: {0}", rightsText(gateInfo()?.rights ?? [])));
    setTold(now);
  }, [now, view, told, onFlash]);
  if (!gate) return null;
  const from = view?.from ?? (gate.live ? gate.from : undefined);
  const until = view?.exp ? tr("platí do {0}", new Date(view.exp).toLocaleDateString(cadLocale())) : tr("bez omezení platnosti");
  return (
    <>
      <InfoBar
        icon="share"
        data-viewer-bar={gate.rights.join(",") || "view"}
        title={gate.rights.length ? tr("Odkaz s omezením") : tr("Jen prohlížení")}
        short={<span>{`${gate.live ? ` · ${tr("živá relace")}` : ""}${from ? ` ${tr("od {0}", from)}` : ""}${gate.rights.length ? ` · ${tr("smíte: {0}", rightsText(gate.rights))}` : ""}`}</span>}
        buttons={
          <>
            {!!view?.sheets?.length && (
              <button type="button" data-viewer-sheets onClick={() => setSheets(true)} className="cad-zas-tl">
                {tr("Výkresy ({0})", view.sheets.length)}
              </button>
            )}
            {(view || gate.live) && allowed("save") && (
              <button type="button" data-viewer-save onClick={onSave} className="cad-zas-tl">
                {tr("Uložit kopii…")}
              </button>
            )}
            {view && allowed("share") && (
              <button type="button" data-viewer-copy onClick={() => void copySharedLink(view.url).then((ok) => onFlash(ok ? tr("Odkaz zkopírován ✓") : tr("Kopírování se nezdařilo.")))} className="cad-zas-tl">
                {tr("Kopírovat odkaz")}
              </button>
            )}
          </>
        }
        closeLabel={tr("Zavřít prohlížení")}
        onClose={() => leaveViewer()}
        details={
          <p>
            {tr("Model můžete otáčet, řezat, měřit a na zkoušku v něm mazat nebo kreslit; po zavření se to neuloží.")} {allowed("save") ? "" : denyText("save")} {view ? until : ""}
          </p>
        }
      />
      {sheets && view?.sheets && <SheetsModal sheets={view.sheets} onClose={() => setSheets(false)} />}
    </>
  );
}

function SheetsModal({ sheets, onClose }: { sheets: SheetImage[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [big, setBig] = useState(false);
  const s = sheets[Math.min(i, sheets.length - 1)];
  return (
    <Modal title={tr("Výkresy z odkazu")} icon="share" tone="file" onClose={onClose} width="max-w-5xl" footer={<Btn onClick={onClose}>{tr("Zavřít")}</Btn>}>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {sheets.length > 1 && sheets.map((x, k) => (
          <button key={k} type="button" aria-pressed={k === i} onClick={() => setI(k)} className={`rounded-full border px-2.5 py-1 text-[12px] max-sm:min-h-[40px] ${k === i ? "border-brand bg-brand text-white" : "border-[#cfd6de] bg-white"}`}>
            {x.name}
          </button>
        ))}
        <button type="button" aria-pressed={big} onClick={() => setBig((v) => !v)} className="rounded-full border border-[#cfd6de] bg-white px-2.5 py-1 text-[12px] max-sm:min-h-[40px]">
          {big ? tr("Celý list") : tr("Zvětšit")}
        </button>
      </div>
      <div className="max-h-[70vh] overflow-auto border border-[#cfd6de] bg-white">
        {/* eslint-disable-next-line @next/next/no-img-element -- obraz z odkazu, ne soubor webu */}
        <img data-viewer-sheet={i} src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(s.svg)}`} alt={s.name} draggable={false} onContextMenu={(e) => e.preventDefault()} style={{ width: big ? "250%" : "100%", maxWidth: "none", aspectRatio: `${s.w} / ${s.h}` }} />
      </div>
    </Modal>
  );
}
