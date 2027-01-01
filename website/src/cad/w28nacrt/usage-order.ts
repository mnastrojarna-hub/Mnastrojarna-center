/**
 * Pořadí příkazů v horní liště (NA28-05, přání majitele 28. 12.): na každé kartě modeláře, skici, výkresu i 2D DXF / DWG stojí
 * vlevo to, co běžný konstruktér používá nejčastěji, vpravo to nejvzácnější. Jediné místo, kde se pořadí určuje.
 *
 * Jméno = id tlačítka, nebo id skupiny variant (`FAMILIES` ve variants.ts); `*` = velké tlačítko. Skupiny lišty (Tvar, Úpravy…)
 * zůstávají pohromadě a řadí se podle svého nejpoužívanějšího příkazu, uvnitř skupiny stojí velká tlačítka před malými.
 * Nabídky pod šipkou řadí pořadí `ids` v `FAMILIES`. Že tu žádné tlačítko nechybí, hlídá usage-order.test.ts a e2e cad-w28-poradi.
 */
import type { RGroup, RItem } from "@/components/cad/ribbon";

const T = (s: string) => new Map(s.trim().split(/[\s|]+/).map((x, i) => [x.replace("*", ""), { rank: i, big: x.startsWith("*") }]));

export const USAGE: Record<string, Map<string, { rank: number; big: boolean }>> = {
  create: T("*sketch | *extrude *revolve sweep text | *prim | *hole *holeCircle *bodies | *round *shell | *pattern *move | *delete | *datum | *direct *faceColor | *library | *parts"),
  body: T("*body.insert | *body.move *body.place | *body.add *body.cut *body.intersect | *body.copy *body.mirror *body.pattern | body.delete body.scale"),
  surface: T("*make | *trim *edit *solid | *fill | *curves | *surf.analysis"),
  sheet: T("*base *cut *form | *bend | *sheet.unfold *out | *sheet.shape *sheet.unrollFace"),
  weld: T("*profile | *joint | *bead *weld.symbol | *out"),
  asm: T("*ins *library *newpart | *gz *delete *sub | *mates | *clash *out | *norm | *motion | *derived"),
  tools: T("*measure *section filter check calc materials | *job.checks *job.lists | *params | *moldtools"),
  view: T("*fit *grid *proj light | *std | *style | color bg mouse"),
  drawing: T("*drw *drwOpen | *job.dims *job.template"),
  data: T("*open *save *importAsm | *export | *asm | *program | *job.job *job.handover | *ex"),
  sketch: T("*select *line *rect *circle *arc *slot *curve | *dimension | *trim *corner offset move pattern change | conDir conTouch conSize | *measure grid io | *var-snaps"),
  "drawing-ws": T(`*ann-dim *ann-roughness *ann-gdt *ann-datum *ann-note ann-text ann-cmark ann-weld ann-edge ann-cloud ann-arclen | *vt-project *dw-iso *dw-explode vt-crop vt-break vt-aux |
    *dw-section *ann-detail *dw-half *vt-dwin vt-bo vt-bo1 vt-stepped vt-removed vt-aligned vt-revolved | *dw-arrange *dw-dimlook`),
  "draft:home": T(`*meas measArea measAngle | *an-dim *qdim an-dimdiameter an-dimradius an-dimangular an-dimcontinue dimTol | *line *circle *hole2d rect text slot2d table2d |
    *erase trim move copy2d paste2d | *pdf2d *use3d *convert2d mass2d | *zoomFit zoomWin pan zoomPrev bgToggle views2d | *scaleFix | *lm layIso layUniso`),
  "draft:draw": T("*line *circle *rect *arc *curve | *text | *hole2d *slot2d holeCircle2d holeGrid2d | *ask | *tangent2d *perp2d *breakLine *dline2d *wipeout *donut2d *photo2d"),
  "draft:modify": T("*erase *props | *move *trim *corner *array offset curve divide | *copy2d *paste2d *cut2d | *sel similar2d selBy invertSel count2d group2d ungroup2d | *order"),
  "draft:layers": T("*lm *cur *obj *all | *layIso *layUniso *layMove layMerge layDel layStates | *lwt *lts *ltload"),
  "draft:annotate": T(`*dim | *text an-textstyle | *qdim *dimTol dimSpace dimBreak | *hatch | *leader an-surfsym an-tolerance | *table2d *bom2d balloon2d weld2d |
    *an-styles an-curdim an-annoscale | *find2d *textScale`),
  "draft:blocks": T("*lo-insert *block *bedit *lo-blocks | *stdPart *xref2d | *att | *lo-purge"),
  "draft:layout": T("*lo-new *lo-pagesetup | *lo-mview lo-vpscale lo-vplock lo-mspace lo-pspace lo-vplayer"),
  "draft:output": T("*lo-plot *lo-exportpdf lo-png lo-svg | *io-export *io-open *io-insert *io-panel | *save | *share | *compare2d *mass2d | *pdfLines *ctb2d | *src-model"),
};

/** jméno tlačítka v tabulce: skupina variant bez karty (`create/extrude` → `extrude`), jinak id */
export const usageName = (it: RItem) => (it.split ? it.split.key.slice(it.split.key.indexOf("/") + 1) : it.id);

/** Seřadí hotovou lištu (po seskupení variant) od nejpoužívanějšího; stejně pojmenované skupiny spojí do jedné. */
export function orderByUsage(groups: RGroup[], ctx: string | undefined): RGroup[] {
  const table = ctx ? USAGE[ctx] : undefined;
  if (!table) return groups;
  const merged = new Map<string, { label: string; items: { it: RItem; rank: number; big: boolean }[] }>();
  for (const g of groups) {
    const to = merged.get(g.label) ?? { label: g.label, items: [] };
    g.items.forEach((it, i) => {
      const u = table.get(usageName(it));
      to.items.push({ it, rank: u?.rank ?? Infinity, big: u?.big ?? i < (g.big ?? g.items.length) });
    });
    merged.set(g.label, to);
  }
  const by = (a: number, b: number) => (a === b ? 0 : a - b); // Infinity − Infinity není číslo
  return [...merged.values()]
    .map((g) => ({ ...g, rank: Math.min(...g.items.map((x) => x.rank)), items: g.items.sort((a, b) => Number(b.big) - Number(a.big) || by(a.rank, b.rank)) }))
    .sort((a, b) => by(a.rank, b.rank))
    .map((g) => ({ label: g.label, big: g.items.filter((x) => x.big).length, items: g.items.map((x) => x.it) }));
}
