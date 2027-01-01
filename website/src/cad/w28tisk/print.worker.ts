/// <reference lib="webworker" />
/** Vlákno přípravy 3D tisku (vlna 28, 3T28-01): výpočet neblokuje okno; nové zadání starý výpočet ukončí i s vláknem. */
import { loadLang, setLang } from "../i18n";
import { noteBug, sendBugsToPage } from "../w28hlaseni/quiet";
import type { Say } from "../w28tunel/request";
import { PrintError } from "./parse";
import { viewPrint, type PrintReq, type PrintView } from "./view";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
sendBugsToPage();
ctx.onmessage = async (e: MessageEvent<PrintReq>) => {
  const say = (m: Say<PrintView>, move: Transferable[] = []) => ctx.postMessage(m, move);
  try {
    await loadLang(e.data.lang);
    setLang(e.data.lang);
    const out = viewPrint(e.data);
    say({ out }, [out.map.v.buffer, out.map.n.buffer, out.map.c.buffer, out.map.g.buffer] as Transferable[]);
  } catch (err) {
    if (!(err instanceof PrintError)) noteBug(err, "print.worker");
    say({ error: err instanceof Error ? err.message : String(err) });
  }
};
