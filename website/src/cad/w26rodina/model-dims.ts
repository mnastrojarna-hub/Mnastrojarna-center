/**
 * Přepis rozměru kóty na výkrese (R26-03): výkres sám model nemění, program se zeptá. Tady se najde, který rozměr modelu kótu
 * řídí: parametry prvků (rozměr kvádru, hloubka, průměr díry…) a řídicí kóty skic se stejnou hodnotou. Víc shod = vybírá člověk,
 * žádná = rozměr je v modelu složený z více hodnot a mění se v modelu. Čisté funkce bez prohlížeče.
 */
import { describeDim, solveSketchFeature } from "../agent-sketch";
import { tr } from "../i18n";
import { VAR_NAME, getPath, resolveDoc, setPath } from "../params";
import type { CadDoc, Feature } from "../types";

export type DimKindIn = "aligned" | "horizontal" | "vertical" | "diameter" | "radius" | "angle";
export type ModelDim = {
  featureId: string;
  path: string;
  /** „Vysunutí 1 – délka“ */
  label: string;
  /** poměr parametru k hodnotě na výkrese (poloměr v modelu × průměr na výkrese = 0,5) */
  ratio: number;
  /** rozměr řídí proměnná */
  variable?: string;
};

const EPS = 5e-4;
/** průměry a poloměry; ostatní klíče jsou délky */
const RADII = new Set(["radius", "radius1", "radius2", "r", "r2", "circleRadius"]);
const DIAMS = new Set(["diameter", "cbDiameter", "csDiameter", "outer", "inner", "wire"]);
const LENGTHS = new Set(["height", "distance", "thickness", "length", "depth", "cbDepth", "threadDepth", "spacing", "spacing2", "offset", "startLen", "endLen", "setback", "width", "d", "d2", "d3"]);
const ANGLES = new Set(["angle", "angle2", "tipAngle", "csAngle", "draftAngle", "rotateAngle"]);

const keyText = (k: string, path: string): string => {
  if (path.startsWith("size.")) return tr("rozměr {0}", "XYZ"[Number(path.slice(5))] ?? "");
  if (k === "cbDiameter" || k === "csDiameter") return tr("průměr zahloubení");
  if (k === "cbDepth") return tr("hloubka zahloubení");
  if (RADII.has(k)) return tr("poloměr");
  if (DIAMS.has(k)) return tr("průměr");
  if (ANGLES.has(k)) return tr("úhel");
  if (k === "height") return tr("výška");
  if (k === "depth" || k === "threadDepth") return tr("hloubka");
  if (k === "thickness") return tr("tloušťka");
  if (k === "spacing" || k === "spacing2") return tr("rozteč");
  if (k === "offset") return tr("odsazení");
  return tr("délka");
};

/** poměr parametru k hodnotě kóty, nebo null (nesedí druh nebo hodnota) */
function ratioOf(k: string, isSize: boolean, v: number, kind: DimKindIn, want: number): number | null {
  const near = (a: number, b: number) => Math.abs(Math.abs(a) - b) < EPS;
  if (kind === "angle") return ANGLES.has(k) && near(v, want) ? Math.sign(v) || 1 : null;
  const sign = v < 0 ? -1 : 1;
  if (RADII.has(k)) return kind === "radius" ? (near(v, want) ? sign : null) : near(v * 2, want) ? sign / 2 : null;
  if (DIAMS.has(k)) return kind === "radius" ? (near(v / 2, want) ? sign * 2 : null) : near(v, want) ? sign : null;
  return kind !== "diameter" && kind !== "radius" && (isSize || LENGTHS.has(k)) && near(v, want) ? sign : null;
}

/** rozměry modelu, které mají hodnotu kóty */
export function modelDims(doc: CadDoc, kind: DimKindIn, value: number): ModelDim[] {
  if (doc.kind === "assembly" || doc.kind === "draft" || !(value > 0)) return [];
  const out: ModelDim[] = [];
  const now = resolveDoc(doc).doc;
  const add = (f: Feature, path: string, label: string, ratio: number) => {
    const expr = doc.bindings?.[`${f.id}:${path}`]?.replace(/^\s*=/, "").trim();
    if (expr === undefined) return void out.push({ featureId: f.id, path, label, ratio });
    // výraz: změnit jde jen samotná proměnná s číslem, složený vzorec se mění v modelu
    const cfg = doc.configs?.find((c) => c.id === doc.activeConfig);
    if (VAR_NAME.test(expr) && !(cfg?.values && expr in cfg.values) && doc.variables?.some((x) => x.name === expr)) out.push({ featureId: f.id, path, label: `${label} (${tr("proměnná {0}", expr)})`, ratio, variable: expr });
  };
  for (const f of now.features) {
    if (f.suppressed || f.rolled) continue;
    if (f.type === "sketch") {
      const ents = new Map(f.entities.map((e) => [e.id, e]));
      (f.dims ?? []).forEach((d, i) => {
        if (!d.driving) return;
        const k = d.type === "radius" ? "radius" : d.type === "diameter" ? "diameter" : d.type === "angle" ? "angle" : "length";
        const r = ratioOf(k, false, d.value, kind, value);
        if (r !== null) add(f, `dims.${i}.value`, `${f.name} – ${describeDim(d, ents)}`, r);
      });
      continue;
    }
    const walk = (o: unknown, path: string) => {
      if (!o || typeof o !== "object") return;
      for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
        const p = path ? `${path}.${k}` : k;
        if (typeof v === "number") {
          const size = path === "size";
          const r = ratioOf(k, size, v, kind, value);
          if (r !== null) add(f, p, `${f.name} – ${keyText(k, p)}`, r);
        } else if (v && typeof v === "object" && !Array.isArray(v) ? true : k === "size" && Array.isArray(v)) walk(v, p);
      }
    };
    walk(f, "");
  }
  return out;
}

/** dokument s novou hodnotou rozměru; chyba = text (skica se s ní nevyřeší, výraz) */
export function setModelDim(doc: CadDoc, m: ModelDim, value: number): CadDoc {
  if (!(value > 0) || !Number.isFinite(value)) throw new Error(tr("Zadejte kladné číslo."));
  const v = value * m.ratio;
  if (m.variable) return { ...doc, variables: doc.variables?.map((x) => (x.name === m.variable ? { ...x, expr: String(v) } : x)) };
  return {
    ...doc,
    features: doc.features.map((f) => {
      if (f.id !== m.featureId) return f;
      const next = JSON.parse(JSON.stringify(f)) as Feature;
      if (getPath(next, m.path) === undefined || !setPath(next as unknown as Record<string, unknown>, m.path, v)) throw new Error(tr("Rozměr v modelu už není."));
      if (next.type !== "sketch") return next;
      const r = solveSketchFeature(next);
      if (!r.ok) throw new Error(tr("Skica „{0}“ se s rozměrem {1} nevyřeší.", next.name, String(value).replace(".", ",")));
      return r.feature;
    }),
  };
}
