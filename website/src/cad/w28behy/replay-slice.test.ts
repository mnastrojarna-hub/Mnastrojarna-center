/** AU28-10: export malého dílu v zakázce nepřehrává ostatní díly; kontrola původu zůstává stejná */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { proveDoc } from "../engine/provenance-replay";
import { memoryFileSink, memoryFileSource, type EngineHost } from "../engine/host";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { modelRev } from "../engine/result-key";
import { runScript } from "../engine/run";
import { clearProofs, originOf } from "../provenance";
import type { CadDoc } from "../types";
import { testKit } from "../w26vykres/testkit";
import { sliceJournal } from "./replay-slice";

const JOB = `zakázka začít model "Zkouška"
nový díl "Velká deska"
kvádr 300 200 20
díra 20 skrz v 30 30
nový díl "Kulička"
koule 5
materiál 1.3505
výkres auto
nová sestava "Celek"
vložit "Velká deska" ukotvit
vložit "Kulička" v 0 0 200
záložka "Velká deska"
díra 10 skrz v 100 100
záložka "Kulička"`;

const cut = (t: string, name: string) => sliceJournal([{ at: "1", lines: t.split("\n") }], [], name)?.runs.flatMap((r) => r.lines) ?? null;

describe("výběr historie dílu", () => {
  const J = JOB.split("\n").slice(1).join("\n");
  it("jen řádky dílu; díl, na který se odkazuje, zůstane", () => {
    expect(cut(J, "Kulička")).toEqual(['nový díl "Kulička"', "koule 5", "materiál 1.3505", "výkres auto", 'záložka "Kulička"']);
    expect(cut(J, "Celek")).toBeNull(); // sestava potřebuje všechny
    expect(cut(`${J}\nnastavení materiál ocel`, "Velká deska")).toEqual(['nový díl "Velká deska"', "kvádr 300 200 20", "díra 20 skrz v 30 30", 'záložka "Velká deska"', "díra 10 skrz v 100 100", "nastavení materiál ocel"]);
  });
  it("list z příkazu výkresy dílů v sestavě se přehraje v záložce dílu", () => {
    const k = J.replace("výkres auto\n", "").replace('záložka "Velká deska"', 'výkresy dílů A3\nzáložka "Velká deska"');
    expect(cut(k, "Kulička")).toEqual(['nový díl "Kulička"', "koule 5", "materiál 1.3505", 'záložka "Kulička"', "výkres auto A3", 'záložka "Kulička"']);
  });
  it("nejisté pořadí záložek = celý deník", () => {
    expect(cut(`${J}\nzáložka 1\nkvádr 5 5 5`, "Kulička")).toBeNull();
    expect(cut(J, "Jiný")).toBeNull();
  });
});

describe("export v zakázce (skutečné jádro)", () => {
  let kit: Awaited<ReturnType<typeof testKit>>;
  beforeAll(async () => void (kit = await testKit()), 180_000);
  beforeEach(() => clearProofs());
  const make = async (job = JOB) => {
    const built: string[] = [];
    const count = new Proxy(kit.kernel, {
      get: (t, p, r) => {
        const f = Reflect.get(t, p, r) as unknown;
        return p === "build" ? (d: CadDoc, ...a: unknown[]) => (built.push(d.name), (f as (...x: unknown[]) => unknown).call(t, d, ...a)) : f;
      },
    });
    const host = { kernel: count, files: memoryFileSink(), inputs: memoryFileSource({}), now: () => Date.now() } as unknown as EngineHost;
    const ws = new MemoryWorkspace();
    await runScript(ws, job, host, {});
    built.length = 0;
    return { ws, host, built };
  };

  const viaAsm = JOB.replace("výkres auto\n", "").replace('záložka "Velká deska"', 'výkresy dílů\nzáložka "Velká deska"');
  it.each([["list v dílu", JOB], ["výkresy dílů v sestavě", viaAsm]])("STEP i PDF kuličky nepostaví desku a štítek je NATIVNÍ – %s", async (_, job) => {
    const { ws, host, built } = await make(job);
    const r = await runScript(ws, 'export step "k.step"\nvýkres export pdf "k.pdf"', host, {});
    expect(r.entries.filter((e) => e.level === "error")).toEqual([]);
    expect([...new Set(built)]).not.toContain("Velká deska");
    const d = ws.present();
    expect(d.name).toBe("Kulička");
    expect(originOf(d, modelRev(d)).kind).toBe("native");
  }, 180_000);

  it("úprava mimo deník se pozná i s výběrem; zakázka ověřit přehraje celý deník", async () => {
    const { ws, host, built } = await make();
    const d = ws.present();
    const forged = { ...d, features: d.features.map((f) => (f.type === "sphere" ? { ...f, radius: 7 } : f)) } as CadDoc;
    expect(forged.features).not.toEqual(d.features);
    const p = await proveDoc(host, ws, forged, [], true);
    expect(p.ok).toBe(false);
    expect(built).toContain("Velká deska"); // výběr nesedí → ještě celý deník
    built.length = 0;
    expect((await proveDoc(host, ws, d)).ok).toBe(true);
    expect(built).toContain("Velká deska");
  }, 180_000);
});
