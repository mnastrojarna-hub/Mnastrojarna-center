/**
 * Živý odkaz (K13, L3 – kdo co dělá): který dialog, formulář nebo panel má účastník právě otevřený. Čte se z DOM
 * (záhlaví dialogu, formuláře prvku, plovoucího / ukotveného panelu, režim skici), aby se aplikace nemusela měnit;
 * výsledek jde prchavou vrstvou ostatním (eph.panel) a ukazuje se u účastníka v panelu a u záložky dokumentu.
 */
import { tr } from "@/cad/i18n";

const clean = (t: string | null | undefined) => (t ?? "").replace(/\s+/g, " ").trim().slice(0, 50);
const visible = (el: Element) => {
  const r = (el as HTMLElement).getBoundingClientRect?.();
  return !r || (r.width > 0 && r.height > 0);
};
/** prvky vlastního panelu živé relace (připojení, pozvánky) se nehlásí */
const ownUi = (el: Element) => !!el.closest("[data-live-panel],[data-live-join],[data-live-pop]") || !!el.querySelector("[data-live-join]");

/** popis otevřeného UI („dialog Export“, „formulář Díra · Díra 1“, „panel Měření“, „skica“) – nejvýš 80 znaků; null = nic */
export function detectOpenPanel(root: ParentNode = document): string | null {
  const out: string[] = [];
  const add = (s: string) => {
    if (s && !out.includes(s)) out.push(s);
  };
  // dialogy (v DOM nejvyšší naposled): Modal z ui.tsx (data-modal-backdrop) i vlastní dialogy aplikace – celoplošné
  // překrytí se středěným oknem; název = odstavec v záhlaví okna, jinak první nadpis
  const modals = [...new Set([...root.querySelectorAll("[data-modal-backdrop], div.fixed.inset-0.place-items-center, div.fixed.inset-0.justify-center")])].filter((m) => !ownUi(m));
  for (const m of modals.reverse()) {
    const t = clean((m.querySelector(":scope > div > div > p") ?? m.querySelector("h1, h2, h3, p.font-semibold"))?.textContent);
    if (t) add(tr("dialog {0}", t));
  }
  // formulář prvku / panel vlastností (boční panel, na telefonu spodní list) – záhlaví označené data-sheet-grip
  for (const g of root.querySelectorAll("[data-sheet-grip]:not([data-sheet-handle])")) {
    if (ownUi(g) || !visible(g)) continue;
    // od vlny 27 má záhlaví druh a pod ním název prvku (přepisovatelné pole) – kolegům patří oba
    const name = g.querySelector(".cad-okno-jmeno");
    const t = clean([g.querySelector("p")?.textContent, name instanceof HTMLInputElement ? name.value : name?.textContent].map(clean).filter(Boolean).join(" · "));
    if (!t) continue;
    add(g.parentElement?.querySelector("[data-form-status]") ? tr("formulář {0}", t) : tr("panel {0}", t));
  }
  // plovoucí a ukotvené panely (Měření, Proměnné, Pohybová studie…)
  for (const p of root.querySelectorAll("[data-float-docked] > div:first-child > p, .cursor-move.select-none.border-b > p.flex-1")) {
    if (ownUi(p) || !visible(p)) continue;
    const t = clean(p.textContent);
    if (t) add(tr("panel {0}", t));
  }
  // režim skici
  if (root.querySelector("[data-sketch-finish]")) add(tr("skica"));
  if (!out.length) return null;
  return out.slice(0, 2).join(" · ").slice(0, 80);
}
