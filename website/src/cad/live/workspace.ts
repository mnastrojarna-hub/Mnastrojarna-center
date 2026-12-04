/**
 * Pracovní plocha živé relace (vlna 24, kolo 5 – K13, L3 „vidí se všechno“): všechny záložky dokumentů (díl, sestava,
 * 2D výkres, výkres modelu) a jejich dokumenty. Čisté funkce nad záložkami cad-app.tsx – v aplikaci zůstane pár řádků.
 *
 * Replikovaný strom: `{tabs: [{id, kind, title, src?, doc?}]}` – výkresová záložka (`src`) dokument nemá, sdílí ho se
 * zdrojovou záložkou. Dokumenty se předávají tytéž objekty (bez kopie) – rozdíl repliky pak prochází jen změněné větve.
 */
import type { CadDoc } from "../types";
import { applyOps, diff, type Op } from "./replica";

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

/** historie záložky (cad-app.tsx `hist`) */
export type HistLike = { past: CadDoc[]; present: CadDoc; future: CadDoc[] };
/**
 * Přenese cizí změnu dokumentu (rozdíl `prev` → `next` společného stavu) do místní historie (L4 + L11):
 *  – současný stav dostane jen tu změnu (moje rozepsané / ještě neodeslané změny zůstanou),
 *  – kroky Zpět i Znovu ji dostanou taky → Ctrl+Z vrátí jen můj krok, kolegovu práci ne.
 */
export function rebaseHist<H extends HistLike>(h: H, prev: CadDoc, next: CadDoc, ops?: Op[]): H {
  if (prev === next) return h;
  const o = ops ?? diff(prev, next);
  if (!o.length) return h;
  const map = (d: CadDoc) => applyOps(d, o) as CadDoc;
  let present: CadDoc;
  if (h.present === prev) present = next;
  else {
    // L4: současný stav může mít MOJI změnu téhož pole, kterou aplikace relaci ještě neohlásila (příkaz doběhl a efekt
    // `local` po vykreslení ještě neproběhl, když dorazila kolegova změna). Ta zůstane – odejde hned potom jako pozdější
    // zápis (kolega dostane hlášení s Vrátit moji); dřív ji cizí hodnota potichu přepsala a ztratila se u všech.
    const mine = new Set(diff(prev, h.present).flatMap((x) => (x[0] === "s" ? [x[1]] : [])));
    const keep = mine.size ? o.filter((x) => !(x[0] === "s" && mine.has(x[1]))) : o;
    present = keep.length ? (applyOps(h.present, keep) as CadDoc) : h.present;
  }
  return { ...h, past: h.past.map(map), present, future: h.future.map(map) };
}

/** totéž pro jeden dokument (výchozí stav rozpracované úpravy – Storno pak kolegovu změnu nevrátí) */
export function rebaseDoc(d: CadDoc, prev: CadDoc, next: CadDoc): CadDoc {
  if (prev === next || d === next) return d;
  if (d === prev) return next;
  const o = diff(prev, next);
  return o.length ? (applyOps(d, o) as CadDoc) : d;
}

export function isWorkspace(w: unknown): w is LiveWorkspace {
  return !!w && typeof w === "object" && Array.isArray((w as LiveWorkspace).tabs);
}

/**
 * Použije společnou pracovní plochu na místní záložky. Záložky relace se aktualizují / přidají / odeberou; vlastní záložky
 * účastníka (mimo relaci) zůstanou. Dokument se mění jen u záložek, kde se opravdu změnil (identita objektu).
 * `sessionIds` = záložky, které do relace patřily dosud (zmizí-li z plochy, zavřou se i místně).
 * Vrátí nový seznam záložek, případně nový dokument aktivního záznamu a novou aktivní záložku (zavřená aktivní).
 *
 * `prevRemote` = společný stav těsně před touto změnou (L4/L11): je-li znám, přenese se do záložky jen ROZDÍL prev → nový
 * (současný stav i kroky Zpět/Znovu – `rebaseHist`), takže moje neodeslané změny zůstanou a Zpět kolegovu práci nevrátí.
 * U aktivního záznamu se rozdíl vrátí v `rebase` (aplikace ho použije funkčně na nejnovější `hist`). Bez `prevRemote`
 * (první příchod, obnovení zakladatele) se dokument nahradí celý.
 */
export function applyWorkspace(
  local: { tabs: AppTab[]; tabId: string; active: string; present: CadDoc },
  remote: LiveWorkspace,
  sessionIds: Set<string>,
  newId: () => string,
  prevRemote?: LiveWorkspace | null,
): { tabs: AppTab[]; present: CadDoc | null; rebase: { prev: CadDoc; next: CadDoc } | null; tabId: string | null; ids: Set<string> } {
  const remoteIds = new Set(remote.tabs.map((t) => t.id));
  const byId = new Map(local.tabs.map((t) => [t.id, t]));
  const prevById = new Map((prevRemote?.tabs ?? []).map((t) => [t.id, t]));
  const own = local.tabs.filter((t) => !remoteIds.has(t.id) && !sessionIds.has(t.id));
  const next: AppTab[] = [];
  let present: CadDoc | null = null;
  let rebase: { prev: CadDoc; next: CadDoc } | null = null;
  for (const r of remote.tabs) {
    if (r.kind === "drawing" || !r.doc) continue;
    const cur = byId.get(r.id);
    const curDoc = cur ? (cur.id === local.active ? local.present : cur.hist.present) : null;
    if (cur) {
      const prevDoc = prevRemote ? prevById.get(r.id)?.doc : undefined;
      const active = cur.id === local.active;
      let hist = cur.hist;
      if (prevDoc && prevDoc === r.doc) {
        // tuto záložku změna nezasáhla – místní stav (i neodeslané změny) beze změny
      } else if (prevDoc) {
        if (active) rebase = { prev: prevDoc, next: r.doc };
        else hist = rebaseHist(cur.hist, prevDoc, r.doc);
      } else if (curDoc !== r.doc) {
        if (active) present = r.doc;
        hist = { ...cur.hist, present: r.doc };
      }
      next.push({ ...cur, kind: r.kind, title: r.title, hist });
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
  return { tabs, present, rebase, tabId, ids: new Set(list.map((t) => t.id)) };
}
