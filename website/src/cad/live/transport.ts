/**
 * Přenos živé relace za JEDNÍM rozhraním (vlna 24, kolo 5 – K13): relace (session.ts) neví, kudy zprávy jdou.
 *  – SupabaseTransport: Supabase Realtime (Broadcast + Presence) přes vlastního klienta realtime.ts – hlavní cesta;
 *  – PhpTransport (php.ts): nouzový režim „omezené spojení“ přes public/cad/share/store.php (PHP 5.6) – dotazování po ~1 s;
 *  – AutoTransport: Supabase jako hlavní cesta, PHP jako záloha (výpadek služby / síť bez WebSocketu) i most k účastníkům,
 *    kteří jsou jen na PHP (souběh: zprávy jdou oběma cestami, relace duplicity zahodí podle odesílatele a pořadí);
 *  – MemoryTransport: paměťová pro testy – umí zpoždění, kolísání, ztráty zpráv, výpadek a pozdní příchod.
 * Zprávy jsou obyčejné objekty JSON (už zašifrované relací); přenos je jen přeposílá ostatním v kanálu (ne odesílateli).
 */
import { liveConfig, type LiveConfig } from "./config";
import { RealtimeSocket, type PresenceState, type RtChannelState, type WsCtor } from "./realtime";

export type { PresenceState };
export type WireMsg = Record<string, unknown>;
/** stav spojení pro účastníka: zelená / oranžová „obnovuji“ / šedá „offline“ (L10) */
/** limited = nouzový režim přes PHP (omezené spojení – pomalejší, ale nic se neztrácí) */
export type LiveConnState = "online" | "limited" | "connecting" | "offline";
/** je spojení použitelné (online nebo nouzový režim) */
export const connUp = (s: LiveConnState) => s === "online" || s === "limited";

export interface LiveRoom {
  readonly topic: string;
  /** rozešle zprávu ostatním v kanálu; false = neodešlo (výpadek – zpráva čeká ve frontě a odejde po obnovení) */
  send(msg: WireMsg): Promise<boolean>;
  onMessage(cb: (msg: WireMsg) => void): () => void;
  /** presence: údaje tohoto účastníka (po výpadku se zopakují samy) */
  track(meta: Record<string, unknown>): void;
  peers(): PresenceState;
  onPeers(cb: (p: PresenceState) => void): () => void;
  state(): LiveConnState;
  onState(cb: (s: LiveConnState) => void): () => void;
  leave(): Promise<void>;
}
export interface LiveTransport {
  readonly kind: "supabase" | "php" | "memory" | "auto";
  /** vstoupí do kanálu `topic`; `presenceKey` = id účastníka v presence */
  join(topic: string, presenceKey: string): Promise<LiveRoom>;
  /** místnost hned (zprávy čekají ve frontě) + slib vstupu – AutoTransport nečeká na hlavní přenos donekonečna */
  open?(topic: string, presenceKey: string): { room: LiveRoom; joined: Promise<void> };
  /** stav celého spojení */
  state(): LiveConnState;
  close(): void;
}

/* ───────────────────────── Supabase Realtime ───────────────────────── */
const rtState = (s: RtChannelState): LiveConnState => (s === "joined" ? "online" : s === "closed" || s === "leaving" ? "offline" : "connecting");

export class SupabaseTransport implements LiveTransport {
  readonly kind = "supabase" as const;
  readonly socket: RealtimeSocket;
  constructor(cfg: LiveConfig | null = liveConfig(), opts: { WebSocket?: WsCtor; log?: (m: string) => void } = {}) {
    if (!cfg) throw new Error("live: Supabase není nastavené");
    this.socket = new RealtimeSocket({ url: cfg.url, apiKey: cfg.key, WebSocket: opts.WebSocket, log: opts.log });
    this.socket.connect();
  }
  state(): LiveConnState {
    return this.socket.status === "open" ? "online" : this.socket.status === "connecting" ? "connecting" : "offline";
  }
  async join(topic: string, presenceKey: string): Promise<LiveRoom> {
    const o = this.open(topic, presenceKey);
    await o.joined;
    return o.room;
  }
  open(topic: string, presenceKey: string): { room: LiveRoom; joined: Promise<void> } {
    const ch = this.socket.channel(`mncad:${topic}`, { presenceKey });
    const room: LiveRoom = {
      topic,
      send: async (msg) => (await ch.send("m", msg)) === "ok",
      onMessage: (cb) => ch.on("m", (p) => cb(p as WireMsg)),
      track: (meta) => ch.track(meta),
      peers: () => ch.presence,
      onPeers: (cb) => ch.onPresence(cb),
      state: () => rtState(ch.state),
      onState: (cb) => ch.onState((s) => cb(rtState(s))),
      leave: () => ch.leave(),
    };
    return { room, joined: ch.join() };
  }
  /** síť je zpět (prohlížeč „online“): nové spojení hned, ne až po odstupu opětovného připojení */
  reconnectNow() {
    this.socket.dropSocket();
    this.socket.connect();
  }
  close() {
    this.socket.disconnect();
  }
}

/* ───────────────────────── paměťová (testy) ───────────────────────── */
export type MemoryNet = {
  /** zpoždění doručení [ms] */
  delay?: number;
  /** náhodné kolísání zpoždění ± [ms] (pořadí zpráv od jednoho odesílatele se zachová jako u WebSocketu) */
  jitter?: number;
  /** podíl ztracených zpráv 0–1 (prchavé i trvalé – relace musí díry dorovnat) */
  loss?: number;
  /** zpoždění presence [ms] (Supabase ≈ 1–2 s) */
  presenceDelay?: number;
};
type MemRoom = { client: MemoryTransport; topic: string; key: string; meta: Record<string, unknown> | null; cbs: Set<(m: WireMsg) => void>; peerCbs: Set<(p: PresenceState) => void>; stateCbs: Set<(s: LiveConnState) => void>; presence: PresenceState; lastAt: number; left: boolean };

/** Síť pro paměťový přenos: kanály, zpoždění, ztráty, výpadky. Deterministická (seed) – testy se opakují stejně. */
export class MemoryHub {
  net: Required<MemoryNet>;
  private rooms = new Map<string, Set<MemRoom>>();
  private seed: number;
  /** doručené / ztracené zprávy (měření v testech) */
  stats = { sent: 0, delivered: 0, lost: 0 };
  constructor(net: MemoryNet = {}, seed = 1) {
    this.net = { delay: 0, jitter: 0, loss: 0, presenceDelay: 0, ...net };
    this.seed = seed >>> 0 || 1;
  }
  rnd() {
    // xorshift32
    let x = this.seed;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.seed = x >>> 0;
    return this.seed / 4294967296;
  }
  client(name = "c"): MemoryTransport {
    return new MemoryTransport(this, name);
  }
  /** @internal */
  add(r: MemRoom) {
    let set = this.rooms.get(r.topic);
    if (!set) this.rooms.set(r.topic, (set = new Set()));
    set.add(r);
  }
  /** @internal */
  remove(r: MemRoom) {
    this.rooms.get(r.topic)?.delete(r);
    this.syncPresence(r.topic);
  }
  /** @internal rozešle zprávu ostatním online v kanálu */
  deliver(from: MemRoom, msg: WireMsg) {
    const set = this.rooms.get(from.topic);
    if (!set) return;
    const text = JSON.stringify(msg); // jako po drátě: kopie, žádné sdílené objekty
    for (const r of set) {
      if (r === from || r.left) continue;
      this.stats.sent++;
      if (this.net.loss > 0 && this.rnd() < this.net.loss) {
        this.stats.lost++;
        continue;
      }
      const d = Math.max(0, this.net.delay + (this.net.jitter ? (this.rnd() * 2 - 1) * this.net.jitter : 0));
      const at = Math.max(r.lastAt, Date.now() + d); // pořadí od jednoho odesílatele zachované
      r.lastAt = at;
      setTimeout(() => {
        if (r.left || !r.client.online) {
          this.stats.lost++;
          return;
        }
        this.stats.delivered++;
        const m = JSON.parse(text) as WireMsg;
        for (const cb of r.cbs) cb(m);
      }, at - Date.now());
    }
  }
  /** @internal přepočítá presence kanálu a rozešle ji online účastníkům (se zpožděním presence) */
  syncPresence(topic: string) {
    const set = this.rooms.get(topic);
    if (!set) return;
    const state: PresenceState = {};
    for (const r of set) if (!r.left && r.client.online && r.meta) (state[r.key] ??= []).push({ ...r.meta, phx_ref: `${r.client.name}:${r.key}` });
    const json = JSON.stringify(state);
    setTimeout(() => {
      for (const r of set) {
        if (r.left || !r.client.online) continue;
        r.presence = JSON.parse(json) as PresenceState;
        for (const cb of r.peerCbs) cb(r.presence);
      }
    }, this.net.presenceDelay);
  }
  /** @internal */
  topicsOf(client: MemoryTransport): string[] {
    const out: string[] = [];
    for (const [t, set] of this.rooms) for (const r of set) if (r.client === client) out.push(t);
    return out;
  }
}

export class MemoryTransport implements LiveTransport {
  readonly kind = "memory" as const;
  online = true;
  private mine = new Set<MemRoom>();
  private queue: { r: MemRoom; msg: WireMsg }[] = [];
  private stateCbs = new Set<(s: LiveConnState) => void>();
  constructor(
    readonly hub: MemoryHub,
    readonly name: string,
  ) {}
  state(): LiveConnState {
    return this.online ? "online" : "offline";
  }
  /** výpadek spojení (true = zpět online): zprávy odeslané během výpadku odejdou po obnovení, příchozí se ztratí */
  setOnline(on: boolean) {
    if (this.online === on) return;
    this.online = on;
    for (const r of this.mine) for (const cb of r.stateCbs) cb(on ? "online" : "connecting");
    for (const cb of this.stateCbs) cb(on ? "online" : "connecting");
    const topics = new Set([...this.mine].map((r) => r.topic));
    for (const t of topics) this.hub.syncPresence(t);
    if (on) {
      const q = this.queue.splice(0);
      for (const { r, msg } of q) if (!r.left) this.hub.deliver(r, msg);
    }
  }
  /** výpadek na `ms` milisekund */
  outage(ms: number) {
    this.setOnline(false);
    setTimeout(() => this.setOnline(true), ms);
  }
  async join(topic: string, presenceKey: string): Promise<LiveRoom> {
    const r: MemRoom = { client: this, topic, key: presenceKey, meta: null, cbs: new Set(), peerCbs: new Set(), stateCbs: new Set(), presence: {}, lastAt: 0, left: false };
    this.mine.add(r);
    this.hub.add(r);
    if (this.hub.net.delay) await new Promise((res) => setTimeout(res, this.hub.net.delay));
    const room: LiveRoom = {
      topic,
      send: async (msg) => {
        if (r.left) return false;
        if (!this.online) {
          this.queue.push({ r, msg });
          return false;
        }
        this.hub.deliver(r, msg);
        return true;
      },
      onMessage: (cb) => {
        r.cbs.add(cb);
        return () => void r.cbs.delete(cb);
      },
      track: (meta) => {
        r.meta = meta;
        this.hub.syncPresence(topic);
      },
      peers: () => r.presence,
      onPeers: (cb) => {
        r.peerCbs.add(cb);
        return () => void r.peerCbs.delete(cb);
      },
      state: () => (r.left ? "offline" : this.online ? "online" : "connecting"),
      onState: (cb) => {
        r.stateCbs.add(cb);
        return () => void r.stateCbs.delete(cb);
      },
      leave: async () => {
        if (r.left) return;
        r.left = true;
        this.mine.delete(r);
        this.hub.remove(r);
      },
    };
    return room;
  }
  close() {
    for (const r of [...this.mine]) {
      r.left = true;
      this.hub.remove(r);
    }
    this.mine.clear();
  }
}
