/**
 * Syntetický náboj s lopatkou (vlna 25, A02 / A12): rotační náboj s prohnutou plochou z řetězu oblouků a zkroucená lopatka
 * šablonovaná hladce z mnoha uzavřených čtyřúhelníků na rovnoběžných rovinách (kolmých na mírně pootočený radiální směr).
 * Kořen lopatky zasahuje do náboje. Čistě vymyšlená geometrie s neutrálními názvy – slouží regresním testům sjednocení.
 */
import type { CadDoc, Feature, SketchEntity, Vec2, Vec3 } from "../types";

export type HubBladeOpts = {
  /** počet průřezů lopatky (8–23) */
  sections?: number;
  /** režim šablonování: přidat k náboji / nové těleso */
  mode?: "add" | "new";
  /** úhel radiálního směru lopatky (°) */
  phi?: number;
  /** hloubka kořene lopatky pod plochou náboje u okraje (mm); u náboje roste o 25 mm */
  depth?: number;
  /** přímkové šablonování */
  ruled?: boolean;
  /** vzdálenost druhého průřezu od prvního (mm) – velmi blízké, tvarem odlišné profily u kořene */
  firstGap?: number;
  /** kruhové pole lopatek kolem osy Z (počet kusů včetně první; 0/1 = bez pole) */
  blades?: number;
};

/** výška plochy náboje v poloměru r (hladká klesající křivka 70 → 213 mm) */
export function hubSurfaceZ(r: number): number {
  const t = Math.min(1, Math.max(0, (213 - r) / 143));
  return 52 + 113 * Math.pow(t, 2.2);
}
const R_IN = 30;
const R_TOP = 70;
const R_RIM = 213;
const R_OUT = 215;
const Z_TOP = 170;

/** obrys náboje v rovině XZ (x = poloměr, y = výška): uzavřený řetěz úseček a oblouků */
export function hubProfile(arcs = 8): SketchEntity[] {
  const ents: SketchEntity[] = [];
  let n = 0;
  const line = (a: Vec2, b: Vec2) => ents.push({ id: `p${++n}`, type: "line", a, b });
  const pt = (r: number): Vec2 => [r, hubSurfaceZ(r)];
  line([R_IN, 0], [R_OUT, 0]);
  line([R_OUT, 0], [R_OUT, 50]);
  line([R_OUT, 50], pt(R_RIM));
  // plocha náboje: oblouky třemi body od okraje k vršku (body na hladké křivce, oblouky na sebe navazují jen přibližně tečně)
  const ks = Array.from({ length: arcs + 1 }, (_, k) => R_RIM - ((R_RIM - R_TOP) * k) / arcs);
  for (let k = 0; k < arcs; k++) ents.push({ id: `p${++n}`, type: "arc", a: pt(ks[k]), b: pt((ks[k] + ks[k + 1]) / 2), c: pt(ks[k + 1]) });
  line(pt(R_TOP), [R_TOP, Z_TOP]);
  line([R_TOP, Z_TOP], [R_IN, Z_TOP]);
  line([R_IN, Z_TOP], [R_IN, 0]);
  return ents;
}

/** poloměry průřezů: hustěji u náboje, poslední těsně pod okrajem */
export function sectionRadii(count: number, firstGap?: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    out.push(63.5 + (212.96 - 63.5) * (0.35 * t + 0.65 * t * t));
  }
  if (firstGap && count > 3) out.splice(1, 1, 63.5 + firstGap);
  return out;
}

/** čtyřúhelník průřezu v souřadnicích roviny (u = obvodový směr, v = výška); `depth` = hloubka kořene u okraje (mm) */
export function sectionQuad(r: number, depth: number): Vec2[] {
  const t = (r - 63.5) / (212.96 - 63.5);
  const deep = (rr: number) => depth + 25 * Math.pow(1 - (rr - 63.5) / (212.96 - 63.5), 2);
  const zRoot = (rr: number) => hubSurfaceZ(rr) - deep(rr);
  // u náboje (r < 70) leží průřez celý v náboji: dolní hrana plynule z 156 na kořen v r = 70
  const bottom = r < R_TOP ? 156 + ((zRoot(R_TOP) - 156) * (r - 63.5)) / (R_TOP - 63.5) : zRoot(r);
  const top = 159.5 - 90 * Math.pow(t, 1.5);
  const cTop = -27 * (1 - t) + t - 55 * t * (1 - t); // zkroucení: horní hrana se posouvá jinak než dolní
  const cBot = -26 * Math.pow(1 - t, 3);
  const wTop = 2.2 + 1.2 * Math.sin(Math.PI * t);
  const wBot = 3 + 1.5 * Math.sin(Math.PI * t);
  return [
    [cTop - wTop / 2, top],
    [cTop + wTop / 2, top],
    [cBot + wBot / 2, bottom],
    [cBot - wBot / 2, bottom],
  ];
}

export function hubBladeDoc(o: HubBladeOpts = {}): CadDoc {
  const count = o.sections ?? 23;
  const phi = ((o.phi ?? 0.8) * Math.PI) / 180;
  const depth = o.depth ?? 1.2;
  const n: Vec3 = [Math.cos(phi), Math.sin(phi), 0];
  const xDir: Vec3 = [-Math.sin(phi), Math.cos(phi), 0];
  const features: Feature[] = [
    { id: "hubsk", name: "Profil náboje", type: "sketch", plane: { kind: "base", name: "XZ", offset: 0 }, entities: hubProfile() },
    { id: "hub", name: "Náboj", type: "revolve", sketchId: "hubsk", angle: 360, axis: "y", axisDef: { kind: "global", axis: "Z" }, mode: "new" },
  ];
  const ids: string[] = [];
  sectionRadii(count, o.firstGap).forEach((r, i) => {
    const q = sectionQuad(r, depth);
    const id = `sec${String(i + 1).padStart(2, "0")}`;
    ids.push(id);
    features.push({
      id,
      name: `Průřez ${i + 1}`,
      type: "sketch",
      plane: { kind: "custom", origin: [r * n[0], r * n[1], 0], normal: n, xDir, label: "Průřez" },
      entities: q.map((a, k) => ({ id: `e${k + 1}`, type: "line" as const, a, b: q[(k + 1) % 4] })),
    } as Feature);
  });
  features.push({ id: "blade", name: "Lopatka", type: "loft", sketchIds: ids, ruled: o.ruled ?? false, mode: o.mode ?? "add" } as Feature);
  if ((o.blades ?? 0) > 1) features.push({ id: "blades", name: "Pole lopatek", type: "pattern", featureId: "blade", kind: "circular", count: o.blades!, angle: 360, axis: "Z", center: [0, 0, 0] } as Feature);
  return { app: "mnastrojarna-cad", version: 2, name: "Náboj s lopatkou", material: "ocel", features } as unknown as CadDoc;
}
