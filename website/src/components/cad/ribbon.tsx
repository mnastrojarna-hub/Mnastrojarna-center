"use client";

import { tr } from "@/cad/i18n";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { CadIcon, type CadIconName, type Tone } from "./cad-icons";
import { BottomSheet, SheetCloseButton } from "./bottom-sheet";
import { collapseGroups, lastVariants, onVariants, rememberVariant, type Split } from "@/cad/w26gui/variants";
import { lookupTip } from "@/cad/help/tips";
import { MicroTipLayer, hideTip, nativeTitle, useMicroTip, type TipSpec } from "./micro-tip";

export type RItem = {
  id: string;
  label: string;
  icon: CadIconName;
  tone?: Tone;
  onClick?: () => void;
  active?: boolean;
  disabled?: boolean;
  kbd?: string;
  hint?: string;
  /** proč je tlačítko neaktivní – ukáže se v mikronávodu (jen u neaktivního tlačítka) */
  why?: string;
  /** rozbalovací nabídka */
  menu?: RMenuEntry[];
  /** nabídka zůstane po kliknutí otevřená (přepínače) */
  keepOpen?: boolean;
  /** kontext mikronávodu položky, liší-li se od kontextu nabídky; `tipParent` = návod nadřazeného tlačítka, když vlastní chybí */
  tipCtx?: string;
  tipParent?: string;
  /** skupina podobných funkcí (UI26-07): tlačítko spustí tuto variantu, šipka rozbalí ostatní */
  split?: Split;
  /** klíč varianty ve skupině */
  vkey?: string;
};
export type RMenuEntry = RItem | { divider: true; label?: string };
/** Skupina pásu: první `big` položek jsou velká tlačítka, zbytek malá ve sloupcích po třech. */
export type RGroup = { label: string; big?: number; items: RItem[] };

/** Údaje mikronávodu tlačítka (src/cad/help/tips.ts) v daném kontextu. */
const tipSpec = (it: RItem, ctx?: string, place?: TipSpec["place"]): TipSpec => ({ id: it.id, ctx: it.tipCtx ?? ctx, parent: it.tipParent, label: it.label, kbd: it.kbd, hint: it.hint, disabled: it.disabled, why: it.why, place });

/**
 * Pás karet (ribbon) – velká a malá tlačítka, rozbalovací nabídky, popisky skupin.
 *
 * Když se pás do šířky okna nevejde (karta Skica při 1430 px), zhušťuje se sám: nejdřív malá tlačítka bez pevné šířky,
 * potom malá tlačítka jen s ikonou (popisek zůstává v bublině). Teprve když nestačí ani to, objeví se po stranách šipky
 * pro posun (místo vodorovného posuvníku, který skupiny ořezával); posouvat lze i kolečkem myši.
 *
 * `ctx` = karta pásu (create, sketch, asm…) – kontext mikronávodů u tlačítek (viz micro-tip.tsx).
 */
export function Ribbon({ groups: source, right, ctx, families }: { groups: RGroup[]; right?: React.ReactNode; ctx?: string; /** tabulka skupin (variants.ts), jinak podle `ctx` */ families?: string }) {
  const last = useSyncExternalStore(onVariants, lastVariants, lastVariants);
  const groups = useMemo(() => collapseGroups(source, families ?? ctx, last), [source, families, ctx, last]);
  const ref = useRef<HTMLDivElement>(null);
  /** hustota: 0 = plná, 1 = malá tlačítka bez pevné šířky, 2 = malá tlačítka jen ikonou */
  const [level, setLevel] = useState<0 | 1 | 2>(0);
  const [edge, setEdge] = useState({ left: false, right: false });
  const key = groups.map((g) => `${g.label}:${g.items.length}`).join("|");
  const measureEdges = () => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const rightMore = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setEdge((e) => (e.left === left && e.right === rightMore ? e : { left, right: rightMore }));
  };
  // jiná karta / jiné skupiny → znovu od plné hustoty (a bublina mikronávodu pryč)
  useLayoutEffect(() => setLevel(0), [key]);
  useEffect(() => hideTip(), [key, ctx]);
  // po každém vykreslení: nevejde-li se obsah, zhustit (nejvýš na úroveň 2) – ještě před vykreslením na obrazovku
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.scrollWidth > el.clientWidth + 1 && level < 2) setLevel((level + 1) as 1 | 2);
    else measureEdges();
  });
  // změna šířky okna → přeměřit od plné hustoty
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - w) < 2) return;
      w = el.clientWidth;
      setLevel(0);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scrollBy = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * Math.max(160, ref.current.clientWidth * 0.6), behavior: "smooth" });
  return (
    <div className="relative shrink-0" data-ribbon data-ribbon-density={level} data-ribbon-full={source.reduce((a, g) => a + g.items.length, 0)}>
      <div
        ref={ref}
        onScroll={measureEdges}
        onWheel={(e) => {
          // kolečko myši posouvá pás vodorovně (svislý posun pás nemá)
          const el = ref.current;
          if (el && el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) el.scrollLeft += e.deltaY;
        }}
        className="flex h-[108px] items-stretch overflow-x-auto overflow-y-hidden overscroll-x-contain border-b border-[#d5dbe2] bg-gradient-to-b from-[#fbfcfd] to-[#eef2f6] px-1 [scrollbar-width:none] [touch-action:pan-x] [&::-webkit-scrollbar]:hidden"
      >
        {groups.map((g) => {
          const big = g.items.slice(0, g.big ?? g.items.length);
          const small = g.items.slice(g.big ?? g.items.length);
          const cols: RItem[][] = [];
          for (let i = 0; i < small.length; i += 3) cols.push(small.slice(i, i + 3));
          return (
            <div key={g.label} data-ribbon-group={g.label} className="flex shrink-0 flex-col border-r border-[#d5dbe2] px-1.5 pt-1.5 last:border-r-0">
              <div className="flex flex-1 items-start gap-0.5">
                {big.map((it) => (
                  <RibbonBtn key={it.split?.key ?? it.id} it={it} ctx={ctx} big />
                ))}
                {cols.map((c, i) => (
                  <div key={i} className="flex flex-col gap-px">
                    {c.map((it) => (
                      <RibbonBtn key={it.split?.key ?? it.id} it={it} level={level} ctx={ctx} />
                    ))}
                  </div>
                ))}
              </div>
              {/* název skupiny (Skica, Tvar, Vazby, Kóty…) – čitelný, ne jen šedá drobná poznámka */}
              <p className="mt-0.5 whitespace-nowrap border-t border-[#d5dbe2]/80 pb-1 pt-1 text-center text-[12px] font-semibold tracking-wide text-[#3f4a57]">{g.label}</p>
            </div>
          );
        })}
        <div className="flex-1" />
        {right}
      </div>
      {edge.left && (
        <button type="button" data-ribbon-scroll="left" aria-label={tr("Posunout pás karet doleva")} title={tr("Posunout pás karet doleva")} onClick={() => scrollBy(-1)} className="absolute inset-y-0 left-0 z-10 flex w-6 items-center justify-center border-r border-[#d5dbe2] bg-gradient-to-r from-[#eef2f6] to-[#eef2f6]/85 text-[#3f4a57] hover:text-brand">
          ‹
        </button>
      )}
      {edge.right && (
        <button type="button" data-ribbon-scroll="right" aria-label={tr("Posunout pás karet doprava")} title={tr("Posunout pás karet doprava")} onClick={() => scrollBy(1)} className="absolute inset-y-0 right-0 z-10 flex w-6 items-center justify-center border-l border-[#d5dbe2] bg-gradient-to-l from-[#eef2f6] to-[#eef2f6]/85 text-[#3f4a57] hover:text-brand">
          ›
        </button>
      )}
      <MicroTipLayer />
    </div>
  );
}

function useMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (ref.current?.contains(t)) return;
      if (t instanceof Element && t.closest("[data-cad-menu]")) return; // nabídka v portálu
      setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  return { open, setOpen, ref };
}

const tip = nativeTitle;

/** podržení tlačítka skupiny (myš i dotyk) rozbalí varianty */
const HOLD = 500;

/**
 * Tlačítko pásu (velké / malé). U skupiny podobných funkcí (`it.split`) spustí klik naposledy použitou variantu; ostatní
 * rozbalí šipka, podržení, pravé tlačítko, na klávesnici šipka dolů (nebo Alt+šipka dolů).
 */
function RibbonBtn({ it, level = 0, ctx, big }: { it: RItem; level?: 0 | 1 | 2; ctx?: string; big?: boolean }) {
  const m = useMenu();
  const [byKey, setByKey] = useState(false);
  const t = useMicroTip(tipSpec(it, ctx));
  const sp = it.split;
  const menu = sp?.entries ?? it.menu;
  const hold = useRef<{ t?: ReturnType<typeof setTimeout>; fired: boolean; x: number; y: number }>({ fired: false, x: 0, y: 0 });
  const openMenu = (key = false) => {
    hideTip();
    setByKey(key);
    m.setOpen(true);
  };
  const stop = () => clearTimeout(hold.current.t);
  const run = (e: RItem) => {
    if (sp && e.vkey) rememberVariant(sp.key, e.vkey);
    e.onClick?.();
  };
  const allOff = !!sp && sp.entries.every((e) => "divider" in e || e.disabled);
  // podržení skupiny = rozbalení (mikronávod mají na dotyku položky nabídky); ostatní tlačítka beze změny
  const wrap = sp
    ? {
        ...t.wrap,
        onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
          if (!e.currentTarget.contains(e.target as Node) || e.button !== 0) return;
          if (e.pointerType !== "touch") t.wrap.onPointerDown?.(e);
          stop();
          hold.current = { fired: false, x: e.clientX, y: e.clientY };
          if (!allOff)
            hold.current.t = setTimeout(() => {
              hold.current.fired = true;
              openMenu();
            }, HOLD);
        },
        onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
          if (Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 10) stop();
        },
        onPointerUp: stop,
        onPointerCancel: stop,
        onClickCapture: (e: React.MouseEvent<HTMLElement>) => {
          if (!hold.current.fired || !e.currentTarget.contains(e.target as Node)) return;
          hold.current.fired = false; // klepnutí jen ukončilo podržení – příkaz se nespouští
          e.preventDefault();
          e.stopPropagation();
        },
        onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
          if (!e.currentTarget.contains(e.target as Node)) return;
          e.preventDefault();
          if (!allOff) openMenu();
        },
      }
    : t.wrap;
  useEffect(() => stop, []);
  const moreLabel = sp ? tr("Další varianty: {0}", sp.label) : "";
  return (
    <div ref={m.ref} data-variants={sp?.key} className={cn("relative flex [-webkit-touch-callout:none]", sp && "rounded-md hover:bg-[#e3e9f0]/60")}>
      <div className="min-w-0 flex-1" {...wrap}>
        <button
          type="button"
          disabled={it.disabled}
          title={t.on ? undefined : tip(it)}
          aria-keyshortcuts={it.kbd || undefined}
          aria-label={big ? undefined : it.label}
          onClick={() => (it.menu && !sp ? (m.open ? m.setOpen(false) : openMenu()) : run(it))}
          onKeyDown={(e) => {
            if (menu && e.key === "ArrowDown") {
              e.preventDefault();
              openMenu(true);
            }
          }}
          className={cn(
            "transition disabled:pointer-events-none disabled:opacity-35",
            big
              ? cn("flex h-[70px] flex-col items-center justify-start gap-1 rounded-md px-1 pt-1.5 text-[12.5px] font-medium leading-[1.15] text-[#26303b]", sp ? "w-[64px]" : "w-[72px]")
              : cn("flex h-[23px] w-full items-center gap-1.5 whitespace-nowrap rounded px-1.5 text-left text-[12.5px] text-[#26303b]", level === 0 ? "min-w-[110px]" : "min-w-0"),
            it.active ? "bg-[#fde3e1] ring-1 ring-brand/40" : "hover:bg-[#e3e9f0]",
          )}
        >
          <CadIcon name={it.icon} tone={it.tone} className={big ? "h-7 w-7" : "h-4 w-4 shrink-0"} />
          {big ? (
            <span className="line-clamp-2 max-w-full text-center">
              {it.label}
              {it.menu && !sp && <span className="ml-0.5 inline-block text-[8px] text-[#6b7785]">▼</span>}
            </span>
          ) : (
            <>
              {/* při nejvyšší hustotě zůstává jen ikona; název je v bublině a pro čtečky obrazovky */}
              <span className={level === 2 ? "sr-only" : "flex-1"}>{it.label}</span>
              {it.menu && !sp && <span className="text-[8px] text-[#6b7785]">▼</span>}
            </>
          )}
        </button>
      </div>
      {sp && (
        <button
          type="button"
          data-variants-open={sp.key}
          aria-haspopup="menu"
          aria-expanded={m.open}
          aria-label={moreLabel}
          title={moreLabel}
          disabled={allOff}
          onClick={(e) => (m.open ? m.setOpen(false) : openMenu(e.detail === 0))}
          className={cn("flex shrink-0 items-center justify-center rounded text-[8px] text-[#6b7785] hover:bg-[#d3dce6] hover:text-[#26303b] disabled:opacity-35 [@media(pointer:coarse)]:w-7", big ? "h-[70px] w-[14px]" : "h-[23px] w-[14px]")}
        >
          ▼
        </button>
      )}
      {menu && m.open && (
        <Dropdown entries={menu.map((e) => (sp && !("divider" in e) ? { ...e, onClick: () => run(e) } : e))} close={() => m.setOpen(false)} anchor={m.ref.current} tipCtx={sp ? ctx : `menu:${it.id}`} describe={!!sp} focusFirst={byKey} keepOpen={it.keepOpen} />
      )}
    </div>
  );
}

/**
 * Rozbalovací nabídka. `tipCtx` (např. „menu:color“ u nabídky tlačítka pásu) zapne u položek mikronávody;
 * bez něj (kontextové nabídky) mají položky jen nativní `title` s krátkou nápovědou jako dřív.
 */
export function Dropdown({ entries, close, className, anchor, tipCtx, describe, focusFirst, keepOpen }: { entries: RMenuEntry[]; close: () => void; className?: string; anchor?: HTMLElement | null; tipCtx?: string; /** pod názvem položky jedna věta, co dělá */ describe?: boolean; focusFirst?: boolean; keepOpen?: boolean }) {
  const list = entries.map((e, i) =>
    "divider" in e ? (
      <div key={i} className="my-1 border-t border-[#e6eaef]">
        {e.label && <p className="px-3 pb-0.5 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6b7785]">{e.label}</p>}
      </div>
    ) : (
      <MenuEntry key={e.vkey ?? e.id} e={e} close={keepOpen ? () => undefined : close} tipCtx={tipCtx} describe={describe} />
    ),
  );
  if (!anchor) {
    return <div className={cn("absolute left-0 top-full z-50 mt-0.5 min-w-[220px] rounded-md border border-[#cfd6de] bg-white py-1 shadow-[0_12px_32px_-8px_rgba(15,23,42,.35)]", className)}>{list}</div>;
  }
  return (
    <Floating anchor={anchor} close={close} focusFirst={focusFirst}>
      {list}
    </Floating>
  );
}

/** Položka rozbalovací nabídky (s mikronávodem vedle nabídky, je-li zadán kontext). */
function MenuEntry({ e, close, tipCtx, describe }: { e: RItem; close: () => void; tipCtx?: string; describe?: boolean }) {
  const t = useMicroTip(tipSpec(e, tipCtx, "side"), !!tipCtx);
  const what = describe ? ((lookupTip(e.id, e.tipCtx ?? tipCtx) ?? undefined)?.what ?? e.hint) : undefined;
  const btn = (
    <button
      type="button"
      disabled={e.disabled}
      data-variant={e.vkey}
      aria-label={what ? e.label : undefined}
      title={t.on ? undefined : e.hint}
      onClick={() => {
        close();
        e.onClick?.();
      }}
      className={cn("flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-[12.5px] text-[#26303b] hover:bg-[#eaf0f6] disabled:opacity-40", t.on && "disabled:pointer-events-none", e.active && "font-semibold text-brand")}
    >
      <CadIcon name={e.icon} tone={e.tone} className={cn("shrink-0", what ? "h-5 w-5" : "h-4 w-4")} />
      <span className="min-w-0 flex-1">
        <span className="block">{e.label}</span>
        {what && <span className="block max-w-[300px] truncate text-[11px] font-normal text-[#6b7785]">{what}</span>}
      </span>
      {e.kbd && <span className="font-mono text-[10px] text-[#8a95a3]">{e.kbd}</span>}
    </button>
  );
  if (!t.on) return btn;
  return (
    <div className="[-webkit-touch-callout:none]" {...t.wrap}>
      {btn}
    </div>
  );
}

/** Plovoucí nabídka v portálu (mimo posuvný/oříznutý pás): na počítači pod tlačítkem a vždy uvnitř okna,
 *  na úzkém displeji (mobil) jako spodní list přes celou šířku s velkými cíli pro dotyk. */
function Floating({ anchor, close, children, focusFirst }: { anchor: HTMLElement; close: () => void; children: React.ReactNode; focusFirst?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  const [pos, setPos] = useState<{ left: number; top: number } | "sheet" | null>(null);
  const focused = useRef(false);
  useEffect(() => {
    if (!focusFirst || !pos || focused.current) return;
    focused.current = true;
    ref.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ focusVisible: true } as FocusOptions);
  }, [focusFirst, pos]);
  // klávesnice v nabídce: šipky, Home, End; Esc zavře a vrátí fokus na tlačítko
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return void anchor.querySelector<HTMLElement>("button")?.focus();
    const step = { ArrowDown: 1, ArrowUp: -1, Home: -Infinity, End: Infinity }[e.key];
    if (step === undefined) return;
    const l = [...(ref.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
    if (!l.length) return;
    e.preventDefault();
    e.stopPropagation();
    const i = l.indexOf(document.activeElement as HTMLElement);
    l[step === -Infinity ? 0 : step === Infinity ? l.length - 1 : (i + step + l.length) % l.length].focus();
  };
  useLayoutEffect(() => {
    const place = () => {
      if (window.innerWidth < 640) return setPos("sheet");
      const r = anchor.getBoundingClientRect();
      const w = ref.current?.offsetWidth ?? 240;
      const h = ref.current?.offsetHeight ?? 200;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
      let top = r.bottom + 2;
      if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 2);
      setPos({ left, top });
    };
    place();
    const onScroll = (e: Event) => {
      // při posunu pásu/okna nabídku přemístit k tlačítku; zavřít jen když tlačítko zmizí z obrazovky
      const t = e.target as Node | Document | null;
      if (!t || ref.current?.contains(t as Node)) return;
      const scrolled = t instanceof Document ? t.documentElement : (t as Node);
      if (!scrolled.contains(anchor)) return;
      const r = anchor.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) closeRef.current();
      else place();
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("keydown", esc);
    };
  }, [anchor]);
  if (typeof document === "undefined") return null;
  if (pos === "sheet") {
    // spodní list: táhnout dolů za úchyt nebo za obsah posunutý nahoře, klepnout na podklad, Zpět, Esc (bottom-sheet.tsx)
    return createPortal(
      <BottomSheet sheetRef={ref} onClose={close} data-cad-menu role="menu" footer={<SheetCloseButton onClose={close} />}>
        <div onKeyDown={onKey} className="py-1 [&_button]:min-h-[44px] [&_button]:text-[14px]">{children}</div>
      </BottomSheet>,
      document.body,
    );
  }
  return createPortal(
    <div
      ref={ref}
      data-cad-menu
      role="menu"
      onKeyDown={onKey}
      className="fixed z-[95] max-h-[calc(100vh-16px)] min-w-[220px] overflow-y-auto rounded-md border border-[#cfd6de] bg-white py-1 shadow-[0_12px_32px_-8px_rgba(15,23,42,.35)]"
      style={pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: "hidden" }}
    >
      {children}
    </div>,
    document.body,
  );
}

/** Plovoucí kontextové menu (pravé tlačítko). */
export function ContextMenu({ x, y, entries, close }: { x: number; y: number; entries: RMenuEntry[]; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });
  useEffect(() => {
    const el = ref.current;
    if (el) {
      const r = el.getBoundingClientRect();
      setPos({ x: Math.min(x, window.innerWidth - r.width - 8), y: Math.min(y, window.innerHeight - r.height - 8) });
    }
    const off = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    // QA3-U05: Esc zavře jen nabídku – nedojde k rozpracované operaci pod ní (zachyceno dřív a dál se nešíří); další Esc ruší operaci
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      e.preventDefault();
      close();
    };
    window.addEventListener("pointerdown", off);
    window.addEventListener("keydown", esc, true);
    window.addEventListener("wheel", close, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", off);
      window.removeEventListener("keydown", esc, true);
      window.removeEventListener("wheel", close);
    };
  }, [x, y, close]);
  return (
    <div
      ref={ref}
      className="fixed z-[60]"
      style={{ left: pos.x, top: pos.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Dropdown entries={entries} close={close} className="relative left-auto top-auto mt-0" />
    </div>
  );
}

/** Tlačítko rychlé lišty u výběru (mikronávod v kontextu „quick“). */
function HudBtn({ it, onClose }: { it: RItem; onClose: () => void }) {
  const t = useMicroTip(tipSpec(it, "quick"));
  return (
    <div className="[-webkit-touch-callout:none]" {...t.wrap}>
      <button
        type="button"
        title={t.on ? undefined : tip(it)}
        aria-label={it.label}
        onClick={() => {
          onClose();
          it.onClick?.();
        }}
        className="flex h-8 items-center gap-1.5 rounded-md px-2 text-[12.5px] text-[#26303b] hover:bg-[#e3e9f0]"
      >
        <CadIcon name={it.icon} tone={it.tone} className="h-5 w-5" />
        <span className="hidden sm:inline">{it.label}</span>
      </button>
    </div>
  );
}

/** Kontextová mini lišta u kurzoru (jako v ZW3D/SolidWorks): nejčastější příkazy pro vybranou entitu na jeden klik. */
export function HudBar({ x, y, entries, onMore, onClose, max = 4 }: { x: number; y: number; entries: RMenuEntry[]; onMore: () => void; onClose: () => void; max?: number }) {
  const items = entries.filter((e): e is RItem => !("divider" in e) && !e.disabled).slice(0, max);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x + 12, top: y + 14 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    setPos({ left: Math.max(8, Math.min(x + 12, window.innerWidth - w - 8)), top: y + 14 + h > window.innerHeight - 8 ? Math.max(8, y - h - 10) : y + 14 });
  }, [x, y]);
  if (!items.length) return null;
  return (
    <div
      ref={ref}
      data-cad-menu
      role="toolbar"
      aria-label={tr("Rychlé příkazy pro výběr")}
      className="fixed z-[58] flex items-center gap-0.5 rounded-lg border border-[#cfd6de] bg-white/95 p-1 shadow-[0_8px_24px_-8px_rgba(15,23,42,.35)] backdrop-blur"
      style={pos}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {items.map((it) => (
        <HudBtn key={it.id} it={it} onClose={onClose} />
      ))}
      <button type="button" title={tr("Další příkazy (pravé tlačítko)")} onClick={onMore} className="h-8 rounded-md px-2 text-[14px] leading-none text-[#6b7785] hover:bg-[#e3e9f0]">
        ⋯
      </button>
    </div>
  );
}
