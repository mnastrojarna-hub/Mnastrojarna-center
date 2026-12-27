/** Díry, drážky a pomocné tvary jedním příkazem (DD27-11). */
import { tr } from "../../i18n";
import { registerCommand, type Choice, type CmdCtx, type CmdGen } from "../commands";
import { cPerpFrom } from "../curves";
import { dist, rad, sub, unit } from "../geom";
import { entityCurves } from "../kinds";
import { createLayer, findLayer } from "../layers";
import type { DraftEntity, NewEntity, Vec2 } from "../model";
import { breakLine, holeEntities, parseHole, slotEntity, type HoleSpec } from "./holes";
import { holeSizes } from "./cmd-pick";
import { addInner, innerLayer, innerNote } from "./inner-layer";
import { shopNumber } from "./measure";

declare module "../model" {
  interface DraftBase {
    /** plocha v barvě papíru (zakrytí) */
    mask?: boolean;
  }
}
/** vrstva os: existující OSY / AXES / ACHSEN, jinak se založí OSY (červená čerchovaná) */
export function axisLayer(c: CmdCtx): string {
  for (const n of ["OSY", "OSA", "AXES", "CENTER", "ACHSEN"]) {
    const l = findLayer(c.tx.model, n);
    if (l) return l.name;
  }
  c.tx.setModel((m) => createLayer(m, "OSY", { color: 1, linetype: "CENTER", lineweight: 0.25 }));
  return "OSY";
}
let lastHole = "9";
const holeChoices = (c: CmdCtx): Choice[] => {
  const used = holeSizes(c.tx.entities).slice(0, 5).map(([d]) => ({ v: String(d), label: `Ø ${shopNumber(d)}` }));
  return [...used, ...["M5", "M6", "M8", "M10"].map((v) => ({ v, label: tr("závit {0}", v) })), { v: "M8-průchozí", label: tr("M8 průchozí") }, { v: "M8-imbus", label: tr("M8 imbus") }, { v: "M8-zapuštěný", label: tr("M8 zapuštěný") }];
};
const NOAXES = { id: "noaxes", cs: "Bez-os", en: "No-axes", de: "Ohne-Achsen" };

function* askHole(c: CmdCtx): Generator<import("../commands").Prompt, HoleSpec | null, import("../commands").Input> {
  for (;;) {
    const t = yield { k: "text", msg: tr("Jaká díra? Průměr 9, zahloubení 9/15, závit M8, M8-imbus"), def: lastHole, choices: holeChoices(c) };
    if (t.k !== "text") return null;
    try {
      const h = parseHole(t.s);
      lastHole = t.s.trim();
      return h;
    } catch (e) {
      c.reject((e as Error).message);
    }
  }
}
/** převzatá hladina obrysu, jednou za příkaz do protokolu */
const said = (c: CmdCtx) => {
  let last: string | null = null;
  return (l: string | null) => {
    if (l && l !== last) c.log(innerNote(l));
    last = l ?? last;
  };
};
/** nakreslí díru; uvnitř obrysu na jeho hladinu */
function putHole(c: CmdCtx, h: HoleSpec, at: Vec2, axes: string | null, ang = 0, note?: (l: string | null) => void) {
  const list = holeEntities(h, at, axes, ang);
  const l = innerLayer(c, list.find((e) => e.type === "circle" && e.r === (h.big ?? h.d) / 2) ?? list[0]);
  for (const e of list) c.tx.add(l && !e.layer ? ({ ...e, layer: l } as NewEntity) : e);
  note?.(l);
}

registerCommand({
  id: "HOLE",
  names: { cs: ["díra"], en: ["hole"], de: ["bohrung"] },
  group: "draw",
  desc: () => tr("díra i s osami: průměr 9, zahloubení 9/15, závit M8, průchozí M8-průchozí, pro imbus M8-imbus, zapuštěná M8-zapuštěný; střed klikem, dokud nedáte Hotovo"),
  usage: () => tr("díra 9 15,15 105,65 | díra M8 60,40 | díra M8-imbus 20,20 | díra 9/15 20,20 bez-os"),
  run: function* (c): CmdGen {
    const h = yield* askHole(c);
    if (!h) return;
    let axes = true;
    const pts: Vec2[] = [];
    const note = said(c);
    let layer: string | null = null;
    for (;;) {
      const p = yield { k: "point", msg: tr("{0}: klikněte na střed díry", h.label), none: true, kw: axes ? [NOAXES] : [], preview: (q) => holeEntities(h, q, axes ? c.tx.model.vars.clayer : null) };
      if (p.k === "kw") {
        axes = false;
        continue;
      }
      if (p.k !== "point") break;
      pts.push(p.p);
      if (axes) layer ??= axisLayer(c);
      // volba „bez os“ napsaná až za body platí pro celý řádek příkazu
      if (c.interactive) putHole(c, h, p.p, axes ? layer : null, 0, note);
    }
    if (!c.interactive) for (const p of pts) putHole(c, h, p, axes ? (layer ??= axisLayer(c)) : null, 0, note);
    if (!pts.length) return c.reject(tr("chybí střed díry"));
    c.out("holes", pts);
    c.log(tr("✓ {0}: děr {1}", h.label, pts.length));
  },
});

registerCommand({
  id: "HOLECIRCLE",
  names: { cs: ["díry-na-kružnici"], en: ["holecircle", "bolt-circle"], de: ["lochkreis"] },
  group: "draw",
  desc: () => tr("díry rovnoměrně na roztečné kružnici, s osami a roztečnou kružnicí: střed, průměr rozteče, počet, díra, úhel první díry"),
  usage: () => tr("díry-na-kružnici 60,40 100 6 M8 | díry-na-kružnici 60,40 100 6 9 45"),
  run: function* (c): CmdGen {
    const ce = yield { k: "point", msg: tr("Klikněte na střed roztečné kružnice") };
    if (ce.k !== "point") return;
    const o = ce.p;
    const D = yield { k: "dist", msg: tr("Průměr roztečné kružnice"), base: o, min: 1e-6, pt: true, preview: (q) => [{ type: "circle", c: o, r: Math.max(1e-6, dist(o, q)) }] };
    const pd = D.k === "num" ? D.v : D.k === "point" ? 2 * dist(o, D.p) : 0;
    if (!(pd > 0)) return;
    const n = yield { k: "int", msg: tr("Počet děr"), def: 6, min: 1, max: 720 };
    if (n.k !== "num") return;
    const h = yield* askHole(c);
    if (!h) return;
    const a = yield { k: "angle", msg: tr("Úhel první díry od vodorovné osy"), base: o, def: 0, preview: (q) => ring(Math.atan2(q[1] - o[1], q[0] - o[0]) * (180 / Math.PI)) };
    const ring = (a0: number): NewEntity[] => Array.from({ length: n.v }, (_, i) => rad(a0 + (360 * i) / n.v)).map((x) => ({ type: "circle", c: [o[0] + (Math.cos(x) * pd) / 2, o[1] + (Math.sin(x) * pd) / 2], r: h.d / 2 }));
    const a0 = a.k === "num" ? a.v : 0;
    const L = axisLayer(c);
    const note = said(c);
    c.tx.add({ type: "circle", c: o, r: pd / 2, layer: L, ltscale: Math.max(0.05, Math.min(1, pd / 120)) } as NewEntity);
    for (let i = 0; i < n.v; i++) {
      const ang = a0 + (360 * i) / n.v;
      // radiální osa díry a krátká tečná – roztečná kružnice je druhá osa
      putHole(c, h, [o[0] + (Math.cos(rad(ang)) * pd) / 2, o[1] + (Math.sin(rad(ang)) * pd) / 2], L, ang, note);
    }
    c.log(tr("✓ {0}× {1} na rozteči Ø{2}", n.v, h.label, shopNumber(pd)));
  },
});

registerCommand({
  id: "HOLEGRID",
  names: { cs: ["díry-v-mřížce"], en: ["holegrid"], de: ["lochraster"] },
  group: "draw",
  desc: () => tr("díry v řadách a sloupcích: první díra, počet sloupců a řad, rozteč X a Y, díra"),
  usage: () => tr("díry-v-mřížce 15,15 2 2 90 50 9 | díry-v-mřížce 0,0 5 1 20 0 M6"),
  run: function* (c): CmdGen {
    const p0 = yield { k: "point", msg: tr("Klikněte na střed první (levé dolní) díry") };
    if (p0.k !== "point") return;
    const nx = yield { k: "int", msg: tr("Kolik děr vedle sebe"), def: 2, min: 1, max: 500 };
    const ny = yield { k: "int", msg: tr("Kolik řad nad sebou"), def: 2, min: 1, max: 500 };
    if (nx.k !== "num" || ny.k !== "num") return;
    const dx = yield { k: "dist", msg: tr("Rozteč vodorovně"), base: p0.p, def: 50 };
    const dy = yield { k: "dist", msg: tr("Rozteč svisle"), base: p0.p, def: 50 };
    if (dx.k !== "num" || dy.k !== "num") return;
    if ((nx.v > 1 && !dx.v) || (ny.v > 1 && !dy.v)) return c.reject(tr("rozteč nesmí být nula"));
    const h = yield* askHole(c);
    if (!h) return;
    const L = axisLayer(c);
    const note = said(c);
    for (let j = 0; j < ny.v; j++) for (let i = 0; i < nx.v; i++) putHole(c, h, [p0.p[0] + i * dx.v, p0.p[1] + j * dy.v], L, 0, note);
    c.log(tr("✓ {0}× {1}, rozteč {2} × {3}", nx.v * ny.v, h.label, shopNumber(dx.v), shopNumber(dy.v)));
  },
});

registerCommand({
  id: "SLOT",
  names: { cs: ["drážka"], en: ["slot"], de: ["langloch"] },
  group: "draw",
  desc: () => tr("drážka se zaoblenými konci: šířka a dva středy"),
  usage: () => tr("drážka 10 20,40 60,40 | drážka 10 20,40 40 (délka mezi středy vodorovně)"),
  run: function* (c): CmdGen {
    const w = yield { k: "dist", msg: tr("Šířka drážky"), def: 10, min: 1e-6 };
    if (w.k !== "num") return;
    const note = said(c);
    for (let n = 0; ; n++) {
      const a = yield { k: "point", msg: tr("Klikněte na střed prvního konce drážky"), none: n > 0 };
      if (a.k !== "point") return;
      const b = yield { k: "point", msg: tr("Klikněte na střed druhého konce"), base: a.p, preview: (q) => (dist(a.p, q) > 1e-9 ? [slotEntity(a.p, q, w.v)] : []) };
      if (b.k !== "point") return;
      if (dist(a.p, b.p) < 1e-9) return c.reject(tr("konce drážky jsou na stejném místě"));
      note(addInner(c, slotEntity(a.p, b.p, w.v)).layer);
      const s = dist(a.p, b.p);
      c.log(tr("✓ drážka {0} × {1} mm, mezi středy {2}", shopNumber(w.v), shopNumber(s + w.v), shopNumber(s)));
    }
  },
});

registerCommand({
  id: "DONUT",
  names: { cs: ["plný-kroužek"], en: ["donut"], de: ["ring-gefüllt", "ring-gefuellt"] },
  alias: ["DO"],
  group: "draw",
  desc: () => tr("plný kroužek nebo tečka: vnitřní průměr (0 = plná), vnější průměr, střed"),
  usage: () => tr("plný-kroužek 0 4 10,10 | plný-kroužek 6 10 10,10"),
  run: function* (c): CmdGen {
    const di = yield { k: "dist", msg: tr("Vnitřní průměr (0 = plná tečka)"), def: 0, min: 0 };
    const d = yield { k: "dist", msg: tr("Vnější průměr"), def: 4, min: 1e-6 };
    if (di.k !== "num" || d.k !== "num") return;
    if (d.v <= di.v) return c.reject(tr("vnější průměr musí být větší než vnitřní"));
    const make = (p: Vec2): NewEntity => {
      const r = (di.v + d.v) / 4;
      return { type: "polyline", closed: true, width: (d.v - di.v) / 2, pts: [[p[0] - r, p[1]], [p[0] + r, p[1]]], bulges: [1, 1] };
    };
    let n = 0;
    for (;;) {
      const p = yield { k: "point", msg: tr("Klikněte na střed"), none: n > 0, preview: (q) => [make(q)] };
      if (p.k !== "point") break;
      c.tx.add(make(p.p));
      n++;
    }
    if (n) c.log(tr("✓ kroužků: {0}", n));
  },
});

registerCommand({
  id: "BREAKLINE",
  names: { cs: ["čára-přerušení"], en: ["breakline"], de: ["bruchlinie"] },
  group: "draw",
  desc: () => tr("zalomená čára přerušení dílu mezi dvěma body"),
  usage: () => tr("čára-přerušení 40,-5 40,85 | čára-přerušení 40,-5 40,85 4"),
  run: function* (c): CmdGen {
    const a = yield { k: "point", msg: tr("Klikněte na začátek přerušení") };
    if (a.k !== "point") return;
    const size0 = (p: Vec2) => Math.max(1, Math.min(8, dist(a.p, p) / 14));
    const b = yield { k: "point", msg: tr("Klikněte na konec"), base: a.p, preview: (q) => (dist(a.p, q) > 1e-9 ? [breakLine(a.p, q, size0(q))] : []) };
    if (b.k !== "point" || dist(a.p, b.p) < 1e-9) return;
    let s = size0(b.p);
    if (c.moreInput?.()) {
      const x = yield { k: "dist", msg: tr("Velikost zalomení"), def: s, min: 1e-6 };
      if (x.k === "num") s = x.v;
    }
    c.tx.add(breakLine(a.p, b.p, s));
    c.log(tr("✓ čára přerušení"));
  },
});

/** tečny dvou kružnic (vnější i vnitřní): dvojice bodů dotyku */
export function commonTangents(a: { c: Vec2; r: number }, b: { c: Vec2; r: number }): [Vec2, Vec2][] {
  const v = sub(b.c, a.c);
  const d = Math.hypot(v[0], v[1]);
  const out: [Vec2, Vec2][] = [];
  if (d < 1e-12) return out;
  const u: Vec2 = [v[0] / d, v[1] / d];
  for (const s of [1, -1]) {
    // normála n: n·u = (rA − s·rB)/d; dotyk A = cA + rA·n, B = cB + s·rB·n
    const k = (a.r - s * b.r) / d;
    if (Math.abs(k) > 1) continue;
    const h = Math.sqrt(1 - k * k);
    for (const t of h < 1e-9 ? [1] : [1, -1]) {
      const n: Vec2 = [u[0] * k - u[1] * h * t, u[1] * k + u[0] * h * t];
      out.push([[a.c[0] + n[0] * a.r, a.c[1] + n[1] * a.r], [b.c[0] + s * n[0] * b.r, b.c[1] + s * n[1] * b.r]]);
    }
  }
  return out;
}

registerCommand({
  id: "TANLINE",
  names: { cs: ["tečna"], en: ["tanline"], de: ["tangente"] },
  group: "draw",
  desc: () => tr("společná tečna dvou kružnic nebo oblouků; ze čtyř možných vezme tu nejblíž místům kliknutí"),
  usage: () => tr("tečna e1@10,10 e2@50,10"),
  run: function* (c): CmdGen {
    const round = (e: DraftEntity) => e.type === "circle" || e.type === "arc";
    const a = yield { k: "entity", msg: tr("Klikněte na první kružnici poblíž místa dotyku"), filter: round };
    if (a.k !== "ent") return;
    const b = yield { k: "entity", msg: tr("Klikněte na druhou kružnici poblíž místa dotyku"), filter: round };
    if (b.k !== "ent") return;
    const [A, B] = [c.tx.get(a.id), c.tx.get(b.id)] as { c: Vec2; r: number }[];
    const t = commonTangents(A, B).sort((x, y) => dist(x[0], a.p) + dist(x[1], b.p) - dist(y[0], a.p) - dist(y[1], b.p))[0];
    if (!t || dist(t[0], t[1]) < 1e-9) return c.reject(tr("tyhle dvě kružnice společnou tečnu nemají"));
    c.tx.add({ type: "line", a: t[0], b: t[1] });
    c.log(tr("✓ tečna, délka {0} mm", shopNumber(dist(t[0], t[1]))));
  },
});

registerCommand({
  id: "PERPLINE",
  names: { cs: ["kolmice"], en: ["perpline"], de: ["senkrechte"] },
  group: "draw",
  desc: () => tr("kolmice z bodu na čáru nebo kružnici"),
  usage: () => tr("kolmice 60,40 e3"),
  run: function* (c): CmdGen {
    const p = yield { k: "point", msg: tr("Klikněte na bod, ze kterého má kolmice vést") };
    if (p.k !== "point") return;
    const e = yield { k: "entity", msg: tr("Klikněte na čáru, ke které má být kolmá"), filter: (x) => entityCurves(x, c.kctx()).length > 0 };
    if (e.k !== "ent") return;
    const cs = entityCurves(c.tx.get(e.id)!, c.kctx());
    const hits = cs.flatMap((x) => cPerpFrom(x, p.p));
    let q = hits.sort((x, y) => dist(x, p.p) - dist(y, p.p))[0] as Vec2 | undefined;
    if (!q) {
      // pata leží na prodloužení úsečky
      const l = cs.find((x) => x.k === "line") as { a: Vec2; b: Vec2 } | undefined;
      if (l) {
        const u = unit(sub(l.b, l.a));
        const k = (p.p[0] - l.a[0]) * u[0] + (p.p[1] - l.a[1]) * u[1];
        q = [l.a[0] + u[0] * k, l.a[1] + u[1] * k];
        c.log(tr("pata kolmice leží na prodloužení čáry"));
      }
    }
    if (!q || dist(q, p.p) < 1e-9) return c.reject(tr("bod leží přímo na čáře, kolmice by měla nulovou délku"));
    c.tx.add({ type: "line", a: p.p, b: q });
    c.log(tr("✓ kolmice, délka {0} mm", shopNumber(dist(p.p, q))));
  },
});

registerCommand({
  id: "WIPEOUT",
  names: { cs: ["zakrýt"], en: ["wipeout"], de: ["abdecken"] },
  group: "draw",
  desc: () => tr("zakryje místo výkresu barvou papíru (obdélník ze dvou rohů); co se nakreslí potom, je vidět; v DXF a DWG je to bílá plocha"),
  usage: () => tr("zakrýt 10,10 40,25"),
  run: function* (c): CmdGen {
    const make = (a: Vec2, b: Vec2): NewEntity => ({ type: "hatch", pattern: "SOLID", solid: true, scale: 1, angle: 0, mask: true, color: "#ffffff", loops: [{ pts: [a, [b[0], a[1]], b, [a[0], b[1]]], outer: true }] }) as NewEntity;
    const a = yield { k: "point", msg: tr("Klikněte na první roh místa, které chcete zakrýt") };
    if (a.k !== "point") return;
    const b = yield { k: "point", msg: tr("Klikněte na protější roh"), preview: (q) => [{ type: "polyline", closed: true, pts: [a.p, [q[0], a.p[1]], q, [a.p[0], q[1]]] }] };
    if (b.k !== "point") return;
    if (Math.abs(a.p[0] - b.p[0]) < 1e-9 || Math.abs(a.p[1] - b.p[1]) < 1e-9) return c.reject(tr("obdélník má nulovou velikost"));
    c.tx.add(make(a.p, b.p));
    c.log(tr("✓ zakryto {0} × {1} mm", shopNumber(Math.abs(a.p[0] - b.p[0])), shopNumber(Math.abs(a.p[1] - b.p[1]))));
  },
});
