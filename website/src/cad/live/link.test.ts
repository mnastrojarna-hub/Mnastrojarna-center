// Vlna 24 kolo 5 (K13, L1/L3): odkaz živé relace /l#KÓD (skript stránky, rozbor adresy) a pracovní plocha (všechny záložky).
import vm from "node:vm";
import { afterEach, describe, expect, it } from "vitest";
import { SHARE_STASH_SCRIPT } from "../share-code";
import type { CadDoc } from "../types";
import { LIVE_STASH_KEY, liveCodeFrom, liveShortBase, liveUrl, readLiveEntry } from "./link";
import { applyWorkspace, buildWorkspace, type AppTab } from "./workspace";

const CODE = "Ab3kZ9xQ2m";

/** skript stránky nad napodobenou adresou: co odložil, čím nahradil adresu, kam přešel */
const runStash = (hash: string, o: { search?: string; protocol?: string; secure?: boolean } = {}) => {
  const store = new Map<string, string>();
  let replaced: string | null = null;
  let navigated: string | null = null;
  vm.runInNewContext(SHARE_STASH_SCRIPT, {
    location: { hash, pathname: "/cad", search: o.search ?? "", protocol: o.protocol ?? "https:", port: "", host: "mnastrojarna.cz", replace: (u: string) => void (navigated = u) },
    window: { isSecureContext: o.secure ?? true },
    sessionStorage: { setItem: (k: string, v: string) => void store.set(k, v) },
    history: { replaceState: (_s: unknown, _t: string, url: string) => void (replaced = url) },
    decodeURIComponent,
  });
  return { live: store.get(LIVE_STASH_KEY) ?? null, share: store.get("mn-cad-share") ?? null, replaced, navigated };
};

describe("odkaz živé relace /l#KÓD", () => {
  it("příchod přes /l#KÓD (→ /cad?zive=1#KÓD): kód do mn-cad-live, ne do sdíleného snímku; adresa bez kódu i ?zive=1", () => {
    expect(runStash(`#${CODE}`, { search: "?zive=1" })).toEqual({ live: `#${CODE}`, share: null, replaced: "/cad", navigated: null });
    expect(runStash(`#${CODE}`, { search: "?zive=1&utm=a" }).replaced).toBe("/cad?utm=a");
    expect(runStash(`#${CODE}`, { search: "?a=1&zive=1" }).replaced).toBe("/cad?a=1");
    // #l=KÓD (stránka mimo kořen webu / vložení)
    expect(runStash(`#l=${CODE}`)).toEqual({ live: `#${CODE}`, share: null, replaced: "/cad", navigated: null });
    // obyčejný krátký sdílený odkaz zůstane snímkem
    const s = runStash(`#${CODE}`);
    expect(s.live).toBeNull();
    expect(s.share).toBe(`#${CODE}`);
    // http bez zabezpečení → https se zachovaným kódem i parametrem
    expect(runStash(`#${CODE}`, { search: "?zive=1", protocol: "http:", secure: false }).navigated).toBe(`https://mnastrojarna.cz/cad?zive=1#${CODE}`);
    // bez kódu: ?zive=1 zůstane pro aplikaci (zeptá se na kód)
    expect(runStash("", { search: "?zive=1" })).toEqual({ live: null, share: null, replaced: null, navigated: null });
  });

  it("tvar odkazu a čtení kódu (celý odkaz, #l=, holý kód, s mezerami a interpunkcí)", () => {
    expect(liveShortBase("https://www.mnastrojarna.cz/cad")).toBe("https://mnastrojarna.cz/l");
    expect(liveShortBase("https://mnastrojarna.cz/en/cad")).toBe("https://mnastrojarna.cz/en/l");
    expect(liveUrl(CODE, "https://mnastrojarna.cz/de/cad")).toBe(`https://mnastrojarna.cz/de/l#${CODE}`);
    expect(liveUrl(CODE, "http://localhost:3790/vlozit/cad.html")).toMatch(new RegExp(`#l=${CODE}$`));
    expect(liveCodeFrom(`https://mnastrojarna.cz/l#${CODE}`)).toBe(CODE);
    expect(liveCodeFrom(`https://x.cz/cad#l=${CODE}`)).toBe(CODE);
    expect(liveCodeFrom(` ${CODE}). `)).toBe(CODE);
    expect(liveCodeFrom("Ab3k Z9xQ 2m")).toBe(CODE);
    expect(liveCodeFrom("Ab3kZ9xQ0m")).toBeNull(); // 0 v base58 není
    expect(liveCodeFrom("krátký")).toBeNull();
  });

  describe("readLiveEntry (stránka po načtení)", () => {
    const g = globalThis as Record<string, unknown>;
    const keep = { location: g.location, sessionStorage: g.sessionStorage, history: g.history };
    afterEach(() => Object.assign(g, keep));
    const page = (hash: string, search: string, stash: string | null) => {
      const store = new Map<string, string>(stash ? [[LIVE_STASH_KEY, stash]] : []);
      const urls: string[] = [];
      Object.assign(g, {
        location: { hash, search, pathname: "/cad" },
        sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
        history: { replaceState: (_s: unknown, _t: string, u: string) => void urls.push(u) },
      });
      return { store, urls };
    };
    it("odložený kód → připojit; ?zive=1 bez kódu → zeptat se; nic → null", () => {
      let p = page("", "", `#${CODE}`);
      expect(readLiveEntry()).toEqual({ kind: "join", code: CODE });
      expect(p.urls).toEqual([]);
      p = page(`#l=${CODE}`, "?zive=1", null);
      expect(readLiveEntry()).toEqual({ kind: "join", code: CODE });
      expect(p.urls).toEqual(["/cad"]);
      expect(p.store.get(LIVE_STASH_KEY)).toBe(`#${CODE}`);
      p = page("", "?zive=1&x=2", null);
      expect(readLiveEntry()).toEqual({ kind: "ask" });
      expect(p.urls).toEqual(["/cad?x=2"]);
      page("", "", null);
      expect(readLiveEntry()).toBeNull();
    });
  });
});

describe("pracovní plocha relace (všechny záložky)", () => {
  const d = (name: string, n = 1): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", features: Array.from({ length: n }, (_, i) => ({ id: `f${i}`, type: "box", name: `K${i}`, size: [10, 10, 10] })) }) as unknown as CadDoc;
  const tab = (id: string, kind: AppTab["kind"], doc: CadDoc, src?: string): AppTab => ({ id, kind, title: doc.name, hist: { past: [], present: doc, future: [] }, docId: `doc-${id}`, srcTabId: src });

  it("buildWorkspace: díl, sestava, výkres modelu (jen odkaz na zdroj, ne kopie dokumentu); aktivní záložka nese aktuální dokument", () => {
    const p = d("Díl");
    const a = d("Sestava");
    const tabs = [tab("t1", "part", p), tab("t2", "assembly", a), tab("t3", "drawing", p, "t1")];
    const now = d("Díl upravený");
    const w = buildWorkspace(tabs, "t1", now);
    expect(w.tabs.map((t) => [t.id, t.kind, t.src ?? null])).toEqual([["t1", "part", null], ["t2", "assembly", null], ["t3", "drawing", "t1"]]);
    expect(w.tabs[0].doc).toBe(now); // tentýž objekt – replika projde jen změněné větve
    expect(w.tabs[1].doc).toBe(a);
    expect(w.tabs[2].doc).toBeUndefined();
    expect(buildWorkspace(tabs, "t1", now, new Set(["t2"])).tabs.map((t) => t.id)).toEqual(["t2"]);
  });

  it("applyWorkspace: nové záložky se přidají, změněný dokument aktivní záložky se vrátí, vlastní záložky mimo relaci zůstanou, zavřená zmizí", () => {
    const p = d("Díl");
    const mine = tab("m1", "part", d("Můj vlastní"));
    const local = { tabs: [mine], tabId: "m1", active: "m1", present: mine.hist.present };
    let n = 0;
    const id = () => `new${++n}`;
    // zakladatel sdílí díl + výkres
    let r = applyWorkspace(local, { tabs: [{ id: "t1", kind: "part", title: "Díl", doc: p }, { id: "t3", kind: "drawing", title: "Výkres", src: "t1" }] }, new Set(), id);
    expect(r.tabs.map((t) => t.id)).toEqual(["m1", "t1", "t3"]);
    expect(r.tabs[2].hist).toBe(r.tabs[1].hist); // výkres sdílí historii zdrojového dílu
    expect(r.tabs[2].srcTabId).toBe("t1");
    expect(r.present).toBeNull();
    expect(r.tabId).toBeNull();
    expect([...r.ids]).toEqual(["t1", "t3"]);
    // účastník je na záložce t1, zakladatel změní dokument
    const p2 = d("Díl", 2);
    const l2 = { tabs: r.tabs, tabId: "t1", active: "t1", present: p };
    r = applyWorkspace(l2, { tabs: [{ id: "t1", kind: "part", title: "Díl", doc: p2 }, { id: "t3", kind: "drawing", title: "Výkres", src: "t1" }] }, r.ids, id);
    expect(r.present).toBe(p2);
    expect(r.tabs.find((t) => t.id === "t3")!.hist.present).toBe(p2);
    // stejný dokument → beze změny historie (žádný přepočet)
    const same = applyWorkspace({ tabs: r.tabs, tabId: "t1", active: "t1", present: p2 }, { tabs: [{ id: "t1", kind: "part", title: "Díl", doc: p2 }] }, r.ids, id);
    expect(same.present).toBeNull();
    expect(same.tabs.find((t) => t.id === "t1")!.hist).toBe(r.tabs.find((t) => t.id === "t1")!.hist);
    // se známým předchozím stavem (prev): aktivní záznam dostane jen rozdíl (rebase), neaktivní záložka přepsanou historii
    const p3 = { ...p2, name: "Díl 3" } as typeof p2;
    const reb = applyWorkspace({ tabs: r.tabs, tabId: "t1", active: "t1", present: p2 }, { tabs: [{ id: "t1", kind: "part", title: "Díl 3", doc: p3 }] }, r.ids, id, { tabs: [{ id: "t1", kind: "part", title: "Díl", doc: p2 }] });
    expect(reb.present).toBeNull();
    expect(reb.rebase).toEqual({ prev: p2, next: p3 });
    const other = applyWorkspace({ tabs: r.tabs, tabId: "m1", active: "m1", present: mine.hist.present }, { tabs: [{ id: "t1", kind: "part", title: "Díl 3", doc: p3 }] }, r.ids, id, { tabs: [{ id: "t1", kind: "part", title: "Díl", doc: p2 }] });
    expect(other.rebase).toBeNull();
    expect(other.tabs.find((t) => t.id === "t1")!.hist.present).toBe(p3);
    // prev = nový stav (záložku změna nezasáhla) → beze změny, i když se místní dokument liší (neodeslaná vlastní změna)
    const mineLocal = { ...p2, name: "rozepsáno" } as typeof p2;
    const keep = applyWorkspace({ tabs: r.tabs, tabId: "t1", active: "t1", present: mineLocal }, { tabs: [{ id: "t1", kind: "part", title: "Díl", doc: p2 }] }, r.ids, id, { tabs: [{ id: "t1", kind: "part", title: "Díl", doc: p2 }] });
    expect(keep.present).toBeNull();
    expect(keep.rebase).toBeNull();
    // zakladatel zavře díl i výkres → zmizí i u účastníka, aktivní se přepne na vlastní
    const closed = applyWorkspace({ tabs: r.tabs, tabId: "t1", active: "t1", present: p2 }, { tabs: [] }, r.ids, id);
    expect(closed.tabs.map((t) => t.id)).toEqual(["m1"]);
    expect(closed.tabId).toBe("m1");
  });
});
