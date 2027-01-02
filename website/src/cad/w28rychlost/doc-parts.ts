/**
 * VE28-02: dokument velké sestavy pro výkres se do vlákna jádra posílá po kouscích. Kopie 30 000 součástí jednou zprávou držela okno
 * stovky milisekund, a to u každého listu znovu. Součásti jdou po tisících mezi snímky, jádro si poslední sestavu nechá a další list
 * téže sestavy pošle jen číslo. Zdroj dílu (`source`) je ve všech součástech tentýž objekt a jádro podle něj poznává stejné díly,
 * proto jde jednou a součásti na něj odkazují pořadím.
 */
import type { AsmComponent, CadDoc, ComponentSource } from "../types";

/** od kolika součástí se posílá po kouscích */
export const PARTS_FROM = 2000;
const CHUNK = 1000;
type Lean = Omit<AsmComponent, "source"> & { src: number };
export type DocPart = { pack: number; at: number; comps: Lean[]; sources: ComponentSource[] };

/** součásti, které se vyplatí poslat zvlášť (jen v okně; jinde zprávu nikdo nečeká) */
export const packable = (doc: CadDoc | undefined): AsmComponent[] | null => (typeof document !== "undefined" && (doc?.components?.length ?? 0) >= PARTS_FROM ? doc!.components! : null);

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
