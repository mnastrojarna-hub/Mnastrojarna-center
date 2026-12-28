"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { CAD_SAMPLE, SAMPLE_GROUPS, SAMPLE_POSTER, type SampleGroupId } from "@/content/cad-sample";
import type { Locale } from "@/i18n/config";
import type { SampleScene } from "./scene";

type State = "poster" | "loading" | "ready" | "failed";

/** Ukázková sestava: obrázek, po kliknutí 3D prohlížeč (three.js i model se stahují až tehdy). */
export function CadSample({ locale }: { locale: Locale }) {
  const t = CAD_SAMPLE[locale];
  const host = useRef<HTMLDivElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const scene = useRef<SampleScene | null>(null);
  const abort = useRef<AbortController | null>(null);
  const [state, setState] = useState<State>("poster");
  const [selected, setSelected] = useState<SampleGroupId | null>(null);
  const [explode, setExplode] = useState(0);

  const shut = () => {
    abort.current?.abort();
    scene.current?.dispose();
    scene.current = null;
  };
  useEffect(() => shut, []);

  const open = async () => {
    shut();
    const ctl = new AbortController();
    abort.current = ctl;
    setSelected(null);
    setExplode(0);
    setState("loading");
    try {
      const { openSample } = await import("./scene");
      const s = await openSample(host.current!, ctl.signal);
      if (ctl.signal.aborted) return s.dispose();
      scene.current = s;
      setState("ready");
    } catch {
      if (!ctl.signal.aborted) setState("failed");
    }
  };
  const close = () => {
    shut();
    setState("poster");
    requestAnimationFrame(() => start.current?.focus());
  };
  const pick = (id: SampleGroupId | null) => {
    setSelected(id);
    scene.current?.select(id);
  };
  const ready = state === "ready";
  const round = "grid h-11 w-11 place-items-center rounded-full border border-ink-700/15 bg-white text-xl leading-none text-ink-700 hover:border-ink-700/40";
  const chip = (on: boolean) => `min-h-11 shrink-0 rounded-full border px-4 text-left text-sm font-medium transition-colors lg:rounded-lg ${on ? "border-brand-600 bg-brand-600 text-white" : "border-ink-700/15 bg-white text-ink-700 hover:border-ink-700/40"}`;

  return (
    <section className="section container" aria-labelledby="cad-sample" data-cad-sample={state}>
      <h2 id="cad-sample" className="h-display text-4xl md:text-5xl">{t.title}</h2>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-ink-700/75">{t.text}</p>
      <div className={`mt-8 grid gap-4 ${ready ? "lg:grid-cols-[minmax(0,1fr)_17rem]" : ""}`}>
        <div className="relative h-[min(68vh,40rem)] min-h-[20rem] min-w-0 overflow-hidden rounded-2xl border border-ink-700/10 bg-gradient-to-b from-white to-steel-100">
          {!ready && (
            <Image src={SAMPLE_POSTER} alt={t.posterAlt} fill sizes="(min-width: 1440px) 1300px, 100vw" className={`object-contain p-2 transition-opacity ${state === "loading" ? "opacity-40" : ""}`} />
          )}
          <div ref={host} role="img" aria-label={t.canvas} hidden={state === "poster" || state === "failed"} className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing" />
          {(state === "poster" || state === "failed") && (
            <div className="absolute inset-x-0 bottom-5 flex flex-col items-center gap-3 px-4">
              {state === "failed" && <p role="alert" className="max-w-md rounded-lg bg-white/95 px-4 py-2 text-center text-sm text-ink-700 shadow">{t.failed}</p>}
              <button ref={start} type="button" onClick={open} className="btn-primary !bg-brand-600">{t.start}</button>
            </div>
          )}
          {state === "loading" && <p role="status" className="absolute inset-x-0 bottom-8 text-center font-medium text-ink-700">{t.loading}</p>}
          {ready && (
            <>
              <div className="absolute right-3 top-3 flex flex-col gap-2">
                <button type="button" className={round} onClick={close} aria-label={t.close} title={t.close}>×</button>
                <button type="button" className={round} onClick={() => scene.current?.zoom(0.8)} aria-label={t.zoomIn} title={t.zoomIn}>+</button>
                <button type="button" className={round} onClick={() => scene.current?.zoom(1.25)} aria-label={t.zoomOut} title={t.zoomOut}>−</button>
                <button type="button" className={round} onClick={() => scene.current?.reset()} aria-label={t.reset} title={t.reset}>↺</button>
              </div>
              <p className="pointer-events-none absolute bottom-3 left-4 right-4 text-sm text-ink-700/70">
                {window.matchMedia("(pointer: coarse)").matches ? t.hintTouch : t.hintMouse}
              </p>
            </>
          )}
        </div>
        {ready && (
          <div className="min-w-0">
            <label className="flex items-center gap-3 text-sm font-medium text-ink-700">
              {t.explode}
              <input type="range" min={0} max={100} value={explode} className="h-11 min-w-0 flex-1 accent-brand-600" onChange={(e) => { const v = Number(e.target.value); setExplode(v); scene.current?.explode(v / 100); }} />
            </label>
            <div role="group" aria-label={t.groupsLabel} className="mt-2 flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible">
              <button type="button" aria-pressed={!selected} className={chip(!selected)} onClick={() => pick(null)}>{t.whole}</button>
              {SAMPLE_GROUPS.map(({ id }) => (
                <button key={id} type="button" aria-pressed={selected === id} className={chip(selected === id)} onClick={() => pick(id)}>
                  {t.groups[id]} <span className={selected === id ? "text-white/80" : "text-ink-700/60"}>· {t.pieces(scene.current?.counts[id] ?? 0)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
