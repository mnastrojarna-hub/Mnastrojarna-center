/// <reference lib="webworker" />
/* Vlna 27 (UK27-08): list výkresu ukázky z hotových pohledů – vlastní vlákno, aby nečekal na jádro, které mezitím staví tělesa. */
import { loadLang, setLang, type CadLang } from "../i18n";
import type { DrawingMeta, DrawingOptions } from "../drawing";
import type { CadDoc } from "../types";
import { openSheets, replaySheet, type SheetFile } from "./sheets";
import { noteBug, sendBugsToPage } from "../w28hlaseni/quiet";

/** `bytes` = soubor pohledů (první zpráva), `ask` = dotaz na list */
export type ReadyAsk = { bytes: Uint8Array } | { ask: { id: number; lang: CadLang; doc: CadDoc; meta: DrawingMeta; opts: Partial<DrawingOptions> } };
const ctx = self as unknown as DedicatedWorkerGlobalScope;
let file: Promise<SheetFile> | null = null;
sendBugsToPage();
ctx.onmessage = async (e: MessageEvent<ReadyAsk>) => {
  if ("bytes" in e.data) {
    file = openSheets(e.data.bytes);
    file.catch((bug0) => { noteBug(bug0, "ready.worker"); }); // vadný soubor: odpoví až dotaz na list (null = počítá jádro)
    return;
  }
  const m = e.data.ask;
  try {
    await loadLang(m.lang);
    setLang(m.lang);
    ctx.postMessage({ id: m.id, res: file ? replaySheet(await file, m.doc, m.meta, m.opts) : null });
  } catch {
    ctx.postMessage({ id: m.id, res: null });
  }
};
