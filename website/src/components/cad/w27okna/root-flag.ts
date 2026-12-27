"use client";
import { createElement, useLayoutEffect, useRef } from "react";

const count = new Map<string, number>();
/**
 * Značka na `<html>` po dobu, co `on` platí (víc držitelů se sčítá). Styly se jí ptají místo `body:has(…)`: to prohlížeč
 * přepočítává při každé změně stránky a u sestav se stovkami řádků stromu zdvojnásobilo zásek při otevírání.
 */
export function useRootFlag(name: string, on = true) {
  useLayoutEffect(() => {
    if (!on) return;
    const n = (count.get(name) ?? 0) + 1;
    count.set(name, n);
    document.documentElement.setAttribute(name, "");
    return () => {
      const k = (count.get(name) ?? 1) - 1;
      count.set(name, k);
      if (!k) document.documentElement.removeAttribute(name);
    };
  }, [name, on]);
}

/** totéž jako prvek – pro místa, kde se vykresluje jen podmíněně */
export function RootFlag({ name }: { name: string }) {
  useRootFlag(name);
  return null;
}

/** jako RootFlag, navíc výška rodiče v px do proměnné `--<name bez data->` (lišta přehrávání po exportu povyroste o hlášení) */
export function RootSize({ name }: { name: string }) {
  const ref = useRef<HTMLElement>(null);
  useRootFlag(name);
  useLayoutEffect(() => {
    const box = ref.current?.parentElement;
    if (!box) return;
    const root = document.documentElement;
    const put = () => root.style.setProperty(name.replace(/^data/, "-"), `${box.offsetHeight}px`);
    const ro = new ResizeObserver(put);
    put();
    ro.observe(box);
    return () => ro.disconnect();
  }, [name]);
  return createElement("i", { ref, hidden: true });
}
