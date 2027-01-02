/**
 * VE28-02: dokument velké sestavy pro výkres se do vlákna jádra posílá po kouscích. Kopie 30 000 součástí jednou zprávou držela okno
 * stovky milisekund, a to u každého listu znovu. Součásti jdou po tisících mezi snímky, jádro si poslední sestavu nechá a další list
 * téže sestavy pošle jen číslo. Zdroj dílu (`source`) je ve všech součástech tentýž objekt a jádro podle něj poznává stejné díly,
 * proto jde jednou a součásti na něj odkazují pořadím.
 */
import type { KernelInstance } from "../kernel-client";
import type { KernelEnvelope } from "../kernel-protocol";
import type { AsmComponent, ComponentSource } from "../types";
import { quiet } from "../w28hlaseni/quiet";
import { breathe } from "./breathe";

const CHUNK = 1000;
type Lean = Omit<AsmComponent, "source"> & { src: number };
export type DocPart = { pack: number; at: number; comps: Lean[]; sources: ComponentSource[] };

type Pause = () => Promise<void> | void;
/** otisk kousku: celý obsah včetně zdrojů (engine posouvá součásti i uvnitř podsestav na místě, totožnost pole proto nestačí) */
function keyOf(part: readonly AsmComponent[]): string {
  const s = JSON.stringify(part);
  let [a, b] = [0x811c9dc5, 0x41c6ce57];
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5f356495);
  }
  return `${s.length}.${a >>> 0}.${b >>> 0}`;
}
/** otisk součástí po kouscích mezi snímky */
export async function partKeys(comps: readonly AsmComponent[], pause: Pause): Promise<string> {
  const keys: string[] = [];
  for (let at = 0; at < comps.length; at += CHUNK) {
    await pause();
    keys.push(keyOf(comps.slice(at, at + CHUNK)));
  }
  return keys.join();
}

/** pošle součásti jako balík `pack` a vrátí otisk toho, co odešlo; null = příjemce mezitím skončil */
export async function sendParts(comps: readonly AsmComponent[], pack: number, post: (p: DocPart) => void, pause: Pause, alive: () => boolean): Promise<string | null> {
  const index = new Map<ComponentSource, number>();
  const keys: string[] = [];
  for (let at = 0; at < comps.length; at += CHUNK) {
    await pause();
    if (!alive()) return null;
    keys.push(keyOf(comps.slice(at, at + CHUNK)));
    const sources: ComponentSource[] = [];
    const lean = comps.slice(at, at + CHUNK).map(({ source, ...c }): Lean => {
      let src = index.get(source);
      if (src === undefined) {
        index.set(source, (src = index.size));
        sources.push(source);
      }
      return { ...c, src };
    });
    post({ pack, at, comps: lean, sources });
  }
  await pause();
  return alive() ? keys.join() : null;
}

/** co které jádro naposledy dostalo; balíky téhož jádra jdou jeden po druhém a list se posílá hned za svým balíkem */
const given = new WeakMap<KernelInstance, { turn: Promise<void>; key?: string; pack?: number }>();
let packNo = 0;
/** zajistí, že jádro `to` má součásti v nynějším stavu, a zavolá `done` s číslem balíku; zrušený požadavek neposílá nic */
export function sendPack(to: KernelInstance, comps: readonly AsmComponent[], alive: () => boolean, done: (pack: number) => void): Promise<void> {
  const g = given.get(to) ?? { turn: Promise.resolve() };
  given.set(to, g);
  const pause = () => breathe(12);
  const job = g.turn.then(async () => {
    if (!alive()) return;
    if (g.key === undefined || g.key !== (await partKeys(comps, pause))) {
      g.key = undefined; // nedokončený balík se znovu nepoužije
      const pack = (g.pack = ++packNo);
      const key = await sendParts(comps, pack, (p) => to.post({ id: 0, op: "docPart", ...p } as unknown as KernelEnvelope), pause, alive);
      if (key === null) return;
      g.key = key;
    }
    if (alive()) done(g.pack!);
  });
  g.turn = job.catch((e) => quiet(e, "doc-parts.sendPack", undefined)); // chybu dostane volající, další balík jede dál
  return job;
}

let held: { pack: number; comps: AsmComponent[]; sources: ComponentSource[] } | null = null;
/** strana jádra: přijme kousek (drží se jen poslední balík) */
export function takePart(p: DocPart): void {
  if (!p.at || held?.pack !== p.pack) held = { pack: p.pack, comps: [], sources: [] };
  const h = held;
  for (const s of p.sources) h.sources.push(s);
  for (const { src, ...c } of p.comps) h.comps.push({ ...c, source: h.sources[src] } as AsmComponent);
}
/** součásti přijatého balíku */
export function partsOf(pack: number): AsmComponent[] {
  if (held?.pack !== pack) throw new Error(`docPart ${pack}`);
  return held.comps.slice();
}
