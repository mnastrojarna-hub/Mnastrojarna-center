/** MT28-17: zkrutná pružina z knihovny – ramena v tečně drátu, těleso přesně platné, STEP po načtení věrná kopie. */
import { expect, it } from "vitest";
import { familyById } from "../library";
import { withDefaults } from "../library/types";
import { realKernel, runReal } from "../w26drobnosti/real-run";

const SIZES: Record<string, number>[] = [
  {}, { d: 3, D: 24, n: 3 }, { d: 1, D: 10, n: 4, leg: 20, angle: 180 }, { d: 0.5, D: 5, n: 10, leg: 10, angle: 0 }, { d: 2, D: 16, n: 5.5, angle: 45 },
  { d: 4, D: 30, n: 1, leg: 50, angle: 120 }, { d: 6, D: 60, n: 8, leg: 80, angle: 90 }, { d: 1.6, D: 12, n: 20, angle: 135 }, { d: 12, D: 80, n: 4, leg: 100, angle: 15 }, { d: 0.2, D: 2, n: 3, leg: 5 },
];

it("rozměry a počty závitů: jedno přesně platné těleso, objem = délka drátu × průřez", async () => {
  const k = (await realKernel()) as unknown as { build: (d: unknown) => Promise<{ status: { ok: boolean; warning?: string }[]; metrics: { valid?: boolean; validCheck?: string; solids: number; volume: number } }>; exportStats?: unknown };
  const f = familyById("springTorsion")!;
  const out: string[] = [];
  for (const o of SIZES) {
    const v = { d: 2, D: 16, n: 5, leg: 30, angle: 90, ...o };
    const r = await k.build(f.make(withDefaults(f, o)));
    const wire = (v.n + v.angle / 360) * Math.hypot(Math.PI * (v.D - v.d), 1.05 * v.d) + 2 * v.leg;
    const ratio = r.metrics.volume / ((Math.PI / 4) * v.d ** 2 * wire);
    out.push(`${JSON.stringify(o)} ${r.status.every((s) => s.ok && !s.warning)} ${r.metrics.valid}/${r.metrics.validCheck} ${r.metrics.solids} ${Math.abs(ratio - 1) < 1e-4 ? "V ok" : `V ${ratio}`}`);
  }
  expect(out).toEqual(SIZES.map((o) => `${JSON.stringify(o)} true true/exact 1 V ok`));
}, 300_000);

it("STEP po načtení je věrná kopie", async () => {
  for (const q of ["zkrutná pružina d3 D24 n3", "zkrutná pružina d2 D16 n5"]) {
    const r = await runReal(`nový díl "Pružina"\nknihovna "${q}"\nexport step\n`);
    const t = r.entries.map((e) => `${e.level} ${e.text}`).join("\n");
    expect(t, q).toMatch(/věrná kopie modelu/);
    expect(t, q).not.toMatch(/^(error|warn) /m);
  }
}, 300_000);
