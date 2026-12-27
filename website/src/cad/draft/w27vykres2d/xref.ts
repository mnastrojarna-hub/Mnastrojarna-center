/**
 * Připojené výkresy (XREF): DWG nebo DXF jen odkazuje na jiný soubor a jeho obsah v sobě nemá. Uživatel chybějící soubor přiloží,
 * program ho podle názvu dosadí na místo – hladiny dostanou předponu „soubor$0$“ jako po svázání v AutoCADu.
 */
import { tr } from "../../i18n";
import { registerCommand } from "../commands";
import { mergeDraftInto } from "../io/merge";
import { DEFPOINTS, LAYER0, mapAllEntities, type DraftBlock, type DraftModel } from "../model";
import { DraftTx } from "../tx";
import { fileBytes, pickFiles, stem } from "./attach-files";
import { otherDrafts } from "./compare";

declare module "../model" {
  interface DraftBlock {
    /** připojený výkres: cesta ze zdrojového souboru; `file` = soubor, který uživatel přiložil (chybí = obsah není) */
    xref?: { path: string; file?: string };
  }
}

export const xrefBlocks = (m: DraftModel): DraftBlock[] => (m.blocks ?? []).filter((b) => b.xref);
export const missingXrefs = (m: DraftModel): string[] => xrefBlocks(m).filter((b) => !b.xref!.file).map((b) => b.name);
const keys = (b: DraftBlock) => [stem(b.xref!.path), stem(b.name.split("$0$").pop()!)].filter(Boolean);

/** obsah zdroje s předponou, aby se hladiny a bloky nepletly s výkresem */
function prefixed(src: DraftModel, p: string): DraftModel {
  const n = (s: string) => (s === LAYER0 || s.toLowerCase() === DEFPOINTS.toLowerCase() ? s : `${p}$0$${s}`);
  const names = new Map((src.blocks ?? []).filter((b) => !b.name.startsWith("*")).map((b) => [b.name, n(b.name)]));
  const m = mapAllEntities(src, (e) => {
    const b = (e as { block?: string }).block;
    return { ...e, layer: n(e.layer), ...(b && names.has(b) ? { block: names.get(b) } : {}) } as typeof e;
  });
  return { ...m, layers: m.layers.map((l) => ({ ...l, name: n(l.name) })), blocks: m.blocks?.map((b) => (names.has(b.name) ? { ...b, name: names.get(b.name)! } : b)) };
}

/** dosadí obsah do bloku; vrací model a počet prvků */
export function fillXref(m: DraftModel, block: string, file: string, src: DraftModel): { model: DraftModel; count: number } {
  // měřítko nese vložení ve výkresu, obsah se dosadí v číslech zdroje
  const s = prefixed({ ...src, vars: { ...src.vars, units: m.vars.units } }, block);
  const tx = new DraftTx({ ...m, entities: [] });
  mergeDraftInto(tx, s);
  const r = tx.model;
  return { count: r.entities.length, model: { ...r, entities: m.entities, blocks: (r.blocks ?? []).map((b) => (b.name === block ? { ...b, entities: r.entities, xref: { ...b.xref!, file } } : b)) } };
}

registerCommand({
  id: "XREF",
  names: { cs: ["připojené-výkresy", "připojit-výkres"], en: ["xref", "xattach"], de: ["xref-laden", "externe-referenz"] },
  alias: ["XR"],
  group: "output",
  desc: () => tr("doplní výkresy, na které se otevřený soubor jen odkazuje (XREF): přiložte chybějící DWG nebo DXF a dosadí se na své místo podle názvu"),
  usage: () => tr("připojené-výkresy | připojené-výkresy \"motor.dwg\" | připojené-výkresy \"motor.dxf\" <base64>"),
  async: async (c, a) => {
    const all = xrefBlocks(c.tx.model);
    const miss = missingXrefs(c.tx.model);
    c.out("xrefs", all.map((b) => ({ name: b.name, path: b.xref!.path, file: b.xref!.file ?? null })));
    if (!all.length) throw new Error(tr("tenhle výkres žádný připojený výkres nemá; jiný soubor vložíte přes Vložit jiný výkres"));
    if (!a.length) {
      if (miss.length) c.log(tr("chybí připojené výkresy: {0}", all.filter((b) => !b.xref!.file).map((b) => `${b.name} (${b.xref!.path || "?"})`).join(", ")));
      else c.log(tr("připojené výkresy jsou všechny: {0}", all.map((b) => `${b.name} ← ${b.xref!.file}`).join(", ")));
      if (c.interactive) pickFiles(".dwg,.dxf", true, "XREF");
      return;
    }
    let done = 0;
    for (let i = 0; i < a.length; i++) {
      const name = a[i];
      const b64 = a[i + 1] && a[i + 1].length > 200 && /^[A-Za-z0-9+/=]+$/.test(a[i + 1]) ? a[++i] : undefined;
      const left = xrefBlocks(c.tx.model).filter((b) => !b.xref!.file);
      const hits = xrefBlocks(c.tx.model).filter((b) => keys(b).includes(stem(name)));
      // jediný chybějící a jediný přiložený soubor patří k sobě, i když ho někdo přejmenoval
      const to = hits.length ? hits : left.length === 1 && a.length <= 2 ? left : [];
      if (!to.length) {
        c.log(tr("⚠ „{0}“ k žádnému připojenému výkresu nepatří – chybí: {1}", name, left.map((b) => b.name).join(", ") || "—"));
        continue;
      }
      // přiložený soubor má přednost, jinak otevřený výkres téhož názvu
      let src: DraftModel;
      try {
        src = (await (await import("../io")).draftImport(name, await fileBytes(name, b64))).model;
      } catch (e) {
        const open = b64 ? undefined : otherDrafts(c.tx.model).find((d) => stem(d.name) === stem(name))?.draft;
        if (!open) throw e;
        src = open;
      }
      for (const b of to) {
        const r = fillXref(c.tx.model, b.name, name, src);
        c.tx.setModel(() => r.model);
        done++;
        c.log(tr("✓ „{0}“ doplněn ze souboru {1}: {2} prvků", b.name, name, r.count));
        if (src.vars.units !== c.tx.model.vars.units) c.log(tr("⚠ „{0}“ je v jiných jednotkách ({1}, výkres {2}) – zkontrolujte velikost", b.name, src.vars.units, c.tx.model.vars.units));
      }
    }
    if (!done) throw new Error(tr("nic se nedoplnilo"));
    c.session.zoom = { kind: "extents" };
    const rest = missingXrefs(c.tx.model);
    if (rest.length) c.log(tr("ještě chybí: {0}", rest.join(", ")));
  },
});
