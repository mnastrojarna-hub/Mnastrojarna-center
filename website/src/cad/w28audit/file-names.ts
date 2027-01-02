/**
 * AU28-04: soubor se může jmenovat jinak než dokument v něm. `vložit` bere název dokumentu; kdo zadá jméno souboru, který tahle
 * relace uložila nebo otevřela, dostane týž dokument a větu, jak se doopravdy jmenuje.
 */
import type { Workspace } from "../engine/workspace";
import { tr } from "../i18n";

const key = (s: string) => s.trim().split(/[\\/]/).pop()!.replace(/\.(mn?cad|json|step|stp|brep)$/i, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_").toLowerCase();
const books = new WeakMap<object, Map<string, string>>();

export function rememberFile(ws: Workspace, file: string, docName: string): void {
  let b = books.get(ws);
  if (!b) books.set(ws, (b = new Map()));
  b.set(key(file), docName);
}

/** název dokumentu ze souboru `name`; null = takový soubor relace nezná nebo se jmenuje stejně */
export function docNameOfFile(ws: Workspace, name: string): string | null {
  const doc = books.get(ws)?.get(key(name));
  return doc && doc.trim().toLowerCase() !== name.trim().toLowerCase() ? doc : null;
}

/** věta k uložení pod jiným jménem, než má dokument */
export const otherNameText = (file: string, docName: string): string =>
  key(file) === key(docName) ? "" : tr("ℹ soubor se jmenuje „{0}“, dokument dál „{1}“ – do sestavy se vkládá: vložit \"{1}\"", file, docName);
export const byFileText = (file: string, docName: string): string => tr("ℹ „{0}“ je jméno souboru – vkládá se dokument „{1}“", file, docName);
