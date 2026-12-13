/**
 * Slevy zákazníkům (majitel 11.–13. 12. 2026) — čistá logika: kvartály, výpočet slevy, součty, CSV.
 * Zpětná čtvrtletní sleva, kterou MY poskytujeme vybraným zákazníkům: % z hodnoty zakázky bez DPH
 * (vždy z celé zakázky, bez ohledu na marži). Počítají se zakázky vyfakturované a ZAPLACENÉ;
 * do kvartálu patří podle dne zaplacení.
 */
import { csvDate, csvNumber } from "@/lib/issued-invoices/model";

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface Quarter { year: number; quarter: number }

export function quarterOf(iso: string): Quarter {
  return { year: Number(iso.slice(0, 4)), quarter: Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1 };
}
export function quarterKey(q: Quarter): string { return `${q.year}-Q${q.quarter}`; }
export function quarterLabel(q: Quarter): string { return `${q.quarter}. čtvrtletí ${q.year}`; }
export function parseQuarter(raw: unknown, today: string): Quarter {
  const m = /^(\d{4})-Q([1-4])$/i.exec(String(raw ?? "").trim());
  return m ? { year: Number(m[1]), quarter: Number(m[2]) } : quarterOf(today);
}
export function shiftQuarter(q: Quarter, by: number): Quarter {
  const n = q.year * 4 + (q.quarter - 1) + by;
  return { year: Math.floor(n / 4), quarter: (n % 4) + 1 };
}
/** První a poslední den kvartálu (RRRR-MM-DD). */
export function quarterRange(q: Quarter): { from: string; to: string } {
  const m1 = (q.quarter - 1) * 3 + 1;
  const m3 = m1 + 2;
  const last = new Date(Date.UTC(q.year, m3, 0)).getUTCDate();
  const p = (n: number) => String(n).padStart(2, "0");
  return { from: `${q.year}-${p(m1)}-01`, to: `${q.year}-${p(m3)}-${p(last)}` };
}
export function isFutureQuarter(q: Quarter, today: string): boolean {
  return quarterRange(q).from > today;
}
/** Kvartál už skončil (jde uzavřít). */
export function isFinishedQuarter(q: Quarter, today: string): boolean {
  return quarterRange(q).to < today;
}

export interface RebateSetting {
  customerId: string;
  customerName: string;
  percent: number;
  validFrom: string | null;
  active: boolean;
  note: string | null;
}

/** Vyfakturovaná a zaplacená zakázka zákazníka (vstup výpočtu). */
export interface RebateJobInput {
  customerId: string;
  jobId: string;
  jobNumber: string;
  jobTitle: string | null;
  invoiceNumber: string | null;
  /** Den zaplacení zakázky (RRRR-MM-DD). */
  paidOn: string;
  /** Hodnota zakázky bez DPH. */
  jobValue: number | null;
}

export interface RebateLine {
  jobId: string;
  jobNumber: string;
  jobTitle: string | null;
  invoiceNumber: string | null;
  paidOn: string;
  /** Hodnota zakázky bez DPH. */
  baseAmount: number;
  rebate: number;
  warning?: string;
}

export interface CustomerRebate {
  customerId: string;
  customerName: string;
  percent: number;
  jobsCount: number;
  baseAmount: number;
  rebateAmount: number;
  lines: RebateLine[];
  /** Uzavřený kvartál (zmrazený výpočet). */
  closed: boolean;
  closedAt?: string | null;
  settledAt?: string | null;
  settledNote?: string | null;
  note?: string | null;
}

export function lineOf(input: RebateJobInput, percent: number): RebateLine {
  const amount = round2(Math.max(0, input.jobValue ?? 0));
  return {
    jobId: input.jobId, jobNumber: input.jobNumber, jobTitle: input.jobTitle, invoiceNumber: input.invoiceNumber, paidOn: input.paidOn,
    baseAmount: amount, rebate: round2(amount * percent / 100), ...(input.jobValue === null ? { warning: "zakázka nemá hodnotu" } : {}),
  };
}

/** Živý výpočet kvartálu: jen aktivní slevy, zakázky zaplacené v kvartálu a od „platí od". */
export function computeRebates(settings: readonly RebateSetting[], jobs: readonly RebateJobInput[], q: Quarter): CustomerRebate[] {
  const { from, to } = quarterRange(q);
  const out: CustomerRebate[] = [];
  for (const s of settings) {
    if (!s.active) continue;
    if (s.validFrom && s.validFrom > to) continue;
    const lines = jobs
      .filter((j) => j.customerId === s.customerId && j.paidOn >= from && j.paidOn <= to && (!s.validFrom || j.paidOn >= s.validFrom))
      .map((j) => lineOf(j, s.percent))
      .sort((a, b) => a.paidOn.localeCompare(b.paidOn) || a.jobNumber.localeCompare(b.jobNumber, "cs"));
    const baseAmount = round2(lines.reduce((n, l) => n + l.baseAmount, 0));
    out.push({
      customerId: s.customerId, customerName: s.customerName, percent: s.percent, jobsCount: lines.length, baseAmount,
      // sleva z celkového základu (ne součet zaokrouhlených řádků) — tak se počítá na dobropisu
      rebateAmount: round2(baseAmount * s.percent / 100), lines, closed: false, note: s.note,
    });
  }
  return out.sort((a, b) => a.customerName.localeCompare(b.customerName, "cs"));
}

export interface RebateTotals { customers: number; jobs: number; baseAmount: number; rebateAmount: number; settled: number; open: number }

export function totalsOf(items: readonly CustomerRebate[]): RebateTotals {
  let jobs = 0, baseAmount = 0, rebateAmount = 0, settled = 0;
  for (const it of items) {
    jobs += it.jobsCount;
    baseAmount += it.baseAmount;
    rebateAmount += it.rebateAmount;
    if (it.settledAt) settled += it.rebateAmount;
  }
  return {
    customers: items.filter((i) => i.jobsCount > 0).length, jobs, baseAmount: round2(baseAmount),
    rebateAmount: round2(rebateAmount), settled: round2(settled), open: round2(rebateAmount - settled),
  };
}

const cell = (v: string) => (/[";\r\n]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** CSV přehled (BOM, středník, česká čísla): řádek na zakázku + součtový řádek zákazníka. */
export function rebatesCsv(periods: readonly { quarter: Quarter; items: readonly CustomerRebate[] }[]): string {
  const header = ["Kvartál", "Zákazník", "Sleva %", "Zakázka", "Název zakázky", "Naše faktura", "Zaplaceno dne", "Hodnota zakázky bez DPH", "Sleva bez DPH", "Stav", "Vyúčtováno dne"];
  const rows: string[][] = [header];
  for (const p of periods) {
    for (const it of p.items) {
      const state = it.settledAt ? "vyúčtováno" : it.closed ? "uzavřeno" : "průběžně";
      for (const l of it.lines) {
        rows.push([quarterKey(p.quarter), it.customerName, csvNumber(it.percent), l.jobNumber, l.jobTitle ?? "", l.invoiceNumber ?? "", csvDate(l.paidOn),
          csvNumber(l.baseAmount), csvNumber(l.rebate), state, csvDate(it.settledAt)]);
      }
      rows.push([quarterKey(p.quarter), it.customerName, csvNumber(it.percent), `CELKEM (zakázek: ${it.jobsCount})`, "", "", "",
        csvNumber(it.baseAmount), csvNumber(it.rebateAmount), state, csvDate(it.settledAt)]);
    }
  }
  return "\uFEFF" + rows.map((r) => r.map((v) => cell(String(v))).join(";")).join("\r\n") + "\r\n";
}
