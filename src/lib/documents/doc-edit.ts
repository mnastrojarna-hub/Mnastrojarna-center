// Úprava vystaveného dokladu (faktura, dobropis, dodací list) — čisté funkce: kontrola vstupu a popis změn.

export type EditableDocKind = "faktura" | "dobropis" | "dodaci_list";

export const EDIT_KIND_LABEL: Record<EditableDocKind, { nom: string; acc: string }> = {
  faktura: { nom: "Faktura", acc: "fakturu" },
  dobropis: { nom: "Dobropis", acc: "dobropis" },
  dodaci_list: { nom: "Dodací list", acc: "dodací list" },
};

/** Položka dokladu v úpravě (u dodacího listu bez ceny; množství DL se nemění). */
export interface DocEditItem {
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  vatRate: number;
  drawingNumber?: string;
  revision?: string;
  material?: string;
  note?: string;
}

/** Stav dokladu pro dialog „Upravit". */
export interface DocEditState {
  kind: EditableDocKind;
  id: string;
  number: string;
  jobId: string;
  jobNumber: string | null;
  currency: string;
  issueDate: string;
  /** DUZP — jen faktura. */
  taxableDate: string | null;
  /** Splatnost — jen faktura. */
  dueDate: string | null;
  customerOrderNumber: string;
  /** Poznámka na dokladu; u dobropisu důvod. */
  note: string;
  items: DocEditItem[];
  /** Doklad už odešel zákazníkovi — po úpravě ho poslat znovu. */
  sent: boolean;
  /** Dobropis: číslo dobropisované faktury. */
  ofNumber?: string;
}

export interface DocEditPatch {
  issueDate: string;
  taxableDate?: string | null;
  dueDate?: string | null;
  customerOrderNumber: string;
  note: string;
  items: DocEditItem[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v: unknown): v is string => typeof v === "string" && DATE_RE.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`));
const text = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const opt = (v: unknown, max: number) => text(v, max) || undefined;
const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;

/** Zkontroluje a očistí vstup z dialogu; vrátí chybu česky, nebo čistou úpravu. */
export function cleanDocEdit(kind: EditableDocKind, raw: unknown): { ok: true; patch: DocEditPatch } | { ok: false; error: string } {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (!isDate(r.issueDate)) return { ok: false, error: "Zadej datum vystavení." };
  const priced = kind !== "dodaci_list";
  let taxableDate: string | null = null;
  let dueDate: string | null = null;
  if (kind === "faktura") {
    if (!isDate(r.taxableDate)) return { ok: false, error: "Zadej datum zdanitelného plnění." };
    if (!isDate(r.dueDate)) return { ok: false, error: "Zadej datum splatnosti." };
    if (r.dueDate < r.issueDate) return { ok: false, error: "Splatnost nemůže být před datem vystavení." };
    taxableDate = r.taxableDate;
    dueDate = r.dueDate;
  }
  const list = Array.isArray(r.items) ? r.items : [];
  if (!list.length) return { ok: false, error: "Doklad musí mít aspoň jednu položku." };
  if (list.length > 200) return { ok: false, error: "Doklad má příliš mnoho položek." };
  const items: DocEditItem[] = [];
  for (let i = 0; i < list.length; i++) {
    const it = (list[i] ?? {}) as Record<string, unknown>;
    const description = text(it.description, 500);
    if (!description) return { ok: false, error: `Položka ${i + 1} nemá název.` };
    const quantity = Number(it.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) return { ok: false, error: `Položka ${i + 1}: zadej množství větší než 0.` };
    const unitPrice = priced ? Number(it.unitPrice) : 0;
    if (priced && (!Number.isFinite(unitPrice) || unitPrice < 0)) return { ok: false, error: `Položka ${i + 1}: zadej cenu za jednotku.` };
    const vatRate = priced ? Number(it.vatRate) : 0;
    if (priced && (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 100)) return { ok: false, error: `Položka ${i + 1}: neplatná sazba DPH.` };
    items.push({
      description, quantity: round(quantity, 3), unit: text(it.unit, 20) || "ks", unitPrice: round(unitPrice, 4), vatRate,
      drawingNumber: opt(it.drawingNumber, 120), revision: opt(it.revision, 40), material: opt(it.material, 200), note: opt(it.note, 500),
    });
  }
  return { ok: true, patch: { issueDate: r.issueDate, taxableDate, dueDate, customerOrderNumber: text(r.customerOrderNumber, 120), note: text(r.note, 2000), items } };
}

const cz = (d: string | null | undefined) => (d && DATE_RE.test(d) ? `${Number(d.slice(8, 10))}. ${Number(d.slice(5, 7))}. ${d.slice(0, 4)}` : "—");

/** Co se úpravou změnilo — krátce do historie zakázky („datum vystavení 1. 12. → 3. 12., 2 položky"). */
export function describeDocEdit(before: Omit<DocEditPatch, never>, after: DocEditPatch, kind: EditableDocKind): string[] {
  const out: string[] = [];
  if (before.issueDate !== after.issueDate) out.push(`datum vystavení ${cz(before.issueDate)} → ${cz(after.issueDate)}`);
  if (kind === "faktura") {
    if ((before.taxableDate ?? null) !== (after.taxableDate ?? null)) out.push(`DUZP ${cz(before.taxableDate)} → ${cz(after.taxableDate)}`);
    if ((before.dueDate ?? null) !== (after.dueDate ?? null)) out.push(`splatnost ${cz(before.dueDate)} → ${cz(after.dueDate)}`);
  }
  if (before.customerOrderNumber !== after.customerOrderNumber) {
    out.push(`číslo objednávky ${before.customerOrderNumber || "—"} → ${after.customerOrderNumber || "—"}`);
  }
  if (before.note !== after.note) out.push(kind === "dobropis" ? "důvod" : "poznámka");
  const key = (i: DocEditItem) => [i.description, i.quantity, i.unit, kind === "dodaci_list" ? 0 : i.unitPrice, kind === "dodaci_list" ? 0 : i.vatRate, i.drawingNumber ?? ""].join("|");
  const n = Math.max(before.items.length, after.items.length);
  let changed = 0;
  for (let i = 0; i < n; i++) if (!before.items[i] || !after.items[i] || key(before.items[i]) !== key(after.items[i])) changed++;
  if (changed) out.push(`${changed} ${changed === 1 ? "položka" : changed < 5 ? "položky" : "položek"}`);
  return out;
}
