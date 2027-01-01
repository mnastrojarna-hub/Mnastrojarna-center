/// <reference lib="webworker" />
/** Vlákno pneumatiky (vlna 28, LT28-03): výpočet v čase neblokuje okno; nové zadání starý výpočet ukončí i s vláknem. */
import { loadLang, setLang } from "../i18n";
import { noteBug, sendBugsToPage } from "../w28hlaseni/quiet";
import type { Say } from "../w28tunel/request";
import { viewPneu, type PneuReq, type PneuView } from "./view";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
sendBugsToPage();
ctx.onmessage = async (e: MessageEvent<PneuReq>) => {
  const say = (m: Say<PneuView>) => ctx.postMessage(m);
  try {
    await loadLang(e.data.lang);
    setLang(e.data.lang);
    say({ out: viewPneu(e.data.cmd, e.data.width) });
  } catch (err) {
    noteBug(err, "pneu.worker");
    say({ error: err instanceof Error ? err.message : String(err) });
  }
};
