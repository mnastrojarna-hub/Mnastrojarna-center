/**
 * Stavba dílů sestavy v CLI (hlášení 3470b995): hotové díly z minulého běhu se převezmou, ostatní se stavějí po jednom a hned
 * ukládají. Když to jedno jádro nestíhá, zbytek dostanou pomocná jádra souběžně. Výsledek i pořadí dílů je stejné jako z jednoho.
 */
import type { KernelClient } from "../kernel-client";
import type { ComponentSource } from "../types";
import { exactBox, readyOf } from "./ready-body";
import type { PartStore } from "./part-store";

type Item = { key: string; source: ComponentSource };
type Built = Awaited<ReturnType<KernelClient["asmParts"]>>[number];

/** po tak dlouhé stavbě v jednom jádře se odhadne zbytek (ms) … */
const TRY_MS = 3000;
/** … a má-li trvat aspoň tolik, pomohou další jádra (start pomocného jádra stojí asi 0,5 s) */
const LEFT_MS = 6000;

export type PartBuilder = {
  kernel: Pick<KernelClient, "asmParts" | "asmKnow">;
  store?: PartStore;
  /** kolik pomocných jader teď pomůže s `n` díly (0 = žádné) */
  helpers(n: number): number;
  /** postaví díly v pomocných jádrech; `onPart` hned po každém */
  spread(parts: Item[], onPart: (r: Built, ms: number) => Promise<void>, offset: number, total: number): Promise<void>;
  now?: () => number;
};

export async function buildParts(b: PartBuilder, parts: Item[], offset = 0, total = parts.length, lod = false, drop = false): Promise<Built[]> {
  const now = b.now ?? Date.now;
  const got = new Map<string, Built>();
  const by = new Map(parts.map((p) => [p.key, p]));
  /** díl, který hlavní jádro nepostavilo: dostane jeho postup, obálku a hotové těleso */
  const know = async (l: Built[]) => {
    if (l.length) await b.kernel.asmKnow(l.map(({ key, result }) => ({ key, source: by.get(key)!.source, box: exactBox(result), ready: readyOf(result) })));
  };
  if (b.store) for (const p of parts) {
    const result = await b.store.get(p);
    if (result && exactBox(result)) got.set(p.key, { key: p.key, result });
  }
  await know([...got.values()]);
  const rest = parts.filter((p) => !got.has(p.key));
  const t0 = now();
  for (let i = 0; i < rest.length; i++) {
    const spent = now() - t0;
    const left = rest.length - i;
    if (left > 1 && spent >= TRY_MS && (spent / i) * left >= LEFT_MS && b.helpers(left) > 1) {
      const far: Built[] = [];
      await b.spread(rest.slice(i), async (r, ms) => {
        far.push(r);
        got.set(r.key, r);
        await b.store?.put(by.get(r.key)!, r.result, ms);
      }, offset + got.size, total);
      await know(far);
      break;
    }
    const t = now();
    const [r] = await b.kernel.asmParts([rest[i]], offset + got.size, total, lod, drop);
    if (!r) continue;
    got.set(r.key, r);
    if (r.result) await b.store?.put(rest[i], r.result, now() - t);
  }
  return parts.map((p) => got.get(p.key)).filter((r): r is Built => !!r);
}
