/**
 * Operace jádra `validity` (vlna 22, bod 22a): přesná kontrola platnosti tělesa dokumentu (BRepCheck přesnou metodou) s počtem
 * vadných ploch – pro `kontrola přesně`, automatickou kontrolu před exportem STEP / BREP a tlačítko v aplikaci. Těleso dílu
 * z mezipaměti stavby; sestava = složené těleso dílů v polohách (uvolní se hned po kontrole).
 */
import { shapeOfDoc } from "./asm-kernel";
import { countSub, exactCheck, exactCheckBySolid } from "./check";
import type { CadDoc } from "./types";
import { EXACT_MAX_FACES, type ValidityResult } from "./validity";
import { cachedExact } from "./w25step19/exact-cache";
import { exactSound } from "./w28audit/heal";
import { noteBug } from "./w28hlaseni/quiet";

const free = (s: unknown) => {
  try {
    (s as { delete?: () => void } | null)?.delete?.();
  } catch (bug0) {
    noteBug(bug0, "validity-kernel.free");
    /* už uvolněno */
  }
};

export async function validityOfDoc(doc: CadDoc, o: { maxFaces?: number } = {}): Promise<ValidityResult> {
  const t0 = Date.now();
  const body = await shapeOfDoc(doc);
  if (!body) return { method: "none", valid: null, faces: 0, solids: 0, badFaces: 0, ms: Date.now() - t0, why: "empty" };
  try {
    const faces = countSub(body, "FACE");
    const solids = countSub(body, "SOLID");
    const max = o.maxFaces ?? EXACT_MAX_FACES;
    const ids = (c: { badFaceIds?: number[]; badEdgeIds?: number[] }) => ({ ...(c.badFaceIds?.length ? { badFaceIds: c.badFaceIds } : {}), ...(c.badEdgeIds?.length ? { badEdgeIds: c.badEdgeIds } : {}) });
    if (faces > max) {
      // Q-B06: velký model (sestava, více těles) – přesná kontrola po tělesech s limitem na těleso, celkem do EXACT_MAX_FACES; výslovný příkaz (mez EXACT_MAX_FACES na těleso) i nad ně (MG27-02);
      // přeskočené těleso = „přesně neověřeno“ (method none + skipped), nikdy ✓
      if (solids < 2 || (faces > EXACT_MAX_FACES && max < EXACT_MAX_FACES)) return { method: "none", valid: null, faces, solids, badFaces: 0, ms: Date.now() - t0, why: "faces" };
      const c = cachedExact(body, faces, `solid:${max}`, () => exactCheckBySolid(body, max));
      const part = { checked: c.checked, skipped: c.skipped, ...(c.cached ? { cached: true as const } : {}) };
      if (c.valid === false) return { method: "exact", valid: false, faces, solids, badFaces: c.badFaces, ms: Date.now() - t0, ...part, ...ids(c) };
      if (c.skipped) return { method: "none", valid: null, faces, solids, badFaces: 0, ms: Date.now() - t0, why: "faces", ...part };
      return { method: "exact", valid: true, faces, solids, badFaces: 0, ms: Date.now() - t0, ...part };
    }
    // N19-21: výsledek pro tutéž geometrii, jádro a metodu z mezipaměti (w25step19/exact-cache.ts)
    const raw = cachedExact(body, faces, "exact", () => exactCheck(body));
    const c = raw.valid ? raw : { ...(await exactSound(body)), cached: undefined };
    return { method: "exact", valid: c.valid, faces, solids, badFaces: c.badFaces, ms: Date.now() - t0, ...ids(c), ...(c.cached ? { cached: true as const } : {}) };
  } finally {
    free(body);
  }
}
