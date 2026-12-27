"use client";
/**
 * „Změřit výkon“ (vlna 26, kap. 5): tři čísla z počítače uživatele – otevření sestavy, otáčení, kontrola kolizí. Kontejner,
 * ve kterém se MNCAD zkouší, nemá grafickou kartu, proto se skutečná plynulost dá zjistit jen takhle. Odesílá se až po
 * kliknutí a jen čísla a velikost sestavy – žádný název, soubor ani tvar.
 */
import { useState } from "react";
import { cadLocale, tr } from "@/cad/i18n";
import { parseCadIssue, submitCadIssue } from "@/cad/issue-report";
import { perfEntries } from "@/cad/perf-log";
import { renderStats, resetRenderStats } from "@/cad/render-stats";
import { MNCAD_VERSION } from "@/cad/w25gui18/app-version";
import { isCancelled } from "@/cad/kernel-client";
import { reportGuiError } from "./gui-error-report";
import type { ViewportHandle } from "./viewport";

export type PerfHost = { view: () => ViewportHandle | null; run: (text: string) => Promise<unknown>; asm: () => { parts: number; instances: number } | null };
let host: PerfHost | null = null;
export const setPerfHost = (h: PerfHost | null) => void (host = h);

export type PerfSample = { openMs: number | null; fps: number; clashMs: number; parts: number; instances: number; triangles: number; draw?: { mode: string; renderer: string; w: number; h: number } };
/** text hlášení: čísla a druh vykreslování */
export const sampleText = (s: PerfSample): string =>
  `open_ms=${s.openMs ?? "?"} orbit_fps=${s.fps} clash_ms=${s.clashMs} parts=${s.parts} instances=${s.instances} triangles=${s.triangles} cores=${navigator.hardwareConcurrency || "?"} memory_gb=${(navigator as unknown as { deviceMemory?: number }).deviceMemory ?? "?"} pixel_ratio=${Math.round(devicePixelRatio * 100) / 100}${s.draw ? ` canvas=${s.draw.w}x${s.draw.h} draw=${s.draw.mode} renderer="${s.draw.renderer.slice(0, 160)}"` : ""}`;

/** otočí pohled o 360° během `ms` stejně jako tažení myší (dřív se měřil klidový obraz v plné kvalitě); snímky modelu za sekundu */
async function orbitFps(v: ViewportHandle, ms = 3000): Promise<number> {
  const from = v.viewState?.();
  if (!from || !v.setViewState || !v.dragOrbit) return 0;
  resetRenderStats();
  const t0 = performance.now();
  let last = 0;
  await new Promise<void>((done) => {
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      v.dragOrbit!((k - last) * 2 * Math.PI);
      last = k;
      if (k >= 1) return done();
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const fps = (renderStats().frames * 1000) / (performance.now() - t0);
  v.dragOrbit(null);
  v.setViewState(from);
  return Math.round(fps * 10) / 10;
}

export function PerfSampleSetting() {
  const [busy, setBusy] = useState("");
  const [res, setRes] = useState<PerfSample | null>(null);
  const [msg, setMsg] = useState("");
  const measure = async () => {
    setMsg("");
    setRes(null);
    const h = host;
    const asm = h?.asm();
    const v = h?.view();
    if (!h || !asm || !v) return setMsg(tr("Nejdřív otevřete sestavu (Soubor → Otevřít / importovat), pak měření spusťte znovu."));
    try {
      setBusy(tr("Měřím otáčení…"));
      const fps = await orbitFps(v);
      const triangles = renderStats().triangles;
      const draw = v.drawInfo?.();
      setBusy(tr("Měřím kontrolu kolizí…"));
      const t = performance.now();
      await h.run("kolize");
      const open = perfEntries().filter((e) => e.stage === "ui.asm.all").at(-1);
      setRes({ openMs: open ? Math.round(open.ms) : null, fps, clashMs: Math.round(performance.now() - t), ...asm, triangles, ...(draw ? { draw } : {}) });
    } catch (e) {
      if (!isCancelled(e)) reportGuiError("model.perf-measure", e);
      setMsg((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const send = async () => {
    if (!res) return;
    setBusy(tr("Odesílám…"));
    try {
      await submitCadIssue(
        parseCadIssue({
          p_request_id: crypto.randomUUID(),
          p_report: { kind: "friction", source: "browser", version: MNCAD_VERSION, operation: "perf.sample", code: "perf.sample", expected: "orbit_fps>=30", actual: sampleText(res) },
        }),
      );
      setMsg(tr("Výsledek odeslán. Děkujeme."));
    } catch (e) {
      reportGuiError("share.perf-send", e);
      setMsg(tr("Odeslání se nezdařilo – výsledek můžete zkopírovat."));
    } finally {
      setBusy("");
    }
  };
  const num = (n: number, d = 1) => n.toLocaleString(cadLocale(), { maximumFractionDigits: d });
  const btn = "rounded border border-[#cdd5de] px-3 py-1.5 text-[12.5px] font-medium hover:border-brand hover:text-brand disabled:opacity-50";
  return (
    <div className="border-t border-[#e3e8ee] pt-3" data-perf-sample>
      <strong className="text-[12.5px]">{tr("Výkon na tomto počítači")}</strong>
      <p className="text-[12px] leading-relaxed text-[#4a5664]">{tr("Změří otevřenou sestavu: jak dlouho se otevírala, jak plynule se otáčí a jak dlouho trvá kontrola kolizí.")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className={btn} data-perf-run disabled={!!busy} onClick={() => void measure()}>
          {busy || tr("Změřit výkon")}
        </button>
        {res && (
          <>
            <button type="button" className={btn} data-perf-copy onClick={() => void navigator.clipboard.writeText(sampleText(res)).then(() => setMsg(tr("Zkopírováno.")), () => setMsg(sampleText(res)))}>
              {tr("Kopírovat výsledek")}
            </button>
            <button type="button" className={btn} data-perf-send disabled={!!busy} onClick={() => void send()} title={tr("Odejdou jen tato čísla, velikost sestavy a název grafiky počítače – žádný název dílu, soubor ani tvar.")}>
              {tr("Odeslat výsledek")}
            </button>
          </>
        )}
      </div>
      {res && (
        <ul className="mt-2 text-[12.5px]" data-perf-result={sampleText(res)}>
          <li>{res.openMs === null ? tr("Otevření: neměřeno (sestava nebyla otevřena ze souboru)") : tr("Otevření dílů: {0} s", num(res.openMs / 1000))}</li>
          <li>{tr("Otáčení: {0} snímků za sekundu", num(res.fps))}</li>
          <li>{tr("Kontrola kolizí: {0} s", num(res.clashMs / 1000))}</li>
        </ul>
      )}
      {msg && <p className="mt-1.5 text-[12px]" role="status" data-perf-msg>{msg}</p>}
    </div>
  );
}
