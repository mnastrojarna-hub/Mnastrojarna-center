/**
 * Vlna 26 N21-02: skupiny otvorů v kontrole kót – z čeho se počet skládá a proč některá plocha chybí. Kóta uváděla 16× Ø13,
 * skupina z tělesa 15× a jednu plochu (výchozí díru kruhového pole šikmých děr) bez vysvětlení vynechala.
 */
import type { DimReq } from "../dim-complete";
import { tr } from "../i18n";

/** úhel osy šikmé díry stačí okótovat u jedné díry skupiny (osy se liší jen otočením kolem osy kruhu) */
export function groupAngles(reqs: DimReq[]): void {
  for (const g of reqs) {
    if (!g.holes?.dirs || g.kind !== "size" || g.dim === "lin") continue;
    const names = new Set(g.source.split(", "));
    const ang = reqs.filter((q) => q.ang?.kind === "axis" && names.has(q.source));
    for (const q of ang) {
      if (q.status === "ok") continue;
      const same = ang.find((x) => x.status === "ok" && !x.why && Math.abs(x.value - q.value) < 0.05);
      if (!same) continue;
      q.status = "ok";
      q.why = tr("týž úhel jako {0} (skupina děr)", same.source);
      if (same.view) q.view ??= same.view;
    }
  }
}

export type LeftFace = { face: number; why: "history" | "thread" | "slot" | "part" | "axis" | "teeth"; deg?: number };
const list = (fs: number[]) => fs.map((f) => `F${f + 1}`).join(", ");
/** „zahrnuto F4, F5 … · mimo skupinu: F138 – neúplný válec 150° (zaoblení, výřez)“ */
export function groupFacesText(faces: readonly number[], left: readonly LeftFace[] | undefined): string {
  const why: Record<LeftFace["why"], (x: LeftFace) => string> = {
    history: () => tr("díra z historie – má vlastní položku s počtem"),
    thread: () => tr("závit – vlastní položka"),
    slot: () => tr("konec drážky – určuje ho šířka drážky"),
    part: (x) => tr("neúplný válec {0}° (zaoblení, výřez)", x.deg ?? 0),
    axis: () => tr("jiný směr osy – vlastní skupina"),
    teeth: () => tr("ozubení – určuje ho tabulka ozubení"),
  };
  const by = new Map<string, number[]>();
  for (const x of left ?? []) {
    const t = why[x.why](x);
    by.set(t, [...(by.get(t) ?? []), x.face]);
  }
  const inn = tr("zahrnuté plochy: {0}", list([...new Set(faces)].sort((a, b) => a - b)));
  return by.size ? `${inn} · ${tr("mimo skupinu: {0}", [...by].map(([t, f]) => `${list(f)} – ${t}`).join("; "))}` : inn;
}
/** díl válce, který je ještě dírou (načatá hrana, výřez), ne zaoblením: vnitřní plocha s větším rozsahem než 200° */
export const cutHole = (c: { ext: boolean; sweep?: number }) => !c.ext && (c.sweep ?? 0) > (200 * Math.PI) / 180;
