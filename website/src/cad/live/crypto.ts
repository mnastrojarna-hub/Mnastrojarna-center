/**
 * Šifrování a podpisy živé relace (vlna 24, kolo 5 – K13, L1 + L9).
 *
 * Pozvánka = desetimístný KÓD (base58 jako u `/s#KÓD`) v odkazu `/l#KÓD`. Z kódu se JEDNÍM pomalým výpočtem odvodí:
 *   prk   = PBKDF2-HMAC-SHA-256(kód, "mncad-live-v1", 1 200 000 iterací, 32 B)   (stejná cena jako u krátkého odkazu)
 *   lobby = 16 znaků base58 z HKDF(prk, "mncad-live-v1 lobby")  – kanál, kde se o pozvánku žádá
 *   kek   = AES-256-GCM z HKDF(prk, "mncad-live-v1 key")       – klíč obálky pozvánky
 * Obálka (posílá ji zakladatel do kanálu lobby, šifrovaná kek) nese tajemství relace: téma kanálu relace (náhodné), klíč
 * relace (AES-256-GCM), veřejný klíč zápisu a – JEN u pozvánky k úpravám – soukromý klíč zápisu (ECDSA P-256). Kdo má jen
 * odkaz k nahlížení, zprávy čte, ale zápis (změnu dokumentu) podepsat neumí; podvržený zápis ostatní zahodí.
 * Řídicí zprávy (nové klíče po zneplatnění pozvánky, konec relace) podepisuje klíč zakladatele.
 * Služba Supabase vidí jen názvy kanálů a šifrované zprávy; obsah ani jména účastníků ne.
 */
import { SHARE_CODE_ALPHABET, SHARE_CODE_LEN } from "../share-code";
import { noteBug, quiet } from "../w28hlaseni/quiet";

const enc = new TextEncoder();
const dec = new TextDecoder();

export const LIVE_KDF_SALT = "mncad-live-v1";
/** iterace PBKDF2 kódu pozvánky (jako u krátkého odkazu – zkoušení kódů proti názvu lobby je stejně drahé) */
export const LIVE_KDF_ITERATIONS = 1_200_000;
let kdfIterations = LIVE_KDF_ITERATIONS;
/** testy: rychlejší odvození (výsledky se pak s ostrými kódy neshodují) */
export const setLiveKdfIterations = (n: number | null) => void (kdfIterations = n ?? LIVE_KDF_ITERATIONS);

/* ───────── base64url ───────── */
export function b64u(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unb64u(s: string): Uint8Array {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(t + "=".repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
}
export const utf8 = (s: string) => enc.encode(s);
export const fromUtf8 = (b: Uint8Array) => dec.decode(b);
export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** base58 z náhodných bajtů (n znaků, rovnoměrně – zamítací výběr) */
export function randomB58(n: number): string {
  let out = "";
  const buf = new Uint8Array(Math.max(16, n * 2));
  while (out.length < n) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && out.length < n; i++) if (buf[i] < 232) out += SHARE_CODE_ALPHABET[buf[i] % 58];
  }
  return out;
}
/** kód pozvánky: 10 znaků base58 (≈ 58,6 bitu) – stejný tvar jako krátký sdílený odkaz */
export const randomLiveCode = () => randomB58(SHARE_CODE_LEN);
export const randomId = (n = 12) => randomB58(n);
export const randomKey = () => crypto.getRandomValues(new Uint8Array(32));

function b58(bytes: Uint8Array, len: number): string {
  const n = Array.from(bytes);
  let s = "";
  for (let d = 0; d < len; d++) {
    let rem = 0;
    for (let i = 0; i < n.length; i++) {
      const v = rem * 256 + n[i];
      n[i] = Math.floor(v / 58);
      rem = v % 58;
    }
    s = SHARE_CODE_ALPHABET[rem] + s;
  }
  return s;
}

/* ───────── odvození z kódu pozvánky ───────── */
export type InviteKeys = { lobby: string; kek: CryptoKey };
const kdfCache = new Map<string, Promise<InviteKeys>>();
export async function deriveInvite(code: string): Promise<InviteKeys> {
  const ck = `${kdfIterations}:${code}`;
  let p = kdfCache.get(ck);
  if (!p) {
    p = (async () => {
      const base = await crypto.subtle.importKey("raw", enc.encode(code) as BufferSource, "PBKDF2", false, ["deriveBits"]);
      const prk = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(LIVE_KDF_SALT) as BufferSource, iterations: kdfIterations, hash: "SHA-256" }, base, 256));
      const hk = await crypto.subtle.importKey("raw", prk as BufferSource, "HKDF", false, ["deriveBits"]);
      const ex = async (label: string, bytes: number) =>
        new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0) as BufferSource, info: enc.encode(`${LIVE_KDF_SALT} ${label}`) as BufferSource }, hk, bytes * 8));
      const lobby = b58(await ex("lobby", 16), 16);
      const kek = await aesKey(await ex("key", 32));
      return { lobby, kek };
    })();
    kdfCache.set(ck, p);
    p.catch(() => kdfCache.delete(ck));
    while (kdfCache.size > 32) kdfCache.delete(kdfCache.keys().next().value as string);
  }
  return p;
}

/* ───────── AES-GCM ───────── */
export const aesKey = (raw: Uint8Array): Promise<CryptoKey> => crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
/** iv (12 B) ‖ šifrový text; `aad` = ověřená nešifrovaná hlavička */
export async function seal(key: CryptoKey, plain: Uint8Array, aad: string): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource, additionalData: enc.encode(aad) as BufferSource }, key, plain as BufferSource));
  return concatBytes(iv, ct);
}
/** null = nejde dešifrovat (jiný klíč, změněná data nebo hlavička) */
export async function unseal(key: CryptoKey, data: Uint8Array, aad: string): Promise<Uint8Array | null> {
  if (data.length < 28) return null;
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: data.subarray(0, 12) as BufferSource, additionalData: enc.encode(aad) as BufferSource }, key, data.subarray(12) as BufferSource));
  } catch (bug0) {
    noteBug(bug0, "crypto.unseal");
    return null;
  }
}
export const sealJson = async (key: CryptoKey, v: unknown, aad: string) => b64u(await seal(key, enc.encode(JSON.stringify(v)), aad));
export async function unsealJson<T>(key: CryptoKey, s: string, aad: string): Promise<T | null> {
  let bytes: Uint8Array;
  try {
    bytes = unb64u(s);
  } catch (bug0) {
    noteBug(bug0, "crypto.unsealJson");
    return null;
  }
  const p = await unseal(key, bytes, aad);
  if (!p) return null;
  try {
    return JSON.parse(dec.decode(p)) as T;
  } catch (bug0) {
    noteBug(bug0, "crypto.unsealJson.2");
    return null;
  }
}

/* ───────── komprese (velké snímky dokumentu) ───────── */
const hasCompression = () => typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";
async function pipeBytes(bytes: Uint8Array, stream: { readable: ReadableStream; writable: WritableStream }): Promise<Uint8Array> {
  const w = stream.writable.getWriter();
  w.write(bytes).catch((bug0) => quiet(bug0, "crypto.pipeBytes", undefined));
  w.close().catch((bug0) => quiet(bug0, "crypto.pipeBytes.2", undefined));
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}
/** 1. bajt: 0 = bez komprese, 1 = deflate-raw */
export async function pack(bytes: Uint8Array): Promise<Uint8Array> {
  if (bytes.length > 2048 && hasCompression()) {
    try {
      const z = await pipeBytes(bytes, new CompressionStream("deflate-raw"));
      if (z.length < bytes.length) return concatBytes(new Uint8Array([1]), z);
    } catch (bug0) {
      noteBug(bug0, "crypto.pack");
      /* bez komprese */
    }
  }
  return concatBytes(new Uint8Array([0]), bytes);
}
export async function unpack(bytes: Uint8Array): Promise<Uint8Array> {
  if (bytes[0] === 1) return pipeBytes(bytes.subarray(1), new DecompressionStream("deflate-raw"));
  return bytes.subarray(1);
}

/* ───────── podpisy (ECDSA P-256 / SHA-256) ───────── */
const EC = { name: "ECDSA", namedCurve: "P-256" } as const;
const SIG = { name: "ECDSA", hash: "SHA-256" } as const;
export type SignPair = { priv: CryptoKey; pub: CryptoKey; pubRaw: string; privRaw: string };
export async function newSignPair(): Promise<SignPair> {
  const kp = (await crypto.subtle.generateKey(EC, true, ["sign", "verify"])) as CryptoKeyPair;
  const pubRaw = b64u(new Uint8Array(await crypto.subtle.exportKey("spki", kp.publicKey)));
  const privRaw = b64u(new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey)));
  return { priv: kp.privateKey, pub: kp.publicKey, pubRaw, privRaw };
}
export const importPub = (raw: string) => crypto.subtle.importKey("spki", unb64u(raw) as BufferSource, EC, true, ["verify"]);
export const importPriv = (raw: string) => crypto.subtle.importKey("pkcs8", unb64u(raw) as BufferSource, EC, true, ["sign"]);
export async function signBytes(priv: CryptoKey, data: Uint8Array): Promise<string> {
  return b64u(new Uint8Array(await crypto.subtle.sign(SIG, priv, data as BufferSource)));
}
export async function verifyBytes(pub: CryptoKey, sig: string, data: Uint8Array): Promise<boolean> {
  try {
    return await crypto.subtle.verify(SIG, pub, unb64u(sig) as BufferSource, data as BufferSource);
  } catch (bug0) {
    noteBug(bug0, "crypto.verifyBytes");
    return false;
  }
}
/**
 * Id účastníka odvozené z jeho veřejného klíče (OPP-6, OPP-10): kdo zprávu podepíše svým klíčem, je tím id – za cizí id
 * podepsat neumí (druhý vzor otisku SHA-256 na 16 znaků base58 ≈ 94 bitů). Stejná abeceda jako `randomId`.
 */
export async function idFromKey(pubRaw: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(`mncad-live-id|${pubRaw}`) as BufferSource));
  return b58(h, 16);
}
/* ───────── zabalení klíčů pro jednoho účastníka (L9 – ECDH na jeho klíč identity) ───────── */
/**
 * Odebrání jednoho z více lidí na téže pozvánce (L9): nové klíče epochy dostane každý zbývající účastník ZVLÁŠŤ, zabalené na
 * svůj klíč identity (P-256 – týž pár, jehož otiskem je jeho id, tedy klíč, kterým podepisuje své zprávy). Zakladatel pro
 * každou změnu klíčů vytvoří jednorázový pár ECDH; klíč obalu = HKDF(ECDH(jednorázový, identita příjemce), „…|epocha|id“).
 * Kód pozvánky (nositelský – zná ho i odebraný) se k těmto klíčům nedostane; odebraný nemá soukromý klíč nikoho jiného.
 * Veřejný klíč identity je ověřitelný bez podpisu: id účastníka je jeho otiskem (idFromKey).
 */
const DH = { name: "ECDH", namedCurve: "P-256" } as const;
export type DhPair = { priv: CryptoKey; pubRaw: string };
export async function newDhPair(): Promise<DhPair> {
  const kp = (await crypto.subtle.generateKey(DH, true, ["deriveBits"])) as CryptoKeyPair;
  return { priv: kp.privateKey, pubRaw: b64u(new Uint8Array(await crypto.subtle.exportKey("spki", kp.publicKey))) };
}
/** soukromý klíč identity (pkcs8 z newSignPair) pro ECDH – týž klíč, jen jiné použití */
export const identityDhPriv = (privRaw: string) => crypto.subtle.importKey("pkcs8", unb64u(privRaw) as BufferSource, DH, false, ["deriveBits"]);
const dhPub = (pubRaw: string) => crypto.subtle.importKey("spki", unb64u(pubRaw) as BufferSource, DH, true, []);
async function wrapKey(priv: CryptoKey, pubRaw: string, info: string): Promise<CryptoKey> {
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await dhPub(pubRaw) } as EcdhKeyDeriveParams, priv, 256));
  const hk = await crypto.subtle.importKey("raw", shared as BufferSource, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0) as BufferSource, info: enc.encode(`${LIVE_KDF_SALT} wrap|${info}`) as BufferSource }, hk, 256);
  return aesKey(new Uint8Array(bits));
}
/** zabalí `v` pro účastníka s veřejným klíčem identity `toPubRaw` (jednorázový pár `eph`); `info` = epocha|id příjemce */
export async function sealFor(eph: DhPair, toPubRaw: string, v: unknown, info: string): Promise<string> {
  return sealJson(await wrapKey(eph.priv, toPubRaw, info), v, `wrap|${info}`);
}
/** rozbalí zprávu zabalenou pro můj klíč identity; null = není pro mě (jiný příjemce, změněná data) */
export async function openFrom<T>(myPriv: CryptoKey, ephPubRaw: string, sealed: string, info: string): Promise<T | null> {
  try {
    return await unsealJson<T>(await wrapKey(myPriv, ephPubRaw, info), sealed, `wrap|${info}`);
  } catch (bug0) {
    noteBug(bug0, "crypto.openFrom");
    return null;
  }
}

/**
 * Kód pozvánky svázaný s klíčem zakladatele (OPP-11): `b58(SHA-256(op | sůl))` na délku kódu. Obálka pozvánky nese `op` a sůl;
 * příchozí z nich kód spočítá – sedí-li a obálka je podepsaná klíčem `op`, je od zakladatele (držitel téhož kódu ji podvrhnout
 * nemůže: musel by najít jiný klíč se stejným kódem). Sůl zná jen ten, kdo má obálku této pozvánky.
 */
export async function liveCodeFor(opRaw: string, salt: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(`mncad-live-code|${opRaw}|${salt}`) as BufferSource));
  return b58(h, SHARE_CODE_LEN);
}
