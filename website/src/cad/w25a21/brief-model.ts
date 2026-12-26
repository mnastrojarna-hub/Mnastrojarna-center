/**
 * Vlna 25 kolo 5 (A21): podklady pro verdikt `předat` – zapsané zdroje kót (odvození se OVĚŘÍ, bod 2) a geometrie modelu
 * změřená jádrem (díry, obálka) proti zadání (body 1 a 3). Volá `w25gui/brief-op.ts`.
 */
import { tr } from "../i18n";
import type { KernelClient } from "../kernel-client";
import type { MeasureBody, MeasureCyl } from "../measure";
import { dimSourcesOf, type DimRow } from "../dim-source";
import type { CadDoc, Vec3 } from "../types";
import { briefFacts } from "./brief-facts";
import { checkDerivation, inSet, roleSet } from "./brief-derive";
import { geomFindings, type GeomFinding } from "./brief-geom";
import { sketchAux, type SketchAux } from "./sketch-aux";

export type BriefModelCheck = {
  /** hodnoty zapsaných zdrojů kót, které se počítají jako zdroj (zadal uživatel, změna, odhad, doplní zákazník, OVĚŘENÉ odvození) */
  extra: number[];
  geom: GeomFinding[];
  /** odvození, které neodpovídá zadání */
  deriv: { label: string; value: number; why: string }[];
  /** kolo 6 (a21c): pomocné souřadnice skic (mimo obálku tělesa) a průsečíky profilů s obálkou (sketch-aux.ts) */
  sketch?: SketchAux;
  /** kolo 11 (a21h): rozměry, které model skutečně má (obálka, změřené díry: Ø, hloubka, poloha) – w25a21h/brief-unread.ts */
  realized?: number[];
  /** kolo 18 (pravda): změřená obálka a díry modelu – zdroj každé hodnoty (w25pravda18/value-source.ts) */
  measured?: { bbox: [Vec3, Vec3] | null; holes: MeasureCyl[] };
};

export async function briefModelCheck(i: { doc: CadDoc; rows: readonly DimRow[]; briefs: readonly string[]; sourceNums: readonly number[]; kernel?: Pick<KernelClient, "measure"> }): Promise<BriefModelCheck> {
  const { doc, rows, briefs, sourceNums } = i;
  const facts = briefFacts(briefs);
  const entries = dimSourcesOf(doc).entries;
  const extra: number[] = [];
  const changes: { from: number; to: number }[] = [];
  for (const e of Object.values(entries)) {
    if (e.src === "derived") continue;
    for (const x of [e.value, e.to, e.from]) if (typeof x === "number") extra.push(x);
    if (e.src === "change" && typeof e.from === "number" && typeof e.to === "number") changes.push({ from: e.from, to: e.to });
  }
  // kolo 13 (a21j): poloha plynoucí ze zástupné kóty „?“ (doplní zákazník / odhad) není doplněno agentem
  if (briefs.length) extra.push(...(await import("../w25a21j/placeholder-derived")).placeholderDerived(Object.values(entries), rows, briefs));
  // `kóta aN odvozeno "výraz"`: zdroj jen ověřené odvození (výraz = hodnota kóty, čísla ze zadání / předlohy, role sedí)
  const deriv: BriefModelCheck["deriv"] = [];
  if (briefs.length) {
    const items = new Map((doc.refList?.items ?? []).filter((x) => typeof x.num === "number").map((x) => [x.id.toUpperCase(), x.num as number]));
    const byAnn = new Map(rows.filter((r) => r.value !== undefined).map((r) => [r.ann.toLowerCase(), r.value as number]));
    const ref = (name: string) => (/^p/i.test(name) ? items.get(name.toUpperCase()) : byAnn.get(name.toLowerCase()));
    for (const r of rows) {
      if (r.src !== "derived" || r.value === undefined) continue;
      const c = checkDerivation(r.note ?? "", r.value, facts.toks, sourceNums, ref);
      if (c.ok) extra.push(r.value);
      else deriv.push({ label: `${r.ann} ${r.label}`, value: r.value, why: c.why });
    }
  } else for (const r of rows) if (r.src === "derived" && r.value !== undefined) extra.push(r.value);

  const geom: GeomFinding[] = [];
  let sketch: SketchAux | undefined;
  const realized: number[] = [];
  let measuredOut: BriefModelCheck["measured"];
  if (briefs.length && i.kernel && (doc.kind ?? "part") === "part" && doc.features.some((f) => !f.suppressed)) {
    try {
      const [h, b] = await Promise.all([
        i.kernel.measure({ kind: "holes", src: { kind: "part" }, label: "" }, { doc }),
        i.kernel.measure({ kind: "body", src: { kind: "part" }, label: "" }, { doc }),
      ]);
      const measured: MeasureCyl[] = h && (h as { kind: string }).kind === "holes" ? (h as { holes: MeasureCyl[] }).holes : [];
      // slepá díra vrtaná z nerovné plochy (drážky, kužel): válcová část je kratší než zadaná hloubka od bodu vrtání – platí
      // hloubka prvku díry téhož Ø (měřená je nejvýš o 15 % kratší), ne délka válce
      const declared = doc.features.flatMap((f) => (!f.suppressed && f.type === "hole" && f.depth > 0 ? [{ d: f.diameter, depth: f.depth }] : []));
      const holes = measured.map((x) => {
        if (x.through || x.depth === undefined) return x;
        const dec = declared.find((q) => Math.abs(q.d - x.diameter) < 0.01 && x.depth! <= q.depth + 1e-6 && x.depth! >= q.depth * 0.85);
        return dec ? { ...x, depth: dec.depth } : x;
      });
      const body = b && (b as { kind: string }).kind === "body" ? (b as { body: MeasureBody }).body : null;
      const set = roleSet(facts.toks, [...sourceNums, ...extra]);
      if (body) sketch = sketchAux(doc.features, body.bbox as [Vec3, Vec3]);
      // kolo 10 (a21g): odsazení / délka odebrání ze skici, jehož začátek či konec leží ve vzduchu, je pomocné (aux-offset.ts)
      if (body && sketch) sketch.aux.push(...(await (await import("../w25a21g/aux-offset")).auxCutNumbers(i.kernel, doc, body.volume)));
      if (body) realized.push(...[0, 1, 2].map((k) => body.bbox[1][k] - body.bbox[0][k]));
      for (const x of holes) realized.push(x.diameter, x.radius, ...(x.depth !== undefined ? [x.depth] : []), ...(x.entry ?? x.from).map(Math.abs));
      const mg = { holes, bbox: body ? (body.bbox as [Vec3, Vec3]) : null, features: doc.features };
      measuredOut = { bbox: mg.bbox, holes };
      const gc = { derived: (v: number) => inSet(v, set), changes, sourceNums };
      // kolo 7 (a21d, bod 4): nejednoznačná změna bez Ø – výklad, kterému model odpovídá; volbu potvrdí uživatel
      geom.push(...(facts.variants ? (await import("../w25a21d/change-variants")).bestVariant(facts, (f) => geomFindings(f, mg, gc)) : geomFindings(facts, mg, gc)));
    } catch (e) {
      // geometrii nejde změřit → nic se nepředpokládá: K POTVRZENÍ s důvodem
      geom.push({ kind: "added", text: tr("geometrie modelu nezměřena ({0}) – díry a obálku nelze porovnat se zadáním", e instanceof Error ? e.message : String(e)) });
    }
  }
  // kolo 9 (a21f, V8-3 / V8-4): materiál a tolerance ze zadání, nevyřešená změna „X bude N“
  if (briefs.length && (doc.kind ?? "part") === "part") geom.push(...(await import("../w25a21f/brief-extra")).briefExtraFindings(briefs, doc, rows, facts));
  return { extra, geom, deriv, ...(sketch ? { sketch } : {}), ...(realized.length ? { realized } : {}), ...(measuredOut ? { measured: measuredOut } : {}) };
}
