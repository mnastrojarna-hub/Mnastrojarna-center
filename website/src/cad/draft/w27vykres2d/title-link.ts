/** Vazba nadpisu kontrolní tabulky 2D výkresu na číslo výkresu a revizi v razítku listu (vlna 27). */
import { tr } from "../../i18n";
import { refreshInserts } from "../layout/blocks";
import { TITLE_BLOCK } from "../layout/sheets";
import type { DInsert } from "../layout/types";
import type { DraftBlock, DraftModel, DraftSpace } from "../model";
import { tableBlock } from "./table";

/** číslo výkresu a revize z razítka listu (tabulka v modelu: jen když má výkres jediný list) */
export function titleRef(m: DraftModel, space: DraftSpace): string {
  const ls = m.layouts ?? [];
  const l = space.startsWith("layout:") ? ls.find((x) => `layout:${x.id}` === space) : ls.length === 1 ? ls[0] : undefined;
  const t = l?.entities.find((e): e is DInsert => e.type === "insert" && e.block === TITLE_BLOCK);
  const v = (tag: string) => (t?.attribs?.find((a) => a.tag === tag)?.value ?? "").trim().replace(/^[–—-]$/, "");
  const no = v("CISLO_VYKRESU");
  const rev = v("REVIZE");
  return no ? `${tr("výkres {0}", no)}${rev ? ` ${tr("rev. {0}", rev)}` : ""}` : "";
}
export const captionOf = (m: DraftModel, space: DraftSpace) => {
  const r = titleRef(m, space);
  return r ? `${tr("Kontrolní tabulka")} – ${r}` : tr("Kontrolní tabulka");
};
/** nadpisy kontrolních tabulek podle razítka (volá se po změně atributů razítka) */
export function refreshInspection(m: DraftModel): DraftModel {
  let out = m;
  for (const b of m.blocks ?? []) {
    if (b.table?.kind !== "inspection") continue;
    const at = [{ space: "model" as DraftSpace, list: m.entities }, ...(m.layouts ?? []).map((l) => ({ space: `layout:${l.id}` as DraftSpace, list: l.entities }))].find((s) => s.list.some((e) => e.type === "insert" && e.block === b.name));
    const caption = at && captionOf(m, at.space);
    if (!caption || caption === b.table.caption) continue;
    const nb: DraftBlock = { ...b, ...tableBlock(out, { ...b.table, caption }, b.name) };
    out = refreshInserts({ ...out, blocks: (out.blocks ?? []).map((x) => (x.name === b.name ? nb : x)) }, [b.name]);
  }
  return out;
}
