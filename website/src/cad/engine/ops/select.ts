/** Prvek s výběrem hran / ploch pravidlem (zaoblit … hrany svislé, skořepina … otevřít +Z, obecný prvek s pravidlem). */
import { insertAtBar } from "../../rollback";
import { selectEdges, selectFaces } from "../../agent";
import { tr } from "../../i18n";
import { stampFeature } from "../stamp";
import { prepare, runOf, topology } from "../run-doc";
import { coded, say, type OpHandler } from "./util";

export const selectOp: OpHandler<"select"> = async (op, ctx) => {
  const r = runOf(ctx);
  const f = prepare(ctx, op.feature);
  const t = await topology(ctx, f.body);
  // strana bez rovinné plochy na obálce → nejkrajnější rovnoběžná plocha: nikdy tiše (⚠ select.fallback, 5.2 č. 12)
  const fallback = (w: string) => coded(ctx, "select.fallback", { args: [w] });
  if (op.into) {
    // obecný prvek: indexy ploch / hran podle pravidla na zadanou cestu v prvku
    const idx = op.into.kind === "faces" ? selectFaces(op.rule, t.faces, t.bbox, fallback) : selectEdges(op.rule, t.edges, t.bbox);
    if (!idx.length) throw new Error(op.into.kind === "faces" ? tr("žádná plocha neodpovídá pravidlu „{0}“ (ploch celkem {1})", op.rule.join(" "), t.faces.length) : tr("žádná hrana neodpovídá pravidlu „{0}“ (hran celkem {1})", op.rule.join(" "), t.edges.length));
    const keys = op.into.path.split(".");
    let o = f as unknown as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) o = (o[k] = { ...(o[k] as Record<string, unknown>) }) as Record<string, unknown>;
    o[keys[keys.length - 1]] = idx;
    say(ctx, tr("→ {0} ({1}) – {2} {3} podle pravidla „{4}“ – výsledek po výpočtu níže", f.name, f.type === "ext" ? f.ext : f.type, idx.length, op.into.kind === "faces" ? tr("ploch") : tr("hran"), op.rule.join(" ")));
  } else if (f.type === "fillet" || f.type === "chamfer") {
    // RPL-68: referenční plocha sražení pravidlem (`plocha horní`) – právě jedna plocha, jinak chyba s čísly kandidátů
    if (op.faceRule && f.type === "chamfer") {
      const fi = selectFaces(op.faceRule, t.faces, t.bbox, fallback);
      if (fi.length !== 1) throw new Error(fi.length ? tr("referenční plocha „{0}“ není jednoznačná ({1} ploch: {2}) – zadejte jednu, např. plocha F{3}", op.faceRule.join(" "), fi.length, fi.slice(0, 8).map((i) => `F${i + 1}`).join(", "), fi[0] + 1) : tr("žádná plocha neodpovídá pravidlu „{0}“ (ploch celkem {1})", op.faceRule.join(" "), t.faces.length));
      f.faceRef = { kind: "face", index: fi[0] };
    }
    if (op.faceRule && !op.rule.length) say(ctx, tr("→ {0} ({1}) – referenční plocha F{2} podle pravidla „{3}“, všechny hrany – výsledek po výpočtu níže", f.name, f.type, f.type === "chamfer" && f.faceRef?.kind === "face" ? f.faceRef.index + 1 : "-", op.faceRule.join(" ")));
    else {
      const idx = selectEdges(op.rule, t.edges, t.bbox);
      if (!idx.length) throw new Error(tr("žádná hrana neodpovídá pravidlu „{0}“ (hran celkem {1})", op.rule.join(" "), t.edges.length));
      f.edges = idx;
      say(ctx, tr("→ {0} ({1}) – {2} hran podle pravidla „{3}“ – výsledek po výpočtu níže", f.name, f.type, idx.length, op.rule.join(" ")));
    }
  } else if (f.type === "shell") {
    const idx = selectFaces(op.rule, t.faces, t.bbox, fallback);
    if (!idx.length) throw new Error(tr("žádná plocha neodpovídá pravidlu „{0}“ (ploch celkem {1})", op.rule.join(" "), t.faces.length));
    f.faces = idx;
    say(ctx, tr("→ {0} (shell) – otevřeno ploch: {1} – výsledek po výpočtu níže", f.name, idx.length));
  } else throw new Error(tr("pravidlo výběru podporují zaoblení, sražení a skořepina"));
  const d = r.doc;
  const stamped = await stampFeature(ctx.host.kernel, f.body ? { ...d, activeBody: f.body } : d, f); // otisky vybraných entit (přežijí přečíslování)
  insertAtBar(r.doc.features, stamped); // posuvník stromu: na místo posuvníku (rollback.ts)
  r.added.push(stamped);
  r.changed = true;
};
