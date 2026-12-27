/**
 * Je seznam dílů pro 3D okno po přepočtu stejný? (vlna 27) Čítač sestavy se zvedne i tehdy, když si jádro jen dotáhlo přesná tělesa
 * (kontrola kolizí, stav, měření) – obraz se tím nezmění a velká sestava se nemá celá přestavovat a kreslit znovu.
 */
import type { AsmView } from "../viewport";

const len = (a?: { length: number }) => a?.length ?? -1;
export function sameViews(a: AsmView[], b: AsmView[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (x.id !== y.id || x.key !== y.key || x.topId !== y.topId || x.color !== y.color || !!x.selected !== !!y.selected || !!x.clash !== !!y.clash || x.solid !== y.solid || (x.faceColors !== y.faceColors && JSON.stringify(x.faceColors) !== JSON.stringify(y.faceColors))) return false;
    // stejný klíč = stejný obsah dílu; síť mohlo jádro jen poslat znovu
    if (x.mesh !== y.mesh && (len(x.mesh.vertices) !== len(y.mesh.vertices) || len(x.mesh.triangles) !== len(y.mesh.triangles) || len(x.mesh.lines) !== len(y.mesh.lines))) return false;
    if (len(x.vertices) !== len(y.vertices)) return false;
    for (let k = 0; k < 16; k++) if (x.matrix[k] !== y.matrix[k]) return false;
  }
  return true;
}
