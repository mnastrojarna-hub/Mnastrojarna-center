/**
 * Držitel živé relace agenta (vlna 26, M26-01) – jádro bez procesu a sítě (přenos a úložiště dodá volající, testy paměťové).
 *  - own: ZALOŽÍ relaci (pozvánka k nahlížení + k úpravám), po pádu / restartu ji obnoví ze session.json pod týmž odkazem;
 *  - join: připojí se odkazem od člověka a zůstane v relaci mezi běhy; po výpadku se připojí znovu.
 * Dokumenty od běhů (live-dir.ts `box/`) slučuje ROZDÍLEM proti poslednímu stavu agenta, takže práci lidí v téže relaci
 * nepřepíše (dřívější `run --live <odkaz>` posílal celý dokument a souběžnou změnu kolegy vracel).
 */
import { blobOf, blobRefsIn, embedBlobs, internBlobs, putBlobAs } from "../blobs";
import { liveCodeFrom, liveUrl } from "../live/link";
import type { LiveStore } from "../live/php";
import { LiveJoinError, LiveSession, liveTextTag } from "../live/session";
import type { LiveTransport } from "../live/transport";
import { isWorkspace, rebaseDoc, type LiveWorkspace, type WsTab } from "../live/workspace";
import { emptyDoc, uid, type CadDoc } from "../types";
import type { BoxMsg, HoldState, LiveState, WorkspaceFile } from "./live-dir";
import { quiet } from "../w28hlaseni/quiet";

export type HolderIo = {
  transport: () => LiveTransport;
  store?: LiveStore;
  save(s: LiveState): void;
  workspace(w: WorkspaceFile): void;
  log?(m: string): void;
  /** testy: rychlejší odesílání */
  flushMs?: number;
  joinTimeoutMs?: number;
};
const blobs = { refsIn: (v: unknown) => [...blobRefsIn(v)], get: (ref: string) => blobOf(ref), put: (ref: string, bytes: Uint8Array) => putBlobAs(ref.replace(/^mnblob:/, ""), bytes) };
/** záložka, dokud agent nic neudělal – člověk po otevření odkazu hned ví, že je připojen */
export const WAITING_ID = "agent-waiting";

export class LiveHolder {
  private s: LiveSession | null = null;
  private tr: LiveTransport | null = null;
  /** poslední dokument agenta po (běh|klíč) a po záložce */
  private runBase = new Map<string, CadDoc>();
  private runTab = new Map<string, string>();
  private sent = 0;
  error: string | null = null;
  ended: string | null = null;
  /** relace člověka: poslední změna stavu / účastníků (nečinnost) */
  activeAt = Date.now();
  constructor(
    readonly state: LiveState,
    private readonly io: HolderIo,
  ) {}

  /** odpojí dosavadní relaci (událost „ended“ vlastního odchodu se nepočítá jako konec) */
  private async dropSession(how: (s: LiveSession) => Promise<void>) {
    const s = this.s;
    this.s = null;
    if (s) await how(s).catch((bug0) => quiet(bug0, "live-holder.dropSession", undefined));
    this.tr?.close();
    this.tr = null;
  }
  private opts() {
    this.tr = this.io.transport();
    return { transport: this.tr, ...(this.io.store ? { store: this.io.store } : {}), name: this.state.name, ver: "", blobs, flushMs: this.io.flushMs ?? 60, ...(this.io.joinTimeoutMs ? { joinTimeoutMs: this.io.joinTimeoutMs } : {}) };
  }
  private ws(): LiveWorkspace {
    const w = this.s?.workspace();
    return isWorkspace(w) ? w : { tabs: [] };
  }

  /** založí / obnoví / připojí; chyba = výjimka (LiveJoinError u join) */
  async start(initial?: LiveWorkspace | null): Promise<void> {
    await this.dropSession((s) => s.leave());
    const st = this.state;
    delete st.ended;
    this.ended = null;
    if (st.mode === "own") {
      const s = st.host ? await LiveSession.resume(st.host, this.opts()) : await LiveSession.host(this.opts());
      this.s = s;
      this.wire(s);
      if (!(s.restoredFromStore && isWorkspace(s.workspace()))) {
        const waiting: WsTab = { id: WAITING_ID, kind: "part", title: st.name, doc: { ...emptyDoc(st.name), kind: "part" } as CadDoc };
        s.setLocal(initial?.tabs.length ? initial : { tabs: [waiting] });
        await s.flush();
      }
      // agent vede: nově příchozí ho sleduje – aplikace za ním přepíná záložku (vlastní pohled sledování ukončí jako jindy)
      s.setEph({ lead: true, tab: this.ws().tabs[0]?.id });
      const now = Date.now();
      const valid = (role: "view" | "edit") => s.invites().find((i) => i.role === role && !i.revoked && i.exp > now);
      for (const role of ["view", "edit"] as const) {
        const inv = valid(role) ?? (await s.createInvite(role));
        st[role] = liveUrl(inv.code, st.page);
        if (role === "view") st.exp = inv.exp;
      }
    } else {
      const code = liveCodeFrom(st.link ?? "");
      if (!code) throw new LiveJoinError("notfound");
      const s = await LiveSession.join(code, this.opts());
      this.s = s;
      this.wire(s);
      st.role = s.role === "view" ? "view" : "edit";
      const t0 = Date.now();
      while (!(s.hasState && isWorkspace(s.workspace())) && Date.now() - t0 < 15_000 && !s.ended) await new Promise((r) => setTimeout(r, 40));
      if (!(s.hasState && isWorkspace(s.workspace()))) throw new Error("live: společný stav relace nedorazil");
      s.setEph({ tab: this.pick()?.id });
    }
    this.save();
    this.publishWorkspace();
  }
  private wire(s: LiveSession) {
    s.on("workspace", () => {
      this.activeAt = Date.now();
      this.publishWorkspace();
      this.save();
    });
    const switched = () => {
      this.activeAt = Date.now();
      if (this.s === s && (this.pick()?.id ?? null) !== this.lastActive) this.publishWorkspace(); // člověk přepnul záložku → běh bude pracovat na ní
    };
    s.on("peers", switched);
    s.on("eph", switched);
    // pozvánka nahrazená po odebrání jiného účastníka: další připojení už jen novým kódem
    s.on("myInvite", (inv) => {
      this.state.link = liveUrl(inv.code, this.state.page);
      this.save();
    });
    s.on("invites", () => this.save());
    s.on("ended", (why) => {
      if (this.s !== s) return;
      this.ended = String(why ?? "ended");
      this.state.ended = this.ended;
      this.save();
    });
  }
  private save() {
    if (this.s?.isOwner) this.state.host = this.s.saveHost() ?? this.state.host;
    this.io.save(this.state);
  }
  /** záložka, na které je zakladatel, jinak první s dokumentem */
  private pick(): WsTab | null {
    const tabs = this.ws().tabs.filter((t) => t.doc && t.kind !== "drawing");
    const o = this.s?.peers().find((p) => p.role === "owner" && !p.me);
    return tabs.find((t) => t.id === o?.eph.tab) ?? tabs[0] ?? null;
  }
  private lastActive: string | null | undefined;
  private publishWorkspace() {
    this.lastActive = this.pick()?.id ?? null;
    this.io.workspace({ at: Date.now(), active: this.lastActive, tabs: this.ws().tabs.map((t) => (t.doc ? { ...t, doc: embedBlobs(t.doc) as CadDoc } : t)) });
  }

  /** sloučí dokumenty běhů do společného stavu; true = něco se změnilo */
  apply(msgs: BoxMsg[]): boolean {
    const s = this.s;
    if (!s || !s.canWrite || !msgs.length) return false;
    let tabs = this.ws().tabs.slice();
    let active: string | null = null;
    let changed = false;
    const bases = (this.state.bases ??= {});
    for (const m of msgs) {
      const doc = internBlobs(m.doc);
      const rk = `${m.run}|${m.key}`;
      let id = m.tab ?? this.runTab.get(rk);
      if (!id || !tabs.some((t) => t.id === id)) {
        // nový dokument běhu: záložka téhož názvu a druhu, kterou v tomto běhu ještě nemá jiný dokument
        const used = new Set([...this.runTab].filter(([k]) => k.startsWith(`${m.run}|`) && k !== rk && !k.endsWith("|pending")).map(([, v]) => v));
        id = tabs.find((t) => t.kind === m.kind && t.title === m.title && t.doc && !used.has(t.id))?.id;
      }
      const cur = tabs.find((t) => t.id === id);
      if (m.tab && !cur) continue; // člověk záložku mezitím zavřel
      const base = this.runBase.get(rk) ?? (m.base ? internBlobs(m.base) : undefined) ?? (id ? bases[id] : undefined);
      let next = doc;
      if (cur?.doc && base) next = rebaseDoc(cur.doc, base, doc);
      if (!cur) {
        id = uid();
        tabs = [...tabs.filter((t) => t.id !== WAITING_ID), { id, kind: m.kind, title: m.title, doc }];
        changed = true;
      } else if (JSON.stringify(cur.doc) !== JSON.stringify(next)) {
        tabs = tabs.map((t) => (t.id === id ? { ...t, title: next.name || t.title, doc: next } : t));
        changed = true;
      }
      this.runTab.set(rk, id!);
      this.runBase.set(rk, doc);
      bases[id!] = doc;
      active = id!;
    }
    if (this.runBase.size > 60) for (const k of [...this.runBase.keys()].slice(0, 30)) (this.runBase.delete(k), this.runTab.delete(k));
    if (changed) {
      s.setLocal({ tabs });
      this.sent++;
      this.activeAt = Date.now();
    }
    if (active) s.setEph({ tab: active });
    return changed;
  }
  async flush() {
    await this.s?.flush().catch((bug0) => quiet(bug0, "live-holder.flush", undefined));
    this.publishWorkspace();
    this.save();
  }
  /** odeslané změny ještě neodešly (výpadek) */
  status(): HoldState {
    const s = this.s;
    return { pid: process.pid, at: Date.now(), conn: s ? s.state : "starting", ready: !!s && !this.error, me: this.state.name, role: s?.role ?? "", peers: (s?.peers() ?? []).filter((p) => !p.me).map((p) => ({ name: p.name, role: p.role })), sent: this.sent, ...(s && !s.isOwner ? { tag: liveTextTag(s) } : {}), ...(this.error ? { error: this.error } : {}) };
  }
  /** ukončí relaci pro všechny (own) / odejde (join) */
  async end() {
    await this.dropSession((s) => (s.isOwner ? s.end() : s.leave()));
    this.state.ended = "ended";
    this.io.save(this.state);
  }
  /** držitel končí (nečinnost, signál), relace zůstává – další běh ji obnoví */
  async leave() {
    await this.flush();
    await this.dropSession((s) => s.leave());
    this.io.save(this.state);
  }
}
