"use client";
/**
 * Volba „Živě“ v dialogu Sdílet (vlna 24 kolo 5, K13): aplikace zaregistruje, co se má stát (založit živou relaci a zavřít
 * dialog); dialog se jen zeptá. Bez registrace (jiná stránka, živé sdílení vypnuté) se volba nezobrazí.
 */
import { useEffect, useState } from "react";

let handler: (() => void) | null = null;
const subs = new Set<() => void>();
export function setShareLive(fn: (() => void) | null) {
  handler = fn;
  for (const f of subs) f();
}
export function useShareLive(): (() => void) | null {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return handler;
}
