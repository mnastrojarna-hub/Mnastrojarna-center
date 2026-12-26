"use client";
/**
 * Okno příkazu (OK27-01): stojí vlevo hned vedle stromu historie. Za hlavičku (`data-sheet-grip`) jde odtáhnout kamkoliv nad
 * model, místo se pamatuje; dvojklik na hlavičku nebo puštění u stromu ho vrátí. Na telefonu je to spodní list (SheetAside).
 */
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { SheetAside } from "../bottom-sheet";

type Pos = { x: number; y: number };
const KEY = "mncad.w27.window";
/** blíž než tolik px u domácího místa se okno zase zařadí vedle stromu */
const HOME_PX = 28;

function load(): Pos | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "null") as Pos | null;
    return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null;
  } catch {
    return null;
  }
}
function save(p: Pos | null) {
  try {
    if (p) localStorage.setItem(KEY, JSON.stringify({ x: Math.round(p.x), y: Math.round(p.y) }));
    else localStorage.removeItem(KEY);
  } catch {
    /* bez úložiště se místo jen nezapamatuje */
  }
}

export function CommandWindow({ onClose, className, children, ...rest }: { onClose: () => void; className?: string; children: React.ReactNode } & Omit<React.HTMLAttributes<HTMLElement>, "children" | "className">) {
  const [pos, setPos] = useState<Pos | null>(null);
  const host = useRef<HTMLSpanElement>(null);
  const win = () => host.current?.nextElementSibling as HTMLElement | null;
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
        {...rest}
        data-command-window={pos ? "free" : "home"}
        style={pos ? ({ "--win-x": `${pos.x}px`, "--win-y": `${pos.y}px` } as React.CSSProperties) : undefined}
        onPointerDown={down}
        onDoubleClick={(e) => grip(e.target) && home()}
        className={cn("cad-okno", className)}
      >
        {children}
      </SheetAside>
    </>
  );
}
