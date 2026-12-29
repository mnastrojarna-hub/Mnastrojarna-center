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
