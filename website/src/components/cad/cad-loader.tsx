"use client";

import "./w28jmeno/old-keys"; // první: ostatní moduly už čtou nové klíče
import { getLang, loadLang, setLang, type CadLang } from "@/cad/i18n";
import dynamic from "next/dynamic";
import { NumKeysBar } from "./w26pohyb/num-keys";
import { PageBoundary, PageWatch } from "./w28hlaseni/page-watch";
import { quiet } from "@/cad/w28hlaseni/quiet";
import { partUrls } from "@/cad/w28start/part-urls";

// slovník dřív než aplikace: část textů se překládá už při načtení modulů
const loadApp = () => {
  // vlákno jádra si svůj malý program stáhne souběžně se stránkou: jeho start jinak čeká, až se stránka celá spustí a vykreslí
  // (přes vteřinu s volnou linkou). OpenCascade (5 MB) začne stahovat hned po programu stránky – w28rychlost/warm-start.ts
  void import("@/cad/client").then((m) => m.cad.prepare()).catch((bug0) => quiet(bug0, "cad-loader.prepare", undefined));
  return loadLang(getLang()).then(() => import("./cad-app")).then((m) => m.CadApp);
};
const CadApp = dynamic(loadApp, {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 grid place-items-center bg-white">
      <span className="h-10 w-10 animate-spin rounded-full border-2 border-ink-700/10 border-t-brand" />
    </div>
  ),
});

/** v HTML je dřív než slovník – natvrdo, ať se stránka po načtení neliší */
const NO_SCRIPT: Record<CadLang, string> = { cs: "Mnástrojárna CAD vyžaduje JavaScript.", en: "Mnástrojárna CAD requires JavaScript.", de: "Mnástrojárna CAD benötigt JavaScript." };

/** Jazyk se nastaví před načtením aplikace (modulová proměnná), takže se všechny texty vykreslí rovnou správně. */
export function CadLoader({ lang = "cs" }: { lang?: CadLang }) {
  setLang(lang);
  const core = partUrls(process.env.NEXT_PUBLIC_WASM_DILY);
  return (
    <>
      {/* první část jádra se stahuje už s HTML, ne až ji po dvou vteřinách požádá výpočetní vlákno (VE28-11) */}
      {core && <link rel="preload" as="fetch" crossOrigin="anonymous" href={core.one} />}
      <PageWatch />
      <PageBoundary>
        <CadApp />
      </PageBoundary>
      <NumKeysBar />
      <noscript>{NO_SCRIPT[lang]}</noscript>
    </>
  );
}
