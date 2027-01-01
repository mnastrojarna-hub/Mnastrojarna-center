"use client";
/** Velká ukázka z úvodní obrazovky (motor, motorka) ve 3D prohlížečce přes celé okno. Zavře ji křížek, Esc i zavření prohlížečky. */
import { useEffect, useRef } from "react";
import { getLang, tr } from "@/cad/i18n";
import type { StartSample } from "@/cad/w28motor/start-samples";
import { CadSample } from "../cad-sample";

export default function SampleDialog({ sample, onClose }: { sample: StartSample; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={sample.label} data-sample-dialog={sample.id} onCancel={(e) => { e.preventDefault(); onClose(); }} onKeyDown={(e) => e.stopPropagation()} className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-white p-0 text-ink-700">
      <button type="button" onClick={onClose} className="fixed right-3 top-3 z-10 min-h-11 rounded-full border border-ink-700/15 bg-white px-4 font-medium shadow">{tr("Zavřít")}</button>
      <CadSample locale={getLang()} sample={sample.sample} auto cutAt={sample.cut} onClose={onClose} />
    </dialog>
  );
}
