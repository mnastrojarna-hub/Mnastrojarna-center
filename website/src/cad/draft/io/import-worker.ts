/**
 * Pracovní vlákno importu DWG / DXF: čtení velkých souborů neblokuje okno (průběh, Zrušit = ukončení vlákna).
 * Zpráva { name, bytes, lang } → { t: "p", stage, f } (průběh) … { t: "done", model, note, format, version } | { t: "err", msg }.
 */
import { loadLang, setLang, type CadLang } from "../../i18n";
import { draftFromFile } from "./files";
import { sendBugsToPage } from "../../w28hlaseni/quiet";

type Req = { name: string; bytes: Uint8Array; lang?: CadLang };

sendBugsToPage();
self.onmessage = async (ev: MessageEvent<Req>) => {
  const { name, bytes, lang } = ev.data;
  if (lang) await loadLang(lang).then(() => setLang(lang)); // hlášky (varování, chyby) v jazyce rozhraní
  try {
    let last = 0;
    const r = draftFromFile(name, bytes, (stage, f) => {
      const now = Date.now();
      if (now - last < 100) return;
      last = now;
      (self as unknown as Worker).postMessage({ t: "p", stage, f });
    });
    (self as unknown as Worker).postMessage({ t: "done", model: r.model, note: r.note, format: r.format, version: r.version });
  } catch (e) {
    (self as unknown as Worker).postMessage({ t: "err", msg: (e as Error)?.message ?? String(e) });
  }
};
