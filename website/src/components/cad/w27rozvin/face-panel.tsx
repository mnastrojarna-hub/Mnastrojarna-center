"use client";
/**
 * Vlna 27 (RZ27-04) – panel „Rozvin plochy“: uživatel kliká na plochy modelu, rozvin se spočítá v jádře. Rovina, válec a kužel
 * jsou přesné; u ostatních je vidět barevná mapa, kde se plech musí natáhnout (červená) a stlačit (modrá).
 */
import { useEffect, useRef, useState } from "react";
import { cad } from "@/cad/client";
import { geometrySig } from "@/cad/engine/result-key";
import { tr } from "@/cad/i18n";
import type { CadDoc, Vec2 } from "@/cad/types";
import { cn } from "@/lib/cn";
import { curvePoints } from "@/cad/w27rozvin/geom";
import { facePrecision, type FacePart, type FaceUnroll } from "@/cad/w27rozvin/face-flat";
import { fmt } from "@/cad/w27rozvin/spec";
import { reportGuiError } from "../gui-error-report";
import { Num } from "../props";
import { Btn, FloatPanel } from "../ui";
import { BigWindow, Outputs } from "./shape-form";

const heat = (s: number, m: number) => {
  const k = Math.max(-1, Math.min(1, s / (m || 1)));
  const [r, g, b] = k > 0 ? [224, 57, 48] : [37, 99, 235];
  const a = Math.abs(k);
  return `rgb(${[r, g, b].map((v) => Math.round(240 + (v - 240) * a)).join(",")})`;
};
function FaceMap({ p, className }: { p: FacePart; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = cv.current!;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const el = cv.current;
    const c = el?.getContext("2d");
    if (!el || !c || !size.w) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    (el.width = size.w * dpr), (el.height = size.h * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, size.w, size.h);
    const loops = [p.cut, ...p.holes].map((x) => curvePoints(x, 0.05));
    const xs = loops[0].map((q) => q[0]);
    const ys = loops[0].map((q) => q[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const s = Math.min((size.w - 20) / (x1 - x0 || 1), (size.h - 20) / (y1 - y0 || 1));
    const X = (q: Vec2): Vec2 => [size.w / 2 + (q[0] - (x0 + x1) / 2) * s, size.h / 2 - (q[1] - (y0 + y1) / 2) * s];
    const path = (l: Vec2[]) => l.forEach((q, i) => ((i ? c.lineTo.bind(c) : c.moveTo.bind(c)) as (x: number, y: number) => void)(...X(q)));
    if (p.map && !p.developable) {
      const m = Math.max(p.stretch, p.compress);
      p.map.tri.forEach((t, i) => {
        c.beginPath();
        path(t.map((v) => p.map!.uv[v]));
        c.closePath();
        c.fillStyle = c.strokeStyle = heat(p.map!.strain[i], m);
        c.lineWidth = 0.6;
        c.fill();
        c.stroke();
      });
    }
    c.beginPath();
    for (const l of loops) (path(l), c.closePath());
    if (!p.map || p.developable) ((c.fillStyle = "#dbe6f0"), c.fill("evenodd"));
    c.strokeStyle = "#26303b";
    c.lineWidth = 1.4;
    c.stroke();
  }, [p, size]);
  return <canvas ref={cv} role="img" aria-label={tr("Rozvin plochy {0}", p.name)} className={cn("w-full rounded-lg border border-[#e3e8ee] bg-white", className)} />;
}
function FaceResult({ u, big }: { u: FaceUnroll; big?: boolean }) {
  return (
    <div className={big ? (u.parts.length > 1 ? "grid gap-3 lg:grid-cols-2" : "") : "space-y-2"}>
      {u.parts.map((p) => (
        <div key={p.name}>
          <FaceMap p={p} className={big ? (u.parts.length > 1 ? "h-[40vh]" : "h-[60vh]") : "h-36"} />
          <p className="mt-1 text-[12.5px] text-[#26303b]">
            {p.name}: <b>{fmt(p.w, 1)} × {fmt(p.h, 1)} mm</b>
            {p.holes.length ? `, ${tr("otvorů {0}", p.holes.length)}` : ""}
          </p>
          <p data-face-exact={p.exact ? "1" : p.developable ? "dev" : "0"} className={cn("mt-1 rounded px-2 py-1 text-[12px] font-medium", p.exact || p.developable ? "bg-[#e7f6ec] text-[#166534]" : "bg-amber-50 text-amber-900")}>{facePrecision(p)}.</p>
          {p.map && !p.developable && (
            <div className="mt-1 text-[11px] text-[#5b6776]">
              <div className="h-2 rounded" style={{ background: "linear-gradient(90deg, rgb(37,99,235), rgb(240,240,240), rgb(224,57,48))" }} />
              <div className="flex justify-between"><span>{tr("stlačit −{0} %", fmt(Math.max(p.stretch, p.compress) * 100, 1))}</span><span>{tr("natáhnout +{0} %", fmt(Math.max(p.stretch, p.compress) * 100, 1))}</span></div>
            </div>
          )}
          {p.info.map((s) => <p key={s} className="mt-1 text-[12px] text-[#26303b]">{s}</p>)}
        </div>
      ))}
    </div>
  );
}

export function FacePatternPanel({ doc, faces: picked, onSelect, onClose }: { doc: CadDoc; faces: number[]; onSelect: (f: number[]) => void; onClose: () => void }) {
  const [many, setMany] = useState(false);
  const [faces, setFaces] = useState<number[]>(picked);
  const [t, setT] = useState(0);
  const [k, setK] = useState(0.5);
  const [res, setRes] = useState<{ key: string; u?: FaceUnroll; err?: string } | null>(null);
  const [open, setOpen] = useState(false);
  const phone = typeof window !== "undefined" && window.innerWidth < 640;
  const sel = picked.join(",");
  useEffect(() => {
    // „přidávat další plochy“: klepnutí na novou plochu starší výběr nezruší (na telefonu není Ctrl)
    const all = many && picked.length ? [...new Set([...faces, ...picked])] : picked;
    if (all.join(",") !== faces.join(",")) setFaces(all);
    if (all.join(",") !== sel) onSelect(all);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel]);
  const key = `${geometrySig(doc)}|${faces.join(",")}|${t}|${k}`;
  useEffect(() => {
    if (!faces.length) return;
    let live = true;
    cad.unroll(doc, faces, { t, k }).then(
      (u) => live && setRes({ key, u }),
      (e: Error) => {
        if (!live) return;
        const text = e.message ?? "";
        if (!text.startsWith(tr("Rozvin plochy:"))) reportGuiError("model.unroll", e);
        setRes({ key, err: text.startsWith(tr("Rozvin plochy:")) ? text : tr("Rozvin se nepovedl. Zkuste vybrat méně ploch.") });
      },
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const fresh = res?.key === key ? res : null;
  const u = faces.length ? fresh?.u : undefined;
  const cmd = (w: string) => `rozvin plocha ${faces.map((f) => `F${f + 1}`).join(" ")}${t ? ` t=${t} k=${k}` : ""} ${w}`;
  return (
    <FloatPanel title={tr("Rozvin plochy")} icon="sheet-face" tone="tool" onClose={onClose} width={typeof window === "undefined" ? 320 : Math.min(320, window.innerWidth - 16)} initial={{ x: 8, y: phone ? Math.round(window.innerHeight * 0.34) : 12 }}>
      <div data-face-panel={!faces.length ? "empty" : fresh?.err ? "error" : u ? "done" : "busy"} data-face-list={faces.map((f) => f + 1).join(",")} className={cn("space-y-2 overflow-y-auto", phone ? "max-h-[36vh]" : "max-h-[68vh]")}>
        <p className="text-[12.5px] text-[#26303b]">{faces.length ? tr("Vybrané plochy: {0}", faces.map((f) => `F${f + 1}`).join(", ")) : tr("Klikněte v modelu na plochu, kterou chcete rozvinout.")}</p>
        <label className="flex min-h-9 items-center gap-2 text-[12.5px]">
          <input type="checkbox" data-face-many checked={many} onChange={(e) => setMany(e.target.checked)} className="accent-[#E03930]" />
          {tr("přidávat další plochy (navazující se rozvinou dohromady)")}
        </label>
        {faces.length > 0 && !fresh && <p role="status" className="text-[12px] text-[#5b6776]">{tr("Rozvíjím…")}</p>}
        {fresh?.err && <p role="alert" className="rounded bg-brand/10 px-2 py-1 text-[12px] text-brand-600">{fresh.err}</p>}
        {u && (
          <>
            <FaceResult u={u} />
            {u.warnings.map((w) => <p key={w} className="rounded bg-amber-50 px-2 py-1 text-[12px] text-amber-900">{w}</p>)}
            {u.notes.map((w) => <p key={w} className="text-[11.5px] text-[#5b6776]">{w}</p>)}
            <Btn primary className="w-full" onClick={() => setOpen(true)}><span data-face-open>{tr("Rozvin ve velkém a výstupy")}</span></Btn>
          </>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Num label={tr("Tloušťka plechu")} value={t} min={0} onChange={setT} />
          {t > 0 && <Num label={tr("K faktor")} value={k} min={0} suffix="" check={(v) => (v > 1 ? tr("Zadejte {0} až {1}", 0, 1) : null)} onChange={setK} />}
        </div>
        <p className="text-[11px] text-[#5b6776]">{tr("tloušťka {0} = rozvinout přímo plochu modelu", 0)}</p>
      </div>
      {open && u && (
        <BigWindow title={tr("Rozvin: {0}", `${doc.name} ${faces.map((f) => `F${f + 1}`).join(", ")}`)} onClose={() => setOpen(false)} footer={<Outputs command={cmd} />}>
          <FaceResult u={u} big />
          {[...u.warnings, ...u.notes].map((w) => <p key={w} className="mt-2 text-[12px] leading-relaxed text-[#26303b]">{w}</p>)}
        </BigWindow>
      )}
    </FloatPanel>
  );
}
