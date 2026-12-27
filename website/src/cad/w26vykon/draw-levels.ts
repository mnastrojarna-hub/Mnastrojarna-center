/**
 * Volba podrobnosti kreslení velké sestavy (vlna 26, A4): podle velikosti dílu na obrazovce se díl kreslí plnou sítí, hrubší
 * sítí (`mesh-lod.ts`), obálkou (kvádr – všechny jedním voláním karty), nebo vůbec; díly mimo pohled se nekreslí nikdy.
 * Během otáčení se podrobnost snižuje, dokud snímky nejsou plynulé; po zastavení se vrátí plná kvalita. Čisté funkce nad
 * číselnými poli – 30 000 komponent projde za ~1 ms, bez objektů three.js.
 */

/** meze poloměru dílu na obrazovce v pixelech: menší než `cull` se nekreslí, než `box` = obálka, než `lod` = hrubší síť bez hran;
 * `keep` = nejvýš tolik dílů, a to těch na obrazovce největších */
export type DrawLevel = { lod: number; box: number; cull: number; keep?: number };

/** klid, běžná sestava: vše plnou sítí */
export const REST: DrawLevel = { lod: 0, box: 0, cull: 0 };
/** klid, obří sestava (miliony trojúhelníků): rozdíl proti plné síti je pod ~1 px */
export const REST_HUGE: DrawLevel = { lod: 8, box: 1.2, cull: 0 };
/** otáčení – stupně podle plynulosti */
export const MOTION: readonly DrawLevel[] = [
  { lod: 40, box: 3, cull: 0.5 },
  { lod: 120, box: 8, cull: 1.5 },
];
/** odlehčené zobrazení, které si uživatel zapnul (VS27-03): v pohybu jen velké díly, po zastavení zase všechny */
export const MOTION_LIGHT: readonly DrawLevel[] = [...MOTION, { ...MOTION[1], keep: 600 }, { ...MOTION[1], keep: 150 }];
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
  if (q.keep !== undefined && n - cnt[HIDDEN] > q.keep) keepBiggest(n, c, r, v, q.keep, out, cnt);
  return cnt;
}

/** koše velikostí po ~4 % (logaritmicky) – řazení desítek tisíc dílů v každém snímku by stálo víc než ušetřené kreslení */
const bins = new Uint32Array(512);
let binOf = new Uint16Array(0);
/** Nechá jen `keep` na obrazovce největších dílů. Ze stejně velkých (tisíce šroubů) vždy tytéž, ať obraz v pohybu nebliká. */
function keepBiggest(n: number, c: Float32Array, r: Float32Array, v: LevelView, keep: number, out: Uint8Array, cnt: number[]) {
  if (binOf.length < n) binOf = new Uint16Array(n);
  bins.fill(0);
  const [ex, ey, ez] = v.eye;
  for (let i = 0; i < n; i++) {
    if (out[i] === HIDDEN) continue;
    const d = v.persp ? Math.max(1e-6, Math.hypot(c[i * 3] - ex, c[i * 3 + 1] - ey, c[i * 3 + 2] - ez)) : 1;
    const b = (binOf[i] = Math.max(0, Math.min(511, Math.round(Math.log(Math.max(1e-9, (r[i] / d) * v.k)) * 25 + 128))));
    bins[b]++;
  }
  let left = keep;
  let cut = 511;
  for (; cut > 0 && bins[cut] <= left; cut--) left -= bins[cut];
  const part = left / Math.max(1, bins[cut]);
  for (let i = 0; i < n; i++) {
    if (out[i] === HIDDEN || binOf[i] > cut || (binOf[i] === cut && ((i * 0.6180339887498949) % 1) < part)) continue;
    cnt[out[i]]--;
    cnt[HIDDEN]++;
    out[i] = HIDDEN;
  }
}

/**
 * Kreslení během načítání sestavy (vlna 27): každá dávka dílů znamená nový snímek, a dokud procesor zároveň počítá sítě, kreslí
 * počítač bez grafické karty jeden i stovky ms – stránka po tu dobu nereaguje. Když snímky zpomalí, ukazují se jen největší díly,
 * tolik, kolik se do `BUDGET` ms vejde; ostatní přibudou po načtení. S grafickou kartou se to nikdy nezapne.
 */
export class LoadTuner {
  private keep = Infinity;
  constructor(private budget = 60) {}
  reset() {
    this.keep = Infinity;
  }
  /** po snímku s `parts` díly stránka čekala `wait` ms; počet se během jednoho načítání jen snižuje, ať obraz nebliká */
  frame(parts: number, wait: number) {
    if (parts >= 20 && wait > this.budget) this.keep = Math.min(this.keep, Math.max(60, Math.round((parts * this.budget) / wait)));
  }
  quality(rest: DrawLevel): DrawLevel {
    return this.keep === Infinity ? rest : { ...rest, keep: this.keep };
  }
}

/**
 * Řízení plynulosti: z doby snímků při pohybu volí stupeň `MOTION`. Rozlišení se nesnižuje nikdy – díl musí při otáčení zůstat
 * ostrý (DD27-01); samotný díl a malá sestava (pod BIG_TRIS) se nezjednodušují vůbec. Naučený stupeň si pamatuje, takže další otáčení
 * téže sestavy začne rovnou plynule. Nová podoba sestavy (`reset`) začíná od odhadu podle počtu trojúhelníků.
 */
export class MotionTuner {
  /** odlehčené zobrazení (VS27-03): smí v pohybu kreslit i jen velké díly */
  light = false;
  /** 0 = plná kvalita, 1.. = stupeň MOTION, s odlehčením MOTION_LIGHT */
  level = 0;
  private ema = 0;
  /** nejnižší stupeň, který už se ukázal jako pomalý + 1 (pod něj se nevrací – kvalita by přeskakovala) */
  private floor = 0;
  private fast = 0;
  private max: number = MOTION.length;
  constructor(private slowMs = 26) {}
  reset(tris: number) {
    // malá sestava se sama nezjednodušuje; se zapnutým odlehčením ano, ale až když jsou její snímky opravdu pomalé
    this.max = this.light ? MOTION_LIGHT.length : tris < BIG_TRIS ? 0 : MOTION.length;
    // kdo si odlehčení zapnul, tomu se už seká – začíná se rovnou velkými díly
    this.level = this.light && tris >= BIG_TRIS ? 3 : tris >= HUGE_TRIS ? 2 : tris >= BIG_TRIS ? 1 : 0;
    this.floor = 0;
    this.fast = 0;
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
      return this.set(this.level - 1);
    }
    this.fast = 0;
    if (this.level >= this.max) return false;
    this.floor = this.level + 1;
    return this.set(this.level + 1);
  }
  private set(level: number): boolean {
    this.level = level;
    this.ema = 0; // nová kvalita se změří od začátku
    return true;
  }
  /** meze kreslení: v pohybu podle stupně, v klidu plná kvalita (obří sestava s neviditelným zjednodušením) */
  quality(moving: boolean, tris: number): DrawLevel {
    if (moving && this.level > 0) return MOTION_LIGHT[this.level - 1];
    return tris >= HUGE_TRIS ? REST_HUGE : REST;
  }
}
