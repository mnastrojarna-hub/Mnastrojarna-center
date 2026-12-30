/**
 * Návod pro AI v prohlížeči až na požádání (VE28-11): půl megabajtu textu nepotřebuje nikdo, kdo CAD jen otevře.
 * `loadGuide()` = stáhnout část programu s návodem (konzole při otevření, klid po startu); `guideNow()` = synchronní
 * `window.mcad.guide()` – když návod ještě v paměti není, přečte jeho veřejnou textovou verzi (/cad/schema-pro-ai.md).
 */
import { quiet } from "../w28hlaseni/quiet";

let text: string | null = null;
let running: Promise<string> | null = null;

export function loadGuide(): Promise<string> {
  running ??= import("../agent-guide").then(
    (m) => (text = m.AGENT_GUIDE),
    (e) => {
      running = null; // výpadek sítě: příště znovu
      throw e;
    },
  );
  return running;
}

/** synchronní čtení veřejné verze (skript bez `await` dostane text hned, ne slib) */
export function fetchSync(url: string, start = "#"): string {
  const x = new XMLHttpRequest();
  x.open("GET", url, false);
  x.send();
  if (x.status !== 200 || !x.responseText.startsWith(start)) throw new Error(`${url}: HTTP ${x.status}`);
  return x.responseText;
}

export function guideNow(read: (url: string) => string = (u) => fetchSync(u)): string {
  if (text !== null) return text;
  void loadGuide().catch((bug0) => quiet(bug0, "guide-lazy.load", null));
  return read("/cad/schema-pro-ai.md");
}
