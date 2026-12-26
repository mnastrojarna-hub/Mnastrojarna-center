/**
 * Živá relace ze strany BĚHU (vlna 26, M26-01): po každé operaci odloží změněné dokumenty do `.mncad-live/box`; rozešle je
 * držitel. Běh nečeká na síť a výpadek spojení ho nezastaví – změny odejdou po obnovení.
 *  - own: sleduje se všechno, na čem agent pracuje (nový díl, sestava, výkres, `--open`, `--resume`) bez dalšího zadání;
 *  - join: pracuje se na záložce relace člověka (otevře se její aktuální stav), zpět jde jen změna.
 */
import { docDataBytes, embedBlobs, internBlobs } from "../blobs";
import { isEmptyDoc } from "../engine/files";
import type { MemoryWorkspace } from "../engine/memory-workspace";
import type { ReportBuilder } from "../engine/protocol";
import { setTextIdTag } from "../agent-sketch";
import { tr } from "../i18n";
import type { WsTab } from "../live/workspace";
import { uid, type CadDoc } from "../types";
import { boxFiles, holderAlive, putBox, readState, readWorkspace } from "./live-dir";

export type LiveBoxRequest = { dir: string; tab?: string };
export type LiveBoxRun = { sync(cur?: { doc: CadDoc; tab: string | null }): boolean; finish(): Promise<void> };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const kindOf = (d: CadDoc): WsTab["kind"] => (d.kind === "assembly" ? "assembly" : d.kind === "draft" ? "draft" : "part");
const connText = (c: string) => (c === "online" ? tr("spojeno") : c === "limited" ? tr("omezené spojení") : tr("spojení se obnovuje"));
/** join: záložka relace → záložka pracovního prostoru (MCP drží prostor mezi voláními) */
const joined = new WeakMap<MemoryWorkspace, Map<string, string>>();

export async function liveBoxAttach(req: LiveBoxRequest, ws: MemoryWorkspace, rb: ReportBuilder, o: { ackMs?: number } = {}): Promise<LiveBoxRun> {
  const st = readState(req.dir);
  if (!st || st.ended) throw new Error(tr("živá relace není založená nebo skončila – založte ji: mncad live start (nebo se připojte: mncad live join <odkaz>)"));
  const run = `r${Date.now().toString(36)}${uid().slice(-4)}`;
  let seq = 0;
  let sent = 0;
  const last = new Map<string, string>();
  let mine: { key: string; tab: string; title: string; base: CadDoc } | null = null;
  const view = st.mode === "join" && st.role === "view";
  if (st.mode === "join") {
    const w = readWorkspace(req.dir);
    const tabs = (w?.tabs ?? []).filter((t) => t.doc && t.kind !== "drawing");
    const want = req.tab?.trim().toLowerCase();
    const t = want ? (tabs.find((x) => x.id === req.tab) ?? tabs.find((x) => x.title.toLowerCase() === want) ?? tabs.find((x) => x.title.toLowerCase().includes(want))) : (tabs.find((x) => x.id === w?.active) ?? tabs[0]);
    if (!t?.doc) throw new Error(req.tab ? tr("v živé relaci není záložka „{0}“", req.tab) : tr("v živé relaci není dokument k práci"));
    const doc = internBlobs(t.doc);
    const map = joined.get(ws) ?? new Map<string, string>();
    joined.set(ws, map);
    let key = map.get(t.id);
    if (key && ws.docOf(key)) {
      // další volání téže relace MCP: převzít, co mezitím změnil člověk
      await ws.activate(key);
      if (JSON.stringify(ws.docOf(key)) !== JSON.stringify(doc)) ws.commit(doc);
    } else key = (await ws.openInTab(doc, { reuseEmpty: true })).id;
    map.set(t.id, key);
    mine = { key, tab: t.id, title: t.title, base: doc };
    last.set(key, JSON.stringify(ws.docOf(key)));
  }
  const h = holderAlive(req.dir);
  if (mine && h?.tag) setTextIdTag(() => h.tag!); // entity skici přidané agentem se nesmí potkat s entitami člověka
  const who = (h?.peers ?? []).map((p) => `${p.name}${p.role === "view" ? tr(" (nahlíží)") : ""}`).join(", ") || tr("zatím nikdo");
  rb.add({ line: null, level: "note", code: "live.joined", text: mine ? tr("živě: záložka „{0}“ relace člověka ({1}, {2}); v relaci: {3}", mine.title, view ? tr("jen nahlíží") : tr("upravuje"), connText(h?.conn ?? ""), who) : tr("živě: práci sleduje: {0} ({1})", who, connText(h?.conn ?? "")) });
  const before = new Map(ws.tabs().map((t) => [t.id, JSON.stringify(ws.docOf(t.id))] as const));

  let bigAt = 0;
  let done = false;
  const put = (key: string, doc: CadDoc): boolean => {
    const j = JSON.stringify(doc);
    if (last.get(key) === j) return false;
    last.set(key, j);
    if (view || (!mine && isEmptyDoc(doc))) return false;
    // velký dokument (data importů) neposílat po každé operaci – průběžně nejvýš jednou za 0,5 s, poslední stav vždy
    if (!done && j.length + docDataBytes(doc) > 1_000_000 && Date.now() - bigAt < 500) {
      last.delete(key);
      return false;
    }
    bigAt = Date.now();
    putBox(req.dir, { run, seq: ++seq, key, title: doc.name, kind: kindOf(doc), doc: embedBlobs(doc) as CadDoc, ...(mine ? { tab: mine.tab, base: embedBlobs(mine.base) as CadDoc } : {}) });
    sent++;
    return true;
  };
  const live: LiveBoxRun = {
    sync(cur) {
      if (mine) {
        const d = cur && cur.tab === mine.key ? cur.doc : ws.docOf(mine.key);
        return d ? put(mine.key, d) : false;
      }
      let any = false;
      // záložky zapsané v prostoru; rozpracovaný dokument běhu (ještě bez záložky = „pending“) naposled = je aktivní
      for (const t of ws.tabs()) {
        if (cur?.tab === t.id) continue;
        const d = ws.docOf(t.id);
        if (d) any = put(t.id, d) || any;
      }
      if (cur) any = put(cur.tab ?? "pending", cur.doc) || any;
      return any;
    },
    async finish() {
      if (mine) setTextIdTag(null);
      done = true;
      live.sync();
      const t0 = Date.now();
      // na přehrání kroků sledujícím běh nečeká (drží ho držitel); krátce jen kvůli potvrzení a výpadku
      while (boxFiles(req.dir, run).length && Date.now() - t0 < (o.ackMs ?? 700) && holderAlive(req.dir)) await sleep(40);
      const wait = boxFiles(req.dir, run).length > 0;
      const n = holderAlive(req.dir);
      if (mine) {
        const loc = ws.tabs().filter((t) => t.id !== mine!.key && before.get(t.id) !== JSON.stringify(ws.docOf(t.id))).map((t) => `„${t.title}“`);
        if (loc.length && !view) rb.add({ line: null, level: "warn", code: "live.local-only", text: tr("živě: změna jen lokálně, do živé relace nejde: {0} – relace sdílí jen záložku „{1}“ (úpravy v ní: záložka \"{1}\" a příkazy dál)", loc.join(", "), mine.title) });
      }
      rb.add({
        line: null,
        level: "note",
        code: "live.left",
        text: view
          ? tr("živě: jen nahlížel(a), nic se neposlalo")
          : (wait && !n?.ready) || (n && n.conn !== "online" && n.conn !== "limited")
            ? tr("živě: odloženo změn {0} – spojení se obnovuje, odejdou samy hned po něm (relace běží dál)", sent)
            : tr("živě: odesláno změn {0} (relace běží dál, sleduje {1})", sent, n?.peers.length ?? 0),
      });
    },
  };
  live.sync();
  return live;
}
