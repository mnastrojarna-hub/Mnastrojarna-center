"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

/** Otevřená vrstva, která smí zamknout stránku (dialog, menu, popover, šuplík). */
const OPEN_LAYER = [
  '[role="dialog"][data-state="open"]',
  '[role="alertdialog"][data-state="open"]',
  '[role="menu"][data-state="open"]',
  '[data-radix-popper-content-wrapper]',
  '[data-vaul-drawer][data-state="open"]',
].join(",");

/** Uvolní zámek stránky, který po zavřené vrstvě zůstal viset. */
export function releaseStuckBodyLock(doc: Document = document): boolean {
  const body = doc.body;
  if (!body || doc.querySelector(OPEN_LAYER)) return false;
  let fixed = false;
  if (body.style.pointerEvents === "none") {
    body.style.pointerEvents = "";
    fixed = true;
  }
  if (body.hasAttribute("data-scroll-locked")) {
    body.removeAttribute("data-scroll-locked");
    body.style.removeProperty("overflow");
    fixed = true;
  }
  return fixed;
}

/**
 * Pojistka proti „zamrzlému" posunu na mobilu (majitel 2. 12.: Kniha zakázek / karta zakázky — pomůže jen Zpět):
 * dialog otevřený z menu „⋯" (Radix) občas po zavření nechá na <body> pointer-events: none / zámek posunu,
 * a na dotykovém displeji pak nejde rolovat ani klepat. Když žádná vrstva otevřená není, zámek se uvolní —
 * při dotyku, po změně stránky a chvíli po každé změně stylu <body>.
 */
export function BodyLockGuard() {
  const pathname = usePathname();
  React.useEffect(() => {
    releaseStuckBodyLock();
  }, [pathname]);
  React.useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const later = () => {
      if (t) clearTimeout(t);
      t = setTimeout(() => releaseStuckBodyLock(), 400);
    };
    const onTouch = () => releaseStuckBodyLock();
    window.addEventListener("touchstart", onTouch, { capture: true, passive: true });
    const mo = new MutationObserver(later);
    mo.observe(document.body, { attributes: true, attributeFilter: ["style", "data-scroll-locked"] });
    return () => {
      window.removeEventListener("touchstart", onTouch, { capture: true });
      mo.disconnect();
      if (t) clearTimeout(t);
    };
  }, []);
  return null;
}
