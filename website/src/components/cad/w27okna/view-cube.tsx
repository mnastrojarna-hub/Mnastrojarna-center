"use client";
/**
 * Pohledová kostka (OK27-03): strany, hrany a rohy na jeden klik, v čelném pohledu šipky na sousední strany a pootočení obrazu
 * o 90°. Tažením za kostku se model otáčí (myš i prst). Polohu dostává z vykreslovací smyčky přes `sync` – bez překreslení Reactu.
 */
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import { SIDES, cellsOf, cross, dirKey, faceOn, labelTurns, neg, sidesIn, type CubeSide, type V3 } from "@/cad/w27okna/cube";

export type ViewCubeHandle = {
  /** osy kamery: matrixWorldInverse.elements */
  sync: (e: ArrayLike<number>) => void;
};
type Props = {
  hidden?: boolean;
  onGo: (dir: V3) => void;
  onHome: () => void;
  /** pootočení obrazu o 90° po směru / proti směru hodin */
  onRoll: (clockwise: boolean) => void;
  /** tažení za kostku [px] */
  onOrbit: (dx: number, dy: number) => void;
};

const H = 42; // polovina hrany kostky [px]
const NAME: Record<CubeSide, string> = { front: tr("Přední"), back: tr("Zadní"), right: tr("Pravý"), left: tr("Levý"), top: tr("Horní"), bottom: tr("Spodní") };
const nameOf = (d: V3) => sidesIn(d).map((s, i) => (i ? NAME[s].toLowerCase() : NAME[s])).join(" + ");

function faceMatrix(n: V3, u: V3) {
  const r = cross(u, n);
  const d = neg(u);
  return `matrix3d(${[...r, 0, ...d, 0, ...n, 0, n[0] * H, n[1] * H, n[2] * H, 1].join(",")})`;
}

const ARROWS = [
  { id: "up", cls: "left-1/2 top-0 -translate-x-1/2", rot: 0, of: (f: { right: V3; up: V3 }) => f.up },
  { id: "right", cls: "right-0 top-1/2 -translate-y-1/2", rot: 90, of: (f: { right: V3; up: V3 }) => f.right },
  { id: "down", cls: "bottom-0 left-1/2 -translate-x-1/2", rot: 180, of: (f: { right: V3; up: V3 }) => neg(f.up) },
  { id: "left", cls: "left-0 top-1/2 -translate-y-1/2", rot: 270, of: (f: { right: V3; up: V3 }) => neg(f.right) },
] as const;

export const ViewCube = forwardRef<ViewCubeHandle, Props>(function ViewCube({ hidden, onGo, onHome, onRoll, onOrbit }, ref) {
  const cube = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLSpanElement | null)[]>([]);
  const turns = useRef<number[]>(SIDES.map(() => 0));
  const faceKey = useRef("");
  const [face, setFace] = useState<ReturnType<typeof faceOn>>(null);
  const [hot, setHot] = useState("");
  const drag = useRef<{ x: number; y: number; on: boolean } | null>(null);
  const cells = useMemo(() => SIDES.map((s) => cellsOf(s.n, s.u)), []);

  useImperativeHandle(ref, () => ({
    sync: (e) => {
      const css = [e[0], -e[1], e[2], 0, e[4], -e[5], e[6], 0, e[8], -e[9], e[10], 0, 0, 0, 0, 1];
      if (cube.current) cube.current.style.transform = `translateZ(-60px) matrix3d(${css.map((v) => v.toFixed(6)).join(",")})`;
      SIDES.forEach((s, i) => {
        const t = labelTurns(e[0] * s.u[0] + e[4] * s.u[1] + e[8] * s.u[2], e[1] * s.u[0] + e[5] * s.u[1] + e[9] * s.u[2], turns.current[i]);
        if (t === turns.current[i]) return;
        turns.current[i] = t;
        const el = labels.current[i];
        if (el) el.style.transform = `rotate(${t * 90}deg)`;
      });
      const f = faceOn([e[0], e[4], e[8]], [e[1], e[5], e[9]], [e[2], e[6], e[10]]);
      const k = f ? `${dirKey(f.dir)}|${dirKey(f.up)}` : "";
      if (k !== faceKey.current) {
        faceKey.current = k;
        setFace(f);
      }
    },
  }));

  const small = "cad-cube-btn pointer-events-auto absolute grid place-items-center rounded-full";
  return (
    <div
      className={cn("pointer-events-none absolute right-2 top-2 z-10 h-[156px] w-[156px] touch-none select-none max-sm:h-[172px] max-sm:w-[172px]", hidden && "hidden")}
      data-viewcube={hidden ? "off" : "on"}
      data-cube-face={face?.side}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const d = { x: e.clientX, y: e.clientY, on: false };
        drag.current = d;
        const move = (m: PointerEvent) => {
          if (m.pointerId !== e.pointerId) return;
          const [dx, dy] = [m.clientX - d.x, m.clientY - d.y];
          if (!d.on && Math.hypot(dx, dy) < 5) return;
          d.on = true;
          [d.x, d.y] = [m.clientX, m.clientY];
          onOrbit(dx, dy);
        };
        const up = (m: PointerEvent) => {
          if (m.pointerId !== e.pointerId) return;
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          window.removeEventListener("pointercancel", up);
          setTimeout(() => drag.current === d && (drag.current = null), 0);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        window.addEventListener("pointercancel", up);
      }}
      onClickCapture={(e) => {
        if (drag.current?.on) e.stopPropagation(); // konec tažení není klik na stranu
      }}
    >
      <div className="absolute left-1/2 top-1/2 h-[84px] w-[84px] -translate-x-1/2 -translate-y-1/2" style={{ perspective: 600 }}>
        <div className="relative h-full w-full" style={{ transformStyle: "preserve-3d" }}>
          <div ref={cube} className="absolute inset-0" style={{ transformStyle: "preserve-3d" }}>
            {SIDES.map((s, i) => (
              <div key={s.v} data-cube-side={s.v} className="cad-cube-face pointer-events-auto absolute inset-0 grid cursor-pointer grid-cols-[27%_46%_27%] grid-rows-[27%_46%_27%] border [backface-visibility:hidden]" style={{ transform: faceMatrix(s.n, s.u) }} onPointerLeave={() => setHot("")}>
                {cells[i].map((d) => {
                  const k = dirKey(d);
                  const mid = d.filter(Boolean).length === 1;
                  return (
                    <button key={k} type="button" tabIndex={mid ? 0 : -1} data-tap="" data-cube-dir={k} aria-label={tr("Pohled: {0}", nameOf(d))} title={tr("Pohled: {0}", nameOf(d))} onPointerEnter={() => setHot(k)} onClick={() => onGo(d)} className={cn("cad-cube-cell", hot === k && "is-hot")} />
                  );
                })}
                <span className={cn("cad-cube-label pointer-events-none absolute inset-0 grid place-items-center text-[14px] font-semibold leading-none", hot === dirKey(s.n) && "is-hot")}>
                  <span ref={(el) => void (labels.current[i] = el)}>{NAME[s.v]}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <button type="button" data-tap="" data-cube-home onClick={onHome} title={tr("Izometrie (domů)")} aria-label={tr("Izometrie (domů)")} className={cn(small, "left-0 top-0 h-8 w-8 max-sm:h-11 max-sm:w-11")}>
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 11l9-7 9 7M5 9v11h14V9" />
        </svg>
      </button>
      {face && (
        <>
          {ARROWS.map((a) => {
            const to = a.of(face);
            return (
              <button key={a.id} type="button" data-tap="" data-cube-arrow={a.id} title={tr("Pohled: {0}", nameOf(to))} aria-label={tr("Pohled: {0}", nameOf(to))} onClick={() => onGo(to)} className={cn(small, "h-8 w-8 max-sm:h-11 max-sm:w-11", a.cls)}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" style={{ transform: `rotate(${a.rot}deg)` }} fill="currentColor">
                  <path d="M12 6l8 11H4z" />
                </svg>
              </button>
            );
          })}
          {[false, true].map((cw) => (
            <button key={String(cw)} type="button" data-tap="" data-cube-roll={cw ? "cw" : "ccw"} title={cw ? tr("Pootočit obraz o 90° doprava") : tr("Pootočit obraz o 90° doleva")} aria-label={cw ? tr("Pootočit obraz o 90° doprava") : tr("Pootočit obraz o 90° doleva")} onClick={() => onRoll(cw)} className={cn(small, "h-8 w-8 max-sm:h-11 max-sm:w-11", cw ? "right-0 top-0" : "bottom-0 right-0")}>
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" style={cw ? undefined : { transform: "scaleX(-1)" }} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 17a8 8 0 1 1 13.5-8.5M19 3.5v5.4h-5.4" />
              </svg>
            </button>
          ))}
        </>
      )}
    </div>
  );
});
