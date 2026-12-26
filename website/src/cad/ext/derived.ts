/**
 * GUI-B09 (vlna 24, kolo 4): Odvozený díl ze sestavy (svařenec). Data = snímek komponent sestavy (cad/derived-part.ts); stavba
 * složí komponenty na svá místa (táž funkce jako export sestavy – asm-kernel `assemblyShape`) a u svařence je sloučí do jednoho
 * tělesa. Vstupní bod je v sestavě (tlačítko Svařenec / odvozený díl, text `sestava odvozený díl`), proto prvek není na pásu dílu.
 */
import { tr } from "../i18n";
import * as r from "replicad";
import { asmShapeBuilder } from "../asm-shape-hook";
import { DERIVED_EXT, type DerivedData } from "../derived-part";
import { subShapes } from "../fastbox";
import { registerExt, type Shape } from "./registry";

registerExt({
  ext: DERIVED_EXT,
  label: tr("Odvozený díl ze sestavy"),
  icon: "asm-derived",
  tone: "create",
  tab: "create",
  group: "Pokročilé úpravy",
  hidden: true,
  hint: tr("svařenec: díly sestavy na svých místech jako jeden díl, s vazbou na sestavu"),
  make: () => ({ source: "", join: "fuse", count: 0, sig: "" }),
  params: [
    {
      key: "join",
      label: tr("Tělesa"),
      kind: "enum",
      options: [
        { v: "fuse", l: tr("Sloučit do jednoho tělesa (svařenec)") },
        { v: "keep", l: tr("Ponechat díly jako oddělené objemy") },
      ],
    },
  ],
  build: async (d, ctx) => {
    const data = d as unknown as DerivedData;
    if (!data.asm?.components?.length) throw new Error(tr("Odvozený díl nemá snímek sestavy – vytvořte ho v sestavě tlačítkem Svařenec / odvozený díl."));
    const build = asmShapeBuilder();
    if (!build) throw new Error(tr("Stavba sestavy není v tomto jádře dostupná – odvozený díl nelze postavit."));
    const comp = await build(data.asm);
    if (!comp) throw new Error(tr("Sestava „{0}“ nemá žádné viditelné těleso.", data.source));
    let shape: Shape = comp;
    if (data.join !== "keep") {
      const solids = subShapes(comp, "SOLID").map((s) => r.cast(s as never) as Shape);
      if (solids.length > 1) {
        let acc = solids[0];
        for (const s of solids.slice(1)) acc = acc.fuse(s) as Shape;
        shape = acc;
      } else if (solids.length === 1) shape = solids[0];
    }
    return ctx.body ? (ctx.body.fuse(shape) as Shape) : shape;
  },
});
