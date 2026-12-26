/**
 * Vlna 25 kolo 8 (A21, stopa a21e – cizí agent kola 7, T04): kóta Ø díry, kterou `výkres dokótovat` založil místo popisu
 * díry a uživatel ji upravil (tolerance H7, „?“ zákazníka), je vázaná na prvek díry (`fref`). Když se díra smaže a vytvoří
 * znovu na stejném místě (oprava polohy / hloubky), nová díra dostane nový popis Chytrých kót – stará kóta zůstala a list měl
 * týž rozměr dvakrát („a12 2× Ø6 H7 = a14 2× Ø6 ↧10“). Kóta smazané díry, jejíž kružnice je přesně kružnicí nové díry,
 * se tedy převáže na novou díru (úpravy zůstanou) a nový popis té díry se vypne (smartOff) – stav jako před smazáním.
 */
import type { CadDoc, DrawingAnnotation } from "../types";
import { fmtDim } from "../drawing-dims";

type FRef = { f: string; d: [number, number] } | null;
type DimLike = Extract<DrawingAnnotation, { type: "dim" }> & { fref?: FRef[]; c?: [number, number]; r?: number; kind?: string };

/** živá id prvků dokumentu (i prvky uvnitř polí nejsou samostatné – stačí id v seznamu) */
const liveIds = (doc: Pick<CadDoc, "features">): Set<string> => new Set((doc.features ?? []).map((f) => f.id));

export interface StaleFix {
  anns: DrawingAnnotation[];
  off: string[];
  /** popisy převázaných kót (pro hlášku) */
  moved: { dim: string; label: string }[];
}

/**
 * Kóty Ø s vazbou na smazaný prvek, které leží na kružnici díry s vygenerovaným popisem (`hole:<id>` živého prvku) →
 * převázání na ten prvek + vypnutí popisu. null = nic k opravě.
 */
export function rebindStaleHoleDims(doc: Pick<CadDoc, "features">, anns: DrawingAnnotation[]): StaleFix | null {
  const live = liveIds(doc);
  const off: string[] = [];
  const moved: StaleFix["moved"] = [];
  const drop = new Set<DrawingAnnotation>();
  const out = anns.map((a) => {
    const d = a as DimLike;
    if (a.type !== "dim" || a.auto || d.kind !== "diameter" || !d.c || typeof d.r !== "number" || !d.fref?.length) return a;
    const dead = d.fref.filter((x): x is NonNullable<FRef> => !!x && !live.has(x.f));
    if (!dead.length || dead.length !== d.fref.filter(Boolean).length) return a;
    const dia = `Ø${fmtDim(2 * d.r)}`;
    const co = anns.find((b): b is Extract<DrawingAnnotation, { type: "callout" }> => {
      if (b.type !== "callout" || drop.has(b) || b.view !== a.view || !b.auto?.startsWith("hole:") || !live.has(b.auto.slice(5))) return false;
      const l0 = b.lines[0] ?? "";
      if (!new RegExp(`(?:^|\\s)${dia.replace(/[.]/g, "\\.")}(?![\\d,.])`).test(l0)) return false;
      const t = b.tip as [number, number] | undefined;
      return !!t && Math.abs(Math.hypot(t[0] - d.c![0], t[1] - d.c![1]) - d.r!) < 0.01;
    });
    if (!co) return a;
    const fid = co.auto!.slice(5);
    drop.add(co);
    off.push(co.auto!);
    moved.push({ dim: a.id, label: `${d.prefix ?? ""}${dia}` });
    return { ...d, fref: d.fref.map((x) => (x && !live.has(x.f) ? { ...x, f: fid } : x)) } as DrawingAnnotation;
  });
  if (!off.length) return null;
  return { anns: out.filter((a) => !drop.has(a)), off, moved };
}
