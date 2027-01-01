// Zmenšení modelu motoru pro úvodní stránku: node zmensit-motor.mjs vstup.glb výstup.glb [chyba mm] [podsestava.glb …]
// vstup = `export glb` sestavy z testdata/proudovy-motor; výstup = public/cad/ukazky/proudovy-motor.glb (chyba 0.6)
// Potřebuje balíčky @gltf-transform/core, extensions, functions a meshoptimizer (nejsou v závislostech webu, nainstalujte je mimo repozitář).
import { NodeIO } from "@gltf-transform/core";
import { EXTMeshGPUInstancing, ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { mergeDocuments, unpartition, weldPrimitive, simplifyPrimitive, dedup, prune, meshopt } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from "meshoptimizer";
const [, , src, dst, mm = "0.08", ...news] = process.argv;
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const doc = await io.read(src);
// nové podoby podsestav: vymění uzel stejného jména
for (const f of news) {
  mergeDocuments(doc, await io.read(f));
  const [main, add] = doc.getRoot().listScenes(), root = main.listChildren()[0], fresh = add.listChildren()[0], old = root.listChildren().find((n) => n.getName() === fresh.getName());
  if (!old || fresh.listChildren().length !== old.listChildren().length) throw new Error("podsestava nesedí " + f);
  for (const c of old.listChildren()) c.dispose();
  for (const c of fresh.listChildren()) old.addChild(c);
  add.dispose(); fresh.dispose();
  console.log("vyměněno", old.getName(), old.listChildren().map((n) => n.getName()).join(", "));
}
const uses = new Map(); for (const n of doc.getRoot().listNodes()) { const m = n.getMesh(); if (m) uses.set(m, (uses.get(m) ?? 0) + 1); }
let a = 0, b = 0; const rows = [];
for (const m of doc.getRoot().listMeshes()) {
  let t0 = 0, t1 = 0;
  for (const p of m.listPrimitives()) {
    const P = p.getAttribute("POSITION"), lo = P.getMinNormalized([]), hi = P.getMaxNormalized([]);
    const ext = Math.max(...hi.map((v, i) => v - lo[i]));
    t0 += p.getIndices().getCount() / 3;
    weldPrimitive(p, {});
    // hladké vnější plochy jemně, lopatky a skříně uvnitř hruběji
    const n = uses.get(m) ?? 1, e = +mm * (n > 20 ? 1.6 : /^(Kryt|Vstupní ústrojí|Obtoková|Kužel|Výstupní (kužel|tryska))/.test(m.getName()) ? 0.7 : 1.3);
    simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: 0, error: e / ext, lockBorder: true });
    t1 += p.getIndices().getCount() / 3;
  }
  a += t0 * (uses.get(m) ?? 0); b += t1 * (uses.get(m) ?? 0); rows.push([m.getName(), t0, t1, uses.get(m)]);
}
// kusy téhož dílu v jedné podsestavě = jeden uzel s polohami (menší soubor, jedno vykreslení)
const ext = doc.createExtension(EXTMeshGPUInstancing).setRequired(true), buf = doc.getRoot().listBuffers()[0];
const walk = (n, f) => { for (const c of n.listChildren()) { walk(c, f); f(c); } };
for (const top of doc.getRoot().listScenes()[0].listChildren()[0].listChildren()) {
  for (const [m, ns] of sets) {
    if (ns.length < 2) continue;
    if (ns.some((n) => n.listParents().every((p) => p !== top))) { console.log("vnořený", m.getName()); continue; }
    const attr = (t, get) => doc.createAccessor().setType(t).setArray(new Float32Array(ns.flatMap(get))).setBuffer(buf);
    const b = ext.createInstancedMesh().setAttribute("TRANSLATION", attr("VEC3", (n) => n.getTranslation())).setAttribute("ROTATION", attr("VEC4", (n) => n.getRotation()));
    const s = ns.some((n) => n.getScale().some((v) => Math.abs(v - 1) > 1e-6)); if (s) throw new Error("měřítko " + m.getName());
    top.addChild(doc.createNode(m.getName()).setMesh(m).setExtension("EXT_mesh_gpu_instancing", b));
    for (const n of ns) n.dispose();
  }
}
for (const n of doc.getRoot().listNodes()) if (!n.getMesh() || 1) { const e = n.getExtras(); if (!Object.keys(e).length) n.setExtras({}); }
await doc.transform(unpartition(), dedup(), prune({ keepAttributes: false }), meshopt({ encoder: MeshoptEncoder, level: "high" }));
await io.write(dst, doc);
rows.sort((x, y) => y[2] * y[3] - x[2] * x[3]); for (const r of rows.slice(0, 12)) console.log(...r);
console.log("trojúhelníků", a, "→", b);
