/**
 * Vlna 27 (MG27-17): které pohledy listu změnila změna modelu. Razítko přepočtu listu (`basis`) nese rozměr a délku viditelných
 * hran každého pohledu; po přepočtu z jiného modelu se porovnají. Celkové rozměry sestavy se kreslí z pohledů samy, ne jako
 * kóty listu – bez toho sestava po změně podsestavy tvrdila, že se na listu nic nezměnilo.
 */
import type { PlacedView } from "../drawing";
import type { DrawingDoc, SheetChange } from "../types";

/** pohled → [šířka, výška, délka viditelných hran] v mm modelu */
export type ViewSigs = Record<string, [number, number, number]>;
const r = (v: number, k: number) => Math.round(v * k) / k;

export function viewSigs(views: readonly PlacedView[]): ViewSigs {
  const out: ViewSigs = {};
  for (const v of views) {
    let len = 0;
    for (const e of v.ents ?? []) if (!e.hidden) len += e.t === "line" ? Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) : Math.abs(e.da) * e.r;
    out[v.key] = [r(v.w, 100), r(v.h, 100), r(len, 10)];
  }
  return out;
}

const size = (s: [number, number, number]) => `${s[0]} × ${s[1]}`;
/** pohledy jiného rozměru nebo obrysu; pohled, který dřívější razítko nezná, se nehodnotí */
export function diffViews(before: ViewSigs | undefined, now: ViewSigs): SheetChange[] {
  if (!before) return [];
  return Object.entries(now).flatMap(([k, n]): SheetChange[] => {
    const b = before[k];
    if (!b) return [];
    const moved = Math.abs(b[0] - n[0]) > 0.02 || Math.abs(b[1] - n[1]) > 0.02;
    if (!moved && Math.abs(b[2] - n[2]) <= Math.max(0.5, b[2] * 1e-3)) return [];
    return [{ id: `view:${k}`, kind: "view", was: moved ? size(b) : "", now: moved ? size(n) : "" }];
  });
}
export const viewOf = (c: Pick<SheetChange, "id" | "kind">): string | null => (c.kind === "view" ? c.id.slice(5) : null);

/* ── pohledy naposledy spočítaných listů (razítko nového listu; zapisuje je jen listu z téže revize modelu) ── */
const seen = new Map<string, { sig: string; views: ViewSigs }>();
export function noteViews(sheetId: string, sig: string, views: readonly PlacedView[]): void {
  seen.delete(sheetId);
  seen.set(sheetId, { sig, views: viewSigs(views) });
  if (seen.size > 300) seen.delete(seen.keys().next().value!);
}
/** razítko listu doplněné o pohledy, spočítal-li se list z téže revize */
export function withViews(s: DrawingDoc): DrawingDoc {
  const n = s.basis && seen.get(s.id);
  if (!n || n.sig !== s.basis!.sig || JSON.stringify(n.views) === JSON.stringify(s.basis!.views)) return s;
  return { ...s, basis: { ...s.basis!, views: n.views } };
}
