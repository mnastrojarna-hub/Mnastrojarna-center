/**
 * Kreslení velké sestavy bez čekání stránky (vlna 27). Bez grafické karty (SwiftShader, llvmpipe, vzdálená plocha) kreslí procesor
 * a prohlížeč při převzetí obrazu z plátna čeká, až je hotový – okno mezitím nereaguje (při otevření 450 dílů 90 % nejdelší úlohy,
 * 100–340 ms podle vytížení). Tady se proto kreslí stranou do paměti karty ve stejném rozlišení a se stejným vyhlazením,
 * o dokončení řekne `fenceSync` a hotový obrázek se do plátna jen překopíruje. Do té doby je vidět předchozí obraz.
 *
 * Three.js o tom neví: kreslí „na plátno“ (framebuffer null), jen je místo něj připojený náš. Programy i barvy jsou proto totožné.
 * S grafickou kartou a při otáčení se nepoužívá.
 */
import * as THREE from "three";

/** od kolika dílů na obrazovce se vyplatí */
export const ASYNC_PARTS = 60;

export class AsyncPaint {
  private ms: WebGLFramebuffer | null = null;
  private out: WebGLFramebuffer | null = null;
  private bufs: WebGLRenderbuffer[] = [];
  private tex: WebGLTexture | null = null;
  private w = 0;
  private h = 0;
  private active = false;
  private sync: WebGLSync | null = null;
  private startedAt = 0;
  /** doba posledního kreslení [ms] */
  took = 0;
  /** kolik obrazů prošlo touto cestou */
  frames = 0;
  private bind: WebGL2RenderingContext["bindFramebuffer"];
  private quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private map = new THREE.ExternalTexture(null);
  private cam = new THREE.Camera();
  private scene = new THREE.Scene();

  static create(renderer: THREE.WebGLRenderer, software: boolean): AsyncPaint | null {
    const gl = renderer.getContext();
    return software && typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext ? new AsyncPaint(renderer, gl) : null;
  }

  private constructor(private renderer: THREE.WebGLRenderer, private gl: WebGL2RenderingContext) {
    this.bind = gl.bindFramebuffer.bind(gl);
    // three se po vedlejším cíli (průhlednost, prostředí) vrací „na plátno“ – během kreslení stranou to znamená k nám
    gl.bindFramebuffer = (target, fb) => this.bind(target, fb === null && this.active ? this.ms : fb);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { map: { value: this.map } },
        vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
        fragmentShader: "uniform sampler2D map; void main() { gl_FragColor = texelFetch(map, ivec2(gl_FragCoord.xy), 0); }",
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
        toneMapped: false,
      }),
    );
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  get pending(): boolean {
    return !!this.sync;
  }

  /** další kreslení půjde stranou; false = nejde to, kreslit rovnou */
  begin(): boolean {
    this.cancel();
    const gl = this.gl;
    if (gl.isContextLost() || !this.fit(gl.drawingBufferWidth, gl.drawingBufferHeight)) return false;
    this.startedAt = performance.now();
    this.active = true;
    this.bind(gl.FRAMEBUFFER, this.ms);
    return true;
  }

  end() {
    const gl = this.gl;
    this.active = false;
    this.bind(gl.READ_FRAMEBUFFER, this.ms);
    this.bind(gl.DRAW_FRAMEBUFFER, this.out);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    this.bind(gl.FRAMEBUFFER, null);
    this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  }

  /** je obraz hotový? Jen se zeptá, nečeká. */
  ready(): boolean {
    return !!this.sync && this.gl.getSyncParameter(this.sync, this.gl.SYNC_STATUS) === this.gl.SIGNALED;
  }

  /** hotový obraz do plátna */
  present() {
    this.took = performance.now() - this.startedAt;
    this.cancel();
    this.frames++;
    this.renderer.render(this.scene, this.cam);
  }

  /** rozdělaný obraz zahodit */
  cancel() {
    if (this.sync) this.gl.deleteSync(this.sync);
    this.sync = null;
  }

  private fit(w: number, h: number): boolean {
    if (this.ms && w === this.w && h === this.h) return true;
    this.free();
    if (!w || !h) return false;
    const gl = this.gl;
    const samples = gl.getParameter(gl.SAMPLES) as number; // plátno je teď připojené – stejné vyhlazení
    const buf = (format: number, at: number) => {
      const b = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, b);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b);
      this.bufs.push(b);
    };
    this.ms = gl.createFramebuffer();
    this.bind(gl.FRAMEBUFFER, this.ms);
    buf(gl.RGBA8, gl.COLOR_ATTACHMENT0);
    buf(gl.DEPTH24_STENCIL8, gl.DEPTH_STENCIL_ATTACHMENT);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    let ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    // three si pamatuje připojenou texturu – vrátit ji
    const old = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null;
    this.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D, old);
    this.out = gl.createFramebuffer();
    this.bind(gl.FRAMEBUFFER, this.out);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    ok = ok && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    this.bind(gl.FRAMEBUFFER, null);
    this.map.sourceTexture = this.tex;
    this.w = w;
    this.h = h;
    if (!ok) this.free();
    return ok;
  }

  private free() {
    const gl = this.gl;
    this.cancel();
    for (const b of this.bufs) gl.deleteRenderbuffer(b);
    this.bufs = [];
    if (this.ms) gl.deleteFramebuffer(this.ms);
    if (this.out) gl.deleteFramebuffer(this.out);
    if (this.tex) gl.deleteTexture(this.tex);
    this.ms = this.out = this.tex = null;
  }

  dispose() {
    this.free();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
    this.gl.bindFramebuffer = this.bind;
  }
}
