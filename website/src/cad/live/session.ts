/**
 * Živá relace (vlna 24, kolo 5 – K13): zakladatel, pozvánky, šifrované zprávy, podpisy zápisů, presence, prchavá vrstva.
 * Nezávislá na Reactu i na přenosu (LiveTransport) – testy jedou na paměťovém přenosu, aplikace na Supabase.
 *
 * Zprávy po drátě (Broadcast, téma `s-<sid>`):
 *   {v: 1, e: epocha, f: odesílatel, s: pořadí, k: druh, x: šifrový text (base64url), g?: podpis, c?: [i, n] část,
 *    i: veřejný klíč účastníka, h: jeho podpis}
 *   AAD = "mncad-live|1|e|f|s|k"; podpis (ECDSA P-256) přes AAD ‖ šifrový text.
 *   Odesílatel `f` = otisk jeho veřejného klíče `i` (idFromKey) a KAŽDÁ zpráva i každá její část nese jeho podpis `h` –
 *   za cizí id nikdo nic nepošle (OPP-6, OPP-9, OPP-10). Role v přítomnosti a v „hi“ dokládá podpis klíčem zakladatele
 *   (owner) nebo klíčem zápisu (edit); bez dokladu = nahlížející. Přehrání: posuvné okno pořadí na odesílatele (OPP-5).
 * Druhy: hi / by (příchod, odchod), op (dávka změn – podpis zápisu), sn (snímek registrů – podpis zápisu), rs (snímek,
 * který nahradí repliku celou – po F5 zakladatele, podpis zakladatele), nd (žádost
 * o dorovnání), ep (prchavá vrstva), bl (data importu – podpis zápisu), rk (nové klíče – podpis zakladatele), en (konec –
 * podpis zakladatele), pg / po (měření odezvy).
 * Lobby pozvánky (téma `l-<lobby>`): {k: "hello", n} → {k: "env", n, d: obálka šifrovaná kek}.
 * Úložiště slotů (LiveStore – store.php, L10): `l-<lobby>` = obálka pozvánky (zapisuje zakladatel, token z jeho klíče) –
 * pozdě příchozí se připojí i bez zakladatele; `s-<sid>` = průběžný snímek relace (snímek registrů + data importů jako
 * podepsané zprávy, zapisuje jeden upravující – token z klíče zápisu, nahlížející ho nemá a podvrhnout neumí).
 */
import type { LiveFp } from "./fingerprint";
import type { Sel3d } from "./sel3d";
import { LIVE_RIGHTS, type Right } from "../w28omezeni/rights";
import { LIVE_INVITE_DAYS, LIVE_MAX_PEERS, LIVE_PROTOCOL, LIVE_PROTOCOL_LIMITED } from "./config";
import {
  aesKey,
  b64u,
  concatBytes,
  deriveInvite,
  fromUtf8,
  idFromKey,
  importPriv,
  importPub,
  newDhPair,
  newSignPair,
  identityDhPriv,
  openFrom,
  pack,
  randomId,
  randomKey,
  liveCodeFor,
  seal,
  sealFor,
  sealJson,
  signBytes,
  unb64u,
  unpack,
  unseal,
  unsealJson,
  utf8,
  verifyBytes,
} from "./crypto";
import { applyOps, diff, dropStale, EL, getPath, Replica, SEP, STALE_MS, type Op, type OpBatch, type Overwrite, type RegDump, type RemoteNote } from "./replica";
import type { LiveStore } from "./php";
import { connUp, type LiveConnState, type LiveRoom, type LiveTransport, type PresenceState, type WireMsg } from "./transport";
import { noteBug, quiet } from "../w28hlaseni/quiet";

export type LiveRole = "owner" | "edit" | "view";
export type InviteRole = "edit" | "view";
/** `cs` = sůl kódu: kód = liveCodeFor(klíč zakladatele, cs) – příchozí tak ověří, že obálka je od zakladatele (OPP-11) */
export type LiveInvite = {
  id: string;
  code: string;
  role: InviteRole;
  created: number;
  exp: number;
  revoked?: number;
  /** removed = zneplatněna odebráním účastníka (L9) – zbývající dostali nové klíče a kód náhradní pozvánky */
  why?: "revoked" | "expired" | "removed";
  label?: string;
  /** omezená pozvánka (SO28): co smí příjemce s modelem mimo relaci; chybí = bez omezení */
  lim?: Right[];
  cs?: string;
  /** L9: jméno odebraného účastníka (u zneplatněné i u náhradní pozvánky) */
  by?: string;
  /** L9: id náhradní pozvánky (u zneplatněné) / id pozvánky, kterou nahrazuje (u náhradní) */
  next?: string;
  replaces?: string;
  /** L9: nové klíče zbývajících účastníků této pozvánky zabalené na jejich klíč identity (obálka ve slotu – kdo byl offline) */
  mv?: Moved;
};
/** klíče epochy zabalené zvlášť pro každého účastníka (L9): ek = jednorázový veřejný klíč ECDH, w = id → zabalené klíče */
type Moved = { e: number; ek: string; w: Record<string, string> };
/** obsah zabalený pro jednoho účastníka: klíče nové epochy (+ klíč zápisu u upravujícího) a případně náhradní pozvánka */
type Wrapped = { sid: string; e: number; k: string; wp: string; ws?: string; inv?: { id: string; code: string; cs?: string; role: InviteRole; exp: number } };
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
  /** co právě upravuji: „f:<id prvku>“ (strom), „a:<id kóty / poznámky>“ (výkres) */
  edit?: string | null;
  /** rozpracované psaní do pole (L2 – průběžně, ještě nepotvrzené): l = popisek pole, v = text */
  typ?: { l: string; v: string } | null;
  /** otevřený panel / formulář (název) */
  panel?: string | null;
  /** výběr ve 3D (plochy, hrany, vrcholy, komponenty – sel3d.ts); kolegové ho vidí jeho barvou */
  s3?: Sel3d[];
  /** pořadové číslo poslední dávky změn (zapisující) – příjemce pozná ztracený konec */
  n?: number;
  /** OTISK: otisk geometrie posledního přepočtu (fingerprint.ts) – týž model jinak spočítaný → ⚠ oběma */
  fp?: LiveFp | null;
};
/** `dup` = jméno shodné se jménem zakladatele, ale bez jeho dokladu (OPP-6 – zvýrazní se) */
export type LivePeer = { id: string; name: string; color: number; role: LiveRole; ver: string; eph: LiveEph; me: boolean; inv?: string; dup?: boolean };
/**
 * Jednorázová řídicí zpráva (prchavá, šifrovaná): řízení pohledu (L5) – ask = žádám o řízení, give = předávám řízení
 * (`to`), take = přebírám řízení, deny = nepředám; pt = ukázat prstem (bod ve 3D `p`, poloha v okně `s`, záložka `tab`).
 */
export type LiveControl = { t: "ask" | "give" | "take" | "deny"; to?: string } | { t: "pt"; p?: number[] | null; s?: [number, number] | null; tab?: string | null };
export type LiveNotice =
  | { kind: "joined"; peer: LivePeer }
  | { kind: "left"; peer: LivePeer }
  | { kind: "forged"; from: string; what: string }
  | { kind: "version"; peer: LivePeer }
  | { kind: "readonly" };
export type LiveEndWhy = "ended" | "revoked" | "expired" | "left" | "removed";
/** přepsaná vlastní změna (L4) – zpráva „Petr změnil 20 → 22“ s Vrátit moji */
export type LiveConflict = Overwrite & { id: number; byName: string; at: number };
/** záznam změny v relaci (kdo co změnil – L11): k = set / add / del / order, p = cesta v pracovní ploše */
export type LiveChange = { id: number; at: number; by: string; name: string; me: boolean; items: { k: "set" | "add" | "del" | "order"; p: string }[]; more: number };
export type LiveJoinFail = "notfound" | "revoked" | "expired" | "full" | "version" | "network" | "ended" | "restricted";
export class LiveJoinError extends Error {
  constructor(readonly reason: LiveJoinFail) {
    super(`live join: ${reason}`);
  }
}

/** obálka pozvánky (šifrovaná kek z kódu) */
/** `g` = podpis klíčem zakladatele (op) – živou odpověď v lobby jinak podvrhne kdokoli se stejnou pozvánkou (OPP-11) */
type Env =
  | { p: number; sid: string; e: number; k: string; wp: string; ws?: string; op: string; role: InviteRole; inv: string; exp: number; ver: string; g?: string; cs?: string; lim?: Right[] }
  | { p: number; x: "revoked" | "expired" | "full" | "ended"; op?: string; g?: string; cs?: string; mv?: Moved };
type Secrets = { sid: string; e: number; k: CryptoKey; kRaw: string; wp: CryptoKey; wpRaw: string; ws?: CryptoKey; wsRaw?: string; op: CryptoKey; opRaw: string };
type HostKeys = { os: CryptoKey; osRaw: string };
type Kind = "hi" | "by" | "op" | "sn" | "rs" | "nd" | "ep" | "bl" | "rk" | "en" | "pg" | "po" | "cx" | "rm" | "nb";
const SIGNED: Partial<Record<Kind, "write" | "owner">> = { op: "write", sn: "write", bl: "write", rs: "owner", rk: "owner", en: "owner", rm: "owner" };
const PFX = "mncad-live|1";
/** posuvné okno proti přehrání: zpráva starší než tolik pořadí za nejvyšším přijatým od téhož odesílatele se zahodí (OPP-5) */
export const REPLAY_WINDOW = 4096;
/** účastník „žije“, když od něj přišla ověřená zpráva nejvýš před tolika ms (zapisující posílají udržovací zprávu po 2,5 s) */
export const LIVE_ALIVE_MS = 15_000;
/** zakladatel po zneplatnění pozvánky ještě tak dlouho poslouchá ve starém tématu a opozdilcům pošle nové klíče (OPP-4) */
export const OLD_ROOM_MS = 10 * 60_000;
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
  /** umí zavřít výstupy podle práv omezené pozvánky (SO28); bez toho se k ní nepřipojí */
  limited?: boolean;
  /** časový limit čekání na obálku pozvánky [ms] */
  joinTimeoutMs?: number;
  /** úložiště slotů (obálky pozvánek, průběžný snímek) – store.php; bez něj jen živé spojení */
  store?: LiveStore;
  /** obálka ze slotu: jak dlouho ještě čekat na živou odpověď zakladatele [ms] */
  storeWaitMs?: number;
  /** průběžný snímek: uložit po [ms] klidu, nejpozději po [ms] od první neuložené změny */
  snapMs?: number;
  snapMaxMs?: number;
  log?: (m: string) => void;
};
type Events = {
  /** nový společný stav; `prev` = stav těsně před touto změnou (aplikace přenese do místního stavu jen rozdíl prev → w) */
  workspace: (w: unknown, info: { from: string; reset: boolean; prev?: unknown }) => void;
  conflict: (c: LiveConflict) => void;
  /** zprávy o přepsání, které už neplatí (sám jsem tu položku mezitím znovu změnil) */
  conflictGone: (ids: number[]) => void;
  /** řídicí zpráva od účastníka `from` (řízení pohledu, ukázat prstem) */
  control: (from: string, c: LiveControl) => void;
  log: (list: LiveChange[]) => void;
  peers: (peers: LivePeer[]) => void;
  state: (s: LiveConnState) => void;
  eph: (peerId: string, eph: LiveEph) => void;
  notice: (n: LiveNotice) => void;
  ended: (why: LiveEndWhy) => void;
  invites: (list: LiveInvite[]) => void;
  /** zakladatel změnil práva mojí omezené pozvánky (SO28) */
  limit: (rights: Right[]) => void;
  /** L9: moje pozvánka byla po odebrání účastníka nahrazena – nový kód (odkaz, QR, obnovení po F5); relace běží dál */
  myInvite: (inv: { id: string; code: string; role: InviteRole; exp: number }) => void;
};

/** saved = stav zakladatele pro obnovení po F5 (sessionStorage – jen v tomto prohlížeči) */
export type LiveHostSaved = { v: 1; me: string; name: string; color: number; sid: string; e: number; k: string; wp: string; ws: string; op: string; os: string; invites: LiveInvite[]; opsN: number; ik?: string; ipk?: string; seq?: number };
/** klíč účastníka (podpis každé zprávy; id = otisk veřejného klíče) */
type IdKey = { priv: CryptoKey; pubRaw: string; privRaw: string };

export const PALETTE_SIZE = 10;
/**
 * Přípona textových id entit skici v živé relaci (OPP-2, agent-sketch `setTextIdTag`): zakladatel žádnou, ostatní písmeno
 * podle své barvy (barvy jsou mezi účastníky různé) – dva lidé, kteří naráz přidají entitu textem, nedostanou stejné id.
 */
export const liveTextTag = (s: { isOwner: boolean; color: number }) => (s.isOwner ? "" : "abcdefghjk"[s.color % PALETTE_SIZE] ?? "x");

export class LiveSession {
  readonly me: string;
  role: LiveRole;
  name: string;
  color: number;
  readonly ver: string;
  private sec!: Secrets;
  private host: HostKeys | null = null;
  private myInvite: { id: string; code: string; kek: CryptoKey; exp: number; lobby: string } | null = null;
  private inviteList: LiveInvite[] = [];
  private lobbies = new Map<string, { room: LiveRoom; kek: CryptoKey; off: () => void; lobby: string }>();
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
  /** přehrání (OPP-5): nejvyšší přijaté pořadí od odesílatele a přijatá pořadí v okně pod ním */
  private seen = new Map<string, { hi: number; set: Set<number> }>();
  /** první ověřená zpráva od odesílatele (pořadí) – starší „rs“ je přehrání (pozdě příchozí ho nikdy neviděl) */
  private firstS = new Map<string, number>();
  /** kdy přišla poslední ověřená zpráva od účastníka (živost – zakladatel / zapisující, kdo odpovídá a ukládá) */
  private lastSeen = new Map<string, number>();
  /** odchod ohlášený podepsaným „by“ / odebrání: starší přítomnost téhož id se už neukáže (duch) */
  private goneAt = new Map<string, number>();
  /**
   * REG4-3-3: kdy účastník zmizel z přítomnosti (zavřená karta bez „by“). Jeho opožděné „hi“ (odeslané těsně před zavřením,
   * doručené až po změně přítomnosti) ho do seznamu nevrátí – dřív tam zůstal dalších 20 s a za zakladatele nikdo neodpovídal.
   */
  private leftAt = new Map<string, number>();
  /** ověřené veřejné klíče účastníků (id → klíč) */
  private idKeys = new Map<string, { raw: string; key: CryptoKey }>();
  /** ověřené doklady rolí (klíč dokladu → platný?) */
  private rpOk = new Map<string, boolean>();
  /** můj doklad role (podpis klíčem zakladatele / zápisu) */
  private rp: string | null = null;
  /**
   * L9: doklad pozvánky – {id, inv} zašifrované klíčem obálky mé pozvánky (kek z jejího kódu). Zakladatel (zná kek všech
   * pozvánek) tak ví, s kterou pozvánkou kdo přišel; cizí pozvánku si nikdo nepřisvojí (neumí ji zašifrovat).
   */
  private ipProof: string | null = null;
  /** L9 (zakladatel): ověřená pozvánka účastníka (doklad `ip`) a poslední ověřená role – komu zabalit nové klíče */
  private provenInv = new Map<string, string>();
  private lastRole = new Map<string, LiveRole>();
  /** L9 (zakladatel): odebraní účastníci – nové klíče už nikdy nedostanou */
  private removedIds = new Set<string>();
  /** L9: soukromý klíč identity pro ECDH (rozbalení klíčů zabalených pro mě) */
  private dhKey: CryptoKey | null = null;
  /** změny klíčů (zneplatnění, odebrání) jedna po druhé */
  private rekeyQ: Promise<unknown> = Promise.resolve();
  private readonly idk: IdKey;
  private parts = new Map<string, { n: number; got: string[]; cnt: number; g?: string; at: number }>();
  private outq: Promise<unknown> = Promise.resolve();
  private inq: Promise<unknown> = Promise.resolve();
  private cbs: { [K in keyof Events]?: Set<Events[K]> } = {};
  private presencePeers = new Map<string, LivePeer>();
  private helloPeers = new Map<string, { peer: LivePeer; at: number }>();
  /** pořadí volání onPresence – starší volání, které doběhne po novějším (čekalo na dešifrování), seznam nepřepíše */
  private presSeq = 0;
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
  stats = { sent: 0, recv: 0, forged: 0, undecryptable: 0, gaps: 0, snapshots: 0, resent: 0, applied: 0, lastApplyAt: 0, lastApplyFrom: "", lastOpLocalAt: 0, lastOpSentAt: 0, lastOpRecvAt: 0, stale: 0, stored: 0, storeFail: 0, restored: 0 };
  readonly store?: LiveStore;
  private readonly storeWaitMs: number;
  private readonly snapMs: number;
  private readonly snapMaxMs: number;
  /** připojeno obálkou ze slotu (zakladatel nebyl připojen) */
  viaStore = false;
  /** zakladatel po F5 převzal průběžný snímek z úložiště (aplikace má stav použít hned) */
  restoredFromStore = false;

  private constructor(opts: LiveOptions, me: string, role: LiveRole, idk: IdKey) {
    this.idk = idk;
    this.transport = opts.transport;
    this.name = opts.name;
    this.ver = opts.ver ?? "";
    this.now = opts.now ?? Date.now;
    this.blobs = opts.blobs;
    this.flushMs = opts.flushMs ?? 30;
    this.joinTimeoutMs = opts.joinTimeoutMs ?? 12_000;
    this.log = opts.log ?? (() => undefined);
    this.store = opts.store;
    this.storeWaitMs = opts.storeWaitMs ?? 2500;
    this.snapMs = opts.snapMs ?? 5000;
    this.snapMaxMs = opts.snapMaxMs ?? 30_000;
    this.me = me;
    this.role = role;
    this.color = colorFor(me);
    this.rep = new Replica(me, this.now);
    // pořadí z času v µs: nová karta (F5) začne výš než předchozí, i když ta poslala tisíce zpráv (okno proti přehrání)
    this.seq = Math.floor(Date.now()) * 1000;
  }
  private static async idKey(saved?: { ik?: string; ipk?: string }): Promise<{ me: string; idk: IdKey }> {
    if (saved?.ik && saved.ipk) return { me: await idFromKey(saved.ipk), idk: { priv: await importPriv(saved.ik), pubRaw: saved.ipk, privRaw: saved.ik } };
    const p = await newSignPair();
    return { me: await idFromKey(p.pubRaw), idk: { priv: p.priv, pubRaw: p.pubRaw, privRaw: p.privRaw } };
  }

  /* ───────── založení, obnovení, připojení ───────── */
  /** Založí relaci (zakladatel). Pozvánky se vytvářejí zvlášť (`createInvite`). */
  static async host(opts: LiveOptions): Promise<LiveSession> {
    const id = await LiveSession.idKey();
    const s = new LiveSession(opts, id.me, "owner", id.idk);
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
    // klíč účastníka se pamatuje s relací (id zakladatele = otisk klíče, po F5 stejné); starý záznam bez klíče neobnoví
    const id = await LiveSession.idKey(saved);
    if (!saved.ik || id.me !== saved.me) throw new LiveJoinError("version");
    const s = new LiveSession(opts, saved.me, "owner", id.idk);
    if (typeof saved.seq === "number" && saved.seq + 100_000 > s.seq) s.seq = saved.seq + 100_000;
    s.color = saved.color;
    s.host = { os: await importPriv(saved.os), osRaw: saved.os };
    s.sec = { sid: saved.sid, e: saved.e, k: await aesKey(unb64u(saved.k)), kRaw: saved.k, wp: await importPub(saved.wp), wpRaw: saved.wp, ws: await importPriv(saved.ws), wsRaw: saved.ws, op: await importPub(saved.op), opRaw: saved.op };
    s.inviteList = saved.invites;
    s.opsN = saved.opsN;
    s.needReset = true;
    await s.enterRoom();
    for (const inv of s.inviteList) await s.openLobby(inv);
    if (s.store) {
      // L10: průběžný snímek z úložiště obsahuje-li všechny moje změny (do uloženého stavu), převezme se celý – i změny,
      // které mezitím udělali upravující (bez zakladatele); jinak platí stav zakladatele jako dřív („rs“)
      const r = await s.loadStoredSnapshot();
      if (r.ok && (r.mine ?? -1) >= saved.opsN) {
        s.needReset = false;
        s.restoredFromStore = true;
      }
    }
    s.startHostTimers();
    return s;
  }
  /** Připojí se kódem pozvánky (z odkazu `/l#KÓD`). Chyba = LiveJoinError (nenalezeno, zneplatněno, vypršelo, plno). */
  static async join(code: string, opts: LiveOptions): Promise<LiveSession> {
    const { lobby, kek } = await deriveInvite(code);
    const id = await LiveSession.idKey();
    const me = id.me;
    // obálka ze slotu (zakladatel nemusí být připojen – L10 pozdě příchozí) souběžně s živou odpovědí v lobby
    const fromStore: Promise<Env | null> = opts.store
      ? opts.store
          .get(`l-${lobby}`)
          .then((b) => (b ? unsealJson<Env>(kek, fromUtf8(b), "env|store") : null))
          .then((v) => (v ? checkEnv(v, code) : null))
          .catch((bug0) => quiet(bug0, "session.fromStore", null))
      : Promise.resolve(null);
    const room = await opts.transport.join(`l-${lobby}`, me);
    const nonce = randomId(10);
    let source = "live" as "live" | "store";
    const storeWaitMs = opts.storeWaitMs ?? 2500;
    const env = await new Promise<Env | null>((resolve) => {
      let done = false;
      /** obálka ze slotu (undefined = ještě nepřišla) – zapisuje ji jen zakladatel (token z jeho klíče) */
      let stored: Env | null | undefined;
      const finish = (v: Env | null, src: "live" | "store" = "live") => {
        if (done) return;
        done = true;
        source = src;
        clearInterval(again);
        clearTimeout(timer);
        off();
        resolve(v);
      };
      /**
       * Živá odpověď v lobby (OPP-11): musí být podepsaná klíčem zakladatele; je-li ve slotu obálka, musí být od téhož
       * zakladatele (stejný klíč) – jinak ji poslal někdo jiný se stejnou pozvánkou a nepoužije se.
       */
      const onLive = async (v: Env) => {
        if (opts.store && stored === undefined) await Promise.race([fromStore, sleep(storeWaitMs)]);
        if (done) return;
        if (stored && v.op !== stored.op) return;
        finish(v);
      };
      const off = room.onMessage((m) => {
        if (m.k !== "env" || m.n !== nonce || typeof m.d !== "string") return;
        void unsealJson<Env>(kek, m.d, `env|${nonce}`)
          .then((v) => (v ? checkEnv(v, code) : null))
          .then((v) => v && onLive(v));
      });
      const hello = () => void room.send({ k: "hello", n: nonce });
      hello();
      const again = setInterval(hello, 1500);
      const timer = setTimeout(() => finish(null), opts.joinTimeoutMs ?? 12_000);
      void fromStore.then((v) => {
        stored = v;
        if (!v || done) return;
        // zneplatněno / vypršelo / ukončeno: rozhodnutí zakladatele (slot zapisuje jen on) – hned
        if ("x" in v) return finish(v, "store");
        // platná obálka: chvíli ještě počkat na živou odpověď (aktuálnější), pak připojit ze slotu
        setTimeout(() => finish(v, "store"), storeWaitMs);
      });
    });
    await room.leave();
    if (!env) throw new LiveJoinError("notfound");
    if ("x" in env) throw new LiveJoinError(env.x);
    if (env.p !== LIVE_PROTOCOL && !(env.p === LIVE_PROTOCOL_LIMITED && Array.isArray(env.lim))) throw new LiveJoinError("version");
    // omezená pozvánka: jen volající, který umí zavřít výstupy (okno prohlížení v prohlížeči)
    if (env.lim && !opts.limited) throw new LiveJoinError("restricted");
    const now = (opts.now ?? Date.now)();
    if (env.exp < now) throw new LiveJoinError("expired");
    const s = new LiveSession(opts, me, env.role, id.idk);
    s.myInvite = { id: env.inv, code, kek, exp: env.exp, lobby };
    s.ipProof = await invProof(kek, env.inv, me);
    s.sec = await secretsFrom(env);
    s.viaStore = source === "store";
    if (env.lim) s.limit = onlyRights(env.lim);
    await s.enterRoom();
    void s.post("nd", {});
    if (s.store) {
      // stav: od připojených (odpověď na „nd“), jinak z průběžného snímku v úložišti (nikdo jiný není připojen)
      if (s.viaStore) void s.loadStoredSnapshot();
      else
        setTimeout(() => {
          if (!s.synced && !s.closed) void s.loadStoredSnapshot();
        }, 3000);
    }
    return s;
  }

  /** stav zakladatele k uložení (obnovení po F5) */
  saveHost(): LiveHostSaved | null {
    if (!this.host || !this.sec.wsRaw) return null;
    return { v: 1, me: this.me, name: this.name, color: this.color, sid: this.sec.sid, e: this.sec.e, k: this.sec.kRaw, wp: this.sec.wpRaw, ws: this.sec.wsRaw, op: this.sec.opRaw, os: this.host.osRaw, invites: this.inviteList.map((i) => ({ ...i })), opsN: this.opsN, ik: this.idk.privRaw, ipk: this.idk.pubRaw, seq: this.seq };
  }
  /** co smím s modelem mimo relaci (SO28); null = bez omezení */
  limit: Right[] | null = null;
  /** práva mojí pozvánky znovu ze slotu (zapisuje ho jen zakladatel a obálka je jím podepsaná); null = neodpovědělo */
  async askLimit(): Promise<Right[] | null> {
    const env = await this.readMyEnv();
    if (!env || "x" in env) return env ? [] : null;
    const next = onlyRights(env.lim ?? []);
    if (JSON.stringify(next) !== JSON.stringify(this.limit)) this.emit("limit", (this.limit = next));
    return next;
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
  private ndAt = 0;
  /** poslední přijatá část velké zprávy (snímek po částech ještě přichází – žádost o stav se neopakuje) */
  private partAt = 0;
  /**
   * L10 / REG4-3-3: příchozí bez stavu požádá znovu. Kdo odpovídal (zakladatel), mohl zavřít kartu uprostřed odesílání
   * velkého snímku – dřív se žádost „nd“ poslala jen jednou při vstupu a stav pak přišel jen tehdy, když zakladatel stihl
   * odeslat všechny části dřív, než zmizel (test „velkého snímku“ padal 3/12 na čekání 20 s). Teď znovu po odchodu účastníka
   * a v udržovacím intervalu, dokud stav nepřijde (ne během přicházejících částí).
   */
  private askState(t = this.now()) {
    if (this.synced || this.isOwner || this.closed) return;
    this.ndAt = t;
    void this.post("nd", {});
  }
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
        // po výpadku (i přechod Supabase ↔ nouzový režim): dorovnat, co uteklo (u zapisujících i vlastní změny – odejdou
        // z fronty přenosu samy); nejvýš jednou za 3 s
        if (connUp(st) && st !== was && this.now() - this.ndAt > 3000) {
          this.ndAt = this.now();
          void this.post("nd", {});
          // mezitím se mohly změnit klíče (zneplatnění jiné pozvánky) – ověřit obálku ve slotu
          if (!connUp(was)) void this.probeEpoch();
        }
      }),
    );
    this.connState = room.state();
    this.emit("state", this.connState);
    // presence, která přišla dřív, než se relace přihlásila k odběru (rychlý přenos / nouzový režim)
    if (Object.keys(room.peers()).length) void this.onPresence(room.peers());
    this.rp = await this.roleProof();
    await this.trackMe();
    void this.post("hi", this.info());
    if (!this.keepTimer)
      this.keepTimer = setInterval(() => {
        // udržovací prchavá zpráva: pořadí poslední dávky (ztracený konec se pozná) + čištění rozpracovaných částí
        if (this.canWrite) this.queueEph(true);
        const t = this.now();
        if (!this.synced && t - this.ndAt > 2400 && t - this.partAt > 2400) this.askState(t);
        for (const [k, p] of this.parts) if (t - p.at > 60_000) this.parts.delete(k);
        for (const [id, h] of this.helloPeers) if (t - h.at > 20_000 && !this.presencePeers.has(id)) this.helloPeers.delete(id);
        // nikdo živý se neozývá (zakladatel ani zapisující) → možná změnil klíče, zatímco jsem nic neslyšel (ztracené „rk“)
        if (this.myInvite && !this.isOwner && t - this.probeAt > 20_000 && !this.peers().some((p) => !p.me && p.role !== "view" && this.alive(p))) void this.probeEpoch();
        if (this.oldRooms.length) this.pruneOldRooms();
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
    // ik = veřejný klíč identity (id je jeho otiskem – ověří se bez podpisu; L9 na něj zakladatel zabalí nové klíče), ip = doklad pozvánky
    return { name: this.name, color: this.color, role: this.role, ver: this.ver, ...(this.myInvite ? { inv: this.myInvite.id } : {}), ...(this.rp ? { rp: this.rp } : {}), ik: this.idk.pubRaw, ...(this.ipProof ? { ip: this.ipProof } : {}) };
  }
  /** doklad role (OPP-6): zakladatel podepíše své id klíčem zakladatele, upravující klíčem zápisu; nahlížející nemá nic */
  private async roleProof(): Promise<string | null> {
    if (this.role === "owner" && this.host) return signBytes(this.host.os, utf8(`${PFX}|role|owner|${this.me}`));
    if (this.role === "edit" && this.sec.ws) return signBytes(this.sec.ws, utf8(`${PFX}|role|edit|${this.me}|${this.sec.wpRaw}`));
    return null;
  }
  /** ověří doklad role účastníka; neověřená role = nahlížející */
  private async verifiedRole(id: string, claimed: unknown, rp: unknown): Promise<LiveRole> {
    if ((claimed !== "owner" && claimed !== "edit") || typeof rp !== "string") return "view";
    const key = `${claimed}|${id}|${rp}|${this.sec.wpRaw}`;
    let ok = this.rpOk.get(key);
    if (ok === undefined) {
      ok =
        claimed === "owner"
          ? await verifyBytes(this.sec.op, rp, utf8(`${PFX}|role|owner|${id}`))
          : await verifyBytes(this.sec.wp, rp, utf8(`${PFX}|role|edit|${id}|${this.sec.wpRaw}`));
      this.rpOk.set(key, ok);
      if (this.rpOk.size > 500) this.rpOk.delete(this.rpOk.keys().next().value as string);
    }
    return ok ? claimed : "view";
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
  /** zašifruje (a podepíše) zprávu celou, bez dělení na části; null = chybí klíč k podpisu */
  private async encode(k: Kind, body: unknown, sec: Secrets): Promise<{ v: 1; e: number; f: string; s: number; k: Kind; x: string; g?: string; i: string; h: string } | null> {
    const s = ++this.seq;
    const e = sec.e;
    const aad = `${PFX}|${e}|${this.me}|${s}|${k}`;
    const ct = await seal(sec.k, await pack(utf8(JSON.stringify(body))), aad);
    const need = SIGNED[k];
    let g: string | undefined;
    if (need === "write") {
      if (!sec.ws) return null;
      g = await signBytes(sec.ws, concatBytes(utf8(aad), ct));
    } else if (need === "owner") {
      if (!this.host) return null;
      g = await signBytes(this.host.os, concatBytes(utf8(aad), ct));
    }
    const x = b64u(ct);
    // podpis odesílatele (celá zpráva; velká zpráva má navíc podpis každé části – postNow)
    const h = x.length <= LIVE_CHUNK ? await signBytes(this.idk.priv, concatBytes(utf8(aad), ct)) : "";
    return { v: 1, e, f: this.me, s, k, x, ...(g ? { g } : {}), i: this.idk.pubRaw, h };
  }
  private async postNow(k: Kind, body: unknown, room: LiveRoom | null, sec: Secrets): Promise<boolean> {
    if (!room || this.closed) return false;
    const msg = await this.encode(k, body, sec);
    if (!msg) return false;
    const { e, s, x, g } = msg;
    this.stats.sent++;
    if (x.length <= LIVE_CHUNK) return room.send(msg);
    const n = Math.ceil(x.length / LIVE_CHUNK);
    let ok = true;
    for (let i = 0; i < n; i++) {
      const part = x.slice(i * LIVE_CHUNK, (i + 1) * LIVE_CHUNK);
      // každá část podepsaná klíčem odesílatele (OPP-9): podvržená část za cizí id se nepřijme a skládání neotráví
      const h = await signBytes(this.idk.priv, partData(`${PFX}|${e}|${this.me}|${s}|${k}`, i, n, part));
      ok = (await room.send({ v: 1, e, f: this.me, s, k, x: part, c: [i, n], ...(g && i === n - 1 ? { g } : {}), i: this.idk.pubRaw, h })) && ok;
      if (i % 8 === 7) await sleep(40); // velké snímky po částech – nezahltit službu (limit zpráv za sekundu)
    }
    return ok;
  }

  /* ───────── příjem ───────── */
  private onWire(m: WireMsg) {
    if (this.closed || m.v !== 1 || typeof m.f !== "string" || m.f === this.me || typeof m.s !== "number" || typeof m.k !== "string" || typeof m.x !== "string") return;
    if (m.e !== this.sec.e) return; // jiná epocha (starý klíč / nový, který nemám) – nečitelné
    if (m.k === "op") this.stats.lastOpRecvAt = this.now();
    // podpis odesílatele se ověřuje hned (souběžně – WebCrypto mimo hlavní vlákno), zpracování jde dál v pořadí příchodu
    const idv = Array.isArray(m.c) ? null : this.verifyId(m);
    this.inq = this.inq.then(() => this.receive(m, idv)).catch((e) => this.log(`handle: ${(e as Error).message}`));
  }
  /** podpis odesílatele celé zprávy (klíč identity, jehož otiskem je id `f`) */
  private async verifyId(m: WireMsg): Promise<boolean> {
    try {
      const key = await this.senderKey(m.f as string, m.i);
      if (!key || typeof m.h !== "string") return false;
      return await verifyBytes(key, m.h, concatBytes(utf8(`${PFX}|${m.e}|${m.f}|${m.s}|${m.k}`), unb64u(m.x as string)));
    } catch (bug0) {
      noteBug(bug0, "session.verifyId");
      return false;
    }
  }
  /** ověřený veřejný klíč odesílatele: id `f` musí být otiskem klíče `i` (za cizí id nikdo nepodepíše) */
  private async senderKey(f: string, raw: unknown): Promise<CryptoKey | null> {
    if (typeof raw !== "string" || raw.length > 400) return null;
    const c = this.idKeys.get(f);
    if (c && c.raw === raw) return c.key;
    if ((await idFromKey(raw)) !== f) return null;
    try {
      const key = await importPub(raw);
      this.idKeys.set(f, { raw, key });
      if (this.idKeys.size > 500) this.idKeys.delete(this.idKeys.keys().next().value as string);
      return key;
    } catch (bug0) {
      noteBug(bug0, "session.senderKey");
      return null;
    }
  }
  /** zpráva z drátu: podpis odesílatele (i u každé části velké zprávy), skládání částí, pak zpracování */
  private async receive(m: WireMsg, idv: Promise<boolean> | null = null) {
    if (this.closed || m.e !== this.sec.e) return;
    if (idv) {
      // OPP-10: zpráva za cizí id / bez podpisu odesílatele se zahodí
      if (!(await idv)) {
        this.stats.forged++;
        return;
      }
      return this.handle(m, true);
    }
    const f = m.f as string;
    const aad = `${PFX}|${m.e}|${f}|${m.s}|${m.k}`;
    const key = await this.senderKey(f, m.i);
    if (Array.isArray(m.c)) {
      const [i, n] = m.c as [number, number];
      if (!(n > 0 && n < 10_000 && i >= 0 && i < n)) return;
      // OPP-9: část bez platného podpisu odesílatele (podvržená za cizí id) se zahodí dřív, než ovlivní skládání
      if (!key || typeof m.h !== "string" || !(await verifyBytes(key, m.h, partData(aad, i, n, m.x as string)))) {
        this.stats.forged++;
        return;
      }
      const pk = `${f}|${m.s}|${n}`;
      let p = this.parts.get(pk);
      if (!p) this.parts.set(pk, (p = { n, got: new Array(n), cnt: 0, at: this.now() }));
      if (p.got[i] !== undefined) return;
      this.partAt = this.now();
      p.got[i] = m.x as string;
      p.cnt++;
      if (typeof m.g === "string") p.g = m.g;
      if (p.cnt < n) return;
      this.parts.delete(pk);
      return this.handle({ ...m, x: p.got.join(""), g: p.g, c: undefined }, true);
    }
    return this.handle(m, false, key);
  }
  /**
   * Zpracuje celou zprávu. `idOk` = podpis odesílatele už ověřen (složené části), jinak se ověří zde (`key` = klíč odesílatele,
   * když je znám). `stored` = zpráva ze slotu úložiště (snímek) – okno proti přehrání se neuplatní (nejde o živé doručení).
   */
  private async handle(m: WireMsg, idOk = false, key?: CryptoKey | null, stored = false) {
    const f = m.f as string;
    const s = m.s as number;
    const k = m.k as Kind;
    const e = m.e as number;
    if (e !== this.sec.e || typeof m.x !== "string") return;
    let seen = this.seen.get(f);
    if (!seen) this.seen.set(f, (seen = { hi: -Infinity, set: new Set() }));
    // opakovaná zpráva (přehrání): v okně už přijatá, nebo starší než okno (OPP-5 – okno se nezkracuje počtem zpráv)
    if (!stored && (seen.set.has(s) || s <= seen.hi - REPLAY_WINDOW)) return;
    const aad = `${PFX}|${e}|${f}|${s}|${k}`;
    let ct: Uint8Array;
    try {
      ct = unb64u(m.x as string);
    } catch {
      this.stats.undecryptable++;
      return;
    }
    if (!idOk) {
      const kk = key === undefined ? await this.senderKey(f, m.i) : key;
      if (!kk || typeof m.h !== "string" || !(await verifyBytes(kk, m.h, concatBytes(utf8(aad), ct)))) {
        // zpráva za cizí id / bez podpisu odesílatele (OPP-10): zahodit
        this.stats.forged++;
        return;
      }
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
    if (!stored) {
      seen.set.add(s);
      if (s > seen.hi) seen.hi = s;
      if (seen.set.size > REPLAY_WINDOW * 1.5) for (const x of seen.set) if (x <= seen.hi - REPLAY_WINDOW) seen.set.delete(x);
      if (!this.firstS.has(f)) this.firstS.set(f, s);
      this.lastSeen.set(f, this.now());
    }
    this.stats.recv++;
    await this.dispatch(k, body, f, s);
  }
  private async dispatch(k: Kind, b: Record<string, unknown>, f: string, s = 0) {
    switch (k) {
      case "hi": {
        const peer = await this.peerFrom(f, b);
        if (!peer) return;
        // odešlý z přítomnosti (REG4-3-3): „hi“ z doby před odchodem ho nevrátí; skutečný návrat ukáže přítomnost
        if (!this.presencePeers.has(f) && this.now() - (this.leftAt.get(f) ?? -Infinity) < LIVE_ALIVE_MS) return;
        this.goneAt.delete(f);
        const old = this.presencePeers.get(f) ?? this.helloPeers.get(f)?.peer;
        this.helloPeers.set(f, { peer, at: this.now() });
        if (!old || old.role !== peer.role || old.name !== peer.name || old.color !== peer.color) this.peersChanged();
        return;
      }
      case "by": {
        this.goneAt.set(f, this.now());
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
        this.commitPending();
        const prev = this.rep.value();
        if (this.rep.apply(batch)) {
          this.noteRemote(prev, batch.ops, f);
          this.changed(f, false, prev);
          this.logBatch(f, batch);
          this.checkBlobs(batch.ops.map((o) => (o[0] === "s" ? o[2] : null)));
        }
        this.noteOverwrites();
        return;
      }
      case "sn":
      case "rs": {
        const regs = b.regs as RegDump[];
        if (!Array.isArray(regs)) return;
        // OPP-5: „rs“ starší než první zpráva, kterou jsem od zakladatele přijal, je přehrání (pozdě příchozí ho nikdy
        // neviděl živě) – replika se nesmí vrátit ke starému stavu
        if (k === "rs" && s < (this.firstS.get(f) ?? -Infinity)) {
          this.stats.forged++;
          return;
        }
        const reset = k === "rs";
        this.stats.snapshots++;
        this.snapInfo = { from: f, n: typeof b.n === "number" ? b.n : 0, mine: f === this.me ? (typeof b.n === "number" ? b.n : undefined) : typeof (b.seen as Record<string, unknown> | undefined)?.[this.me] === "number" ? ((b.seen as Record<string, number>)[this.me] as number) : undefined };
        if (typeof b.n === "number") this.coverN(f, b.n);
        if (b.seen && typeof b.seen === "object")
          for (const [p, n] of Object.entries(b.seen as Record<string, number>)) if (p !== this.me && !this.recvN.has(p) && typeof n === "number") this.coverN(p, n);
        const first = !this.synced;
        this.synced = true;
        this.commitPending();
        const prev = this.rep.value();
        if (this.rep.load(regs, reset) || first) this.changed(f, reset, first ? undefined : prev);
        this.noteOverwrites();
        this.checkBlobs(this.rep.value());
        return;
      }
      case "nb":
        return this.onNeedBlobs(b);
      case "nd":
        return this.onNeed(f, b);
      case "ep": {
        const eph = b as LiveEph;
        this.ephs.set(f, eph);
        if (typeof eph.n === "number") {
          // ztracený konec: odesílatel má novější dávku, než mám souvisle přijato
          const r = this.recvN.get(f);
          // (i účastník, od kterého jsem ještě nic nepřijal a žádný snímek ho nepokryl – ztracená i první dávka)
          if (r ? eph.n > r.hi : eph.n > 0) this.requestFrom(f, r?.hi);
        }
        this.emit("eph", f, eph);
        return;
      }
      case "bl": {
        if (typeof b.id === "string" && typeof b.d === "string") {
          this.blobs?.put(b.id, unb64u(b.d));
          this.blobAsk.delete(b.id);
          this.blobSentAt.set(b.id, this.now());
        }
        return;
      }
      case "rk":
        return this.onRekey(b);
      case "en":
        this.finish("ended");
        return;
      case "cx": {
        const t = b.t;
        if (t === "ask" || t === "give" || t === "take" || t === "deny") this.emit("control", f, { t, ...(typeof b.to === "string" ? { to: b.to } : {}) });
        else if (t === "pt")
          this.emit("control", f, {
            t: "pt",
            p: Array.isArray(b.p) && b.p.length === 3 && b.p.every((x) => typeof x === "number") ? (b.p as number[]) : null,
            s: Array.isArray(b.s) && b.s.length === 2 && b.s.every((x) => typeof x === "number") ? (b.s as [number, number]) : null,
            tab: typeof b.tab === "string" ? b.tab : null,
          });
        return;
      }
      case "rm":
        // odebrání účastníka (podpis zakladatele ověřen): adresát končí, ostatní ho vyřadí ze seznamu
        if (b.id === this.me) this.finish("removed");
        else if (typeof b.id === "string") {
          this.goneAt.set(b.id, this.now());
          this.helloPeers.delete(b.id);
          this.presencePeers.delete(b.id);
          this.ephs.delete(b.id);
          this.peersChanged();
        }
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
  private changed(from: string, reset: boolean, prev?: unknown) {
    // před prvním snímkem jen dílčí stav (dávky, které předběhly snímek) – aplikaci by dal neúplný dokument
    if (!this.hasState) return;
    this.stats.applied++;
    this.stats.lastApplyAt = this.now();
    this.stats.lastApplyFrom = from;
    this.markSnap();
    this.emit("workspace", this.rep.value(), { from, reset, ...(prev !== undefined && !reset ? { prev } : {}) });
  }

  /* ───────── přepsané vlastní změny (L4) a záznam změn (L11) ───────── */
  private conflictSeq = 0;
  private conflicts = new Map<number, LiveConflict>();
  private names = new Map<string, string>();
  private nameOf(id: string): string {
    if (id === this.me) return this.name;
    for (const p of this.allPeers()) if (p.id === id) return p.name;
    return this.names.get(id) ?? "?";
  }
  /**
   * Odvozená data výkresu (razítko přepočtu, Chytré kóty, značka autora kóty) přepisuje každý přepočet listu – kdo přepočítal
   * později, platí; hlášení „X změnil…“ by bylo jen šum (nic ručního se neztratilo). Ruční kóty a vše ostatní hlášení mají.
   */
  private derived(o: Overwrite): boolean {
    const segs = o.path.split(SEP);
    if (segs.includes("basis") || segs.includes("smartGen") || segs[segs.length - 1] === "by") return true;
    const ai = segs.lastIndexOf("annotations");
    if (ai >= 0 && segs[ai + 1]?.startsWith(EL)) {
      const el = (ai + 2 === segs.length && o.kind === "del" ? o.mine : undefined) ?? getPath(this.rep.value(), segs.slice(0, ai + 2).join(SEP)) ?? o.mine;
      if (el && typeof el === "object" && (el as { auto?: unknown }).auto) return true;
    }
    return false;
  }
  private noteOverwrites() {
    for (const o of this.rep.takeOverwrites()) {
      if (this.derived(o)) continue;
      const c: LiveConflict = { ...o, id: ++this.conflictSeq, byName: this.nameOf(o.by), at: this.now() };
      this.conflicts.set(c.id, c);
      if (this.conflicts.size > 30) this.conflicts.delete(this.conflicts.keys().next().value as number);
      this.emit("conflict", c);
    }
  }
  /**
   * Zpráva „Petr změnil X: 21 → 24“ přestane platit, když tutéž položku (nebo její nadřazený / podřízený údaj) mezitím
   * změním sám – mé novější rozhodnutí platí a „Vrátit moji“ by vrátilo starou hodnotu. Smazání prvku zůstává hlášené.
   */
  private supersedeConflicts(paths: string[]) {
    if (!this.conflicts.size || !paths.length) return;
    const hit = (a: string, b: string) => a === b || a.startsWith(b + SEP) || b.startsWith(a + SEP);
    const gone: number[] = [];
    for (const c of this.conflicts.values()) if (c.kind === "set" && paths.some((p) => hit(c.path, p))) gone.push(c.id);
    if (!gone.length) return;
    for (const id of gone) this.conflicts.delete(id);
    this.emit("conflictGone", gone);
  }
  /** otevřené zprávy o přepsání */
  openConflicts(): LiveConflict[] {
    return [...this.conflicts.values()];
  }
  dismissConflict(id: number) {
    this.conflicts.delete(id);
  }
  /**
   * „Vrátit moji“ (L4): moje přepsaná hodnota (nebo smazaný prvek na původní místo) se zapíše znovu – novější razítko,
   * u všech. Vrátí false, když už nejde (prvek mezitím zmizel, nahlížející, konec relace).
   */
  revertConflict(id: number): boolean {
    const c = this.conflicts.get(id);
    this.conflicts.delete(id);
    if (!c || !this.canWrite || this.closed || !this.hasState) return false;
    this.commitPending();
    const prev = this.rep.value();
    let next: unknown;
    if (c.kind === "set") next = applyOps(prev, [c.mine === undefined ? ["d", c.path] : ["s", c.path, c.mine]]);
    else {
      const cut = c.path.lastIndexOf(SEP);
      const parentPath = cut < 0 ? "" : c.path.slice(0, cut);
      const id = c.path.slice(cut + 1).slice(EL.length);
      const arr = getPath(prev, parentPath);
      const list = Array.isArray(arr) ? [...arr] : [];
      if (!c.mine || list.some((e) => (e as { id?: unknown })?.id === id)) return false;
      list.splice(Math.min(c.index ?? list.length, list.length), 0, c.mine);
      next = applyOps(prev, [["s", parentPath, list]]);
    }
    const b = this.rep.commitLocal(next);
    if (!b) return false;
    this.sendBatch(b, this.now());
    this.emit("workspace", this.rep.value(), { from: this.me, reset: false, prev });
    return true;
  }
  private logSeq = 0;
  private changeLog: LiveChange[] = [];
  /** záznam změn relace (nejnovější poslední) – kdo co změnil */
  changes(): LiveChange[] {
    return this.changeLog.slice();
  }
  private logBatch(by: string, b: OpBatch) {
    const els = new Set<string>();
    const arrs = new Set<string>();
    for (const op of b.ops)
      if (op[0] === "l") {
        els.add(op[1]);
        arrs.add(op[1].slice(0, Math.max(0, op[1].lastIndexOf(SEP))));
      }
    const under = (p: string) => {
      for (const e of els) if (p.startsWith(e + SEP)) return true;
      return false;
    };
    const items: LiveChange["items"] = [];
    const seen = new Set<string>();
    let more = 0;
    for (const op of b.ops as Op[]) {
      let it: LiveChange["items"][number] | null = null;
      if (op[0] === "l") it = { k: op[2] ? "add" : "del", p: op[1] };
      else if (op[0] === "o") it = op[2] && !arrs.has(op[1]) ? { k: "order", p: op[1] } : null;
      else if (!under(op[1])) it = { k: op[0] === "d" ? "del" : "set", p: op[1] };
      if (!it || seen.has(it.k + it.p)) continue;
      seen.add(it.k + it.p);
      if (items.length < 6) items.push(it);
      else more++;
    }
    if (!items.length) return;
    const last = this.changeLog[this.changeLog.length - 1];
    // psaní / tažení: souvislé změny téhož od téhož člověka = jeden záznam
    if (last && last.by === by && this.now() - last.at < 3000 && last.items.length === items.length && last.items.every((x, i) => x.k === items[i].k && x.p === items[i].p)) last.at = this.now();
    else {
      this.changeLog.push({ id: ++this.logSeq, at: this.now(), by, name: this.nameOf(by), me: by === this.me, items, more });
      if (this.changeLog.length > 80) this.changeLog.splice(0, this.changeLog.length - 80);
    }
    this.emit("log", this.changes());
  }
  /** zapíše přijatou dávku `n` od `f`; vrátí pořadí, po kterém chybí (díra), jinak null */
  private noteN(f: string, n: number): number | null {
    if (!(n > 0)) return null;
    const r = this.recvN.get(f);
    if (!r) {
      // první dávka od účastníka, jehož dřívější dávky žádný snímek nepokryl (přišel po mně): chybí-li před ní něco
      // (ztracená první dávka – např. odeslaná dřív, než jeho přenos zjistil účastníka jen na PHP), je to díra od 0
      if (this.synced && n > 1) {
        this.recvN.set(f, { hi: 0, above: new Set([n]) });
        return 0;
      }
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
    // žádost bez adresáta (nový účastník, obnovené spojení): odpoví zakladatel; bez něj živý zapisující s nejmenším id
    // (role ověřené dokladem – nahlížející, který se prohlásí za zakladatele, odpovědi nezablokuje)
    if (!to && !this.responder()) return;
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
    this.queueBlobs(this.rep.value());
    const seen: Record<string, number> = {};
    for (const [p, r] of this.recvN) seen[p] = r.hi;
    // „rs“ (nahradit celé) jen zakladatel po F5 – podepsané jeho klíčem, editor ho podvrhnout neumí
    await this.post(reset && this.host ? "rs" : "sn", { regs: this.rep.dump(), n: this.opsN, seen });
  }

  /* ───────── presence a účastníci ───────── */
  /** účastník z „hi“ / přítomnosti; role jen ověřená dokladem (OPP-6), jinak nahlížející */
  private async peerFrom(id: string, b: Record<string, unknown>): Promise<LivePeer | null> {
    if (typeof b.name !== "string") return null;
    const role = await this.verifiedRole(id, b.role, b.rp);
    // L9: klíč identity (ověří ho shoda otisku s id) a u zakladatele doklad pozvánky
    if (typeof b.ik === "string" && this.idKeys.get(id)?.raw !== b.ik) await this.senderKey(id, b.ik);
    if (this.host && typeof b.inv === "string" && typeof b.ip === "string" && this.provenInv.get(id) !== b.inv) {
      const l = this.lobbies.get(b.inv);
      const v = l ? await unsealJson<{ id?: string; inv?: string }>(l.kek, b.ip, `ip|${b.inv}|${id}`) : null;
      if (v && v.id === id && v.inv === b.inv) this.provenInv.set(id, b.inv);
    }
    return { id, name: b.name.slice(0, 60), color: Number(b.color) % PALETTE_SIZE | 0, role, ver: String(b.ver ?? ""), eph: this.ephs.get(id) ?? {}, me: false, ...(typeof b.inv === "string" ? { inv: b.inv.slice(0, 20) } : {}) };
  }
  private async onPresence(p: PresenceState) {
    const seq = ++this.presSeq;
    const next = new Map<string, LivePeer>();
    const e = this.sec.e;
    for (const [key, metas] of Object.entries(p)) {
      if (key === this.me) continue;
      const meta = metas[metas.length - 1];
      if (!meta || meta.e !== e || typeof meta.d !== "string") continue;
      const ck = `${e}|${key}|${meta.d}`;
      // odchod ohlášený podepsaným „by“: přítomnost téhož id (opožděná nebo přehraná – duch) se neukáže, dokud se znovu neohlásí
      const gone = this.goneAt.get(key);
      if (gone !== undefined && (this.lastSeen.get(key) ?? 0) <= gone) continue;
      let info = this.presCache.get(ck);
      if (info === undefined) {
        const v = await unsealJson<Record<string, unknown>>(this.sec.k, meta.d, `pres|${e}|${key}`);
        const peer = v ? await this.peerFrom(key, v) : null;
        info = peer ? { name: peer.name, color: peer.color, role: peer.role, ver: peer.ver, ...(peer.inv ? { inv: peer.inv } : {}) } : null;
        this.presCache.set(ck, info);
        if (this.presCache.size > 200) this.presCache.delete(this.presCache.keys().next().value as string);
      }
      if (info) next.set(key, { id: key, ...info, eph: this.ephs.get(key) ?? {}, me: false });
    }
    if (e !== this.sec.e) return;
    // integrace kola 12: mezitím přišla novější přítomnost (a možná „by“) – tento starší stav už neplatí
    if (seq !== this.presSeq) return;
    // REG4-3-3: kdo z přítomnosti zmizel (zavřená karta), zmizí i ze seznamu z „hi“ – dřív tam zůstal až 20 s (a „živý“ 15 s),
    // podle toho, zda jeho „hi“ přišlo před přítomností, nebo po ní: odpovídat za něj nikdo nezačal (náhodně dlouhé čekání)
    const left = [...this.presencePeers.keys()].filter((id) => !next.has(id));
    this.presencePeers = next;
    for (const id of next.keys()) this.helloPeers.delete(id);
    for (const id of left) this.helloPeers.delete(id), this.leftAt.set(id, this.now());
    for (const id of next.keys()) this.leftAt.delete(id);
    this.peersChanged();
    if (left.length) this.askState();
  }
  private *allPeers(): Iterable<LivePeer> {
    yield { id: this.me, name: this.name, color: this.color, role: this.role, ver: this.ver, eph: this.myEph, me: true };
    for (const p of this.presencePeers.values()) yield { ...p, eph: this.ephs.get(p.id) ?? {} };
    for (const [id, h] of this.helloPeers) if (!this.presencePeers.has(id)) yield { ...h.peer, eph: this.ephs.get(id) ?? {} };
  }
  /** účastníci (já první); jméno shodné se jménem zakladatele bez jeho dokladu = `dup` (OPP-6 – zvýrazní se) */
  peers(): LivePeer[] {
    const list = [...this.allPeers()];
    const owners = new Set(list.filter((p) => p.role === "owner").map((p) => p.name.trim().toLowerCase()));
    for (const p of list) if (p.role !== "owner" && owners.has(p.name.trim().toLowerCase())) p.dup = true;
    return list;
  }
  /** žije účastník? (já vždy; ostatní – ověřená zpráva nejvýš před LIVE_ALIVE_MS) */
  private alive(p: LivePeer): boolean {
    return p.me || this.now() - (this.lastSeen.get(p.id) ?? -Infinity) < LIVE_ALIVE_MS;
  }
  /** připojený zakladatel (ověřená role a živý – duch v přítomnosti se nepočítá) */
  private ownerHere(): boolean {
    return this.peers().some((p) => p.role === "owner" && !p.me && this.alive(p));
  }
  /** odpovídám na žádosti bez adresáta a ukládám snímek já? zakladatel; bez něj živý zapisující s nejmenším id */
  private responder(): boolean {
    if (!this.canWrite || this.closed) return false;
    if (this.isOwner) return true;
    if (this.ownerHere()) return false;
    return this.peers().filter((p) => p.role !== "view" && this.alive(p)).map((p) => p.id).sort()[0] === this.me;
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
    for (const p of list) this.names.set(p.id, p.name);
    for (const p of list) if (!p.me) this.lastRole.set(p.id, p.role);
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
  setLocal(w: unknown, opts: { busy?: boolean } = {}) {
    if (this.closed) return;
    // OPP-3: první místní stav po cizí změně = aplikace ji převzala a zobrazila (od té chvíle běží ACK_GRACE_MS). Počítá-li
    // aplikace ještě příkaz spuštěný dřív (`busy`), převzetí se nepočítá – jeho výsledek je spočítaný ze stavu před změnou.
    if (!opts.busy) for (const x of this.remoteNotes) if (x.ackAt === undefined) x.ackAt = this.now();
    this.pendingLocal = { w, at: this.pendingLocal?.at ?? this.now() };
    if (this.flushTimer || this.flushSoon) return;
    const wait = this.lastFlushAt + this.opGap() - this.now();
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
  /**
   * OPP-15: odstup dávek trvalé vrstvy v rychlém sledu (tažení, psaní) podle počtu lidí – do 3 lidí `flushMs` (≈ 33/s),
   * pak ≈ 80/n za sekundu (10 lidí 8/s) jako tok prchavé vrstvy; první změna po klidu odchází vždy hned
   */
  private opGap(): number {
    const n = this.presencePeers.size + this.helloPeers.size + 1;
    return n <= 3 ? this.flushMs : Math.max(this.flushMs, Math.round((1000 * n) / 80));
  }
  /** účastník už má společný stav (snímek od zakladatele / zapisujícího) – do té doby se místní stav neposílá */
  private synced = false;
  /** má společný stav (zakladatel vždy; příchozí po prvním snímku) */
  get hasState() {
    return this.synced || this.role === "owner";
  }
  /** odešle čekající místní změnu hned (testy, odchod) */
  async flush(): Promise<void> {
    this.commitPending();
    await this.outq;
  }
  /**
   * Zapíše čekající místní změnu do repliky HNED (synchronně) a zařadí ji k odeslání. Volá se i před každou cizí dávkou
   * (L4): moje změna má být v replice dřív, než se na ni položí cizí – jinak by ji pozdější odeslání starého stavu přepsalo
   * zpátky (a kolegova změna by se ztratila).
   */
  private commitPending(): void {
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
    // L4: místní stav spočítaný ze stavu PŘED nedávnou cizí změnou (příkaz / formulář) ji nesmí potichu vrátit
    let w = p.w;
    const t = this.now();
    this.remoteNotes = this.remoteNotes.filter((x) => t - x.at < STALE_MS);
    let dropped = 0;
    if (this.remoteNotes.length) {
      const R = this.rep.value();
      // OPP-3: zahazuje se jen stará hodnota zapsaná do ACK_GRACE_MS po zobrazení cizí změny (příkaz spočítaný ze stavu před
      // ní) – tiše, uživatel to pole neměnil; pozdější zápis = vědomé vrácení, odešle se a kolega dostane hlášení s Vrátit
      const { keep, drop } = dropStale(diff(R, w), this.remoteNotes, t);
      if (drop.length) {
        w = applyOps(R, keep);
        dropped = drop.length;
        this.stats.stale += dropped;
      }
    }
    const b = this.rep.commitLocal(w);
    if (this.needReset) {
      this.needReset = false;
      void this.sendSnapshot(true);
      return;
    }
    if (b) {
      this.sendBatch(b, p.at);
      this.supersedeConflicts(b.ops.map((o) => o[1]));
    }
    // aplikace dostane kolegovu změnu znovu (její stav ji přepsal starou hodnotou) – jen rozdíl, jako každou cizí změnu
    if (dropped) this.emit("workspace", this.rep.value(), { from: this.me, reset: false, prev: p.w });
  }
  /** nedávné cizí dávky (cesty + stav před nimi) – poznání zastaralé místní hodnoty */
  private remoteNotes: RemoteNote[] = [];
  private noteRemote(prev: unknown, ops: Op[], by?: string) {
    this.remoteNotes.push({ at: this.now(), paths: ops.map((o) => o[1]), prev, by });
    if (this.remoteNotes.length > 64) this.remoteNotes.splice(0, this.remoteNotes.length - 64);
  }
  /** dávka vlastních změn: data importů (jednou), pak dávka s pořadovým číslem; zápis do záznamu změn */
  private sendBatch(b: OpBatch, at: number) {
    this.queueBlobs(b.ops.map((o) => (o[0] === "s" ? o[2] : null)));
    const n = ++this.opsN;
    this.sentBuf.push({ n, b });
    if (this.sentBuf.length > 300) this.sentBuf.splice(0, this.sentBuf.length - 300);
    void this.post("op", { n, b }).then(() => {
      // měření zpoždění (e2e, ladění): kdy vznikla místní změna a kdy odešla
      this.stats.lastOpLocalAt = at;
      this.stats.lastOpSentAt = this.now();
    });
    this.logBatch(this.me, b);
    this.markSnap();
  }
  /* ───────── data importů pro pozdě příchozí (OPP-8) ───────── */
  /** chybějící data importu: kdy jsem si o ně naposledy řekl a kolikrát */
  private blobAsk = new Map<string, { at: number; n: number }>();
  /** kdy jsem data importu naposledy poslal / viděl poslat (odpověď na „nb“ jen jednou za chvíli) */
  private blobSentAt = new Map<string, number>();
  /** odkazy na data importů ve stavu, která nemám → vyžádat (snímek je data neposílá – posílají se jednou, při vložení) */
  private checkBlobs(v: unknown) {
    if (!this.blobs || this.closed) return;
    const t = this.now();
    const want: string[] = [];
    for (const ref of this.blobs.refsIn(v)) {
      if (this.blobs.get(ref)) continue;
      const a = this.blobAsk.get(ref);
      if (a && (t - a.at < 3000 || a.n >= 5)) continue;
      this.blobAsk.set(ref, { at: t, n: (a?.n ?? 0) + 1 });
      want.push(ref);
    }
    if (want.length) void this.post("nb", { ids: want.slice(0, 50) });
    // dokud data nedorazí, zkusit znovu (ztracená odpověď)
    if (want.length) setTimeout(() => this.checkBlobs(this.rep.value()), 3500);
  }
  private onNeedBlobs(b: Record<string, unknown>) {
    if (!this.blobs || !Array.isArray(b.ids) || !this.responder()) return;
    const t = this.now();
    for (const ref of b.ids.slice(0, 50)) {
      if (typeof ref !== "string" || t - (this.blobSentAt.get(ref) ?? -Infinity) < 1500) continue;
      const bytes = this.blobs.get(ref);
      if (!bytes) continue;
      this.blobSentAt.set(ref, t);
      this.sentBlobs.add(ref);
      void this.post("bl", { id: ref, d: b64u(bytes) });
    }
  }
  private queueBlobs(v: unknown) {
    if (!this.blobs) return;
    for (const ref of this.blobs.refsIn(v)) {
      if (this.sentBlobs.has(ref)) continue;
      const bytes = this.blobs.get(ref);
      if (!bytes) continue;
      this.sentBlobs.add(ref);
      void this.post("bl", { id: ref, d: b64u(bytes) });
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
  /** jednorázová řídicí zpráva všem (řízení pohledu, ukázat prstem) – šifrovaná, bez podpisu (pohled není zápis) */
  control(c: LiveControl) {
    if (this.closed) return;
    void this.post("cx", c);
  }

  /* ───────── odebrání účastníka (zakladatel, L9) ───────── */
  /**
   * Odebere účastníka (L9). Podepsaná zpráva zakladatele ho odpojí (dokumenty mu zůstanou jako kopie) a hned potom:
   *  - pozvánka, se kterou přišel (doklad `ip`), se zneplatní a místo ní vznikne náhradní (nový kód a QR) pro nové příchozí;
   *    bez platného dokladu (upravený klient) se tak nahradí všechny platné pozvánky – odebraný se nevrátí žádnou z nich;
   *  - nová epocha: nové téma, klíč relace a (byl-li upravující nebo pozvánka k úpravám) i nový klíč zápisu. Zbývající
   *    účastníci dostanou klíče ZVLÁŠŤ zabalené na svůj klíč identity (ECDH) – zůstanou připojení bez nového odkazu; kdo
   *    přišel s nahrazenou pozvánkou, dostane i její nový kód (obnovení stránky ho použije). Odebraný nedostane nic.
   */
  async removePeer(id: string): Promise<{ ok: boolean; revoked: string[]; replaced: LiveInvite[] }> {
    if (!this.host || this.closed || id === this.me) return { ok: false, revoked: [], replaced: [] };
    return this.serial(async () => {
      const peer = this.peers().find((p) => p.id === id);
      const name = peer?.name ?? this.names.get(id) ?? "?";
      const role = peer?.role ?? this.lastRole.get(id) ?? "view";
      await this.post("rm", { id });
      this.removedIds.add(id);
      this.goneAt.set(id, this.now());
      this.helloPeers.delete(id);
      this.presencePeers.delete(id);
      this.ephs.delete(id);
      this.peersChanged();
      const proven = this.provenInv.get(id);
      const pinv = proven ? this.inviteList.find((i) => i.id === proven && !i.revoked) : undefined;
      // s kterou pozvánkou přišel, víme jen z platného dokladu; jinak mohl mít kteroukoli – nahradí se všechny platné
      const affected = pinv ? [pinv] : this.inviteList.filter((i) => !i.revoked && i.exp >= this.now());
      const moved: { from: LiveInvite; to: LiveInvite }[] = [];
      for (const old of affected) {
        const to = await this.makeInvite(old.role, old.label, { replaces: old.id, by: name, ...(old.lim ? { lim: old.lim } : {}) });
        old.revoked = this.now();
        old.why = "removed";
        old.by = name;
        old.next = to.id;
        moved.push({ from: old, to });
      }
      this.emit("invites", this.invites());
      await this.rekey(role === "edit" || affected.some((i) => i.role === "edit"), { moved });
      return { ok: true, revoked: affected.map((i) => i.id), replaced: moved.map((m) => ({ ...m.to })) };
    });
  }
  /** změny klíčů jedna po druhé (souběžné zneplatnění a odebrání by se jinak předběhly) */
  private serial<T>(f: () => Promise<T>): Promise<T> {
    const p = this.rekeyQ.then(f, f);
    this.rekeyQ = p.catch((bug0) => quiet(bug0, "session.serial", undefined));
    return p;
  }

  /* ───────── pozvánky (zakladatel) ───────── */
  invites(): LiveInvite[] {
    return this.inviteList.map((i) => ({ ...i }));
  }
  /** Nová pozvánka (k úpravám / jen k nahlížení), platná 10 dní. */
  async createInvite(role: InviteRole, label?: string, lim?: readonly Right[]): Promise<LiveInvite> {
    if (!this.host) throw new Error("live: pozvánky vydává zakladatel");
    const inv = await this.makeInvite(role, label, lim ? { lim: onlyRights(lim) } : {});
    this.emit("invites", this.invites());
    return { ...inv };
  }
  /** změní práva omezené pozvánky (SO28); účastník je převezme do minuty ze slotu. false = nejde (bez omezení, úložiště mlčí) */
  async setInviteRights(id: string, rights: readonly Right[]): Promise<boolean> {
    const inv = this.inviteList.find((i) => i.id === id);
    if (!this.host || !inv?.lim || inv.revoked || this.closed) return false;
    const old = inv.lim;
    inv.lim = onlyRights(rights);
    const ok = await this.saveEnv(inv);
    if (!ok) inv.lim = old;
    this.emit("invites", this.invites());
    return ok;
  }
  private async makeInvite(role: InviteRole, label?: string, extra: Pick<LiveInvite, "replaces" | "by" | "lim"> = {}): Promise<LiveInvite> {
    const t = this.now();
    // OPP-11: kód svázaný s klíčem zakladatele (sůl v obálce) – obálku za zakladatele nepodvrhne ani držitel téže pozvánky
    const cs = randomId(22);
    const inv: LiveInvite = { id: randomId(8), code: await liveCodeFor(this.sec.opRaw, cs), cs, role, created: t, exp: t + LIVE_INVITE_DAYS * DAY, ...(label ? { label } : {}), ...extra };
    // OPP-7: slot průběžného snímku obsadí zakladatel DŘÍV, než téma relace komukoli prozradí (první zápis určí token)
    await this.claimSlot(this.sec);
    this.inviteList.push(inv);
    await this.openLobby(inv);
    return inv;
  }
  private async openLobby(inv: LiveInvite) {
    const { lobby, kek } = await deriveInvite(inv.code);
    const room = await this.transport.join(`l-${lobby}`, this.me);
    const off = room.onMessage((m) => {
      if (m.k !== "hello" || typeof m.n !== "string" || m.n.length > 40) return;
      void this.answerLobby(inv.id, room, kek, m.n);
    });
    this.lobbies.set(inv.id, { room, kek, off, lobby });
    // obálka ve slotu dřív, než kód pozvánky odejde (slot l-<lobby> pak patří zakladateli)
    await withTimeout(this.saveEnv(inv), 3000);
  }
  private async answerLobby(invId: string, room: LiveRoom, kek: CryptoKey, nonce: string) {
    const inv = this.inviteList.find((i) => i.id === invId);
    if (!inv || this.closed) return;
    const env = await this.signEnv(this.envFor(inv, true));
    await room.send({ k: "env", n: nonce, d: await sealJson(kek, env, `env|${nonce}`) });
  }
  /** obálka podepsaná klíčem zakladatele (OPP-11) */
  private async signEnv(env: Env): Promise<Env> {
    if (!this.host) return env;
    return { ...env, g: await signBytes(this.host.os, utf8(envSigText(env))) };
  }
  private endedForAll = false;
  /** obálka pozvánky (živá odpověď v lobby; `live` = i kontrola plné relace) nebo důvod odmítnutí */
  private envFor(inv: LiveInvite, live: boolean): Env {
    const op = this.sec.opRaw;
    const cs = inv.cs;
    if (this.endedForAll) return { p: LIVE_PROTOCOL, x: "ended", op, cs };
    // L9: u pozvánky zneplatněné odebráním účastníka i klíče zbývajících zabalené na jejich klíč identity (kdo byl offline)
    if (inv.revoked) return { p: LIVE_PROTOCOL, x: inv.why === "expired" ? "expired" : "revoked", op, cs, ...(inv.mv ? { mv: inv.mv } : {}) };
    if (inv.exp < this.now()) return { p: LIVE_PROTOCOL, x: "expired", op, cs };
    if (live && this.peers().length >= LIVE_MAX_PEERS) return { p: LIVE_PROTOCOL, x: "full", op, cs };
    return {
      p: inv.lim ? LIVE_PROTOCOL_LIMITED : LIVE_PROTOCOL,
      ...(inv.lim ? { lim: inv.lim } : {}),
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
      cs,
    };
  }
  /**
   * Obálka pozvánky do slotu `l-<lobby>` (L10): pozdě příchozí se připojí i bez zakladatele. Zapisuje jen zakladatel
   * (token z jeho soukromého klíče); po zneplatnění / vypršení / konci relace je ve slotu jen důvod odmítnutí.
   */
  private async saveEnv(inv: LiveInvite): Promise<boolean> {
    const l = this.lobbies.get(inv.id);
    if (!this.store || !this.host || !l) return false;
    const topic = `l-${l.lobby}`;
    const days = Math.max(1, Math.min(LIVE_INVITE_DAYS, Math.ceil((inv.exp - this.now()) / DAY)));
    const data = utf8(await sealJson(l.kek, await this.signEnv(this.envFor(inv, false)), "env|store"));
    const ok = await this.store.put(topic, data, await slotToken(this.host.osRaw, topic), days);
    if (!ok) this.stats.storeFail++;
    return ok;
  }
  private saveEnvs(): Promise<boolean[]> {
    return Promise.all(this.inviteList.map((i) => this.saveEnv(i)));
  }

  /* ───────── průběžný snímek v úložišti (L10) ───────── */
  private snapTimer: ReturnType<typeof setTimeout> | null = null;
  private snapFirstAt = 0;
  /** poslední načtený snímek: od koho, jeho pořadí a kolik mých dávek obsahuje (`mine`) */
  private snapInfo: { from: string; n: number; mine?: number } | null = null;
  /** ukládám průběžný snímek já? zakladatel; bez něj připojený upravující s nejmenším id */
  private snapResponsible(): boolean {
    if (!this.store || !this.hasState) return false;
    return this.responder();
  }
  /** změna stavu: snímek po `snapMs` klidu, nejpozději `snapMaxMs` od první neuložené změny */
  private markSnap() {
    if (!this.snapResponsible()) return;
    const t = this.now();
    if (!this.snapFirstAt) this.snapFirstAt = t;
    if (this.snapTimer) clearTimeout(this.snapTimer);
    const wait = Math.max(0, Math.min(this.snapMs, this.snapFirstAt + this.snapMaxMs - t));
    this.snapTimer = setTimeout(() => {
      this.snapTimer = null;
      void this.saveSnapshot();
    }, wait);
  }
  /** čeká neuložená změna na průběžný snímek (a ukládám ho já)? – při skrytí / zavření karty se uloží hned */
  snapPending(): boolean {
    return !!this.snapTimer && this.snapResponsible();
  }
  /** sloty průběžného snímku, které už mají můj token (téma relace) */
  private claimed = new Set<string>();
  /** obsadí slot snímku tématu `sec` (zakladatel – před prozrazením tématu pozvánkou nebo novými klíči) */
  private async claimSlot(sec: Secrets): Promise<void> {
    if (!this.store || !this.host || this.claimed.has(sec.sid)) return;
    await withTimeout(this.saveSnapshot({ sec }), 3000);
  }
  /** Uloží průběžný šifrovaný snímek relace (snímek registrů + data importů, podepsané klíčem zápisu) do slotu `s-<sid>`. */
  async saveSnapshot(opts: { keepalive?: boolean; sec?: Secrets } = {}): Promise<boolean> {
    if (!this.store || !(opts.sec ?? this.sec)?.wsRaw || !this.hasState) return false;
    const sec = opts.sec ?? this.sec;
    if (sec === this.sec) {
      if (this.snapTimer) clearTimeout(this.snapTimer);
      this.snapTimer = null;
      this.snapFirstAt = 0;
    }
    const topic = `s-${sec.sid}`;
    const seen: Record<string, number> = {};
    for (const [p, r] of this.recvN) seen[p] = r.hi;
    const msgs: WireMsg[] = [];
    if (this.blobs)
      for (const ref of this.blobs.refsIn(this.rep.value())) {
        const bytes = this.blobs.get(ref);
        const m = bytes ? await this.encode("bl", { id: ref, d: b64u(bytes) }, sec) : null;
        if (m) msgs.push(m);
      }
    const sn = await this.encode("sn", { regs: this.rep.dump(), n: this.opsN, seen }, sec);
    if (!sn) return false;
    msgs.push(sn);
    const data = await pack(utf8(JSON.stringify({ v: 1, e: sec.e, m: msgs })));
    const ok = await this.store.put(topic, data, await slotToken(sec.wsRaw!, topic), LIVE_INVITE_DAYS, opts.keepalive ? { keepalive: true } : {});
    if (ok) {
      this.stats.stored++;
      this.claimed.add(sec.sid);
    } else this.stats.storeFail++;
    return ok;
  }
  /**
   * Načte průběžný snímek z úložiště (pozdě příchozí, když nikdo jiný není připojen; zakladatel po F5). Zprávy se ověří
   * jako živé (podpis klíčem zápisu, šifra relace, epocha) a sloučí se s replikou (registr s novějším razítkem vyhrává).
   */
  async loadStoredSnapshot(): Promise<{ ok: boolean; mine?: number; from?: string }> {
    if (!this.store || this.closed) return { ok: false };
    const raw = await this.store.get(`s-${this.sec.sid}`);
    if (!raw || this.closed) return { ok: false };
    let bundle: { v?: number; m?: WireMsg[] };
    try {
      bundle = JSON.parse(fromUtf8(await unpack(raw))) as { v?: number; m?: WireMsg[] };
    } catch {
      return { ok: false };
    }
    if (bundle?.v !== 1 || !Array.isArray(bundle.m)) return { ok: false };
    const before = this.stats.snapshots;
    this.snapInfo = null;
    for (const m of bundle.m) {
      if (!m || typeof m !== "object" || typeof m.f !== "string" || typeof m.s !== "number" || typeof m.k !== "string" || typeof m.x !== "string") continue;
      if (m.k !== "bl" && m.k !== "sn") continue;
      const p = this.inq.then(() => this.handle(m, false, undefined, true)).catch((e) => this.log(`stored: ${(e as Error).message}`));
      this.inq = p;
      await p;
    }
    if (this.stats.snapshots === before || !this.snapInfo) return { ok: false };
    this.stats.restored++;
    const info = this.snapInfo as { from: string; n: number; mine?: number };
    return { ok: true, mine: info.mine, from: info.from };
  }
  /** Zneplatní pozvánku: kdo s ní přišel, ztratí klíče (nová epocha), nově se s ní nikdo nepřipojí. */
  async revokeInvite(id: string, why: "revoked" | "expired" = "revoked"): Promise<boolean> {
    if (!this.host) return false;
    return this.serial(async () => {
      const inv = this.inviteList.find((i) => i.id === id);
      if (!inv || inv.revoked || this.closed) return false;
      inv.revoked = this.now();
      inv.why = why;
      this.emit("invites", this.invites());
      await this.rekey(inv.role === "edit");
      return true;
    });
  }
  /**
   * Nová epocha: nové téma a klíč relace (a nový klíč zápisu); klíče dostane každá platná pozvánka zvlášť (kek z jejího kódu).
   * `moved` (odebrání účastníka, L9): navíc každý zbývající účastník zvlášť – zabalené na jeho klíč identity (ECDH); kdo přišel
   * s nahrazenou pozvánkou, dostane i kód náhradní. Odebraní (`removedIds`) nedostanou nic.
   */
  private async rekey(newWrite: boolean, opts: { moved?: { from: LiveInvite; to: LiveInvite }[] } = {}) {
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
    let wrap: Moved | null = null;
    if (opts.moved) {
      wrap = await this.wrapFor(next, opts.moved);
      // obálka zneplatněné pozvánky ve slotu ponese klíče jejích zbývajících účastníků (kdo byl při změně offline – probeEpoch)
      for (const m of opts.moved) {
        const w: Record<string, string> = {};
        for (const [id, inv] of this.provenInv) if (inv === m.from.id && wrap.w[id]) w[id] = wrap.w[id];
        m.from.mv = { e: wrap.e, ek: wrap.ek, w };
      }
    }
    // OPP-7: slot snímku nového tématu je můj dřív, než se téma komukoli prozradí
    await this.claimSlot(next);
    const rk = await this.encode("rk", { e: next.e, keys, ...(wrap ? { ek: wrap.ek, w: wrap.w } : {}) }, old);
    const room = this.room;
    if (rk && room) {
      this.stats.sent++;
      const p = this.outq.then(() => room.send(rk));
      this.outq = p.catch((bug0) => quiet(bug0, "session.rekey", false));
      await this.outq;
      // OPP-4: kdo byl při změně klíčů offline, vrátí se do starého tématu – zakladatel tam ještě poslouchá a pošle mu je znovu
      this.keepOldRoom(room, old, rk);
    }
    await this.switchEpoch(next, !!(rk && room));
    // sloty: platné pozvánky dostanou obálku s novými klíči, zneplatněná důvod; snímek do nového tématu relace
    void this.saveEnvs();
    this.markSnap();
  }
  /**
   * L9: klíče nové epochy zabalené pro každého zbývajícího účastníka na jeho klíč identity (jednorázový pár ECDH na celou
   * změnu klíčů). Příjemci: přítomní a nedávno slyšení účastníci (do OLD_ROOM_MS, kdo neodešel), ne odebraní. Klíč zápisu
   * jen ověřeným upravujícím; kód náhradní pozvánky tomu, kdo doložil, že přišel s nahrazenou.
   */
  private async wrapFor(next: Secrets, moved: { from: LiveInvite; to: LiveInvite }[]): Promise<Moved> {
    const eph = await newDhPair();
    const to = new Map<string, LiveRole>();
    for (const p of this.peers()) if (!p.me) to.set(p.id, p.role);
    const t = this.now();
    for (const [id, role] of this.lastRole) {
      if (to.has(id) || t - (this.lastSeen.get(id) ?? -Infinity) > OLD_ROOM_MS) continue;
      const gone = this.goneAt.get(id);
      if (gone !== undefined && (this.lastSeen.get(id) ?? 0) <= gone) continue; // odešel („by“)
      to.set(id, role);
    }
    const w: Record<string, string> = {};
    for (const [id, role] of to) {
      const pub = this.idKeys.get(id)?.raw;
      if (!pub || this.removedIds.has(id) || role === "owner") continue;
      const pinv = this.provenInv.get(id);
      const m = pinv ? moved.find((x) => x.from.id === pinv) : undefined;
      // náhradní pozvánka k úpravám jen ověřenému upravujícímu (nahlížející by si jinak „povýšil“ odkaz)
      const inv = m && (m.to.role === "view" || role === "edit") ? m.to : undefined;
      const v: Wrapped = {
        sid: next.sid,
        e: next.e,
        k: next.kRaw,
        wp: next.wpRaw,
        ...(role === "edit" ? { ws: next.wsRaw } : {}),
        ...(inv ? { inv: { id: inv.id, code: inv.code, cs: inv.cs, role: inv.role, exp: inv.exp } } : {}),
      };
      w[id] = await sealFor(eph, pub, v, `${next.e}|${id}`);
    }
    return { e: next.e, ek: eph.pubRaw, w };
  }
  /** rozbalí klíče zabalené pro můj klíč identity (L9); null = nic pro mě */
  private async unwrapMine(e: number, ek: unknown, sealed: unknown): Promise<Wrapped | null> {
    if (typeof ek !== "string" || typeof sealed !== "string" || ek.length > 400) return null;
    try {
      this.dhKey ??= await identityDhPriv(this.idk.privRaw);
    } catch (bug0) {
      noteBug(bug0, "session.unwrapMine");
      return null;
    }
    const v = await openFrom<Wrapped>(this.dhKey, ek, sealed, `${e}|${this.me}`);
    return v && v.e === e && typeof v.sid === "string" && typeof v.k === "string" && typeof v.wp === "string" ? v : null;
  }
  private async secretsOf(v: { sid: string; e: number; k: string; wp: string; ws?: string }): Promise<Secrets> {
    return { sid: v.sid, e: v.e, k: await aesKey(unb64u(v.k)), kRaw: v.k, wp: await importPub(v.wp), wpRaw: v.wp, ...(v.ws ? { ws: await importPriv(v.ws), wsRaw: v.ws } : {}), op: this.sec.op, opRaw: this.sec.opRaw };
  }
  private async onRekey(b: Record<string, unknown>) {
    const e = Number(b.e);
    const keys = (b.keys ?? {}) as Record<string, string>;
    if (!this.myInvite || !(e > this.sec.e)) return;
    // L9: klíče zabalené přímo pro mě (odebrání jiného účastníka) – i když moje pozvánka byla nahrazena
    const mineW = await this.unwrapMine(e, b.ek, (b.w as Record<string, unknown> | undefined)?.[this.me]);
    let v: Wrapped | null = mineW;
    if (!v) {
      const mine = keys[this.myInvite.id];
      if (!mine) {
        this.finish(this.myInvite.exp < this.now() ? "expired" : "revoked");
        return;
      }
      v = await unsealJson<Wrapped>(this.myInvite.kek, mine, `rk|${e}|${this.myInvite.id}`);
      if (!v || v.e !== e) {
        this.finish("revoked");
        return;
      }
      delete v.inv;
    }
    const next = await this.secretsOf(v);
    // (souběh: „rk“ ze starého tématu i obálka ve slotu – do nové epochy jen jednou)
    if (this.closed || !(next.e > this.sec.e)) return;
    await this.switchEpoch(next);
    if (v.inv) await this.adoptInvite(v.inv);
    void this.post("nd", {});
  }
  /**
   * L9: pozvánka, se kterou jsem přišel, byla po odebrání účastníka nahrazena – převezmu náhradní (kód je svázaný s klíčem
   * zakladatele, ověří se). Ostatním ohlásím nový doklad pozvánky, aplikace si uloží nový odkaz (QR, obnovení po F5).
   */
  private async adoptInvite(inv: NonNullable<Wrapped["inv"]>) {
    if (typeof inv.code !== "string" || typeof inv.id !== "string" || (inv.role !== "edit" && inv.role !== "view") || typeof inv.exp !== "number") return;
    if (typeof inv.cs !== "string" || (await liveCodeFor(this.sec.opRaw, inv.cs)) !== inv.code) return;
    const { lobby, kek } = await deriveInvite(inv.code);
    if (this.closed) return;
    const ip = await invProof(kek, inv.id, this.me);
    if (this.closed) return;
    this.myInvite = { id: inv.id, code: inv.code, kek, exp: inv.exp, lobby };
    this.ipProof = ip;
    this.emit("myInvite", { id: inv.id, code: inv.code, role: inv.role, exp: inv.exp });
    await this.trackMe();
    void this.post("hi", this.info());
  }
  /** kód mé pozvánky (účastník; po nahrazení pozvánky nový) */
  get inviteCode(): string | null {
    return this.myInvite?.code ?? null;
  }
  private async switchEpoch(next: Secrets, keepOld = false) {
    const old = this.room;
    for (const off of this.roomOffs.splice(0)) off();
    this.sec = next;
    this.presencePeers.clear();
    this.helloPeers.clear();
    this.leftAt.clear();
    this.seen.clear();
    this.parts.clear();
    if (old && !keepOld) await old.leave();
    await this.enterRoom();
    this.peersChanged();
  }
  /** staré téma po změně klíčů (zakladatel): opozdilci s platnou pozvánkou dostanou zprávu „rk“ znovu */
  private oldRooms: { room: LiveRoom; until: number; off: () => void; sentAt: number }[] = [];
  private keepOldRoom(room: LiveRoom, old: Secrets, rk: WireMsg) {
    const entry: { room: LiveRoom; until: number; off: () => void; sentAt: number } = { room, until: this.now() + OLD_ROOM_MS, off: () => undefined, sentAt: 0 };
    entry.off = room.onMessage((m) => {
      // kdokoli se ve starém tématu ozve (návrat spojení: „nd“, udržovací zpráva) – nejvýš jednou za 1,5 s
      if (this.closed || m.e !== old.e || m.f === this.me || this.now() - entry.sentAt < 1500) return;
      entry.sentAt = this.now();
      void room.send(rk);
    });
    this.oldRooms.push(entry);
    this.pruneOldRooms();
  }
  private pruneOldRooms(all = false) {
    const t = this.now();
    this.oldRooms = this.oldRooms.filter((r) => {
      if (!all && r.until > t && this.oldRooms.length <= 4) return true;
      r.off();
      void r.room.leave();
      return false;
    });
  }
  /**
   * OPP-4: po návratu spojení (nebo když se dlouho nic neozvalo) ověří účastník obálku své pozvánky ve slotu – změnila-li se
   * mezitím epocha (zakladatel zneplatnil jinou pozvánku), přejde do nové; zneplatněná / ukončená pozvánka relaci ukončí.
   * Obálka musí být podepsaná týmž zakladatelem.
   */
  private probeAt = 0;
  /** obálka mojí pozvánky ze slotu podepsaná týmž zakladatelem; null = úložiště neodpovědělo nebo nesedí */
  private async readMyEnv(): Promise<Env | null> {
    const inv = this.myInvite;
    if (!this.store || !inv) return null;
    let env: Env | null = null;
    try {
      const raw = await this.store.get(`l-${inv.lobby}`);
      env = raw ? await unsealJson<Env>(inv.kek, fromUtf8(raw), "env|store") : null;
      env = env ? await checkEnv(env, inv.code) : null;
    } catch {
      env = null;
    }
    return !env || this.closed || env.op !== this.sec.opRaw || this.myInvite !== inv ? null : env;
  }
  async probeEpoch(): Promise<boolean> {
    const inv = this.myInvite;
    if (!this.store || !inv || this.closed || this.isOwner) return false;
    this.probeAt = this.now();
    // mezitím jsem převzal náhradní pozvánku (zpráva „rk“ předběhla dotaz) – tato obálka už nerozhoduje
    const env = await this.readMyEnv();
    if (!env) return false;
    if ("x" in env && env.x === "revoked" && env.mv?.w?.[this.me]) {
      // L9: pozvánka zneplatněná odebráním jiného účastníka – nové klíče (a náhradní pozvánka) zabalené pro mě
      if (!(env.mv.e > this.sec.e)) return false;
      const v = await this.unwrapMine(env.mv.e, env.mv.ek, env.mv.w[this.me]);
      const next = v ? await this.secretsOf(v) : null;
      if (v && next) {
        if (this.closed || !(next.e > this.sec.e)) return false; // souběh se zprávou „rk“ – už jsem v nové epoše
        await this.switchEpoch(next);
        if (v.inv) await this.adoptInvite(v.inv);
        void this.post("nd", {});
        // mezitím mohla přijít další změna klíčů – ověřit i obálku náhradní pozvánky
        if (v.inv && this.myInvite?.id === v.inv.id) void this.probeEpoch();
        return true;
      }
    }
    if ("x" in env) {
      if (env.x === "ended") this.finish("ended");
      else if (env.x === "revoked" || env.x === "expired") this.finish(env.x);
      return true;
    }
    if (!(env.e > this.sec.e) || env.inv !== inv.id) return false;
    await this.switchEpoch(await secretsFrom(env));
    void this.post("nd", {});
    return true;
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
    if (this.store) {
      // sloty: pozvánky říkají „ukončeno“, snímek relace se smaže (nic po relaci nezůstane na serveru)
      this.endedForAll = true;
      const topic = `s-${this.sec.sid}`;
      const tok = this.sec.wsRaw ? await slotToken(this.sec.wsRaw, topic) : null;
      await withTimeout(Promise.all([this.saveEnvs(), tok ? this.store.del(topic, tok) : Promise.resolve(false)]), 4000);
    }
    this.finish("ended");
  }
  /** Odejde z relace (účastník) – ostatní pokračují. Ukládá-li snímek, uloží ho ještě před odchodem. */
  async leave(): Promise<void> {
    if (this.closed) return;
    await this.flush();
    if (this.snapResponsible()) await withTimeout(this.saveSnapshot(), 4000);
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
    this.pruneOldRooms(true);
    void this.room?.leave();
    this.room = null;
    for (const t of [this.keepTimer, this.expTimer]) if (t) clearInterval(t);
    if (this.ephTimer) clearTimeout(this.ephTimer);
    if (this.flushTimer) clearTimeout(this.flushTimer);
    if (this.snapTimer) clearTimeout(this.snapTimer);
    this.snapTimer = null;
    this.keepTimer = this.expTimer = null;
    this.emit("ended", why);
  }
  get ended() {
    return this.closed;
  }

  /* ───────── testy: podvržená zpráva ───────── */
  /** @internal pošle zprávu bez oprávnění (test L9: nahlížející podvrhne zápis vlastním klíčem) */
  async forgeForTest(k: "op" | "sn" | "en" | "rm", body: unknown, fakeKey?: CryptoKey): Promise<void> {
    const s = ++this.seq;
    const e = this.sec.e;
    const aad = `${PFX}|${e}|${this.me}|${s}|${k}`;
    const ct = await seal(this.sec.k, await pack(utf8(JSON.stringify(body))), aad);
    const pair = fakeKey ? null : await newSignPair();
    const g = await signBytes(fakeKey ?? pair!.priv, concatBytes(utf8(aad), ct));
    // vlastním klíčem účastníka podepsaná (odesílatel je pravý) – zamítnout ji má chybějící oprávnění k zápisu
    const h = await signBytes(this.idk.priv, concatBytes(utf8(aad), ct));
    await this.room?.send({ v: 1, e, f: this.me, s, k, x: b64u(ct), g, i: this.idk.pubRaw, h });
  }
}

/** jen známá práva, která má smysl v živé relaci měnit */
const onlyRights = (r: readonly Right[]): Right[] => LIVE_RIGHTS.filter((x) => r.includes(x));

/** L9: doklad pozvánky – {id, inv} zašifrované klíčem obálky pozvánky (umí jen ten, kdo zná její kód) */
async function invProof(kek: CryptoKey, inv: string, me: string): Promise<string> {
  return sealJson(kek, { id: me, inv }, `ip|${inv}|${me}`);
}
/** podepisovaný text obálky (bez podpisu; pořadí klíčů jak je obálka sestavená – JSON.parse ho zachová) */
function envSigText(env: Env): string {
  const rest: Record<string, unknown> = { ...env };
  delete rest.g;
  return `${PFX}|env|${JSON.stringify(rest)}`;
}
/**
 * Obálka s platným podpisem klíče zakladatele, který v ní je, a s kódem pozvánky odvozeným z téhož klíče a soli obálky
 * (OPP-11 – jinak ji poslal někdo jiný se stejným kódem). Jiný protokol projde – připojení pak skončí „verze“.
 */
async function checkEnv(v: Env, code: string): Promise<Env | null> {
  if (!v || typeof v !== "object") return null;
  if (v.p !== LIVE_PROTOCOL && v.p !== LIVE_PROTOCOL_LIMITED) return v;
  if (typeof v.g !== "string" || typeof v.op !== "string" || typeof v.cs !== "string") return null;
  try {
    if ((await liveCodeFor(v.op, v.cs)) !== code) return null;
    return (await verifyBytes(await importPub(v.op), v.g, utf8(envSigText(v)))) ? v : null;
  } catch (bug0) {
    noteBug(bug0, "session.checkEnv");
    return null;
  }
}
/** podepisovaná data části velké zprávy: AAD, pořadí a počet částí, text části */
function partData(aad: string, i: number, n: number, part: string): Uint8Array {
  return utf8(`${aad}|${i}/${n}|${part}`);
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
const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T | null> => Promise.race([p, sleep(ms).then(() => null)]);
/** token slotu: otisk tajného klíče a tématu (zakladatel – obálky, upravující – snímek); server zná jen otisk tokenu */
export async function slotToken(secretRaw: string, topic: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(`mncad-live-slot|${secretRaw}|${topic}`) as BufferSource));
  return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function colorFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % PALETTE_SIZE;
}
