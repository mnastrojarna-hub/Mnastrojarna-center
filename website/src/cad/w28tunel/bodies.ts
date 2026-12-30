/** Vlna 28, SI28-15 – tvary známého odporu pro ověření tunelu (trojúhelníky s normálou ven). */
const circle = (r: number, n: number): number[][] => Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)]);
/** souměrný profil NACA řady 00 s ostrou odtokovou hranou, tětiva 1 podél x */
const naca = (thick: number, n: number): number[][] => {
  const y = (x: number) => 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  const xs = Array.from({ length: n + 1 }, (_, i) => (1 - Math.cos((Math.PI * i) / n)) / 2);
  return [...xs.map((x) => [x, -y(x)]), ...xs.slice(1, -1).reverse().map((x) => [x, y(x)])];
};
const prism = (p: number[][], lo: number, hi: number): number[] =>
  p.flatMap((a, i) => {
    const b = p[(i + 1) % p.length];
    return [...a, lo, ...b, lo, ...b, hi, ...a, lo, ...b, hi, ...a, hi];
  });
function sphere(r: number, n: number): Float32Array {
  const p = (i: number, j: number) => {
    const [a, b] = [(Math.PI * i) / n, (Math.PI * j) / n];
    return [r * Math.sin(a) * Math.cos(b), r * Math.sin(a) * Math.sin(b), r * Math.cos(a)];
  };
  const t: number[] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 2 * n; j++) {
      if (i) t.push(...p(i, j), ...p(i + 1, j), ...p(i, j + 1));
      if (i < n - 1) t.push(...p(i, j + 1), ...p(i + 1, j), ...p(i + 1, j + 1));
    }
  return Float32Array.from(t);
}
export const shapes = { circle, naca, prism, sphere };
