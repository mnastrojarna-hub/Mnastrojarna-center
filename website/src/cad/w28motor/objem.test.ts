/** MO28: objem prstence s řadou otvorů (klec ložiska) – model i znovu načtený STEP dají přesnou hodnotu, bez planého rozdílu. */
import { expect, it } from "vitest";
import { runReal, texts } from "../w26drobnosti/real-run";

/** objem trubky Ø(2ρ±5) délky w bez N radiálních otvorů Ød – číselný integrál průniku dvou kolmých válců */
function exact(rp: number, w: number, d: number, N: number): number {
  const a = d / 2;
  let hole = 0;
  for (let i = 0; i < 200; i++) {
    const ro = rp - 2.5 + (5 * (i + 0.5)) / 200;
    for (let j = 0; j < 1000; j++) {
      const th = (Math.PI * (j + 0.5)) / 1000;
      hole += (2 * (a * Math.sin(th)) ** 2 * (Math.PI / 1000) * (5 / 200)) / Math.sqrt(1 - ((a * Math.cos(th)) / ro) ** 2);
    }
  }
  return Math.PI * ((rp + 2.5) ** 2 - (rp - 2.5) ** 2) * w - N * hole;
}

it("klec ložiska: objem na 0,01 %, uložený STEP bez hlášky o rozdílu", async () => {
  const r = await runReal('nový díl "Klec"\nmateriál ocel\nskica XZ: čára -21 90 -21 95 21 95 21 90 uzavřít\nrotovat osa X\nválec 34.6 20 v 0 0 82.5 osa Z odebrat\npole kruhové 14 osa X\nstav\nexport step');
  const t = texts(r).join("\n");
  expect(r.entries.filter((e) => /check-failed|reload/.test(e.code ?? "")).map((e) => e.text), t).toEqual([]);
  const v = Number(/V=([\d.]+)cm3/.exec(t + JSON.stringify(r))?.[1] ?? NaN) || (r as unknown as { docs?: { volume?: number }[] }).docs?.[0]?.volume;
  const want = exact(92.5, 42, 34.6, 14);
  const vol = (v ?? NaN) < 1000 ? (v as number) * 1000 : (v as number);
  expect(Math.abs(vol / want - 1), `${vol} × ${want}\n${t}`).toBeLessThan(2e-4);
}, 120_000);

it("skříň s kuželem a řadou otvorů: model i uložený STEP mají týž objem", async () => {
  // prstenec R 100/110 délky 80, na konci kužel na R 100/125; 12 otvorů Ø20 v rovné části
  const r = await runReal('nový díl "Skříň"\nmateriál ocel\nskica XZ: čára 0 100 0 110 80 110 100 125 100 100 uzavřít\nrotovat osa X\nválec 20 40 v 40 0 90 osa Z odebrat\npole kruhové 12 osa X\nstav\nexport step');
  const t = texts(r).join("\n");
  expect(r.entries.filter((e) => /check-failed|reload/.test(e.code ?? "")).map((e) => e.text), t).toEqual([]);
  let hole = 0;
  for (let i = 0; i < 4000; i++) {
    const y = -10 + ((i + 0.5) * 20) / 4000;
    hole += 2 * Math.sqrt(100 - y * y) * (Math.sqrt(110 ** 2 - y * y) - Math.sqrt(100 ** 2 - y * y)) * (20 / 4000);
  }
  const want = Math.PI * (110 ** 2 * 80 + (20 / 3) * (110 ** 2 + 110 * 125 + 125 ** 2) - 100 ** 2 * 100) - 12 * hole;
  const v = Number(/V=([\d.]+)cm3/.exec(t + JSON.stringify(r))?.[1] ?? NaN) || (r as unknown as { docs?: { volume?: number }[] }).docs?.[0]?.volume;
  const vol = (v ?? NaN) < 5000 ? (v as number) * 1000 : (v as number);
  expect(Math.abs(vol / want - 1), `${vol} × ${want}`).toBeLessThan(2e-5);
  const diff = r.entries.map((e) => /kontrola STEP.*rozdíl ([\d,]+) %/.exec(e.text)?.[1]).find(Boolean);
  expect(diff, t).toBe("0,0000");
}, 120_000);
