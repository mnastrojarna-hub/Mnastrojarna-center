"use client";
/**
 * Vlna 26 (M26-01): odkaz z OBRÁZKU QR kódu – soubor, fotka z telefonu (výběr nabídne fotoaparát) nebo Ctrl+V / Vložit
 * ze schránky. Tentýž dekodér jako agent (w26gui/qr-image.ts); obrázek neopustí prohlížeč.
 */
import { tr } from "@/cad/i18n";
import { decodeQrImage } from "@/cad/w26gui/qr-image";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { CadIcon } from "./cad-icons";
import { quiet } from "@/cad/w28hlaseni/quiet";

export async function qrTextOf(f: Blob): Promise<string | null> {
  const bmp = await createImageBitmap(f);
  // velkou fotku stačí číst zmenšenou; když kód v záběru vyjde moc malý, zkusit plné rozlišení
  for (const max of [1400, 4000]) {
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return null;
    g.fillStyle = "#fff"; // průhledné pozadí = bílé
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height);
    const t = decodeQrImage({ data: d.data, width: c.width, height: c.height } as never);
    if (t) return t;
    if (k === 1) break;
  }
  return null;
}

/** tlačítko „Obrázek QR kódu“; `paste` = obrázek vložený do okna (Ctrl+V) se čte také */
export function QrPick({ onText, onError, paste, className }: { onText: (text: string) => void; onError: (msg: string) => void; paste?: boolean; className?: string }) {
  const inp = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const take = async (f: Blob | null | undefined) => {
    if (!f) return;
    setBusy(true);
    const t = await qrTextOf(f).catch((bug0) => quiet(bug0, "qr-pick.t", null));
    setBusy(false);
    if (t) onText(t);
    else onError(tr("V obrázku není čitelný QR kód – vyfoťte ho zblízka, rovně a celý i s bílým okrajem, nebo vložte odkaz."));
  };
  const takeRef = useRef(take);
  takeRef.current = take;
  useEffect(() => {
    if (!paste) return;
    const on = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
      if (!f) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      void takeRef.current(f);
    };
    window.addEventListener("paste", on, true);
    return () => window.removeEventListener("paste", on, true);
  }, [paste]);
  return (
    <>
      <button type="button" disabled={busy} data-qr-pick onClick={() => inp.current?.click()} title={tr("Vybere obrázek nebo fotku QR kódu a přečte z ní odkaz (jde i Ctrl+V)")} className={cn("inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#d5dbe2] bg-white px-3 py-1.5 font-medium text-[#26303b] hover:border-brand/50 hover:text-brand disabled:opacity-50 max-md:min-h-[44px]", className)}>
        <CadIcon name="open" className="h-4 w-4" />
        {busy ? tr("Čtu QR kód…") : tr("Obrázek QR kódu…")}
      </button>
      <input
        ref={inp}
        type="file"
        accept="image/*"
        className="hidden"
        data-qr-file
        aria-label={tr("Obrázek QR kódu…")}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          void take(f);
        }}
      />
    </>
  );
}
