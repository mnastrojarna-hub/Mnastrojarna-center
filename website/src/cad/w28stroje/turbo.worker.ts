/// <reference lib="webworker" />
/** Vlákno točivých strojů (vlna 28, SI28-08): výpočet neblokuje okno; nové zadání starý výpočet ukončí i s vláknem. */
import { loadLang, setLang } from "../i18n";
import { noteBug, sendBugsToPage } from "../w28hlaseni/quiet";
import type { Say } from "../w28tunel/request";
import { viewTurbo, type TurboReq, type TurboView } from "./view";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
sendBugsToPage();
ctx.onmessage = async (e: MessageEvent<TurboReq>) => {
  const say = (m: Say<TurboView>) => ctx.postMessage(m);
  try {
    await loadLang(e.data.lang);
    setLang(e.data.lang);
    say({ out: viewTurbo(e.data) });
  } catch (err) {
    noteBug(err, "turbo.worker");
    say({ error: err instanceof Error ? err.message : String(err) });
  }
};
