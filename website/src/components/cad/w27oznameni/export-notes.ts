/**
 * Výsledky exportů pro jejich řádky (OK27-08): každý export má svou kontrolu a svoje tlačítko, druhý export prvnímu nic nepřepíše.
 */
import type { OpAction } from "@/cad/w27oznameni/ops";
import type { GuiExportCheck } from "../export-solid-check";

const notes = new Map<string, GuiExportCheck>();
const files = new Map<string, OpAction[]>();
const gone = new Set<string>();
let ver = 0;
const subs = new Set<() => void>();
const tell = () => {
  ver++;
  subs.forEach((f) => f());
};
export const exportFiles = { get: (id: string) => files.get(id) };
export const exportNotes = {
  get: (id: string) => notes.get(id),
  gone: (id: string) => gone.has(id),
  version: () => ver,
  subscribe(f: () => void) {
    subs.add(f);
    return () => void subs.delete(f);
  },
  set(id: string, note: GuiExportCheck | null, actions?: OpAction[]) {
    if (gone.has(id)) return;
    if (note) notes.set(id, note);
    else notes.delete(id);
    if (actions?.length) files.set(id, actions);
    tell();
  },
  /** model se změnil: kontrola už o něm nic neříká */
  clear() {
    if (!notes.size) return;
    notes.clear();
    tell();
  },
};
export function forgetExport(id: string) {
  gone.add(id);
  notes.delete(id);
  files.delete(id);
  tell();
}
