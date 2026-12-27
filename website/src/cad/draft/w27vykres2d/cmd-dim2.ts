/** Kóty v praxi (DD27-11): tolerance se znaménky, rychlé okótování výběru nebo celého dílu, srovnání rozestupů. */
import { tr } from "../../i18n";
import { dimTolDeviations, fmtDimTol, signText, type DimTol } from "../../w27znacky/tolerance";
import { addDim, newDim } from "../annot/cmd-dim";
import { dimSizes, dimTextAt, noteSizes } from "../annot/dimgeom";
import { dimGeom } from "../annot/kinds-annot";
import type { DDimension } from "../annot/types";
import { registerCommand, type Choice, type CmdCtx, type CmdGen } from "../commands";
import { nothing, pickObjects, unlocked } from "../edit/shared";
import { add, dist, dot, mul, rad, sub, unit, type Box } from "../geom";
import { isVisible } from "../layers";
import type { DraftEntity, Vec2 } from "../model";
import { unitMm } from "../layout/util";
import { extents } from "../status";
import { LIMIT_WORD, readDimTol, readTol, writeDimTol } from "./dim-tol2d";

const isDim = (e: DraftEntity) => e.type === "dimension";
const TOL: Choice[] = ["±0,1", "±0,05", "+0,1 0", "0 -0,1", "+0,2 +0,1", "-0,1 -0,2", "H7", "h6", "meze"].map((v) => ({ v }));

registerCommand({
  id: "DIMTOL",
  names: { cs: ["tolerance-kóty"], en: ["dimtol"], de: ["masstoleranz", "maßtoleranz"] },
  group: "annotate",
  desc: () => tr("tolerance vybraných kót: ±0,1, úchylky s libovolnými znaménky (+0,2 -0,1, obě plus, obě minus, 0 -0,1), uložení H7, mezní rozměry (meze 25,2 24,9); „bez“ ji odebere, „vypsat“ přečte"),
  usage: () => tr("tolerance-kóty e5 ±0,1 | tolerance-kóty e5 \"+0,2 -0,1\" | tolerance-kóty e5 \"-0,1 -0,3\" | tolerance-kóty e5 H7 | tolerance-kóty e5 meze 25,2 24,9 | tolerance-kóty e5 vypsat | tolerance-kóty e5 bez"),
  run: function* (c): CmdGen {
    const ids = unlocked(c, yield* pickObjects(c, tr("Klikněte na kótu, která má mít toleranci"), isDim));
    if (!ids.length) return nothing(c, tr("ve výběru není žádná kóta"));
    const dim = (id: string) => c.tx.get(id) as DDimension;
    let t: DimTol | null | undefined;
    while (t === undefined) {
      const i = yield { k: "text", msg: tr("Tolerance: ±0,1 nebo +0,2 -0,1 nebo H7"), choices: [...TOL, { v: "bez", label: tr("bez tolerance") }] };
      if (i.k !== "text") return;
      let s = i.s.trim();
      if (/^(vypsat|list|auflisten)$/i.test(s)) {
        report(c, ids);
        return;
      }
      try {
        // bez uvozovek přijdou obě úchylky (a obě meze) každá zvlášť
        if (new RegExp(`^${LIMIT_WORD}$`, "i").test(s)) {
          const a = yield { k: "text", msg: tr("Největší rozměr") };
          const b = yield { k: "text", msg: tr("Nejmenší rozměr") };
          if (a.k !== "text" || b.k !== "text") return;
          s = `meze ${a.s} ${b.s}`;
        } else if (/^[+\-−]\s*\d+([.,]\d+)?$/.test(s) || (/^0([.,]0+)?$/.test(s) && c.moreInput?.())) {
          const b = yield { k: "text", msg: tr("Druhá úchylka i se znaménkem (nebo 0)") };
          if (b.k !== "text") return;
          s = `${s} ${b.s}`;
        }
        t = readTol(s);
        for (const id of ids) writeDimTol(c.tx.model, dim(id), t);
      } catch (e) {
        t = undefined;
        c.reject((e as Error).message);
      }
    }
    const v = t;
    const m = c.tx.model;
    for (const id of ids) c.tx.update(id, (e) => writeDimTol(m, e as DDimension, v));
    c.log(v ? tr("✓ tolerance {0}, kót {1}", fmtDimTol(v), ids.length) : tr("✓ bez tolerance, kót {0}", ids.length));
    if (v?.kind === "fit") {
      const lines = ids.map((id) => dimTolDeviations(v, readDimTol(m, dim(id)).nominal * unitMm(m))).flatMap((d) => (d ? [`${v.code}: ${signText(d.upper)}/${signText(d.lower)} mm`] : []));
      if (lines.length) c.log([...new Set(lines)].join("; "));
    }
    report(c, ids, true);
  },
});
/** tolerance kót jako údaj (agent, CLI) a na přání i jako text */
function report(c: CmdCtx, ids: string[], silent = false) {
  const rows = ids.map((id) => {
    const r = readDimTol(c.tx.model, c.tx.get(id) as DDimension);
    const d = r.tol && dimTolDeviations(r.tol, r.nominal * (r.tol.kind === "fit" ? unitMm(c.tx.model) : 1));
    return { id, nominal: r.nominal, tolerance: r.tol ? fmtDimTol(r.tol) : null, kind: r.tol?.kind ?? null, ...(d ? { upper: +d.upper.toFixed(6), lower: +d.lower.toFixed(6) } : {}) };
  });
  c.out("tolerances", rows);
  if (!silent) for (const r of rows) c.log(`${r.id}: ${+r.nominal.toFixed(4)} ${r.tolerance ?? tr("bez tolerance")}`);
}

// ---------------------------------------------------------------- rychlé kóty

/** jedinečné hodnoty seřazené, s tolerancí */
const uniq = (a: number[], tol: number) => a.sort((x, y) => x - y).filter((v, i, s) => !i || v - s[i - 1] > tol);
/** co se kótuje: krajní body čar a středy děr; víc než `max` různých hodnot = jen obrys a díry */
export function dimStops(list: readonly DraftEntity[], box: Box, max = 12): { x: number[]; y: number[]; holes: Map<number, { c: Vec2; r: number }[]> } {
  const holes = new Map<number, { c: Vec2; r: number }[]>();
  const cx: number[] = [];
  const cy: number[] = [];
  const vx: number[] = [];
  const vy: number[] = [];
  const put = (p: Vec2) => (vx.push(p[0]), vy.push(p[1]));
  const size = Math.max(box.x1 - box.x0, box.y1 - box.y0);
  for (const e of list) {
    if (e.type === "circle") {
      const key = +(2 * e.r).toFixed(3);
      if (2 * e.r < 0.98 * size) {
        const h = holes.get(key);
        if (h) h.push(e);
        else holes.set(key, [e]);
        cx.push(e.c[0]);
        cy.push(e.c[1]);
      }
    } else if (e.type === "line") put(e.a), put(e.b);
    else if (e.type === "polyline") e.pts.forEach(put);
  }
  const tol = size * 1e-5;
  const pick = (v: number[], c: number[], a: number, b: number) => {
    const all = uniq([a, b, ...v, ...c].filter((q) => q > a - tol && q < b + tol), tol);
    return all.length <= max ? all : uniq([a, b, ...c], tol);
  };
  return { x: pick(vx, cx, box.x0, box.x1), y: pick(vy, cy, box.y0, box.y1), holes };
}

registerCommand({
  id: "QDIM",
  names: { cs: ["rychlé-kóty", "okótovat"], en: ["qdim"], de: ["schnellbemaßung", "schnellbemassung"] },
  group: "annotate",
  desc: () => tr("okótuje výběr nebo celý výkres najednou: řetězec vodorovně dole a svisle vlevo, celkové rozměry a průměry děr s počtem"),
  usage: () => tr("rychlé-kóty | rychlé-kóty e1 e2 e3 | rychlé-kóty vše od-základny"),
  run: function* (c): CmdGen {
    let ids = c.session.sel.filter((id) => c.tx.get(id));
    let base = false;
    const kwb = { id: "base", cs: "od-základny", en: "baseline", de: "basislinie" };
    if (c.moreInput?.()) {
      const s = yield { k: "select", msg: tr("Vyberte, co okótovat") };
      if (s.k === "sel") ids = s.ids;
      if (c.moreInput?.()) base = (yield { k: "kw", none: true, msg: tr("Uspořádání"), kw: [kwb] }).k === "kw";
    }
    const src = (ids.length ? ids.map((id) => c.tx.get(id)!) : c.tx.entities).filter((e) => isVisible(c.tx.model, e) && ["line", "polyline", "circle", "arc", "ellipse", "spline"].includes(e.type) && !/^(osy|osa|axes|center|achsen)$/i.test(e.layer) && !/center|osa/i.test(String(e.linetype ?? "")));
    const box = extents(c.tx.model, src);
    if (!box || box.x1 - box.x0 + (box.y1 - box.y0) < 1e-9) return nothing(c, tr("není co okótovat"));
    const S = dimStops(src, box);
    if (S.x.length + S.y.length > 80) return c.reject(tr("ve výkresu je moc různých rozměrů ({0}) – vyberte jen část", S.x.length + S.y.length));
    const n0 = c.tx.entities.length;
    // první kóta nastaví velikost písma podle výkresu, proto se odstup čte až po ní
    let step = 0;
    const gap = () => {
      const s = noteSizes(c.kctx());
      return (step = Math.max(s.txt * s.kDraw * 2.6, 1e-9));
    };
    const row = (v: number[], horiz: boolean, k: number) => {
      const at = (x: number): Vec2 => (horiz ? [x, box.y0] : [box.x0, x]);
      const line = (x: number, i: number): Vec2 => (horiz ? [x, box.y0 - (i + 0.6) * step] : [box.x0 - (i + 0.6) * step, x]);
      for (let i = 1; i < v.length; i++) addDim(c, newDim(c, { kind: "linear", p1: at(base ? v[0] : v[i - 1]), p2: at(v[i]), line: line(v[i], base ? i : k), ...(horiz ? {} : { rot: 90 }) }));
    };
    gap();
    const rows: [number[], boolean][] = [[S.x, true], [S.y, false]];
    for (const [v, h] of rows) {
      if (v.length < 2) continue;
      if (step) row(v.length > 2 ? v : [v[0], v[v.length - 1]], h, 1);
      const old = step;
      if (gap() !== old) {
        // kóta změnila velikost písma ve stylu: tahle řada se položí znovu ve správném odstupu
        for (const e of c.tx.entities.slice(n0)) c.tx.remove(e.id);
        row(v, h, 1);
      }
      if (!base && v.length > 2) row([v[0], v[v.length - 1]], h, 2);
    }
    let q = 0;
    for (const [, list] of [...S.holes].sort((a, b) => a[0] - b[0]).slice(0, 12)) {
      // popisek patří k díře nejvíc vpravo nahoře, tam se nekříží s řetězci dole a vlevo
      const h = [...list].sort((a, b) => b.c[0] + b.c[1] - a.c[0] - a.c[1])[0];
      const u: Vec2 = [Math.SQRT1_2, Math.SQRT1_2];
      // závit (tenký tříčtvrteční oblouk kolem díry) se kótuje závitem, ne předvrtáním
      const th = [...c.tx.entities].find((e) => e.type === "arc" && dist(e.c, h.c) < 1e-3 * h.r && e.r > 1.02 * h.r && e.r < 1.4 * h.r && Math.abs(((((e.a1 - e.a0) % 360) + 360) % 360) - 270) < 20);
      const what = th?.type === "arc" ? `M${+(2 * th.r).toFixed(2)}` : "<>";
      const text = list.length > 1 ? `${list.length}× ${what}` : what;
      const d = newDim(c, { kind: "diameter", chord: add(h.c, mul(u, h.r)), far: sub(h.c, mul(u, h.r)), ...(text !== "<>" ? { text } : {}) } as Parameters<typeof newDim>[1]);
      // popisek malé díry stojí venku nad odkazovou čárou, velké uvnitř
      const at = add(h.c, mul(u, h.r + step * 0.5));
      addDim(c, h.r < step ? { ...d, textPos: dimTextAt({ ...d, id: "~", layer: "0" } as DDimension, 2 * h.r, at, Math.PI / 4, c.kctx(), 1) } : d);
      q++;
    }
    // kóty leží vně dílu: celý výkres i s nimi zůstane vidět
    if (c.interactive) c.session.zoom = { kind: "extents" };
    c.log(tr("✓ okótováno: vodorovně {0}, svisle {1}, průměry {2}", S.x.length - 1, S.y.length - 1, q));
  },
});

// ---------------------------------------------------------------- rozestupy

registerCommand({
  id: "DIMSPACE",
  names: { cs: ["srovnat-kóty"], en: ["dimspace"], de: ["masslinienabstand", "maßlinienabstand"] },
  group: "annotate",
  desc: () => tr("srovná rovnoběžné kóty do stejných rozestupů od první vybrané; rozestup 0 je dá do jedné řady"),
  usage: () => tr("srovnat-kóty e5 e6 e7 | srovnat-kóty e5 e6 e7 rozestup 10"),
  run: function* (c): CmdGen {
    const ids = unlocked(c, yield* pickObjects(c, tr("Vyberte kóty, první zůstane na místě"), (e) => e.type === "dimension" && (e.kind === "linear" || e.kind === "aligned")));
    if (ids.length < 2) return c.reject(tr("vyberte aspoň dvě rovné kóty"));
    let gap: number | null = null;
    if (c.moreInput?.()) {
      const k = yield { k: "kw", none: true, msg: tr("Volba"), kw: [{ id: "gap", cs: "rozestup", en: "spacing", de: "abstand" }] };
      if (k.k === "kw") {
        const d = yield { k: "dist", msg: tr("Rozestup"), min: 0 };
        if (d.k === "num") gap = d.v;
      }
    }
    const dirOf = (d: DDimension): Vec2 => (d.kind === "aligned" ? unit(sub(d.p2!, d.p1!)) : [Math.cos(rad(d.rot ?? 0)), Math.sin(rad(d.rot ?? 0))]);
    const ds = ids.map((id) => c.tx.get(id) as DDimension);
    const u = dirOf(ds[0]);
    const n: Vec2 = [-u[1], u[0]];
    const par = ds.filter((d) => Math.abs(dot(dirOf(d), n)) < 1e-3);
    if (par.length < ds.length) c.log(tr("⚠ {0} kót není rovnoběžných s první, zůstaly beze změny", ds.length - par.length));
    const o0 = dot(ds[0].line!, n);
    const side = dot(ds[0].line!, n) >= dot(ds[0].p1!, n) ? 1 : -1;
    const s = dimSizes(ds[0], c.kctx());
    const g = gap ?? Math.max(s.txt * 2.6, 0);
    const rest = par.filter((d) => d.id !== ds[0].id).sort((a, b) => side * (dot(a.line!, n) - dot(b.line!, n)));
    // kóty, které už v jedné řadě jsou (řetězec), v ní zůstanou
    let k = 0;
    let last = o0;
    for (const d of rest) {
      const o = dot(d.line!, n);
      if (Math.abs(o - last) > s.txt * 0.5) k++;
      last = o;
      c.tx.put({ ...d, line: add(d.line!, mul(n, o0 + side * g * k - o)), ...(d.textPos ? { textPos: add(d.textPos, mul(n, o0 + side * g * k - o)) } : {}) } as DraftEntity);
    }
    c.log(tr("✓ srovnáno kót {0}, rozestup {1}", par.length, +g.toFixed(3)));
  },
});

