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

/** pošle součásti jako balík `pack`; false = příjemce mezitím skončil */
export async function sendParts(comps: readonly AsmComponent[], pack: number, post: (p: DocPart) => void, pause: () => Promise<void> | void, alive: () => boolean): Promise<boolean> {
  const index = new Map<ComponentSource, number>();
  for (let at = 0; at < comps.length; at += CHUNK) {
    await pause();
    if (!alive()) return false;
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
  return alive();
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
  return held.comps;
}
