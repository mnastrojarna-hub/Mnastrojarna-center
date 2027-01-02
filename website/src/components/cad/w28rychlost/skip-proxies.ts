/**
 * Skupina velké sestavy drží za každý díl dva zástupné objekty (výběr, měření), které karta nikdy nekreslí – zastupuje je dávka.
 * three.js je přesto v každém snímku prošel: u 14 000 objektů to na telefonu stálo třetinu času snímku při otáčení. Po dobu
 * kreslení proto skupina ukáže jen objekty, které se opravdu kreslí; hned po snímku má zase všechny (VE28-13).
 */
import type * as THREE from "three";

export class SkipProxies {
  private all: THREE.Object3D[] | null = null;
  private shown: THREE.Object3D[] = [];
  /** `proxyMask` = vrstva, kterou žádná kamera nevidí */
  constructor(
    private group: THREE.Object3D,
    private proxyMask: number,
  ) {}
  /** přepočet matic kreslených objektů; three.js ho volá na začátku každého snímku, seznam kreslených se sestaví při něm */
  matrices(): void {
    this.restore(); // předchozí snímek skončil chybou
    this.shown = this.group.children.filter((o) => o.layers.mask !== this.proxyMask);
    for (const o of this.shown) o.updateMatrixWorld();
  }
  /** těsně před procházením scény */
  hide(): void {
    if (this.all || this.shown.length === this.group.children.length) return;
    this.all = this.group.children;
    this.group.children = this.shown;
  }
  restore(): void {
    if (this.all) this.group.children = this.all;
    this.all = null;
  }
}
