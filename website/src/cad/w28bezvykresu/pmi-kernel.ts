/** Tolerance do STEP ve vlákně jádra (BD28-06): plochy modelu z tělesa, zápis údajů a porovnání souboru s plánem. */
import type { FaceLite } from "../agent";
import { entityInfo } from "../inspect";
import type { CadDoc } from "../types";
import { faceShape } from "./face-shape";
import type { PmiStats } from "./pmi-check";
import { carriesPmi, planKeys, pmiPlan } from "./pmi-plan";
import { readPmi } from "./pmi-read";
import { addPmi } from "./pmi-step";

type Body = Parameters<typeof entityInfo>[0];

const lite = new WeakMap<object, FaceLite[]>();
/** popis ploch tělesa; export STEP ho čte dvakrát (zápis a očekávané údaje) a u desky s 1000 dírami trvá 4 s (RZ28-08) */
export function liteFaces(sh: Body): FaceLite[] {
  let l = lite.get(sh);
  if (!l) lite.set(sh, (l = readFaces(sh)));
  return l;
}
function readFaces(sh: Body): FaceLite[] {
  const lists = { faces: sh.faces, edges: sh.edges };
  return lists.faces.map((f, index) => {
    const info = entityInfo(sh, { kind: "face", index }, undefined, lists);
    return { index, planar: info.surface === "PLANE", normal: info.normal, center: info.center, area: info.area, surface: info.surface, ...faceShape(f, info) };
  });
}

/** soubor s údaji; díl bez údajů vrátí tytéž bajty */
export function stepWithPmi(doc: CadDoc, bytes: Uint8Array, body: Body): Uint8Array {
  if (!carriesPmi(doc)) return bytes;
  const faces = liteFaces(body);
  return addPmi(bytes, pmiPlan(doc, faces), faces.length).bytes;
}

/** co má soubor nést podle modelu – z tělesa, dokud je v paměti; porovnání dodělá `pmiStats` nad bajty souboru */
export function pmiExpected(doc: CadDoc, body: Body): { keys: ReturnType<typeof planKeys>; lost: string[] } | null {
  if (!carriesPmi(doc)) return null;
  const p = pmiPlan(doc, liteFaces(body));
  const keys = planKeys(p);
  const lost = p.lost.map((m) => [m.label ? `datum ${m.label}` : "", m.tol, m.ra, ...(m.gtol ?? []).map((g) => `${g.symbol} ${g.value}`), m.text].filter(Boolean).join(" ") || m.id);
  return keys.length || lost.length ? { keys, lost } : null;
}
export function pmiStats(want: NonNullable<ReturnType<typeof pmiExpected>>, bytes: Uint8Array): PmiStats {
  const left = new Map<string, number>();
  for (const k of readPmi(bytes).keys) left.set(k, (left.get(k) ?? 0) + 1);
  const missing = want.keys.filter(({ key }) => {
    const n = left.get(key) ?? 0;
    left.set(key, n - 1);
    return n < 1;
  });
  const got = want.keys.length - missing.length;
  const text = want.keys.filter((k) => k.text && !missing.includes(k)).length;
  return { exact: got - text, text: want.keys.filter((k) => k.text && !missing.includes(k)).map((k) => k.key), missing: missing.map((k) => k.key), lost: want.lost };
}
