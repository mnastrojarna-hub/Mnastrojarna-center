/**
 * Slevy dodavatelů (majitel 11. 12. 2026) — čistá logika: kvartály, výpočet slevy z vyfakturovaných a ZAPLACENÝCH
 * zakázek, součty, CSV. Zakázka patří do kvartálu podle dne zaplacení. Vše bez DPH.
 *  - základ „nakup": náš nákup u dodavatele na zakázce (potvrzené faktury dodavatele; bez nich objednávky dodavateli)
 *  - základ „zakazka": hodnota zakázky, na které se dodavatel podílel
 */
import { csvDate, csvNumber } from "@/lib/issued-invoices/model";

export type RebateBase = "nakup" | "zakazka";
export const REBATE_BASE_LABEL: Record<RebateBase, string> = {
  nakup: "z nákupu u dodavatele",
  zakazka: "z hodnoty zakázky",
};

export interface Quarter { year: number; quarter: number }

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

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
  supplierId: string;
  supplierName: string;
  percent: number;
  base: RebateBase;
  validFrom: string | null;
  active: boolean;
  note: string | null;
}

/** Podíl dodavatele na zaplacené zakázce (vstup výpočtu). */
export interface RebateJobInput {
  supplierId: string;
  jobId: string;
  jobNumber: string;
  jobTitle: string | null;
  customerName: string | null;
  invoiceNumber: string | null;
  /** Den zaplacení zakázky (RRRR-MM-DD). */
  paidOn: string;
  /** Hodnota zakázky bez DPH. */
  jobValue: number | null;
  /** Σ potvrzených faktur dodavatele na zakázce v Kč bez DPH. */
  invoiced: number;
  /** Σ objednávek dodavateli na zakázce v Kč bez DPH. */
  ordered: number;
  /** Část nákupu je v cizí měně bez kurzu — do základu se nepočítá. */
  missingRate?: boolean;
}

export interface RebateLine {
  jobId: string;
  jobNumber: string;
  jobTitle: string | null;
  customerName: string | null;
  invoiceNumber: string | null;
  paidOn: string;
  /** Odkud je základ: faktury dodavatele / objednávky dodavateli / hodnota zakázky. */
  source: "faktury" | "objednavky" | "zakazka";
  baseAmount: number;
  rebate: number;
  warning?: string;
}

export interface SupplierRebate {
  supplierId: string;
  supplierName: string;
  percent: number;
  base: RebateBase;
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

/** Základ slevy u jedné zakázky. */
export function lineOf(input: RebateJobInput, base: RebateBase, percent: number): RebateLine {
  let amount: number;
  let source: RebateLine["source"];
  if (base === "zakazka") {
    amount = input.jobValue ?? 0;
    source = "zakazka";
  } else if (input.invoiced > 0) {
    amount = input.invoiced;
    source = "faktury";
  } else {
    amount = input.ordered;
    source = "objednavky";
  }
  amount = round2(Math.max(0, amount));
  const warning = input.missingRate && base === "nakup"
    ? "část nákupu je v cizí měně bez kurzu — nepočítá se"
    : base === "zakazka" && input.jobValue === null ? "zakázka nemá hodnotu"
    : base === "nakup" && amount === 0 ? "u dodavatele není na zakázce žádná částka" : undefined;
  return {
    jobId: input.jobId, jobNumber: input.jobNumber, jobTitle: input.jobTitle, customerName: input.customerName,
    invoiceNumber: input.invoiceNumber, paidOn: input.paidOn, source, baseAmount: amount,
    rebate: round2(amount * percent / 100), ...(warning ? { warning } : {}),
  };
}

/** Živý výpočet kvartálu: jen aktivní slevy, zakázky zaplacené v kvartálu a od „platí od". */
export function computeRebates(settings: readonly RebateSetting[], jobs: readonly RebateJobInput[], q: Quarter): SupplierRebate[] {
  const { from, to } = quarterRange(q);
  const out: SupplierRebate[] = [];
  for (const s of settings) {
    if (!s.active) continue;
    if (s.validFrom && s.validFrom > to) continue;
    const lines = jobs
      .filter((j) => j.supplierId === s.supplierId && j.paidOn >= from && j.paidOn <= to && (!s.validFrom || j.paidOn >= s.validFrom))
      .map((j) => lineOf(j, s.base, s.percent))
      .sort((a, b) => a.paidOn.localeCompare(b.paidOn) || a.jobNumber.localeCompare(b.jobNumber, "cs"));
    const baseAmount = round2(lines.reduce((n, l) => n + l.baseAmount, 0));
    out.push({
      supplierId: s.supplierId, supplierName: s.supplierName, percent: s.percent, base: s.base,
      jobsCount: lines.length, baseAmount,
      // sleva z celkového základu (ne součet zaokrouhlených řádků) — tak se počítá na dobropisu
      rebateAmount: round2(baseAmount * s.percent / 100), lines, closed: false, note: s.note,
    });
  }
  return out.sort((a, b) => a.supplierName.localeCompare(b.supplierName, "cs"));
}

export interface RebateTotals { suppliers: number; jobs: number; baseAmount: number; rebateAmount: number; settled: number; open: number }

export function totalsOf(items: readonly SupplierRebate[]): RebateTotals {
  const jobs = new Set<string>();
  let baseAmount = 0, rebateAmount = 0, settled = 0;
  for (const it of items) {
    for (const l of it.lines) jobs.add(l.jobId);
    baseAmount += it.baseAmount;
    rebateAmount += it.rebateAmount;
    if (it.settledAt) settled += it.rebateAmount;
  }
  return {
    suppliers: items.filter((i) => i.jobsCount > 0).length, jobs: jobs.size, baseAmount: round2(baseAmount),
    rebateAmount: round2(rebateAmount), settled: round2(settled), open: round2(rebateAmount - settled),
  };
}

const cell = (v: string) => (/[";\r\n]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const SOURCE_LABEL: Record<RebateLine["source"], string> = { faktury: "faktury dodavatele", objednavky: "objednávky dodavateli", zakazka: "hodnota zakázky" };

/** CSV přehled (BOM, středník, česká čísla): řádek na zakázku + součtový řádek dodavatele. */
export function rebatesCsv(periods: readonly { quarter: Quarter; items: readonly SupplierRebate[] }[]): string {
  const header = ["Kvartál", "Dodavatel", "Sleva %", "Základ", "Zakázka", "Název zakázky", "Zákazník", "Naše faktura", "Zaplaceno dne", "Zdroj základu", "Základ bez DPH", "Sleva bez DPH", "Stav", "Vyúčtováno dne"];
  const rows: string[][] = [header];
  for (const p of periods) {
    for (const it of p.items) {
      const state = it.settledAt ? "vyúčtováno" : it.closed ? "uzavřeno" : "průběžně";
      for (const l of it.lines) {
        rows.push([quarterKey(p.quarter), it.supplierName, csvNumber(it.percent), REBATE_BASE_LABEL[it.base], l.jobNumber, l.jobTitle ?? "", l.customerName ?? "",
          l.invoiceNumber ?? "", csvDate(l.paidOn), SOURCE_LABEL[l.source], csvNumber(l.baseAmount), csvNumber(l.rebate), state, csvDate(it.settledAt)]);
      }
      rows.push([quarterKey(p.quarter), it.supplierName, csvNumber(it.percent), REBATE_BASE_LABEL[it.base], `CELKEM (${it.jobsCount} zakázek)`, "", "", "", "", "",
        csvNumber(it.baseAmount), csvNumber(it.rebateAmount), state, csvDate(it.settledAt)]);
    }
  }
  return "﻿" + rows.map((r) => r.map((v) => cell(String(v))).join(";")).join("\r\n") + "\r\n";
}
