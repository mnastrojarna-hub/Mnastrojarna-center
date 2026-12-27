/**
 * Dojezd pohledu po puštění myši počítaný na čas (vlna 27). OrbitControls tlumí po snímcích: při 60 snímcích za sekundu dojel
 * pohled za necelou sekundu, bez grafické karty (3 až 8 snímků) za 7 až 16 s. Tady se z doby snímku spočítá, kolik zbývajícího
 * pohybu se provede, takže dojezd trvá stejně na každém stroji; je-li snímek delší než `JUMP_MS`, pohled skočí rovnou na cíl.
 *
 * Události myši volají `update()` samy, mimo snímek – mezi snímky je proto tlumení nulové a pohyb se jen sčítá.
 */
import type { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/** za tuhle dobu klesne zbývající pohyb na třetinu */
const TAU_MS = 50;
/** delší snímek: dojíždění by vypadalo jako trhání, pohled jde rovnou na cíl */
export const JUMP_MS = 100;
/** dojezd po puštění trvá nejvýš tolik */
export const COAST_MS = 280;
/** zbytek otočení [rad] a posunu [podíl vzdálenosti], který už není vidět – dokončí se naráz */
const REST = 0.002;

type Inner = { _sphericalDelta: { theta: number; phi: number; set: (r: number, phi: number, theta: number) => unknown }; _panOffset: { length: () => number; set: (x: number, y: number, z: number) => unknown } };

/** podíl zbývajícího pohybu, který se provede ve snímku dlouhém `dt` ms */
export const share = (dt: number): number => (dt > JUMP_MS ? 1 : 1 - Math.exp(-Math.max(0, dt) / TAU_MS));

export class CamInertia {
  private last = 0;
  private freeAt = 0;
  /** tlačítko myši / prst drží pohled */
  private held = false;

  constructor(private controls: OrbitControls) {
    controls.enableDamping = true;
    controls.dampingFactor = 0;
  }

  private get rest(): number {
    const c = this.controls as unknown as Inner;
    const dist = Math.max(1e-9, this.controls.object.position.distanceTo(this.controls.target));
    return Math.max(Math.abs(c._sphericalDelta.theta), Math.abs(c._sphericalDelta.phi), c._panOffset.length() / dist);
  }

  /** uživatel pustil a pohled dojel – hned se může kreslit plná kvalita */
  get landed(): boolean {
    return !this.held && this.freeAt > 0 && this.rest === 0;
  }
  settle() {
    this.freeAt = 0;
  }

  grab() {
    this.held = true;
    this.freeAt = 0;
  }
  release(now: number) {
    this.held = false;
    this.freeAt = now;
  }

  /** jednou za snímek; true = pohled se pohnul */
  step(now: number): boolean {
    const c = this.controls;
    let k = share(this.last ? now - this.last : 16);
    this.last = now;
    if (this.rest * (1 - k) < REST || (!this.held && this.freeAt && now - this.freeAt >= COAST_MS)) k = 1;
    // k = 1 bez tlumení: provede se celý zbytek a vynuluje se
    c.enableDamping = k < 1;
    c.dampingFactor = k;
    const moved = c.update();
    c.enableDamping = true;
    c.dampingFactor = 0;
    return moved;
  }

  /** pohled nastavil program (přizpůsobit, kostka, uložený pohled) – starý dojezd ho nesmí posunout */
  stop() {
    const c = this.controls as unknown as Inner;
    c._sphericalDelta.set(0, 0, 0);
    c._panOffset.set(0, 0, 0);
  }
}
