/** AU28-20, 26, 30: půlená díra, oříznutý prstenec a kulové kapsy na výkrese. */
import { describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { realKernel, runReal, texts } from "../w26drobnosti/real-run";
import type { CadDoc } from "../types";

async function sheet(t: string) {
  const ws = new MemoryWorkspace();
  const r = await runReal(`${t}\nvýkres auto\nvýkres dokótovat\nvýkres stav vše\nexport step`, {}, ws);
  const doc = ws.present() as CadDoc;
  const { checkOf } = await import("./testkit");
  return { t: texts(r), doc, dc: await checkOf(doc, await realKernel()) };
}

describe("kulové kapsy", () => {
  it("klec: 8× SR4,125, kružnice středů a výška; STEP bez falešného poplachu", async () => {
    const { t, dc } = await sheet(`nový díl "Klec"
trubka 43 34 11
koule 8,25 v 19,25 0 5,5 odebrat
pole kruhové 8 osa Z`);
    const own = dc.items.filter((q) => /^brep:(ball|ballpcd|round-pos)/.test(q.id));
    expect(own.map((q) => `${q.label}|${q.status}`)).toEqual(["8× SR4,125 (kulová plocha)|ok", "Ø38,5 (kružnice středů 8× SR4,125)|ok", "poloha středů 8× SR4,125 – Z 5,5|ok"]);
    expect(t.filter((x) => /check-failed/.test(x))).toEqual([]);
  }, 300_000);
});
describe("prstenec a půlené díry", () => {
  it("vidlice: poloměr průřezu i vnější poloměr, žádné R0", async () => {
    const { dc } = await sheet(`nový díl "Vidlice"
kvádr 20 20 40 v -44 -10 0
torus 68 6 v 0 0 20
kvádr 100 100 100 v 0 -50 -30 odebrat`);
    const l = dc.items.map((q) => `${q.label}|${q.status}`);
    expect(l).toContain("R3|ok");
    expect(l).toContain("68 (šířka Y)|ok");
    expect(l.filter((x) => !x.endsWith("|ok"))).toEqual([]);
    expect(l.join()).not.toMatch(/R0[|,]/);
    expect(dc.unchecked.join()).not.toMatch(/volného tvaru/);
  }, 300_000);
  it("čtvrtka prstence: vnější poloměr je na listu sám", async () => {
    const { dc } = await sheet(`nový díl "Oko"
torus 68 6 v 0 0 20
kvádr 100 100 100 v 0 -50 -30 odebrat
kvádr 100 100 100 v -50 0 -30 odebrat`);
    const l = dc.items.map((q) => `${q.label}|${q.status}`);
    expect(l.join("\n")).not.toMatch(/missing|partial/);
    expect(l).toContain("R3|ok");
  }, 300_000);
  it("skříň dělená v ose děr: nechce Z 0 a odebranou díru nehlásí", async () => {
    const { t, dc } = await sheet(`nový díl "Skříň horní"
kvádr 200 40 160 v 0 0 -80
díra 30 skrz v 60 0 0 osa Y
díra 30 skrz v 130 0 0 osa Y
díra 40 skrz v 100 0 -50 osa Y
kvádr 300 100 100 v -50 -30 -100 odebrat`);
    expect(dc.items.filter((q) => q.status !== "ok").map((q) => q.label)).toEqual([]);
    expect(t.filter((x) => /vynecháno|nenalezena/.test(x))).toEqual([]);
  }, 300_000);
});
