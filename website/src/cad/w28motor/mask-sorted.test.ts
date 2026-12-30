/** VE28-16: seřazená políčka zakrytí dávají přesně totéž co průchod všemi trojúhelníky (umělá náhodná síť). */
import { describe, expect, it } from "vitest";
import { maskOf } from "./mesh-hide";

const rnd = (s: number) => () => ((s = (s * 1103515245 + 12345) % 2147483648), s / 2147483648);
/** totéž hrubou silou: každý přivrácený trojúhelník zvlášť */
function brute(v: number[], t: number[], tol: number): (p: [number, number, number]) => boolean {
  const ones = Array.from({ length: t.length / 3 }, (_, k) => maskOf(v, t.slice(3 * k, 3 * k + 3), tol));
  return (p) => ones.some((f) => f(p));
}

describe("zakrytí podle sítě", () => {
  it("shoda s průchodem všech trojúhelníků, i u strmých ploch a bodů těsně u nich", () => {
    const q = rnd(7);
    const v: number[] = [];
    const t: number[] = [];
    for (let k = 0; k < 400; k++) {
      const c = [q() * 100, q() * 100, q() * 100];
      for (let j = 0; j < 3; j++) v.push(c[0] + (q() - 0.5) * 30, c[1] + (q() - 0.5) * 30, c[2] + (q() - 0.5) * (k % 3 ? 5 : 80));
      t.push(3 * k, 3 * k + 1, 3 * k + 2);
    }
    const [a, b] = [maskOf(v, t, 0.02), brute(v, t, 0.02)];
    let dark = 0;
    for (let i = 0; i < 3000; i++) {
      const k = Math.floor(q() * 400) * 9;
      const w = q();
      // polovina bodů volně v prostoru, polovina přímo na trojúhelnících a těsně pod nimi
      const p: [number, number, number] = i % 2 ? [q() * 100, q() * 100, q() * 100] : [v[k] * w + v[k + 3] * (1 - w), v[k + 1] * w + v[k + 4] * (1 - w), v[k + 2] * w + v[k + 5] * (1 - w) - (i % 4 ? 0.1 : 0)];
      const x = a(p);
      if (x) dark++;
      expect(x).toBe(b(p));
    }
    expect(dark).toBeGreaterThan(300);
    expect(dark).toBeLessThan(2900);
  });
});
