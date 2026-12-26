"use client";
import { useEffect, useRef } from "react";

/** Posune řádek záložek tak, aby byl název aktivního dokumentu vidět celý (po přepnutí, otevření a přejmenování). */
export function ActiveTabVisible({ watch }: { watch: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const row = ref.current?.parentElement;
    const tab = row?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!row || !tab) return;
    const show = () => {
      const r = row.getBoundingClientRect();
      const t = tab.getBoundingClientRect();
      if (t.left < r.left || t.width > r.width) row.scrollLeft += t.left - r.left - 4;
      else if (t.right > r.right) row.scrollLeft += t.right - r.right + 4;
    };
    show();
    const ro = new ResizeObserver(show); // šířku řádku mění i stavové texty vedle něj
    ro.observe(row);
    ro.observe(tab);
    return () => ro.disconnect();
  }, [watch]);
  return <span ref={ref} hidden />;
}
