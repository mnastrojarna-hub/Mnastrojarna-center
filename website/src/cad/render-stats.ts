/**
 * Výkon 3D okna: počet vykreslených snímků, čas JS na snímek a údaje rendereru (draw cally, trojúhelníky, čáry) posledního
 * snímku. Čte je benchmark otáčení velké sestavy (e2e/cad-perf-orbit.e2e.cjs) přes `window.__mncadRender` – bez vlivu na UI.
 */
export type RenderStats = {
  frames: number;
  totalMs: number;
  maxMs: number;
  calls: number;
  triangles: number;
  lines: number;
  /** objekty ve scéně sestavy (meshe + čáry) */
  objects: number;
  /** snímky kreslené v pohybu se sníženou kvalitou (pixel ratio) */
  lowFrames: number;
  pixelRatio: number;
  /** vlna 26 (A4): díly sestavy v posledním snímku – plnou sítí / hrubší / obálkou / mimo pohled a trojúhelníky dávek */
  drawn: { full: number; lod: number; box: number; hidden: number; triangles: number };
};

const st: RenderStats = { frames: 0, totalMs: 0, maxMs: 0, calls: 0, triangles: 0, lines: 0, objects: 0, lowFrames: 0, pixelRatio: 1, drawn: { full: 0, lod: 0, box: 0, hidden: 0, triangles: 0 } };

export function noteFrame(ms: number, info: { calls: number; triangles: number; lines: number }, objects: number, pixelRatio: number, low: boolean, drawn?: RenderStats["drawn"]) {
  if (drawn) st.drawn = drawn;
  st.frames++;
  st.totalMs += ms;
  if (ms > st.maxMs) st.maxMs = ms;
  st.calls = info.calls;
  st.triangles = info.triangles;
  st.lines = info.lines;
  st.objects = objects;
  st.pixelRatio = pixelRatio;
  if (low) st.lowFrames++;
}

export const renderStats = (): RenderStats => ({ ...st });
export function resetRenderStats() {
  st.frames = 0;
  st.totalMs = 0;
  st.maxMs = 0;
  st.lowFrames = 0;
}

if (typeof window !== "undefined") (window as unknown as { __mncadRender?: unknown }).__mncadRender = { stats: renderStats, reset: resetRenderStats };
