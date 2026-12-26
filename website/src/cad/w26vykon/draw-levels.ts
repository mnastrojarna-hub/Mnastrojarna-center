/**
 * Volba podrobnosti kreslení velké sestavy (vlna 26, A4): podle velikosti dílu na obrazovce se díl kreslí plnou sítí, hrubší
 * sítí (`mesh-lod.ts`), obálkou (kvádr – všechny jedním voláním karty), nebo vůbec; díly mimo pohled se nekreslí nikdy.
 * Během otáčení se podrobnost snižuje, dokud snímky nejsou plynulé; po zastavení se vrátí plná kvalita. Čisté funkce nad
 * číselnými poli – 30 000 komponent projde za ~1 ms, bez objektů three.js.
 */

/** meze poloměru dílu na obrazovce v pixelech: menší než `cull` se nekreslí, než `box` = obálka, než `lod` = hrubší síť bez hran */
export type DrawLevel = { lod: number; box: number; cull: number };

/** klid, běžná sestava: vše plnou sítí */
export const REST: DrawLevel = { lod: 0, box: 0, cull: 0 };
/** klid, obří sestava (miliony trojúhelníků): rozdíl proti plné síti je pod ~1 px */
export const REST_HUGE: DrawLevel = { lod: 8, box: 1.2, cull: 0 };
/** otáčení – stupně podle plynulosti */
export const MOTION: readonly DrawLevel[] = [
  { lod: 40, box: 3, cull: 0.5 },
  { lod: 120, box: 8, cull: 1.5 },
  { lod: 1e9, box: 20, cull: 3 },
];
/** od kolika trojúhelníků všech výskytů se i v klidu kreslí drobné díly hrubší sítí */
export const HUGE_TRIS = 3_000_000;
/** od kolika trojúhelníků začne otáčení rovnou prvním stupněm (první snímky už nejsou pomalé) */
export const BIG_TRIS = 250_000;

export const FULL = 0;
export const LOD = 1;
export const BOX = 2;
export const HIDDEN = 3;

/** kamera pro výpočet: roviny pohledu (6 × nx, ny, nz, d), oko, pixely na jednotku; `persp` = velikost klesá se vzdáleností */
export type LevelView = { planes: Float64Array | number[]; eye: [number, number, number]; k: number; persp: boolean };

/**
 * Naplní `out[i]` úrovní každého dílu (střed a poloměr koule ve světě: `c` po trojicích, `r`). `hasLod[i]` = díl má hrubší síť
 * (jinak se místo ní kreslí plná). Vrací počet dílů v každé úrovni.
 */
export function levelsOf(n: number, c: Float32Array, r: Float32Array, hasLod: Uint8Array, v: LevelView, q: DrawLevel, out: Uint8Array): [number, number, number, number] {
  const cnt: [number, number, number, number] = [0, 0, 0, 0];
  const p = v.planes;
  const [ex, ey, ez] = v.eye;
  for (let i = 0; i < n; i++) {
    const x = c[i * 3];
    const y = c[i * 3 + 1];
    const z = c[i * 3 + 2];
    const rad = r[i];
    let lv = FULL;
    for (let k = 0; k < 24; k += 4)
      if (p[k] * x + p[k + 1] * y + p[k + 2] * z + p[k + 3] < -rad) {
        lv = HIDDEN;
        break;
      }
    if (lv !== HIDDEN && q.lod > 0) {
      let px = Infinity;
      if (v.persp) {
        const d = Math.hypot(x - ex, y - ey, z - ez) - rad;
        if (d > 0) px = (rad / d) * v.k; // kamera uvnitř dílu = vždy plná síť
      } else px = rad * v.k;
      if (px < q.cull) lv = HIDDEN;
      else if (px < q.box) lv = BOX;
      else if (px < q.lod) lv = hasLod[i] ? LOD : FULL;
    }
    out[i] = lv;
    cnt[lv]++;
  }
  return cnt;
}

/**
 * Řízení plynulosti: z doby snímků při pohybu volí stupeň `MOTION` a rozlišení. Naučený stupeň si pamatuje, takže další otáčení
 * téže sestavy začne rovnou plynule. Nová podoba sestavy (`reset`) začíná od odhadu podle počtu trojúhelníků.
 */
export class MotionTuner {
  /** 0 = plná kvalita, 1..3 = stupeň MOTION */
  level = 0;
  /** násobek rozlišení (1 → 0,5) */
  scale = 1;
  private ema = 0;
  /** nejnižší stupeň, který už se ukázal jako pomalý + 1 (pod něj se nevrací – kvalita by přeskakovala) */
  private floor = 0;
  private fast = 0;
  constructor(private slowMs = 26) {}
  reset(tris: number) {
    this.level = tris >= HUGE_TRIS ? 2 : tris >= BIG_TRIS ? 1 : 0;
    this.floor = 0;
    this.fast = 0;
    this.scale = 1;
    this.ema = 0;
  }
  /** snímek pohybu trval `dt` ms (jen mezi dvěma po sobě jdoucími snímky); true = kvalita se změnila */
  frame(dt: number): boolean {
    this.ema = this.ema ? this.ema * 0.6 + dt * 0.4 : dt;
    if (this.ema <= this.slowMs) {
      // rychlá karta: odhad podle velikosti byl zbytečně opatrný – po 8 rychlých snímcích o stupeň výš v kvalitě
      if (this.ema > this.slowMs * 0.7 || this.level <= this.floor) return false;
      if (++this.fast < 8) return false;
      this.fast = 0;
      return this.set(this.level - 1, this.scale);
    }
    this.fast = 0;
    const steps = [() => this.level < 1 && this.set(1, this.scale), () => this.scale > 0.75 && this.set(this.level, 0.7), () => this.level < 2 && this.set(2, this.scale), () => this.scale > 0.5 && this.set(this.level, 0.5), () => this.level < 3 && this.set(3, this.scale)];
    for (const s of steps)
      if (s()) {
        this.floor = this.level;
        return true;
      }
    return false;
  }
  private set(level: number, scale: number): boolean {
    this.level = level;
    this.scale = scale;
    this.ema = 0; // nová kvalita se změří od začátku
    return true;
  }
  /** meze kreslení: v pohybu podle stupně, v klidu plná kvalita (obří sestava s neviditelným zjednodušením) */
  quality(moving: boolean, tris: number): DrawLevel {
    if (moving && this.level > 0) return MOTION[this.level - 1];
    return tris >= HUGE_TRIS ? REST_HUGE : REST;
  }
}
