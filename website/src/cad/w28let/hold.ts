/**
 * Vlna 28, LT28-09/10 – zesílení regulátorů spočtená z účinnosti kormidel a tlumení letadla, ne odhadnutá: z lineárního modelu se
 * vezme, jak rychle kormidlo zrychluje klopení, klonění a zatáčení, a zesílení se zvolí na zadaný vlastní kmitočet a útlum.
 */
import { linearize } from "./modes";
import type { Trim } from "./trim";

export type Gains = { /** výchylka na rad odchylky, na rad·s a na rad/s */ pitch: { P: number; I: number; D: number }; roll: { P: number; D: number }; yaw: { P: number; D: number } };
export function gains(t: Trim, w = { pitch: 1.2, roll: 1.0, yaw: 0.8 }): Gains {
  const { A, B } = linearize(t);
  // druhý řád: θ'' = Mq q + Me e  →  ω² = −Me P, 2 ζ ω = −Mq − Me D
  const two = (me: number, mq: number, om: number, z: number) => {
    if (!me) return { P: 0, D: 0 };
    return { P: (om * om) / me, D: Math.sign(me) * Math.max(0, (2 * z * om + mq) / Math.abs(me)) };
  };
  const pitch = two(B[4][0], A[4][4], w.pitch, 0.9);
  const roll = two(B[3][1], A[3][3], w.roll, 0.9);
  const yaw = two(B[5][2], A[5][5], w.yaw, 0.9);
  return { pitch: { ...pitch, I: 0.35 * pitch.P * w.pitch }, roll, yaw };
}
