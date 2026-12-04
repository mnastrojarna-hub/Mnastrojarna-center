/**
 * Pracovní plocha živé relace (vlna 24, kolo 5 – K13, L3 „vidí se všechno“): všechny záložky dokumentů (díl, sestava,
 * 2D výkres, výkres modelu) a jejich dokumenty. Čisté funkce nad záložkami cad-app.tsx – v aplikaci zůstane pár řádků.
 *
 * Replikovaný strom: `{tabs: [{id, kind, title, src?, doc?}]}` – výkresová záložka (`src`) dokument nemá, sdílí ho se
 * zdrojovou záložkou. Dokumenty se předávají tytéž objekty (bez kopie) – rozdíl repliky pak prochází jen změněné větve.
 */
import type { CadDoc } from "../types";

export type WsTab = { id: string; kind: "part" | "assembly" | "drawing" | "draft"; title: string; src?: string; doc?: CadDoc };
export type LiveWorkspace = { tabs: WsTab[] };
/** záložka cad-app.tsx (strukturálně – typ DocTab je v aplikaci) */
export type AppTab = { id: string; kind: WsTab["kind"]; title: string; hist: { past: CadDoc[]; present: CadDoc; future: CadDoc[] }; docId: string; srcTabId?: string };

/** pracovní plocha z místních záložek; `active` = id záznamu s aktuální historií, `present` = jeho dokument */
export function buildWorkspace(tabs: AppTab[], active: string, present: CadDoc, only?: Set<string> | null): LiveWorkspace {
  const out: WsTab[] = [];
  for (const t of tabs) {
    if (only && !only.has(t.id)) continue;
    if (t.kind === "drawing" && t.srcTabId) out.push({ id: t.id, kind: "drawing", title: t.title, src: t.srcTabId });
    else {
      const doc = t.id === active ? present : t.hist.present;
      out.push({ id: t.id, kind: t.kind, title: t.id === active ? present.name : t.title, doc });
    }
  }
  return { tabs: out };
}

export function isWorkspace(w: unknown): w is LiveWorkspace {
  return !!w && typeof w === "object" && Array.isArray((w as LiveWorkspace).tabs);
}

/**
 * Použije společnou pracovní plochu na místní záložky. Záložky relace se aktualizují / přidají / odeberou; vlastní záložky
 * účastníka (mimo relaci) zůstanou. Dokument se mění jen u záložek, kde se opravdu změnil (identita objektu).
 * `sessionIds` = záložky, které do relace patřily dosud (zmizí-li z plochy, zavřou se i místně).
 * Vrátí nový seznam záložek, případně nový dokument aktivního záznamu a novou aktivní záložku (zavřená aktivní).
 */
export function applyWorkspace(
  local: { tabs: AppTab[]; tabId: string; active: string; present: CadDoc },
  remote: LiveWorkspace,
  sessionIds: Set<string>,
  newId: () => string,
): { tabs: AppTab[]; present: CadDoc | null; tabId: string | null; ids: Set<string> } {
  const remoteIds = new Set(remote.tabs.map((t) => t.id));
  const byId = new Map(local.tabs.map((t) => [t.id, t]));
  const own = local.tabs.filter((t) => !remoteIds.has(t.id) && !sessionIds.has(t.id));
  const next: AppTab[] = [];
  let present: CadDoc | null = null;
  for (const r of remote.tabs) {
    if (r.kind === "drawing" || !r.doc) continue;
    const cur = byId.get(r.id);
    const curDoc = cur ? (cur.id === local.active ? local.present : cur.hist.present) : null;
    if (cur) {
      const changed = curDoc !== r.doc;
      if (changed && cur.id === local.active) present = r.doc;
      next.push({ ...cur, kind: r.kind, title: r.title, hist: changed ? { ...cur.hist, present: r.doc } : cur.hist });
    } else next.push({ id: r.id, kind: r.kind, title: r.title, hist: { past: [], present: r.doc, future: [] }, docId: newId() });
  }
  // výkresové záložky sdílejí historii zdrojové
  const list: AppTab[] = [];
  for (const r of remote.tabs) {
    if (r.kind === "drawing" && r.src) {
      const src = next.find((t) => t.id === r.src);
      if (!src) continue;
      const cur = byId.get(r.id);
      list.push(cur ? { ...cur, title: r.title, srcTabId: src.id, hist: src.hist, docId: src.docId } : { id: r.id, kind: "drawing", title: r.title, hist: src.hist, docId: src.docId, srcTabId: src.id });
    } else {
      const t = next.find((x) => x.id === r.id);
      if (t) list.push(t);
    }
  }
  const tabs = [...own, ...list];
  let tabId: string | null = null;
  if (!tabs.some((t) => t.id === local.tabId)) tabId = (list[0] ?? tabs[0])?.id ?? null;
  return { tabs, present, tabId, ids: new Set(list.map((t) => t.id)) };
}
