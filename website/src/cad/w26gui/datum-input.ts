/**
 * Noční oprava 24. 12. (stopa gui, Q26-15): pomocná rovina / osa / bod / souřadný systém vložené z GUI.
 *
 * První hlášení z prohlížeče: uživatel přidal pomocnou rovinu, osu a bod a každý prvek se hned nepostavil
 * (✗ feature.failed za 1–3 ms). Příčiny:
 *  - tlačítko Bod vložilo prvek s nevybraným vrcholem (index −1) – ✗ dřív, než šlo cokoli vybrat;
 *  - přepnutí způsobu zadání ve formuláři (rovina od plochy, osa hranou, 2 body…) zapíše prvek s prázdnými odkazy – do
 *    výběru je ✗ a GUI ho nahlásilo jako chybu MNCADu, přestože jen čeká na výběr uživatele.
 *
 * Tento čistý modul (bez jádra – formulář, hlášení i testy):
 *  - `datumMissingInput`: prvku pomocné geometrie chybí povinný výběr → hláška, CO a KDE doplnit (formulář zablokuje OK,
 *    automatické hlášení takový prvek přeskočí – w25gui216/missing-input.ts). Ztracený odkaz (index ≥ 0, smazaný prvek)
 *    chybějící výběr NENÍ – zůstává ✗ a hlásí se.
 *  - `datumFromSelection`: předvýběr v modelu (plocha, hrana, vrcholy) určí nový prvek; co výběr neurčí jistě, nechá výchozí
 *    hodnotu, která se postaví (rovina XY, osa Z, počátek – defaults.ts).
 */
import { tr } from "../i18n";
import { isPlaceholder, refsOf, type AxisDef, type Direction, type Geo, type PlaneDef, type Ref } from "../refs";
import type { Feature } from "../types";

type Want = "bod" | "hranu" | "plochu";
type Slot = { label: string; ref: Ref | undefined; want: Want };

/** nevybraný odkaz – i uvnitř odvozeného bodu (střed mezi body, průmět…) */
const open = (ref: Ref | undefined): boolean => !ref || refsOf(ref).some(isPlaceholder) || isPlaceholder(ref);

/** `noBody` = díl zatím nemá těleso – není na co kliknout, hláška řekne, co udělat místo toho */
const first = (slots: Slot[], noBody?: boolean): string | null => {
  const s = slots.find((x) => open(x.ref));
  if (!s) return null;
  return noBody ? tr("pole „{0}“ potřebuje těleso – nejdřív vytvořte tvar, nebo zvolte jiný způsob zadání.", s.label) : tr("pole „{0}“ – klikněte na ně a pak na {1} v modelu.", s.label, tr(s.want));
};
const NO_PLANE = () => tr("v seznamu zvolte pomocnou rovinu (když žádná není, zvolte jiný způsob zadání).");
const NO_AXIS = () => tr("v seznamu zvolte pomocnou osu (když žádná není, zvolte jiný způsob zadání).");

/** odkazy směru (podél hrany, dvěma body, normála plochy, tečna) – popisek = pole směru ve formuláři */
function directionSlots(d: Direction | undefined, label: string): Slot[] {
  if (!d) return [];
  switch (d.kind) {
    case "edge":
    case "tangent":
      return [{ label, ref: d.ref, want: "hranu" }];
    case "faceNormal":
      return [{ label, ref: d.ref, want: "plochu" }];
    case "twoPoints":
      return [
        { label, ref: d.a, want: "bod" },
        { label, ref: d.b, want: "bod" },
      ];
    default:
      return [];
  }
}

function planeSlots(p: PlaneDef): Slot[] {
  switch (p.kind) {
    case "face":
      return [{ label: tr("Plocha / pomocná rovina"), ref: p.ref, want: "plochu" }];
    case "threePoints":
      return [
        { label: tr("1. bod"), ref: p.a, want: "bod" },
        { label: tr("2. bod (směr X)"), ref: p.b, want: "bod" },
        { label: tr("3. bod"), ref: p.c, want: "bod" },
      ];
    case "pointLine":
      return [
        { label: tr("Bod"), ref: p.p, want: "bod" },
        { label: tr("Přímka (hrana)"), ref: p.line, want: "hranu" },
      ];
    case "pointNormal":
      return [{ label: tr("Bod"), ref: p.p, want: "bod" }, ...directionSlots(p.dir, tr("Normála"))];
    case "angle":
      return [
        { label: tr("Plocha (výchozí)"), ref: p.face, want: "plochu" },
        { label: tr("Hrana (osa otáčení)"), ref: p.edge, want: "hranu" },
      ];
    case "mid":
      return [
        { label: tr("1. plocha"), ref: p.a, want: "plochu" },
        { label: tr("2. plocha"), ref: p.b, want: "plochu" },
      ];
    case "tangentCyl":
      return [
        { label: tr("Válcová plocha"), ref: p.face, want: "plochu" },
        { label: tr("Rovnoběžně s plochou"), ref: p.through, want: "plochu" },
      ];
    case "normalToCurve":
      return [
        { label: tr("Křivka (hrana)"), ref: p.curve, want: "hranu" },
        { label: tr("Bod na křivce"), ref: p.at, want: "bod" },
      ];
    case "twoEdges":
      return [
        { label: tr("1. hrana"), ref: p.a, want: "hranu" },
        { label: tr("2. hrana"), ref: p.b, want: "hranu" },
      ];
    default:
      return [];
  }
}

function axisSlots(a: AxisDef): Slot[] {
  switch (a.kind) {
    case "edge":
      return [{ label: tr("Přímá hrana"), ref: a.ref, want: "hranu" }];
    case "cylFace":
      return [{ label: tr("Válcová / kuželová plocha"), ref: a.ref, want: "plochu" }];
    case "twoPoints":
      return [
        { label: tr("První bod"), ref: a.a, want: "bod" },
        { label: tr("Druhý bod"), ref: a.b, want: "bod" },
      ];
    case "twoPlanes":
      return [
        { label: tr("1. rovina (plocha / pomocná rovina)"), ref: a.a, want: "plochu" },
        { label: tr("2. rovina (plocha / pomocná rovina)"), ref: a.b, want: "plochu" },
      ];
    default:
      return [];
  }
}

/** Pomocné geometrii chybí povinný výběr uživatele? Vrací hlášku (které pole doplnit a jak), jinak null. */
export function datumMissingInput(f: Feature, o: { noBody?: boolean } = {}): string | null {
  switch (f.type) {
    case "datum": {
      const p = f.planeDef;
      if (!p) return null;
      if (p.kind === "datum") return p.featureId ? null : NO_PLANE();
      return first(planeSlots(p), o.noBody);
    }
    case "datumAxis": {
      const a = f.def;
      if (!a) return null;
      if (a.kind === "datum") return a.featureId ? null : NO_PLANE();
      if (a.kind === "datumAxis") return a.featureId ? null : NO_AXIS();
      return first(axisSlots(a), o.noBody);
    }
    case "datumPoint":
      return first([{ label: tr("Bod"), ref: f.ref, want: "bod" }], o.noBody);
    case "csys":
      return first([{ label: tr("Počátek"), ref: f.origin, want: "bod" }, ...directionSlots(f.zDir, tr("Osa Z")), ...directionSlots(f.xDir, tr("Osa X (ortogonalizuje se vůči Z)"))], o.noBody);
    default:
      return null;
  }
}

/** položka předvýběru: odkaz (vrchol / hrana / plocha) a – je-li známá – jeho vyřešená geometrie (cad.refInfo) */
export type DatumPick = { ref: Ref; geo?: Geo | null };

const isPlanar = (x: DatumPick) => !!x.geo?.plane && x.geo.radius === undefined;
const isRound = (x: DatumPick) => x.geo?.radius !== undefined;
/** odkaz hrany bez uchopeného bodu (osa a přímka berou hranu celou) */
const whole = (r: Ref): Ref => {
  if (r.kind !== "edge") return r;
  const { at: _at, ...rest } = r;
  void _at;
  return rest;
};

/**
 * Nový pomocný prvek podle předvýběru v modelu: vrací pole prvku k přepsání (`planeDef` / `def` / `ref`), nebo null, když
 * výběr prvek jednoznačně neurčí (prvek pak zůstane na výchozí hodnotě). Plochu posuzuje jen se známou geometrií – rovina
 * od válcové plochy ani osa rovinné plochy by se nepostavily.
 */
export function datumFromSelection(type: "datum" | "datumAxis" | "datumPoint", sel: DatumPick[]): { planeDef: PlaneDef } | { def: AxisDef } | { ref: Ref } | null {
  const of = (k: Ref["kind"]) => sel.filter((x) => x.ref.kind === k);
  const [faces, edges, verts] = [of("face"), of("edge"), of("vertex")];
  if (faces.length + edges.length + verts.length !== sel.length || !sel.length) return null;
  if (type === "datumPoint") {
    if (sel.length !== 1) return null;
    const r = sel[0].ref;
    return { ref: r.kind === "edge" ? { ...r, at: r.at ?? "mid" } : r };
  }
  if (type === "datumAxis") {
    if (sel.length === 1 && edges.length === 1) return { def: { kind: "edge", ref: whole(edges[0].ref) } };
    if (sel.length === 1 && faces.length === 1 && isRound(faces[0])) return { def: { kind: "cylFace", ref: faces[0].ref } };
    if (sel.length === 2 && verts.length === 2) return { def: { kind: "twoPoints", a: verts[0].ref, b: verts[1].ref } };
    if (sel.length === 2 && faces.length === 2 && faces.every(isPlanar)) return { def: { kind: "twoPlanes", a: faces[0].ref, b: faces[1].ref } };
    return null;
  }
  if (sel.length === 1 && faces.length === 1 && isPlanar(faces[0])) return { planeDef: { kind: "face", ref: faces[0].ref, offset: 0 } };
  if (sel.length === 3 && verts.length === 3) return { planeDef: { kind: "threePoints", a: verts[0].ref, b: verts[1].ref, c: verts[2].ref } };
  if (sel.length === 2 && verts.length === 1 && edges.length === 1) return { planeDef: { kind: "pointLine", p: verts[0].ref, line: whole(edges[0].ref) } };
  return null;
}
