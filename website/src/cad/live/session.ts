/**
 * Živá relace (vlna 24, kolo 5 – K13): zakladatel, pozvánky, šifrované zprávy, podpisy zápisů, presence, prchavá vrstva.
 * Nezávislá na Reactu i na přenosu (LiveTransport) – testy jedou na paměťovém přenosu, aplikace na Supabase.
 *
 * Zprávy po drátě (Broadcast, téma `s-<sid>`):
 *   {v: 1, e: epocha, f: odesílatel, s: pořadí, k: druh, x: šifrový text (base64url), g?: podpis, c?: [i, n] část}
 *   AAD = "mncad-live|1|e|f|s|k"; podpis (ECDSA P-256) přes AAD ‖ šifrový text.
 * Druhy: hi / by (příchod, odchod), op (dávka změn – podpis zápisu), sn (snímek registrů – podpis zápisu), rs (snímek,
 * který nahradí repliku celou – po F5 zakladatele, podpis zakladatele), nd (žádost
 * o dorovnání), ep (prchavá vrstva), bl (data importu – podpis zápisu), rk (nové klíče – podpis zakladatele), en (konec –
 * podpis zakladatele), pg / po (měření odezvy).
 * Lobby pozvánky (téma `l-<lobby>`): {k: "hello", n} → {k: "env", n, d: obálka šifrovaná kek}.
 */
import { LIVE_INVITE_DAYS, LIVE_MAX_PEERS, LIVE_PROTOCOL } from "./config";
import {
  aesKey,
  b64u,
  concatBytes,
  deriveInvite,
  fromUtf8,
  importPriv,
  importPub,
  newSignPair,
  pack,
  randomId,
  randomKey,
  randomLiveCode,
  seal,
  sealJson,
  signBytes,
  unb64u,
  unpack,
  unseal,
  unsealJson,
  utf8,
  verifyBytes,
} from "./crypto";
import { Replica, type OpBatch, type RegDump } from "./replica";
import type { LiveConnState, LiveRoom, LiveTransport, PresenceState, WireMsg } from "./transport";

export type LiveRole = "owner" | "edit" | "view";
export type InviteRole = "edit" | "view";
export type LiveInvite = { id: string; code: string; role: InviteRole; created: number; exp: number; revoked?: number; why?: "revoked" | "expired"; label?: string };
/** prchavá vrstva účastníka */
export type LiveEph = {
  /** aktivní záložka (id záložky pracovní plochy) */
  tab?: string | null;
  /** kurzor: p = bod ve 3D (svět), s = poloha v pracovním okně 0–1 */
  cur?: { p?: number[] | null; s?: [number, number] | null } | null;
  /** výběr (popisky entit / id prvků) */
  sel?: string[];
  /** kamera (posílá se jen, když mě někdo sleduje nebo vedu) */
  cam?: unknown;
  /** koho sleduji (id účastníka) */
  follow?: string | null;
  /** vedu (ostatním se nabídne sledování) */
  lead?: boolean;
  /** co právě upravuji (id prvku / pole) */
  edit?: string | null;
  /** pořadové číslo poslední dávky změn (zapisující) – příjemce pozná ztracený konec */
  n?: number;
};
export type LivePeer = { id: string; name: string; color: number; role: LiveRole; ver: string; eph: LiveEph; me: boolean };
export type LiveNotice =
  | { kind: "joined"; peer: LivePeer }
  | { kind: "left"; peer: LivePeer }
  | { kind: "forged"; from: string; what: string }
  | { kind: "version"; peer: LivePeer }
  | { kind: "readonly" };
export type LiveEndWhy = "ended" | "revoked" | "expired" | "left";
export type LiveJoinFail = "notfound" | "revoked" | "expired" | "full" | "version" | "network";
export class LiveJoinError extends Error {
  constructor(readonly reason: LiveJoinFail) {
    super(`live join: ${reason}`);
  }
}

/** obálka pozvánky (šifrovaná kek z kódu) */
type Env =
  | { p: number; sid: string; e: number; k: string; wp: string; ws?: string; op: string; role: InviteRole; inv: string; exp: number; ver: string }
  | { p: number; x: "revoked" | "expired" | "full" };
type Secrets = { sid: string; e: number; k: CryptoKey; kRaw: string; wp: CryptoKey; wpRaw: string; ws?: CryptoKey; wsRaw?: string; op: CryptoKey; opRaw: string };
type HostKeys = { os: CryptoKey; osRaw: string };
type Kind = "hi" | "by" | "op" | "sn" | "rs" | "nd" | "ep" | "bl" | "rk" | "en" | "pg" | "po";
const SIGNED: Partial<Record<Kind, "write" | "owner">> = { op: "write", sn: "write", bl: "write", rs: "owner", rk: "owner", en: "owner" };
const PFX = "mncad-live|1";
/** největší část zprávy (znaky base64) – Supabase přenese i 1 MB, menší části jsou šetrnější k mobilní síti */
export const LIVE_CHUNK = 96 * 1024;
const DAY = 86_400_000;

/** tok prchavé vrstvy podle počtu lidí: 2 → 30/s, 10 → 6/s (rozhodnutí majitele, plán kap. 11.7) */
export const ephRate = (n: number) => (n <= 2 ? 30 : Math.max(5, Math.round(60 / n)));

export type LiveBlobs = { refsIn(v: unknown): string[]; get(ref: string): Uint8Array | undefined; put(ref: string, bytes: Uint8Array): void };
export type LiveOptions = {
  transport: LiveTransport;
  name: string;
  /** verze aplikace (různá → výzva k obnovení stránky) */
  ver?: string;
  now?: () => number;
  /** data importů (mnblob) – přenášejí se zvlášť, jednou */
  blobs?: LiveBlobs;
  /** sloučení změn do dávky [ms] */
  flushMs?: number;
  /** časový limit čekání na obálku pozvánky [ms] */
  joinTimeoutMs?: number;
  log?: (m: string) => void;
};
type Events = {
  workspace: (w: unknown, info: { from: string; reset: boolean }) => void;
  peers: (peers: LivePeer[]) => void;
  state: (s: LiveConnState) => void;
  eph: (peerId: string, eph: LiveEph) => void;
  notice: (n: LiveNotice) => void;
  ended: (why: LiveEndWhy) => void;
  invites: (list: LiveInvite[]) => void;
};

/** saved = stav zakladatele pro obnovení po F5 (sessionStorage – jen v tomto prohlížeči) */
export type LiveHostSaved = { v: 1; me: string; name: string; color: number; sid: string; e: number; k: string; wp: string; ws: string; op: string; os: string; invites: LiveInvite[]; opsN: number };

export const PALETTE_SIZE = 10;

export class LiveSession {
  readonly me: string;
  role: LiveRole;
  name: string;
  color: number;
  readonly ver: string;
  private sec!: Secrets;
  private host: HostKeys | null = null;
  private myInvite: { id: string; code: string; kek: CryptoKey; exp: number } | null = null;
  private inviteList: LiveInvite[] = [];
  private lobbies = new Map<string, { room: LiveRoom; kek: CryptoKey; off: () => void }>();
  private room: LiveRoom | null = null;
  private roomOffs: (() => void)[] = [];
  readonly rep: Replica;
  /** pořadí zpráv – od času založení, aby po F5 (stejné id zakladatele) nebyly zprávy brány jako přehrání */
  private seq = 0;
  private opsN = 0;
  private sentBuf: { n: number; b: OpBatch }[] = [];
  /** přijaté dávky od zapisujících: hi = nejvyšší souvislé pořadí, above = přijaté nad dírou */
  private recvN = new Map<string, { hi: number; above: Set<number> }>();
  private needAt = new Map<string, number>();
  private seen = new Map<string, Set<number>>();
  private parts = new Map<string, { n: number; got: string[]; cnt: number; g?: string; at: number }>();
  private outq: Promise<unknown> = Promise.resolve();
  private inq: Promise<unknown> = Promise.resolve();
  private cbs: { [K in keyof Events]?: Set<Events[K]> } = {};
  private presencePeers = new Map<string, LivePeer>();
  private helloPeers = new Map<string, { peer: LivePeer; at: number }>();
  private presCache = new Map<string, Omit<LivePeer, "eph" | "me" | "id"> | null>();
  private ephs = new Map<string, LiveEph>();
  private myEph: LiveEph = {};
  private ephTimer: ReturnType<typeof setTimeout> | null = null;
  private ephLast = 0;
  private keepTimer: ReturnType<typeof setInterval> | null = null;
  private expTimer: ReturnType<typeof setInterval> | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingLocal: { w: unknown; at: number } | null = null;
  private sentBlobs = new Set<string>();
  private warnedVer = new Set<string>();
  private knownPeers = new Set<string>();
  private needReset = false;
  private readonlyAt = 0;
  private closed = false;
  private connState: LiveConnState = "connecting";
  private readonly now: () => number;
  private readonly transport: LiveTransport;
  private readonly blobs?: LiveBlobs;
  private readonly flushMs: number;
  private readonly joinTimeoutMs: number;
  private readonly log: (m: string) => void;
  /** měření: odeslané / přijaté / zamítnuté zprávy, díry, dorovnání, poslední použitá změna */
  stats = { sent: 0, recv: 0, forged: 0, undecryptable: 0, gaps: 0, snapshots: 0, resent: 0, applied: 0, lastApplyAt: 0, lastApplyFrom: "", lastOpLocalAt: 0, lastOpSentAt: 0, lastOpRecvAt: 0 };

  private constructor(opts: LiveOptions, me: string, role: LiveRole) {
    this.transport = opts.transport;
    this.name = opts.name;
    this.ver = opts.ver ?? "";
    this.now = opts.now ?? Date.now;
    this.blobs = opts.blobs;
    this.flushMs = opts.flushMs ?? 30;
    this.joinTimeoutMs = opts.joinTimeoutMs ?? 12_000;
    this.log = opts.log ?? (() => undefined);
    this.me = me;
    this.role = role;
    this.color = colorFor(me);
    this.rep = new Replica(me, this.now);
    this.seq = Math.floor(Date.now());
  }

  /* ───────── založení, obnovení, připojení ───────── */
  /** Založí relaci (zakladatel). Pozvánky se vytvářejí zvlášť (`createInvite`). */
  static async host(opts: LiveOptions): Promise<LiveSession> {
    const s = new LiveSession(opts, randomId(12), "owner");
    const owner = await newSignPair();
    const write = await newSignPair();
    const kRaw = b64u(randomKey());
    s.host = { os: owner.priv, osRaw: owner.privRaw };
    s.sec = { sid: randomId(16), e: 1, k: await aesKey(unb64u(kRaw)), kRaw, wp: write.pub, wpRaw: write.pubRaw, ws: write.priv, wsRaw: write.privRaw, op: owner.pub, opRaw: owner.pubRaw };
    await s.enterRoom();
    s.startHostTimers();
    return s;
  }
  /** Obnoví relaci zakladatele po F5 (uložený stav z `saveHost`). Pracovní plocha se rozešle znovu celá. */
  static async resume(saved: LiveHostSaved, opts: LiveOptions): Promise<LiveSession> {
    const s = new LiveSession(opts, saved.me, "owner");
    s.color = saved.color;
    s.host = { os: await importPriv(saved.os), osRaw: saved.os };
    s.sec = { sid: saved.sid, e: saved.e, k: await aesKey(unb64u(saved.k)), kRaw: saved.k, wp: await importPub(saved.wp), wpRaw: saved.wp, ws: await importPriv(saved.ws), wsRaw: saved.ws, op: await importPub(saved.op), opRaw: saved.op };
    s.inviteList = saved.invites;
    s.opsN = saved.opsN;
    s.needReset = true;
    await s.enterRoom();
    for (const inv of s.inviteList) await s.openLobby(inv);
    s.startHostTimers();
    return s;
  }
  /** Připojí se kódem pozvánky (z odkazu `/l#KÓD`). Chyba = LiveJoinError (nenalezeno, zneplatněno, vypršelo, plno). */
  static async join(code: string, opts: LiveOptions): Promise<LiveSession> {
    const { lobby, kek } = await deriveInvite(code);
    const me = randomId(12);
    const room = await opts.transport.join(`l-${lobby}`, me);
    const nonce = randomId(10);
    const env = await new Promise<Env | null>((resolve) => {
      let done = false;
      const finish = (v: Env | null) => {
        if (done) return;
        done = true;
        clearInterval(again);
        clearTimeout(timer);
        off();
        resolve(v);
      };
      const off = room.onMessage((m) => {
        if (m.k !== "env" || m.n !== nonce || typeof m.d !== "string") return;
        void unsealJson<Env>(kek, m.d, `env|${nonce}`).then((v) => v && finish(v));
      });
      const hello = () => void room.send({ k: "hello", n: nonce });
      hello();
      const again = setInterval(hello, 1500);
      const timer = setTimeout(() => finish(null), opts.joinTimeoutMs ?? 12_000);
    });
    await room.leave();
    if (!env) throw new LiveJoinError("notfound");
    if ("x" in env) throw new LiveJoinError(env.x);
    if (env.p !== LIVE_PROTOCOL) throw new LiveJoinError("version");
    const now = (opts.now ?? Date.now)();
    if (env.exp < now) throw new LiveJoinError("expired");
    const s = new LiveSession(opts, me, env.role);
    s.myInvite = { id: env.inv, code, kek, exp: env.exp };
    s.sec = await secretsFrom(env);
    await s.enterRoom();
    void s.post("nd", {});
    return s;
  }

  /** stav zakladatele k uložení (obnovení po F5) */
  saveHost(): LiveHostSaved | null {
    if (!this.host || !this.sec.wsRaw) return null;
    return { v: 1, me: this.me, name: this.name, color: this.color, sid: this.sec.sid, e: this.sec.e, k: this.sec.kRaw, wp: this.sec.wpRaw, ws: this.sec.wsRaw, op: this.sec.opRaw, os: this.host.osRaw, invites: this.inviteList.map((i) => ({ ...i })), opsN: this.opsN };
  }
  get canWrite() {
    return !!this.sec?.ws;
  }
  get isOwner() {
    return !!this.host;
  }
  get epoch() {
    return this.sec.e;
  }
  get topic() {
    return `s-${this.sec.sid}`;
  }
  get inviteId() {
    return this.myInvite?.id ?? null;
  }
  get state(): LiveConnState {
    return this.connState;
  }

  private enteredAt = 0;
  private async enterRoom() {
    if (!this.enteredAt) this.enteredAt = this.now();
    for (const off of this.roomOffs.splice(0)) off();
    const room = await this.transport.join(`s-${this.sec.sid}`, this.me);
    this.room = room;
    this.roomOffs.push(
      room.onMessage((m) => this.onWire(m)),
      room.onPeers((p) => void this.onPresence(p)),
      room.onState((st) => {
        const was = this.connState;
        this.connState = st;
        this.emit("state", st);
        // po výpadku: dorovnat, co uteklo (u zapisujících i vlastní změny – odejdou z fronty přenosu samy)
        if (st === "online" && was !== "online") void this.post("nd", {});
      }),
    );
    this.connState = room.state();
    this.emit("state", this.connState);
    await this.trackMe();
    void this.post("hi", this.info());
    if (!this.keepTimer)
      this.keepTimer = setInterval(() => {
        // udržovací prchavá zpráva: pořadí poslední dávky (ztracený konec se pozná) + čištění rozpracovaných částí
        if (this.canWrite) this.queueEph(true);
        const t = this.now();
        for (const [k, p] of this.parts) if (t - p.at > 60_000) this.parts.delete(k);
        for (const [id, h] of this.helloPeers) if (t - h.at > 20_000 && !this.presencePeers.has(id)) this.helloPeers.delete(id);
      }, 2500);
  }
  /** změna jména (zapamatuje se v aplikaci) – ostatním hned */
  setName(name: string) {
    const n = name.trim().slice(0, 60);
    if (!n || n === this.name) return;
    this.name = n;
    void this.trackMe();
    void this.post("hi", this.info());
    this.emit("peers", this.peers());
  }
  private info() {
    return { name: this.name, color: this.color, role: this.role, ver: this.ver };
  }
  private async trackMe() {
    if (!this.room) return;
    const e = this.sec.e;
    this.room.track({ e, d: await sealJson(this.sec.k, this.info(), `pres|${e}|${this.me}`) });
  }

  /* ───────── události ───────── */
  on<K extends keyof Events>(ev: K, cb: Events[K]): () => void {
    let set = this.cbs[ev] as Set<Events[K]> | undefined;
    if (!set) this.cbs[ev] = set = new Set() as never;
    set!.add(cb);
    return () => void set!.delete(cb);
  }
  private emit<K extends keyof Events>(ev: K, ...args: Parameters<Events[K]>) {
    const set = this.cbs[ev] as Set<(...a: unknown[]) => void> | undefined;
    if (set) for (const cb of [...set]) cb(...(args as unknown[]));
  }

  /* ───────── odesílání ───────── */
  private post(k: Kind, body: unknown, room: LiveRoom | null = this.room, sec: Secrets = this.sec): Promise<boolean> {
    const p = this.outq.then(() => this.postNow(k, body, room, sec)).catch((e) => {
      this.log(`post ${k}: ${(e as Error).message}`);
      return false;
    });
    this.outq = p;
    return p;
  }
  private async postNow(k: Kind, body: unknown, room: LiveRoom | null, sec: Secrets): Promise<boolean> {
    if (!room || this.closed) return false;
    const s = ++this.seq;
    const e = sec.e;
    const aad = `${PFX}|${e}|${this.me}|${s}|${k}`;
    const ct = await seal(sec.k, await pack(utf8(JSON.stringify(body))), aad);
    const need = SIGNED[k];
    let g: string | undefined;
    if (need === "write") {
      if (!sec.ws) return false;
      g = await signBytes(sec.ws, concatBytes(utf8(aad), ct));
    } else if (need === "owner") {
      if (!this.host) return false;
      g = await signBytes(this.host.os, concatBytes(utf8(aad), ct));
    }
    const x = b64u(ct);
    this.stats.sent++;
    if (x.length <= LIVE_CHUNK) return room.send({ v: 1, e, f: this.me, s, k, x, ...(g ? { g } : {}) });
    const n = Math.ceil(x.length / LIVE_CHUNK);
    let ok = true;
    for (let i = 0; i < n; i++) {
      const part = x.slice(i * LIVE_CHUNK, (i + 1) * LIVE_CHUNK);
      ok = (await room.send({ v: 1, e, f: this.me, s, k, x: part, c: [i, n], ...(g && i === n - 1 ? { g } : {}) })) && ok;
      if (i % 8 === 7) await sleep(40); // velké snímky po částech – nezahltit službu (limit zpráv za sekundu)
    }
    return ok;
  }

  /* ───────── příjem ───────── */
  private onWire(m: WireMsg) {
    if (this.closed || m.v !== 1 || typeof m.f !== "string" || m.f === this.me || typeof m.s !== "number" || typeof m.k !== "string" || typeof m.x !== "string") return;
    if (m.e !== this.sec.e) return; // jiná epocha (starý klíč / nový, který nemám) – nečitelné
    if (Array.isArray(m.c)) {
      const [i, n] = m.c as [number, number];
      if (!(n > 0 && n < 10_000 && i >= 0 && i < n)) return;
      const key = `${m.f}|${m.s}`;
      let p = this.parts.get(key);
      if (!p) this.parts.set(key, (p = { n, got: new Array(n), cnt: 0, at: this.now() }));
      if (p.n !== n || p.got[i] !== undefined) return;
      p.got[i] = m.x;
      p.cnt++;
      if (typeof m.g === "string") p.g = m.g;
      if (p.cnt < n) return;
      this.parts.delete(key);
      m = { ...m, x: p.got.join(""), g: p.g, c: undefined };
    }
    const msg = m;
    if (msg.k === "op") this.stats.lastOpRecvAt = this.now();
    this.inq = this.inq.then(() => this.handle(msg)).catch((e) => this.log(`handle: ${(e as Error).message}`));
  }
  private async handle(m: WireMsg) {
    const f = m.f as string;
    const s = m.s as number;
    const k = m.k as Kind;
    const e = m.e as number;
    if (e !== this.sec.e) return;
    let seen = this.seen.get(f);
    if (!seen) this.seen.set(f, (seen = new Set()));
    if (seen.has(s)) return; // opakovaná zpráva (přehrání)
    const aad = `${PFX}|${e}|${f}|${s}|${k}`;
    let ct: Uint8Array;
    try {
      ct = unb64u(m.x as string);
    } catch {
      this.stats.undecryptable++;
      return;
    }
    const need = SIGNED[k];
    if (need) {
      const key = need === "owner" ? this.sec.op : this.sec.wp;
      const ok = typeof m.g === "string" && (await verifyBytes(key, m.g, concatBytes(utf8(aad), ct)));
      if (!ok) {
        // podvržený zápis (např. od nahlížejícího): zahodit a upozornit – stav se nezmění
        this.stats.forged++;
        this.emit("notice", { kind: "forged", from: f, what: k });
        return;
      }
    }
    const plain = await unseal(this.sec.k, ct, aad);
    if (!plain) {
      this.stats.undecryptable++;
      return;
    }
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(fromUtf8(await unpack(plain))) as Record<string, unknown>;
    } catch {
      this.stats.undecryptable++;
      return;
    }
    seen.add(s);
    if (seen.size > 4096) this.seen.set(f, new Set([...seen].slice(-2048)));
    this.stats.recv++;
    await this.dispatch(k, body, f);
  }
  private async dispatch(k: Kind, b: Record<string, unknown>, f: string) {
    switch (k) {
      case "hi": {
        const peer = this.peerFrom(f, b);
        if (!peer) return;
        const known = this.presencePeers.has(f) || this.helloPeers.has(f);
        this.helloPeers.set(f, { peer, at: this.now() });
        if (!known) this.peersChanged();
        return;
      }
      case "by": {
        this.helloPeers.delete(f);
        const p = this.presencePeers.get(f);
        if (p) this.presencePeers.delete(f);
        this.ephs.delete(f);
        this.peersChanged();
        return;
      }
      case "op": {
        const n = Number(b.n);
        const batch = b.b as OpBatch;
        if (!batch || !Array.isArray(batch.ops)) return;
        const gap = this.noteN(f, n);
        if (gap !== null) this.requestFrom(f, gap);
        if (this.rep.apply(batch)) this.changed(f, false);
        return;
      }
      case "sn":
      case "rs": {
        const regs = b.regs as RegDump[];
        if (!Array.isArray(regs)) return;
        const reset = k === "rs";
        this.stats.snapshots++;
        if (typeof b.n === "number") this.coverN(f, b.n);
        if (b.seen && typeof b.seen === "object")
          for (const [p, n] of Object.entries(b.seen as Record<string, number>)) if (p !== this.me && !this.recvN.has(p) && typeof n === "number") this.coverN(p, n);
        const first = !this.synced;
        this.synced = true;
        if (this.rep.load(regs, reset) || first) this.changed(f, reset);
        return;
      }
      case "nd":
        return this.onNeed(f, b);
      case "ep": {
        const eph = b as LiveEph;
        this.ephs.set(f, eph);
        if (typeof eph.n === "number") {
          // ztracený konec: odesílatel má novější dávku, než mám souvisle přijato
          const r = this.recvN.get(f);
          if (r ? eph.n > r.hi : eph.n > 0 && !this.rep.regs) this.requestFrom(f, r?.hi);
        }
        this.emit("eph", f, eph);
        return;
      }
      case "bl": {
        if (typeof b.id === "string" && typeof b.d === "string") this.blobs?.put(b.id, unb64u(b.d));
        return;
      }
      case "rk":
        return this.onRekey(b);
      case "en":
        this.finish("ended");
        return;
      case "pg":
        void this.post("po", { t: b.t, to: f });
        return;
      case "po":
        if (b.to === this.me && typeof b.t === "number") this.pongs.push(this.now() - b.t);
        return;
    }
  }
  /** odezvy z `ping()` [ms] (tam a zpět) */
  pongs: number[] = [];
  /** změří odezvu (tam a zpět) ke všem účastníkům */
  ping() {
    void this.post("pg", { t: this.now() });
  }
  private changed(from: string, reset: boolean) {
    // před prvním snímkem jen dílčí stav (dávky, které předběhly snímek) – aplikaci by dal neúplný dokument
    if (!this.hasState) return;
    this.stats.applied++;
    this.stats.lastApplyAt = this.now();
    this.stats.lastApplyFrom = from;
    this.emit("workspace", this.rep.value(), { from, reset });
  }
  /** zapíše přijatou dávku `n` od `f`; vrátí pořadí, po kterém chybí (díra), jinak null */
  private noteN(f: string, n: number): number | null {
    if (!(n > 0)) return null;
    const r = this.recvN.get(f);
    if (!r) {
      this.recvN.set(f, { hi: n, above: new Set() });
      return null;
    }
    if (n <= r.hi) return null;
    if (n === r.hi + 1) {
      r.hi = n;
      while (r.above.delete(r.hi + 1)) r.hi++;
      return r.above.size ? r.hi : null;
    }
    r.above.add(n);
    return r.hi;
  }
  /** snímek pokrývá dávky `f` až do `n` */
  private coverN(f: string, n: number) {
    const r = this.recvN.get(f) ?? { hi: 0, above: new Set<number>() };
    if (n > r.hi) r.hi = n;
    for (const x of r.above) if (x <= r.hi) r.above.delete(x);
    while (r.above.delete(r.hi + 1)) r.hi++;
    this.recvN.set(f, r);
  }
  private requestFrom(f: string, after: number | undefined) {
    const t = this.now();
    if (t - (this.needAt.get(f) ?? 0) < 1500) return;
    this.needAt.set(f, t);
    this.stats.gaps++;
    void this.post("nd", { to: f, after: after ?? null });
  }
  private onNeed(f: string, b: Record<string, unknown>) {
    if (!this.canWrite) return;
    const to = typeof b.to === "string" ? b.to : null;
    if (to && to !== this.me) return;
    if (!to) {
      // žádost bez adresáta (nový účastník, obnovené spojení): odpoví zakladatel; bez něj zapisující s nejmenším id
      if (!this.isOwner) {
        const owner = [...this.allPeers()].find((p) => p.role === "owner" && !p.me);
        if (owner) return;
        const writers = [...this.allPeers()].filter((p) => p.role !== "view").map((p) => p.id).sort();
        if (writers[0] !== this.me) return;
      }
    }
    const after = typeof b.after === "number" ? b.after : null;
    if (to && after !== null && this.sentBuf.length && this.sentBuf[0].n <= after + 1) {
      // díra: poslat znovu chybějící dávky
      for (const x of this.sentBuf) if (x.n > after) void this.post("op", { n: x.n, b: x.b });
      this.stats.resent++;
      return;
    }
    void this.sendSnapshot(false);
  }
  private async sendSnapshot(reset: boolean) {
    await this.sendBlobsFor(this.rep.value());
    const seen: Record<string, number> = {};
    for (const [p, r] of this.recvN) seen[p] = r.hi;
    // „rs“ (nahradit celé) jen zakladatel po F5 – podepsané jeho klíčem, editor ho podvrhnout neumí
    await this.post(reset && this.host ? "rs" : "sn", { regs: this.rep.dump(), n: this.opsN, seen });
  }

  /* ───────── presence a účastníci ───────── */
  private peerFrom(id: string, b: Record<string, unknown>): LivePeer | null {
    if (typeof b.name !== "string") return null;
    const role: LiveRole = b.role === "owner" || b.role === "edit" ? b.role : "view";
    return { id, name: b.name.slice(0, 60), color: Number(b.color) % PALETTE_SIZE | 0, role, ver: String(b.ver ?? ""), eph: this.ephs.get(id) ?? {}, me: false };
  }
  private async onPresence(p: PresenceState) {
    const next = new Map<string, LivePeer>();
    const e = this.sec.e;
    for (const [key, metas] of Object.entries(p)) {
      if (key === this.me) continue;
      const meta = metas[metas.length - 1];
      if (!meta || meta.e !== e || typeof meta.d !== "string") continue;
      const ck = `${e}|${key}|${meta.d}`;
      let info = this.presCache.get(ck);
      if (info === undefined) {
        const v = await unsealJson<Record<string, unknown>>(this.sec.k, meta.d, `pres|${e}|${key}`);
        const peer = v ? this.peerFrom(key, v) : null;
        info = peer ? { name: peer.name, color: peer.color, role: peer.role, ver: peer.ver } : null;
        this.presCache.set(ck, info);
        if (this.presCache.size > 200) this.presCache.delete(this.presCache.keys().next().value as string);
      }
      if (info) next.set(key, { id: key, ...info, eph: this.ephs.get(key) ?? {}, me: false });
    }
    if (e !== this.sec.e) return;
    this.presencePeers = next;
    for (const id of next.keys()) this.helloPeers.delete(id);
    this.peersChanged();
  }
  private *allPeers(): Iterable<LivePeer> {
    yield { id: this.me, name: this.name, color: this.color, role: this.role, ver: this.ver, eph: this.myEph, me: true };
    for (const p of this.presencePeers.values()) yield { ...p, eph: this.ephs.get(p.id) ?? {} };
    for (const [id, h] of this.helloPeers) if (!this.presencePeers.has(id)) yield { ...h.peer, eph: this.ephs.get(id) ?? {} };
  }
  /** účastníci (já první) */
  peers(): LivePeer[] {
    return [...this.allPeers()];
  }
  private peersChanged() {
    const list = this.peers();
    const ids = new Set(list.map((p) => p.id));
    for (const p of list) {
      if (p.me) continue;
      // „připojil(a) se“ jen u skutečného příchodu – ne u těch, které příchozí zastihne (první 4 s po mém vstupu)
      if (!this.knownPeers.has(p.id) && (this.role === "owner" || this.now() - this.enteredAt > 4000)) this.emit("notice", { kind: "joined", peer: p });
      if (this.ver && p.ver && p.ver !== this.ver && !this.warnedVer.has(p.id)) {
        this.warnedVer.add(p.id);
        this.emit("notice", { kind: "version", peer: p });
      }
    }
    for (const id of this.knownPeers) if (!ids.has(id)) this.emit("notice", { kind: "left", peer: { id, name: "", color: 0, role: "view", ver: "", eph: {}, me: false } });
    this.knownPeers = new Set([...ids].filter((x) => x !== this.me));
    // barvy: při shodě s účastníkem s menším id si vezmu první volnou (rozlišitelné barvy pro 10 lidí)
    const others = list.filter((p) => !p.me);
    if (others.some((p) => p.color === this.color && p.id < this.me)) {
      const used = new Set(others.map((p) => p.color));
      for (let c = 0; c < PALETTE_SIZE; c++)
        if (!used.has(c)) {
          this.color = c;
          void this.trackMe();
          void this.post("hi", this.info());
          break;
        }
    }
    this.emit("peers", this.peers());
  }

  /* ───────── trvalá vrstva: místní změny ───────── */
  /**
   * Nový stav místní pracovní plochy (po každé změně dokumentu / záložek). První změna po klidu odejde hned (v mikroúloze –
   * dřív, než hlavní vlákno zaměstná překreslení a přepočet modelu), další v rychlém sledu (tažení, psaní) se slučují
   * a odcházejí nejvýš jednou za `flushMs`.
   */
  setLocal(w: unknown) {
    if (this.closed) return;
    this.pendingLocal = { w, at: this.pendingLocal?.at ?? this.now() };
    if (this.flushTimer || this.flushSoon) return;
    const wait = this.lastFlushAt + this.flushMs - this.now();
    if (wait <= 0) {
      this.flushSoon = true;
      queueMicrotask(() => {
        this.flushSoon = false;
        void this.flush();
      });
      return;
    }
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, wait);
  }
  private flushSoon = false;
  private lastFlushAt = -Infinity;
  /** účastník už má společný stav (snímek od zakladatele / zapisujícího) – do té doby se místní stav neposílá */
  private synced = false;
  /** má společný stav (zakladatel vždy; příchozí po prvním snímku) */
  get hasState() {
    return this.synced || this.role === "owner";
  }
  /** odešle čekající místní změnu hned (testy, odchod) */
  async flush(): Promise<void> {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    const p = this.pendingLocal;
    this.pendingLocal = null;
    if (!p) return;
    this.lastFlushAt = this.now();
    // příchozí upravující: dokud nemá společný stav, jeho místní (vlastní, prázdná) plocha by stav ostatních přepsala
    if (!this.hasState) return;
    if (!this.canWrite) {
      // nahlížející: místní změny se neposílají (a nikdo by je nepřijal) – jednou za čas připomenout
      const t = this.now();
      if (JSON.stringify(p.w) !== JSON.stringify(this.rep.value()) && t - this.readonlyAt > 8000) {
        this.readonlyAt = t;
        this.emit("notice", { kind: "readonly" });
      }
      return;
    }
    const b = this.rep.commitLocal(p.w);
    if (this.needReset) {
      this.needReset = false;
      await this.sendSnapshot(true);
      return;
    }
    if (!b) return;
    await this.sendBlobsFor(b.ops.map((o) => (o[0] === "s" ? o[2] : null)));
    const n = ++this.opsN;
    this.sentBuf.push({ n, b });
    if (this.sentBuf.length > 300) this.sentBuf.splice(0, this.sentBuf.length - 300);
    await this.post("op", { n, b });
    // měření zpoždění (e2e, ladění): kdy vznikla místní změna a kdy odešla
    this.stats.lastOpLocalAt = p.at;
    this.stats.lastOpSentAt = this.now();
  }
  private async sendBlobsFor(v: unknown) {
    if (!this.blobs) return;
    for (const ref of this.blobs.refsIn(v)) {
      if (this.sentBlobs.has(ref)) continue;
      const bytes = this.blobs.get(ref);
      if (!bytes) continue;
      this.sentBlobs.add(ref);
      await this.post("bl", { id: ref, d: b64u(bytes) });
    }
  }
  /** společný stav pracovní plochy */
  workspace(): unknown {
    return this.rep.value();
  }

  /* ───────── prchavá vrstva ───────── */
  /** Změna prchavého stavu (kurzor, záložka, výběr, kamera, sledování). Posílá se s omezením toku podle počtu lidí. */
  setEph(patch: Partial<LiveEph>) {
    this.myEph = { ...this.myEph, ...patch };
    this.queueEph(false);
  }
  get eph(): LiveEph {
    return this.myEph;
  }
  /** chce někdo moji kameru? (sleduje mě, nebo vedu) */
  wantsCam(): boolean {
    if (this.myEph.lead) return true;
    for (const e of this.ephs.values()) if (e.follow === this.me) return true;
    return false;
  }
  private queueEph(keepalive: boolean) {
    if (this.closed) return;
    if (this.ephTimer) return;
    const n = this.peers().length;
    const gap = 1000 / ephRate(n);
    const wait = Math.max(0, this.ephLast + gap - this.now());
    if (keepalive && this.now() - this.ephLast < 2000) return;
    this.ephTimer = setTimeout(() => {
      this.ephTimer = null;
      this.ephLast = this.now();
      const out: LiveEph = { ...this.myEph };
      if (!this.wantsCam()) delete out.cam;
      if (this.canWrite) out.n = this.opsN;
      void this.post("ep", out);
    }, wait);
  }
  /** prchavý stav účastníka */
  ephOf(id: string): LiveEph | undefined {
    return id === this.me ? this.myEph : this.ephs.get(id);
  }

  /* ───────── pozvánky (zakladatel) ───────── */
  invites(): LiveInvite[] {
    return this.inviteList.map((i) => ({ ...i }));
  }
  /** Nová pozvánka (k úpravám / jen k nahlížení), platná 10 dní. */
  async createInvite(role: InviteRole, label?: string): Promise<LiveInvite> {
    if (!this.host) throw new Error("live: pozvánky vydává zakladatel");
    const t = this.now();
    const inv: LiveInvite = { id: randomId(8), code: randomLiveCode(), role, created: t, exp: t + LIVE_INVITE_DAYS * DAY, ...(label ? { label } : {}) };
    await this.openLobby(inv);
    this.inviteList.push(inv);
    this.emit("invites", this.invites());
    return { ...inv };
  }
  private async openLobby(inv: LiveInvite) {
    const { lobby, kek } = await deriveInvite(inv.code);
    const room = await this.transport.join(`l-${lobby}`, this.me);
    const off = room.onMessage((m) => {
      if (m.k !== "hello" || typeof m.n !== "string" || m.n.length > 40) return;
      void this.answerLobby(inv.id, room, kek, m.n);
    });
    this.lobbies.set(inv.id, { room, kek, off });
  }
  private async answerLobby(invId: string, room: LiveRoom, kek: CryptoKey, nonce: string) {
    const inv = this.inviteList.find((i) => i.id === invId);
    if (!inv || this.closed) return;
    let env: Env;
    if (inv.revoked) env = { p: LIVE_PROTOCOL, x: inv.why === "expired" ? "expired" : "revoked" };
    else if (inv.exp < this.now()) env = { p: LIVE_PROTOCOL, x: "expired" };
    else if (this.peers().length >= LIVE_MAX_PEERS) env = { p: LIVE_PROTOCOL, x: "full" };
    else
      env = {
        p: LIVE_PROTOCOL,
        sid: this.sec.sid,
        e: this.sec.e,
        k: this.sec.kRaw,
        wp: this.sec.wpRaw,
        ...(inv.role === "edit" ? { ws: this.sec.wsRaw } : {}),
        op: this.sec.opRaw,
        role: inv.role,
        inv: inv.id,
        exp: inv.exp,
        ver: this.ver,
      };
    await room.send({ k: "env", n: nonce, d: await sealJson(kek, env, `env|${nonce}`) });
  }
  /** Zneplatní pozvánku: kdo s ní přišel, ztratí klíče (nová epocha), nově se s ní nikdo nepřipojí. */
  async revokeInvite(id: string, why: "revoked" | "expired" = "revoked"): Promise<boolean> {
    const inv = this.inviteList.find((i) => i.id === id);
    if (!inv || inv.revoked || !this.host) return false;
    inv.revoked = this.now();
    inv.why = why;
    this.emit("invites", this.invites());
    await this.rekey(inv.role === "edit");
    return true;
  }
  /** nová epocha: nové téma a klíč relace (a nový klíč zápisu); klíče dostane každá platná pozvánka zvlášť */
  private async rekey(newWrite: boolean) {
    const old = this.sec;
    const kRaw = b64u(randomKey());
    const write = newWrite ? await newSignPair() : null;
    const next: Secrets = {
      sid: randomId(16),
      e: old.e + 1,
      k: await aesKey(unb64u(kRaw)),
      kRaw,
      wp: write ? write.pub : old.wp,
      wpRaw: write ? write.pubRaw : old.wpRaw,
      ws: write ? write.priv : old.ws,
      wsRaw: write ? write.privRaw : old.wsRaw,
      op: old.op,
      opRaw: old.opRaw,
    };
    const keys: Record<string, string> = {};
    for (const inv of this.inviteList) {
      if (inv.revoked) continue;
      const l = this.lobbies.get(inv.id);
      if (!l) continue;
      keys[inv.id] = await sealJson(l.kek, { sid: next.sid, e: next.e, k: next.kRaw, wp: next.wpRaw, ...(inv.role === "edit" ? { ws: next.wsRaw } : {}) }, `rk|${next.e}|${inv.id}`);
    }
    await this.post("rk", { e: next.e, keys });
    await this.switchEpoch(next);
  }
  private async onRekey(b: Record<string, unknown>) {
    const e = Number(b.e);
    const keys = (b.keys ?? {}) as Record<string, string>;
    if (!this.myInvite || !(e > this.sec.e)) return;
    const mine = keys[this.myInvite.id];
    if (!mine) {
      this.finish(this.myInvite.exp < this.now() ? "expired" : "revoked");
      return;
    }
    const v = await unsealJson<{ sid: string; e: number; k: string; wp: string; ws?: string }>(this.myInvite.kek, mine, `rk|${e}|${this.myInvite.id}`);
    if (!v || v.e !== e) {
      this.finish("revoked");
      return;
    }
    const next: Secrets = { sid: v.sid, e: v.e, k: await aesKey(unb64u(v.k)), kRaw: v.k, wp: await importPub(v.wp), wpRaw: v.wp, ...(v.ws ? { ws: await importPriv(v.ws), wsRaw: v.ws } : {}), op: this.sec.op, opRaw: this.sec.opRaw };
    await this.switchEpoch(next);
    void this.post("nd", {});
  }
  private async switchEpoch(next: Secrets) {
    const old = this.room;
    for (const off of this.roomOffs.splice(0)) off();
    this.sec = next;
    this.presencePeers.clear();
    this.helloPeers.clear();
    this.seen.clear();
    this.parts.clear();
    if (old) await old.leave();
    await this.enterRoom();
    this.peersChanged();
  }
  private startHostTimers() {
    this.expTimer = setInterval(() => {
      const t = this.now();
      for (const inv of this.inviteList) if (!inv.revoked && inv.exp < t) void this.revokeInvite(inv.id, "expired");
    }, 30_000);
  }
  /** zkontroluje vypršení pozvánek hned (testy, po probuzení počítače) */
  checkExpiry() {
    const t = this.now();
    for (const inv of this.inviteList) if (!inv.revoked && inv.exp < t) void this.revokeInvite(inv.id, "expired");
  }

  /* ───────── konec ───────── */
  /** Zakladatel ukončí relaci všem (ostatním zůstane poslední stav jako místní kopie). */
  async end(): Promise<void> {
    if (!this.host || this.closed) return;
    await this.flush();
    await this.post("en", {});
    await this.outq;
    this.finish("ended");
  }
  /** Odejde z relace (účastník) – ostatní pokračují. */
  async leave(): Promise<void> {
    if (this.closed) return;
    await this.flush();
    await this.post("by", {});
    await this.outq;
    this.finish("left");
  }
  private finish(why: LiveEndWhy) {
    if (this.closed) return;
    this.closed = true;
    for (const off of this.roomOffs.splice(0)) off();
    for (const l of this.lobbies.values()) {
      l.off();
      void l.room.leave();
    }
    this.lobbies.clear();
    void this.room?.leave();
    this.room = null;
    for (const t of [this.keepTimer, this.expTimer]) if (t) clearInterval(t);
    if (this.ephTimer) clearTimeout(this.ephTimer);
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.keepTimer = this.expTimer = null;
    this.emit("ended", why);
  }
  get ended() {
    return this.closed;
  }

  /* ───────── testy: podvržená zpráva ───────── */
  /** @internal pošle zprávu bez oprávnění (test L9: nahlížející podvrhne zápis vlastním klíčem) */
  async forgeForTest(k: "op" | "sn" | "en", body: unknown, fakeKey?: CryptoKey): Promise<void> {
    const s = ++this.seq;
    const e = this.sec.e;
    const aad = `${PFX}|${e}|${this.me}|${s}|${k}`;
    const ct = await seal(this.sec.k, await pack(utf8(JSON.stringify(body))), aad);
    const pair = fakeKey ? null : await newSignPair();
    const g = await signBytes(fakeKey ?? pair!.priv, concatBytes(utf8(aad), ct));
    await this.room?.send({ v: 1, e, f: this.me, s, k, x: b64u(ct), g });
  }
}

async function secretsFrom(env: Extract<Env, { sid: string }>): Promise<Secrets> {
  return {
    sid: env.sid,
    e: env.e,
    k: await aesKey(unb64u(env.k)),
    kRaw: env.k,
    wp: await importPub(env.wp),
    wpRaw: env.wp,
    ...(env.ws ? { ws: await importPriv(env.ws), wsRaw: env.ws } : {}),
    op: await importPub(env.op),
    opRaw: env.op,
  };
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function colorFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % PALETTE_SIZE;
}
