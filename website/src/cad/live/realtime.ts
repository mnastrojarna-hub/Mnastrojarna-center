import { noteBug } from "../w28hlaseni/quiet";

/**
 * Malý klient Supabase Realtime (vlna 24, kolo 5 – živý sdílený odkaz, balík K13) BEZ knihovny @supabase/realtime-js:
 * majitel nasazuje `git pull; cd website; npm run build:ftp` bez `npm install`, takže žádná nová závislost.
 *
 * Protokol = Phoenix kanály přes WebSocket, serializace JSON (vsn 1.0.0): zpráva `{topic, event, payload, ref, join_ref}`.
 *  – připojení: `wss://<projekt>.supabase.co/realtime/v1/websocket?apikey=<veřejný klíč>&vsn=1.0.0`;
 *  – vstup do kanálu: `phx_join` s `config: {broadcast: {self, ack}, presence: {key, enabled}, private: false}` → `phx_reply`;
 *  – Broadcast: `event: "broadcast"`, `payload: {type: "broadcast", event, payload}` (server rozešle ostatním v kanálu);
 *  – Presence: `event: "presence"`, `payload: {type: "presence", event: "track" | "untrack", payload}` → server posílá
 *    `presence_state` (celý stav) a `presence_diff` ({joins, leaves}) – slučování podle Phoenix.Presence;
 *  – heartbeat: `topic: "phoenix", event: "heartbeat"` každých 25 s; bez odpovědi do dalšího = spojení mrtvé → nové;
 *  – opětovné připojení s odstupem 1 / 2 / 5 / 10 s, po něm znovu vstup do kanálů a znovu presence.
 * Ověřeno proti skutečnému projektu (scripts/live-probe.mjs, zápis měření v plánu a v poznámkách kola).
 */

export type RtStatus = "connecting" | "open" | "closed";
export type RtChannelState = "closed" | "joining" | "joined" | "errored" | "leaving";
export type PresenceMeta = Record<string, unknown> & { phx_ref?: string };
/** presence: klíč účastníka → jeho připojení (jeden člověk může mít víc karet) */
export type PresenceState = Record<string, PresenceMeta[]>;
type Msg = { topic: string; event: string; payload: unknown; ref: string | null; join_ref?: string | null };
type WsLike = {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((ev: unknown) => void) | null;
  onclose: ((ev: { code?: number; reason?: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
};
export type WsCtor = new (url: string) => WsLike;

export type RealtimeOptions = {
  /** https://<projekt>.supabase.co (nebo přímo wss://…/realtime/v1) */
  url: string;
  /** veřejný klíč (publishable / anon) */
  apiKey: string;
  /** jiná implementace WebSocketu (testy); výchozí globální WebSocket */
  WebSocket?: WsCtor;
  heartbeatMs?: number;
  /** časový limit odpovědi na push (vstup, broadcast s potvrzením) */
  timeoutMs?: number;
  /** odstupy opětovného připojení [ms] */
  backoff?: number[];
  log?: (msg: string) => void;
};

/** adresa WebSocketu z adresy projektu */
export function realtimeWsUrl(url: string, apiKey: string): string {
  const base = url.trim().replace(/\/+$/, "");
  const ws = /^wss?:\/\//i.test(base) ? base : base.replace(/^http/i, "ws");
  const path = /\/realtime\/v1$/.test(ws) ? `${ws}/websocket` : /\/websocket$/.test(ws) ? ws : `${ws}/realtime/v1/websocket`;
  return `${path}?apikey=${encodeURIComponent(apiKey)}&vsn=1.0.0`;
}

/** Phoenix.Presence: sloučí celý stav ze serveru do místního (připojení se poznají podle phx_ref) */
export function presenceSyncState(cur: PresenceState, next: Record<string, { metas: PresenceMeta[] }>): PresenceState {
  const out: PresenceState = {};
  for (const [k, v] of Object.entries(next ?? {})) if (v?.metas?.length) out[k] = v.metas.map((m) => ({ ...m }));
  void cur;
  return out;
}
/** Phoenix.Presence: použije rozdíl {joins, leaves} */
export function presenceSyncDiff(cur: PresenceState, diff: { joins?: Record<string, { metas: PresenceMeta[] }>; leaves?: Record<string, { metas: PresenceMeta[] }> }): PresenceState {
  const out: PresenceState = {};
  for (const [k, v] of Object.entries(cur)) out[k] = [...v];
  for (const [k, v] of Object.entries(diff.joins ?? {})) {
    const refs = new Set((v.metas ?? []).map((m) => m.phx_ref));
    out[k] = [...(out[k] ?? []).filter((m) => !refs.has(m.phx_ref)), ...(v.metas ?? [])];
  }
  for (const [k, v] of Object.entries(diff.leaves ?? {})) {
    const refs = new Set((v.metas ?? []).map((m) => m.phx_ref));
    const left = (out[k] ?? []).filter((m) => !refs.has(m.phx_ref));
    if (left.length) out[k] = left;
    else delete out[k];
  }
  return out;
}

type Pending = { resolve: (r: { status: string; response: unknown }) => void; timer: ReturnType<typeof setTimeout> };

export class RealtimeChannel {
  state: RtChannelState = "closed";
  joinRef: string | null = null;
  presence: PresenceState = {};
  private tracked: Record<string, unknown> | null = null;
  private bcast = new Map<string, Set<(payload: unknown) => void>>();
  private presenceCbs = new Set<(p: PresenceState) => void>();
  private stateCbs = new Set<(s: RtChannelState, why?: string) => void>();
  private joinWaiters: { resolve: () => void; reject: (e: Error) => void }[] = [];
  /** zprávy odeslané před vstupem do kanálu – odejdou hned po něm */
  private queue: Msg[] = [];
  readonly socket: RealtimeSocket;
  readonly topic: string;
  readonly opts: { presenceKey: string; self?: boolean; ack?: boolean };
  constructor(socket: RealtimeSocket, topic: string, opts: { presenceKey: string; self?: boolean; ack?: boolean }) {
    this.socket = socket;
    this.topic = topic;
    this.opts = opts;
  }

  /** vstoupí do kanálu (i po opětovném připojení – volá socket) */
  join(): Promise<void> {
    if (this.state === "joined") return Promise.resolve();
    const p = new Promise<void>((resolve, reject) => this.joinWaiters.push({ resolve, reject }));
    if (this.state !== "joining") this.rejoin();
    return p;
  }
  /** @internal */
  rejoin() {
    if (this.state === "leaving") return;
    if (!this.socket.isOpen()) {
      this.setState("joining");
      this.socket.connect();
      return;
    }
    this.setState("joining");
    const ref = this.socket.makeRef();
    this.joinRef = ref;
    const payload = { config: { broadcast: { self: !!this.opts.self, ack: !!this.opts.ack }, presence: { key: this.opts.presenceKey, enabled: true }, postgres_changes: [], private: false } };
    this.socket.push({ topic: this.topic, event: "phx_join", payload, ref, join_ref: ref }, (r) => {
      if (r.status === "ok") {
        this.setState("joined");
        const w = this.joinWaiters.splice(0);
        for (const x of w) x.resolve();
        if (this.tracked) this.pushTrack(this.tracked);
        const q = this.queue.splice(0);
        for (const m of q) this.socket.push({ ...m, join_ref: this.joinRef }, null);
      } else {
        const why = r.status === "timeout" ? "timeout" : JSON.stringify(r.response ?? r.status).slice(0, 200);
        this.setState("errored", why);
        if (r.status !== "timeout") {
          const w = this.joinWaiters.splice(0);
          for (const x of w) x.reject(new Error(`realtime join: ${why}`));
        }
        this.socket.scheduleRejoin(this);
      }
    });
  }
  private setState(s: RtChannelState, why?: string) {
    if (this.state === s) return;
    this.state = s;
    for (const cb of this.stateCbs) cb(s, why);
  }
  onState(cb: (s: RtChannelState, why?: string) => void) {
    this.stateCbs.add(cb);
    return () => void this.stateCbs.delete(cb);
  }
  on(event: string, cb: (payload: unknown) => void) {
    let set = this.bcast.get(event);
    if (!set) this.bcast.set(event, (set = new Set()));
    set.add(cb);
    return () => void set!.delete(cb);
  }
  onPresence(cb: (p: PresenceState) => void) {
    this.presenceCbs.add(cb);
    return () => void this.presenceCbs.delete(cb);
  }
  /**
   * Broadcast ostatním v kanálu. S `ack` čeká na potvrzení serveru ("ok" / "timeout" / "error"); bez něj "ok" hned po
   * odeslání. Mimo kanál (výpadek) se zpráva zařadí a odejde po vstupu – vrátí "queued".
   */
  send(event: string, payload: unknown): Promise<"ok" | "timeout" | "error" | "queued"> {
    const msg: Msg = { topic: this.topic, event: "broadcast", payload: { type: "broadcast", event, payload }, ref: null };
    if (this.state !== "joined" || !this.socket.isOpen()) {
      this.queue.push(msg);
      if (this.queue.length > 2000) this.queue.splice(0, this.queue.length - 2000);
      return Promise.resolve("queued");
    }
    if (!this.opts.ack) {
      this.socket.push({ ...msg, ref: this.socket.makeRef(), join_ref: this.joinRef }, null);
      return Promise.resolve("ok");
    }
    return new Promise((resolve) => this.socket.push({ ...msg, ref: this.socket.makeRef(), join_ref: this.joinRef }, (r) => resolve(r.status === "ok" ? "ok" : r.status === "timeout" ? "timeout" : "error")));
  }
  /** presence: zveřejní / aktualizuje údaje účastníka (po opětovném připojení se zopakuje samo) */
  track(meta: Record<string, unknown>) {
    this.tracked = meta;
    if (this.state === "joined") this.pushTrack(meta);
  }
  untrack() {
    this.tracked = null;
    if (this.state === "joined") this.socket.push({ topic: this.topic, event: "presence", payload: { type: "presence", event: "untrack" }, ref: this.socket.makeRef(), join_ref: this.joinRef }, null);
  }
  private pushTrack(meta: Record<string, unknown>) {
    this.socket.push({ topic: this.topic, event: "presence", payload: { type: "presence", event: "track", payload: meta }, ref: this.socket.makeRef(), join_ref: this.joinRef }, null);
  }
  /** opustí kanál */
  leave(): Promise<void> {
    if (this.state === "closed") return Promise.resolve();
    const was = this.state;
    this.setState("leaving");
    this.socket.forget(this);
    if (was !== "joined" || !this.socket.isOpen()) {
      this.setState("closed");
      return Promise.resolve();
    }
    return new Promise((resolve) =>
      this.socket.push({ topic: this.topic, event: "phx_leave", payload: {}, ref: this.socket.makeRef(), join_ref: this.joinRef }, () => {
        this.setState("closed");
        resolve();
      }),
    );
  }
  /** @internal zpráva ze serveru pro tento kanál */
  handle(m: Msg) {
    if (m.join_ref && this.joinRef && m.join_ref !== this.joinRef && m.event !== "phx_reply") return; // zbytek starého vstupu
    switch (m.event) {
      case "broadcast": {
        const p = m.payload as { event?: string; payload?: unknown } | null;
        const set = p?.event ? this.bcast.get(p.event) : undefined;
        if (set) for (const cb of set) cb(p!.payload);
        const any = this.bcast.get("*");
        if (any && p) for (const cb of any) cb(p);
        break;
      }
      case "presence_state":
        this.presence = presenceSyncState(this.presence, m.payload as Record<string, { metas: PresenceMeta[] }>);
        for (const cb of this.presenceCbs) cb(this.presence);
        break;
      case "presence_diff":
        this.presence = presenceSyncDiff(this.presence, m.payload as Parameters<typeof presenceSyncDiff>[1]);
        for (const cb of this.presenceCbs) cb(this.presence);
        break;
      case "phx_error":
      case "phx_close":
        if (this.state === "leaving" || this.state === "closed") return;
        this.setState("errored", m.event);
        this.socket.scheduleRejoin(this);
        break;
      case "system": {
        const p = m.payload as { status?: string; message?: string } | null;
        if (p?.status === "error") {
          this.socket.log(`system error ${this.topic}: ${p.message}`);
          this.setState("errored", p.message ?? "system");
          this.socket.scheduleRejoin(this);
        }
        break;
      }
    }
  }
  /** @internal spojení spadlo – kanál čeká na nové */
  socketDown() {
    if (this.state === "leaving" || this.state === "closed") return;
    this.setState("errored", "socket");
  }
}

export class RealtimeSocket {
  private ws: WsLike | null = null;
  private refN = 0;
  private pending = new Map<string, Pending>();
  private channels = new Set<RealtimeChannel>();
  private hbTimer: ReturnType<typeof setInterval> | null = null;
  private hbRef: string | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private tries = 0;
  private closedByUser = false;
  private statusCbs = new Set<(s: RtStatus) => void>();
  status: RtStatus = "closed";
  /** počítadla pro měření (odeslané / přijaté zprávy, opětovná připojení) */
  stats = { sent: 0, recv: 0, reconnects: 0, bytesOut: 0, bytesIn: 0 };
  readonly wsUrl: string;
  private readonly Ws: WsCtor | undefined;
  private readonly heartbeatMs: number;
  private readonly timeoutMs: number;
  private readonly backoff: number[];
  private readonly logFn?: (m: string) => void;
  constructor(opts: RealtimeOptions) {
    this.wsUrl = realtimeWsUrl(opts.url, opts.apiKey);
    this.Ws = opts.WebSocket ?? (typeof WebSocket !== "undefined" ? (WebSocket as unknown as WsCtor) : undefined);
    this.heartbeatMs = opts.heartbeatMs ?? 25_000;
    this.timeoutMs = opts.timeoutMs ?? 10_000;
    this.backoff = opts.backoff ?? [1000, 2000, 5000, 10_000];
    this.logFn = opts.log;
  }
  log(m: string) {
    this.logFn?.(m);
  }
  makeRef() {
    return String(++this.refN);
  }
  isOpen() {
    return !!this.ws && this.ws.readyState === 1;
  }
  onStatus(cb: (s: RtStatus) => void) {
    this.statusCbs.add(cb);
    return () => void this.statusCbs.delete(cb);
  }
  private setStatus(s: RtStatus) {
    if (this.status === s) return;
    this.status = s;
    for (const cb of this.statusCbs) cb(s);
  }
  connect() {
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    if (!this.Ws) {
      this.setStatus("closed");
      return;
    }
    this.closedByUser = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.setStatus("connecting");
    let ws: WsLike;
    try {
      ws = new this.Ws(this.wsUrl);
    } catch (e) {
      this.log(`ws ctor: ${(e as Error).message}`);
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.tries = 0;
      this.setStatus("open");
      this.startHeartbeat();
      for (const ch of this.channels) if (ch.state !== "leaving") ch.rejoin();
    };
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      const text = typeof ev.data === "string" ? ev.data : "";
      this.stats.recv++;
      this.stats.bytesIn += text.length;
      let m: Msg;
      try {
        m = JSON.parse(text) as Msg;
      } catch (bug0) {
        noteBug(bug0, "realtime.connect");
        return;
      }
      this.onMsg(m);
    };
    ws.onerror = () => {
      /* onclose následuje */
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.stopHeartbeat();
      this.failPending();
      for (const ch of this.channels) ch.socketDown();
      this.setStatus("closed");
      this.log(`ws close ${ev?.code ?? ""} ${ev?.reason ?? ""}`);
      if (!this.closedByUser) this.scheduleReconnect();
    };
  }
  private scheduleReconnect() {
    if (this.closedByUser || this.reconnectTimer) return;
    const ms = this.backoff[Math.min(this.tries, this.backoff.length - 1)];
    this.tries++;
    this.stats.reconnects++;
    this.setStatus("connecting");
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, ms);
  }
  /** @internal kanál odmítnut / zavřen serverem – nový pokus za chvíli */
  scheduleRejoin(ch: RealtimeChannel) {
    setTimeout(() => {
      if (this.channels.has(ch) && ch.state === "errored" && this.isOpen()) ch.rejoin();
    }, this.backoff[0]);
  }
  private startHeartbeat() {
    this.stopHeartbeat();
    this.hbTimer = setInterval(() => {
      if (!this.isOpen()) return;
      if (this.hbRef) {
        // předchozí heartbeat bez odpovědi = spojení mrtvé (síť spadla bez zavření) → nové spojení
        this.hbRef = null;
        this.log("heartbeat timeout");
        this.dropSocket();
        return;
      }
      this.hbRef = this.makeRef();
      this.push({ topic: "phoenix", event: "heartbeat", payload: {}, ref: this.hbRef }, null);
    }, this.heartbeatMs);
  }
  private stopHeartbeat() {
    if (this.hbTimer) clearInterval(this.hbTimer);
    this.hbTimer = null;
    this.hbRef = null;
  }
  /** násilně zavře spojení (výpadek); opětovné připojení se postará o zbytek */
  dropSocket() {
    const ws = this.ws;
    if (!ws) return;
    try {
      ws.close(4000, "drop");
    } catch (bug0) {
      noteBug(bug0, "realtime.dropSocket");
      /* ignore */
    }
    // některé implementace onclose po close() nevolají hned – stav uklidit sami
    ws.onclose?.({ code: 4000, reason: "drop" });
  }
  private failPending() {
    const all = [...this.pending.values()];
    this.pending.clear();
    for (const p of all) {
      clearTimeout(p.timer);
      p.resolve({ status: "error", response: "socket closed" });
    }
  }
  /** @internal odešle zprávu; `cb` = čeká na phx_reply se stejným ref (nebo časový limit) */
  push(m: Msg, cb: ((r: { status: string; response: unknown }) => void) | null) {
    if (!this.ws || this.ws.readyState !== 1) {
      cb?.({ status: "error", response: "not connected" });
      return;
    }
    if (cb && m.ref) {
      const ref = m.ref;
      const timer = setTimeout(() => {
        this.pending.delete(ref);
        cb({ status: "timeout", response: null });
      }, this.timeoutMs);
      this.pending.set(ref, { resolve: cb, timer });
    }
    const text = JSON.stringify(m);
    this.stats.sent++;
    this.stats.bytesOut += text.length;
    this.ws.send(text);
  }
  private onMsg(m: Msg) {
    if (m.topic === "phoenix") {
      if (m.event === "phx_reply" && m.ref === this.hbRef) this.hbRef = null;
      return;
    }
    if (m.event === "phx_reply" && m.ref) {
      const p = this.pending.get(m.ref);
      if (p) {
        this.pending.delete(m.ref);
        clearTimeout(p.timer);
        const pl = (m.payload ?? {}) as { status?: string; response?: unknown };
        p.resolve({ status: pl.status ?? "error", response: pl.response });
      }
      return;
    }
    for (const ch of this.channels) if (ch.topic === m.topic) ch.handle(m);
  }
  /** kanál (téma) – „realtime:“ se přidá samo */
  channel(name: string, opts: { presenceKey: string; self?: boolean; ack?: boolean }): RealtimeChannel {
    const ch = new RealtimeChannel(this, name.startsWith("realtime:") ? name : `realtime:${name}`, opts);
    this.channels.add(ch);
    return ch;
  }
  /** @internal */
  forget(ch: RealtimeChannel) {
    this.channels.delete(ch);
  }
  /** zavře spojení a všechny kanály (bez opětovného připojení) */
  disconnect() {
    this.closedByUser = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.stopHeartbeat();
    this.failPending();
    for (const ch of [...this.channels]) ch.socketDown();
    this.channels.clear();
    const ws = this.ws;
    this.ws = null;
    try {
      ws?.close(1000, "bye");
    } catch (bug0) {
      noteBug(bug0, "realtime.disconnect");
      /* ignore */
    }
    this.setStatus("closed");
  }
}
