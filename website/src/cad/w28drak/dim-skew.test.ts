/** LT28-20 – Ø vějíře nýtových děr v zakřiveném potahu: kóta patří díře, na kterou je vidět přesně podél osy; sousední (o 1–2°) je elipsa */
import { expect, it } from "vitest";
import { testKit } from "../w26vykres/testkit";

it("výkres dokótovat doplní i 10× Ø4,9 kolem okna a list je úplný", async () => {
  const run = await testKit();
  const r = await run([
    'nový díl "Zkouška"',
    "skica YZ: oblouk 2661.4884 -1151.7289 2882.4868 -318.2295 2848.633 543.4058; úsečka 2848.633 543.4058 2846.472 542.9936; oblouk 2846.472 542.9936 2880.3001 -317.9881 2659.4694 -1150.8552; úsečka 2659.4694 -1150.8552 2661.4884 -1151.7289",
    "vysunout 530",
    "skica XZ odsazení -2950: čára 110 -180 r 112 360 -180 r 112 360 180 r 112 110 180 r 112 uzavřít",
    "vysunout 100 odebrat",
    "válec 4.9 60 v 91 2902.4518 -121.6488 osa 0 -0.9991 0.0419 odebrat",
    "pole kruhové 5 úhel 4.8 osa X v 0 0 0",
    "pole 2 rozteč 288 směr X",
    "výkres auto",
    "výkres dokótovat",
    "výkres stav",
  ]);
  expect(r.txt).not.toContain("nejde doplnit automaticky");
  expect(r.txt).toMatch(/velikosti (\d+)\/\1 · polohy (\d+)\/\2/);
}, 300_000);
