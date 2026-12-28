"use client";
/**
 * Okno příkazu (OK27-01): stojí vlevo hned vedle stromu historie. Za hlavičku (`data-sheet-grip`) jde odtáhnout kamkoliv nad
 * model, místo se pamatuje; dvojklik na hlavičku nebo puštění u stromu ho vrátí. Na telefonu je to spodní list (SheetAside).
 */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { SheetAside } from "../bottom-sheet";
import { tr } from "@/cad/i18n";
import { CadIcon, type CadIconName, type Tone } from "../cad-icons";
import { useRootFlag } from "./root-flag";
import { useAlerts } from "./alerts";
import { SheetTabs, useSheet } from "./sheet-tabs";
import { CloseBtn, useSheetInset, WINDOW_MOVED } from "./win";
import { noteBug } from "@/cad/w28hlaseni/quiet";

type Pos = { x: number; y: number };
const KEY = "mncad.w27.window";
/** blíž než tolik px u domácího místa se okno zase zařadí vedle stromu */
const HOME_PX = 28;

function load(): Pos | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "null") as Pos | null;
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null;
  } catch (bug0) {
    noteBug(bug0, "command-window.load");
    return null;
  }
}
function save(p: Pos | null) {
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify({ x: Math.round(p.x), y: Math.round(p.y) }));
    else localStorage.removeItem(KEY);
  } catch (bug0) {
    noteBug(bug0, "command-window.save");
    /* bez úložiště se místo jen nezapamatuje */
  }
}

/** null = okno se na telefonu nesbaluje */
const Low = createContext<boolean | null>(null);

export function CommandWindow({ sheet: tab, onClose, className, children, over, expand, folded, onFold, ...rest }: { /** telefon: formulář je sbalený na proužek */ folded?: boolean; /** telefon: sbalit / rozbalit tažením a klepnutím na úchyt */ onFold?: (on: boolean) => void; /** název a ikona do záložky na telefonu */ sheet: { title: string; icon: CadIconName; tone: Tone }; /** telefon: rozbalit (běží vazba, její kroky jsou uvnitř) */ expand?: boolean; onClose: () => void; /** okno otevřené výběrem v modelu: leží nad kreslicí plochou, aby se obraz pod kurzorem neposunul */ over?: boolean; className?: string; children: React.ReactNode } & Omit<React.HTMLAttributes<HTMLElement>, "children" | "className">) {
  const [pos, setPos] = useState<Pos | null>(null);
  /** telefon: okno otevřené výběrem (po vložení dílu, klikem na díl) začíná nízko – hlavička a hlavní tlačítko, model je vidět */
  const [low, setLow] = useState(!!over);
  /** telefon: list vytažený přes většinu výšky */
  const [tall, setTall] = useState(false);
  const fold = () => {
    if (tall) setTall(false);
    else if (over && !low) setLow(true);
    else if (onFold) onFold(true);
    else return false;
    return true;
  };
  const raise = () => {
    if (over && low) setLow(false);
    else if (folded) onFold?.(false);
    else setTall(true);
  };
  useEffect(() => {
    if (expand) setLow(false);
  }, [expand]);
  const host = useRef<HTMLSpanElement>(null);
  const win = () => host.current?.nextElementSibling as HTMLElement | null;
  const sheet = useSheet({ ...tab, command: true, alert: useAlerts(win) });
  useSheetInset(win);
  useRootFlag("data-cad-okno", !pos);
  useRootFlag("data-cad-okno-nad", !pos && !!over);
  const area = () => host.current?.parentElement?.getBoundingClientRect() ?? null;
  /** hlavička musí zůstat na dosah */
  const clamp = (p: Pos): Pos => {
    const a = area();
    const w = win()?.offsetWidth ?? 320;
    return a ? { x: Math.max(0, Math.min(p.x, a.width - w)), y: Math.max(0, Math.min(p.y, a.height - 120)) } : p;
  };
  useEffect(() => {
    const p = load();
    if (p) setPos(clamp(p));
    const fit = () => setPos((q) => (q ? clamp(q) : q));
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // panely nad modelem uhnou oknu, které se otevřelo nebo přesunulo (win.tsx)
  useLayoutEffect(() => {
    window.dispatchEvent(new Event(WINDOW_MOVED));
  }, [pos, over]);
  useEffect(() => () => void setTimeout(() => window.dispatchEvent(new Event(WINDOW_MOVED))), []);
  const home = () => {
    setPos(null);
    save(null);
  };
  const grip = (t: EventTarget | null) => {
    const el = t as HTMLElement | null;
    return !!el?.closest?.("[data-sheet-grip]") && !el.closest("button, input, select, a, textarea");
  };
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || !grip(e.target) || window.innerWidth < 640) return;
    const a = area();
    const r = win()?.getBoundingClientRect();
    if (!a || !r) return;
    const tree = host.current?.parentElement?.querySelector("aside")?.getBoundingClientRect();
    const homeX = tree && tree.width ? tree.right - a.left : 0;
    const [dx, dy] = [e.clientX - r.left, e.clientY - r.top];
    let last: Pos | null = null;
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      if (!last && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 5) return;
      m.preventDefault();
      last = clamp({ x: m.clientX - dx - a.left, y: m.clientY - dy - a.top });
      setPos(last);
    };
    const up = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      if (!last) return;
      if (Math.abs(last.x - homeX) < HOME_PX && last.y < HOME_PX) home();
      else save(last);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  return (
    <>
      <span ref={host} hidden />
      <SheetAside
        onClose={onClose}
        active={!sheet.covered}
        onFold={fold}
        onRaise={raise}
        data-tall={(tall && !folded) || undefined}
        data-folded={folded || undefined}
        {...rest}
        data-list-zakryty={sheet.covered || undefined}
        data-command-window={pos ? "free" : "home"}
        data-over={over || undefined}
        data-low={(over && low) || undefined}
        onClick={(e) => {
          const t = e.target as HTMLElement;
          // zatažený proužek otevře klepnutí kamkoli mimo jeho tlačítka (úchyt sám je na prst nízký)
          if (!over && onFold && window.innerWidth < 640 && (folded ? grip(t) : t.closest("[data-sheet-handle]"))) onFold(!folded);
          if (over && window.innerWidth < 640 && (grip(e.target) || (e.target as HTMLElement).closest("[data-low-toggle]"))) setLow((v) => !v);
        }}
        style={pos ? ({ "--win-x": `${pos.x}px`, "--win-y": `${pos.y}px` } as React.CSSProperties) : undefined}
        onPointerDown={down}
        onDoubleClick={(e) => grip(e.target) && home()}
        className={cn("cad-okno", className)}
      >
        <SheetTabs current={sheet.key} />
        <Low.Provider value={over ? low : null}>{children}</Low.Provider>
      </SheetAside>
    </>
  );
}

/** Hlavička okna: velká ikona, název příkazu a pod ním jméno prvku (u příkazu jde přepsat). Za ni se okno přetahuje. */
export function CommandHead({ icon, tone, title, name, onName, onClose, peek, onPeek, children }: { icon: CadIconName; tone: Tone; title: string; name?: string; onName?: (n: string) => void; onClose: () => void; /** telefon: sbalit a klepat v modelu */ peek?: boolean; onPeek?: () => void; children?: React.ReactNode }) {
  const low = useContext(Low);
  const what = tr("Klepat v modelu (formulář se sbalí)");
  return (
    <div data-sheet-grip className="cad-okno-hlava max-sm:touch-none" title={tr("Tažením přesunout · dvojklik vrátí na místo")}>
      <CadIcon name={icon} tone={tone} className="h-10 w-10 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="cad-okno-titul">{title}</p>
        {name !== undefined &&
          (onName ? (
            <input className="cad-okno-jmeno" aria-label={tr("Název")} title={tr("Název v historii – kliknutím přepsat")} value={name} onChange={(e) => onName(e.target.value)} />
          ) : (
            <p className="cad-okno-jmeno truncate">{name}</p>
          ))}
      </div>
      {peek !== undefined && (
        <button type="button" data-form-peek aria-pressed={peek} title={what} aria-label={what} onClick={onPeek} className="cad-okno-btn sm:hidden">
          <CadIcon name="pick-face" className="h-6 w-6" />
        </button>
      )}
      {children}
      {low !== null && (
        <button type="button" data-low-toggle aria-expanded={!low} title={low ? tr("Rozbalit okno") : tr("Sbalit okno")} aria-label={low ? tr("Rozbalit okno") : tr("Sbalit okno")} className="cad-okno-btn sm:hidden">
          <CadIcon name="chevronDown" className={cn("h-6 w-6", low && "rotate-180")} />
        </button>
      )}
      <CloseBtn onClose={onClose} />
    </div>
  );
}

/** Jediné výrazné tlačítko okna. `small` = v hlavičce sbaleného listu na telefonu. */
export function CommandOk({ onOk, missing, wait, small }: { onOk: () => void; missing: boolean; wait: boolean; small?: boolean }) {
  return (
    <button type="button" title={wait ? tr("OK přijato – čeká na výsledek výpočtu") : tr("OK (Enter)")} data-ok-wait={wait ? "1" : undefined} aria-disabled={missing || undefined} onClick={onOk} className={cn("cad-okno-ok", small ? "sm:hidden" : "flex-1", wait && "animate-pulse")}>
      <CadIcon name="check" className="h-5 w-5" /> OK
    </button>
  );
}
