/** Texty najednou (DD27-11): najít a nahradit ve všech popiscích, změnit výšku více textů. */
import { tr } from "../../i18n";
import { registerCommand, type CmdGen } from "../commands";
import { nothing, pickObjects, unlocked } from "../edit/shared";
import { mapAllEntities, type DraftEntity } from "../model";
import { setSelection } from "../session";
import { findLayer } from "../layers";
import { textFields } from "./cmd-pick";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** prvek s nahrazeným textem (stejný objekt = beze změny); počet náhrad se přičte do `n` */
export function replaceIn(e: DraftEntity, re: RegExp, to: string, n: { v: number }): DraftEntity {
  const f = (s: string) => s.replace(re, () => (n.v++, to));
  if (!textFields(e).some((s) => (re.lastIndex = 0, re.test(s)))) return e;
  if (e.type === "text" || e.type === "mtext" || e.type === "tolerance") return { ...e, s: f(e.s) };
  if (e.type === "dimension" || e.type === "leader" || e.type === "surfsym") return { ...e, text: f(e.text ?? "") } as DraftEntity;
  if (e.type === "insert") return { ...e, attribs: e.attribs?.map((a) => ({ ...a, value: f(a.value) })) };
  return e;
}

registerCommand({
  id: "FIND",
  names: { cs: ["najít", "najít-nahradit"], en: ["find", "find-replace"], de: ["suchen", "suchen-ersetzen"] },
  group: "annotate",
  desc: () => tr("najde text v popiscích, kótách, odkazech a razítku; s druhým údajem ho všude nahradí (i v listech a blocích)"),
  usage: () => tr("najít \"M8\" | najít \"M8\" \"M10\" | najít \"starý text\" \"\""),
  run: function* (c): CmdGen {
    const a = yield { k: "text", msg: tr("Jaký text hledat?") };
    if (a.k !== "text" || !a.s.trim()) return;
    const re = new RegExp(esc(a.s), "gi");
    const hits = c.tx.entities.filter((e) => textFields(e).some((s) => (re.lastIndex = 0, re.test(s)))).map((e) => e.id);
    let to: string | null = null;
    if (c.interactive || c.moreInput?.()) {
      if (c.interactive) setSelection(c.session, hits);
      const b = yield { k: "text", msg: tr("Nalezeno {0}. Čím nahradit? (Enter = jen vybrat)", hits.length), none: true };
      to = b.k === "text" ? b.s : null;
    }
    if (to === null) {
      setSelection(c.session, hits);
      c.out("selection", hits);
      return c.log(hits.length ? tr("✓ nalezeno a vybráno: {0}", hits.length) : tr("text „{0}“ ve výkresu není", a.s));
    }
    const n = { v: 0 };
    let locked = 0;
    const m0 = c.tx.model;
    const r = to;
    c.tx.setModel((m) =>
      mapAllEntities(m, (e) => {
        if (!findLayer(m0, e.layer)?.locked) return replaceIn(e, re, r, n);
        if (textFields(e).some((s) => (re.lastIndex = 0, re.test(s)))) locked++;
        return e;
      }),
    );
    c.out("replaced", n.v);
    if (!n.v) return c.log(tr("text „{0}“ ve výkresu není", a.s));
    c.log(tr("✓ nahrazeno {0}×: „{1}“ → „{2}“", n.v, a.s, r));
    if (locked) c.log(tr("⚠ na zamčených vrstvách zůstalo beze změny: {0}", locked));
  },
});

const hasH = (e: DraftEntity) => ["text", "mtext", "tolerance", "leader", "surfsym", "attdef", "dimension"].includes(e.type);
registerCommand({
  id: "TEXTSCALE",
  names: { cs: ["výška-textů"], en: ["scaletext", "textheight"], de: ["texthöhe", "texthoehe"] },
  group: "annotate",
  desc: () => tr("nastaví výšku více textů a kót najednou, texty zůstanou na svém místě"),
  usage: () => tr("výška-textů e3 e5 3.5 | výška-textů vše 5"),
  run: function* (c): CmdGen {
    const ids = unlocked(c, yield* pickObjects(c, tr("Vyberte texty a kóty"), hasH));
    if (!ids.length) return nothing(c, tr("ve výběru není žádný text ani kóta"));
    const e0 = c.tx.get(ids[0])!;
    const h = yield { k: "dist", msg: tr("Nová výška písma v mm"), min: 1e-6, def: "h" in e0 ? (e0 as { h: number }).h : 3.5 };
    if (h.k !== "num") return;
    for (const id of ids)
      c.tx.update(id, (e) => {
        if (e.type === "leader") return { ...e, textH: h.v };
        if (e.type === "dimension") return { ...e, overrides: { ...e.overrides, dimtxt: h.v, dimasz: h.v, dimscale: 1, dimgap: h.v * 0.25, dimexe: h.v * 0.5 } };
        return { ...e, h: h.v } as DraftEntity;
      });
    c.log(tr("✓ výška {0} mm, prvků {1}", h.v, ids.length));
  },
});
