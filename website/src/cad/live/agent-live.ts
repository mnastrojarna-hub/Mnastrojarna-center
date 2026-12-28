/**
 * Agent jako pojmenovaný účastník živé relace (vlna 24, kolo 5 – K13, L5): CLI `mncad run skript.txt --live <odkaz|kód>
 * --live-name "Agent"` se připojí k relaci pozvánkou (jako každý jiný účastník – šifrování, podpisy, role pozvánky),
 * převezme dokument záložky (`--live-tab`, jinak záložku, na které je zakladatel, jinak první díl / sestavu), provede
 * skript a po KAŽDÉ operaci pošle změnu ostatním – vidí ho v seznamu účastníků jménem a jeho změny živě. Pozvánka
 * k nahlížení = agent jen čte (výstupy, měření), nic nepošle.
 *
 * Totéž jádro (LiveSession) jako v prohlížeči; přenos dává volající (CLI: Supabase Realtime přes WebSocket Node 22).
 */
import type { CadDoc } from "../types";
import { liveCodeFrom } from "./link";
import type { LiveStore } from "./php";
import { setTextIdTag } from "../agent-sketch";
import { LiveJoinError, LiveSession, liveTextTag } from "./session";
import type { LiveTransport } from "./transport";
import { rebaseDoc, type LiveWorkspace, type WsTab } from "./workspace";
import { quiet } from "../w28hlaseni/quiet";

export type LiveAgentOptions = {
  transport: LiveTransport;
  store?: LiveStore;
  name: string;
  /** verze (výchozí jako aplikace: protokol + NEXT_PUBLIC_CAD_BUILD) */
  ver?: string;
  /** jak dlouho čekat na společný stav po vstupu [ms] */
  syncMs?: number;
  joinTimeoutMs?: number;
  flushMs?: number;
  log?: (m: string) => void;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isWs = (w: unknown): w is LiveWorkspace => !!w && typeof w === "object" && Array.isArray((w as LiveWorkspace).tabs);

export class LiveAgent {
  private sent = 0;
  private constructor(readonly s: LiveSession) {}

  /** připojí se pozvánkou (odkaz /l#KÓD nebo kód) a počká na společný stav */
  static async connect(link: string, o: LiveAgentOptions): Promise<LiveAgent> {
    const code = liveCodeFrom(link);
    if (!code) throw new LiveJoinError("notfound");
    const s = await LiveSession.join(code, {
      transport: o.transport,
      ...(o.store ? { store: o.store } : {}),
      name: o.name.trim().slice(0, 40) || "Agent",
      ver: o.ver ?? "" /* vlna 26: agent nemá sestavení webu – kolega nemá co „obnovit“; rozdíl výpočtu hlídá otisk geometrie */,
      joinTimeoutMs: o.joinTimeoutMs ?? 15_000,
      flushMs: o.flushMs ?? 60,
      ...(o.log ? { log: o.log } : {}),
    });
    const t0 = Date.now();
    while (!(s.hasState && isWs(s.workspace())) && Date.now() - t0 < (o.syncMs ?? 15_000)) await sleep(40);
    if (!(s.hasState && isWs(s.workspace()))) {
      await s.leave().catch((bug0) => quiet(bug0, "agent-live.connect", undefined));
      throw new Error("live: společný stav relace nedorazil");
    }
    // presence ostatních (kdo je v relaci) – nejvýš 2 s, ať protokol vypíše účastníky
    const t1 = Date.now();
    while (s.peers().length < 2 && Date.now() - t1 < 2000) await sleep(40);
    s.setEph({ panel: "agent" });
    // OPP-2: textová id entit, které agent přidá, s příponou účastníka (nekolidují s entitami ostatních)
    setTextIdTag(() => liveTextTag(s));
    s.on("ended", () => setTextIdTag(null));
    return new LiveAgent(s);
  }

  get role() {
    return this.s.role;
  }
  get canWrite() {
    return this.s.canWrite;
  }
  /** odeslané změny (počet zveřejnění dokumentu) */
  get published() {
    return this.sent;
  }
  workspace(): LiveWorkspace {
    const w = this.s.workspace();
    return isWs(w) ? w : { tabs: [] };
  }
  /** záložka k práci: podle id nebo názvu; jinak ta, na které je zakladatel; jinak první díl / sestava / 2D výkres */
  pickTab(want?: string): WsTab | null {
    const tabs = this.workspace().tabs.filter((t) => t.kind !== "drawing" && t.doc);
    if (want) {
      const w = want.trim().toLowerCase();
      return tabs.find((t) => t.id === want) ?? tabs.find((t) => t.title.toLowerCase() === w) ?? tabs.find((t) => t.title.toLowerCase().includes(w)) ?? null;
    }
    const owner = this.s.peers().find((p) => p.role === "owner" && !p.me);
    const ot = owner?.eph.tab ? tabs.find((t) => t.id === owner.eph.tab) : undefined;
    return ot ?? tabs.find((t) => t.kind === "part" || t.kind === "assembly") ?? tabs[0] ?? null;
  }
  /** dokument záložky (aktuální společný stav) */
  doc(tabId: string): CadDoc | null {
    return this.workspace().tabs.find((t) => t.id === tabId)?.doc ?? null;
  }
  /** pošle ostatním nový dokument záložky (jen rozdíl); `base` = poslední dokument agenta – práce lidí mezitím se zachová (vlna 26); false = nahlížející / beze změny */
  publish(tabId: string, doc: CadDoc, base?: CadDoc): boolean {
    if (!this.s.canWrite) return false;
    const w = this.workspace();
    const cur = w.tabs.find((t) => t.id === tabId);
    if (!cur || JSON.stringify(cur.doc) === JSON.stringify(doc)) return false;
    const next = base && cur.doc ? rebaseDoc(cur.doc, base, doc) : doc;
    if (JSON.stringify(cur.doc) === JSON.stringify(next)) return false;
    this.s.setLocal({ tabs: w.tabs.map((t) => (t.id === tabId ? { ...t, title: next.name || t.title, doc: next } : t)) });
    this.s.setEph({ tab: tabId });
    this.sent++;
    return true;
  }
  /** stav pro protokol: role, spojení, účastníci */
  statusText(): string {
    const ps = this.s.peers();
    const who = ps.map((p) => `${p.name}${p.role === "owner" ? " (zakladatel)" : p.role === "view" ? " (nahlíží)" : ""}${p.me ? " = já" : ""}`).join(", ");
    return `role=${this.s.role} spojení=${this.s.state} účastníci=${ps.length} [${who}]`;
  }
  /** dořeší odeslání a odpojí se (relace běží dál) */
  async finish(): Promise<void> {
    await this.s.flush().catch((bug0) => quiet(bug0, "agent-live.finish", undefined));
    await sleep(150);
    await this.s.leave().catch((bug0) => quiet(bug0, "agent-live.finish.2", undefined));
  }
}
