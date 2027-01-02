/** AU28-31: výkres dílu, který leží jen uvnitř otevřené podsestavy, se dostane do celku – do všech výskytů a do libovolné hloubky */
import { beforeAll, expect, it } from "vitest";
import type { AsmComponent, CadDoc } from "../types";
import { testKit } from "../w26vykres/testkit";

// „Vložka“ je v „Bloku“, „Blok“ je v „Celku“ dvakrát
const ASM = `nový díl "Pouzdro"
válec 20 25
díra 12 skrz v 0 0
materiál 1.2842
nový díl "Kroužek"
válec 30 5
díra 20 skrz v 0 0
materiál 1.2842
nová sestava "Vložka"
vložit "Pouzdro" ukotvit
vložit "Kroužek" v 0 0 25
nová sestava "Blok"
vložit "Vložka" ukotvit
nová sestava "Celek"
vložit "Blok" ukotvit
vložit "Blok" v 120 0 0`.split("\n");
// list vznikne až potom, podsestava ho převezme a díl se zavře – v celku o něm nikdo neví
const LATER = ['záložka "Pouzdro"', "výkres auto", 'záložka "Vložka"', "výkres připojit díly", 'zavřít záložku "Pouzdro"', 'zavřít záložku "Kroužek"', 'záložka "Celek"'];
const CHANGE = ['záložka "Vložka"', 'sestava upravit "Pouzdro"', "výkres auto formát A2", "sestava hotovo"];

let run: Awaited<ReturnType<typeof testKit>>;
beforeAll(async () => void (run = await testKit()), 180_000);
type X = Awaited<ReturnType<typeof run>>;
const copies = (d: CadDoc): CadDoc[] => {
  const walk = (l: readonly AsmComponent[]): CadDoc[] => l.flatMap((c) => (c.source.kind === "asm" ? walk(c.source.doc.components ?? []) : c.source.kind === "part" ? [c.source.doc] : []));
  return walk(d.components ?? []).filter((x) => x.name === "Pouzdro");
};
const celek = (x: X) => x.ws.listDocs().map((d) => d.doc).find((d) => d.name === "Celek")!;

it("výkres připojit díly vezme list z podsestavy", async () => {
  const x = await run([...ASM, ...LATER, "výkres připojit díly"]);
  expect(x.errors).toEqual([]);
  expect(copies(celek(x)).map((d) => d.drawings?.length ?? 0)).toEqual([1, 1]);
  expect(x.txt).toMatch(/výkresy vyráběných dílů 1\/2/);
}, 180_000);

it("sestava obnovit vše převezme i nový list beze změny geometrie a podruhé už nic nemění", async () => {
  const x = await run([...ASM, ...LATER, "sestava obnovit vše", "sestava obnovit vše"]);
  expect(x.errors).toEqual([]);
  expect(copies(celek(x)).map((d) => d.drawings?.length ?? 0)).toEqual([1, 1]);
  expect(x.txt.match(/připojeny výkresy dílů/g)).toHaveLength(2);
}, 180_000);

it("změněný list dítěte nahradí starší kopii", async () => {
  const x = await run([...ASM, ...LATER, "výkres připojit díly", ...CHANGE, 'záložka "Celek"', "výkres připojit díly"]);
  expect(x.errors).toEqual([]);
  const own = x.ws.listDocs().map((d) => d.doc).find((d) => d.name === "Vložka")!;
  const want = JSON.stringify(copies(own)[0].drawings);
  expect(want).toContain("A2");
  expect(copies(celek(x)).map((d) => JSON.stringify(d.drawings) === want)).toEqual([true, true]);
}, 180_000);
