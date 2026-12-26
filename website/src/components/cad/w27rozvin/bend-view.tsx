"use client";
/**
 * Vlna 27 (RZ27-07) – náhled „stočit / rozvinout“: plech na plátně 2D (malířův algoritmus, bez WebGL), tažením se otáčí.
 * Zelená čára = šev, čárkované čáry = čáry stáčení a ohybu se stejnými čísly jako na rozvinu.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { tr } from "@/cad/i18n";
import type { Vec2, Vec3 } from "@/cad/types";
import type { Development } from "@/cad/w27rozvin/develop";
import { poseScene, sceneOf } from "@/cad/w27rozvin/preview";

const mix = (a: number[], k: number) => `rgb(${a.map((v) => Math.round(Math.min(255, v * k))).join(",")})`;
const OUT = [[158, 184, 208], [186, 200, 172], [214, 190, 158], [186, 178, 210], [160, 204, 200]];
const IN = [196, 188, 180];

export function BendView({ dv, only, big, className }: { dv: Development; only?: number; big?: boolean; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [f, setF] = useState(1);
  const [cam, setCam] = useState({ yaw: -0.65, pitch: 0.42 });
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [run, setRun] = useState<0 | 1 | -1>(0);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const scene = useMemo(() => sceneOf(dv), [dv]);
  const quads = useMemo(() => poseScene(scene, f, only), [scene, f, only]);

  useEffect(() => {
    const el = cv.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!run) return;
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const d = (Math.min(60, t - last) / 1800) * run;
      last = t;
      setF((v) => {
        const n = Math.min(1, Math.max(0, v + d));
        if (n === 0 || n === 1) setRun(0);
        return n;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run]);

  useEffect(() => {
    const el = cv.current;
    const c = el?.getContext("2d");
    if (!el || !c || !size.w || !size.h) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = Math.round(size.w * dpr);
    el.height = Math.round(size.h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, size.w, size.h);
    const [cy, sy, cp, sp] = [Math.cos(cam.yaw), Math.sin(cam.yaw), Math.cos(cam.pitch), Math.sin(cam.pitch)];
    // [vpravo, nahoru, k pozorovateli]
    const V = (p: Vec3): Vec3 => {
      const x = p[0] * cy - p[1] * sy;
      const y = p[0] * sy + p[1] * cy;
      return [x, p[2] * cp + y * sp, -y * cp + p[2] * sp];
    };
    const items = quads.map((q) => {
      const p = q.p.map(V);
      const n = V(q.n);
      return { q, p, n, z: (p[0][2] + p[1][2] + p[2][2] + p[3][2]) / 4 };
    });
    const [lo, hi] = [[Infinity, Infinity], [-Infinity, -Infinity]];
    for (const i of items) for (const p of i.p) for (const k of [0, 1]) (lo[k] = Math.min(lo[k], p[k])), (hi[k] = Math.max(hi[k], p[k]));
    const s = Math.min((size.w - 24) / (hi[0] - lo[0] || 1), (size.h - 24) / (hi[1] - lo[1] || 1));
    const X = (p: Vec3): Vec2 => [size.w / 2 + (p[0] - (lo[0] + hi[0]) / 2) * s, size.h / 2 - (p[1] - (lo[1] + hi[1]) / 2) * s];
    const path = (ps: Vec2[]) => ps.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    items.sort((a, b) => a.z - b.z);
    const label = big && f > 0.02;
    c.lineJoin = c.lineCap = "round";
    const marks: { t: string; at: Vec2; v: Vec3; i: number }[] = [];
    items.forEach(({ q, p, n }, ii) => {
      const front = n[2] > 0;
      const N: Vec3 = front ? n : [-n[0], -n[1], -n[2]];
      const light = 0.62 + 0.42 * Math.max(0, N[0] * -0.35 + N[1] * 0.45 + N[2] * 0.82);
      const fill = mix(front ? OUT[(q.part + (scene.sheets[q.part]?.inst.length > 1 ? q.copy % 2 : 0)) % OUT.length] : IN, light);
      const P = p.map(X);
      const holes = q.holes.map((h) => h.map((x) => X(V(x))));
      c.save();
      if (holes.length) {
        c.beginPath();
        path(P);
        c.closePath();
        c.clip();
      }
      c.beginPath();
      path(P);
      c.closePath();
      for (const h of holes) (path(h), c.closePath());
      c.fillStyle = fill;
      c.fill("evenodd");
      if (!holes.length) ((c.strokeStyle = fill), (c.lineWidth = 0.7), c.stroke());
      for (const h of holes) {
        c.beginPath();
        path(h);
        c.closePath();
        c.strokeStyle = "#26303b";
        c.lineWidth = 2;
        c.stroke();
      }
      c.restore();
      for (const l of q.lines) {
        const [a, b] = [X(V(l.a)), X(V(l.b))];
        c.beginPath();
        c.setLineDash([4, 3]);
        path([a, b]);
        c.strokeStyle = front ? "rgba(30,64,120,.75)" : "rgba(60,60,60,.4)";
        c.lineWidth = 0.9;
        c.stroke();
        c.setLineDash([]);
        if (label && front && Math.hypot(a[0] - b[0], a[1] - b[1]) > 24) {
          const u = l.far ? 0.88 : 0.12;
          marks.push({ t: String(l.n), at: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], v: V([0, 1, 2].map((k) => l.a[k] * (1 - u) + l.b[k] * u) as Vec3), i: ii });
        }
      }
      for (const e of q.edges) {
        c.beginPath();
        path([X(V(e.a)), X(V(e.b))]);
        c.strokeStyle = e.seam ? "#15803d" : "#26303b";
        c.lineWidth = e.seam ? 2 : 1.2;
        c.stroke();
      }
    });
    // čísla až nakonec, aby je sousední plocha neuřízla; číslo za jinou plochou a číslo přes číslo se vynechá
    const eps = 0.02 * Math.max(hi[0] - lo[0], hi[1] - lo[1]);
    const done: Vec2[] = [];
    const inside = (q: Vec2, P: Vec2[]) => {
      let r = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > q[1] !== P[j][1] > q[1] && q[0] < ((P[j][0] - P[i][0]) * (q[1] - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) r = !r;
      return r;
    };
    c.font = "600 11px Roboto, Arial, sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    // hloubka plochy přesně pod číslem (rovina plošky), ne její průměr – u dlouhých plošek se liší i o desítky mm
    const depth = (o: (typeof items)[number], v: Vec3) => (Math.abs(o.n[2]) < 0.02 ? o.z : o.p[0][2] - (o.n[0] * (v[0] - o.p[0][0]) + o.n[1] * (v[1] - o.p[0][1])) / o.n[2]);
    for (const k of [...marks].reverse()) {
      if (done.some((d) => Math.hypot(d[0] - k.at[0], d[1] - k.at[1]) < 14) || items.some((o, i) => i !== k.i && inside(k.at, o.p.map(X)) && depth(o, k.v) > k.v[2] + eps)) continue;
      done.push(k.at);
      c.lineWidth = 3;
      c.strokeStyle = "rgba(255,255,255,.85)";
      c.strokeText(k.t, k.at[0], k.at[1]);
      c.fillStyle = "#1e4078";
      c.fillText(k.t, k.at[0], k.at[1]);
    }
  }, [quads, cam, size, scene, big, f]);

  return (
    <div className={cn("flex flex-col", className)} data-bend-view data-bend-f={f.toFixed(3)} data-bend-yaw={cam.yaw.toFixed(2)}>
      <canvas
        ref={cv}
        role="img"
        aria-label={tr("Náhled tvaru z plechu, tažením se otáčí")}
        className={cn("min-h-0 w-full flex-1 cursor-grab rounded-lg border border-[#e3e8ee] bg-[#f8fafc]", big ? "touch-none" : "touch-pan-y")}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
          drag.current = { x: e.clientX, y: e.clientY };
          setCam((v) => ({ yaw: v.yaw + dx * 0.01, pitch: Math.min(1.55, Math.max(-1.55, v.pitch + dy * 0.01)) }));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      />
      <div className="mt-1.5 flex items-center gap-2 text-[12px]">
        <button type="button" data-bend-play onClick={() => setRun(run ? 0 : f > 0.5 ? -1 : 1)} className="min-h-9 shrink-0 rounded border border-[#cfd6de] bg-white px-2.5 font-medium hover:bg-[#f3f6f9]">
          {run ? tr("Zastavit") : f > 0.5 ? tr("Rozvinout") : tr("Stočit")}
        </button>
        <label className="flex min-w-0 flex-1 items-center gap-2">
          <span className="shrink-0 text-[11px] text-[#5b6776]">{tr("rovný")}</span>
          <input data-bend-slider type="range" min={0} max={1} step={0.005} value={f} aria-label={tr("Stočit / rozvinout plech")} onChange={(e) => (setRun(0), setF(Number(e.target.value)))} className="h-9 min-w-0 flex-1 accent-[#E03930]" />
          <span className="shrink-0 text-[11px] text-[#5b6776]">{tr("hotový")}</span>
        </label>
      </div>
    </div>
  );
}
