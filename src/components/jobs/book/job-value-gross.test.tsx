import { describe, it, expect } from "vitest";
import * as React from "react";
import { renderToString } from "react-dom/server";
import { JobValue, showsGrossValue } from "@/components/jobs/book/job-cells";
import { filterJobs, jobGrossValue, rowToJobListItem, type JobRow } from "@/lib/jobs/mapping";
import type { JobListItem } from "@/lib/jobs/types";

/**
 * Hodnota zakázky s DPH v Dokončených / Archivu (majitel 8. 12.: příchozí platbu dohledává podle celkové
 * částky s DPH, ne podle variabilního symbolu) — po vystavení faktury přesně „celkem k úhradě" z faktury.
 */

function job(over: Partial<JobListItem> = {}): JobListItem {
  return {
    id: "j1", number: "Z-2026-017", title: "Sestava dopravníku", stage: "dodano_zakaznikovi", priority: "stredni",
    customer: { id: "c1", name: "Kimberly-Clark, s.r.o.", customerNumber: "ZK0002", ico: null },
    customerOrderNumber: "E000454733", customerInquiryNumber: null, drawingNumbers: [], itemCount: 1, totalQuantity: 1,
    value: 95251, valueGross: 115253.71, valueGrossFromInvoice: true, purchaseCost: null, currency: "CZK",
    inquiryDate: null, orderDate: null, customerRequiredDate: null, dueDate: null, expectedDeliveryDate: null,
    supplierPromisedDate: null, maxToleratedDate: null, receivedAt: null, deliveredAt: null,
    owner: null, assignee: null, createdBy: null, supplier: null, quoteCount: 0, fileCount: 0, aiFilled: false, source: "manual",
    createdAt: "2026-11-01T10:00:00Z", updatedAt: "2026-11-01T10:00:00Z", stageChangedAt: null,
    invoiceNumber: "2026-0123",
    ...over,
  };
}
const html = (j: JobListItem) => renderToString(<JobValue job={j} />).replace(/<!-- -->/g, "").replace(/ |&nbsp;/g, " ");

describe("hodnota zakázky s DPH", () => {
  it("z faktury: číslo faktury na zakázce, jinak nejnovější nestornovaná; bez faktury dopočet 21 %", () => {
    const inv = [
      { number: "2026-0100", subtotal: 1000, total: 1210, status: "stornovana", issue_date: "2026-12-05" },
      { number: "2026-0090", subtotal: 1000, total: 1150, status: "vystavena", issue_date: "2026-11-01" },
      { number: "2026-0095", subtotal: 1000, total: 1100, status: "vystavena", issue_date: "2026-11-20" },
    ];
    expect(jobGrossValue(1000, inv, "2026-0090")).toEqual({ gross: 1150, fromInvoice: true });
    expect(jobGrossValue(1000, inv, null)).toEqual({ gross: 1100, fromInvoice: true });
    expect(jobGrossValue(1000, [inv[0]], "2026-0100")).toEqual({ gross: 1210, fromInvoice: false }); // storno = jako bez faktury
    expect(jobGrossValue(95251, [], null)).toEqual({ gross: 115253.71, fromInvoice: false });
    expect(jobGrossValue(null, null, null)).toEqual({ gross: null, fromInvoice: false });
  });

  it("řádek z DB nese hodnotu s DPH z faktury", () => {
    const row = {
      id: "j1", number: "Z-2026-017", title: "x", status: "fakturovano", value: 95251, currency: "CZK", created_at: "2026-11-01T10:00:00Z",
      invoice_number: "2026-0123", inv: [{ number: "2026-0123", subtotal: "95251.00", total: "115253.71", status: "vystavena", issue_date: "2026-12-08" }],
    } as unknown as JobRow;
    expect(rowToJobListItem(row, { margins: false } as never)).toMatchObject({ value: 95251, valueGross: 115253.71, valueGrossFromInvoice: true });
  });

  it("Dokončené / vyfakturované: hlavní částka s DPH, pod ní bez DPH; rozpracovaná zakázka dál bez DPH", () => {
    const done = html(job());
    expect(done).toMatch(/115 253,71\s*Kč\s*<span[^>]*>s DPH/);
    expect(done).toMatch(/bez DPH 95 251\s*Kč/);
    expect(done).toContain("podle faktury 2026-0123");
    // dodáno, faktura ještě není → dopočet (v nápovědě)
    const est = job({ invoiceNumber: null, valueGross: 115253.71, valueGrossFromInvoice: false });
    expect(showsGrossValue(est)).toBe(true);
    expect(html(est)).toContain("dopočet výchozí sazbou");
    // objednávka v běhu (nedodáno, bez faktury) → bez DPH jako dřív
    const running = job({ stage: "objednavka", invoiceNumber: null, valueGrossFromInvoice: false });
    expect(showsGrossValue(running)).toBe(false);
    expect(html(running)).not.toContain("s DPH");
    expect(html(running)).toMatch(/95 251\s*Kč/);
  });

  it("hledání podle celkové částky s DPH (z výpisu banky) i bez mezer a haléřů", () => {
    const list = [job(), job({ id: "j2", number: "Z-2026-018", value: 1000, valueGross: 1210, invoiceNumber: null, valueGrossFromInvoice: false })];
    const ids = (q: string) => filterJobs(list, { q }).map((j) => j.id);
    expect(ids("115 253,71")).toEqual(["j1"]);
    expect(ids("115253,71")).toEqual(["j1"]);
    expect(ids("1210")).toEqual(["j2"]);
    expect(ids("95251")).toEqual(["j1"]); // i bez DPH
    expect(ids("2026-0123")).toEqual(["j1"]); // číslo faktury
  });
});
