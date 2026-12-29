/**
 * Provedení příkazu `měřit` nad dokumentem pro engine i aplikaci (jádro předané parametrem, bez singletonu `cad`):
 * v dílu se dokument postaví a změří v jádře (čísla F/E/V jako popisky pro výběr), v sestavě se entity adresují
 * komponentou (`Hřídel:F3`), výběr pravidlem (`měřit plocha horní`) se vyhodnotí nad topologií dílu stejně jako
 * u skořepiny / zaoblení. Aplikace (`components/cad/agent-measure-run.ts`) volá totéž s klientem `cad`.
 */
import { selectEdges, selectFaces } from "./agent";
import { measureLines, type MeasureCmd } from "./agent-measure";
import { tr } from "./i18n";
import type { ShapeSrc } from "./inspect";
import type { MeasureItem, MeasureQuery, MeasureReport } from "./measure";
import type { CadDoc, ComponentSource } from "./types";
import type { KernelClient } from "./kernel-client";
import { flattenLeaves } from "./asm-flatten";
import { densityInfo, effectiveDensity, massSource, pieceMass, type MassSource } from "./mass-model";
import { leafByRef, leafRef } from "./leaf-ref";

/** operace jádra, které měření potřebuje */
export type MeasureKernel = Pick<KernelClient, "topology" | "measure">;

/** nejvýš tolik entit vypíše měření pravidlem */
const MAX_LIST = 200;

export async function runMeasure(kernel: MeasureKernel, d: CadDoc, cmd: MeasureCmd): Promise<MeasureReport> {
  // pomocné prvky měří engine sám (engine/ops/measure.ts → datumMeasure), ne dotaz měření jádra
  if (cmd.kind === "datums") throw new Error(tr("měřit pomocné vypisuje engine (osy, body, souřadné systémy)"));
  const asm = d.kind === "assembly";
  const leaves = asm ? flattenLeaves(d) : [];
  const names = () => leaves.map((l) => leafRef(d, leaves, l)).join(", ") || "—";
  const sources = new Map<string, ComponentSource>();
  let mass: MassSource = d;
  // fronta 24. 12. (`měřit těleso` v sestavě): rada jmenuje přesný platný příkaz pro to, co se měřilo (těleso / díry / válce), se
  // skutečným názvem komponenty – dřív jen příklad pro plochy „měřit Hřídel:F3 Deska:F1“
  const what = cmd.kind === "body" ? tr("těleso") : cmd.kind === "holes" ? tr("díry") : cmd.kind === "cylinders" ? tr("válce") : null;
  const quoted = (n: string) => (/[\s:]/.test(n) ? `"${n}"` : n);
  const srcOf = (comp0?: string): { src: ShapeSrc; prefix: string } => {
    // sestava s jedinou komponentou (vlna 27): není z čeho vybírat – měří se ta, popisek ji jmenuje
    const comp = comp0 ?? (leaves.length === 1 ? "#1" : undefined);
    if (!asm) {
      if (comp) throw new Error(tr("„{0}:“ – komponentu lze uvést jen v sestavě; v dílu stačí F3, E5, V2", comp));
      return { src: { kind: "part" }, prefix: "" };
    }
    if (!comp && what && leaves.length) throw new Error(tr("v sestavě uveďte komponentu: měřit {0}:{1} – komponenty: {2}; hmotnost a obálku celé sestavy ukáže: stav", quoted(leafRef(d, leaves, leaves[0])), what, names()));
    if (!comp) throw new Error(tr("v sestavě uveďte komponentu: měřit Hřídel:F3 Deska:F1 – komponenty: {0}", names()));
    // název, cesta nebo pořadí #2 (stejně pojmenované komponenty) – shodně s výběrem (leaf-ref.ts)
    const leaf = leafByRef(d, leaves, comp);
    sources.set(leaf.key, leaf.comp.source);
    mass = massSource(leaf.comp);
    return { src: { kind: "comp", key: leaf.key, matrix: leaf.matrix }, prefix: `${leafRef(d, leaves, leaf)}:` };
  };
  let q: MeasureQuery;
  let listTotal = 0;
  if (cmd.kind === "entities") {
    const items: MeasureItem[] = cmd.items.map((it) => {
      if (it.ref.kind === "point") return { src: { kind: "part" }, ref: it.ref, label: it.label };
      const { src, prefix } = srcOf(it.comp);
      return { src, ref: it.ref, label: prefix ? prefix + it.label.slice(it.label.lastIndexOf(":") + 1) : it.label };
    });
    // bod v sestavě: měří se proti tělesu komponenty druhé entity
    const real = items.find((x) => x.ref.kind !== "point");
    for (const x of items) if (x.ref.kind === "point" && real) x.src = real.src;
    q = { kind: "entities", items };
  } else if (cmd.kind === "rule") {
    if (asm) throw new Error(tr("výběr pravidlem měří jen v dílu – v sestavě zadejte entity číslem: měřit Hřídel:F3 Deska:F1"));
    const t = await kernel.topology(d);
    if (!t) throw new Error(tr("žádné těleso – nejdřív vytvořte tvar (kvádr, vysunutí…)"));
    const idx = cmd.what === "faces" ? selectFaces(cmd.rule, t.faces, t.bbox) : selectEdges(cmd.rule, t.edges, t.bbox);
    if (!idx.length) throw new Error(cmd.what === "faces" ? tr("žádná plocha neodpovídá pravidlu „{0}“ (ploch celkem {1})", cmd.rule.join(" "), t.faces.length) : tr("žádná hrana neodpovídá pravidlu „{0}“ (hran celkem {1})", cmd.rule.join(" "), t.edges.length));
    const kind = cmd.what === "faces" ? "face" : "edge";
    listTotal = idx.length;
    q = { kind: "list", what: cmd.what, rule: cmd.rule.join(" "), items: idx.slice(0, MAX_LIST).map((i) => ({ src: { kind: "part" }, ref: { kind, index: i }, label: `${kind === "face" ? "F" : "E"}${i + 1}` })) };
  } else {
    const { src, prefix } = srcOf(cmd.comp);
    q = { kind: cmd.kind, src, label: cmd.kind === "body" ? (prefix ? prefix.slice(0, -1) : tr("Těleso")) : prefix.slice(0, -1) };
  }
  const rep = await kernel.measure(q, { doc: asm ? undefined : d, density: densityInfo(mass).value, sources: [...sources].map(([key, source]) => ({ key, source })) });
  // ruční hmotnost kusu (nakupovaný díl) má přednost před objemem × hustotou
  if (rep.kind === "body" && mass.massEach) Object.assign(rep.body, { mass: pieceMass(mass, rep.body.volume), density: effectiveDensity(mass, rep.body.volume) ?? undefined });
  // měření pravidlem vypíše nejvýš MAX_LIST entit – nikdy tiše (ℹ measure.truncated, 5.2 č. 31)
  if (q.kind === "list" && listTotal > MAX_LIST) return Object.assign(rep, { truncated: { shown: MAX_LIST, total: listTotal } });
  return rep;
}

/** řádky protokolu pro příkaz `měřit` */
export async function measureLog(kernel: MeasureKernel, d: CadDoc, cmd: MeasureCmd): Promise<string[]> {
  return measureLines(await runMeasure(kernel, d, cmd));
}
