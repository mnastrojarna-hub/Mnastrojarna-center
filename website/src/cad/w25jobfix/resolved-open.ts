/**
 * Vlna 25 kolo 8 (jobfix, ver7 P3): J a řádek předání říkají totéž.
 *
 * Přehrání kola 7: běh `sdílet` → `výkres qr` (list se změnil) → ⚠ share.stale (×2) → … → `předat pdf step odkaz` (NOVÝ odkaz,
 * ověřený jako příjemce) skončil řádkem předání `state=hotovo open=0`, ale hlavička `J verified=0 open=2` – započítala
 * varování o STARÉM odkazu, který předání nahradilo novým ověřeným. Varování `share.stale` je vyřešené, když po něm běh
 * vytvořil jiný odkaz a ten je poslední a ověřený (verdikt odkazu `verified`); takové se do otevřených bodů J nepočítá.
 * Varování o odkazu, který zůstal posledním (nebo nový odkaz není ověřený), platí dál.
 */
import type { Entry } from "../engine/protocol-types";
import { linkKvUrl } from "../engine/share-content";

const urlOf = (e: Entry): string | null => /\burl=(\S+)/.exec(e.text)?.[1] ?? null;
const isLinkCreate = (e: Entry) => e.level === "measure" && e.code === "link" && /\bview=/.test(e.text) && !/\bok=/.test(e.text);

/** počet vyřešených ⚠ share.stale (s násobností ×n) – jen když je poslední odkaz běhu ověřený */
export function resolvedStaleCount(entries: readonly Entry[], lastUrl: string | null, linkVerified: boolean): number {
  if (!linkVerified || !lastUrl) return 0;
  const last = linkKvUrl(lastUrl);
  let cur: string | null = null;
  let n = 0;
  for (const e of entries) {
    if (isLinkCreate(e)) cur = urlOf(e);
    else if (e.code === "share.stale" && e.level === "warn" && cur && cur !== last) n += e.count ?? 1;
  }
  return n;
}
