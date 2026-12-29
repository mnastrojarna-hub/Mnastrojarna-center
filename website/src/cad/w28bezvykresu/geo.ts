/** Dohledání posunuté plochy nad jádrem hostitele (rozhodnutí je v follow.ts). */
import type { OpCtx } from "../engine/ops/util";
import type { CadDoc, FunctionalMark } from "../types";
import { followFace } from "./follow";

export async function follower(ctx: OpCtx, d: CadDoc): Promise<(m: FunctionalMark) => Promise<number | null>> {
  const t = await ctx.host.kernel.topology({ ...d, activeBody: undefined });
  const owners = new Map<number, ReturnType<typeof ctx.host.kernel.faceOwner>>();
  const owner = (doc: CadDoc, i: number) => owners.get(i) ?? (owners.set(i, ctx.host.kernel.faceOwner(doc, i)), owners.get(i)!);
  return (m) => (t ? followFace(d, m, t.faces, owner) : Promise.resolve(null));
}
