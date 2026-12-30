/**
 * Vlna 25 kolo 5 (A21, body 1 a 3): model proti zadání Z GEOMETRIE – díry změřené na tělese (`měřit díry`), obálka tělesa
 * a prvky stromu. Čisté funkce; měření dodá `brief-op.ts` z jádra.
 *
 *  1) NESHODA (✗, předání BLOKOVÁNO) – rozměr, který zadání uvádí VÝSLOVNĚ, má model jinak:
 *     - obálka „Deska 80 × 50 × 10“ (jediný rozměr tělesa A × B × C bez Ø) ≠ rozměry tělesa,
 *     - „Talíř Ø120 × 12“ ≠ válec Ø120 modelu (jiná výška), „celková výška 32“ ≠ výška tělesa,
 *     - díra ze zadání: jiný průměr / poloha / roztečná kružnice / úhel první díry / hloubka (skrz × slepá), méně kusů,
 *       díra ze zadání v modelu chybí.
 *     Záměrná změna se zapsaným zdrojem (`kóta aN změna "10→12, …"`) neshodu ruší.
 *  3) DOPLNĚNO AGENTEM (K POTVRZENÍ) – prvek modelu, který zadání nezná, bez ohledu na hodnoty (i když jdou z čísel zadání
 *     dopočítat): díra jiného průměru, díra navíc, poloha / úhlová poloha díry, kterou zadání neuvádí, hloubka slepé díry
 *     mimo zadání, kapsa / drážka / výřez, zaoblení, sražení, skořepina, závit, o kterých zadání mlčí.
 * S předlohou (soupis kót) díry a prvky kontroluje protokol předlohy (R12) – zde jen díry, jejichž průměr předloha nemá.
 */
import { outerThread } from "../w28agenti/outer-thread";
import { usedSketch } from "../w28profil/chosen";
import { turnDirection } from "../w26m1/smer-natoceni";
import { pocketDepthFindings } from "../w25a21m/pocket-depth";
import { threadByName } from "../defaults";
import { tr } from "../i18n";
import type { MeasureCyl } from "../measure";
import type { Feature, Vec3 } from "../types";
import type { BriefFacts, BriefHole, BriefKind } from "./brief-facts";
import { symPositions } from "./brief-layout";
import { threadFindings } from "../w25a21d/brief-thread";
import { droppedHole } from "../w25a21h/brief-drop";
import { counterboreFindings, edgeFindings, partFindings, pocketFindings, tripleIsPart } from "../w25a21f/brief-part";

export type GeomFinding = { kind: "mismatch" | "added"; text: string };
export type ModelGeom = {
  holes: readonly MeasureCyl[];
  /** obálka tělesa [min, max] (null = těleso není) */
  bbox: [Vec3, Vec3] | null;
  features: readonly Feature[];
};
export type GeomCtx = {
  /** hodnota je odvoditelná ze zadání (role, brief-derive.ts) */
  derived: (v: number) => boolean;
  /** zapsané záměrné změny kót (z → na) */
  changes: readonly { from: number; to: number }[];
  /** průměry z předlohy (soupis kót) – díra s takovým průměrem má zdroj v předloze */
  sourceNums: readonly number[];
};

const fmt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const TOL = 0.011;
const eq = (a: number, b: number, t = TOL) => Math.abs(a - b) <= t;
const changed = (c: GeomCtx, want: number, got: number) => c.changes.some((x) => eq(x.from, want) && eq(x.to, got));

/** hlavní osa (0 X, 1 Y, 2 Z) a dvě souřadnice v rovině kolmé na ni */
function axisOf(h: MeasureCyl): 0 | 1 | 2 {
  const a = h.axis.map(Math.abs);
  return a[0] >= a[1] && a[0] >= a[2] ? 0 : a[1] >= a[2] ? 1 : 2;
}
const plane = (k: 0 | 1 | 2): [0 | 1 | 2, 0 | 1 | 2] => (k === 0 ? [1, 2] : k === 1 ? [0, 2] : [0, 1]);
function uv(h: MeasureCyl): { k: 0 | 1 | 2; u: number; v: number } {
  const k = axisOf(h);
  const p = h.entry ?? h.from;
  const [i, j] = plane(k);
  return { k, u: p[i], v: p[j] };
}

/** průměry modelu, které díra zadání připouští: Ø, u závitu vrták / jádro / jmenovitý / průchozí díra */
function diasOf(b: BriefHole): number[] {
  if (!b.thread) return [b.d, ...(b.alt ?? [])];
  const t = threadByName(b.thread);
  return t ? [t.d, t.tap, t.d - 1.0825 * t.pitch, t.clear] : [b.d];
}

/** díry zadání sloučené podle průměru */
function mergeHoles(hs: readonly BriefHole[]): BriefHole[] {
  const out: BriefHole[] = [];
  for (const h of hs) {
    const o = out.find((x) => eq(x.d, h.d) && x.thread === h.thread);
    if (!o) out.push({ ...h, pos: [...h.pos] });
    else {
      o.n = o.n !== null && h.n !== null ? o.n + h.n : null;
      o.pos.push(...h.pos);
      o.text += `; ${h.text}`;
      if (o.pcr === undefined) o.pcr = h.pcr;
      if (o.ang === undefined) o.ang = h.ang;
      o.center ||= h.center;
    }
  }
  return out;
}

const KIND_NAME = (k: BriefKind): string => (k === "pocket" ? tr("kapsa / drážka / výřez") : k === "fillet" ? tr("zaoblení") : k === "chamfer" ? tr("sražení") : k === "shell" ? tr("skořepina") : tr("závit"));

/** druh prvku stromu, který musí zadání znát (null = prvek se kontroluje jinak – díra měřením, těleso obálkou a čísly) */
function kindOf(f: Feature, all: readonly Feature[]): BriefKind | null {
  if (f.type === "fillet") return "fillet";
  if (f.type === "chamfer") return "chamfer";
  if (f.type === "shell") return "shell";
  if (f.type === "hole") return f.thread ? "thread" : null;
  const mode = (f as { mode?: string }).mode;
  if (mode !== "cut") return null;
  if (f.type === "cylinder") return null; // válcové odebrání = díra (měří se)
  if (f.type === "extrude" || f.type === "revolve") {
    const sk = usedSketch(all, f);
    // vysunutí kružnic = díry (měří se jako díry)
    if (f.type === "extrude" && sk && sk.entities.filter((e) => !e.construction).every((e) => e.type === "circle")) return null;
  }
  return "pocket";
}

/** nálezy geometrie modelu proti zadání (prázdné zadání = nic; volá se jen se zadáním) */
export function geomFindings(b: BriefFacts, g: ModelGeom, c: GeomCtx): GeomFinding[] {
  const out: GeomFinding[] = [];
  const mis = (text: string) => out.push({ kind: "mismatch", text });
  const add = (text: string) => out.push({ kind: "added", text });
  const size = g.bbox ? ([0, 1, 2] as const).map((k) => g.bbox![1][k] - g.bbox![0][k]) : null;
  const source = c.sourceNums.length > 0;

  // ── obálka „A × B × C“ (jediná trojice bez Ø) a „celková výška“
  const triples = b.tuples.filter((t) => t.vals.length === 3 && t.vals.every((x) => !x.dia));
  // kolo 9 (a21f): „deska 80 × 80 × 10, na ní sloupek …, celková výška 45“ – trojice je část dílu, ne obálka
  if (size && triples.length === 1 && tripleIsPart(triples[0].vals.map((x) => x.v), b.totalHeight)) out.push(...partFindings(triples[0].text, triples[0].vals.map((x) => x.v), g.features, size));
  else if (size && triples.length === 1) {
    // páruje se seřazené (osa tělesa nerozhoduje); model se vypíše v pořadí zadání
    const vals = triples[0].vals.map((x) => x.v);
    const order = vals.map((_, i) => i).sort((p, q) => vals[p] - vals[q]);
    const got = [...size].sort((p, q) => p - q);
    const shown: number[] = [];
    order.forEach((oi, si) => (shown[oi] = got[si]));
    const bad = vals.map((w, i) => [w, shown[i]] as const).filter(([w, x]) => !eq(w, x) && !changed(c, w, x));
    // kolo 9 (a21f): platné hodnoty zadání (po změně „tloušťka bude 12“, po převodu jednotek), ne původní text
    if (bad.length) mis(tr("rozměry tělesa: zadání {0}, model {1} – {2}", vals.map(fmt).join(" × "), shown.map(fmt).join(" × "), bad.map(([w, x]) => `${fmt(w)} ≠ ${fmt(x)}`).join(", ")));
  }
  if (size && b.totalHeight !== undefined && !eq(size[2], b.totalHeight) && !changed(c, b.totalHeight, size[2])) mis(tr("celková výška: zadání {0}, model {1}", fmt(b.totalHeight), fmt(size[2])));
  // „Ø120 × 12“: válec modelu s tímto Ø musí mít zadanou výšku
  for (const t of b.tuples) {
    if (t.vals.length !== 2 || !t.vals[0].dia || t.vals[1].dia) continue;
    const [D, H] = [t.vals[0].v, t.vals[1].v];
    const cyls = cylinders(g.features);
    const cands = cyls.filter((x) => eq(x.d, D));
    if (!cands.length) {
      // kolo 7 (a21d, P2): „Kotouč Ø80 × 20“, model válec Ø84 – dřív jen „84 doplněno“; těleso, jehož obálka Ø D nemá
      // (dvě stejné strany obálky ≠ D) a žádný válec ani díra Ø D, je NESHODA
      const isHole = b.holes.some((h) => eq(h.d, D)) || g.holes.some((h) => eq(h.diameter, D));
      const pair = size ? ([[0, 1], [0, 2], [1, 2]] as const).find(([p, q]) => eq(size[p], size[q])) : undefined;
      const env = pair ? size![pair[0]] : undefined;
      const envH = pair ? size![3 - pair[0] - pair[1]] : undefined;
      // integrace kola 7: Ø obálky, který zadání samo uvádí jako Ø (pozdější zadání „Změna zákazníka: kolo Ø140, 8 děr“),
      // je zadaný rozměr tělesa – dřívější „Ø120 × 20“ tím přestává platit, není to NESHODA
      const named = env !== undefined && b.toks.some((k) => k.role === "dia" && eq(k.v, env));
      if (!isHole && !named && cyls.length && env !== undefined && !eq(env, D) && !changed(c, D, env)) mis(tr("{0}: zadání Ø{1}, model Ø{2} × {3}", t.text, fmt(D), fmt(env), fmt(envH!)));
      continue;
    }
    if (cands.some((x) => eq(x.h, H))) continue;
    const x = cands[0];
    if (!changed(c, H, x.h)) mis(tr("{0}: zadání {1}, model Ø{2} × {3} ({4})", t.text, `Ø${fmt(D)} × ${fmt(H)}`, fmt(x.d), fmt(x.h), x.name));
  }

  // ── díry (měřené na tělese)
  const brief = mergeHoles(b.holes);
  const used = new Set<MeasureCyl>();
  const center = g.bbox ? ([0, 1, 2] as const).map((k) => (g.bbox![0][k] + g.bbox![1][k]) / 2) : [0, 0, 0];
  const lo = g.bbox ? g.bbox[0] : ([0, 0, 0] as Vec3);
  for (const bh of brief) {
    // vlna 28 (AG28-02): závit na hřídeli není díra – hledá se mezi vnějšími závity modelu
    const outer = outerThread(bh, g.features);
    if (outer) {
      outer.forEach(mis);
      continue;
    }
    // kolo 6 (a21c): zapsaná záměrná změna kóty (`kóta aN změna "Ø40→Ø42"`) – platí nový průměr, starý není požadavek
    // (jen když model díry nového Ø má – změna jiné kóty se stejným číslem, např. tloušťka 10 → 12, díru Ø10 nemění)
    const chg0 = bh.thread ? [] : c.changes.filter((x) => eq(x.from, bh.d)).map((x) => x.to);
    const chg = chg0.length && g.holes.some((h) => !used.has(h) && chg0.some((d) => eq(h.diameter, d))) ? chg0 : [];
    const ds = chg.length ? chg : diasOf(bh);
    const H = g.holes.filter((h) => !used.has(h) && ds.some((d) => eq(h.diameter, d)));
    H.forEach((h) => used.add(h));
    const name = bh.thread ?? `Ø${fmt(chg[0] ?? bh.d)}`;
    // kolo 7 (a21d, P2): závit ze zadání – označení a hloubka proti prvkům stromu
    const tf = threadFindings(bh, g.features);
    if (!H.length) {
      mis(tf[0]?.text ?? tr("díra {0} ze zadání („{1}“) v modelu není", name, bh.text));
      continue;
    }
    tf.forEach((x) => mis(x.text));
    // kolo 9 (a21f): zahloubení ze zadání proti prvku díry
    if (bh.cb) out.push(...counterboreFindings(name, bh.d, bh.cb, g.features));
    let extraReported = false;
    // kolo 6 (a21c): „rozteč 80 × 40 souměrně ke středu“ – polohy ze středu obálky (bez směru: varianta, která sedí víc)
    let want = bh.pos;
    if (!want.length && bh.sym && g.bbox) {
      const k = uv(H[0]).k;
      const [i, j] = plane(k);
      const sets = symPositions(bh.sym, center[i], center[j]);
      const hits = (set: [number, number][]) => H.filter((h) => { const p = uv(h); return set.some(([a, bb]) => eq(p.u, a) && eq(p.v, bb)); }).length;
      want = sets.reduce((best, x) => (hits(x) > hits(best) ? x : best), sets[0]);
    }
    // poloha
    if (want.length) {
      const left = [...want];
      const stray: MeasureCyl[] = [];
      for (const h of H) {
        const p = uv(h);
        const [i, j] = plane(p.k);
        const k = left.findIndex(([a, bb]) => (eq(p.u, a) && eq(p.v, bb)) || (eq(p.u - lo[i], a) && eq(p.v - lo[j], bb)));
        if (k >= 0) left.splice(k, 1);
        else stray.push(h);
      }
      stray.forEach((h, i) => {
        const p = uv(h);
        if (i < left.length) mis(tr("poloha díry {0}: model {1}; {2}, zadání {3}; {4}", name, fmt(p.u), fmt(p.v), fmt(left[i][0]), fmt(left[i][1])));
        else {
          add(tr("díra {0} v {1}; {2} – zadání ji nezná (díra navíc)", name, fmt(p.u), fmt(p.v)));
          extraReported = true;
        }
      });
      for (const l of left.slice(stray.length)) mis(tr("díra {0} v {1}; {2} ze zadání v modelu není", name, fmt(l[0]), fmt(l[1])));
    } else if (bh.edge && g.bbox) {
      // kolo 9 (a21f): „25 mm od levé hrany a 15 mm od spodní hrany“, „10 mm od hran“
      out.push(...edgeFindings(name, bh.edge, H, g.bbox, uv));
    } else if (bh.pcr !== undefined) {
      const radial = (h: MeasureCyl) => {
        const p = uv(h);
        const [i, j] = plane(p.k);
        const r0 = Math.hypot(p.u, p.v);
        const rc = Math.hypot(p.u - center[i], p.v - center[j]);
        return eq(r0, bh.pcr!) ? { r: r0, a: (Math.atan2(p.v, p.u) * 180) / Math.PI } : { r: rc, a: (Math.atan2(p.v - center[j], p.u - center[i]) * 180) / Math.PI };
      };
      const rs = H.map(radial);
      const off = rs.filter((x) => !eq(x.r, bh.pcr!, 0.02));
      if (off.length) mis(tr("díry {0} na r {1} (Ø{2}), zadání r {3} (roztečná kružnice Ø{4})", name, fmt(off[0].r), fmt(2 * off[0].r), fmt(bh.pcr), fmt(2 * bh.pcr)));
      const step = 360 / Math.max(1, bh.n ?? H.length);
      const md = (a: number, s: number) => ((a % s) + s) % s;
      const at = (a: number, want: number) => [want, -want].some((w) => { const d = md(a - w, step); return Math.min(d, step - d) < 0.05; });
      if (bh.ang !== undefined) {
        // vlna 26 (M1, A21): +15° a −15° jsou zrcadlová pole – směr hodinových ručiček ze zadání musí sedět, bez směru otázka
        const near = (w: number) => rs.some((x) => { const d = md(x.a - w, step); return Math.min(d, step - d) < 0.05; });
        const dir = turnDirection(bh.text);
        const mirrored = /°/.test(bh.text) && uv(H[0]).k === 2 && Math.abs(md(2 * bh.ang, step)) > 0.1 && Math.abs(md(2 * bh.ang, step) - step) > 0.1;
        if (mirrored && dir && at(rs[0].a, bh.ang) && !near(dir * bh.ang)) mis(tr("směr natočení děr {0}: model {1}°, zadání {2}° {3}", name, fmt(-dir * bh.ang), fmt(bh.ang), dir > 0 ? tr("proti směru hodinových ručiček") : tr("po směru hodinových ručiček")));
        else if (mirrored && !dir && rs.some((x) => at(x.a, bh.ang!)) && !near(bh.ang)) add(tr("směr natočení děr {0}: model −{1}° (po směru hodinových ručiček) – zadání směr neuvádí", name, fmt(bh.ang)));
        else if (!rs.some((x) => at(x.a, bh.ang!))) mis(tr("úhel díry {0}: model {1}°, zadání {2}°", name, fmt(md(rs[0].a, step)), fmt(bh.ang)));
      } else if (!rs.some((x) => md(x.a, 90) < 0.05 || md(x.a, 90) > 89.95)) {
        // kolo 6 (a21c): „rovnoměrně na roztečné kružnici“ – rozmístění souměrné k ose (aspoň jedna díra na ose X / Y) je
        // dané zadáním; natočené pole (žádná díra na ose) = úhlová poloha doplněná agentem
        add(tr("úhlová poloha děr {0} ({1}°) – zadání ji neuvádí", name, fmt(md(rs.find((x) => !at(x.a, 0))!.a, step))));
      }
    } else {
      // bez poloh v zadání: díra v ose dílu (otvor náboje, středový otvor) – jinde je poloha doplněná agentem
      for (const h of H) {
        const p = uv(h);
        const [i, j] = plane(p.k);
        const onAxis = Math.hypot(p.u, p.v) < 0.02 || Math.hypot(p.u - center[i], p.v - center[j]) < 0.02;
        if (onAxis) continue;
        if (bh.center) mis(tr("díra {0} není ve středu (model {1}; {2}), zadání: středová", name, fmt(p.u), fmt(p.v)));
        else add(tr("poloha díry {0} ({1}; {2}) – zadání ji neuvádí", name, fmt(p.u), fmt(p.v)));
      }
    }
    // počet
    if (bh.n !== null) {
      if (H.length < bh.n) mis(tr("díry {0}: model {1}×, zadání {2}×", name, H.length, bh.n));
      else if (H.length > bh.n && !extraReported) add(tr("díry {0}: model {1}×, zadání {2}× – {3}× navíc", name, H.length, bh.n, H.length - bh.n));
    }
    // hloubka (závit: hloubka závitu / vrtání z prvku – threadFindings)
    if (!bh.thread) for (const h of H) {
      if (bh.through && !h.through) mis(tr("díra {0} je slepá (hloubka {1}), zadání: skrz", name, fmt(h.depth ?? 0)));
      else if (bh.depth !== undefined && h.through && !eq(h.length, bh.depth)) mis(tr("díra {0} je skrz, zadání: hloubka {1}", name, fmt(bh.depth))); // kolo 14 (a21k): hloubka = celá délka díry → skrz je táž díra
      else if (bh.depth !== undefined && h.depth !== undefined && !eq(h.depth, bh.depth) && !changed(c, bh.depth, h.depth)) mis(tr("hloubka díry {0}: model {1}, zadání {2}", name, fmt(h.depth), fmt(bh.depth)));
      else if (!bh.through && bh.depth === undefined && !h.through && h.depth !== undefined && !c.derived(h.depth)) add(tr("hloubka díry {0} = {1} – zadání ji neuvádí", name, fmt(h.depth)));
      else continue;
      break; // jedna zpráva za skupinu
    }
  }
  // díry, které zadání nezná (bez ohledu na hodnoty) – s předlohou jen ty, jejichž průměr předloha nemá
  const unknown = new Map<string, MeasureCyl[]>();
  // otvor rotačního profilu v ose: poloměr je souřadnice profilu ze zadání („(20,0) … osa Z“ → Ø40) – zadaný tvarem, ne díra navíc
  const profileR = b.toks.filter((t) => t.role === "pos").map((t) => Math.abs(t.v));
  const revolved = g.features.some((f) => !f.suppressed && f.type === "revolve");
  const droppedSeen = new Set<BriefHole>();
  for (const h of g.holes) {
    if (used.has(h)) continue;
    const at = uv(h);
    if (revolved && Math.hypot(at.u, at.v) < 0.01 && profileR.some((r) => eq(r, h.radius))) continue;
    if (source && c.sourceNums.some((x) => eq(x, h.diameter) || eq(x / 2, h.diameter / 2))) continue;
    // průměr jiného průměru zadání v téže větě (zahloubení „Ø6,6 / Ø11“) – souosá s dírou zadání
    if (b.holes.some((bh) => new RegExp(String.raw`[Ø⌀]\s*${fmt(h.diameter).replace(",", "[,.]")}(?![\d])`).test(bh.text))) continue;
    // kolo 11 (a21h): díra, kterou zadání vypouští („díru vypustit“), v modelu zůstala = NESHODA
    const dropped = droppedHole(b.removed, h.diameter);
    if (dropped) {
      if (!droppedSeen.has(dropped)) mis(tr("díra Ø{0}: zadání ji vypouští („{1}“), model ji má", fmt(h.diameter), dropped.text));
      droppedSeen.add(dropped);
      continue;
    }
    // vlna 28 (AG28-02): vnitřní průměr trubky / pouzdra v ose dílu
    if (b.bores?.some((x) => eq(x, h.diameter)) && Math.hypot(at.u - center[plane(at.k)[0]], at.v - center[plane(at.k)[1]]) < 0.02) continue;
    const k = fmt(h.diameter);
    unknown.set(k, [...(unknown.get(k) ?? []), h]);
  }
  for (const [d, hs] of unknown) {
    const p = uv(hs[0]);
    add(hs.length > 1 ? tr("díry Ø{0} ({1}×) – zadání je nezná", d, hs.length) : tr("díra Ø{0} v {1}; {2} – zadání ji nezná", d, fmt(p.u), fmt(p.v)));
  }

  // kolo 9 (a21f): kapsa ze zadání (půdorys, hloubka, „uprostřed“) proti kvádru odebranému z horní plochy
  if (b.pockets?.length && g.bbox) out.push(...pocketFindings(b.pockets, g.features, g.bbox));
  if (b.pockets?.length && g.bbox) out.push(...pocketDepthFindings(b.pockets, g.features, g.bbox)); // kolo 15 (a21m): hloubka kapsy vysunutím

  // ── prvky, o kterých zadání mlčí (kapsa, zaoblení, sražení, skořepina, závit) – s předlohou je kontroluje protokol R12
  if (!source)
    for (const f of g.features) {
      if (f.suppressed) continue;
      const k = kindOf(f, g.features);
      if (k && !b.kinds.has(k)) add(tr("prvek „{0}“ ({1}) – zadání ho nezná", f.name, KIND_NAME(k)));
    }
  return out;
}

/** válce modelu: válec, trubka, vysunutí jediné kružnice (Ø, výška) */
function cylinders(fs: readonly Feature[]): { d: number; h: number; name: string }[] {
  const out: { d: number; h: number; name: string }[] = [];
  for (const f of fs) {
    if (f.suppressed || (f as { mode?: string }).mode === "cut") continue;
    if (f.type === "cylinder") out.push({ d: 2 * f.radius, h: f.height, name: f.name });
    else if (f.type === "tube") out.push({ d: f.outer, h: f.height, name: f.name });
    else if (f.type === "extrude") {
      const sk = usedSketch(fs, f);
      const ents = sk?.entities.filter((e) => !e.construction) ?? [];
      if (ents.length === 1 && ents[0].type === "circle") out.push({ d: 2 * (ents[0] as { r: number }).r, h: f.distance, name: f.name });
    }
  }
  return out;
}

