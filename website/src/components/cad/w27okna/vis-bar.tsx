"use client";
/**
 * Lišta zobrazení uprostřed nahoře nad modelem (OK27-04): barva, styl zobrazení, průhlednost, řez, skrýt, přizpůsobit, filtr výběru.
 * Příkazy bere hotové z pásu (`groups`), sama žádné nezakládá. Jde sbalit na jedno tlačítko; na telefonu začíná sbalená.
 */
import { useEffect, useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import { CadIcon, type CadIconName } from "../cad-icons";
import { Dropdown, type RGroup, type RItem, type RMenuEntry } from "../ribbon";
import { FilterLock } from "./filter-pick";
import { useRootFlag } from "./root-flag";
import type { PickFilterCtl } from "./use-pick-filter";
import { noteBug } from "@/cad/w28hlaseni/quiet";

const KEY = "mcad.w27.visbar";
const STYLES = ["shadedEdges", "shaded", "wireframe", "hiddenLine", "xray"];

export type VisBarProps = {
  groups: Record<string, RGroup[]>;
  hasBody: boolean;
  /** v modelu je co ukázat, i když ještě jen skici (Přizpůsobit) */
  canFit?: boolean;
  /** co se obarví (vybrané plochy, vybrané komponenty, celý díl), jeho dnešní barva a nabídka barev */
  color: { target: string; value?: string; menu: RMenuEntry[] };
  transparent: boolean;
  onTransparent: () => void;
  hidden: boolean;
  hideLabel: string;
  onHide: () => void;
  pf: PickFilterCtl;
};

function BarBtn({ id, icon, label, onClick, active, disabled, menu, text, swatch }: { id: string; icon: CadIconName; label: string; onClick?: () => void; active?: boolean; disabled?: boolean; menu?: RMenuEntry[]; text?: string; swatch?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref} className="relative flex">
      <button type="button" data-vis={id} title={label} aria-label={label} aria-pressed={active} aria-haspopup={menu ? "menu" : undefined} aria-expanded={menu ? open : undefined} disabled={disabled} onClick={() => (menu ? setOpen((v) => !v) : onClick?.())} className="cad-vis-btn">
        <span className="relative">
          <CadIcon name={icon} className="h-7 w-7" />
          {swatch && <i aria-hidden className="cad-vis-vzorek" style={{ background: swatch }} />}
        </span>
        {text && <span className="cad-vis-text">{text}</span>}
        {menu && <i aria-hidden className="cad-vis-sipka" />}
      </button>
      {menu && open && <Dropdown entries={menu} close={() => setOpen(false)} anchor={ref.current} tipCtx={`vis:${id}`} />}
    </div>
  );
}

export function VisBar({ groups, hasBody, canFit = hasBody, color, transparent, onTransparent, hidden, hideLabel, onHide, pf }: VisBarProps) {
  const [open, setOpen] = useState(true);
  useRootFlag("data-cad-vis");
  useEffect(() => {
    try {
      const v = localStorage.getItem(KEY);
      setOpen(v ? v === "1" : window.innerWidth >= 640 && window.innerHeight > 520);
    } catch {
      setOpen(window.innerWidth >= 640 && window.innerHeight > 520);
    }
  }, []);
  const flip = () => {
    setOpen(!open);
    try {
      localStorage.setItem(KEY, open ? "0" : "1");
    } catch (bug0) {
      noteBug(bug0, "vis-bar.flip");
      /* bez úložiště se stav jen nezapamatuje */
    }
  };
  const all = Object.values(groups).flatMap((g) => g.flatMap((x) => x.items));
  const item = (id: string): RItem | undefined => all.find((x) => x.id === id);
  const styles = STYLES.map(item).filter((x) => !!x);
  const style = styles.find((x) => x.active) ?? styles[0];
  const section = item("section");
  const filter = item("filter");
  const now = filter?.menu?.find((e): e is RItem => !("divider" in e) && e.id === pf.filter);
  return (
    <div className="cad-vis-kde">
      <div className={cn("cad-vis", !open && "is-closed")} data-visbar={open ? "open" : "closed"} role="toolbar" aria-label={tr("Vzhled modelu")}>
        {open && (
          <>
            <BarBtn id="color" icon="bodyColor" label={tr("Barva: {0}", color.target)} menu={color.menu} swatch={color.value} disabled={!hasBody} />
            {style && <BarBtn id="style" icon={style.icon} label={tr("Styl zobrazení: {0}", style.label)} menu={styles} />}
            <BarBtn id="transparent" icon="transparency" label={transparent ? tr("Neprůhledné") : tr("Průhledné")} active={transparent} disabled={!hasBody} onClick={onTransparent} />
            {section && <BarBtn id="section" icon="section" label={tr("Řez modelem")} active={section.active} disabled={section.disabled} onClick={section.onClick} />}
            <BarBtn id="hide" icon={hidden ? "showComp" : "hideComp"} label={hideLabel} active={hidden} disabled={!hasBody} onClick={onHide} />
            <BarBtn id="fit" icon="fit" label={tr("Přizpůsobit")} disabled={!canFit} onClick={item("fit")?.onClick} />
            <span className="cad-vis-cara" />
            {now && <BarBtn id="filter" icon={now.icon} label={tr("Vybírat: {0}", now.label)} text={now.label} menu={filter!.menu} />}
            <FilterLock pf={pf} className="cad-vis-zamek" />
          </>
        )}
        <button type="button" data-vis="flip" aria-expanded={open} title={open ? tr("Sbalit lištu") : tr("Vzhled modelu")} aria-label={open ? tr("Sbalit lištu") : tr("Vzhled modelu")} onClick={flip} className="cad-vis-btn">
          {open ? <i aria-hidden className="cad-vis-sipka is-up" /> : <CadIcon name="palette" className="h-7 w-7" />}
        </button>
      </div>
    </div>
  );
}
