/**
 * Zobrazení › Barva v sestavě: obarví vybrané komponenty (nebo všechny, když není nic vybráno). U podsestavy se barva
 * propíše i do jejích dílů – listový díl má vlastní barvu a ta má při zobrazení přednost před barvou podsestavy.
 */
import { weldFaceColors } from "./ext/weld-colors";
import type { AsmComponent, BodyInfo, CadDoc } from "./types";
import { viewColors } from "./w28bezvykresu/paint";
import { hasPaint, type Paint } from "./w27barvy/step-paint";

/** barva dílu, kterému nikdo barvu nezvolil (jen zobrazení – do STEP se nezapisuje) */
export const DEFAULT_COLOR = "#b9c2cc";

/** barvy ploch dílu: vlastní barvy ploch, svarový kov a barvy těles */
function faceColorsOf(doc: CadDoc, bodies?: BodyInfo[], colors = doc.faceColors): Record<number, string> | undefined {
  const own = weldFaceColors(doc, bodies, colors);
  const body = new Map((doc.bodies ?? []).flatMap((b) => (b.color ? [[b.name, b.color] as const] : [])));
  if (!body.size || !bodies) return own;
  const out: Record<number, string> = {};
  for (const b of bodies) for (let i = 0; i < b.faceCount && body.has(b.name); i++) out[b.faceStart + i] = body.get(b.name)!;
  return { ...out, ...(own ?? {}) };
}

/**
 * Barva dílu pro 3D okno i STEP (MG27-10). Barva zvolená na výskytu v sestavě má přednost před barvou dílu i jeho ploch; barva
 * převzatá při vložení (stejná jako barva dílu) barvy ploch nepřekryje. `color` chybí = barvu nikdo nezvolil.
 */
export function partPaint(doc: CadDoc, bodies?: BodyInfo[], comp?: Pick<AsmComponent, "color">): Paint {
  const own = comp?.color?.toLowerCase();
  if (own && own !== (doc.color ?? DEFAULT_COLOR).toLowerCase()) return { color: own };
  // barvy podle tolerancí má jen samotný díl, v sestavě zůstává jeho vlastní barva
  const faces = faceColorsOf(doc, bodies, comp ? doc.faceColors : viewColors(doc));
  return { ...(doc.color ? { color: doc.color.toLowerCase() } : {}), ...(faces && Object.keys(faces).length ? { faces } : {}) };
}
export function componentPaint(c: AsmComponent, bodies?: BodyInfo[]): Paint {
  if (c.source.kind === "part") return partPaint(c.source.doc, bodies, c);
  return { ...(c.color ? { color: c.color.toLowerCase() } : {}), ...(c.faceColors && c.source.kind === "file" ? { faces: c.faceColors } : {}) };
}

/** nese dokument (nebo některý jeho díl) zvolenou barvu? */
export function docHasPaint(doc: CadDoc): boolean {
  if (doc.kind !== "assembly") return !!doc.mbd?.on || hasPaint(partPaint(doc));
  return (doc.components ?? []).some((c) => !c.hidden && (c.source.kind === "asm" ? docHasPaint({ ...c.source.doc, kind: "assembly" }) : hasPaint(componentPaint(c))));
}

/** barvy importovaného souboru do dokumentu dílu / do komponenty ze souboru */
export const paintDoc = (p: Paint | undefined): Pick<CadDoc, "color" | "faceColors"> => ({ ...(p?.color ? { color: p.color } : {}), ...(p?.faces ? { faceColors: p.faces } : {}) });

/** vzhled komponenty bez geometrie – co odlišuje dva výskyty téhož dílu (geometrie má stejný klíč `sourceKey`) */
export type Look = Pick<AsmComponent, "color" | "faceColors"> & { doc?: Pick<CadDoc, "color" | "faceColors" | "bodies"> };
export function lookOf(c: AsmComponent): Look {
  const d = c.source.kind === "part" ? c.source.doc : null;
  return {
    ...(c.color ? { color: c.color } : {}),
    ...(c.faceColors ? { faceColors: c.faceColors } : {}),
    ...(d && (d.color || d.faceColors || d.bodies?.some((b) => b.color)) ? { doc: { color: d.color, faceColors: d.faceColors, bodies: d.bodies } } : {}),
  };
}
/** barvy dílu `source` se vzhledem `look` (velká sestava – jádro má díl jednou, vzhledů může být víc) */
export const lookPaint = (source: AsmComponent["source"], look: Look, bodies?: BodyInfo[]): Paint =>
  componentPaint({ id: "", name: "", placement: { position: [0, 0, 0], rotation: [0, 0, 0] }, source: source.kind === "part" ? { kind: "part", doc: { ...source.doc, color: undefined, faceColors: undefined, bodies: undefined, ...look.doc } } : source, color: look.color, faceColors: look.faceColors }, bodies);
/** potřebují barvy dílu znát hranice těles (svarový kov, barvy těles)? */
export const needsBodies = (d: CadDoc): boolean => !!d.bodies?.some((b) => b.color) || d.features.some((f) => f.type === "ext" && f.ext.startsWith("weld."));

/** Komponenta s barvou (u podsestavy i její díly) – text `sestava komponenta … barva` i nabídka barev */
export function recolor(c: AsmComponent, color: string): AsmComponent {
  if (c.source.kind !== "asm") {
    const { faceColors: _own, ...rest } = c; // barvy ploch ze souboru nová barva komponenty přebije
    void _own;
    return { ...rest, color };
  }
  return { ...c, color, source: { ...c.source, doc: { ...c.source.doc, components: (c.source.doc.components ?? []).map((x) => recolor(x, color)) } } };
}

/** Komponenty nejvyšší úrovně, kterých se barva týká: vybrané, jinak všechny. */
export function colorTargets(doc: CadDoc, selected: string[]): string[] {
  const ids = new Set((doc.components ?? []).map((c) => c.id));
  const picked = [...new Set(selected.filter((id) => ids.has(id)))];
  return picked.length ? picked : [...ids];
}

/** Nový dokument s obarvenými komponentami `ids` (s jejich díly v podsestavách). */
export function colorComponents(doc: CadDoc, ids: string[], color: string): CadDoc {
  const set = new Set(ids);
  return { ...doc, components: (doc.components ?? []).map((c) => (set.has(c.id) ? recolor(c, color) : c)) };
}

/** Mají všechny komponenty `ids` (i díly jejich podsestav) tuto barvu? – zvýraznění položky v nabídce barev */
export function allColored(doc: CadDoc, ids: string[], color: string): boolean {
  const same = (c: AsmComponent): boolean => (c.source.kind === "asm" ? (c.source.doc.components ?? []).every(same) : (c.color ?? "").toLowerCase() === color.toLowerCase());
  // nabídka se ptá na každou barvu: jiná barva se pozná na první komponentě
  const first = (doc.components ?? []).find((c) => c.id === ids[0]);
  if (first && !same(first)) return false;
  const set = new Set(ids);
  const list = (doc.components ?? []).filter((c) => set.has(c.id));
  return list.length > 0 && list.every(same);
}
