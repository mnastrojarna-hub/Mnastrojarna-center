/**
 * Ověřené sjednocení šablonování s tělesem (vlna 25, A02).
 *
 * Příčina (sonda na syntetickém náboji s lopatkou, `w25geo/hub-blade-synth.ts`, a na diagnostickém vstupu z auditu):
 * 1. Samotné sjednocení (BRepAlgoAPI_Fuse) dá platné těleso, ale sjednocení souplošných ploch po operaci
 *    (`SimplifyResult` / ShapeUpgrade_UnifySameDomain v `fastbool.ts`) slije kusy B-spline boční plochy lopatky rozdělené
 *    průnikem s nábojem zpět do jedné plochy, jejíž hranice (průsečnice s nábojem) od ní leží dál, než dovoluje tolerance
 *    hrany → přesná kontrola: vadná plocha, plášť i těleso.
 * 2. Výchozí hladké šablonování mnoha profilů je APROXIMACE (stupeň až 8, málo uzlů): plocha neprochází všemi profily
 *    (u dvou blízkých, tvarem velmi odlišných profilů až o desetiny mm) a v krátkém úseku je silně zkřivená. Kde se taková
 *    plocha protíná s téměř souběžnou plochou náboje, jádro průsečnice nenajde vůbec (průnik 0 mm³, sjednocení neplatné).
 *    Plocha nižšího stupně (SetMaxDegree) profily INTERPOLUJE – prochází jimi přesně – a sjednocení projde.
 *
 * Postup: kandidáti v pořadí (1) obvyklé sjednocení, (2) bez sjednocení ploch, (3) s tolerancí; u hladkého šablonování pak
 * tytéž kroky s interpolační plochou (nejvyšší stupeň 5, pak 2). Každý kandidát se ověří: přesná kontrola BRepCheck,
 * počet těles a objem = těleso + Σ (nástroj − těleso), přičemž (nástroj − těleso) + (nástroj ∩ těleso) = nástroj.
 * Nevyhoví-li nic, prvek se odmítne s konkrétním místem (vadné plochy, úsek mezi profily) a těleso zůstane v posledním
 * platném stavu. Interpolace mění plochu lopatky (jen směrem k zadaným profilům) – vždy se ohlásí ⚠ s odchylkou.
 */
import * as r from "replicad";
import { booleanOnce, baseFuzzy, fuseAll } from "../fastbool";
import { sizeOf } from "../fastbox";
import { countSub, exactCheck } from "../check";
import { tr } from "../i18n";
import { noteFeatureWarning } from "../feature-notes";
import type { Feature } from "../types";
import type { FeatCtx } from "./registry";
import { noteBug } from "../w28hlaseni/quiet";
import { splineMass } from "../w28motor/spline-mass";

type Shape = r.Shape3D;
type LoftF = Extract<Feature, { type: "loft" }>;
type OC = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** do kolika ploch tělesa se sjednocení ověřuje (nad mezí se postupuje jako dřív – kontrola stavby / `kontrola přesně`) */
export const JOIN_VERIFY_FACES = 3000;

const free = (s: unknown) => {
  try {
    (s as { delete?: () => void } | null)?.delete?.();
  } catch (bug0) {
    noteBug(bug0, "loft-join.free");
    /* uvolněno */
  }
};

/** objem objemových těles s přesností integrace 1e-7 (relativně); bez přesné varianty v jádře obvyklý výpočet */
export function preciseVolume(shape: r.AnyShape): number {
  const o = r.getOC() as OC;
  const ex = new o.TopExp_Explorer(shape.wrapped, o.TopAbs_ShapeEnum.TopAbs_SOLID, o.TopAbs_ShapeEnum.TopAbs_SHAPE);
  let v = 0;
  const own = (s: unknown) => splineMass({ wrapped: s })?.volume; // plochy z hladkých křivek jádro integruje nepřesně (MO28-15)
  try {
    for (; ex.More(); ex.Next()) {
      const fine = own(ex.Current());
      if (fine !== undefined) {
        v += Math.abs(fine);
        continue;
      }
      const gp = new o.GProp_GProps();
      try {
        try {
          o.BRepGProp.VolumeProperties(ex.Current(), gp, 1e-7, false, false);
        } catch {
          o.BRepGProp.VolumeProperties(ex.Current(), gp, false, false, false);
        }
        v += Math.abs(gp.Mass());
      } finally {
        gp.delete();
      }
    }
  } finally {
    ex.delete();
  }
  return v;
}

export type UnionVerdict = {
  ok: boolean;
  /** přesná kontrola BRepCheck výsledku */
  valid: boolean;
  badFaceIds?: number[];
  badEdgeIds?: number[];
  volume: number;
  /** očekávaný objem: těleso + Σ (nástroj − těleso) */
  expected: number;
  /** přidaný objem (nástroje mimo těleso) */
  added: number;
  /** průnik nástrojů s tělesem (Σ nástroj ∩ těleso) */
  overlap: number;
  solids: number;
  /** proč kandidát neprošel (prázdné = prošel) */
  why: string;
};

const mm3 = (v: number) => (Math.round(v * 100) / 100).toString();

/** část nástrojů mimo těleso a jejich průnik s tělesem (dvě nezávislé operace) – počítá se jednou pro sadu nástrojů */
type ToolSplit = { added: number; overlap: number; toolSum: number; why: string[] };
function splitTools(body: Shape, tools: Shape[]): ToolSplit {
  const why: string[] = [];
  let out: Shape | null = null;
  let cm: Shape | null = null;
  // kopie pole se mohou navzájem překrývat: nejdřív jejich sjednocení (překryv kopií se nesmí započítat dvakrát)
  let merged: Shape | null = null;
  try {
    merged = tools.length > 1 ? booleanOnce("Fuse", tools[0], tools.slice(1), 0) : null;
  } catch {
    merged = null;
  }
  const group = merged ? [merged] : tools;
  const toolSum = group.reduce((n, t) => n + preciseVolume(t), 0);
  try {
    // všechny nástroje jednou operací: části nástrojů mimo těleso
    out = groupOp("Cut", group, body);
    const added = preciseVolume(out);
    // průnik zvlášť jen u jednoho nástroje (u kopií pole by zdvojnásobil čas – stačí, že přidaná část není větší než nástroje)
    cm = tools.length === 1 ? groupOp("Common", group, body) : null;
    const overlap = cm ? preciseVolume(cm) : Math.max(0, toolSum - added);
    if (added > toolSum + 2e-3 * toolSum + 1e-6 || (cm && Math.abs(added + overlap - toolSum) > 2e-3 * toolSum + 1e-6)) why.push(tr("nástroj mimo těleso {0} mm³ + průnik {1} mm³ ≠ nástroj {2} mm³ (jádro průnik nenašlo celý)", mm3(added), mm3(overlap), mm3(toolSum)));
    return { added, overlap, toolSum, why };
  } catch {
    return { added: NaN, overlap: NaN, toolSum, why: [tr("průnik nástroje s tělesem nejde spočítat")] };
  } finally {
    free(out);
    free(cm);
    free(merged);
  }
}

/** booleovská operace se skupinou objektů (nástroje) a jedním nástrojem (těleso), bez sjednocení ploch */
function groupOp(kind: "Cut" | "Common", objects: Shape[], tool: Shape): Shape {
  const o = r.getOC() as OC;
  const b = new o[`BRepAlgoAPI_${kind}`]();
  const args = new o.NCollection_List_TopoDS_Shape();
  const tl = new o.NCollection_List_TopoDS_Shape();
  try {
    for (const x of objects) args.Append(x.wrapped);
    tl.Append(tool.wrapped);
    b.SetArguments(args);
    b.SetTools(tl);
    b.Build();
    const raw = b.Shape();
    try {
      return r.cast(raw) as unknown as Shape;
    } finally {
      raw.delete();
    }
  } finally {
    b.Clear();
    b.delete();
    args.delete();
    tl.delete();
  }
}

/**
 * Ověření sjednocení `body ∪ tools = result` z geometrie: přesná kontrola, počet těles, objem proti součtu objemů
 * (nástroj − těleso) a soudržnost dvojice operací (nástroj − těleso) + (nástroj ∩ těleso) = nástroj u každého nástroje.
 * Neplatný výsledek se odmítne hned (objemové operace se pro něj nepočítají).
 */
export function checkUnion(body: Shape, tools: Shape[], result: Shape, vBody = preciseVolume(body), split?: () => ToolSplit): UnionVerdict {
  const ec = exactCheck(result);
  const solids = countSub(result, "SOLID");
  const volume = preciseVolume(result);
  const ids = { ...(ec.badFaceIds?.length ? { badFaceIds: ec.badFaceIds } : {}), ...(ec.badEdgeIds?.length ? { badEdgeIds: ec.badEdgeIds } : {}) };
  if (!ec.valid) return { ok: false, valid: false, ...ids, volume, expected: NaN, added: NaN, overlap: NaN, solids, why: tr("přesná kontrola: {0} vadných ploch", ec.badFaces) };
  const sp = split ? split() : splitTools(body, tools);
  const why = [...sp.why];
  const expected = vBody + sp.added;
  const tol = 2e-3 * sp.toolSum + 1e-7 * vBody + 1e-6;
  if (Math.abs(volume - expected) > tol) why.push(tr("objem {0} mm³, očekáváno {1} mm³ (těleso + přidaná část)", mm3(volume), mm3(expected)));
  const maxSolids = countSub(body, "SOLID") + tools.length;
  if (solids < 1 || solids > maxSolids) why.push(tr("počet těles {0}", solids));
  return { ok: !why.length, valid: true, ...ids, volume, expected, added: sp.added, overlap: sp.overlap, solids, why: why.join("; ") };
}

export type JoinAttempt = { how: string; verdict: UnionVerdict | null; error?: string };
export type JoinResult = { shape: Shape; how: string; method: number; verdict: UnionVerdict; attempts: JoinAttempt[] } | { shape: null; attempts: JoinAttempt[]; best: { shape: Shape | null; verdict: UnionVerdict | null } };

/** postup sjednocení: popis + výpočet */
export type JoinMethod = { how: string; run: (body: Shape, tools: Shape[]) => Shape };
/** postupy sjednocení v pořadí zkoušení */
const DEFAULT_METHODS: JoinMethod[] = [
  { how: "sjednocení", run: (b, t) => (t.length === 1 ? b.fuse(t[0]) : fuseAll(b, t)) },
  { how: "sjednocení bez slití ploch", run: (b, t) => booleanOnce("Fuse", b, t, 0) },
  { how: "sjednocení s tolerancí", run: (b, t) => booleanOnce("Fuse", b, t, Math.max(baseFuzzy(sizeOf(b)), 1e-5)) },
];
let METHODS: JoinMethod[] = DEFAULT_METHODS;
/** Jen pro testy: náhradní postupy sjednocení (`null` = výchozí). Vrací předchozí. */
export function setJoinMethods(ms: JoinMethod[] | null): JoinMethod[] {
  const before = METHODS;
  METHODS = ms ?? DEFAULT_METHODS;
  return before;
}

/**
 * Ověřené sjednocení tělesa s nástroji: první kandidát, který projde `checkUnion`. Selže-li vše, vrátí pokusy a nejlepší
 * neúspěšný výsledek (pro hlášení místa vady); volající ho uvolní.
 */
export function verifiedUnion(body: Shape, tools: Shape[], label = "", first = 0): JoinResult {
  const attempts: JoinAttempt[] = [];
  const vBody = preciseVolume(body);
  let split: ToolSplit | null = null;
  const lazySplit = () => (split ??= splitTools(body, tools));
  let best: { shape: Shape | null; verdict: UnionVerdict | null } = { shape: null, verdict: null };
  // nejdřív postup, který prošel u zdroje (pole kopií), pak ostatní v obvyklém pořadí
  const order = [first, ...METHODS.map((_, i) => i).filter((i) => i !== first)].filter((i) => i >= 0 && i < METHODS.length);
  for (const mi of order) {
    const m = METHODS[mi];
    const how = label ? `${label}: ${tr(m.how)}` : tr(m.how);
    let res: Shape | null = null;
    try {
      res = m.run(body, tools);
    } catch (e) {
      attempts.push({ how, verdict: null, error: e instanceof Error ? e.message : String(e) });
      continue;
    }
    const v = checkUnion(body, tools, res, vBody, lazySplit);
    attempts.push({ how, verdict: v });
    if (v.ok) {
      if (best.shape) free(best.shape);
      return { shape: res, how, method: mi, verdict: v, attempts };
    }
    if (!best.shape) best = { shape: res, verdict: v };
    else free(res);
  }
  return { shape: null, attempts, best };
}

/** nejvyšší vzdálenost bodů profilů (9 bodů na hranu) od ploch nástroje – jak přesně plocha prochází profily */
export function profileDeviation(tool: Shape, sections: r.Wire[]): { max: number; at: number } {
  const o = r.getOC() as OC;
  const faces = r.makeCompound(tool.faces);
  let max = 0;
  let at = 0;
  try {
    sections.forEach((w, i) => {
      for (const e of w.edges) {
        for (let k = 0; k <= 8; k++) {
          const p = e.pointAt(k / 8);
          const v = r.makeVertex([p.x, p.y, p.z]);
          const d = new o.BRepExtrema_DistShapeShape();
          try {
            d.LoadS1(v.wrapped);
            d.LoadS2(faces.wrapped);
            d.Perform();
            if (d.IsDone() && d.Value() > max) {
              max = d.Value();
              at = i;
            }
          } finally {
            d.delete();
            v.delete();
            p.delete();
          }
        }
        e.delete();
      }
    });
  } finally {
    faces.delete();
  }
  return { max, at };
}

/** úsek mezi profily nejblíž středu vadných ploch (číslování profilů od 1) */
function placeOf(result: Shape, v: UnionVerdict, sections: r.Wire[]): string {
  const ids = v.badFaceIds ?? [];
  const faces = result.faces;
  try {
    const bad = ids.map((i) => faces[i - 1]).filter(Boolean);
    const cs = sections.map((w) => {
      const [[x0, y0, z0], [x1, y1, z1]] = w.boundingBox.bounds;
      return [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    });
    const parts: string[] = [];
    for (const f of bad.slice(0, 3)) {
      const [[x0, y0, z0], [x1, y1, z1]] = f.boundingBox.bounds;
      const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
      let k = 0;
      let dk = Infinity;
      cs.forEach((q, i) => {
        const d = Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]);
        if (d < dk) {
          dk = d;
          k = i;
        }
      });
      parts.push(tr("plocha F{0} u profilu {1} (střed vady [{2}])", faces.indexOf(f) + 1, k + 1, c.map((x) => Math.round(x * 10) / 10).join("; ")));
    }
    if (!parts.length && v.badEdgeIds?.length) parts.push(tr("hrany E{0}", v.badEdgeIds.slice(0, 5).join(", E")));
    return parts.join(", ");
  } finally {
    faces.forEach((f) => f.delete());
  }
}

/**
 * Přidání šablonování k tělesu jako ověřené jedno těleso. `rebuild(maxDegree)` postaví týž nástroj s interpolační plochou,
 * `sections()` vrátí obrysy profilů (měření odchylky). Vrací `null`, když se ověření nepoužije (velké nebo už neplatné
 * těleso – postup jako dřív, rozhodne kontrola stavby). Když nevyhoví žádný kandidát, vyhodí chybu s místem vady.
 */
export function joinLoftAdd(f: LoftF, ctx: FeatCtx, tool: Shape, o: { rebuild: (maxDegree: number) => Shape; sections: () => r.Wire[] }): { shape: Shape; tool: Shape; method: number } | null {
  const body = ctx.body;
  if (!body || countSub(body, "SOLID") < 1 || countSub(body, "FACE") > JOIN_VERIFY_FACES) return null;
  if (!exactCheck(body).valid) return null; // těleso už neplatné – ověření sjednocení nemá s čím porovnat
  const all: JoinAttempt[] = [];
  const first = verifiedUnion(body, [tool]);
  all.push(...first.attempts);
  if (first.shape) return { shape: first.shape, tool, method: first.method };
  const firstBest = first.best;
  const smooth = !f.ruled && !f.closed && !f.centerlineId && !f.guideIds?.length && f.sketchIds.length >= 3;
  if (smooth) {
    let sections: r.Wire[] = [];
    try {
      sections = o.sections();
    } catch {
      sections = [];
    }
    const dev0 = sections.length ? profileDeviation(tool, sections) : null;
    for (const deg of [5, 2]) {
      let alt: Shape | null = null;
      try {
        alt = o.rebuild(deg);
      } catch (e) {
        all.push({ how: tr("interpolace stupně {0}", deg), verdict: null, error: e instanceof Error ? e.message : String(e) });
        continue;
      }
      const j = verifiedUnion(body, [alt], tr("interpolace stupně {0}", deg));
      all.push(...j.attempts);
      if (j.shape) {
        const dev1 = sections.length ? profileDeviation(alt, sections) : null;
        noteFeatureWarning(
          tr(
            "Hladké šablonování přepočteno tak, aby procházelo všemi profily přesně (odchylka {0} mm): výchozí aproximace se od profilu {1} odchylovala o {2} mm a sjednocení s tělesem neprošlo kontrolou. Sjednocení ověřeno: přesná kontrola platná, přidaný objem {3} mm³.",
            dev1 ? fmtDev(dev1.max) : "?",
            dev0 ? dev0.at + 1 : "?",
            dev0 ? fmtDev(dev0.max) : "?",
            mm3(j.verdict.added),
          ),
        );
        sections.forEach((w) => w.delete());
        if (firstBest.shape) free(firstBest.shape);
        if (j.shape !== alt) free(tool);
        return { shape: j.shape, tool: alt, method: j.method };
      }
      if (j.best.shape) free(j.best.shape);
      free(alt);
    }
    try {
      throw new Error(failText(firstBest, all, sections));
    } finally {
      sections.forEach((w) => w.delete());
      if (firstBest.shape) free(firstBest.shape);
    }
  }
  try {
    throw new Error(failText(firstBest, all, []));
  } finally {
    if (firstBest.shape) free(firstBest.shape);
  }
}

const fmtDev = (d: number) => (d < 1e-6 ? "< 0,000001" : (Math.round(d * 1e4) / 1e4).toString().replace(".", ","));

function failText(best: { shape: Shape | null; verdict: UnionVerdict | null }, attempts: JoinAttempt[], sections: r.Wire[]): string {
  const v = best.verdict;
  const place = best.shape && v ? placeOf(best.shape, v, sections) : "";
  return tr(
    "Šablonování nejde přidat k tělesu jako jedno platné těleso – vyzkoušeno {0} postupů ({1}). Nejlepší výsledek: {2}{3}. Prvek odmítnut, těleso zůstalo v posledním platném stavu (vraťte se o krok zpět, nebo upravte profily v uvedeném místě – např. větší přesah kořene do tělesa nebo vzdálenější sousední profily) a chybu nahlaste.",
    attempts.length,
    attempts.map((a) => a.how).join(", "),
    v ? v.why : (attempts[0]?.error ?? tr("jádro nevrátilo těleso")),
    place ? tr("; místo: {0}", place) : "",
  );
}

/**
 * Pole nástroje přidaného ověřeným sjednocením (pole lopatek): kopie se přidají ověřeně stejnými postupy. Selže-li vše,
 * chyba s místem vady – těleso zůstane v posledním platném stavu.
 */
export function joinCopies(body: Shape, copies: Shape[], method = 0): Shape {
  const j = verifiedUnion(body, copies, "", method);
  if (j.shape) return j.shape;
  try {
    throw new Error(
      tr(
        "Pole nejde přidat k tělesu jako jedno platné těleso – vyzkoušeno {0} postupů ({1}). Nejlepší výsledek: {2}{3}. Pole odmítnuto, těleso zůstalo v posledním platném stavu; chybu nahlaste.",
        j.attempts.length,
        j.attempts.map((a) => a.how).join(", "),
        j.best.verdict ? j.best.verdict.why : (j.attempts[0]?.error ?? tr("jádro nevrátilo těleso")),
        j.best.shape && j.best.verdict ? tr("; místo: {0}", placeOf(j.best.shape, j.best.verdict, [])) : "",
      ),
    );
  } finally {
    if (j.best.shape) free(j.best.shape);
  }
}
