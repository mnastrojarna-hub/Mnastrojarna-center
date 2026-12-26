/** Vlna 26 (V26-11): výkres sestavy po podsestavách – volba listu, číslování, listy podsestav, export, skript */
import { beforeAll, describe, expect, it } from "vitest";
import { parseDrawing } from "../agent-drawing";
import { docToScript } from "../doc-script";
import type { DrawingOptions } from "../drawing";
import { testKit } from "../w26vykres/testkit";
import { switchLevel } from "./bom-level";

describe("volba úrovně", () => {
  it("text cs / en / de", () => {
    for (const [l, w] of [["výkres kusovník podsestavy", "subs"], ["drawing bom subassemblies", "subs"], ["zeichnung stückliste baugruppen", "subs"], ["výkres kusovník díly", "parts"], ["drawing bom parts", "parts"], ["zeichnung stückliste teile", "parts"]] as const) {
      const t = l.split(" ").slice(1);
      expect(parseDrawing(t), l).toMatchObject({ k: "set", opts: { bomLevel: w } });
    }
  });
  it("změna úrovně zahodí jen úpravy pozic, shodná úroveň nic", () => {
    const o = { balloonViews: { "2": "top" }, genEdit: { off: ["dim:front:t", "pos:3"], move: { "pos:1": [1, 2] }, lock: { "pos:1": [5, 5], "dim:top:l": [1, 1] } } } as unknown as Partial<DrawingOptions>;
    const r = switchLevel(o, "subs");
    expect(r.dropped).toBe(3); // pozice 1, 2, 3
    expect(r.options).toEqual({ bomLevel: "subs", genEdit: { off: ["dim:front:t"], lock: { "dim:top:l": [1, 1] } } });
    expect(switchLevel(o, "parts")).toEqual({ options: { ...o, bomLevel: "parts" }, dropped: 0 });
    expect(switchLevel(o, "subs", "subs").dropped).toBe(0); // okno už podsestavy ukazovalo
  });
});

// „Vložka“ je v „Bloku“ (podsestava v podsestavě); „Blok“ je v „Celku“ dvakrát
const ASM = `nový díl "Deska"
kvádr 80 60 15
díra 20 skrz v 40 30
materiál 1.0570
nový díl "Pouzdro"
válec 20 25
díra 12 skrz v 0 0
materiál 1.2842
nový díl "Kroužek"
válec 30 5
díra 20 skrz v 0 0
materiál 1.2842
nový díl "Kolík"
válec 12 50
materiál 1.7131
nová sestava "Vložka"
vložit "Pouzdro" ukotvit
vložit "Kroužek" v 0 0 15
nová sestava "Blok"
vložit "Deska" ukotvit
vložit "Vložka" v 40 30 0
nová sestava "Celek"
vložit "Blok" ukotvit
vložit "Blok" v 120 0 0
vložit "Kolík" v 40 30 0`.split("\n");

type X = Awaited<ReturnType<Awaited<ReturnType<typeof testKit>>>>;
const sheet = (x: X, name = "Celek") => x.ws.listDocs().map((d) => d.doc).filter((d) => d.name === name && d.kind === "assembly").at(-1)!;

describe("sestava s podsestavami (skutečné jádro)", () => {
  let run: Awaited<ReturnType<typeof testKit>>;
  beforeAll(async () => void (run = await testKit()), 180_000);

  it("výkresy dílů založí i listy podsestav, připojí se, list po podsestavách má 2 pozice a jde do všech výstupů", async () => {
    const x = await run([...ASM, "výkresy dílů plán", "výkresy dílů", 'záložka "Blok"', 'výkres razítko číslo="T-10"', 'záložka "Celek"', "výkres připojit díly", "výkres A3 pohledy přední,horní,iso", "výkres pozice zamknout 1", "výkres kusovník podsestavy", "výkres stav", "výkres export csv"]);
    expect(x.txt).toMatch(/Podsestavy: založit výkres 2 \(Vložka, Blok\)/);
    expect(x.txt).toMatch(/Podsestavy – založeno \(2, výkres auto\)/);
    expect(x.txt).toMatch(/připojeny výkresy podsestav: (Vložka, Blok|Blok, Vložka)/);
    expect(x.txt).toMatch(/zrušeny \(1\) – čísla teď patří jiným položkám/);
    expect(x.txt).toMatch(/Pozice: 2 .*zamčené 0 · nevešlo se 0/);
    expect(x.txt).toMatch(/výkresy vyráběných dílů 4\/4 · výkresy podsestav 1\/1/);
    const { documentSheetJobs } = await import("../engine/files");
    const d = sheet(x);
    // hlavní list + Blok, Vložka a 4 díly, každý jednou
    expect(documentSheetJobs(d).map((j) => j.doc.name).sort()).toEqual(["Blok", "Celek", "Deska", "Kolík", "Kroužek", "Pouzdro", "Vložka"].sort());
    const csv = [...x.files].find(([n]) => n.endsWith(".csv"));
    const t = csv ? new TextDecoder().decode(csv[1].data) : "";
    expect(t).toMatch(/1;Blok;T-10;2;/);
    expect(t).not.toMatch(/Pouzdro/);
  }, 300_000);

  it("bez výkresu podsestavy je list po podsestavách neúplný; list Kusovník má stejnou úroveň; skript volbu přenese", async () => {
    const x = await run([...ASM, "výkres A3 pohledy přední,horní,iso", "výkres kusovník list", "výkres kusovník podsestavy", "výkres stav"]);
    expect(x.txt).toMatch(/výkres podsestavy: Blok/);
    const d = sheet(x);
    expect(d.drawings!.map((s) => (s.options as Partial<DrawingOptions>).bomLevel)).toEqual(["subs", "subs"]);
    const s = docToScript(d);
    expect(typeof s === "string" ? s : JSON.stringify(s)).toMatch(/kusovník podsestavy/);
    const flat = await run([...ASM, "výkres A3 pohledy přední,horní,iso", "výkres stav"]);
    expect(flat.txt).not.toMatch(/výkres podsestavy:/);
    expect(flat.txt).toMatch(/Pozice: 4 /);
  }, 300_000);

  it("podsestava, která se od kopie liší, se nepřipojí; sestava bez podsestav volbu odmítne", async () => {
    const x = await run([...ASM, 'záložka "Vložka"', "výkres auto", 'vložit "Kolík" v 0 0 30', 'záložka "Celek"', "výkres připojit díly"]);
    expect(x.txt).not.toMatch(/připojeny výkresy podsestav/);
    const y = await run([...ASM.slice(0, 19), "výkres A4", "výkres kusovník podsestavy"]);
    expect(y.errors.map((e) => e.text).join("\n")).toMatch(/sestava nemá podsestavy/);
  }, 300_000);

  it("nadpis řezu na středicí značce rámu se vyřeší posunem pohledů, ne větším formátem", async () => {
    const GROUP = `nový díl "Základna"
kvádr 200 120 25
díra 30 skrz v 40 60
díra 30 skrz v 160 60
materiál 1.0570
nový díl "Pouzdro dolní"
válec 30 25
díra 20 skrz v 0 0
materiál 1.2842
nový díl "Sloupek"
válec 20 120
materiál 1.7131
nový díl "Střižnice"
kvádr 60 40 20
díra 24 skrz v 30 20
materiál 1.2379
nová sestava "Spodní skupina"
vložit "Základna" ukotvit
vložit "Pouzdro dolní" v 40 60 0
vložit "Pouzdro dolní" v 160 60 0
vložit "Sloupek" v 40 60 0
vložit "Sloupek" v 160 60 0
vložit "Střižnice" v 70 40 25`.split("\n");
    const x = await run([...GROUP, "výkres auto", "výkres stav"]);
    expect(x.txt).toMatch(/výkres auto: A4 na výšku, měřítko 1:2/);
    expect(x.txt).toMatch(/Překryvy na listu: 0 /);
  }, 300_000);
});
