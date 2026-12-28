/**
 * W27: meze běhu, které uživatel nezadal. Velký nástroj (294 těles) narazil na výchozích 2048 MB a jeho STEP na 300 s, i když
 * stroj paměť měl a výpočet normálně postupoval.
 *
 * - Paměť bez `--max-mem`: polovina paměti stroje, nejméně 2048 a nejvýš 6144 MB, ale jen do 70 % toho, co je zrovna volné
 *   (jiné programy na stroji). Zadaná hodnota platí přesně.
 * - Čas bez `--timeout`: 300 s je doba bez známky postupu. Dokud se operace střídají nebo hlásí průběh, mez se posouvá, nejdéle
 *   hodinu od začátku. Zadané `--timeout N` je pevná mez celého běhu.
 */
import type { AutoLimits } from "../cli/args";
import { freeMemoryMB } from "../w26pohyb/mem-start";
import { probeMemory, type MemProbe } from "../w25vykres19/mem-budget";

export const AUTO_MEM_MIN = 2048;
export const AUTO_MEM_MAX = 6144;
/** nejdelší běh s posouvanou mezí (s) */
export const AUTO_CAP_SEC = 3600;

export function autoMaxMem(p: MemProbe = probeMemory(), freeMB: number = freeMemoryMB()): number {
  const half = Math.min(p.totalMB, p.cgroupMB ?? Infinity) / 2;
  return Math.floor(Math.max(AUTO_MEM_MIN, Math.min(AUTO_MEM_MAX, half, freeMB * 0.7)));
}

/** nová mez po vypršení, null = zastavit (výpočet stojí, mez je pevná, nebo vypršel strop) */
export function nextDeadline(call: { timeoutSec: number; extendTo?: number }, movedAt: number, now: number): number | null {
  if (!call.extendTo || now >= call.extendTo) return null;
  const next = Math.min(call.extendTo, movedAt + call.timeoutSec * 1000);
  return next > now ? next : null;
}

/** volby pro vnitřní `mncad run` (ověření, vyrobitelnost): jen meze, které uživatel opravdu zadal */
export const limitWords = (a: { timeout?: number; maxMem?: number; auto?: AutoLimits }): string[] => [
  ...(a.timeout === undefined || a.auto?.time ? [] : ["--timeout", String(a.timeout)]),
  ...(a.maxMem === undefined || a.auto?.mem ? [] : ["--max-mem", String(a.maxMem)]),
];
