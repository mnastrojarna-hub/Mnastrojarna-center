"use client";
/** Krátká hláška nad modelem: postaví se dole uprostřed na první místo, kde nezakrývá žádné okno, lištu ani popisek. */
import { useLayoutEffect, useRef } from "react";
import { noticeSpot, type Box } from "@/cad/w27okna/place";

export function Notice({ base, watch, children, ...rest }: { /** výchozí odstup ode dna [px] */ base: number; /** změna obsahu */ watch: unknown } & React.HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const put = () => {
      const el = ref.current;
      const area = el?.offsetParent as HTMLElement | null;
      if (!el || !area) return;
      const o = area.getBoundingClientRect();
      const taken: Box[] = [];
      const parts = [...area.children, ...(area.parentElement?.querySelectorAll(":scope > .cad-okno") ?? []), ...area.querySelectorAll("[data-viewcube], [data-measure-label], [data-pick-tip]")];
      for (const x of parts) {
        if (x === el || x.contains(el) || x.matches(".cad-obraz")) continue;
        const r = x.getBoundingClientRect();
        // obaly přes celou plochu nejsou překážka (samotný obraz modelu taky ne)
        if (!r.width || !r.height || r.width * r.height > 0.6 * o.width * o.height) continue;
        const c = getComputedStyle(x);
        if (c.visibility === "hidden" || c.opacity === "0") continue;
        taken.push({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
      }
      // dlouhá hláška se v tísni zalomí do užšího sloupce
      let p = { x: 0, y: 0 } as ReturnType<typeof noticeSpot>;
      let w = 0;
      for (const max of ["", "250px", "160px"]) {
        el.style.maxWidth = max;
        w = el.offsetWidth;
        p = noticeSpot({ w: o.width, h: o.height }, { w, h: el.offsetHeight }, base, taken);
        if (!p.full) break;
      }
      el.style.bottom = "auto";
      el.style.top = `${Math.floor(p.y)}px`;
      el.style.left = `${p.x + w / 2}px`; // třída drží střed (translate -50 %)
    };
    // okna a lišty se objevují a mění velikost i po hlášce: uhnout ještě před vykreslením, časovač je jen pojistka (posun lišty)
    const area = ref.current?.offsetParent;
    const ro = new ResizeObserver(put);
    const watchAll = () => {
      ro.disconnect();
      for (const x of [...(area?.children ?? []), ...(area?.parentElement?.children ?? [])]) if (x !== ref.current) ro.observe(x);
      put();
    };
    const mo = new MutationObserver(watchAll);
    if (area) mo.observe(area, { childList: true });
    if (area?.parentElement) mo.observe(area.parentElement, { childList: true });
    watchAll();
    const t = setInterval(put, 120);
    return () => {
      ro.disconnect();
      mo.disconnect();
      clearInterval(t);
    };
  }, [base, watch]);
  return (
    <div ref={ref} {...rest}>
      {children}
    </div>
  );
}
