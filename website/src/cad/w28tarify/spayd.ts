/** Text QR platby ve formátu SPAYD 1.0 (Short Payment Descriptor, qr-platba.cz). */

/** IBAN → číslo účtu, jak ho lidé píší do převodu */
export function accountText(iban: string): string {
  const pre = iban.slice(8, 14).replace(/^0+/, "");
  return `${pre ? `${pre}-` : ""}${iban.slice(14).replace(/^0+/, "")}/${iban.slice(4, 8)}`;
}
/** částka v haléřích */
export const spayd = (iban: string, amount: number, symbol: number): string => `SPD*1.0*ACC:${iban}*AM:${(amount / 100).toFixed(2)}*CC:CZK*X-VS:${symbol}*MSG:MNCAD ${symbol}`;
