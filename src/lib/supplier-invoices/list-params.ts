/**
 * Filtr Faktur dodavatelů z adresy (?stav=&dodavatel=&zakazka=&obdobi=&od=&do=&q=) — sdílí stránka i export
 * (majitel 3. 12.: „export dle aktuálního filtru, dle vybraného měsíce — poslat doklady účetní").
 * obdobi: mesic | minuly | kvartal | rok | vlastni (od–do) | RRRR-MM (konkrétní měsíc).
 */
import type { InvoiceListFilter, InvoiceListView } from "@/lib/data/supplier-invoices";

export const LIST_VIEWS: InvoiceListView[] = ["vse", "ke_kontrole", "neprirazene", "nezaplacene", "zaplacene", "po_splatnosti", "duplicity", "neodeslane", "archiv"];
const MONTHS = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function periodRange(key: string, today: string): { from: string; to: string } | null {
  const [y, m] = today.split("-").map(Number);
  const mm = /^(\d{4})-(\d{2})$/.exec(key);
  if (mm) {
    const yy = Number(mm[1]), mo = Number(mm[2]);
    if (mo >= 1 && mo <= 12) return { from: iso(yy, mo, 1), to: iso(yy, mo, lastDay(yy, mo)) };
  }
  if (key === "mesic") return { from: iso(y, m, 1), to: iso(y, m, lastDay(y, m)) };
  if (key === "minuly") { const py = m === 1 ? y - 1 : y; const pm = m === 1 ? 12 : m - 1; return { from: iso(py, pm, 1), to: iso(py, pm, lastDay(py, pm)) }; }
  if (key === "kvartal") { const q0 = Math.floor((m - 1) / 3) * 3 + 1; return { from: iso(y, q0, 1), to: iso(y, q0 + 2, lastDay(y, q0 + 2)) }; }
  if (key === "rok") return { from: iso(y, 1, 1), to: iso(y, 12, 31) };
  return null;
}

/** Posledních n měsíců (nejnovější první) pro výběr „konkrétní měsíc". */
export function monthOptions(today: string, n = 18): { value: string; label: string }[] {
  const [y, m] = today.split("-").map(Number);
  const out: { value: string; label: string }[] = [];
  for (let i = 0; i < n; i++) {
    const t = y * 12 + (m - 1) - i;
    const yy = Math.floor(t / 12), mo = (t % 12) + 1;
    out.push({ value: `${yy}-${String(mo).padStart(2, "0")}`, label: `${MONTHS[mo - 1]} ${yy}` });
  }
  return out;
}

type Params = Record<string, string | string[] | undefined> | URLSearchParams;
const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export function parseListParams(sp: Params, today: string): { filter: InvoiceListFilter & { view: InvoiceListView }; period: string; from: string; to: string } {
  const get = (k: string): string => {
    const v = sp instanceof URLSearchParams ? sp.get(k) : sp[k];
    return typeof v === "string" ? v.slice(0, 120) : "";
  };
  const date = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  const view = (LIST_VIEWS as string[]).includes(get("stav")) ? (get("stav") as InvoiceListView) : "vse";
  const rawPeriod = get("obdobi");
  const period = ["mesic", "minuly", "kvartal", "rok", "vlastni"].includes(rawPeriod) || /^\d{4}-\d{2}$/.test(rawPeriod) ? rawPeriod : "";
  const range = period === "vlastni" ? { from: date(get("od")), to: date(get("do")) } : periodRange(period, today) ?? { from: "", to: "" };
  const supplierId = isUuid(get("dodavatel")) ? get("dodavatel") : "";
  const jobId = isUuid(get("zakazka")) ? get("zakazka") : "";
  return {
    filter: { view, supplierId, jobId, from: range.from || null, to: range.to || null, q: get("q") },
    period, from: range.from, to: range.to,
  };
}
