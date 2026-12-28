"use client";
/** Výběr položek projektu (vlna 28): hledání, řazení, druhy a seznam se zaškrtávátky – společné pro export a sdílení. */
import { useEffect, useMemo, useRef, useState } from "react";
import { cadLocale, tr } from "@/cad/i18n";
import { branchKeys, type ItemType, type ProjectItem } from "@/cad/w28projekt/base";
import { projectRows, type SortBy } from "@/cad/w28projekt/inventory";
import { cn } from "@/lib/cn";
import { inputCls } from "../ui";

export type Group = { id: "assembly" | "part" | "drawing"; label: string; types: ItemType[] };

export const GROUPS = (): Group[] => [
  { id: "assembly", label: tr("Sestavy"), types: ["assembly"] },
  { id: "part", label: tr("Díly"), types: ["part"] },
  { id: "drawing", label: tr("Výkresy"), types: ["drawing", "draft"] },
];
/** klíče položek daných druhů */
export const keysOf = (items: readonly ProjectItem[], types: readonly ItemType[]): string[] => [...new Set(items.filter((x) => types.includes(x.type)).map((x) => x.key))];
const typeName = (t: ItemType) => (t === "assembly" ? tr("sestava") : t === "part" ? tr("díl") : t === "drawing" ? tr("výkres") : tr("2D výkres"));

export function Check({ on, some, onChange, label, mark }: { on: boolean; some?: boolean; onChange: (v: boolean) => void; label: string; mark?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = !on && !!some;
  }, [on, some]);
  return <input ref={ref} type="checkbox" data-project-check={mark} aria-label={label} checked={on} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 shrink-0 accent-[#e03930] max-sm:h-5 max-sm:w-5" />;
}

/** `off` = klíče odškrtnutých položek; `onPick` je zaškrtne nebo odškrtne */
export function ItemPicker({ items, off, onPick }: { items: readonly ProjectItem[]; off: ReadonlySet<string>; onPick: (keys: readonly string[], on: boolean) => void }) {
  const [find, setFind] = useState("");
  const [sort, setSort] = useState<SortBy>("tree");
  const [show, setShow] = useState<ReadonlySet<Group["id"]>>(new Set(["assembly", "part", "drawing"]));
  const picked = useMemo(() => new Set(items.map((x) => x.key).filter((k) => !off.has(k))), [items, off]);
  const groups = GROUPS();
  const rows = projectRows(items, { find, sort, desc: sort === "changed", types: groups.filter((g) => show.has(g.id)).flatMap((g) => g.types) });
  const branch = (x: ProjectItem) => (x.type === "assembly" ? branchKeys(items, x.path) : [x.key]);
  return (
    <>
          <div className="flex flex-wrap gap-2">
            <input data-project-find value={find} onChange={(e) => setFind(e.target.value)} placeholder={tr("Hledat název nebo číslo")} aria-label={tr("Hledat název nebo číslo")} className={cn(inputCls, "min-w-[160px] flex-1")} />
            <select data-project-sort value={sort} onChange={(e) => setSort(e.target.value as SortBy)} aria-label={tr("Řadit podle")} className={cn(inputCls, "!w-auto")}>
              <option value="tree">{tr("Podle stromu")}</option>
              <option value="name">{tr("Podle názvu")}</option>
              <option value="number">{tr("Podle čísla")}</option>
              <option value="type">{tr("Podle druhu")}</option>
              <option value="changed">{tr("Podle data změny")}</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            {groups.map((g) => {
              const all = keysOf(items, g.types);
              const n = { all, on: all.filter((k) => picked.has(k)).length };
              if (!n.all.length) return null;
              return (
                <span key={g.id} className="flex items-center gap-2 max-sm:min-h-[40px]">
                  <Check mark={g.id} label={g.label} on={n.on === n.all.length} some={n.on > 0} onChange={(v) => onPick(n.all, v)} />
                  <button type="button" data-project-show={g.id} aria-pressed={show.has(g.id)} title={tr("Zobrazit nebo skrýt v seznamu")} onClick={() => setShow((s) => (s.has(g.id) ? new Set([...s].filter((x) => x !== g.id)) : new Set([...s, g.id])))} className={cn("rounded px-1 font-medium", !show.has(g.id) && "text-[#8a95a3] line-through")}>
                    {g.label} {n.on}/{n.all.length}
                  </button>
                </span>
              );
            })}
          </div>
          <ul data-project-list className="max-h-[38vh] overflow-auto rounded border border-[#dfe5eb]">
            {rows.map((x) => {
              const b = branch(x);
              const on = b.filter((k) => picked.has(k)).length;
              return (
                <li key={x.path} data-project-row={x.name} className="flex items-center gap-2 border-b border-[#eef2f6] px-2 py-1 last:border-0 max-sm:min-h-[44px]" style={{ paddingLeft: 8 + (sort === "tree" && !find ? Math.min(x.depth, 8) * 16 : 0) }}>
                  <Check label={x.name} on={on === b.length} some={on > 0} onChange={(v) => onPick(b, v)} />
                  <span className="min-w-0 flex-1 truncate" title={x.name}>
                    {x.name}
                    {x.count > 1 && <span className="text-[#6b7785]"> {x.count}×</span>}
                  </span>
                  {x.stale && <span className="shrink-0 text-[11.5px] text-amber-800">{tr("starší než model")}</span>}
                  {x.number && x.number !== x.name && <span className="shrink-0 text-[11.5px] text-[#6b7785] max-sm:hidden">{x.number}</span>}
                  {!!x.changed && <span className="shrink-0 text-[11.5px] text-[#6b7785] max-sm:hidden">{new Date(x.changed).toLocaleDateString(cadLocale())}</span>}
                  <span className="w-[62px] shrink-0 text-right text-[11.5px] text-[#6b7785]">{typeName(x.type)}</span>
                </li>
              );
            })}
            {!rows.length && <li className="px-3 py-4 text-center text-[#6b7785]">{tr("Nic neodpovídá hledání.")}</li>}
          </ul>
    </>
  );
}
