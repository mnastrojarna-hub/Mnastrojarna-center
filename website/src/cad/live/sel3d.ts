/**
 * Živý odkaz (K13, L3): výběr kolegy ve 3D – co má účastník zvýrazněné jako vybrané (plochy, hrany, vrcholy, komponenty,
 * tělesa) se posílá prchavou vrstvou jako krátké n-tice a u ostatních se kreslí jeho barvou ve vlastní vrstvě pohledu.
 * Indexy ploch / hran jsou topologické indexy přepočteného modelu – týž dokument dává u všech tytéž (OTISK to hlídá).
 */

/** jedna vybraná entita: [druh, index, id komponenty, bod] – f plocha, e hrana, v vrchol, c komponenta, b těleso */
export type Sel3d = [k: "f" | "e" | "v" | "c" | "b", i: number, c?: string, p?: [number, number, number]];

/** entita výběru tak, jak ji zná pohled (podmnožina SelItem bez závislosti na UI) */
export type Sel3dItem =
  | { kind: "face" | "edge"; index: number; compId?: string; point?: [number, number, number] }
  | { kind: "vertex"; index: number; compId?: string; point: [number, number, number] }
  | { kind: "body"; compId?: string }
  | { kind: "component"; compId: string }
  | { kind: "feature"; featureId: string };

/** nejvýš tolik entit z výběru jednoho účastníka (výběr oknem může mít stovky ploch – stačí ukázat, kde je) */
export const SEL3D_MAX = 160;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** výběr → n-tice pro prchavou vrstvu (bez prvků stromu – ty ukazuje rámeček ve stromu; bez duplicit; nejvýš SEL3D_MAX) */
export function encodeSel3d(items: readonly Sel3dItem[]): Sel3d[] {
  const out: Sel3d[] = [];
  const seen = new Set<string>();
  for (const it of items) {
    if (out.length >= SEL3D_MAX) break;
    let t: Sel3d | null = null;
    if (it.kind === "face" || it.kind === "edge") {
      const k = it.kind === "face" ? "f" : "e";
      // bod kliknutí (je-li) – u něj se kolegům ukáže jméno toho, kdo vybírá
      if (it.point) t = [k, it.index | 0, it.compId ?? "", [r3(it.point[0]), r3(it.point[1]), r3(it.point[2])]];
      else t = it.compId ? [k, it.index | 0, it.compId] : [k, it.index | 0];
    } else if (it.kind === "vertex") t = ["v", it.index | 0, it.compId ?? "", [r3(it.point[0]), r3(it.point[1]), r3(it.point[2])]];
    else if (it.kind === "component") t = ["c", 0, it.compId];
    else if (it.kind === "body") t = it.compId ? ["b", 0, it.compId] : ["b", 0];
    if (!t) continue;
    const key = `${t[0]}|${t[1]}|${t[2] ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

/** n-tice od kolegy → entity pohledu; cokoli nečekaného (cizí data z relace) se tiše vynechá */
export function decodeSel3d(raw: unknown): Sel3dItem[] {
  if (!Array.isArray(raw)) return [];
  const out: Sel3dItem[] = [];
  for (const t of raw.slice(0, SEL3D_MAX)) {
    if (!Array.isArray(t) || typeof t[0] !== "string") continue;
    const i = Number(t[1]);
    const c = typeof t[2] === "string" && t[2].length <= 80 ? t[2] : undefined;
    const idxOk = Number.isInteger(i) && i >= 0 && i < 10_000_000;
    const p: [number, number, number] | null = Array.isArray(t[3]) && t[3].length === 3 && t[3].every((x: unknown) => typeof x === "number" && Number.isFinite(x)) ? [t[3][0], t[3][1], t[3][2]] : null;
    if ((t[0] === "f" || t[0] === "e") && idxOk) out.push({ kind: t[0] === "f" ? "face" : "edge", index: i, ...(c ? { compId: c } : {}), ...(p ? { point: p } : {}) });
    else if (t[0] === "v" && idxOk && p) out.push({ kind: "vertex", index: i, ...(c ? { compId: c } : {}), point: p }); else if (t[0] === "c" && c) out.push({ kind: "component", compId: c });
    else if (t[0] === "b") out.push({ kind: "body", ...(c ? { compId: c } : {}) });
  }
  return out;
}

/** stálý klíč výběru (porovnání, zda se něco změnilo) */
export const sel3dKey = (l: readonly Sel3d[]) => l.map((t) => `${t[0]}${t[1]}${t[2] ? "@" + t[2] : ""}`).join(",");
