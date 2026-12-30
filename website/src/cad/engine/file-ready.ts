/**
 * VE28-08: sestava otevřená z `.mcad` v textovém režimu a v CLI. Díly s hotovým tvarem v souboru (spočítaným stejnou verzí tvarů)
 * se nestaví; jádro dostane jen jejich postup a přesnou obálku a těleso postaví, až ho některá operace opravdu potřebuje.
 */
import type { KernelApi } from "./kernel";
import type { BuildResult, ComponentSource, Vec3 } from "../types";
import { readyOf, type ReadyBody } from "../w28rychlost/ready-body";
import { BIG_FACES } from "../mesh-budget";

type Part = { key: string; source: ComponentSource };

/** přesná vlastní obálka z výsledku stavby; přibližná nebo bez těles = nic (mez ploch jako v `asmEnvelope`, díl z postupu) */
export function exactBox(r: BuildResult): [Vec3, Vec3] | undefined {
  const m = r.metrics;
  if (!m || (m.approx && !m.exactBox) || !m.solids || m.faces > 20 * BIG_FACES || !m.bbox?.flat().every(Number.isFinite)) return undefined;
  return m.bbox;
}

/** Doplní do `cache` díly s hotovým tvarem z ukázky nebo ze souboru a vrátí jejich klíče. */
export async function fileShapes(need: readonly Part[], kernel: Partial<Pick<KernelApi, "asmKnow">>, cache: Map<string, BuildResult>): Promise<Set<string>> {
  const got = new Set<string>();
  if (need.length < 2 || !kernel.asmKnow) return got; // jediný díl = stavba kvůli přesné operaci
  const know: (Part & { box: [Vec3, Vec3]; ready?: ReadyBody })[] = [];
  // VE28-14: otevřená ukázka nese hotové sítě a míry všech dílů – příkaz hned po otevření nečeká na jejich stavbu
  const byKey = new Map(need.map((p) => [p.key, p.source]));
  const { exampleParts } = await import("../w27ukazky/load");
  await exampleParts(need, (res) => {
    for (const { key, result } of res) {
      const box = exactBox(result);
      if (!box) continue;
      know.push({ key, source: byKey.get(key)!, box });
      cache.set(key, result);
      got.add(key);
    }
  });
  const { shapeOf, hasShapes } = await import("../w28rychlost/file-shapes");
  for (const p of hasShapes() ? need : []) {
    if (p.source.kind !== "part" || got.has(p.key)) continue;
    const s = await shapeOf(p.key);
    const box = s?.current ? exactBox(s.result) : undefined;
    if (!box) continue;
    const ready = readyOf(s!.result);
    know.push({ key: p.key, source: p.source, box, ...(ready ? { ready } : {}) });
    cache.set(p.key, s!.result);
    got.add(p.key);
  }
  if (know.length) await kernel.asmKnow(know);
  return got;
}
