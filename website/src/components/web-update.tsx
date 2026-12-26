"use client";

import { useEffect } from "react";

/**
 * Pojistka automatického nasazení: GitHub Action se na hosting občas nedovolá, prohlížeč návštěvníka ano. Na ostrém webu
 * proto stránka na pozadí postrčí aktualizaci (public/nasazeni/index.php). Server hledá nové vydání nejvýš jednou za
 * 10 minut, pracuje vždy jen jedno volání a obsah bere jen z pevně daného repozitáře. Stránku to nijak nemění.
 */
export const jeOstryWeb = (host: string) => host === "www.mnastrojarna.cz" || host === "mnastrojarna.cz";

export async function postrcAktualizaci(get: (url: string) => Promise<{ state?: string }>, wait: (ms: number) => Promise<void>, max = 12) {
  for (let i = 0; i < max; i++) {
    const r = await get("/nasazeni/?krok=auto").catch(() => null);
    if (!r || !["porovnani", "stahovani", "vymena"].includes(r.state ?? "")) return i + 1;
    await wait(1000);
  }
  return max;
}

export function WebUpdate() {
  useEffect(() => {
    if (!jeOstryWeb(location.hostname)) return;
    const t = setTimeout(() => {
      void postrcAktualizaci(
        async (u) => (await fetch(u, { cache: "no-store" })).json(),
        (ms) => new Promise((r) => setTimeout(r, ms)),
      );
    }, 8000);
    return () => clearTimeout(t);
  }, []);
  return null;
}
