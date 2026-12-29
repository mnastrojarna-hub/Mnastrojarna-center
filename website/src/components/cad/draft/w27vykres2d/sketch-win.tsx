"use client";
/** Okno Použít jako skicu (DD27-10): který pohled, co s ním (vysunout, rotovat, jen skica), kam a náhled uzavřených obrysů. */
import { useEffect, useMemo, useRef, useState } from "react";
import { tr } from "@/cad/i18n";
import { issueText } from "@/cad/profile-check";
import type { SketchEntity, Vec2 } from "@/cad/types";
import type { DraftModel } from "@/cad/draft/model";
import { shopNumber } from "@/cad/draft/w27vykres2d/measure";
import { shopParse } from "@/cad/draft/w27vykres2d/rescale";
import { draftToSketch } from "@/cad/draft/w27vykres2d/to-sketch";
import { turnProfile } from "@/cad/draft/w27vykres2d/turn-profile";
import { circle3 } from "@/cad/draft/geom";
import { cn } from "@/lib/cn";
import { Choices, Win2D, WIN_LABEL, WIN_OK, WIN_WARN } from "./win2d";

type Then = "extrude" | "revolve" | "sketch";
const INPUT = "h-11 w-full rounded-lg border border-[#8a8788] bg-white px-2.5 text-[16px] font-bold tabular-nums outline-none focus:border-[#c92e26]";

export function SketchWin({ model, sel, parts, onRun, onClose }: { model: DraftModel; sel: string[]; /** názvy otevřených dílů */ parts: string[]; onRun: (line: string) => Promise<{ ok: boolean; text: string }>; onClose: () => void }) {
  const [view, setView] = useState<string>(sel.length ? "sel" : "0");
  const [then, setThen] = useState<Then>("extrude");
  const [d, setD] = useState("10");
  const [axis, setAxis] = useState<"x" | "y">("x");
  const [into, setInto] = useState("");
  const [cut, setCut] = useState(false);
  const [plane, setPlane] = useState<"XY" | "XZ" | "YZ">("XY");
  const [gap, setGap] = useState("0.05");
  const [origin, setOrigin] = useState<"corner" | "center" | "keep">("corner");
  const [hidden, setHidden] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const s = useMemo(() => draftToSketch(model, { ...(view === "sel" ? { ids: sel } : { view: view === "all" ? -1 : Number(view) }), gap: Number(gap), hidden, origin: then === "revolve" ? "center" : origin }), [model, view, sel, gap, hidden, origin, then]);
  const turned = useMemo(() => (then === "revolve" ? turnProfile(s.entities, axis, 0) : null), [s, then, axis]);
  const cv = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const loops = s.profile.loops.length;
  useEffect(() => {
    const c = cv.current;
    const el = box.current;
    if (!c || !el) return;
    const draw = () => paint(c, el.clientWidth, el.clientHeight, s.entities, new Set(s.profile.loops.flatMap((l) => l.ids)), s.profile.issues.flatMap((i) => ("at" in i ? [i.at] : "pa" in i ? [i.pa] : [])), turned, then === "revolve" ? axis : null);
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    return () => ro.disconnect();
  }, [s, turned, then, axis]);
  const dist = shopParse(d);
  const bad = then === "extrude" ? (!(dist > 0) ? tr("Napište tloušťku, například 12") : !loops ? tr("Obrys není uzavřený") : "") : then === "revolve" ? (turned?.length ? "" : tr("Nad osou není žádný obrys")) : s.entities.length ? "" : tr("Není z čeho udělat skicu");
  const go = async () => {
    setBusy(true);
    setErr("");
    const a = ["použít-jako-skicu", view === "sel" ? `vybrané` : view === "all" ? "vše" : `pohled ${Number(view) + 1}`, `mezera ${gap}`, then === "revolve" ? "" : { corner: "roh", center: "střed", keep: "původní" }[origin], hidden ? "neviditelné" : "", `rovina ${plane}`];
    if (then === "extrude") a.push(`vysunout ${dist}`, into && cut ? "odebrat" : "");
    if (then === "revolve") a.push(`rotovat ${axis}`);
    if (into) a.push(`do "${into.replace(/["„“”]/g, "")}"`);
    const r = await onRun(a.filter(Boolean).join(" "));
    setBusy(false);
    if (!r.ok) setErr(r.text);
  };
  return (
    <Win2D
      id="sketch"
      wide
      title={tr("Použít výkres jako skicu do 3D")}
      icon="draft3d"
      onClose={onClose}
      footer={
        <>
          <span className="min-w-0 flex-1 basis-full text-[13px] sm:basis-0" data-sketch-info>
            <b>{s.size ? `${shopNumber(s.size[0], 2)} × ${shopNumber(s.size[1], 2)} mm` : "–"}</b>
            <span className="text-[#5a5859]"> · {tr("uzavřených obrysů {0}", loops)}</span>
          </span>
          <button type="button" className={cn(WIN_OK, "sm:max-w-[260px]")} disabled={busy || !!bad} title={bad || undefined} onClick={() => void go()} data-sketch-ok>
            {then === "extrude" ? tr("Vysunout do 3D") : then === "revolve" ? tr("Rotovat do 3D") : tr("Vložit skicu")}
          </button>
          {err && <p className="basis-full rounded-lg bg-[#fef2f2] px-2.5 py-1.5 text-[13px] text-[#b91c1c]">{err}</p>}
        </>
      }
    >
      <div className="flex min-h-0 flex-col gap-3 sm:h-full sm:flex-row">
        <div ref={box} className="relative min-h-[220px] flex-1 overflow-hidden rounded-lg border border-[#e0dcdd] bg-[#fafafa] max-sm:h-[34vh] max-sm:flex-none" data-sketch-preview>
          <canvas ref={cv} className="absolute inset-0" />
        </div>
        <div className="shrink-0 sm:w-[290px] sm:overflow-auto sm:pr-1">
          <span className={WIN_LABEL}>{tr("Co z výkresu")}</span>
          <Choices
            attr="view"
            value={view}
            onPick={setView}
            items={[
              ...(sel.length ? [{ id: "sel", label: tr("Jen vybrané"), sub: String(sel.length) }] : []),
              ...(view === "sel" ? draftToSketch(model, {}).views : s.views).slice(0, 5).map((v, i) => ({ id: String(i), label: tr("Pohled {0}", i + 1), sub: `${shopNumber((v.box.x1 - v.box.x0) * s.k, 1)} × ${shopNumber((v.box.y1 - v.box.y0) * s.k, 1)}` })),
              { id: "all", label: tr("Všechno") },
            ]}
          />
          <span className={WIN_LABEL}>{tr("Co z toho udělat")}</span>
          <Choices attr="then" value={then} onPick={setThen} items={[{ id: "extrude", label: tr("Vysunout") }, { id: "revolve", label: tr("Rotovat"), sub: tr("hřídel") }, { id: "sketch", label: tr("Jen skicu") }]} />
          {then === "extrude" && (
            <label className="mt-2 block">
              <span className="text-[13px] font-semibold">{tr("Tloušťka v mm")}</span>
              <input data-sketch-d value={d} inputMode="text" onChange={(e) => setD(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !bad && void go()} className={cn(INPUT, "mt-1")} />
            </label>
          )}
          {then === "revolve" && (
            <div className="mt-2">
              <Choices attr="axis" value={axis} onPick={setAxis} items={[{ id: "x", label: tr("Osa vodorovně") }, { id: "y", label: tr("Osa svisle") }]} />
              <p className="mt-1 text-[12.5px] leading-snug text-[#5a5859]">{tr("Vezme se vnější obrys nad osou uprostřed pohledu. Vnitřní díry doplňte v dílu.")}</p>
            </div>
          )}
          {parts.length > 0 && (
            <>
              <label className={WIN_LABEL} htmlFor="sketch-into">
                {tr("Kam")}
              </label>
              <select id="sketch-into" data-sketch-into value={into} onChange={(e) => setInto(e.target.value)} className="h-11 w-full rounded-lg border border-[#8a8788] bg-white px-2 text-[14px]">
                <option value="">{tr("Nový díl")}</option>
                {parts.map((p) => (
                  <option key={p} value={p}>
                    {tr("Do otevřeného dílu {0}", p)}
                  </option>
                ))}
              </select>
              {into && then === "extrude" && (
                <div className="mt-1.5">
                  <Choices attr="cut" value={cut ? "cut" : "add"} onPick={(v) => setCut(v === "cut")} items={[{ id: "add", label: tr("Přidat materiál") }, { id: "cut", label: tr("Odebrat") }]} />
                </div>
              )}
            </>
          )}
          <span className={WIN_LABEL}>{tr("Rovina skici")}</span>
          <Choices small attr="plane" value={plane} onPick={setPlane} items={[{ id: "XY", label: "XY", sub: tr("shora") }, { id: "XZ", label: "XZ", sub: tr("zepředu") }, { id: "YZ", label: "YZ", sub: tr("z boku") }]} />
          {then !== "revolve" && (
            <>
              <span className={WIN_LABEL}>{tr("Počátek")}</span>
              <Choices small attr="origin" value={origin} onPick={setOrigin} items={[{ id: "corner", label: tr("Levý dolní roh") }, { id: "center", label: tr("Střed") }, { id: "keep", label: tr("Jako výkres") }]} />
            </>
          )}
          <span className={WIN_LABEL}>{tr("Spojit volné konce do")}</span>
          <Choices small attr="gap" value={gap} onPick={setGap} items={["0.05", "0.2", "0.5", "1"].map((g) => ({ id: g, label: g.replace(".", ","), sub: "mm" }))} />
          <label className="mt-2 flex min-h-[44px] items-center gap-2.5 text-[13px]">
            <input type="checkbox" className="h-5 w-5" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            {tr("Vzít i čárkované hrany")}
          </label>
          {s.profile.issues.length > 0 && then !== "revolve" && (
            <div className={WIN_WARN} data-sketch-issues>
              {s.profile.issues.slice(0, 3).map((i, n) => (
                <p key={n}>{issueText(i)}</p>
              ))}
            </div>
          )}
          <p className="mt-2 text-[12.5px] leading-snug text-[#5a5859]" data-sketch-left>
            {tr("Vynecháno: rámeček a razítko {0}, kóty {1}, texty {2}, osy {3}, čárkované hrany {4}.", s.left.frame, s.left.dims, s.left.texts, s.left.axes, s.left.hidden)}
          </p>
        </div>
      </div>
    </Win2D>
  );
}

/** náhled: uzavřené obrysy černě, neuzavřené červeně, problémy kroužkem, obrys pro rotaci modře */
function paint(c: HTMLCanvasElement, w: number, h: number, list: SketchEntity[], closed: Set<string>, bad: Vec2[], turned: SketchEntity[] | null, axis: "x" | "y" | null) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  c.width = w * dpr;
  c.height = h * dpr;
  c.style.width = `${w}px`;
  c.style.height = `${h}px`;
  const g = c.getContext("2d");
  if (!g || w < 30) return;
  const pts = list.flatMap(samples);
  if (!pts.length) return;
  const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
  const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  const k = Math.min((w - 40) / Math.max(1e-9, x1 - x0), (h - 40) / Math.max(1e-9, y1 - y0));
  const f = (p: Vec2): Vec2 => [w / 2 + (p[0] - (x0 + x1) / 2) * k, h / 2 - (p[1] - (y0 + y1) / 2) * k];
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.lineCap = "round";
  const path = (e: SketchEntity) => {
    g.beginPath();
    samples(e).forEach((p, i) => (i ? g.lineTo(...f(p)) : g.moveTo(...f(p))));
    g.stroke();
  };
  for (const e of list) {
    g.strokeStyle = turned ? "#b9b4b5" : closed.has(e.id) ? "#272425" : "#d9372e";
    g.lineWidth = closed.has(e.id) || turned ? 1.6 : 2.2;
    path(e);
  }
  if (turned) {
    g.strokeStyle = "#1d5fa8";
    g.lineWidth = 2.6;
    turned.forEach(path);
    g.strokeStyle = "#c92e26";
    g.lineWidth = 1.2;
    g.setLineDash([12, 4, 2, 4]);
    g.beginPath();
    const [a, b]: [Vec2, Vec2] = axis === "y" ? [[0, y0], [0, y1]] : [[x0, 0], [x1, 0]];
    g.moveTo(...f(a));
    g.lineTo(...f(b));
    g.stroke();
    g.setLineDash([]);
  } else
    for (const p of bad.slice(0, 20)) {
      const [x, y] = f(p);
      g.strokeStyle = "#d9372e";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 8, 0, Math.PI * 2);
      g.stroke();
    }
}
function samples(e: SketchEntity): Vec2[] {
  if (e.type === "line") return [e.a, e.b];
  if (e.type === "circle") return Array.from({ length: 65 }, (_, i) => [e.cx + e.r * Math.cos((i * Math.PI) / 32), e.cy + e.r * Math.sin((i * Math.PI) / 32)]);
  if (e.type === "ellipse") {
    const [ca, sa] = [Math.cos((e.angle * Math.PI) / 180), Math.sin((e.angle * Math.PI) / 180)];
    return Array.from({ length: 65 }, (_, i) => {
      const [x, y] = [e.rx * Math.cos((i * Math.PI) / 32), e.ry * Math.sin((i * Math.PI) / 32)];
      return [e.cx + x * ca - y * sa, e.cy + x * sa + y * ca];
    });
  }
  if (e.type === "arc") {
    const g = circle3(e.a, e.b, e.c);
    if (!g) return [e.a, e.c];
    const an = (p: Vec2) => Math.atan2(p[1] - g.c[1], p[0] - g.c[0]);
    const T = Math.PI * 2;
    const m = (v: number) => ((v % T) + T) % T;
    const [a, b, c] = [an(e.a), an(e.b), an(e.c)];
    const sw = m(b - a) <= m(c - a) ? m(c - a) : m(c - a) - T;
    return Array.from({ length: 33 }, (_, i) => [g.c[0] + g.r * Math.cos(a + (sw * i) / 32), g.c[1] + g.r * Math.sin(a + (sw * i) / 32)]);
  }
  if (e.type === "polyline" || e.type === "spline") return e.closed ? [...e.points, e.points[0]] : e.points;
  return [];
}
