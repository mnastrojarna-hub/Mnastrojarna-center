/**
 * Přenos živé relace s nouzovým režimem (vlna 24, kolo 5 – K13, PHP-NOUZE + L10): hlavní cesta Supabase Realtime, záloha
 * store.php na webu (php.ts). Relace (session.ts) dál vidí jedno rozhraní LiveTransport.
 *
 * Režimy místnosti (vyhodnocuje se průběžně, po 1 s a při každé změně):
 *  – primary: Supabase jde; PHP se jen občas (po 8 s) zeptá, jestli v relaci není někdo, kdo je připojený jen přes PHP;
 *  – dual: Supabase jde, ale někdo je jen na PHP → zprávy jdou oběma cestami, PHP se ptá po 1 s (relace duplicity
 *    zahodí podle odesílatele a pořadí – stejná zpráva přišlá dvakrát se použije jednou);
 *  – fallback: Supabase nejde (déle než 3 s, nebo se do 4 s nepřipojil) → vše přes PHP, „omezené spojení“.
 * Stav pro účastníka: online (zelená) / limited (nouzový režim) / connecting (oranžová „obnovuji“) / offline (šedá –
 * prohlížeč hlásí, že je bez sítě, nebo nic nejde déle než 20 s). Při návratu sítě se Supabase připojí hned.
 * Témata pozvánek (l-…) se přes PHP neptají průběžně: pozdě příchozí bere obálku pozvánky ze slotu (session.ts).
 */
import type { PhpRoom, PhpTransport } from "./php";
import { connUp, type LiveConnState, type LiveRoom, type LiveTransport, type PresenceState, type WireMsg } from "./transport";

export type AutoOptions = {
  /** jak dlouho čekat na vstup přes Supabase, než se jde přes PHP [ms] */
  joinWaitMs?: number;
  /** Supabase bez spojení déle než [ms] → nouzový režim */
  downAfterMs?: number;
  /** nic nejde déle než [ms] → „offline“ (šedá) */
  offlineAfterMs?: number;
  /** sledovat online / offline prohlížeče (výchozí ano, je-li window) */
  watchNetwork?: boolean;
  log?: (m: string) => void;
};
export type AutoMode = "primary" | "dual" | "fallback";

export class AutoTransport implements LiveTransport {
  readonly kind = "auto" as const;
  readonly joinWaitMs: number;
  readonly downAfterMs: number;
  readonly offlineAfterMs: number;
  readonly log: (m: string) => void;
  /** prohlížeč hlásí, že je bez sítě */
  netDown = false;
  private rooms = new Set<AutoRoom>();
  private offNet: (() => void) | null = null;
  constructor(
    readonly primary: LiveTransport | null,
    readonly fallback: PhpTransport | null,
    opts: AutoOptions = {},
  ) {
    this.joinWaitMs = opts.joinWaitMs ?? 4000;
    this.downAfterMs = opts.downAfterMs ?? 3000;
    this.offlineAfterMs = opts.offlineAfterMs ?? 20_000;
    this.log = opts.log ?? (() => undefined);
    if (opts.watchNetwork !== false && typeof window !== "undefined" && typeof window.addEventListener === "function") {
      const on = () => this.setNetwork(true);
      const off = () => this.setNetwork(false);
      window.addEventListener("online", on);
      window.addEventListener("offline", off);
      if (typeof navigator !== "undefined" && navigator.onLine === false) this.netDown = true;
      this.offNet = () => {
        window.removeEventListener("online", on);
        window.removeEventListener("offline", off);
      };
    }
  }
  /** síť prohlížeče: zpět online → Supabase hned znovu, PHP hned dotaz; offline → šedá */
  setNetwork(up: boolean) {
    this.netDown = !up;
    if (up) {
      const p = this.primary as { reconnectNow?: () => void } | null;
      p?.reconnectNow?.();
    }
    for (const r of this.rooms) r.netChanged(up);
  }
  state(): LiveConnState {
    let best: LiveConnState = this.netDown ? "offline" : "connecting";
    for (const r of this.rooms) {
      const s = r.state();
      if (s === "online") return "online";
      if (s === "limited") best = "limited";
    }
    return best;
  }
  /** režimy místností (měření, e2e) */
  modes(): Record<string, AutoMode> {
    const out: Record<string, AutoMode> = {};
    for (const r of this.rooms) out[r.topic] = r.mode;
    return out;
  }
  async join(topic: string, presenceKey: string): Promise<LiveRoom> {
    const r = new AutoRoom(this, topic, presenceKey);
    this.rooms.add(r);
    await r.start();
    return r.api;
  }
  /** @internal */
  drop(r: AutoRoom) {
    this.rooms.delete(r);
  }
  close() {
    for (const r of [...this.rooms]) void r.leave();
    this.rooms.clear();
    this.offNet?.();
    this.offNet = null;
    this.primary?.close();
    this.fallback?.close();
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

class AutoRoom {
  p: LiveRoom | null = null;
  f: PhpRoom | null = null;
  mode: AutoMode = "primary";
  private fJoining: Promise<void> | null = null;
  private fFailAt = 0;
  private pOnlineEver = false;
  private downSince = 0;
  private startAt = Date.now();
  private lastUp = Date.now();
  private st: LiveConnState = "connecting";
  private meta: Record<string, unknown> | null = null;
  private cbs = new Set<(m: WireMsg) => void>();
  private peerCbs = new Set<(p: PresenceState) => void>();
  private stateCbs = new Set<(s: LiveConnState) => void>();
  private offs: (() => void)[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private left = false;
  private merged: PresenceState = {};
  readonly lobby: boolean;
  readonly api: LiveRoom;
  constructor(
    readonly t: AutoTransport,
    readonly topic: string,
    readonly key: string,
  ) {
    this.lobby = topic.startsWith("l-");
    this.api = {
      topic,
      send: (msg) => this.send(msg),
      onMessage: (cb) => {
        this.cbs.add(cb);
        return () => void this.cbs.delete(cb);
      },
      track: (meta) => {
        this.meta = meta;
        this.p?.track(meta);
        this.f?.track(meta);
      },
      peers: () => this.merged,
      onPeers: (cb) => {
        this.peerCbs.add(cb);
        return () => void this.peerCbs.delete(cb);
      },
      state: () => this.st,
      onState: (cb) => {
        this.stateCbs.add(cb);
        return () => void this.stateCbs.delete(cb);
      },
      leave: () => this.leave(),
    };
  }
  state(): LiveConnState {
    return this.st;
  }
  async start() {
    const T = this.t;
    let pReady: Promise<unknown> = Promise.resolve();
    if (T.primary) {
      if (T.primary.open) {
        const o = T.primary.open(this.topic, this.key);
        this.attachP(o.room);
        pReady = o.joined;
      } else pReady = T.primary.join(this.topic, this.key).then((r) => this.attachP(r));
      pReady = pReady.then(
        () => this.evaluate(),
        (e) => T.log(`auto ${this.topic}: primary ${(e as Error)?.message ?? e}`),
      );
    }
    // témata relace: PHP hned (řídce – kdo je jen na PHP); pozvánky až v nouzi
    const fReady = !this.lobby || !T.primary ? this.joinF() : Promise.resolve();
    // na hlavní přenos se čeká nejvýš joinWaitMs (vstup do kanálu, a pak skutečně „online“)
    const t0 = Date.now();
    if (T.primary) await Promise.race([pReady, sleep(T.joinWaitMs)]);
    while (T.primary && !this.pOn() && !T.netDown && Date.now() - t0 < T.joinWaitMs) await sleep(50);
    if (!this.pOn()) await (this.lobby ? this.joinF() : fReady);
    this.timer = setInterval(() => this.evaluate(), 1000);
    this.evaluate();
  }
  private pOn() {
    return !!this.p && this.p.state() === "online" && !this.t.netDown;
  }
  private attachP(r: LiveRoom) {
    if (this.left) {
      void r.leave();
      return;
    }
    this.p = r;
    if (this.meta) r.track(this.meta);
    this.offs.push(
      r.onMessage((m) => this.deliver(m)),
      r.onPeers(() => this.mergePeers()),
      r.onState(() => this.evaluate()),
    );
  }
  private joinF(): Promise<void> {
    const T = this.t;
    if (!T.fallback || this.f || this.left) return Promise.resolve();
    if (this.fJoining) return this.fJoining;
    if (this.fFailAt && Date.now() - this.fFailAt < 10_000) return Promise.resolve();
    this.fJoining = T.fallback
      .join(this.topic, this.key, this.lobby && this.pOn() ? "off" : this.pOn() ? "probe" : "fast")
      .then((r) => {
        if (this.left) {
          void r.leave();
          return;
        }
        this.f = r;
        if (this.meta) r.track(this.meta);
        this.offs.push(
          r.onMessage((m) => this.deliver(m)),
          r.onPeers(() => {
            this.mergePeers();
            this.evaluate();
          }),
          r.onState(() => this.evaluate()),
        );
        // účastníci známí už z prvního dotazu (PHP je hlásí před připojením posluchačů – změna by nepřišla)
        this.mergePeers();
        this.evaluate();
      })
      .catch((e) => {
        this.fFailAt = Date.now();
        T.log(`auto ${this.topic}: php ${(e as Error)?.message ?? e}`);
      })
      .finally(() => {
        this.fJoining = null;
      });
    return this.fJoining;
  }
  private deliver(m: WireMsg) {
    if (this.left) return;
    for (const cb of this.cbs) cb(m);
  }
  private mergePeers() {
    const fp = this.f?.peers() ?? {};
    const pp = this.p?.peers() ?? {};
    const next: PresenceState = { ...fp, ...pp };
    if (JSON.stringify(next) === JSON.stringify(this.merged)) return;
    this.merged = next;
    for (const cb of this.peerCbs) cb(next);
  }
  netChanged(up: boolean) {
    if (up) this.f?.setRate(this.mode === "primary" ? (this.lobby ? "off" : "probe") : "fast");
    this.evaluate();
  }
  /** režim a stav podle hlavního přenosu, zálohy a účastníků jen na PHP */
  evaluate() {
    if (this.left) return;
    const T = this.t;
    const now = Date.now();
    const pOn = this.pOn();
    if (pOn) {
      this.pOnlineEver = true;
      this.downSince = 0;
    } else if (!this.downSince) this.downSince = now;
    const pDown = !pOn && (!T.primary || now - this.downSince >= T.downAfterMs || (!this.pOnlineEver && now - this.startAt >= T.joinWaitMs));
    if (pDown && !this.f && !T.netDown) void this.joinF();
    const phpOnly = !!this.f && this.f.phpOnly().length > 0;
    const mode: AutoMode = pDown ? (this.f ? "fallback" : "primary") : phpOnly ? "dual" : "primary";
    if (mode !== this.mode) {
      T.log(`auto ${this.topic}: ${this.mode} → ${mode}`);
      this.mode = mode;
    }
    if (this.f) {
      this.f.setVia(pOn ? "sb" : "php");
      this.f.setRate(mode === "primary" ? (this.lobby ? "off" : "probe") : "fast");
    }
    let st: LiveConnState;
    if (T.netDown) st = "offline";
    else if (pOn) st = "online";
    else if (mode === "fallback" && this.f && connUp(this.f.state())) st = "limited";
    else st = now - this.lastUp > T.offlineAfterMs ? "offline" : "connecting";
    if (connUp(st)) this.lastUp = now;
    if (st !== this.st) {
      this.st = st;
      for (const cb of this.stateCbs) cb(st);
    }
  }
  private async send(msg: WireMsg): Promise<boolean> {
    if (this.left) return false;
    const m = this.mode;
    let ok = false;
    if (this.p && m !== "fallback") ok = (await this.p.send(msg)) || ok;
    if (this.f && m !== "primary") ok = (await this.f.send(msg)) || ok;
    return ok;
  }
  async leave(): Promise<void> {
    if (this.left) return;
    this.left = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const off of this.offs.splice(0)) off();
    this.t.drop(this);
    await Promise.all([this.p?.leave(), this.f?.leave()]);
  }
}
