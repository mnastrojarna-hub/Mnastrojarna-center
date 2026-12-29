/**
 * Předání řízení smyčce událostí uprostřed dlouhého výpočtu na hlavním vlákně (kolo 17f – „prohlížeč hlásí, že stránka
 * neodpovídá“): výpočet po krocích (pohybová studie, vyhodnocení velké sestavy) zavolá `maybeYield()` po každém kroku a
 * nejvýš jednou za `sliceMs` (výchozí 50 ms) pustí prohlížeč k překreslení, vstupu a ukazateli průběhu. V Node (CLI, testy)
 * stojí jedno předání zlomek milisekundy.
 */
type Sched = { yield?: () => Promise<void> };

export function yieldNow(): Promise<void> {
  const s = (globalThis as { scheduler?: Sched }).scheduler;
  if (s?.yield) return s.yield();
  return new Promise((res) => setTimeout(res, 0));
}

/** vrátí funkci, která předá řízení, jen když od posledního předání uplynulo víc než `sliceMs` */
export function yielder(sliceMs = 50): () => Promise<void> | void {
  const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  let last = now();
  return () => {
    if (now() - last < sliceMs) return;
    return yieldNow().then(() => void (last = now()));
  };
}
