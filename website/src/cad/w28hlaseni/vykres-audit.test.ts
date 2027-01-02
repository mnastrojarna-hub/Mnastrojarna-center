/** Vlna 28, audit AU28-05 až 25: konce s poloměrem, závity po celé délce, strany děr, rady a poznámky (vlastní geometrie). */
import { describe, expect, it } from "vitest";
import type { DrawingAnnotation, DrawingDoc } from "../types";
import { markedArcs } from "../drawing-centers";
import { textBox } from "../drawing-symbols";
import { formatRun } from "../engine/run-protocol";
import { hatchGaps } from "./hatch-gap";
import { testKit } from "../w26vykres/testkit";

const HEAD = (n: string) => [`nový díl "${n}"`, "materiál C45"];
const STAMP = 'výkres razítko číslo="T-1" kreslil="AI"';
const AUTO = [STAMP, "výkres auto", "výkres stav vše", "výkres dokótovat", "výkres stav vše", "výkres export pdf"];
const BAD = /dims-incomplete|dim-duplicate|dim-chain-closed|arc-center|drawing\.warning|notes-sheet/;

describe("výkres: audit vlny 28", async () => {
  const run = await testKit();
  const sheet = async (lines: string[]) => {
    const x = await run(lines);
    const anns = (x.doc.drawings as DrawingDoc[])[0].annotations;
    const bad = x.r.entries.filter((e) => e.level !== "note" && BAD.test(e.code ?? "")).map((e) => `${e.code} ${e.text}`);
    return { ...x, anns, bad, calls: anns.flatMap((a) => (a.type === "callout" ? a.lines : [])), all: x.r.entries.map((e) => e.text).join("\n") };
  };
  const clean = (x: { errors: unknown[]; bad: string[] }) => {
    expect(x.errors).toEqual([]);
    expect(x.bad).toEqual([]);
  };
  /** kolik kusů prvku popisy listu udávají dohromady */
  const count = (calls: readonly string[], re: RegExp) => calls.filter((t) => re.test(t)).reduce((n, t) => n + Number(/^(\d+)×/.exec(t)?.[1] ?? 1), 0);

  for (const [name, lines] of [
    ["oko s dírou (R35 u lineární 35)", ["kvádr 70 90 20", "válec 70 20 v 35 90 0", "díra 20 skrz v 35 90 20"]],
    ["táhlo se dvěma oky", ["kvádr 70 90 20", "válec 70 20 v 35 90 0", "válec 70 20 v 35 0 0", "díra 20 skrz v 35 90 20", "díra 20 skrz v 35 0 20"]],
    ["výseč 60°", ["skica XY: čára 0 0 40 0; oblouk 40 0 34.641 20 20 34.641; čára 20 34.641 0 0", "vysunout 12"]],
    ["čtvrtkruh", ["válec 60 20", "kvádr 80 40 40 v -40 -40 -5 odebrat", "kvádr 40 80 40 v -40 -40 -5 odebrat"]],
    ["pánev", ["válec 70 30", "válec 50 40 v 0 0 -5 odebrat", "kvádr 100 50 50 v -50 -50 -5 odebrat"]],
    ["víko s lištou", ["válec 70 20", "kvádr 100 35 10 v -50 0 20", "kvádr 200 100 60 v -100 -100 -10 odebrat"]],
  ] as const)
    it(`AU28-05 ${name}: poloměr a výška si neodporují`, async () => clean(await sheet([...HEAD("Díl"), ...lines, ...AUTO])), 240_000);

  it("AU28-06 vnější závit po celé délce drží označení, i modelovaný", async () => {
    for (const m of ["", " modelovaný"]) {
      const x = await sheet([...HEAD("Kolík"), "válec 8 25", `závit M8 délka 25${m}`, ...AUTO]);
      clean(x);
      expect(x.anns.filter((a) => a.type === "dim" && a.prefix === "M").length).toBe(1);
    }
  }, 240_000);

  it("AU28-06 šikmý M14×1,25 má označení v pomocném pohledu – přidaném automatem i ručně, slepý i skrz", async () => {
    for (const hole of ["hloubka 19", "skrz"]) {
      const PART = [...HEAD("Kostka"), "kvádr 90 60 40", `díra závit M14x1.25 ${hole} v 45 30 40 směr 0.5 0 -0.8660254`, STAMP];
      for (const draw of [["výkres auto"], ["výkres A2 měřítko 1:1 pohledy přední,horní", "výkres pohled pomocný směr -0.5 0 0.8660254", "výkres dokótovat"]]) {
        const x = await sheet([...PART, ...draw, "výkres stav vše", "výkres export pdf"]);
        clean(x);
        const m = x.anns.filter((a) => a.type === "callout" && /^M14×1,25/.test(a.lines[0]));
        expect(m.map((a) => a.view)).toEqual([expect.stringMatching(/^aux/)]);
        expect(x.calls.filter((t) => /Ø14|M14(?!×1,25)/.test(t))).toEqual([]);
      }
    }
  }, 480_000);

  it("AU28-07 závity kolem osy u sraženého čela jsou v pohledu vidět a list nemá planou radu", async () => {
    const x = await sheet([...HEAD("Příruba"), "válec 80 30", "díra 30 skrz v 0 0 30", "díra závit M6 hloubka 14 v 28 0 30", "pole kruhové 6 osa Z", "díra závit M5 skrz v 0 -40 15 směr 0 1 0", "zkosit 1 hrany horní", ...AUTO]);
    clean(x);
    expect(x.all).not.toMatch(/bez tenké 3\/4|výkres přepočítat/);
  }, 240_000);
  it("AU28-07 řez nemá osu v plném materiálu, šikmý závit má úhel a dvě stejné díry ze dvou stran dva popisy", async () => {
    const x = await sheet([...HEAD("Kostka"), "kvádr 120 80 50", "díra závit M12 hloubka 25 v 20 20 50", "díra závit M12 hloubka 25 v 100 60 50", "díra 8 skrz v 20 60 50", "díra 8 skrz v 100 20 50", "díra 10 hloubka 90 v 0 40 25 směr 1 0 0",
      "díra 10 hloubka 25 v 60 0 25 směr 0 1 0", "díra závit M14x1.25 hloubka 19 v 60 60 50 směr 0.5 0 -0.8660254", ...AUTO]);
    clean(x);
    expect(x.all).not.toMatch(/osa v plném materiálu/);
    expect(x.calls.filter((t) => /^Ø10 /.test(t)).sort()).toEqual(["Ø10 ↧25", "Ø10 ↧90"]);
    expect(x.calls.filter((t) => /^M14×1,25/.test(t)).length).toBe(1);
  }, 240_000);

  it("AU28-08 malá koule s poznámkou a dva listy jednoho dílu projdou, prázdná maketa s textem ne", async () => {
    const ball = await sheet([...HEAD("Koule"), "koule 5.2", STAMP, "výkres auto", 'výkres poznámka "Pracovní návrh"', "výkres export pdf"]);
    clean(ball);
    const two = await sheet([...HEAD("Blok"), "kvádr 60 40 20", "díra 8 skrz v 20 20", STAMP, "výkres auto", 'výkres poznámka "Tolerance jsou návrhový odhad"', 'výkres poznámka přidat "Odmastit"', "výkres nový A4", "výkres auto", "výkres stav vše", "výkres export pdf"]);
    clean(two);
    const mock = await sheet([...HEAD("Maketa"), "kvádr 1 1 1", "výkres nový A4", "výkres pohledy izometrie", 'výkres poznámka "Převodovka\\npoz. 1 skříň 200×120\\npoz. 2 hřídel Ø40\\npoz. 3 kolo z=20\\npoz. 4 víko"', "výkres export pdf"]);
    expect(mock.errors.length + mock.bad.length).toBeGreaterThan(0);
  }, 240_000);

  it("AU28-21 zahloubení a závity ve dvou protilehlých čelech: počty se nepůlí ani nedvojí", async () => {
    const pair = (y: number) => [`díra 52 hloubka 15 dno ploché v 0 ${y} 50 směr 1 0 0`, `díra 52 hloubka 15 dno ploché v 200 ${y} 50 směr -1 0 0`, `díra 30 skrz v 0 ${y} 50 směr 1 0 0`];
    const x = await sheet([...HEAD("Ložiska"), "kvádr 200 220 100", ...pair(60), ...pair(160), "díra závit M8 hloubka 15 v 0 110 50 směr 1 0 0", "díra závit M8 hloubka 15 v 200 110 50 směr -1 0 0", ...AUTO]);
    clean(x);
    expect([count(x.calls, /Ø52/), count(x.calls, /M8/), count(x.calls, /Ø30/)]).toEqual([4, 2, 2]);
  }, 240_000);
  it("AU28-21 průchozí díra viditelná ve dvou pohledech má jeden popis", async () => {
    const x = await sheet([...HEAD("Deska"), "kvádr 80 60 30", "díra 10 skrz v 20 20 v 60 40", STAMP, "výkres A3 měřítko 1:1 pohledy přední,horní,spodní", "výkres dokótovat", "výkres stav vše", "výkres export pdf"]);
    clean(x);
    expect(count(x.calls, /Ø10/)).toBe(2);
  }, 240_000);

  it("AU28-22 a 25: věta o odhadu smí být, údaj razítka ne; přepsaná poznámka se ohlásí i s příkazem", async () => {
    const base = [...HEAD("Blok"), "kvádr 60 40 20", STAMP, "výkres auto"];
    for (const t of ["Tolerance jsou návrhový odhad", "Tolerance a uložení odhadnuty – k ověření", "PRACOVNÍ NÁVRH"]) expect((await sheet([...base, `výkres poznámka "${t}"`])).errors).toEqual([]);
    expect((await sheet([...base, 'výkres poznámka "Tolerance ISO 2768-f"'])).errors.length).toBe(1);
    const x = await sheet([...base, 'výkres poznámka "Odmastit"', 'výkres poznámka "Konzervovat olejem"']);
    expect(x.all).toMatch(/nahrazuje „Odmastit“.*výkres poznámka přidat "Odmastit"/);
    const both = await sheet([...base, 'výkres poznámka "Odmastit"', 'výkres poznámka "Konzervovat olejem"', 'výkres poznámka přidat "Odmastit"']);
    expect(both.all).not.toMatch(/přidat "Odmastit"[^]*nahrazuje „Konzervovat/);
  }, 240_000);

  const PLATE = [...HEAD("Deska"), "kvádr 80 60 20", "díra 10 skrz v 20 20", "díra 6 skrz v 60 40", STAMP, "výkres A3 měřítko 1:1 pohledy přední,horní", "výkres kóta průměr pohled horní střed 20 20", "výkres tolerance a10 H7", "výkres kóta vodorovně pohled horní 0 0 20 20"];
  const offers = (t: string) => [...new Set([...t.matchAll(/výkres kóta [^;·:…]*? místo a\d+/g)].map((m) => m[0]))];
  it("AU28-09 změněný průměr převezme kóta sama i s tolerancí", async () => {
    const x = await sheet([...PLATE, 'upravit "Díra 1" diameter=12', "výkres přepočítat", "výkres stav vše"]);
    expect(x.errors).toEqual([]);
    expect(x.anns.find((a) => a.type === "dim" && a.kind === "diameter")).toMatchObject({ r: 6, tolerance: expect.anything() });
  }, 240_000);
  it("AU28-09 kóta smazané díry a uříznutého rohu nabídne novou geometrii; příkaz z hlášení kótu připojí s číslem z modelu", async () => {
    for (const change of [['smazat "Díra 1"', "díra 14 skrz v 24 22"], ["zkosit 5 hrany svislé"]]) {
      const x = await sheet([...PLATE, ...change, "výkres přepočítat"]);
      const cmds = offers(x.all);
      expect(cmds.length).toBeGreaterThan(0);
      // každá kóta: první (nejpravděpodobnější) nabídka
      const first = [...new Map([...cmds].reverse().map((c) => [/a\d+$/.exec(c)![0], c])).values()];
      const y = await sheet([...PLATE, ...change, "výkres přepočítat", ...first, "výkres stav vše"]);
      expect(y.errors).toEqual([]);
      expect(y.r.entries.filter((e) => e.code === "drawing.dim-detached" && e.line === y.r.entries.at(-1)!.line)).toEqual([]);
      expect(y.anns.filter((a) => a.type === "dim" && a.text)).toEqual([]);
      if (change.length > 1) expect(y.anns.find((a) => a.type === "dim" && a.kind === "diameter")).toMatchObject({ r: 7, tolerance: expect.anything() });
    }
  }, 240_000);
  it("AU28-09, 25 příkaz opravy je celý i ve stručném protokolu (jediné, co čte asistent za odkazem)", async () => {
    const x = await sheet([...PLATE, "výkres smazat a5", 'smazat "Díra 1"', "díra 14 skrz v 24 22", "výkres přepočítat"]);
    const cmds = offers(formatRun(x.r, { protocol: "short" }));
    expect(cmds.map((c) => /a\d+$/.exec(c)![0]).length).toBe(2);
    for (const c of cmds) expect(x.all).toContain(c);
    const y = await sheet([...HEAD("Blok"), "kvádr 60 40 20", STAMP, "výkres auto", 'výkres poznámka "Odmastit"', 'výkres poznámka "Konzervovat olejem"']);
    expect(formatRun(y.r, { protocol: "short" })).toMatch(/drawing\.note-replaced .*nahrazuje „Odmastit“.*výkres poznámka přidat "Odmastit"/);
  }, 240_000);
  it("AU28-23 duplicita má číslo kóty, pohled i příkaz, který ji odstraní", async () => {
    const x = await sheet([...PLATE, "výkres stav vše"]);
    const t = x.r.entries.find((e) => e.code === "drawing.dim-duplicate")!.text;
    expect(t).toMatch(/a\d+ .*\[pohled horní\]/);
    const cmd = /výkres (?:smazat|upravit) a\d+(?: pomocná=ano)?/.exec(t)![0];
    const y = await sheet([...PLATE, cmd, "výkres stav vše"]);
    expect(y.errors).toEqual([]);
    expect(y.r.entries.filter((e) => e.code === "drawing.dim-duplicate")).toEqual([]);
  }, 240_000);

  it("kapsa zespodu desky: výkres ji ukáže a okótuje v pohledu zespodu, kapsy z obou stran v obou pohledech", async () => {
    const POCKET = [...HEAD("Deska"), "kvádr 80 50 10", "díra 8 skrz v 20 20", "skica XY: obdélník 20 10 roh 50 20", "vysunout 3 odebrat"];
    const views = (x: { doc: { drawings?: DrawingDoc[] } }) => Object.entries((x.doc.drawings![0].options as { views: Record<string, boolean> }).views).filter(([, on]) => on).map(([k]) => k).sort();
    const one = await sheet([...POCKET, ...AUTO]);
    clean(one);
    expect(views(one)).toEqual(["bottom", "front", "iso"]);
    expect(one.anns.filter((a) => a.type === "callout" && a.view === "bottom" && a.lines.includes("↧3")).length).toBe(1);
    const two = await sheet([...POCKET, "skica XY odsazení 7: obdélník 12 8 roh 25 5", "vysunout 3 odebrat", ...AUTO]);
    clean(two);
    expect(views(two)).toEqual(expect.arrayContaining(["bottom", "top"]));
    // stejně hluboké kapsy: každá má svou hloubku ve svém pohledu a v řezu nevisí kóta na hraně, kterou řez neukazuje
    expect(two.anns.filter((x) => x.type === "callout" && x.lines.includes("↧3")).map((x) => x.view).sort()).toEqual(["bottom", "top"]);
    expect(two.anns.filter((x) => x.type === "dim" && x.view === "front").length).toBe(1);
  }, 240_000);

  it("dutina uzavřená v dílu: kóty jdou do řezů, kde jsou její hrany vidět", async () => {
    const x = await sheet([...HEAD("Schránka"), "skica XZ odsazení -45: čára 0 0 70 0 70 50 25 50 0 25 uzavřít", "vysunout 90", "skica XZ odsazení -37: čára 5 5 65 5 65 45 28 45 5 23 uzavřít", "vysunout 74 odebrat", ...AUTO]);
    clean(x);
    // délka dutiny (82) a stěna (8) leží v řezu, ne v pohledu zvenku, kde dutina není vidět
    const at = (n: number) => x.anns.flatMap((a) => (a.type === "dim" && "a" in a && (a.kind === "horizontal" || a.kind === "vertical") && Math.abs(Math.abs(a.kind === "vertical" ? a.a[1] - a.b[1] : a.a[0] - a.b[0]) - n) < 0.01 ? [a.view] : []));
    for (const n of [8, 82]) expect(at(n).map((v) => /^(cut|section)/.test(v))).toEqual([true]);
  }, 240_000);

  it("šikmá radiální díra na hřídeli má úhel osy i polohu po délce, bez odvozené kóty k oblému povrchu", async () => {
    const x = await sheet([...HEAD("Hřídel"), "válec 36 110 osa X", "díra 5 hloubka 11 v 45 12.7279 12.7279 směr 0 -1 -1", STAMP, "výkres auto", "výkres stav vše", "výkres export pdf"]);
    clean(x);
    const d = x.anns.filter((a) => a.type === "dim");
    expect(d.filter((a) => a.kind === "angle").length).toBe(1);
    const len = d.flatMap((a) => (a.kind === "horizontal" || a.kind === "vertical" ? [Math.abs(a.kind === "horizontal" ? a.a[0] - a.b[0] : a.a[1] - a.b[1])] : []));
    expect(len.some((v) => Math.abs(v - 45) < 0.01)).toBe(true);
    expect(len.some((v) => Math.abs(v - 12.728) < 0.01)).toBe(false);
  }, 240_000);

  it("drážka na hřídeli s příčnými dírami: poloha jejího konce se doplní sama", async () => {
    const x = await sheet([...HEAD("Hřídel"), "válec 40 120 osa X", "díra 8 hloubka 15 v 40 0 20", "díra 6 skrz v 80 20 0 směr 0 -1 0", "kvádr 30 8 8 v 5 -4 14 odebrat", ...AUTO]);
    clean(x);
    expect(x.all).not.toMatch(/navržená kóta položku nesplnila/);
  }, 240_000);

  it("výseč: střed oblouku je roh obrysu – žádná osa navíc; oblouk mimo roh značku má", () => {
    const L = (a: [number, number], b: [number, number]) => ({ t: "line" as const, a, b });
    const arc = { t: "arc" as const, c: [0, 0] as [number, number], r: 40, a0: -Math.PI / 3, da: Math.PI / 3 };
    const top: [number, number] = [20, -20 * Math.sqrt(3)];
    expect(markedArcs([arc, L([0, 0], [40, 0]), L(top, [0, 0])])).toEqual([]);
    expect(markedArcs([arc, L([5, 0], [40, 0]), L(top, [5, 0])]).length).toBe(1);
  });

  it("šrafy se v místě čísla přeruší, sklopený průřez a ostatní čáry zůstanou", () => {
    const line = (layer: "hatch" | "visible", rev?: true) => ({ layer, pts: [[0, 0], [20, 20]] as [number, number][], ...(rev ? { rev } : {}) });
    const t = { x: 10, y: 11, s: "8", size: 3.5, anchor: "middle" as const, layer: "dim" as const };
    const r = hatchGaps([line("hatch"), line("visible"), line("hatch", true)], [t]);
    expect(r.map((p) => p.layer)).toEqual(["hatch", "hatch", "visible", "hatch"]);
    const b = textBox(t);
    for (const p of r.slice(0, 2)) for (const [x, y] of p.pts) expect(x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1).toBe(false);
    const far = [line("hatch")];
    expect(hatchGaps(far, [{ ...t, x: 90 }])).toBe(far);
  });
});
