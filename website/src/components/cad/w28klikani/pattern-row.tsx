"use client";
/** MO28-95: řádek pole komponent ve stromu sestavy – sbalit / rozbalit, skrýt celé, klik vybere vzor (úprava v panelu). */
import { cn } from "@/lib/cn";
import { tr } from "@/cad/i18n";
import { patternText, type PatternInfo } from "@/cad/w28klikani/comp-pattern";
import { CadIcon } from "../cad-icons";

export function AsmPatternRow({ info, open, selected, onToggle, onSelect, onHide, onContext }: { info: PatternInfo; open: boolean; selected: boolean; onToggle: () => void; onSelect: () => void; onHide: () => void; onContext: (x: number, y: number) => void }) {
  const hidden = info.members.every((m) => m.hidden);
  // jména se často liší až na konci („… 2. stupně“) – zkrátí se uprostřed, celé je v popisku
  const name = info.base.name;
  const tail = name.length > 16 ? name.slice(-10) : "";
  return (
    <div
      data-pattern-row={info.id}
      data-pattern-count={info.members.length}
      onClick={onSelect}
      onContextMenu={(e) => {
        e.preventDefault();
        onContext(e.clientX, e.clientY);
      }}
      title={`${tr("Pole: {0}", name)} · ${patternText(info)}\n` + tr("Kliknutím upravíte celé pole, šipkou rozbalíte jednotlivé kusy")}
      className={cn("group ml-3 flex cursor-default items-center gap-2 rounded px-2 py-[3px]", selected ? "bg-[#dbe7f5]" : "hover:bg-[#edf2f7]", hidden && "opacity-45")}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? tr("Sbalit pole") : tr("Rozbalit pole")}
        title={open ? tr("Sbalit pole") : tr("Rozbalit pole")}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        className="text-[#6b7785]"
      >
        <CadIcon name={open ? "chevronDown" : "chevronRight"} className="h-3 w-3" />
      </button>
      <CadIcon name="pattern" tone="create" className="h-3.5 w-3.5 shrink-0" />
      <span className="flex min-w-0 flex-1" data-pattern-name={name}>
        <span className="truncate whitespace-pre">{tail ? name.slice(0, -10) : name}</span>
        {tail && <span className="shrink-0 whitespace-pre">{tail}</span>}
      </span>
      <span className="shrink-0 font-mono text-[10px] text-[#8a95a3]">{info.members.length}×</span>
      <button
        type="button"
        data-pattern-hide
        title={hidden ? tr("Zobrazit celé pole") : tr("Skrýt celé pole")}
        aria-label={hidden ? tr("Zobrazit celé pole") : tr("Skrýt celé pole")}
        onClick={(e) => {
          e.stopPropagation();
          onHide();
        }}
        className="hidden text-[#6b7785] hover:text-[#1f2933] group-hover:block [@media(pointer:coarse)]:grid [@media(pointer:coarse)]:min-w-[40px] [@media(pointer:coarse)]:place-items-center"
      >
        <CadIcon name="eye" className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
