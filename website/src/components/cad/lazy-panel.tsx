"use client";

/**
 * Panel nebo okno, jehož program se stáhne až s prvním otevřením (VE28-11) – stránka při startu nese jen to, co je vidět hned.
 * V klidu po startu se `preloadPanels()` stáhnou všechny, takže otevření už nečeká a panely jdou otevřít i po výpadku sítě.
 * Když se část programu nestáhne ani opakovaně (opakuj-casti.mjs), panel ukáže zprávu s tlačítkem místo pádu stránky.
 */
import { useEffect, useState, type ComponentType } from "react";
import { tr } from "@/cad/i18n";
import { noteBug, quiet } from "@/cad/w28hlaseni/quiet";
import { Btn } from "./ui";

const loaders: (() => Promise<unknown>)[] = [];

export function lazyPanel<P extends object>(name: string, load: () => Promise<ComponentType<P>>): ComponentType<P> {
  let ready: ComponentType<P> | null = null;
  let running: Promise<void> | null = null;
  const start = () =>
    (running ??= load().then(
      (c) => void (ready = c),
      (e) => {
        running = null; // výpadek sítě: příště znovu
        throw e;
      },
    ));
  loaders.push(start);
  return function LazyPanel(props: P) {
    const [, redraw] = useState(0);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
      if (ready || failed) return;
      let alive = true;
      start().then(
        () => alive && redraw((n) => n + 1),
        (bug0) => {
          noteBug(bug0, `lazy-panel.${name}`);
          if (alive) setFailed(true);
        },
      );
      return () => void (alive = false);
    }, [failed]);
    if (ready) {
      const Panel = ready;
      return <Panel {...props} />;
    }
    if (!failed) return null;
    return (
      <div role="alert" data-lazy-failed={name} className="fixed left-1/2 top-1/3 z-[80] grid -translate-x-1/2 justify-items-center gap-2 rounded-lg border border-[#d5dbe3] bg-white p-4 text-[13px] text-[#272425] shadow-xl">
        {tr("Okno se nepodařilo načíst – zkontrolujte připojení k internetu.")}
        <Btn onClick={() => setFailed(false)}>{tr("Zkusit znovu")}</Btn>
      </div>
    );
  };
}

/** klid po startu: stáhnout panely jeden po druhém (nezdar nevadí, stáhnou se při otevření) */
export async function preloadPanels(): Promise<void> {
  for (const l of loaders) await l().catch((bug0) => quiet(bug0, "lazy-panel.preload", undefined));
}
