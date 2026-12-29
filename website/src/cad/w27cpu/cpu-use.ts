/** Kreslí se právě velká sestava bez grafické karty? Podle toho stránka šetří procesor a paměť (bez three.js, ať jde načíst odkudkoli). */
let on = false;
let movedAt = -1e9;
const subs = new Set<() => void>();

export const cpuDrawing = () => on;
export const onCpuDrawing = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export function setCpuDrawing(v: boolean) {
  if (v === on) return;
  on = v;
  // rozostření pod štítky by procesor počítal v každém snímku znovu (globals.css)
  if (typeof document !== "undefined") document.documentElement.toggleAttribute("data-cpu3d", v);
  for (const f of subs) f();
}
export const cpuMoved = (now = performance.now()) => void (movedAt = now);

/** Práce na pozadí počká, dokud se v tomhle režimu otáčí (jádra má jen kreslení), nejvýš `max` ms. */
export async function whenStill(max = 8000, calm = 400): Promise<void> {
  const t0 = performance.now();
  while (on && performance.now() - movedAt < calm && performance.now() - t0 < max) await new Promise((r) => setTimeout(r, 100));
}
