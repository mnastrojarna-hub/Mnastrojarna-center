/**
 * Tempo animace podle grafiky, ne podle procesoru: `render()` se vrátí hned a snímek se kreslí až potom. Bez grafické karty se
 * pak nedokreslené snímky hromadí a stránka přestane odpovídat. Další snímek proto smí vzniknout až po dokreslení předchozího.
 */
/** zavolá `done(ms)`, až grafika dokreslí vše dosud zadané; vrací zrušení */
export function afterGpu(gl: WebGLRenderingContext | WebGL2RenderingContext, done: (ms: number) => void): () => void {
  const t0 = performance.now();
  const g = gl as WebGL2RenderingContext;
  const fence = typeof g.fenceSync === "function" ? g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
  gl.flush();
  let timer = 0;
  const look = () => {
    if (fence && !gl.isContextLost() && g.clientWaitSync(fence, 0, 0) === g.TIMEOUT_EXPIRED) {
      timer = window.setTimeout(look, 8);
      return;
    }
    timer = 0;
    if (fence) g.deleteSync(fence);
    done(performance.now() - t0);
  };
  timer = window.setTimeout(look, 0);
  return () => {
    if (!timer) return;
    window.clearTimeout(timer);
    if (fence) g.deleteSync(fence);
  };
}
