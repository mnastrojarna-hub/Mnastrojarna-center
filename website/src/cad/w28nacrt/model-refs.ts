/**
 * NA28-01: skica navázaná na model. Skicář ukazuje hrany modelu jako pomocné entity s id `model:…`; jakmile se na některou
 * odkáže vazba nebo kóta, vloží se do skici jako pomocná čára s vazbou „Pevně“ a odkazem na hranu (`from`). Stavba pak při
 * každé změně modelu entitu posune za hranou a skicu znovu vyřeší. Bez jádra – jen čísla.
 */
import { noteBug } from "../w28hlaseni/quiet";
import { tr } from "../i18n";
import { paramsOf, solveSketch } from "../sketch-solver";
import { uid, type EdgeLink, type Feature, type SketchConstraint, type SketchDim, type SketchEntity, type SketchPlane, type SketchRef } from "../types";

type SketchF = Extract<Feature, { type: "sketch" }>;
type Strip<T> = T extends unknown ? Omit<T, "id" | "from" | "construction" | "autoClose"> : never;
export type BareEntity = Strip<SketchEntity>;
export type ModelEdge = { link: EdgeLink; entity: BareEntity; flat: boolean };

const PREFIX = "model:";
export const isModelId = (id: string) => id.startsWith(PREFIX);
export const modelId = (l: EdgeLink) => `${PREFIX}${l.body ?? ""}#${l.index}`;
export const modelEntity = (m: ModelEdge): SketchEntity => ({ ...m.entity, id: modelId(m.link), construction: true, from: m.link }) as SketchEntity;

const fixes = (c: SketchConstraint, id: string) => c.type === "fixed" && c.refs[0]?.e === id && (c.refs[0].k === "self" || c.refs[0].k === "p");
/** entita drží hranu modelu: má odkaz i vazbu „Pevně“ (odebráním vazby se od modelu odpojí) */
export const isLinked = (e: SketchEntity, cons: readonly SketchConstraint[] = []) => !!e.from && cons.some((c) => fixes(c, e.id));

export const fixedWhole = (e: SketchEntity): SketchConstraint => ({ id: uid(), type: "fixed", refs: [{ e: e.id, k: e.type === "point" ? "p" : "self" }], value: paramsOf(e) });

/** Odkazy na hrany modelu ve vazbách a kótách nahradí odkazy na entity skici; chybějící vloží (pomocná čára + „Pevně“). */
export function adoptModel(
  s: { entities: SketchEntity[]; constraints: SketchConstraint[]; dims: SketchDim[] },
  model: ReadonlyMap<string, SketchEntity>,
): { entities: SketchEntity[]; constraints: SketchConstraint[]; dims: SketchDim[] } {
  const used = new Set([...s.constraints, ...s.dims].flatMap((x) => x.refs.map((r) => r.e)).filter(isModelId));
  if (!used.size) return s;
  const have = new Map(s.entities.filter((e) => isLinked(e, s.constraints)).map((e) => [modelId(e.from!), e.id]));
  const add: SketchEntity[] = [];
  const cons: SketchConstraint[] = [];
  for (const id of used) {
    const m = model.get(id);
    if (!m || have.has(id)) continue;
    const e = { ...m, id: uid() } as SketchEntity;
    add.push(e);
    cons.push(fixedWhole(e));
    have.set(id, e.id);
  }
  const to = (r: SketchRef): SketchRef => (have.has(r.e) ? { ...r, e: have.get(r.e)! } : r);
  const map = <T extends { refs: SketchRef[] }>(xs: T[]): T[] => xs.map((x) => (x.refs.some((r) => isModelId(r.e)) ? { ...x, refs: x.refs.map(to) } : x));
  return { entities: [...s.entities, ...add], constraints: [...cons, ...map(s.constraints)], dims: map(s.dims) };
}

const TOL = 1e-6;
/** oblouk téže hrany může mít po přestavbě opačný směr – konce zůstanou přiřazené tak, jak je skica zná */
function oriented(old: SketchEntity, now: BareEntity): BareEntity {
  const d = (p: readonly number[], q: readonly number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  if (old.type === "line" && now.type === "line" && d(old.a, now.b) + d(old.b, now.a) < d(old.a, now.a) + d(old.b, now.b)) return { ...now, a: now.b, b: now.a };
  if (old.type === "arc" && now.type === "arc" && d(old.a, now.c) + d(old.c, now.a) < d(old.a, now.a) + d(old.c, now.c)) return { ...now, a: now.c, c: now.a };
  return now;
}

/** Posune navázané entity za hranami modelu a skicu znovu vyřeší. */
export function relinkSketch(f: SketchF, edge: (l: EdgeLink, plane: SketchPlane) => ModelEdge | null): { sketch: SketchF; changed: boolean; warnings: string[] } {
  const warnings: string[] = [];
  if (!f.entities.some((e) => e.from)) return { sketch: f, changed: false, warnings };
  let cons = f.constraints ?? [];
  let moved = false;
  let stamped = false;
  const entities = f.entities.map((e) => {
    if (!isLinked(e, cons)) return e;
    let m: ModelEdge | null = null;
    try {
      m = edge(e.from!, f.plane);
    } catch (err) {
      noteBug(err, "model-refs.edge");
      /* hrana zmizela – ohlásí se níže */
    }
    if (!m || m.entity.type !== e.type) {
      warnings.push(tr("Skica: hrana modelu, na kterou je navázaná čára, se změnila nebo zmizela – čára zůstala na posledním místě. Navažte ji znovu."));
      return e;
    }
    const next = { ...e, ...oriented(e, m.entity), from: m.link } as SketchEntity;
    const [p, q] = [paramsOf(e), paramsOf(next)];
    if (p.length === q.length && p.every((v, i) => Math.abs(v - q[i]) <= TOL)) {
      if (m.link.index === e.from!.index) return e;
      stamped = true;
      return { ...e, from: m.link };
    }
    moved = true;
    cons = cons.map((c) => (fixes(c, e.id) ? { ...c, value: q } : c));
    return next;
  });
  if (!moved) return { sketch: stamped ? { ...f, entities } : f, changed: stamped, warnings };
  const res = solveSketch(entities, cons, f.dims ?? []);
  if (!res.ok) warnings.push(tr("Skica: po změně modelu nejdou splnit všechny vazby a kóty k jeho hranám – zkontrolujte je."));
  return { sketch: { ...f, entities: res.entities, constraints: cons }, changed: true, warnings };
}
