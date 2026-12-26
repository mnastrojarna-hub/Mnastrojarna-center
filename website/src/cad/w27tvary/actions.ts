/** TV27-05: co jde udělat s hotovým tělesem – jeden seznam pro kartu Tělesa, nabídku kliknutí, seznam těles i telefon. */
import { bodiesAt, nextBodyName } from "../bodies";
import { newExtFeature, newFeature } from "../defaults";
import { tr } from "../i18n";
import { WHOLE_BODY } from "../pattern-sources";
import { uid, type CadDoc, type Feature } from "../types";
import { bodyNameFor } from "./insert";

export type BodyAct = "place" | "move" | "rotate" | "scale" | "copy" | "pattern" | "mirror" | "add" | "cut" | "intersect" | "drop";
export type BodyActResult = { f: Feature; gizmo?: "translate" | "rotate" } | { why: string };

const TWO: ReadonlySet<BodyAct> = new Set(["place", "add", "cut", "intersect", "drop"]);
export const needsTwo = (a: BodyAct) => TWO.has(a);
export const whyTwo = () => tr("Díl má zatím jedno těleso. Druhé přidá Vložit díl, nebo tvar s operací Nové těleso.");

/** nový prvek pro akci; `name` = těleso, na které se kliklo (bez něj aktivní) */
export function bodyFeature(doc: CadDoc, a: BodyAct, name?: string, width?: number): BodyActResult {
  const bs = bodiesAt(doc);
  if (!bs.started) return { why: tr("Model je zatím prázdný – nejdřív vytvořte nebo vložte těleso.") };
  const chosen = name && bs.names.includes(name) ? name : null;
  const body = chosen ?? (doc.activeBody && bs.names.includes(doc.activeBody) ? doc.activeBody : bs.active);
  if (needsTwo(a) && bs.names.length < 2) return { why: whyTwo() };
  const step = width && width > 0 ? Math.max(1, Math.ceil((width * 1.25) / 5) * 5) : 40; // kopie vedle sebe, ne přes sebe
  const own = bs.names.length > 1 ? { body } : {};
  const others = bs.names.filter((n) => n !== body);
  switch (a) {
    case "place": {
      const f = newExtFeature(doc, "body.place") as Extract<Feature, { type: "ext" }>;
      return { f: { ...f, data: { ...f.data, body } } };
    }
    case "move":
    case "rotate":
      return { f: { ...newFeature(doc, "transform"), name: `${a === "move" ? tr("Přesunout") : tr("Otočit")} ${doc.features.filter((f) => f.type === "transform").length + 1}`, ...own } as Feature, gizmo: a === "move" ? "translate" : "rotate" };
    case "scale":
      return { f: { ...newFeature(doc, "transform"), name: tr("Měřítko {0}", doc.features.filter((f) => f.type === "transform").length + 1), ...own } as Feature };
    case "copy":
      return { f: { ...newFeature(doc, "copyBody"), source: body, translate: [step, 0, 0], newName: bs.names.length > 1 || body !== "Těleso 1" ? bodyNameFor(doc, tr("{0} – kopie", body)) : nextBodyName(bs.names) } as Feature };
    case "pattern":
      return { f: { id: uid(), name: tr("Pole tělesa {0}", doc.features.filter((f) => f.type === "pattern").length + 1), type: "pattern", featureId: WHOLE_BODY, featureIds: [WHOLE_BODY], kind: "linear", count: 3, spacing: step, direction: [1, 0, 0], ...own } as Feature };
    case "mirror":
      return { f: { ...newFeature(doc, "mirror"), ...own } as Feature };
    case "add":
    case "cut":
    case "intersect": {
      // kliknuté těleso zůstane; z karty: zůstane první těleso, nástroj je to poslední přidané nebo umístěné
      const target = chosen ?? (bs.active !== bs.names[0] ? bs.names[0] : body);
      const rest = bs.names.filter((n) => n !== target);
      const tool = rest.length === 1 ? rest[0] : !chosen && bs.active !== target ? bs.active : "";
      return { f: { ...newFeature(doc, "combine"), name: `${a === "add" ? tr("Sloučit tělesa") : a === "cut" ? tr("Odečíst těleso") : tr("Průnik těles")} ${doc.features.filter((f) => f.type === "combine").length + 1}`, target, tool, op: a } as Feature };
    }
    case "drop": {
      const f = newExtFeature(doc, "body.delete") as Extract<Feature, { type: "ext" }>;
      const gone = chosen ?? body;
      return { f: { ...f, data: { body: gone }, ...(gone === bs.active ? { body: others[0] } : {}) } as Feature };
    }
  }
}
