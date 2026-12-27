/** České číslo účtu ↔ IBAN a text QR platby ve formátu SPAYD 1.0 (Short Payment Descriptor, qr-platba.cz). */

const mod97 = (digits: string) => [...digits].reduce((r, d) => (r * 10 + +d) % 97, 0);
/** váhy kontroly čísla účtu (modulo 11), poslední číslice má váhu 1 */
const W = [6, 3, 7, 9, 10, 5, 8, 4, 2, 1];
const mod11 = (n: string) => [...n.padStart(10, "0")].reduce((s, d, i) => s + +d * W[i], 0) % 11 === 0;

/** „123-4567890/0100“ nebo IBAN → IBAN bez mezer; null = číslo nesedí (překlep) */
export function toIban(text: string): string | null {
  const t = text.replace(/\s/g, "").toUpperCase();
  const m = /^(?:(\d{1,6})-)?(\d{2,10})\/(\d{4})$/.exec(t);
  if (m) {
    const [pre, no] = [m[1] ?? "", m[2]];
    if (!mod11(pre) || !mod11(no) || !+no) return null;
    const bban = m[3] + pre.padStart(6, "0") + no.padStart(10, "0");
    return `CZ${String(98 - mod97(`${bban}123500`)).padStart(2, "0")}${bban}`;
  }
  return /^CZ\d{22}$/.test(t) && mod97(`${t.slice(4)}1235${t.slice(2, 4)}`) === 1 ? t : null;
}
/** IBAN → číslo účtu, jak ho lidé píší do převodu */
export function accountText(iban: string): string {
  const pre = iban.slice(8, 14).replace(/^0+/, "");
  return `${pre ? `${pre}-` : ""}${iban.slice(14).replace(/^0+/, "")}/${iban.slice(4, 8)}`;
}
/** částka v haléřích */
export const spayd = (iban: string, amount: number, symbol: number): string => `SPD*1.0*ACC:${iban}*AM:${(amount / 100).toFixed(2)}*CC:CZK*X-VS:${symbol}*MSG:MNCAD ${symbol}`;
