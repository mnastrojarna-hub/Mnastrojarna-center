/**
 * Vlna 25 kolo 17 (stopa verd, AG17-11 – průzkum agenta kola 17): JEDEN ZDROJ PRAVDY PRO OVĚŘENÍ ODKAZU.
 *
 * Po změně modelu `předat` přeověří QR listu (`odkaz ověřit …`): odkaz se otevře, ale ukazuje starší stav – příkaz zapíše
 * ⚠ share.stale a HNED ZA NÍ výpis `= … link url=… ok=1` (ok = odkaz se otevřel). Zpráva řekla „NEOVĚŘEN jako příjemce;
 * k předání neuvolněn“ (brána QR), ale hlavička J téže zprávy `link=verified` – výpis ok=1 stál v deníku běhu ZA posledním
 * ⚠, takže ho počítání „ok po posledním ✗ / ⚠“ vzalo jako ověření.
 *
 * Pravidlo: výpis ok=1 je ověření jen tehdy, když totéž ověření (úsek od předchozího výpisu odkazu, týž řádek skriptu) nezapsalo
 * ⚠ share.stale ani ✗ share.link-broken; ⚠ z dřívějšího řádku a pozdější nové ověření = ověřeno. Používá hlavička J (engine/agent-state.ts) i odkaz zprávy (w25msg/msg-truth.ts). Čistá funkce.
 */
type E = { level?: string; code?: string; text?: string; line?: number | null };

const isLinkMeasure = (e: E) => e.level === "measure" && e.code === "link";
const isBad = (e: E) => e.code === "share.stale" || e.code === "share.link-broken";

/** výpis odkazu na indexu `i` je ověření jako příjemce (ok=1 a stejné ověření nehlásilo starší stav / rozbitý odkaz) */
export function linkOkAt(entries: readonly E[], i: number): boolean {
  const e = entries[i];
  if (!e || !isLinkMeasure(e) || !/\bok=1\b/.test(e.text ?? "")) return false;
  const same = (x: E) => x.line == null || e.line == null || x.line === e.line;
  for (let j = i - 1; j >= 0 && !isLinkMeasure(entries[j]); j--) if (isBad(entries[j]) && same(entries[j])) return false;
  return true;
}
