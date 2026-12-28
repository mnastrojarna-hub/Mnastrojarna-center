"use client";
/**
 * Blok řádků velkého stromu sestavy (VE28-01/02): v okně jsou jen řádky poblíž viditelné části, zbytek drží místo prázdný blok
 * stejné výšky. Strom s 30 000 výskyty dřív držel ve stránce přes 120 000 prvků a každé hledání nebo překreslení na nich stálo.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

const ROW = 22;
/** kolik bodů nad a pod viditelnou částí se staví předem */
const AHEAD = 600;
type Seen = (near: boolean, height: number) => void;
type Watch = { io: IntersectionObserver; seen: Map<Element, Seen> };
const watches = new WeakMap<Element, Watch>();

function scroller(el: Element): Element | null {
  for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return p;
  return null;
}
function watch(root: Element): Watch {
  let w = watches.get(root);
  if (!w) {
    const seen = new Map<Element, Seen>();
    const io = new IntersectionObserver((list) => list.forEach((e) => seen.get(e.target)?.(e.isIntersecting, e.boundingClientRect.height)), { root, rootMargin: `${AHEAD}px 0px` });
    watches.set(root, (w = { io, seen }));
  }
  return w;
}

/** `rows` = kolik řádků blok drží i s vnořenými; `all` = malý strom, blok je v okně celý vždy */
export function NearRows({ rows, all, children }: { rows: number; all?: boolean; children: () => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const height = useRef(rows * ROW);
  useEffect(() => {
    const el = ref.current;
    if (all || !el) return;
    const root = scroller(el);
    if (!root || typeof IntersectionObserver === "undefined") return setNear(true);
    const w = watch(root);
    let on = false;
    w.seen.set(el, (is, h) => {
      if (on && !is && h) height.current = h; // skutečná výška, ať strom při odjetí neposkočí
      on = is;
      setNear(is);
    });
    w.io.observe(el);
    return () => {
      w.io.unobserve(el);
      w.seen.delete(el);
    };
  }, [all]);
  if (all || near) return <div ref={ref}>{children()}</div>;
  return <div ref={ref} data-far-rows={rows} style={{ height: height.current }} />;
}
