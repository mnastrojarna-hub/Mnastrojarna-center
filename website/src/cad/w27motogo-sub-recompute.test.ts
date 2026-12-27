/**
 * MG27-16, MG27-17: po změně dílu v podsestavě obnoví jeden příkaz v hlavní sestavě kopie i výkresy (podsestavy v její záložce
 * a hlavní sestavy), označí změněné pohledy a podruhé už nic nehlásí. Součet z předpokládané hustoty je označený i u kořene.
 */
import { beforeAll, expect, it } from "vitest";
import { staleCopies } from "./asm-refresh";
import { docKv } from "./engine/protocol";
import { testKit } from "./w26vykres/testkit";

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => {
  run = await testKit();
}, 120_000);

const S = ['nový díl "Trám"', "kvádr 300 40 40", 'nová sestava "Rám"', 'vložit "Trám" ukotvit', 'vložit "Trám" v 0 0 200', "výkres auto přehled", 'nová sestava "Celek"', 'vložit "Rám" ukotvit', 'vložit "Rám" v 0 500 0', "výkres auto přehled", 'záložka "Trám"', 'upravit "Kvádr 1" size=400;40;40', 'záložka "Celek"'];

it("MG27-17: přepočítat vše obnoví podsestavu, její výkres i list hlavní sestavy a označí pohledy", async () => {
  const r = await run([...S, "přepočítat vše"]);
  expect(r.errors.map((e) => e.text)).toEqual([]);
  const docs = r.ws.listDocs().map((x) => x.doc);
  const of = (n: string) => docs.find((d) => d.name === n)!;
  for (const n of ["Celek", "Rám"]) {
    const d = of(n);
    expect([n, staleCopies(d, (k) => docs.find((x) => x.name === k && x.kind !== "assembly"), (k) => docs.find((x) => x.name === k && x.kind === "assembly")).length]).toEqual([n, 0]);
    expect([n, d.drawings![0].changes?.find((c) => c.id === "view:front")]).toMatchObject([n, { kind: "view", was: expect.stringMatching(/^300 ×/), now: expect.stringMatching(/^400 ×/) }]);
  }
  expect(r.ws.present().name).toBe("Celek");
  expect(r.txt).toMatch(/podsestava „Rám“ obnovena/);
  expect(r.txt).toMatch(/Zbývá: nic/);
  // samotná obnova kopií nesmí po převzetí hlásit podsestavu jako starší jen proto, že její karta čeká na totéž
  const q = await run([...S, "sestava obnovit vše", "stav"]);
  expect(q.r.entries.filter((e) => e.code === "asm.stale-copy" && e.doc === "Celek")).toEqual([]);
}, 240_000);

it("MG27-17: výkres změny ukáže pohled a po vzetí na vědomí mlčí; beze změny modelu se nic neoznačí", async () => {
  const r = await run([...S, "přepočítat vše", "výkres změny", "výkres změny hotovo", "výkres přepočítat", "výkres změny"]);
  expect(r.txt).toMatch(/pohled přední: 300 × \d+ → 400 × \d+/);
  expect(r.ws.present().drawings![0].changes).toBeUndefined();
}, 240_000);

it("MG27-16: hmotnost z předpokládané hustoty je označená u kořenové sestavy i přes podsestavu", async () => {
  const base = ['nový díl "Plech"', "kvádr 100 100 10", "materiál nerez", 'materiál "ZZ-neznámý 7"', 'nová sestava "Pod"', 'vložit "Plech" ukotvit', 'nová sestava "Kořen"', 'vložit "Pod" ukotvit', 'vložit "Pod" v 0 200 0', "stav"];
  const r = await run(base);
  expect(r.txt).toMatch(/Z PŘEDPOKLADŮ: 2 výskytů .*„Plech“/);
  const ok = await run(base.filter((l) => !l.includes("neznámý")));
  expect(ok.txt).not.toMatch(/PŘEDPOKLAD/);
  expect(docKv({ ref: "K", name: "K", kind: "assembly", mass_kg: 1, mass_assumed: 2 })).toContain("m=1kg m.assumed=2");
}, 120_000);
