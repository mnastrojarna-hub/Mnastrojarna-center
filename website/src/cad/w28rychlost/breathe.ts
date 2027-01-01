/**
 * Předání řízení oknu uvnitř delší práce (VE28-02). Doba se měří od posledního předání kdekoli v programu, takže kroky, které na sebe
 * navazují přes `await`, nesplynou v jednu dlouhou úlohu. Mimo okno (CLI, vlákna, testy v Node) se nečeká.
 */
import { yieldNow } from "../yield-main";

let last = 0;
export function breathe(ms = 30): Promise<void> | void {
  if (typeof document === "undefined") return;
  if (performance.now() - last < ms) return;
  return yieldNow().then(() => void (last = performance.now()));
}
