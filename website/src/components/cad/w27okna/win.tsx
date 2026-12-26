"use client";
/**
 * Společný základ oken (OK27-02): panel nad modelem (`WinPanel`), dialog (`WinDialog`), řádek údaje (`WinRow`) a hlavička.
 * Panel se otevře na prvním volném místě zleva, takže nikdy nezakryje jiný panel, okno příkazu, kostku ani lištu zobrazení;
 * za hlavičku jde přetáhnout, místo si pamatuje a dvojklik ho vrátí. Na telefonu je to spodní list.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { tr } from "@/cad/i18n";
import { freeSpot, freeSpotEnd, type Box } from "@/cad/w27okna/place";
import { cn } from "@/lib/cn";
import { CadIcon, type CadIconName, type Tone } from "../cad-icons";
import { useRootFlag } from "./root-flag";

const KEY = "mncad.w27.panels";
type Pos = { x: number; y: number };
const readAll = (): Record<string, Pos> => {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Pos>) ?? {};
  } catch {
    return {};
  }
};
function keep(id: string, p: Pos | null) {
  try {
    const a = readAll();
    if (p) a[id] = { x: Math.round(p.x), y: Math.round(p.y) };
    else delete a[id];
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* bez úložiště se místo jen nezapamatuje */
  }
}

export function CloseBtn({ onClose, title }: { onClose: () => void; title?: string }) {
  return (
    <button type="button" onClick={onClose} title={title} aria-label={title ?? tr("Zavřít")} className="cad-okno-btn">
      <CadIcon name="x" className="h-4 w-4" />
    </button>
  );
}

/**
 * Telefon: spodní list ukrojí z 3D okna svou výšku (`--cad-list`), takže model zůstane celý vidět nad ním a neschová se za list.
 */
export function useSheetInset(get: () => HTMLElement | null, off = false) {
  useLayoutEffect(() => {
    const el = get();
    if (!el || off) return;
    const ro = new ResizeObserver(sheetInset);
    sheetInset();
    ro.observe(el);
    return () => {
      ro.disconnect();
      requestAnimationFrame(sheetInset); // až zmizí ze stránky – pod ním může být jiný list
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [off]);
}
function sheetInset() {
  const root = document.documentElement;
  const h = window.innerWidth < 640 ? Math.max(0, ...[...document.querySelectorAll<HTMLElement>(".cad-okno, .cad-panel")].map((e) => e.offsetHeight)) : 0;
  root.toggleAttribute("data-cad-list", h > 0);
  if (h > 0) root.style.setProperty("--cad-list", `${h}px`);
  else root.style.removeProperty("--cad-list");
}
/** naposledy otevřený panel leží nahoře (na telefonu jsou listy přes sebe) */
const topZ = () => typeof document === "undefined" ? 20 : Math.min(29, Math.max(19, ...[...document.querySelectorAll<HTMLElement>(".cad-panel")].map((e) => +e.style.zIndex || 20)) + 1);

/** okno příkazu se otevřelo, zavřelo nebo přesunulo */
export const WINDOW_MOVED = "mncad-okno-presun";

/** Údaj „popisek – hodnota“. */
export function WinRow({ k, v, strong, mono = true }: { k: string; v: React.ReactNode; strong?: boolean; mono?: boolean }) {
  return (
    <div className="cad-radek" data-strong={strong || undefined}>
      <span>{k}</span>
      <span className={mono ? "tabular-nums" : undefined}>{v}</span>
    </div>
  );
}

export function WinPanel({
  title,
  icon,
  tone = "tool",
  onClose,
  children,
  className,
  width = 300,
  dock,
  extra,
  end,
}: {
  title: string;
  icon: CadIconName;
  tone?: Tone;
  onClose?: () => void;
  children: React.ReactNode;
  className?: string;
  width?: number;
  /** ukotvený panel – vykreslí se do sloupce vedle pracovní plochy (celá výška, bez přetahování) */
  dock?: HTMLElement | null;
  /** tlačítka v hlavičce (před Zavřít) */
  extra?: React.ReactNode;
  /** otevřít vpravo dole místo vlevo nahoře */
  end?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Pos | null>(null);
  const moved = useRef(false);
  const [z] = useState(topZ);
  const id = String(icon);
  const area = () => (ref.current?.offsetParent as HTMLElement | null) ?? null;
  const clamp = (p: Pos): Pos => {
    const a = area();
    const el = ref.current;
    return a && el ? { x: Math.max(0, Math.min(p.x, a.clientWidth - el.offsetWidth)), y: Math.max(0, Math.min(p.y, a.clientHeight - 80)) } : p;
  };
  const place = () => {
    const a = area();
    const el = ref.current;
    if (!a || !el) return;
    const o = a.getBoundingClientRect();
    const others: Box[] = [];
    for (const x of document.querySelectorAll<HTMLElement>("[data-okno-panel], [data-viewcube], [data-visbar], [data-command-window], [data-okno-pevne], [data-soft-note], [data-motion-player]")) {
      if (x === el || x.contains(el)) continue;
      const r = x.getBoundingClientRect();
      if (r.width && r.right > o.left && r.left < o.right && r.bottom > o.top && r.top < o.bottom) others.push({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
    }
    setPos((end ? freeSpotEnd : freeSpot)({ w: a.clientWidth, h: a.clientHeight }, { w: el.offsetWidth, h: el.offsetHeight }, others));
  };
  useLayoutEffect(() => {
    if (dock) return;
    const saved = readAll()[id];
    if (saved) {
      moved.current = true;
      setPos(clamp(saved));
    } else place();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!dock]);
  useEffect(() => {
    if (dock) return;
    const fit = () => {
      const saved = moved.current ? readAll()[id] : null;
      if (!saved) return moved.current ? setPos((p) => (p ? clamp(p) : p)) : place();
      // zapamatované místo zakrývá okno příkazu → panel jen dočasně uhne, po jeho zavření se vrátí
      const o = area()?.getBoundingClientRect();
      const w = document.querySelector("[data-command-window]")?.getBoundingClientRect();
      const el = ref.current;
      const p = clamp(saved);
      const hit = o && el && w && w.width && o.left + p.x < w.right && o.left + p.x + el.offsetWidth > w.left && o.top + p.y < w.bottom && o.top + p.y + el.offsetHeight > w.top;
      if (hit) place();
      else setPos(p);
    };
    const a = area();
    if (!a) return;
    const ro = new ResizeObserver(fit);
    ro.observe(a);
    window.addEventListener(WINDOW_MOVED, fit);
    return () => {
      ro.disconnect();
      window.removeEventListener(WINDOW_MOVED, fit);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!dock]);

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button, input, select, a") || window.innerWidth < 640) return;
    const el = ref.current;
    const a = area()?.getBoundingClientRect();
    if (!el || !a) return;
    const r = el.getBoundingClientRect();
    const [dx, dy] = [e.clientX - r.left, e.clientY - r.top];
    let last: Pos | null = null;
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId || (!last && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 5)) return;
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
      moved.current = true;
      keep(id, last);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  useSheetInset(() => ref.current, !!dock);
  useRootFlag("data-cad-panel", !dock);
  const head = (
    <div
      className="cad-okno-hlava"
      data-panel-head
      onPointerDown={dock ? undefined : down}
      onDoubleClick={(e) => {
        if (dock || (e.target as HTMLElement).closest("button")) return;
        moved.current = false;
        keep(id, null);
        place();
      }}
    >
      <CadIcon name={icon} tone={tone} className="h-8 w-8 shrink-0" />
      <p className="cad-okno-titul">{title}</p>
      {extra}
      {onClose && <CloseBtn onClose={onClose} />}
    </div>
  );
  if (dock)
    return createPortal(
      <div data-float-docked className={cn("cad-okno-telo flex h-full flex-col border-l", className)} style={{ width }}>
        {head}
        <div className="cad-panel-obsah min-h-0 flex-1">{children}</div>
      </div>,
      dock,
    );
  return (
    <div
      ref={ref}
      data-okno-panel={id}
      className={cn("cad-panel cad-okno-telo absolute z-20", className)}
      style={{ "--win-w": `${width}px`, "--win-x": `${pos?.x ?? 12}px`, "--win-y": `${pos?.y ?? 12}px`, visibility: pos ? undefined : "hidden", zIndex: z } as React.CSSProperties}
    >
      {head}
      <div className="cad-panel-obsah">{children}</div>
    </div>
  );
}

/** Dialog přes celé okno. Esc a klik do pozadí zavřou; tažení začaté uvnitř a puštěné venku ne (Q-X2). */
export function WinDialog({ title, icon, tone = "tool", onClose, children, width = "max-w-lg", footer, capture }: { title: string; icon: CadIconName; tone?: Tone; onClose: () => void; children: React.ReactNode; width?: string; footer?: React.ReactNode; /** Esc zachytit dřív než aplikace */ capture?: boolean }) {
  // jeden stálý posluchač: s onClose v závislostech by se při překreslení během téže klávesy odregistroval dřív, než přijde na řadu
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (capture) e.stopPropagation();
      closeRef.current();
    };
    window.addEventListener("keydown", esc, capture);
    return () => window.removeEventListener("keydown", esc, capture);
  }, [capture]);
  const downOnBackdrop = useRef(false);
  return (
    <div
      className="cad-dialog-pozadi fixed inset-0 z-[70]"
      data-modal-backdrop
      onPointerDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const ok = downOnBackdrop.current && e.target === e.currentTarget;
        downOnBackdrop.current = false;
        if (ok) onClose();
      }}
    >
      <div role="dialog" aria-modal="true" aria-label={title} className={cn("cad-dialog cad-okno-telo", width)} onClick={(e) => e.stopPropagation()}>
        <div className="cad-okno-hlava">
          <CadIcon name={icon} tone={tone} className="h-9 w-9 shrink-0" />
          <p className="cad-okno-titul text-[16px]">{title}</p>
          <CloseBtn onClose={onClose} />
        </div>
        <div className="cad-dialog-obsah">{children}</div>
        {footer && <div className="cad-okno-pata flex-wrap justify-end">{footer}</div>}
      </div>
    </div>
  );
}
