/**
 * Vlna 27 (UK27-08): výkres otevřené ukázky z hotových pohledů. Soubor .mnv se stáhne hned po otevření ukázky, na pozadí; jiný model nebo
 * list, který hotové pohledy nepokrývají, počítá jádro jako u každé sestavy (průběh s procenty ukazuje compute-chip.tsx).
 */
import { getLang } from "../i18n";
import type { DrawingMeta, DrawingOptions, DrawingResult } from "../drawing";
import type { CadDoc } from "../types";
import type { ReadyAsk } from "./ready.worker";
import { noteBug, watched } from "../w28hlaseni/quiet";

export const sheetsUrl = (file: string) => `/cad/ukazky/${file}.mnv`;
/** ukázky s hotovými pohledy výkresu: název dokumentu → název souboru; pohledy se použijí, jen když sedí otisk celého modelu */
const FILES: Readonly<Record<string, string>> = { "Postupový nástroj – Držák snímače": "postupovy-nastroj", "Převodovka se šikmými zuby i = 9": "prevodovka" };

let worker: Worker | null = null;
let failed = new Set<string>();
let current = "";
let seq = 0;
const wait = new Map<number, (r: DrawingResult | null) => void>();
const stop = () => {
  worker?.terminate();
  worker = null;
  current = "";
  for (const f of wait.values()) f(null);
  wait.clear();
};

/** vlákno s načteným souborem pohledů ukázky; `null` = soubor není nebo se nestáhl */
let opening: Promise<Worker | null> | null = null;
let openingFile = "";
function open(file: string): Promise<Worker | null> {
  if (current === file && worker) return Promise.resolve(worker);
  if (opening && openingFile === file) return opening;
  openingFile = file;
  return (opening = (async () => {
    try {
      const r = await fetch(sheetsUrl(file));
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (openingFile !== file) return null;
      stop();
      const w = watched(new Worker(new URL("./ready.worker.ts", import.meta.url), { type: "module" }), "ready");
      w.onmessage = (e: MessageEvent<{ id: number; res: DrawingResult | null }>) => {
        wait.get(e.data.id)?.(e.data.res);
        wait.delete(e.data.id);
      };
      w.onerror = () => {
        failed = new Set([...failed, file]);
        stop();
      };
      w.postMessage({ bytes } satisfies ReadyAsk);
      [worker, current] = [w, file];
      return w;
    } catch (bug0) {
      noteBug(bug0, "ready.open");
      return null; // bez sítě: spočítá jádro, příště se zkusí znovu
    } finally {
      if (openingFile === file) opening = null;
    }
  })());
}
const fileOf = (doc: CadDoc) => {
  const file = FILES[doc.name];
  return !file || failed.has(file) || doc.kind !== "assembly" || typeof Worker === "undefined" ? null : file;
};
/** po otevření ukázky: soubor pohledů se stáhne a rozbalí na pozadí, první výkres na něj nečeká */
export function preloadSheets(doc: CadDoc): void {
  const file = fileOf(doc);
  if (file) void open(file);
}

/** list ukázky z hotových pohledů; `null` = spočítá jádro */
export async function readySheet(doc: CadDoc, meta: DrawingMeta, opts: Partial<DrawingOptions>): Promise<DrawingResult | null> {
  const file = fileOf(doc);
  const w = file && (await open(file));
  if (!w || w !== worker) return null;
  return new Promise((ok) => {
    const id = ++seq;
    wait.set(id, ok);
    w.postMessage({ ask: { id, lang: getLang(), doc, meta, opts } } satisfies ReadyAsk);
  });
}
