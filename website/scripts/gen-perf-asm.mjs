#!/usr/bin/env node
/**
 * Generátor syntetické strojní sestavy STEP pro výkonnostní zkoušky 3D okna (otáčení, výběr, otevření velkých sestav).
 *
 * Na rozdíl od `gen-big-step.mjs` (málo složitých dílů z ploch B-spline) vytváří MNOHO běžných strojních dílů: desky
 * s dírami a zaoblenými rohy, hřídele s osazením a sražením, úhelníky s dírami, šrouby, matice a podložky. Opakované díly
 * (šrouby, matice, podložky, úhelníky) jsou v sestavě vloženy vícekrát (instance jednoho výrobku). Geometrie je zcela
 * neutrální (žádná zákaznická data).
 *
 * Velké sestavy se skládají z dávek po nejvýš `--batch` různých dílech: každá dávka je samostatná sestava (vlastní kořen,
 * posunutá v prostoru); dávky se spojí na úrovni textu STEP s přečíslováním entit (#n → #n+posun). Výsledek má více
 * kořenových výrobků – to STEP i dělení sestavy v MNCADu podporují.
 *
 *   node scripts/gen-perf-asm.mjs --parts 300 --out /tmp/mn-perf-300.step     (~300 různých dílů, ~450 výskytů, ~4 000 ploch)
 *   node scripts/gen-perf-asm.mjs --parts 3000 --out /tmp/mn-perf-3000.step   (10× větší – 5 dávek spojených v textu STEP)
 *   node scripts/gen-perf-asm.mjs --parts 450 --simple --out /tmp/mn-perf-450s.step   (díly jen kvádry – odezva hlavního vlákna)
 *   node scripts/gen-perf-asm.mjs --modules 49 --out /tmp/mn-perf-m49.step   (vlna 27: 49 podsestav, 747 různých dílů, 2 450 výskytů, štítky s písmem)
 *   node scripts/gen-perf-asm.mjs --bolts 30000 --out /tmp/mn-perf-b30000.step   (A3: jeden šroub + matice, 30 000 výskytů v modulech)
 *   node scripts/gen-perf-asm.mjs --from /tmp/mn-perf-3000.step --copies 9 --out /tmp/mn-perf-big.step   (A5: soubor nad 2 GB – zapisuje
 *       se po částech, každá kopie má vlastní čísla entit, takže její díly jsou pro MNCAD různé)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

async function loadOC() {
  const r = await import("replicad");
  const wasm = require.resolve("replicad-opencascadejs/wasm", { paths: [path.join(here, "..")] });
  const factory = (await import("replicad-opencascadejs")).default;
  const oc = await factory({ locateFile: () => wasm, print: () => undefined, printErr: () => undefined });
  r.setOC(oc);
  return { r, oc };
}

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

function makers(r, rand) {
  const between = (a, b) => a + (b - a) * rand();
  return {
    /** deska: zaoblený obdélník s mřížkou děr a velkým otvorem (2D booleovské operace – rychlé) */
    plate() {
      const L = between(160, 320);
      const W = between(100, 200);
      const T = between(10, 25);
      let d = r.drawRoundedRectangle(L, W, between(5, 15));
      const nx = 3 + Math.floor(rand() * 5);
      const ny = 2 + Math.floor(rand() * 3);
      const hr = between(3, 6);
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++) d = d.cut(r.drawCircle(hr).translate(-L * 0.36 + (i * L * 0.72) / (nx - 1), -W * 0.32 + (j * W * 0.64) / (ny - 1)));
      d = d.cut(r.drawCircle(between(12, 25)).translate(between(-10, 10), between(-8, 8)));
      return d.sketchOnPlane("XY").extrude(T);
    },
    /** hřídel s osazením a sražením */
    shaft() {
      const r1 = between(8, 15);
      const r2 = r1 * between(1.3, 1.8);
      const l1 = between(40, 90);
      const l2 = between(15, 40);
      let s = r.makeCylinder(r1, l1, [0, 0, 0], [0, 0, 1]).fuse(r.makeCylinder(r2, l2, [0, 0, l1], [0, 0, 1])).fuse(r.makeCylinder(r1 * 0.9, l1 * 0.6, [0, 0, l1 + l2], [0, 0, 1]));
      try {
        s = s.chamfer(r1 * 0.1);
      } catch {
        /* bez sražení */
      }
      return s;
    },
    /** úhelník L se zaobleným vnitřním rohem a dírami */
    bracket() {
      const a = between(40, 80);
      const t = between(5, 10);
      const w = between(30, 60);
      const prof = r.draw([0, 0]).hLine(a).vLine(t).hLine(-(a - t)).vLine(a - t).hLine(-t).close();
      let s = prof.sketchOnPlane("XZ").extrude(w);
      try {
        s = s.fillet(t * 0.8, (e) => e.inDirection("Y"));
      } catch {
        /* bez zaoblení */
      }
      try {
        s = s.cut(r.makeCylinder(between(3, 5), t * 4, [a * 0.6, -w / 2, -t], [0, 0, 1]));
        s = s.cut(r.makeCylinder(between(3, 5), t * 4, [-t, -w / 2, a * 0.6], [1, 0, 0]));
      } catch {
        /* bez děr */
      }
      return s;
    },
    /** štítek s vystouplým písmem (hodně drobných ploch a hran na malém dílu) */
    sign() {
      const glyphs = ["LEV", "HTF", "NIZ", "MAK"][Math.floor(rand() * 4)] + ["ELF", "TIH", "VNE"][Math.floor(rand() * 3)];
      const shape = { L: [[0, 0], [5, 0], [5, 1.6], [1.6, 1.6], [1.6, 9], [0, 9]], E: [[0, 0], [5, 0], [5, 1.5], [1.6, 1.5], [1.6, 3.7], [4.5, 3.7], [4.5, 5.2], [1.6, 5.2], [1.6, 7.5], [5, 7.5], [5, 9], [0, 9]], F: [[0, 0], [1.6, 0], [1.6, 3.7], [4.5, 3.7], [4.5, 5.2], [1.6, 5.2], [1.6, 7.5], [5, 7.5], [5, 9], [0, 9]], T: [[1.8, 0], [3.4, 0], [3.4, 7.4], [5.2, 7.4], [5.2, 9], [0, 9], [0, 7.4], [1.8, 7.4]], I: [[1, 0], [2.6, 0], [2.6, 9], [1, 9]], H: [[0, 0], [1.5, 0], [1.5, 3.8], [3.6, 3.8], [3.6, 0], [5.1, 0], [5.1, 9], [3.6, 9], [3.6, 5.3], [1.5, 5.3], [1.5, 9], [0, 9]], V: [[1.8, 0], [3.4, 0], [5.2, 9], [3.7, 9], [2.6, 2.6], [1.5, 9], [0, 9]], N: [[0, 0], [1.4, 0], [1.4, 5.8], [3.8, 0], [5.2, 0], [5.2, 9], [3.8, 9], [3.8, 3.2], [1.4, 9], [0, 9]], Z: [[0, 0], [5, 0], [5, 1.5], [1.9, 1.5], [5, 7.6], [5, 9], [0, 9], [0, 7.5], [3, 7.5], [0, 1.4]], M: [[0, 0], [1.3, 0], [1.3, 5.6], [2.7, 2.4], [4.1, 5.6], [4.1, 0], [5.4, 0], [5.4, 9], [4.2, 9], [2.7, 5.4], [1.2, 9], [0, 9]], A: [[0, 0], [1.5, 0], [2.6, 6.4], [3.7, 0], [5.2, 0], [3.4, 9], [1.8, 9]], K: [[0, 0], [1.5, 0], [1.5, 3.4], [3.7, 0], [5.4, 0], [2.6, 4.6], [5.2, 9], [3.5, 9], [1.5, 5.6], [1.5, 9], [0, 9]] };
      const [L, W] = [between(56, 70), between(16, 24)];
      const solids = [r.drawRoundedRectangle(L, W, 2).sketchOnPlane("XY").extrude(2)];
      [...glyphs].forEach((ch, i) => {
        let d = r.draw(shape[ch][0]);
        for (const q of shape[ch].slice(1)) d = d.lineTo(q);
        solids.push(d.close().translate(-24 + i * 8, -4.5).sketchOnPlane("XY", 2).extrude(0.8));
      });
      return r.makeCompound(solids);
    },
    /** šroub se šestihrannou hlavou */
    bolt(d) {
      const head = r.drawPolysides(d * 0.95, 6).sketchOnPlane("XY", -d * 0.7).extrude(d * 0.7);
      let s = r.makeCylinder(d / 2, d * 3.5, [0, 0, 0], [0, 0, 1]).fuse(head);
      try {
        s = s.chamfer(d * 0.08, (e) => e.inPlane("XY", d * 3.5));
      } catch {
        /* bez sražení */
      }
      return s;
    },
    nut(d) {
      return r.drawPolysides(d * 0.95, 6).cut(r.drawCircle(d / 2)).sketchOnPlane("XY").extrude(d * 0.8);
    },
    washer(d) {
      return r.drawCircle(d).cut(r.drawCircle(d * 0.55)).sketchOnPlane("XY").extrude(d * 0.18);
    },
  };
}

/** Jedna dávka (samostatná sestava STEP s vlastním kořenem). Vrací bajty a statistiky. */
async function genBatch({ stations: nSt, seed, offset, tag, simple = false, dense = false }) {
  const { r, oc } = await loadOC(); // každá dávka v čerstvé instanci jádra (paměť WASM se neuvolňuje)
  const rand = rng(seed);
  // `simple`: každý díl jen kvádr jiných rozměrů (12 trojúhelníků) – zkouška odezvy hlavního vlákna bez zátěže softwarového
  // vykreslování (stejný počet různých dílů a výskytů, zanedbatelná geometrie)
  const box = () => r.makeBaseBox(20 + rand() * 60, 15 + rand() * 40, 5 + rand() * 20);
  const mk = simple ? { plate: box, shaft: box, bracket: box, bolt: box, nut: box, washer: box } : makers(r, rand);
  const doc = new oc.TDocStd_Document(new oc.TCollection_ExtendedString("XmlOcaf", true));
  oc.XCAFDoc_ShapeTool.SetAutoNaming(false);
  const tool = oc.XCAFDoc_DocumentTool.ShapeTool(doc.Main());
  const ctool = oc.XCAFDoc_DocumentTool.ColorTool(doc.Main());
  const name = (label, s) => oc.TDataStd_Name.Set(label, new oc.TCollection_ExtendedString(s, true));
  const color = (label, rgb) => ctool.SetColor(label, new oc.Quantity_ColorRGBA(rgb[0], rgb[1], rgb[2], 1), oc.XCAFDoc_ColorType.XCAFDoc_ColorSurf);
  const loc = (pos, rotZ = 0, rotX = 0) => {
    const t = new oc.gp_Trsf();
    const t2 = new oc.gp_Trsf();
    t.SetRotation(new oc.gp_Ax1(new oc.gp_Pnt(0, 0, 0), new oc.gp_Dir(0, 0, 1)), (rotZ * Math.PI) / 180);
    t2.SetRotation(new oc.gp_Ax1(new oc.gp_Pnt(0, 0, 0), new oc.gp_Dir(1, 0, 0)), (rotX * Math.PI) / 180);
    const t3 = new oc.gp_Trsf();
    t3.SetTranslation(new oc.gp_Vec(pos[0], pos[1], pos[2]));
    return new oc.TopLoc_Location(t3.Multiplied(t.Multiplied(t2)));
  };
  const root = tool.NewShape();
  name(root, `Linka_${tag}`);
  const add = (make, nm, rgb) => {
    let shape;
    try {
      shape = make();
    } catch {
      shape = r.makeBaseBox(60, 40, 12); // náhradní kvádr (výjimečně selže booleovská operace)
    }
    const l = tool.AddShape(shape.wrapped, false, false);
    name(l, nm);
    color(l, rgb);
    return l;
  };
  // normálie (sdílené výrobky – mnoho instancí)
  const fasteners = [6, 8, 10, 12].map((d) => ({ bolt: add(() => mk.bolt(d), `Sroub_M${d}_${tag}`, [0.55, 0.57, 0.6]), nut: add(() => mk.nut(d), `Matice_M${d}_${tag}`, [0.6, 0.6, 0.55]), washer: add(() => mk.washer(d), `Podlozka_M${d}_${tag}`, [0.7, 0.7, 0.7]) }));
  let products = 12;
  let instances = 0;
  let station = 0;
  const writeDoc = () => {
    const session = new oc.XSControl_WorkSession();
    const w = new oc.STEPCAFControl_Writer(session, false);
    w.SetColorMode(true);
    w.SetNameMode(true);
    oc.Interface_Static.SetIVal("write.step.assembly", 1);
    oc.Interface_Static.SetIVal("write.step.schema", 3);
    oc.Interface_Static.SetCVal("write.step.unit", "MM");
    const f = `/b_${Date.now()}_${Math.random().toString(36).slice(2)}.step`;
    if (!w.Perform(doc, f, new oc.Message_ProgressRange())) throw new Error("STEP se nepodařilo zapsat");
    const data = oc.FS.readFile(f);
    oc.FS.unlink(f);
    w.delete();
    session.delete();
    return data;
  };
  for (;;) {
    const st = tool.NewShape();
    name(st, `Modul_${tag}_${String(station + 1).padStart(3, "0")}`);
    const rgb = [0.35 + 0.5 * rand(), 0.35 + 0.4 * rand(), 0.3 + 0.5 * rand()];
    for (let i = 0; i < 2; i++) {
      tool.AddComponent(st, add(() => mk.plate(), `Deska_${tag}_${station}_${i}`, rgb), loc([0, 0, i * 160]));
      products++;
      instances++;
    }
    for (let i = 0; i < 2; i++) {
      tool.AddComponent(st, add(() => mk.shaft(), `Hridel_${tag}_${station}_${i}`, [0.8, 0.8, 0.82]), loc([-60 + i * 120, 0, 25]));
      products++;
      instances++;
    }
    for (let i = 0; i < 4; i++) {
      const b = add(() => mk.bracket(), `Uhelnik_${tag}_${station}_${i}`, [0.3, 0.45, 0.7]);
      products++;
      tool.AddComponent(st, b, loc([-120 + i * 70, i % 2 ? 70 : -70, 25], (i % 2) * 180));
      instances++;
    }
    // normálie: 2 šrouby + podložka + matice (sdílené výrobky, ~1,5 výskytu na různý díl jako u běžných sestav)
    const f = fasteners[station % fasteners.length];
    for (let i = 0; i < 2; i++) {
      const x = -130 + i * 260;
      tool.AddComponent(st, f.bolt, loc([x, -80, 40], 0, 180));
      tool.AddComponent(st, f.nut, loc([x, -80, -10]));
      instances += 2;
    }
    if (dense) {
      // hustší modul: 15 různých dílů a 50 výskytů (deska, 2 hřídele a 2 úhelníky navíc, 2 štítky, 35 výskytů normálií)
      const more = [["plate", "Deska", [0, 0, 80]], ["shaft", "Hridel", [0, -40, 25]], ["shaft", "Hridel", [0, 40, 25]], ["bracket", "Uhelnik", [-60, 0, 25]], ["bracket", "Uhelnik", [60, 0, 25]], ["sign", "Stitek", [-60, -100, 90]], ["sign", "Stitek", [60, -100, 90]]];
      more.forEach(([k, nm, at], i) => tool.AddComponent(st, add(() => mk[k](), `${nm}_${tag}_${station}_d${i}`, rgb), loc(at, 0, k === "sign" ? 90 : 0)));
      for (let i = 0; i < 31; i++) tool.AddComponent(st, [f.bolt, f.washer, f.nut][i % 3], loc([-140 + Math.floor(i / 3) * 28, 80, 40 - (i % 3) * 16], 0, i % 3 ? 0 : 180));
      products += 7;
      instances += 38;
    }
    const col = station % 8;
    const row = Math.floor(station / 8);
    tool.AddComponent(root, st, loc([offset[0] + col * 420, offset[1] + row * 300, offset[2]], (station % 4) * 90));
    products++;
    station++;
    if (station >= nSt) break;
  }
  tool.UpdateAssemblies();
  const data = writeDoc();
  doc.delete();
  return { data, products, instances, stations: station };
}

/** spojí dávky STEP do jednoho souboru: hlavička z první dávky, DATA všech s přečíslovanými entitami */
function mergeStep(parts) {
  const dec = new TextDecoder();
  const out = [];
  let header = "";
  let off = 0;
  for (const [i, p] of parts.entries()) {
    const txt = dec.decode(p);
    const a = txt.indexOf("DATA;");
    const b = txt.lastIndexOf("ENDSEC;");
    if (i === 0) header = txt.slice(0, a + 5);
    let max = 0;
    out.push(
      txt.slice(a + 5, b).replace(/#(\d+)/g, (_, n) => {
        const v = +n;
        if (v > max) max = v;
        return "#" + (v + off);
      }),
    );
    off += max;
  }
  return Buffer.from(header + out.join("") + "ENDSEC;\nEND-ISO-10303-21;\n");
}

/**
 * `parts` = přibližný počet různých dílů (8 na modul + 12 normálií na dávku); výskytů je ~1,5× víc. Dávka má nejvýš
 * `batch` různých dílů (velké sestavy = více dávek spojených v textu STEP).
 */
export async function generatePerfAsm({ parts = 300, out, batch = 600, seed = 11, simple = false, modules = 0, log = () => undefined } = {}) {
  const t0 = Date.now();
  const n = modules ? 1 : Math.max(1, Math.ceil(parts / batch));
  const per = modules || Math.max(1, Math.round(parts / n / 8));
  const chunks = [];
  let products = 0;
  let instances = 0;
  for (let i = 0; i < n; i++) {
    const b = await genBatch({ stations: per, seed: seed + i * 101, offset: [0, i * 3200, 0], tag: `B${i + 1}`, simple, dense: !!modules });
    chunks.push(b.data);
    products += b.products;
    instances += b.instances;
    log(`  dávka ${i + 1}/${n}: ${(b.data.length / 1048576).toFixed(1)} MB, ${b.products} výrobků, ${b.instances} instancí (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  const data = chunks.length === 1 ? Buffer.from(chunks[0]) : mergeStep(chunks);
  if (out) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, data);
  }
  return { bytes: data.length, products, instances, ms: Date.now() - t0 };
}

/**
 * Vlna 26 (A3): `n` výskytů dvou výrobků (šroub, matice) v podsestavách po nejvýš `per` výskytech – zkouška instancí
 * (paměť a kreslení nesmí růst s počtem výskytů × velikost sítě).
 */
export async function generateBolts({ n = 30000, per = 500, out } = {}) {
  const t0 = Date.now();
  const { r, oc } = await loadOC();
  const mk = makers(r, rng(7));
  const doc = new oc.TDocStd_Document(new oc.TCollection_ExtendedString("XmlOcaf", true));
  oc.XCAFDoc_ShapeTool.SetAutoNaming(false);
  const tool = oc.XCAFDoc_DocumentTool.ShapeTool(doc.Main());
  const name = (l, s) => oc.TDataStd_Name.Set(l, new oc.TCollection_ExtendedString(s, true));
  const loc = (x, y, z) => {
    const t = new oc.gp_Trsf();
    const v = new oc.gp_Vec(x, y, z);
    t.SetTranslation(v);
    const l = new oc.TopLoc_Location(t);
    v.delete();
    t.delete();
    return l;
  };
  const part = (shape, s) => {
    const l = tool.AddShape(shape.wrapped, false, false);
    name(l, s);
    return l;
  };
  const bolt = part(mk.bolt(8), "Sroub_M8");
  const nut = part(mk.nut(8), "Matice_M8");
  const root = tool.NewShape();
  name(root, "Pole_sroubu");
  const cols = Math.ceil(Math.sqrt(n / 2));
  for (let m = 0; m * per < n; m++) {
    const st = tool.NewShape();
    name(st, `Modul_${String(m + 1).padStart(4, "0")}`);
    for (let i = m * per; i < Math.min(n, (m + 1) * per); i++) {
      const k = i >> 1;
      tool.AddComponent(st, i & 1 ? nut : bolt, loc((k % cols) * 24, Math.floor(k / cols) * 24, i & 1 ? 14 : 0));
    }
    tool.AddComponent(root, st, loc(0, 0, 0));
  }
  tool.UpdateAssemblies();
  const session = new oc.XSControl_WorkSession();
  const w = new oc.STEPCAFControl_Writer(session, false);
  w.SetNameMode(true);
  oc.Interface_Static.SetIVal("write.step.assembly", 1);
  oc.Interface_Static.SetCVal("write.step.unit", "MM");
  if (!w.Perform(doc, "/b.step", new oc.Message_ProgressRange())) throw new Error("STEP se nepodařilo zapsat");
  const data = oc.FS.readFile("/b.step");
  if (out) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, data);
  }
  return { bytes: data.length, products: 2, instances: n, ms: Date.now() - t0 };
}

/** Zopakuje sestavu ze souboru `from` (do ~500 MB) `copies`krát s posunutými čísly entit; do paměti se nevejde víc než jedna kopie. */
export function repeatStep({ from, copies, out }) {
  const t0 = Date.now();
  const txt = fs.readFileSync(from, "latin1");
  const a = txt.indexOf("DATA;") + 5;
  const b = txt.lastIndexOf("ENDSEC;");
  const fd = fs.openSync(out, "w");
  let bytes = fs.writeSync(fd, txt.slice(0, a), null, "latin1");
  let max = 0;
  for (const m of txt.slice(Math.max(a, b - 2_000_000), b).matchAll(/#(\d+)/g)) max = Math.max(max, +m[1]);
  for (let c = 0; c < copies; c++) {
    const off = c * max;
    for (let i = a; i < b; ) {
      // úsek končí celým příkazem, aby se číslo entity nerozdělilo
      const e = i + 32e6 >= b ? b : txt.lastIndexOf(";\n", i + 32e6) + 2;
      const part = txt.slice(i, e);
      bytes += fs.writeSync(fd, off ? part.replace(/#(\d+)/g, (_, n) => "#" + (+n + off)) : part, null, "latin1");
      i = e;
    }
  }
  bytes += fs.writeSync(fd, "ENDSEC;\nEND-ISO-10303-21;\n");
  fs.closeSync(fd);
  return { bytes, products: copies, instances: 0, ms: Date.now() - t0 };
}

/** cesta k vygenerovanému souboru v dočasné složce (vytvoří ho jen jednou) */
export async function ensurePerfAsm({ parts = 300, dir = os.tmpdir(), log } = {}) {
  const file = path.join(dir, `mn-perf-${parts}.step`);
  if (fs.existsSync(file) && fs.statSync(file).size > 1000) return file;
  await generatePerfAsm({ parts, out: file, log });
  return file;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const arg = (k, d) => {
    const i = process.argv.indexOf(`--${k}`);
    return i > 0 ? process.argv[i + 1] : d;
  };
  const parts = Number(arg("parts", "300"));
  const bolts = Number(arg("bolts", "0"));
  const out = arg("out", path.join(os.tmpdir(), bolts ? `mn-perf-b${bolts}.step` : `mn-perf-${parts}.step`));
  const copies = Number(arg("copies", "0"));
  const res = copies ? repeatStep({ from: arg("from"), copies, out }) : bolts ? await generateBolts({ n: bolts, out }) : await generatePerfAsm({ parts, modules: Number(arg("modules", "0")), out, batch: Number(arg("batch", "600")), simple: process.argv.includes("--simple"), log: (s) => console.log(s) });
  console.log(`${out}: ${(res.bytes / 1048576).toFixed(1)} MB, ${res.products} výrobků, ${res.instances} instancí, ${(res.ms / 1000).toFixed(0)} s`);
}
