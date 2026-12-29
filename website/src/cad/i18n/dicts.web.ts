/** Slovníky v prohlížeči: prázdné, naplní je `fetchDict` (viz dicts.ts). */
export const EN: Record<string, string> = {};
export const DE: Record<string, string> = {};
export const ready = new Set<"en" | "de">();
const running = new Map<string, Promise<void>>();

export function fetchDict(l: "en" | "de"): Promise<void> {
  let p = running.get(l);
  if (!p) {
    p = (l === "en" ? import("./en").then((m) => void Object.assign(EN, m.EN)) : import("./de").then((m) => void Object.assign(DE, m.DE))).then(() => void ready.add(l));
    running.set(l, p);
    p.catch(() => running.delete(l)); // výpadek sítě: příště znovu
  }
  return p;
}
