/// <reference lib="webworker" />
/** Vlákno systémové simulace (vlna 28, LT28-06): výpočet v čase neblokuje okno; nové zadání starý výpočet ukončí i s vláknem. */
import { loadLang, setLang } from "../i18n";
import { noteBug, sendBugsToPage } from "../w28hlaseni/quiet";
import type { Say } from "../w28tunel/request";
import type { PneuView } from "../w28pneu/view";
import { viewSystem, type SystemReq } from "./view";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
sendBugsToPage();
ctx.onmessage = async (e: MessageEvent<SystemReq>) => {
  const say = (m: Say<PneuView>) => ctx.postMessage(m);
  try {
    await loadLang(e.data.lang);
    setLang(e.data.lang);
    say({ out: viewSystem(e.data.cmd, e.data.width) });
  } catch (err) {
    noteBug(err, "system.worker");
    say({ error: err instanceof Error ? err.message : String(err) });
  }
};
