/**
 * Kolik paměti má zařízení, když to prohlížeč neřekne (VE28-17). Safari a každý prohlížeč na iPhonu / iPadu `deviceMemory` nezná;
 * dřív se s ním počítalo jako s počítačem s 8 GB, pustily se čtyři výpočty naráz a systém stránku kvůli paměti zavřel.
 */
type Nav = { deviceMemory?: number; userAgent?: string; maxTouchPoints?: number };

export function deviceMem(n: Nav | undefined = typeof navigator !== "undefined" ? (navigator as Nav) : undefined): number {
  if (!n) return 8;
  const ua = n.userAgent ?? "";
  // iPad se hlásí jako Macintosh; prozradí ho dotyk
  if (/iPhone|iPod|iPad/.test(ua) || (/Macintosh/.test(ua) && (n.maxTouchPoints ?? 0) > 1)) return 3;
  if (n.deviceMemory) return /Android/.test(ua) ? Math.min(3, n.deviceMemory) : n.deviceMemory;
  return /Android|Mobile/.test(ua) ? 3 : 8;
}
/** mobil, tablet nebo slabý počítač: jeden výpočet najednou a po pár dílech nový */
export const smallDevice = (gb = deviceMem()): boolean => gb < 4;
/** po tolika postavených dílech dostane pomocný výpočet na malém zařízení čistou paměť (halda WASM se sama nezmenší) */
export const SMALL_RECYCLE = 4;
/** od tolika dílů se na malém zařízení hotový tvar z jiné verze programu nestaví na pozadí znovu */
export const SMALL_KEEP = 24;
