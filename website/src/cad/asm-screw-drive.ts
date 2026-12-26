/**
 * QA3-B100: změna JEDNÉ souřadnice komponenty se Šroubem v panelu polohy řídí stupeň volnosti šroubu – natočení kolem osy
 * dopočte posuv podle stoupání a posuv podél osy dopočte natočení (stejně jako motor). Dřív se celá poloha komponenty
 * zakotvila a Šroub neměl kam dopočíst posuv → konflikt; „Přepočítat“ pak zadanou hodnotu změnil (89,985°, 1,9997 mm).
 */
import { apply3, mul3, type Mat3 } from "./assembly";
import type { GeoProvider } from "./mates";
import { placementOf, poseOf, relState, toWorld, wrap, type Pose } from "./mates-kin";
import type { CadDoc, Placement, Vec3 } from "./types";

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const same = (a: Vec3, b: Vec3, eps = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) <= eps);

/** rotace o úhel `a` [rad] kolem jednotkové osy `u` (Rodrigues) */
function axisRot(u: Vec3, a: number): Mat3 {
  const [x, y, z] = u;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}

/**
 * Poloha komponenty `compId` po změně v panelu (`before` → `after`) dopočtená podle Šroubu: změnilo se jen natočení → posuv
 * podél osy = stoupání × natočení / 360°; změnil se jen posuv podél osy → natočení = posuv × 360° / stoupání. `null` = komponenta
 * nemá Šroub s výchozím stavem, nebo změna není jen v jeho stupni volnosti (pak platí dosavadní přepočet vazeb).
 */
export function screwDriveEdit(doc: CadDoc, geo: GeoProvider, compId: string, before: Placement, after: Placement): Placement | null {
  const m = (doc.mates ?? []).find((x) => x.type === "screw" && !x.suppressed && x.phase && (x.a.compId === compId || x.b.compId === compId) && x.a.compId !== x.b.compId);
  if (!m) return null;
  const isA = m.a.compId === compId;
  const other = (doc.components ?? []).find((c) => c.id === (isA ? m.b.compId : m.a.compId));
  const gA = geo(m.a);
  const gB = geo(m.b);
  if (!other || !gA || !gB) return null;
  const PO = poseOf(other.placement);
  const states = (pl: Placement) => (isA ? relState(poseOf(pl), gA, PO, gB) : relState(PO, gA, poseOf(pl), gB));
  const rotChanged = !same(before.rotation, after.rotation);
  const posChanged = !same(before.position, after.position);
  if (rotChanged === posChanged) return null;
  const k = ((m.flip ? -1 : 1) * (m.value ?? 0)) / (2 * Math.PI); // posuv na radián
  const P1 = poseOf(after);
  // osa šroubu ve světě (osa B), bod na ní
  const PB: Pose = isA ? PO : P1;
  const ax = unit(apply3(PB.R, gB.normal));
  const c = toWorld(PB, gB.origin);
  const s0 = states(before);
  const s1 = states(after);
  if (rotChanged) {
    // natočení kolem osy: z Eulerových úhlů, když se změnil jediný a osa je s ním souběžná (90° i 450° beze ztráty), jinak rozdíl φ
    const ch = [0, 1, 2].filter((i) => Math.abs(before.rotation[i] - after.rotation[i]) > 1e-9);
    const e: Vec3 = ch.length === 1 ? ([0, 0, 0].map((_, i) => (i === ch[0] ? 1 : 0)) as Vec3) : [0, 0, 0];
    // natočení mimo osu šroubu (osa nesouběžná se změněnou souřadnicí) = ne stupeň volnosti šroubu
    if (ch.length === 1 && Math.abs(Math.abs(dot(e, ax)) - 1) > 1e-6) return null;
    const dphi = ch.length === 1 ? ((after.rotation[ch[0]] - before.rotation[ch[0]]) * Math.PI) / 180 * Math.sign(dot(e, ax)) * (isA ? 1 : -1) : wrap(s1.phi - s0.phi);
    const target = s0.d + k * dphi;
    const move = (target - s1.d) * (isA ? 1 : -1);
    return placementOf({ R: P1.R, p: add(P1.p, mul(ax, move)) });
  }
  // posuv: jen podél osy šroubu (jinak ne jeho stupeň volnosti)
  const dp = sub(after.position, before.position);
  const along = dot(dp, ax);
  if (Math.hypot(...sub(dp, mul(ax, along))) > 1e-6 || Math.abs(k) < 1e-12) return null;
  const dd = s1.d - s0.d;
  const alpha = (dd / k) * (isA ? 1 : -1);
  const Q = axisRot(ax, alpha);
  return placementOf({ R: mul3(Q, P1.R), p: add(c, apply3(Q, sub(P1.p, c))) });
}
