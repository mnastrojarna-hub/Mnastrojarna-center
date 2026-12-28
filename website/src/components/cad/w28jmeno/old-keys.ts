/**
 * Nastavení a neodeslaná hlášení uložená v prohlížeči pod starým jménem programu (`mncad.…`) → nové jméno. Spustí se při
 * načtení modulu, proto se importuje jako první; nová hodnota má přednost.
 */
import { noteBug } from "@/cad/w28hlaseni/quiet";

export function adoptOldKeys(st: Storage): number {
  let n = 0;
  for (const k of Array.from({ length: st.length }, (_, i) => st.key(i)))
    if (k?.startsWith("mncad")) {
      const to = `mcad${k.slice(5)}`;
      const v = st.getItem(k);
      if (v !== null && st.getItem(to) === null) st.setItem(to, v);
      st.removeItem(k);
      n++;
    }
  return n;
}

if (typeof window !== "undefined")
  for (const pick of [() => window.localStorage, () => window.sessionStorage]) {
    try {
      adoptOldKeys(pick());
    } catch (e) {
      noteBug(e, "old-keys"); // zakázané nebo plné úložiště: program jede dál s výchozím nastavením
    }
  }
