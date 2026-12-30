/**
 * Vlna 28 (RZ28-04): razítko na legendě bezvýkresové dokumentace. Firma s vlastním vzhledem (list dokumentu, nebo výchozí
 * šablona v Nastavení) ho má dole na první straně i tady; verze zdarma má pevné razítko „MCAD software“. Bez vlastního
 * vzhledu zůstává legenda, jak byla.
 */
import type { DrawingMeta, DText, Poly } from "../drawing";
import { drawTitleBlock } from "../title-block";
import { applyTemplate, defaultTemplateRec } from "../title-templates";
import type { CadDoc } from "../types";
import { layoutH, layoutOf } from "./layout";
import { titleRight, withTitleRight } from "./right";

const [W, H, M] = [210, 297, 12];
export function leafletTitle(doc: CadDoc, right = titleRight()): { h: number; polys: Poly[]; texts: DText[]; owner?: string } | null {
  const of = (doc.drawings ?? []).map((d) => d.meta as Partial<DrawingMeta>);
  const m: Record<string, unknown> = { ...(of.find((x) => layoutOf(x)) ?? of[0] ?? {}) };
  if (!layoutOf(m)) {
    const def = defaultTemplateRec();
    if (def?.layout) applyTemplate(m, def);
  }
  const lay = layoutOf(m);
  if (right === "own" && !lay) return null;
  const gen = doc.mbd?.general;
  const meta = withTitleRight(
    {
      ...m,
      ...(right === "fixed" ? { template: "compact" } : {}),
      name: doc.name,
      number: doc.props?.number ?? m.number ?? "",
      revision: doc.props?.revision ?? m.revision ?? "",
      author: doc.props?.author || m.author || "",
      material: doc.materialName ?? doc.material ?? "",
      date: m.date || new Date().toISOString().slice(0, 10),
      ...(gen?.tol ? { tolerance: gen.tol, tolTable: undefined } : {}),
      ...(gen?.ra ? { roughness: gen.ra } : {}),
      revisions: undefined,
      sheetIndex: 1,
      sheetCount: 1,
    } as unknown as DrawingMeta,
    right,
  );
  const polys: Poly[] = [];
  const texts: DText[] = [];
  const info = drawTitleBlock({ W, H: H - 16 + M, margin: M, above: 0, ctx: { sheet: "A4", scaleLabel: "—", projection: "E" }, meta, polys, texts });
  // patička výkresu (List 1/1, poznámky k měření) na legendu nepatří
  const inside = texts.filter((t) => t.y >= info.y - 0.01);
  return { h: Math.max(lay && right === "own" ? layoutH(lay) : 0, info.h), polys, texts: inside, ...(right === "fixed" && meta.company?.trim() ? { owner: meta.company.trim() } : {}) };
}
