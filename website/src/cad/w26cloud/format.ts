/**
 * Sada pro cloud (vlna 26, C1): odlehčená sestava zašifrovaná v prohlížeči.
 *
 *  soubor 0    = zašifrovaný popis: otisky dílů, kde který díl leží a strom sestavy BEZ názvů a čísel výkresů;
 *  soubor 1…n  = zašifrovaný proud bloků MNL2 (w26vykon/lite.ts) po ≤ 8 MB – velký díl smí pokračovat v dalším souboru.
 *
 * Klíč (32 náhodných bajtů, pro každou sadu jiný) server nikdy nedostane. Odvozují se z něj dva: šifrovací (AES-256-GCM) a
 * čtecí token, jehož otisk server zná. Pořadí a počet souborů jsou v ověřené hlavičce – prohozený, zkrácený nebo změněný
 * soubor nejde rozšifrovat. Otisky dílů jsou jen uvnitř šifry, server podle nich nic nepozná.
 */
import { b64u, seal, unseal } from "../live/crypto";
import { sourceKey } from "../assembly";
import { springEffective } from "../asm-spring-geom";
import { BLOB_PREFIX } from "../blobs";
import { tr } from "../i18n";
import { uid, type AsmComponent, type BuildResult, type CadDoc, type Placement } from "../types";
import { deflate, inflate } from "../w26vykon/lite-codec";
import { packPart, unpackPart } from "../w26vykon/lite";
import { noteBug } from "../w28hlaseni/quiet";

export const CLOUD_V = 1;
/** iv (12) + ověření (16) */
const SEAL = 28;
export const FILE_MAX = 8 * 1048576;

const te = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b as ArrayBuffer), (x) => x.toString(16).padStart(2, "0")).join("");
export const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", te.encode(s) as BufferSource));
export const randomToken = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));

async function derive(key: Uint8Array, label: string): Promise<Uint8Array> {
  const hk = await crypto.subtle.importKey("raw", key as BufferSource, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0) as BufferSource, info: te.encode(`mncad-cloud-v${CLOUD_V} ${label}`) as BufferSource }, hk, 256));
}
const dataKey = async (key: Uint8Array) => crypto.subtle.importKey("raw", (await derive(key, "data")) as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
export const readToken = async (key: Uint8Array) => b64u(await derive(key, "read"));

/** uzel stromu bez názvů: `p` = číslo dílu, `c` = podsestava */
type Node = { x: [number, number, number, number, number, number]; p?: number; c?: Node[]; k?: string; h?: 1 };
export type Manifest = {
  v: number;
  /** verze programu, která sítě spočítala */
  app: string;
  /** otisk celé sestavy (všech jejích dílů) */
  find: string;
  files: number;
  /** díly: otisk obsahu, začátek a délka v proudu bloků */
  parts: [string, number, number][];
  tree: Node[];
  /** díly bez sítě (nešly načíst) – v náhledu z odkazu chybí */
  miss?: number;
};
export type CloudPart = { key: string; sha: string; result: BuildResult };

/** otisk sestavy = otisk otisků jejích různých dílů; totožná sestava ho má stejný bez ohledu na pořadí a názvy */
export const asmFind = (shas: Iterable<string>) => sha256(`mncad-asm|${[...new Set(shas)].sort().join("|")}`);

function treeOf(comps: readonly AsmComponent[], index: Map<string, number>, depth = 0): Node[] {
  const out: Node[] = [];
  for (const c0 of depth > 20 ? [] : comps) {
    const c = springEffective(c0);
    const { position: p, rotation: r } = c.placement;
    const n: Node = { x: [p[0], p[1], p[2], r[0], r[1], r[2]], ...(c.color ? { k: c.color } : {}), ...(c.hidden ? { h: 1 as const } : {}) };
    const own = c.source.kind === "part" ? c.source.doc.color : undefined;
    if (own && !c.color) n.k = own;
    if (c.source.kind === "asm") n.c = treeOf(c.source.doc.components ?? [], index, depth + 1);
    else {
      const i = index.get(sourceKey(c.source));
      if (i === undefined) continue;
      n.p = i;
    }
    out.push(n);
  }
  return out;
}

/** jen to, co je potřeba k zobrazení, výběru a mírám – texty stavu a názvy těles ne */
function strip(r: BuildResult): BuildResult {
  const bodies = r.bodies?.map((b, i) => ({ ...b, name: String(i + 1) }));
  return { ...(bodies ? { bodies } : {}), status: r.status.map((s) => ({ id: s.id, ok: true })), mesh: r.mesh, metrics: r.metrics, ...(r.vertices ? { vertices: r.vertices } : {}), ms: 0 };
}

export type SealOptions = { each?: (n: number) => void | Promise<void>; fileMax?: number; /** otisky dílů, které síť nemají */ missing?: string[] };
/** Zašifruje sestavu. `each` = kolik dílů už je hotových (a místo pro přestávku, aby se nezasekla stránka). */
export async function sealSet(doc: CadDoc, parts: CloudPart[], key: Uint8Array, app: string, o: SealOptions = {}): Promise<Uint8Array[]> {
  const max = (o.fileMax ?? FILE_MAX) - SEAL;
  const index = new Map(parts.map((p, i) => [p.key, i]));
  const at: Manifest["parts"] = [];
  const plain: Uint8Array[] = [];
  let cur: Uint8Array[] = [];
  let used = 0;
  let pos = 0;
  const flush = () => {
    if (!used) return;
    const b = new Uint8Array(used);
    let q = 0;
    for (const x of cur) {
      b.set(x, q);
      q += x.length;
    }
    plain.push(b);
    cur = [];
    used = 0;
  };
  for (const [i, p] of parts.entries()) {
    const b = await packPart(strip(p.result), { part: "", quality: "light", kernel: app });
    at.push([p.sha, pos, b.length]);
    pos += b.length;
    for (let s = 0; s < b.length; ) {
      const n = Math.min(b.length - s, max - used);
      cur.push(b.subarray(s, s + n));
      used += n;
      s += n;
      if (used === max) flush();
    }
    if (i % 16 === 15) await o.each?.(i + 1);
  }
  flush();
  const n = plain.length + 1;
  const miss = o.missing ?? [];
  const m: Manifest = { v: CLOUD_V, app, find: await asmFind([...parts.map((p) => p.sha), ...miss]), files: plain.length, parts: at, tree: treeOf(doc.components ?? [], index), ...(miss.length ? { miss: miss.length } : {}) };
  const k = await dataKey(key);
  const aad = (i: number) => `mncad-cloud|${CLOUD_V}|${i}|${n}`;
  const out = [await seal(k, await deflate(te.encode(JSON.stringify(m))), aad(0))];
  for (const [i, b] of plain.entries()) out.push(await seal(k, b, aad(i + 1)));
  return out;
}

/** data nejdou rozšifrovat nebo nejsou úplná (jiný klíč, poškozený přenos, jiná verze zápisu) */
export class CloudDamaged extends Error {}

/** Rozšifruje popis sady; `n` = počet souborů, které server k sadě má. */
export async function openManifest(key: Uint8Array, first: Uint8Array, n: number): Promise<Manifest> {
  const b = await unseal(await dataKey(key), first, `mncad-cloud|${CLOUD_V}|0|${n}`);
  let m: Manifest | null = null;
  try {
    m = b ? (JSON.parse(new TextDecoder().decode(await inflate(b))) as Manifest) : null;
  } catch (bug0) {
    noteBug(bug0, "format.openManifest");
    /* není to náš popis */
  }
  if (!m || m.v !== CLOUD_V || m.files !== n - 1 || !Array.isArray(m.parts) || !Array.isArray(m.tree)) throw new CloudDamaged();
  return m;
}

/** Skládá díly z postupně docházejících souborů (v pořadí 1…n) a předává je po dávkách. */
export async function* openParts(key: Uint8Array, m: Manifest, file: (i: number) => Promise<Uint8Array>): AsyncGenerator<{ i: number; result: BuildResult }[]> {
  const k = await dataKey(key);
  let rest = new Uint8Array(0);
  let base = 0;
  let next = 0;
  for (let i = 1; i <= m.files; i++) {
    const b = await unseal(k, await file(i), `mncad-cloud|${CLOUD_V}|${i}|${m.files + 1}`);
    if (!b) throw new CloudDamaged();
    const all = new Uint8Array(rest.length + b.length);
    all.set(rest);
    all.set(b, rest.length);
    let end = base;
    while (next < m.parts.length && m.parts[next][1] + m.parts[next][2] <= base + all.length) {
      const got: { i: number; result: BuildResult }[] = [];
      for (; got.length < 32 && next < m.parts.length; next++) {
        const [, o, len] = m.parts[next];
        if (o !== end || o + len > base + all.length) break;
        const u = await unpackPart(all.subarray(o - base, o - base + len));
        if (!u || u.level !== "full") throw new CloudDamaged();
        got.push({ i: next, result: u.result });
        end = o + len;
      }
      if (!got.length) throw new CloudDamaged();
      yield got;
    }
    rest = all.slice(end - base);
    base = end;
  }
  if (next !== m.parts.length || rest.length) throw new CloudDamaged();
}

/** Dokument k zobrazení z odkazu: strom s obecnými názvy; díly nemají přesná data, jen síť (`viewRef`). */
export const viewRef = (sha: string) => `${BLOB_PREFIX}cloud${sha.slice(0, 40)}`;
export const isViewDoc = (doc: CadDoc): boolean => {
  const any = (l: readonly AsmComponent[], d: number): boolean => l.some((c) => (c.source.kind === "file" ? c.source.data.startsWith(`${BLOB_PREFIX}cloud`) : c.source.kind === "asm" && d < 20 && any(c.source.doc.components ?? [], d + 1)));
  return doc.kind === "assembly" && any(doc.components ?? [], 0);
};
export function viewDoc(m: Manifest): CadDoc {
  let sub = 0;
  const place = (x: Node["x"]): Placement => ({ position: [x[0], x[1], x[2]], rotation: [x[3], x[4], x[5]] });
  const walk = (l: Node[], depth: number): AsmComponent[] =>
    l.flatMap((n): AsmComponent[] => {
      const base = { id: uid(), placement: place(n.x), ...(n.k ? { color: n.k } : {}), ...(n.h ? { hidden: true } : {}) };
      if (n.c && depth < 20) {
        const name = tr("Podsestava {0}", ++sub);
        return [{ ...base, name, source: { kind: "asm", doc: asm(name, walk(n.c, depth + 1)) } }];
      }
      const p = m.parts[n.p ?? -1];
      if (!p) return [];
      const name = tr("Díl {0}", n.p! + 1);
      return [{ ...base, name, source: { kind: "file", fileName: `${name}.step`, format: "step", data: viewRef(p[0]) } }];
    });
  const asm = (name: string, components: AsmComponent[]): CadDoc => ({ app: "mnastrojarna-cad", version: 2, name, material: "ocel", kind: "assembly", features: [], components });
  return asm(tr("Sestava z cloudu"), walk(m.tree, 0));
}
