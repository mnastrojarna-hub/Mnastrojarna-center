"use client";

import { tr } from "@/cad/i18n";
import { encodeQr, qrDrawCanvas, qrSvg, QrTooLong, type QrCode } from "@/cad/qr";
import { useEffect, useMemo, useRef, useState } from "react";
import { Btn } from "./ui";

const fileBase = (name: string) => `qr-${name.replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "odkaz"}`;

function save(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * QR kód sdíleného odkazu (rozhodnutí majitele, plán kap. 11.7): vlastní kodér (bajtový režim, úroveň M), náhled na plátně,
 * stažení PNG a SVG. Odkaz delší, než QR pojme, se neořízne – dialog řekne proč a co zvolit.
 */
export function ShareQr({ url, name, onUsed }: { url: string; name: string; onUsed?: () => void }) {
  const res = useMemo((): { q: QrCode } | { err: string } => {
    try {
      return { q: encodeQr(url, "M") };
    } catch (e) {
      if (e instanceof QrTooLong) return { err: tr("Odkaz má {0} znaků – do QR kódu se nevejde (nejvýš 2 331). Zvolte krátký odkaz (úložiště).", url.length) };
      return { err: (e as Error).message };
    }
  }, [url]);
  const [note, setNote] = useState<string | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if ("q" in res && cv.current) qrDrawCanvas(res.q, cv.current, 4);
  }, [res]);
  if ("err" in res)
    return (
      <p className="rounded border border-[#e9d9a6] bg-[#fffaf0] px-2 py-1.5 text-[11.5px] text-[#8a6d1f]" data-share-qr="too-long">
        {res.err}
      </p>
    );
  const q = res.q;
  const png = () => {
    onUsed?.();
    const c = document.createElement("canvas");
    qrDrawCanvas(q, c, 10);
    c.toBlob((b) => b && save(`${fileBase(name)}.png`, b), "image/png");
  };
  const svg = () => {
    onUsed?.();
    save(`${fileBase(name)}.svg`, new Blob([qrSvg(q, { px: (q.size + 8) * 10 })], { type: "image/svg+xml" }));
  };
  // vlna 26 (M26-01): obrázek rovnou do schránky – vložit do chatu agenta / e-mailu
  const copyPng = async () => {
    onUsed?.();
    const c = document.createElement("canvas");
    qrDrawCanvas(q, c, 10);
    try {
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob! })]);
      setNote(tr("Obrázek zkopírován ✓"));
    } catch {
      setNote(tr("Prohlížeč obrázek do schránky nepustil – použijte Stáhnout PNG."));
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3" data-share-qr={q.version}>
      <canvas ref={cv} role="img" aria-label={tr("QR kód odkazu")} data-qr-text={url} className="h-[132px] w-[132px] rounded border border-[#e3e8ee] bg-white [image-rendering:pixelated]" />
      <div className="min-w-[12rem] flex-1 space-y-2 text-[11.5px] text-[#6b7785]">
        <p>{tr("Naskenujte telefonem – odkaz se otevře v prohlížeči. QR kód lze vytisknout nebo vložit do dokumentu.")}</p>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={png} title={tr("Stáhne QR kód jako obrázek PNG")}>
            {tr("Stáhnout PNG")}
          </Btn>
          <Btn onClick={() => void copyPng()} title={tr("Zkopíruje obrázek QR kódu do schránky (vložit do chatu, e-mailu, dokumentu)")}>
            {tr("Kopírovat obrázek")}
          </Btn>
          <Btn onClick={svg} title={tr("Stáhne QR kód jako vektorový SVG (pro tisk)")}>
            {tr("Stáhnout SVG")}
          </Btn>
        </div>
        {note && <p data-share-qr-note role="status">{note}</p>}
      </div>
    </div>
  );
}
