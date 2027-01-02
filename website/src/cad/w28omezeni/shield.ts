/**
 * Druhá pojistka okna omezeného odkazu (SO28-01): hlídá samotné výstupy prohlížeče – stažení, schránku, tisk, sdílení telefonu
 * a zápis na disk. Tlačítko, které by se bránou (gate.ts) zapomnělo zeptat, tak model ven stejně nepustí. Platí jen v okně
 * prohlížení; když majitel právo přidá, výstup se pustí bez načtení stránky. Kdo umí vývojářské nástroje prohlížeče, obejde i to.
 */
import { allowed, onGate, permit, rightForFile } from "./gate";
import { quiet } from "../w28hlaseni/quiet";

let write: ((t: string) => Promise<void>) | null = null;
/** zkopíruje sdílený odkaz (právo „sdílet dál“) – jediný text, který smí do schránky bez práva uložit kopii */
export async function copySharedLink(url: string): Promise<boolean> {
  if (!permit("share")) return false;
  try {
    await (write ?? ((t: string) => navigator.clipboard.writeText(t)))(url);
    return true;
  } catch (e) {
    return quiet(e, "share.copy", false); // prohlížeč schránku nedovolil
  }
}

const refused = () => new DOMException("MCAD", "AbortError"); // stejné jako zrušení člověkem; důvod ukáže hlášení brány
const isFile = (a: HTMLAnchorElement) => a.hasAttribute("download") || /^(blob|data):/i.test(a.href);
const fileOk = (a: HTMLAnchorElement) => permit(rightForFile(a.download || "x.step"));
const editable = (t: EventTarget | null) => (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement ? !t.readOnly : t instanceof HTMLElement && t.isContentEditable);

export function installShield(): void {
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (!isFile(this) || fileOk(this)) click.call(this);
  };
  const stop = (e: Event) => (e.preventDefault(), e.stopImmediatePropagation());
  const onLink = (e: Event) => {
    const a = (e.target as Element | null)?.closest?.("a");
    if (a && isFile(a) && !fileOk(a)) stop(e);
  };
  for (const k of ["click", "auxclick"]) window.addEventListener(k, onLink, true);
  for (const k of ["copy", "cut"] as const) window.addEventListener(k, (e) => void (!editable(e.target) && !permit("save") && stop(e)), true);
  window.addEventListener("dragstart", (e) => void (e.target instanceof Element && e.target.closest("img,a,canvas") && !allowed("save") && e.preventDefault()), true);

  const open = window.open.bind(window);
  window.open = (url, ...rest) => (/^(blob|data):/i.test(String(url ?? "")) && !permit("save") ? null : open(url, ...rest));
  const print = window.print.bind(window);
  window.print = () => void (permit("print") && print());
  const c = navigator.clipboard as Clipboard | undefined;
  if (c) {
    const text = c.writeText.bind(c);
    const items = c.write?.bind(c);
    write = text;
    Object.defineProperty(c, "writeText", { configurable: true, value: (t: string) => (permit("save") ? text(t) : Promise.reject(refused())) });
    Object.defineProperty(c, "write", { configurable: true, value: (d: ClipboardItem[]) => (permit("save") ? items(d) : Promise.reject(refused())) });
  }
  const w = window as unknown as { showSaveFilePicker?: (o?: { suggestedName?: string }) => Promise<unknown> };
  const pick = w.showSaveFilePicker?.bind(window);
  if (pick) w.showSaveFilePicker = (o) => (permit(rightForFile(o?.suggestedName ?? "x.step")) ? pick(o) : Promise.reject(refused()));
  const share = navigator.share?.bind(navigator);
  if (share) Object.defineProperty(navigator, "share", { configurable: true, value: (d: ShareData) => (permit("share") ? share(d) : Promise.reject(refused())) });

  // tisk z nabídky prohlížeče nejde odmítnout, ale stránka může být na papíře prázdná
  const css = document.createElement("style");
  css.textContent = "@media print{html[data-netisknout] body{display:none!important}}";
  document.head.appendChild(css);
  const mark = () => document.documentElement.toggleAttribute("data-netisknout", !allowed("print"));
  onGate(mark);
  mark();
}
