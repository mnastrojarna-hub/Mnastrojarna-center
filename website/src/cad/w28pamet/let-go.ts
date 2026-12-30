/**
 * VE28-10: pomocná data velké sestavy, která potřebuje jen jeden druh úlohy. Sítě a mapy výkresu zůstávaly v paměti i při exportu
 * a obráceně data kolizí při výkresu – u sestavy s těžkou skříní 100 až 300 MB navíc právě ve špičce. Před úlohou jiného druhu se
 * pustí; výsledky na nich nezávisí, příští výkres nebo kontrola si je spočítá znovu.
 */
import { breatheNow } from "../kernel-breathe";
import { dropPairData } from "../pair-mesh";
import { dropMeshHide } from "../w28motor/mesh-hide";
import { dropOwnerMeshes } from "../w26vykres/owner";

const EXPORTS = ["export", "exportStats", "asmPartJob"];
const CLASH = ["interference", "clearance"];
let drawn = false;
let checked = false;

/** před požadavkem `op`; slib = bylo co pustit a má se počkat na úklid */
export function letGo(op: string): Promise<void> | null {
  const [out, clash, draw] = [EXPORTS.includes(op), CLASH.includes(op), op === "drawing"];
  let free = false;
  if (drawn && (out || clash)) {
    dropMeshHide();
    dropOwnerMeshes();
    [drawn, free] = [false, true];
  }
  if (checked && (out || draw)) {
    dropPairData();
    [checked, free] = [false, true];
  }
  drawn ||= draw;
  checked ||= clash;
  return free ? breatheNow() : null;
}
