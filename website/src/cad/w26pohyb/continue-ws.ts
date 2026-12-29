/** Vlna 26 N20-06: vrátí záložku do stavu kontrolního bodu (krok historie – Zpět ji vrátí) a nechá ji aktivní pro zbytek skriptu. */
import { docTabKind } from "../draft/doc";
import { isDefaultDocName } from "../engine/runs";
import type { Workspace } from "../engine/workspace";
import type { CadDoc } from "../types";

export async function restorePoint(ws: Workspace, at: { doc: CadDoc; tab: string | null }): Promise<void> {
  const open = ws.tabs();
  // dokument, který minulý běh založil až na svém konci: záložka téhož názvu a druhu založená během
  const made = at.tab || isDefaultDocName(at.doc.name) ? undefined : ws.namedTabs?.(at.doc.name, docTabKind(at.doc)).find((t) => t.origin);
  const id = at.tab && open.some((t) => t.id === at.tab) ? at.tab : made?.id;
  if (id === undefined) return void (await ws.openInTab(at.doc, { origin: "new" }));
  if (made && ws.claimTab) await ws.claimTab(id, made.origin!);
  else if (!open.find((t) => t.id === id)?.active) await ws.activate(id);
  ws.commit(at.doc);
  // aplikace zapisuje do stavu Reactu – bez počkání by první příkaz zbytku skriptu vzal dokument před návratem ke kontrolnímu bodu
  await ws.settle?.();
}
