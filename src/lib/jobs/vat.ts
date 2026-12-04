import { COMPANY, DEFAULT_VAT_RATE } from "@/lib/company";

/**
 * DPH zakázky pro úhrady (majitel 4. 12.: „na účet to přijde s DPH — platbu chci zadávat s DPH a vidět, kolik je
 * vyfakturováno s DPH"). Úhrady se v DB dál evidují BEZ DPH (job_payments.amount — provize, marže, PDF faktury);
 * obrazovka je jen přepočítává poměrem celkem / základ z faktury zakázky (bez faktury výchozí sazbou).
 */
export interface JobVat {
  /** Celkem s DPH / základ (1,21 při 21 %; 1 bez DPH). */
  ratio: number;
  /** Základ a celkem faktury zakázky (null = faktura v systému není). */
  invoiceNet: number | null;
  invoiceGross: number | null;
  /** Sazba v % pro popisek („21"). */
  ratePct: number;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function defaultVatRatio(): number {
  return COMPANY.vatPayer ? 1 + DEFAULT_VAT_RATE / 100 : 1;
}

export function jobVatOf(inv: { subtotal: unknown; total: unknown } | null | undefined): JobVat {
  const net = Number(inv?.subtotal);
  const gross = Number(inv?.total);
  if (inv && Number.isFinite(net) && Number.isFinite(gross) && net > 0 && gross >= net) {
    const ratio = gross / net;
    return { ratio, invoiceNet: round2(net), invoiceGross: round2(gross), ratePct: Math.round((ratio - 1) * 1000) / 10 };
  }
  const ratio = defaultVatRatio();
  return { ratio, invoiceNet: null, invoiceGross: null, ratePct: Math.round((ratio - 1) * 1000) / 10 };
}

/** Částka bez DPH → s DPH. */
export function toGross(net: number | null | undefined, ratio: number): number | null {
  return net === null || net === undefined || !Number.isFinite(net) ? null : round2(net * ratio);
}

/** Částka s DPH → bez DPH (do evidence úhrad). */
export function toNet(gross: number, ratio: number): number {
  return round2(ratio > 0 ? gross / ratio : gross);
}

/**
 * Zadaná úhrada s DPH → částka bez DPH do evidence. Doplatek celé zbývající částky (rozdíl do 0,50 = haléře
 * z přepočtu) se zapíše přesně jako zbytek bez DPH, aby po zaplacení nezůstal haléřový dluh.
 */
export function paymentNetFromGross(gross: number, ratio: number, remainingNet: number | null): number {
  if (remainingNet !== null && remainingNet > 0 && Math.abs(gross - round2(remainingNet * ratio)) <= 0.5) return round2(remainingNet);
  return toNet(gross, ratio);
}
