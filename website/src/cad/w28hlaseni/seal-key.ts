/**
 * Veřejný klíč příjmu hlášení (HL28-02) – z https://www.mnastrojarna.cz/cad/report/?klic. Zašifrovat jím může kdokoliv, přečíst
 * jen náš server: soukromý klíč si vyrobil sám a nikdy ho neopustí (public/cad/report/klic.php). null = klíč ještě není, hlášení
 * jedou v projektu čitelná jako dřív.
 */
export type SealKey = { k: string; spki: string };
export const SEAL_KEY: SealKey | null = null;
