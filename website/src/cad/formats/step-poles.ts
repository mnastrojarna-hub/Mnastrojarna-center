/**
 * Koule s okrajem přes pól při zápisu STEP (W27, nález „koule sjednocená se dvěma kroužky“).
 *
 * Proč: když okraj kulové plochy vede přesně pólem koule (kroužek, kapsa nebo díra s hranou v ose koule), má drát plochy
 * výběžek po švu k druhému pólu a zároveň vrchol v prvním. `reseamSpheres` takovou plochu přeskočí (šev nemá kam). Čtečka OCCT
 * pak při doplňování degenerovaných hran vybere doplněk plochy: koule Ø15 s kroužkem se načetla s objemem 569 místo
 * 2 336 mm³, se dvěma kroužky jako dvě tělesa. Model i 3D křivky v souboru jsou přitom přesné.
 *
 * Co se dělá: v textu STEP dostane taková plocha vlastní zápis téže koule s osou natočenou tak, aby oba póly i nultý poledník
 * ležely mimo okraj plochy; kusy starého švu z okraje vypadnou a hrany se na tuto plochu odkazují jen 3D křivkou (p-křivka je
 * podle normy nepovinná, šev koule čtečky doplňují samy). Poloměr, střed, 3D křivky, vrcholy a sousední plochy se nemění.
 */

/** záznam `#n = TYP(…);` v textu */
type Ent = { a: number; b: number; body: string };

const REF = /#(\d+)/g;
const refs = (s: string): number[] => [...s.matchAll(REF)].map((m) => Number(m[1]));

type V3 = [number, number, number];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: number[], b: number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: number[]): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const anyX = (z: number[]): V3 => unit(cross(z, Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
const TWO_PI = 2 * Math.PI;

/** osy nové koule: póly co nejdál od bodů okraje (jednotkové směry), nultý poledník v největší mezeře mezi nimi */
export function sphereFrame(pts: readonly V3[]): { z: V3; x: V3 } | null {
  let best: { score: number; z: V3; x: V3 } | null = null;
  const N = 400;
  for (let k = 0; k < N; k++) {
    const h = 1 - (k + 0.5) / N; // polokoule (osa ±z je stejná), zlatý úhel
    const f = k * 2.399963229728653;
    const z: V3 = [Math.sqrt(1 - h * h) * Math.cos(f), Math.sqrt(1 - h * h) * Math.sin(f), h];
    const clear = Math.min(...pts.map((p) => Math.acos(Math.min(1, Math.abs(dot(p, z))))));
    if (clear < 0.02) continue;
    const x0 = anyX(z);
    const y0 = cross(z, x0);
    const us = pts.map((p) => Math.atan2(dot(p, y0), dot(p, x0))).sort((a, b) => a - b);
    let gap = { w: 0, mid: 0 };
    us.forEach((u, i) => {
      const next = i + 1 < us.length ? us[i + 1] : us[0] + TWO_PI;
      if (next - u > gap.w) gap = { w: next - u, mid: (next + u) / 2 };
    });
    // přesnost dopočtu ve čtečce řídí hlavně odstup od pólů; mezera pro poledník stačí menší
    const score = Math.min(clear, gap.w * 3);
    if (best && score <= best.score) continue;
    const [c, s] = [Math.cos(gap.mid), Math.sin(gap.mid)];
    best = { score, z, x: unit([0, 1, 2].map((i) => c * x0[i] + s * y0[i])) };
  }
  return best;
}

/** Upraví zápis kulových ploch, jejichž okraj vede pólem a zároveň má výběžek po švu; bez takové plochy vrátí vstup. */
export function turnPoleSpheres(bytes: Uint8Array): Uint8Array {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  if (!text.includes("SPHERICAL_SURFACE")) return bytes;
  const ents = new Map<number, Ent>();
  let last = 0;
  for (const m of text.matchAll(/^#(\d+) = ((?:[^';]|'[^']*')*);/gm)) {
    ents.set(Number(m[1]), { a: m.index!, b: m.index! + m[0].length, body: m[2].replace(/\s*\n\s*/g, "") });
    last = Math.max(last, Number(m[1]));
  }
  const body = (id: number) => ents.get(id)?.body ?? "";
  const kind = (id: number, k: string) => body(id).startsWith(`${k}(`);
  const nums = (id: number) => (/\(([^()]*)\)\s*\)$/.exec(body(id))?.[1] ?? "").split(",").map(Number);
  const edits = new Map<number, string | null>();
  const added: string[] = [];
  const add = (b: string) => (added.push(`#${++last} = ${b};`), last);
  const triple = (v: number[]) => `('',(${v.map((x) => (Number.isInteger(x) ? `${x}.` : String(x).toUpperCase().replace(/^(-?\d+)E/, "$1.E"))).join(",")}))`;
  const vertexAt = (id: number) => nums(refs(body(id))[0]);
  /** smaže záznam se vším, co patří jen jemu (p-křivka má v zápisu OCCT vlastní definici i kontext); `keep` = plocha */
  const drop = (id: number, keep: number) => {
    if (id === keep || edits.get(id) === null || !ents.has(id)) return;
    edits.set(id, null);
    for (const x of refs(body(id))) drop(x, keep);
  };
  const frame = (id: number) => {
    const ax = refs(body(id));
    const O = nums(ax[0]);
    const Z = unit(nums(ax[1]));
    const X = ax[2] ? unit(nums(ax[2])) : anyX(Z);
    return { O, Z, X, Y: cross(Z, X) };
  };
  /** body 3D křivky hrany; u kružnice oblouk mezi vrcholy, u spline řídicí body (jen k volbě osy) */
  const sample = (cv: number, p: number[], q: number[]): number[][] => {
    if (kind(cv, "CIRCLE")) {
      const { O, X, Y } = frame(refs(body(cv))[0]);
      const R = Number(/,([^,()]*)\)$/.exec(body(cv))?.[1]);
      const at = (v: number[]) => Math.atan2(dot([0, 1, 2].map((k) => v[k] - O[k]), Y), dot([0, 1, 2].map((k) => v[k] - O[k]), X));
      const t0 = at(p);
      let dt = at(q) - t0;
      while (dt <= 1e-9) dt += TWO_PI;
      return Array.from({ length: 25 }, (_, i) => t0 + (dt * i) / 24).map((t) => [0, 1, 2].map((k) => O[k] + R * (Math.cos(t) * X[k] + Math.sin(t) * Y[k])));
    }
    return [p, ...refs(body(cv)).filter((x) => kind(x, "CARTESIAN_POINT")).map(nums), q];
  };
  for (const [face, e] of [...ents]) {
    if (!e.body.startsWith("ADVANCED_FACE(")) continue;
    const ids = refs(e.body);
    const surf = ids[ids.length - 1];
    if (!kind(surf, "SPHERICAL_SURFACE")) continue;
    const bounds = ids.slice(0, -1);
    const loops = bounds.map((b) => refs(body(b))[0]);
    if (loops.some((l) => !kind(l, "EDGE_LOOP"))) continue;
    const R = Number(/,([^,()]*)\)$/.exec(body(surf))?.[1]);
    const { O, Z } = frame(refs(body(surf))[0]);
    const isPole = (p: number[]) => [1, -1].some((s) => Math.hypot(...[0, 1, 2].map((k) => p[k] - O[k] - s * R * Z[k])) < 1e-6 * Math.max(1, R));
    type Use = { oe: number; edge: number; from: number; to: number };
    const uses: Use[][] = loops.map((l) =>
      refs(body(l)).map((oe) => {
        const edge = refs(body(oe))[0];
        const [a, b] = refs(body(edge));
        return /\.F\.\)$/.test(body(oe)) ? { oe, edge, from: b, to: a } : { oe, edge, from: a, to: b };
      }),
    );
    const seam = new Set(uses.flatMap((l) => l.map((u) => u.edge).filter((x, k, all) => all.indexOf(x) !== k)));
    const rest = uses.flat().filter((u) => !seam.has(u.edge));
    if (!seam.size || !rest.length || !rest.some((u) => isPole(vertexAt(u.from)))) continue; // bez výběžku po švu / okraj mimo póly
    // okraje bez švu: uzavřené smyčky podle vrcholů, pořadí z drátu
    const out: { flag: string; list: Use[] }[] = [];
    let closed = true;
    uses.forEach((l, i) => {
      const todo = l.filter((u) => !seam.has(u.edge));
      const flag = /\.F\.\)$/.test(body(bounds[i])) ? ".F." : ".T.";
      while (todo.length) {
        const list = [todo.shift()!];
        while (list[list.length - 1].to !== list[0].from) {
          const k = todo.findIndex((u) => u.from === list[list.length - 1].to);
          if (k < 0) {
            closed = false;
            return;
          }
          list.push(...todo.splice(k, 1));
        }
        out.push({ flag, list });
      }
    });
    if (!closed) continue;
    const curveOf = (edge: number) => {
      const cv = refs(body(edge))[2];
      return /^(?:SURFACE|SEAM)_CURVE\(/.test(body(cv)) ? refs(body(cv))[0] : cv;
    };
    const pts = rest.flatMap((u) => {
      const [a, b] = refs(body(u.edge));
      const fwd = !/\.F\.\)$/.test(body(u.edge));
      return sample(curveOf(u.edge), vertexAt(fwd ? a : b), vertexAt(fwd ? b : a)).map((p) => unit([0, 1, 2].map((k) => p[k] - O[k])));
    });
    const ax = sphereFrame(pts);
    if (!ax) continue;
    const place = add(`AXIS2_PLACEMENT_3D('',#${refs(body(refs(body(surf))[0]))[0]},#${add(`DIRECTION${triple(ax.z)}`)},#${add(`DIRECTION${triple(ax.x)}`)})`);
    const ns = add(body(surf).replace(/#\d+/, `#${place}`));
    const nb = out.map((w) => add(`FACE_BOUND('',#${add(`EDGE_LOOP('',(${w.list.map((u) => `#${u.oe}`).join(",")}))`)},${w.flag})`));
    edits.set(face, e.body.replace(/\((#\d+(?:,#\d+)*)\),#\d+/, `(${nb.map((x) => `#${x}`).join(",")}),#${ns}`));
    // p-křivky na staré kouli: pryč, zůstává 3D křivka (a p-křivka sousední plochy)
    for (const u of rest) {
      const eb = edits.get(u.edge) ?? body(u.edge);
      const cv = refs(eb)[2];
      const cb = edits.get(cv) ?? body(cv);
      if (!/^(?:SURFACE|SEAM)_CURVE\(/.test(cb)) continue;
      const [c3, ...pcs] = refs(cb);
      const mine = pcs.filter((p) => kind(p, "PCURVE") && refs(body(p))[0] === surf);
      if (!mine.length) continue;
      for (const p of mine) drop(p, surf);
      const other = pcs.filter((p) => !mine.includes(p));
      if (other.length) edits.set(cv, `SURFACE_CURVE('',#${c3},(${other.map((p) => `#${p}`).join(",")}),.PCURVE_S1.)`);
      else {
        edits.set(cv, null);
        edits.set(u.edge, eb.replace(`#${cv},`, `#${c3},`));
      }
    }
  }
  if (!added.length) return bytes;
  const wrap = (s: string) => s.replace(/(.{1,70},)(?=.)/g, "$1\n  ");
  const parts: string[] = [];
  let at = 0;
  for (const [id, b] of [...edits].sort((x, y) => ents.get(x[0])!.a - ents.get(y[0])!.a)) {
    const e = ents.get(id)!;
    parts.push(text.slice(at, e.a));
    if (b !== null) parts.push(`#${id} = ${wrap(b)};`);
    at = b === null && text[e.b] === "\n" ? e.b + 1 : e.b;
  }
  const end = text.lastIndexOf("ENDSEC;");
  parts.push(text.slice(at, end), added.map(wrap).join("\n"), "\n", text.slice(end));
  const out = parts.join("");
  const u8 = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) u8[i] = out.charCodeAt(i);
  return u8;
}
