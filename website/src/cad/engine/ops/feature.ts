/**
 * Prvek z textového příkazu (kvádr, vysunout, díra, prvek …): odkazy, tělesa a režim (`prepare`), díra / text bez
 * souřadnice z na povrch tělesa podle sítě (`fillTop`), poznámka parseru, upozornění na vybrané hrany v aplikaci.
 */
import { topAt } from "../../agent";
import { fillHoleTops } from "../../agent-hole";
import { tr } from "../../i18n";
import { springDocMaterial } from "../../springs";
import { springMaterialNote } from "../../springs/material-check";
import { MATERIALS } from "@/lib/mesh-metrics";
import { buildDoc, prepare, runOf } from "../run-doc";
import { kv, vec } from "../kv";
import { fmtNum } from "../protocol";
import { coded, say, sayKv, type OpHandler, type OpCtx } from "./util";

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
  await buildDoc(ctx).catch(() => null);
  const all = await k.datumGfx(runOf(ctx).doc).catch(() => null);
  const g = all?.find((x) => x.id === id)?.gfx;
  if (!g) return false;
  // řádek měření (`= L<n> measure "<díl>" datum=csys origin=… x=… y=… z=…` + čitelný výpis), ne poznámka
  const m = { ...ctx, kind: "measure" } as OpCtx;
  if (g.kind === "csys") sayKv(m, kv([["datum", "csys"], ["origin", vec(g.origin)], ["x", vec(g.x)], ["y", vec(g.y)], ["z", vec(g.z)]]), tr("{0}: počátek {1} · osa X {2} · osa Y {3} · osa Z {4}", name, vt(g.origin), vt(g.x), vt(g.y), vt(g.z)));
  else if (g.kind === "axis") sayKv(m, kv([["datum", "axis"], ["origin", vec(g.origin)], ["dir", vec(g.dir)], ["len", g.length]]), tr("{0}: bod osy {1} · směr {2} · délka {3} mm", name, vt(g.origin), vt(g.dir), fmtNum(g.length, 3)));
  else sayKv(m, kv([["datum", "point"], ["at", vec(g.p)]]), tr("{0}: bod {1}", name, vt(g.p)));
  return true;
}

export const featureOp: OpHandler<"feature"> = async (op, ctx) => {
  const r = runOf(ctx);
  const f = prepare(ctx, op.feature);
  if (op.fillTop) {
    const res = await buildDoc(ctx);
    if (!res.metrics) throw new Error(tr("není těleso, na jehož povrch by se prvek umístil – zadejte i souřadnici z"));
    if (f.type === "hole") {
      // povrch tělesa přímo v místě díry (podle sítě) – deska i vedle vyššího náboje; mimo těleso = obálka + upozornění;
      // více poloh (`v x y v x y z …`): jen polohy zadané dvěma čísly (fillHoleTops, agent-hole.ts – vlna 15)
      // 5.2 č. 18: díra mimo povrch nikdy tiše – ⚠ hole.no-surface (začíná na obálce tělesa)
      const metrics = res.metrics;
      fillHoleTops(f, op.fillPoints, (u, v) => topAt(res.mesh, f.axis, u, v), metrics.bbox, op.line, (u, v, at) => coded(ctx, "hole.no-surface", { text: tr("v místě [{0}; {1}] není povrch tělesa – díra začíná na obálce tělesa ({2})", u, v, at) }));
    } else if (f.type === "text" && f.plane.kind === "base") {
      const h = f.plane.name === "XY" ? topAt(res.mesh, "Z", f.position[0], f.position[1]) : null;
      f.plane.offset = h ?? res.metrics.bbox[1][f.plane.name === "XY" ? 2 : f.plane.name === "XZ" ? 1 : 0];
    }
  }
  // RPL-SPRING-01: prázdný díl s první pružinou převezme její materiál (třída + označení do razítka) – jako průvodce pružin
  const springMat = springDocMaterial(r.doc, f);
  r.doc.features.push(f);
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
