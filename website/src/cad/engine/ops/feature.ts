/**
 * Prvek z textového příkazu (kvádr, vysunout, díra, prvek …): odkazy, tělesa a režim (`prepare`), díra / text bez
 * souřadnice z na povrch tělesa podle sítě (`fillTop`), poznámka parseru, upozornění na vybrané hrany v aplikaci.
 */
import { insertAtBar } from "../../rollback";
import { topAt } from "../../agent";
import { fillHoleTops } from "../../agent-hole";
import { tr } from "../../i18n";
import { springDocMaterial } from "../../springs";
import { springMaterialNote } from "../../springs/material-check";
import { MATERIALS } from "@/lib/mesh-metrics";
import { buildDoc, prepare, runOf, topology } from "../run-doc";
import { kv, vec } from "../kv";
import { fmtNum } from "../protocol";
import { coded, say, sayKv, type OpHandler, type OpCtx } from "./util";
import { docBeforeHoles, onSurface } from "../../w28rychlost/hole-base";
import { quiet } from "../../w28hlaseni/quiet";

const vt = (v: readonly number[]) => `[${v.map((x) => fmtNum(x, 3)).join("; ")}]`;

/**
 * MOD-csys (protokol TEXT/GUI): pomocná osa, bod a souřadný systém se po přidání změří – poloha počátku a směry os z jádra
 * (`datumGfx`, totéž, co kreslí 3D okno), aby šla porovnat cesta textem a myší. Neřešitelný odkaz řádek nedá (chybu ohlásí
 * stavba prvku ✗ feature.failed).
 */
export async function datumMeasure(ctx: OpCtx, id: string, name: string): Promise<boolean> {
  const k = ctx.host.kernel;
  if (typeof k.datumGfx !== "function") return false;
  // odkazy pomocných prvků se v jádře řeší nad naposledy postaveným tělesem – nejdřív postavit TENTO dokument
  await buildDoc(ctx).catch((bug0) => quiet(bug0, "feature.datumMeasure", null));
  const all = await k.datumGfx(runOf(ctx).doc).catch((bug0) => quiet(bug0, "feature.all", null));
  const g = all?.find((x) => x.id === id)?.gfx;
  if (!g) return false;
  // řádek měření (`= L<n> measure "<díl>" datum=csys origin=… x=… y=… z=…` + čitelný výpis), ne poznámka
  const m = { ...ctx, kind: "measure" } as OpCtx;
  if (g.kind === "csys") sayKv(m, kv([["datum", "csys"], ["origin", vec(g.origin)], ["x", vec(g.x)], ["y", vec(g.y)], ["z", vec(g.z)]]), tr("{0}: počátek {1} · osa X {2} · osa Y {3} · osa Z {4}", name, vt(g.origin), vt(g.x), vt(g.y), vt(g.z)));
  else if (g.kind === "axis") sayKv(m, kv([["datum", "axis"], ["origin", vec(g.origin)], ["dir", vec(g.dir)], ["len", g.length]]), tr("{0}: bod osy {1} · směr {2} · délka {3} mm", name, vt(g.origin), vt(g.dir), fmtNum(g.length, 3)));
  else sayKv(m, kv([["datum", "point"], ["at", vec(g.p)]]), tr("{0}: bod {1}", name, vt(g.p)));
  return true;
}

/** síť převrácená podél osy: nejnižší bod je nejvyšší */
function flipMesh<M extends { vertices: Float32Array | number[] }>(m: M, axis: "X" | "Y" | "Z"): M {
  const k = axis === "X" ? 0 : axis === "Y" ? 1 : 2;
  const vertices = Float32Array.from(m.vertices);
  for (let i = k; i < vertices.length; i += 3) vertices[i] = -vertices[i];
  return { ...m, vertices };
}

export const featureOp: OpHandler<"feature"> = async (op, ctx) => {
  const r = runOf(ctx);
  const f = prepare(ctx, op.feature);
  if (op.fillTop) {
    // řada děr: povrch z tělesa před nimi, když se okraje nedotknou; místo mimo těleso rozhodne až celý díl (w28rychlost/hole-base.ts)
    const before = f.type === "hole" ? docBeforeHoles(r.doc, f) : r.doc;
    let res = before === r.doc ? await buildDoc(ctx) : await ctx.host.kernel.build(before);
    if (before !== r.doc && f.type === "hole" && !onSurface(res.mesh, f)) res = await buildDoc(ctx);
    if (!res.metrics) throw new Error(tr("není těleso, na jehož povrch by se prvek umístil – zadejte i souřadnici z"));
    if (f.type === "hole") {
      // povrch tělesa přímo v místě díry (podle sítě) – deska i vedle vyššího náboje; mimo těleso = obálka + upozornění;
      // více poloh (`v x y v x y z …`): jen polohy zadané dvěma čísly (fillHoleTops, agent-hole.ts – vlna 15)
      // 5.2 č. 18: díra mimo povrch nikdy tiše – ⚠ hole.no-surface (začíná na obálce tělesa)
      const metrics = res.metrics;
      // MO28-02: „obráceně“ vrtá v kladném směru osy, díra tedy začíná na opačném (nejnižším) konci tělesa – dřív začala
      // na horním povrchu a vrtala ven do vzduchu. Síť se převrátí, hledání nejvyššího bodu zůstává společné.
      const up = f.flip && !f.dirDef;
      const seen = (m: typeof res.mesh) => (up && m ? flipMesh(m, f.axis) : m);
      const bbox: typeof metrics.bbox = up ? [metrics.bbox[1], metrics.bbox[0]] : metrics.bbox;
      const mesh = seen(res.mesh);
      // vlna 25 kolo 8 (a21e): začátek na rovině, kde vrták dosedne (obvod díry), ne na dně drážky v ose (w25a21e/hole-rim.ts)
      const { rimTop, stockDoc } = await import("../../w25a21e/hole-rim");
      const rimNotes: string[] = [];
      // obvod díry nerovný (zuby / drážky) → rovina čela z tělesa bez odebírajících prvků (jedno sestavení navíc, jen tehdy)
      const { ui, vi } = f.axis === "X" ? { ui: 1, vi: 2 } : f.axis === "Y" ? { ui: 0, vi: 2 } : { ui: 0, vi: 1 };
      const cands = [f.position, ...(f.points ?? []).flatMap((q) => (q.kind === "xyz" ? [q.p] : []))];
      let stock: typeof res.mesh | null = null;
      if (cands.some((p) => rimTop(mesh, f.axis, p[ui], p[vi], f.diameter / 2, topAt).textured)) {
        try {
          stock = seen((await ctx.host.kernel.build(stockDoc(runOf(ctx).doc)))?.mesh ?? null);
        } catch {
          stock = null;
        }
      }
      const top = (u: number, v: number) => {
        const t0 = rimTop(mesh, f.axis, u, v, f.diameter / 2, topAt);
        const sh = t0.textured && stock ? topAt(stock, f.axis, u, v) : null;
        const t = sh !== null && t0.h !== null && sh >= t0.h - 1e-6 ? { ...t0, h: sh } : t0;
        if (t.h !== null && t.axisH !== null && t.h - t.axisH > 1e-3) rimNotes.push(tr("ℹ díra v [{0}; {1}] začíná na čele {2} (obvod díry) – v ose je povrch níž ({3}, drážka / prohlubeň); hloubka se měří od čela", fmtNum(u, 3), fmtNum(v, 3), fmtNum(up ? -t.h : t.h, 3), fmtNum(up ? -t.axisH : t.axisH, 3)));
        return up && t.h !== null ? -t.h : t.h;
      };
      fillHoleTops(f, op.fillPoints, top, bbox, op.line, (u, v, at) => coded(ctx, "hole.no-surface", { text: tr("v místě [{0}; {1}] není povrch tělesa – díra začíná na obálce tělesa ({2})", u, v, at) }));
      if (rimNotes.length) say(ctx, ...rimNotes.slice(0, 4));
    } else if (f.type === "text" && f.plane.kind === "base") {
      const h = f.plane.name === "XY" ? topAt(res.mesh, "Z", f.position[0], f.position[1]) : null;
      f.plane.offset = h ?? res.metrics.bbox[1][f.plane.name === "XY" ? 2 : f.plane.name === "XZ" ? 1 : 0];
    }
  }
  if (f.type === "hole" && !op.fillTop && r.doc.features.length) {
    const { drillsOutward } = await import("../../w28hlaseni/hole-side");
    if (await drillsOutward(r.doc, f, async (d) => (await ctx.host.kernel.build(d).catch((bug0) => quiet(bug0, "feature.side", null)))?.metrics?.bbox ?? null)) {
      f.flip = true;
      say(ctx, tr("ℹ {0}: bod leží na spodní straně tělesa, vrtá se dovnitř (+{1}) – opačný směr by nic neodebral", f.name, f.axis));
    }
  }
  if (f.type === "ext" && f.ext === "body.place") await (await import("../../w27tvary/engine")).anchorPlaceRefs(f, r.doc, ctx.host.kernel);
  // vlna 25 kolo 17 (S17-09): ohyb z hrany / lem bez hran = výchozí rovné hrany obrysu horní plochy (zapsané čísly)
  if (f.type === "ext" && (f.ext === "sheet.flange" || f.ext === "sheet.hem") && !(f.data?.edges as unknown[] | undefined)?.length) {
    const { fillDefaultSheetEdges } = await import("../../w25shdx17/sheet-edges");
    const note = fillDefaultSheetEdges(r.doc, f, await topology(ctx, f.body).catch((bug0) => quiet(bug0, "feature.note", null)));
    if (note) say(ctx, note);
  }
  // RPL-SPRING-01: prázdný díl s první pružinou převezme její materiál (třída + označení do razítka) – jako průvodce pružin
  const springMat = springDocMaterial(r.doc, f);
  insertAtBar(r.doc.features, f); // posuvník stromu: na místo posuvníku (rollback.ts)
  r.added.push(f);
  r.changed = true;
  say(ctx, tr("→ {0} ({1}) přidán – výsledek po výpočtu níže", f.name, f.type));
  if (springMat && (springMat.material !== r.doc.material || springMat.materialName !== r.doc.materialName)) {
    r.doc = { ...r.doc, ...springMat, materialBy: "agent" };
    const cls = MATERIALS.find((x) => x.id === springMat.material) ?? MATERIALS[0];
    say(ctx, tr("✓ materiál „{0}“ = označení do razítka, třída „{1}“ ({2} g/cm³)", springMat.materialName, cls.label, cls.density));
  }
  // VER6-PRUZINA-MATERIAL: díl s prvky si materiál ponechá – nesoulad tříd (nerez pružina v ocelovém dílu) ⚠ s návrhem
  const springNote = springMaterialNote(r.doc, f);
  if (springNote) coded(ctx, "spring.material-mismatch", { text: springNote });
  if (op.note) say(ctx, `  ${op.note}`); // např. vrták závitové díry zadaný ručně (agent-hole.ts)
  if (f.type === "datumAxis" || f.type === "datumPoint" || f.type === "csys") await datumMeasure(ctx, f.id, f.name);
  const selNote = ctx.host.ui?.selectionNote?.(f) ?? null; // zaoblit 3 při vybraných hranách: všechny hrany, ne výběr
  if (selNote) say(ctx, selNote);
};
