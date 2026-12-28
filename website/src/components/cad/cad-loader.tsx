"use client";

import "./w28jmeno/old-keys"; // první: ostatní moduly už čtou nové klíče
import { setLang, tr, type CadLang } from "@/cad/i18n";
import dynamic from "next/dynamic";
import { NumKeysBar } from "./w26pohyb/num-keys";
import { PageBoundary, PageWatch } from "./w28hlaseni/page-watch";

const CadApp = dynamic(() => import("./cad-app").then((m) => m.CadApp), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 grid place-items-center bg-white">
      <span className="h-10 w-10 animate-spin rounded-full border-2 border-ink-700/10 border-t-brand" />
    </div>
  ),
});

/** Jazyk se nastaví před načtením aplikace (modulová proměnná), takže se všechny texty vykreslí rovnou správně. */
export function CadLoader({ lang = "cs" }: { lang?: CadLang }) {
  setLang(lang);
  return (
    <>
      <PageWatch />
      <PageBoundary>
        <CadApp />
      </PageBoundary>
      <NumKeysBar />
      <noscript>{tr("Mnástrojárna CAD vyžaduje JavaScript.")}</noscript>
    </>
  );
}
