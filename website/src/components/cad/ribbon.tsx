"use client";

import { useWide } from "./w28klikani/use-wide";
import { tr } from "@/cad/i18n";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { CadIcon, type CadIconName, type Tone } from "./cad-icons";
import { BottomSheet, SheetCloseButton } from "./bottom-sheet";
import { collapseGroups, lastVariants, onVariants, rememberVariant, type Split } from "@/cad/w26gui/variants";
import { orderByUsage } from "@/cad/w28nacrt/usage-order";
import { lookupTip } from "@/cad/help/tips";
import { MicroTipLayer, hideTip, nativeTitle, useMicroTip, type TipSpec } from "./micro-tip";

export type RItem = {
  id: string;
  label: string;
  icon: CadIconName;
  /** vzorek barvy místo obrázku (nabídky barev a pozadí) */
  swatch?: string;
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
  /** další atributy tlačítka (přepínače nástrojů výkresu) */
  data?: Record<string, string>;
};
export type RMenuEntry = RItem | { divider: true; label?: string };
/** Skupina pásu: první `big` položek jsou velká tlačítka (ikona 48 px), zbytek vedlejší (32 px) ve sloupcích po dvou. */
export type RGroup = { label: string; big?: number; items: RItem[] };

/** Údaje mikronávodu tlačítka (src/cad/help/tips.ts) v daném kontextu. */
const tipSpec = (it: RItem, ctx?: string, place?: TipSpec["place"]): TipSpec => ({ id: it.id, ctx: it.tipCtx ?? ctx, parent: it.tipParent, label: it.label, icon: it.swatch ? undefined : it.icon, kbd: it.kbd, hint: it.hint, disabled: it.disabled, why: it.why, place });

/**
 * Pás karet (ribbon) – velká a malá tlačítka, rozbalovací nabídky, popisky skupin.
 *
 * UI26-02 (přání majitele): ikony se nikdy nezmenšují ani nezalamují – hlavní příkazy 48 px, vedlejší 32 px (Nastavení → Zobrazení je
 * umí ještě zvětšit). Co se nevejde, je za okrajem: pás se posouvá kolečkem, tažením myší, prstem, šipkami na klávesnici a viditelnými
 * šipkami na krajích; právě spuštěný příkaz se posune do záběru.
 *
 * `ctx` = karta pásu (create, sketch, asm…) – kontext mikronávodů u tlačítek (viz micro-tip.tsx).
 */
export function Ribbon({ groups: source, right, pinRight: pin, ctx, families, tight }: { /** skica a 2D: menší ikony blíž k sobě (přání majitele 28. 12.) – NA28-03 */ tight?: boolean | "keep"; groups: RGroup[]; right?: React.ReactNode; /** `right` stojí mimo posuvný pás – Dokončit skicu musí být vidět vždy (MO28-02) */ pinRight?: boolean; ctx?: string; /** tabulka skupin (variants.ts), jinak podle `ctx` */ families?: string }) {
  const wide = useWide();
  const pinRight = !!pin && !!right && wide;
  const last = useSyncExternalStore(onVariants, lastVariants, lastVariants);
  const groups = useMemo(() => orderByUsage(collapseGroups(source, families ?? ctx, last), families ?? ctx), [source, families, ctx, last]);
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });
  const key = groups.map((g) => `${g.label}:${g.items.length}`).join("|");
  const activeIds = groups.flatMap((g) => g.items.filter((x) => x.active).map((x) => x.split?.key ?? x.id));
  const seen = useRef<{ key: string; ids: string[] }>({ key: "", ids: [] });
  const measureEdges = () => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const rightMore = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setEdge((e) => (e.left === left && e.right === rightMore ? e : { left, right: rightMore }));
  };
  useEffect(() => hideTip(), [key, ctx]);
  const show = useRef<string | null>(null);
  const home = useRef(false);
  const frame = useRef<number | null>(null);
  // jiná karta začíná vlevo; nově zapnutý příkaz se posune do záběru (na téže kartě)
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const was = seen.current;
    const tab = `${ctx}`;
    if (was.key !== tab) home.current = true;
    const now = was.key === tab ? activeIds.find((x) => !was.ids.includes(x)) : undefined;
    seen.current = { key: tab, ids: activeIds };
    // až se snímkem (ještě před vykreslením): čtení i nastavení polohy hned po překreslení by vynutilo rozložení celé stránky v téže úloze (VE28-02)
    if (now) show.current = now;
    frame.current ??= requestAnimationFrame(() => {
      frame.current = null;
      if (!el.isConnected) return;
      if (home.current) el.scrollLeft = 0;
      home.current = false;
      if (show.current) reveal(el, el.querySelector(`[data-cmd="${CSS.escape(show.current)}"]`));
      show.current = null;
      measureEdges();
    });
  });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measureEdges);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // tažení pásu myší; klik po tažení se nepočítá
  const drag = useRef<{ x: number; left: number; on: boolean } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse" || e.button !== 0 || el.scrollWidth <= el.clientWidth || !el.contains(e.target as Node)) return;
    drag.current = { x: e.clientX, left: el.scrollLeft, on: false };
    const move = (m: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      if (!d.on && Math.abs(m.clientX - d.x) < 8) return;
      if (!d.on) hideTip();
      d.on = true;
      el.scrollLeft = d.left - (m.clientX - d.x);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setTimeout(() => (drag.current = null), 0);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  // klávesnice: ← → další tlačítko, Home / End kraje
  const onKey = (e: React.KeyboardEvent) => {
    const el = ref.current;
    const t = e.target as HTMLElement;
    if (!el?.contains(t) || t.tagName !== "BUTTON" || e.altKey || e.ctrlKey || e.metaKey) return;
    const step = { ArrowRight: 1, ArrowLeft: -1, Home: -Infinity, End: Infinity }[e.key];
    if (step === undefined) return;
    const l = [...el.querySelectorAll<HTMLElement>("button:not(:disabled):not([data-variants-open])")];
    if (!l.length) return;
    e.preventDefault();
    e.stopPropagation();
    const i = l.indexOf(t);
    const n = l[step === -Infinity ? 0 : step === Infinity ? l.length - 1 : Math.max(0, Math.min(l.length - 1, i + step))];
    n.focus({ preventScroll: true });
    reveal(el, n);
  };
  const scrollBy = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * Math.max(160, ref.current.clientWidth * 0.6), behavior: "smooth" });
  return (
    <div className={pinRight ? "flex shrink-0 border-b border-[#d5dbe2] bg-[#fbfcfd]" : "contents"}>
    <div className={pinRight ? "relative min-w-0 flex-1" : "relative shrink-0"} data-ribbon data-tight={tight ? String(tight) : undefined} data-ribbon-full={source.reduce((a, g) => a + g.items.length, 0)}>
      <div
        ref={ref}
        onScroll={measureEdges}
        onPointerDown={onDown}
        onKeyDown={onKey}
        onFocus={(e) => e.target.matches(":focus-visible") && reveal(e.currentTarget, e.target)}
        onClickCapture={(e) => {
          if (!drag.current?.on) return;
          e.preventDefault();
          e.stopPropagation();
        }}
        onDragStart={(e) => e.preventDefault()}
        onWheel={(e) => {
          // kolečko myši posouvá pás vodorovně (svislý posun pás nemá)
          const el = ref.current;
          if (el && el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) el.scrollLeft += e.deltaY;
        }}
        data-ribbon-strip
        className="flex items-stretch overflow-x-auto overflow-y-hidden overscroll-x-contain scroll-px-11 border-b border-[#d5dbe2] bg-[#fbfcfd] px-1 [scrollbar-width:none] [touch-action:pan-x] [&::-webkit-scrollbar]:hidden"
      >
        {groups.map((g) => {
          // osamocená malá položka by zabrala šířku celého popisku – je velká jako ostatní (LI27-01)
          const nBig = g.big ?? g.items.length;
          const odd = Math.max(0, g.items.length - nBig) % 2;
          const last1 = odd ? g.items.slice(-1) : [];
          const big = g.items.slice(0, nBig);
          const small = g.items.slice(nBig, odd ? -1 : undefined);
          const cols: RItem[][] = [];
          for (let i = 0; i < small.length; i += 2) cols.push(small.slice(i, i + 2));
          return (
            <div key={g.label} data-ribbon-group={g.label} className="flex shrink-0 select-none flex-col border-r border-[#d5dbe2] px-0.5 pt-1 last:border-r-0">
              <div className="flex flex-1 items-start">
                {big.map((it) => (
                  <RibbonBtn key={it.split?.key ?? it.id} it={it} ctx={ctx} big />
                ))}
                {cols.map((c, i) => (
                  <div key={i} className="flex flex-col gap-0.5">
                    {c.map((it) => (
                      <RibbonBtn key={it.split?.key ?? it.id} it={it} ctx={ctx} />
                    ))}
                  </div>
                ))}
                {last1.map((it) => (
                  <RibbonBtn key={it.split?.key ?? it.id} it={it} ctx={ctx} big />
                ))}
              </div>
              {/* název skupiny (Skica, Tvar, Vazby, Kóty…) – čitelný, ne jen šedá drobná poznámka */}
              <p className="mt-0.5 whitespace-nowrap border-t border-[#d5dbe2]/80 pb-1 pt-1 text-center text-[13px] font-semibold tracking-wide text-[#3f4a57]">{g.label}</p>
            </div>
          );
        })}
        <div className="flex-1" />
        {!pinRight && right}
      </div>
      {edge.left && (
        <button type="button" data-ribbon-scroll="left" aria-label={tr("Posunout pás karet doleva")} title={tr("Posunout pás karet doleva")} onClick={() => scrollBy(-1)} className="absolute inset-y-0 left-0 z-10 flex w-10 items-center justify-center border-r border-[#b9c4d0] bg-[#e6ecf3] text-[34px] leading-none text-[#26303b] shadow-[0_0_4px_rgba(15,23,42,.25)] transition hover:bg-white hover:text-brand active:scale-95 [@media(pointer:coarse)]:w-12">
          ‹
        </button>
      )}
      {edge.right && (
        <button type="button" data-ribbon-scroll="right" aria-label={tr("Posunout pás karet doprava")} title={tr("Posunout pás karet doprava")} onClick={() => scrollBy(1)} className="absolute inset-y-0 right-0 z-10 flex w-10 items-center justify-center border-l border-[#b9c4d0] bg-[#e6ecf3] text-[34px] leading-none text-[#26303b] shadow-[0_0_4px_rgba(15,23,42,.25)] transition hover:bg-white hover:text-brand active:scale-95 [@media(pointer:coarse)]:w-12">
          ›
        </button>
      )}
      <MicroTipLayer />
    </div>
    {pinRight && right}
    </div>
  );
}

/** Posune pás jen vodorovně tak, aby prvek nebyl za okrajem ani pod krajní šipkou. */
function reveal(el: HTMLElement, t: Element | null | undefined) {
  if (!t) return;
  const a = el.getBoundingClientRect();
  const b = t.getBoundingClientRect();
  const pad = 56;
  if (b.left < a.left + pad) el.scrollBy({ left: b.left - a.left - pad });
  else if (b.right > a.right - pad) el.scrollBy({ left: b.right - a.right + pad });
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
function RibbonBtn({ it, ctx, big }: { it: RItem; ctx?: string; big?: boolean }) {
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
  // podržení skupiny = rozbalení (mikronávod mají na dotyku položky nabídky); ostatní tlačítka beze změny
  const wrap = sp
    ? {
        ...t.wrap,
        onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
          if (!e.currentTarget.contains(e.target as Node) || e.button !== 0) return;
          if (e.pointerType !== "touch") t.wrap.onPointerDown?.(e);
          stop();
          hold.current = { fired: false, x: e.clientX, y: e.clientY };
          // rozbalit jde i skupina, ve které teď nejde nic použít – u položek je vidět důvod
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
          openMenu();
        },
      }
    : t.wrap;
  useEffect(() => stop, []);
  const moreLabel = sp ? tr("Další varianty: {0}", sp.label) : "";
  return (
    <div ref={m.ref} data-variants={sp?.key} data-variant-ids={sp?.entries.map((e) => ("divider" in e ? "" : (e.vkey ?? e.id))).filter(Boolean).join(" ")} data-cmd={sp?.key ?? it.id} className={cn("relative flex [-webkit-touch-callout:none]", sp && "rounded-md hover:bg-[#e3e9f0]/60")}>
      <div className="min-w-0 flex-1" {...wrap}>
        <button
          type="button"
          disabled={it.disabled}
          title={t.on ? undefined : tip(it)}
          aria-keyshortcuts={it.kbd || undefined}
          aria-label={big ? undefined : it.label}
          aria-pressed={it.data ? !!it.active : undefined}
          {...it.data}
          onClick={() => (it.menu && !sp ? (m.open ? m.setOpen(false) : openMenu()) : run(it))}
          onKeyDown={(e) => {
            if (menu && e.key === "ArrowDown") {
              e.preventDefault();
              openMenu(true);
            }
          }}
          className={cn(
            "group/btn rounded-md transition active:scale-[.97] disabled:pointer-events-none disabled:opacity-40 disabled:grayscale motion-reduce:transform-none",
            big
              ? "flex h-[calc(var(--ri-big)+var(--ri-font)*2.4+12px)] w-max min-w-min max-w-[calc(var(--ri-big)+34px)] flex-col items-center gap-0.5 px-1 pt-1.5 text-[length:var(--ri-font)] font-medium leading-[1.15] text-[#26303b]"
              : "flex h-[calc((var(--ri-big)+var(--ri-font)*2.4+10px)/2)] w-full items-center gap-1.5 whitespace-nowrap px-1 text-left text-[length:var(--ri-font)] text-[#26303b] [@media(pointer:coarse)]:min-h-[var(--ri-tap)]",
            it.active ? "bg-[#fde3e1] ring-2 ring-brand/60" : "hover:bg-[#dfe7f0]",
          )}
        >
          <CadIcon name={it.icon} tone={it.tone} className={cn("shrink-0 transition-transform duration-150 motion-safe:group-hover/btn:-translate-y-0.5 motion-safe:group-hover/btn:scale-105", big ? cn(!sp && "mx-1", "h-[var(--ri-big)] w-[var(--ri-big)]") : "h-[var(--ri-small)] w-[var(--ri-small)]")} />
          {big ? (
            <span className="line-clamp-2 max-w-full text-center">
              {/* upřesnění v závorce na konci je v bublině; pod ikonou by se uřízlo */}
              {it.label.replace(/ \([^()]*\)$/, "")}
              {it.menu && !sp && <span className="ml-0.5 inline-block text-[10px] text-[#4b5866]">▼</span>}
            </span>
          ) : (
            <>
              <span className="flex-1">{it.label}</span>
              {it.menu && !sp && <span className="text-[10px] text-[#4b5866]">▼</span>}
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
          onClick={(e) => (m.open ? m.setOpen(false) : openMenu(e.detail === 0))}
          className="flex w-4 shrink-0 items-center justify-center rounded text-[10px] text-[#4b5866] hover:bg-[#cdd8e4] hover:text-[#26303b] disabled:opacity-40 [@media(pointer:coarse)]:w-[var(--ri-more)]"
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
      <div key={i} className={cn("my-1", i > 0 && "border-t border-[#e6eaef]")}>
        {e.label && <p className="px-3 pb-0.5 pt-1.5 text-[12px] font-semibold uppercase tracking-wider text-[#5b6776]">{e.label}</p>}
      </div>
    ) : (
      <MenuEntry key={e.vkey ?? e.id} e={e} close={keepOpen || e.keepOpen ? () => undefined : close} tipCtx={tipCtx} describe={describe} check={keepOpen || e.keepOpen} />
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
function MenuEntry({ e, close, tipCtx, describe, check }: { e: RItem; close: () => void; tipCtx?: string; describe?: boolean; /** položka je přepínač – ukáže zaškrtnutí */ check?: boolean }) {
  const t = useMicroTip(tipSpec(e, tipCtx, "side"), !!tipCtx);
  const what = describe ? ((lookupTip(e.id, e.tipCtx ?? tipCtx) ?? undefined)?.what ?? e.hint) : undefined;
  const btn = (
    <button
      type="button"
      disabled={e.disabled}
      data-variant={e.vkey}
      role={check ? "menuitemcheckbox" : undefined}
      aria-checked={check ? !!e.active : undefined}
      aria-label={what ? e.label : undefined}
      title={t.on ? undefined : e.hint}
      onClick={() => {
        close();
        e.onClick?.();
      }}
      className={cn("flex min-h-[40px] w-full items-center gap-2.5 px-3 py-1 [@media(pointer:coarse)]:min-h-[52px] text-left text-[13.5px] text-[#26303b] hover:bg-[#e3ebf4] disabled:opacity-40", t.on && "disabled:pointer-events-none", e.active && "font-semibold text-brand")}
    >
      {check && <span aria-hidden className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded border-2 text-[16px] font-bold leading-none", e.active ? "border-brand bg-brand text-white" : "border-[#8a95a3] bg-white text-transparent")}>✓</span>}
      {e.swatch ? <span aria-hidden className="h-[var(--ri-small)] w-[var(--ri-small)] shrink-0 rounded-md border border-[#8a95a3]" style={{ background: e.swatch }} /> : <CadIcon name={e.icon} tone={e.tone} className="h-[var(--ri-small)] w-[var(--ri-small)] shrink-0" />}
      <span className="min-w-0 flex-1">
        <span className="block">{e.label}</span>
        {what && <span className="block max-w-[300px] truncate text-[12px] font-normal text-[#5b6776]">{what}</span>}
      </span>
      {e.kbd && <span className="font-mono text-[11px] text-[#5b6776]">{e.kbd}</span>}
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
    // Esc zavře jen nabídku; výběr ani rozdělaná operace pod ní se nezruší (stejně jako u kontextové nabídky)
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      e.preventDefault();
      closeRef.current();
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("keydown", esc, true);
    };
  }, [anchor]);
  if (typeof document === "undefined") return null;
  if (pos === "sheet") {
    // spodní list: táhnout dolů za úchyt nebo za obsah posunutý nahoře, klepnout na podklad, Zpět, Esc (bottom-sheet.tsx)
    return createPortal(
      <BottomSheet sheetRef={ref} onClose={close} data-cad-menu role="menu" footer={<SheetCloseButton onClose={close} />}>
        <div onKeyDown={onKey} className="py-1 [&_button]:min-h-[52px] [&_button]:text-[14px]">{children}</div>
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
      setPos({ x: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), y: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) });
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
    window.addEventListener("wheel", off, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", off);
      window.removeEventListener("keydown", esc, true);
      window.removeEventListener("wheel", off);
    };
  }, [x, y, close]);
  return (
    <div
      ref={ref}
      className="fixed z-[60]"
      style={{ left: pos.x, top: pos.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Dropdown entries={entries} close={close} className="relative left-auto top-auto mt-0 max-h-[calc(100vh-16px)] overflow-y-auto overscroll-contain" />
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
        className="flex h-11 items-center gap-1.5 rounded-md px-2 text-[13px] [@media(pointer:coarse)]:h-12 [@media(pointer:coarse)]:min-w-[48px] text-[#26303b] hover:bg-[#e3e9f0]"
      >
        <CadIcon name={it.icon} tone={it.tone} className="h-[var(--ri-small)] w-[var(--ri-small)] shrink-0" />
        <span className="hidden sm:inline">{it.label}</span>
      </button>
    </div>
  );
}

/** Kontextová mini lišta u kurzoru (jako v ZW3D/SolidWorks): nejčastější příkazy pro vybranou entitu na jeden klik. */
export function HudBar({ x, y, entries, onMore, onClose, max = 4, below }: { /** druhý řádek (co s celým tělesem) */ below?: ReactNode; x: number; y: number; entries: RMenuEntry[]; onMore: () => void; onClose: () => void; max?: number }) {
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
      className={cn("fixed z-[58] flex items-center gap-0.5 rounded-lg border border-[#cfd6de] bg-white/95 p-1 shadow-[0_8px_24px_-8px_rgba(15,23,42,.35)] backdrop-blur", below ? "w-max max-w-[min(420px,calc(100vw-16px))] flex-wrap" : undefined)}
      style={pos}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {items.map((it) => (
        <HudBtn key={it.id} it={it} onClose={onClose} />
      ))}
      <button type="button" title={tr("Další příkazy (pravé tlačítko)")} onClick={onMore} className="h-11 min-w-[40px] rounded-md px-2 text-[20px] [@media(pointer:coarse)]:h-12 [@media(pointer:coarse)]:min-w-[48px] leading-none text-[#6b7785] hover:bg-[#e3e9f0]">
        ⋯
      </button>
      {below}
    </div>
  );
}
