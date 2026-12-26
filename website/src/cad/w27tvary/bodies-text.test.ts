/** TV27-02 až 05 textem přes veřejnou cestu enginu (stejná jako CLI): vložit, umístit, odečíst, pole celé, smazat těleso, skript zpět. */
import { describe, expect, it } from "vitest";
import { engine, type Engine } from "../w25replay/fresh-session";
import { parseAgentText } from "../agent";
import { docToScript } from "../doc-script";
import type { Feature } from "../types";

const T = 240_000;
let E: Engine | null = null;
async function run(lines: string[], ws0?: ReturnType<Engine["newWorkspace"]>) {
  const e = (E ??= await engine(true));
  const ws = ws0 ?? e.newWorkspace();
  const out = e.formatRun(await e.runReport(ws, lines.join("\n"), e.host({})), { protocol: "full" });
  return { out, ws, doc: ws.present() };
}
const bad = (out: string) => out.split("\n").filter((l) => /^✗/.test(l));
const PLATE = ['nový díl "Deska"', "kvádr 60 40 10", "díra 10 skrz v 20 15"];
const PIN = ['nový díl "Čep"', "válec 10 30", "válec 16 5 v 0 0 30"];
const PI = Math.PI;

describe("práce s tělesy textem", () => {
  it("zkouška 2: deska mínus díl posazený do osy, po změně rozměru sedí dál", async () => {
    const a = await run([...PIN, 'nový díl "Blok"', "kvádr 60 40 20", "díra 10 hloubka 8 v 30 20", 'vložit "Čep" v 100 50 3 otočení 20 30 0', "stav"]);
    expect(bad(a.out), a.out).toEqual([]);
    expect(a.doc.features[2]).toMatchObject({ type: "ext", ext: "body.insert", body: "Čep" });
    // čep je aktivní (F1…), blok za ním; válec dříku a válec díry
    const e = E!;
    const k = e.host({}).kernel;
    const t = (await k.topology(a.doc))!;
    const [pin, block] = t.bodies!;
    expect([pin.name, block.name]).toEqual(["Čep", "Těleso 1"]);
    const cyl = (from: number, n: number) => t.faces.filter((f) => f.index >= from && f.index < from + n && !f.planar).sort((x, y) => (y.area ?? 0) - (x.area ?? 0))[0].index + 1;
    const [fa, fb] = [cyl(pin.faceStart, pin.faceCount), cyl(block.faceStart, block.faceCount)];
    const b = await run([`umístit "Čep" F${fa} k F${fb}`, 'odečíst 1 "Čep" vůle 0,1', "stav"], a.ws);
    expect(bad(b.out), b.out).toEqual([]);
    const place = b.doc.features[3] as Extract<Feature, { type: "ext" }>;
    expect(place.data).toMatchObject({ body: "Čep", pairs: [{ a: { kind: "face", body: "Čep", sig: { t: "CYLINDRE" } }, b: { kind: "face", body: "Těleso 1", sig: { t: "CYLINDRE" } } }] });
    expect(b.doc.features[4]).toMatchObject({ type: "combine", target: "Těleso 1", tool: "Čep", op: "cut", clearance: 0.1, keepTool: false });
    const c = await run(["upravit \"Kvádr 1\" size=80;40;20", "stav"], b.ws);
    expect(bad(c.out), c.out).toEqual([]);
    // skript zpět dá tytéž prvky
    const s = docToScript(c.doc);
    const text = typeof s === "string" ? s : (s as { text: string }).text;
    const back = await run(text.split("\n"));
    expect(bad(back.out), text + back.out).toEqual([]);
    expect(back.doc.features.map((f) => f.type)).toEqual(c.doc.features.map((f) => f.type));
  }, T);
  it("normálie jako těleso, díl sám do sebe, neznámý díl, změna zdroje se nabídne", async () => {
    const a = await run([...PIN, ...PLATE, 'vložit "Čep" jako "Kolík"', 'vložit "šroub M8x30" v 40 20 0', 'záložka "Čep"', 'upravit "Válec 1" radius=6', 'záložka "Deska"', "těleso aktualizovat", "těleso aktualizovat"]);
    expect(bad(a.out), a.out).toEqual([]);
    expect(a.doc.features.slice(2).map((f) => f.body)).toEqual(["Kolík", expect.stringMatching(/M8/)]);
    expect(a.out).toMatch(/vložené díly aktualizovány: „Čep“/);
    expect(a.out).toMatch(/není co aktualizovat/);
    const b = await run(['vložit "Deska"', 'vložit "Nic takového"', 'umístit "Čep" F1', "umístit F1 k F2"], a.ws);
    expect(bad(b.out)).toHaveLength(4);
    expect(b.out).toMatch(/sám do sebe/);
    expect(b.out).toMatch(/ani v knihovně normálií/);
  }, T);
  it("pole celého tělesa s vynecháním, smazání těles i aktivního", async () => {
    const a = await run(['nový díl "D"', "kvádr 10 10 10", "díra 4 skrz v 5 5", "pole celé 4 rozteč 20 směr X vynechat 2", "válec 6 30 v 0 60 0 nové", "smazat těleso 2", "stav"]);
    expect(bad(a.out), a.out).toEqual([]);
    expect(a.doc.features[2]).toMatchObject({ type: "pattern", featureIds: ["$body"], skip: [2], count: 4 });
    const v = (await E!.host({}).kernel.topology(a.doc))!.metrics.volume;
    expect(v).toBeCloseTo(3 * (1000 - PI * 40), 1);
  }, T);
  it("en / de a chybné zápisy", () => {
    const f = (t: string) => (parseAgentText(t).ops[0] as { feature: Feature }).feature;
    expect(f('place "Pin" F3 onto F12 offset 2 reverse')).toMatchObject({ ext: "body.place", data: { body: "Pin", pairs: [{ a: { index: 2 }, b: { index: 11 }, offset: 2, flip: true }] } });
    expect(f("platzieren 2 E4 an E9 drehen 45")).toMatchObject({ data: { body: "Těleso 2", turn: 45, pairs: [{ a: { kind: "edge", index: 3 }, b: { kind: "edge", index: 8 } }] } });
    expect(f("subtract 1 2 clearance 0.1 keep")).toMatchObject({ op: "cut", clearance: 0.1, keepTool: true });
    expect(f("delete body 2")).toMatchObject({ ext: "body.delete", data: { body: "Těleso 2" } });
    expect(f("pattern whole 3 spacing 20 direction X skip 1")).toMatchObject({ featureId: "$body", skip: [1], count: 3 });
    for (const [t, re] of [["umístit 2 F1 k", /chybí druhá plocha/], ["umístit 2", /nejdřív dvojice/], ["odečíst 1", /dvě tělesa/], ["odečíst 1 2 vůle", /kladné číslo/], ["odečíst 1 2 vůle -1", /kladné číslo/], ["umístit 2 F0 k F1", /začínají 1/]] as const) expect(parseAgentText(t).errors[0]?.message, t).toMatch(re);
  });

  it("česky, anglicky a německy stejný výsledek; pole hlásí středy kusů pro značky v modelu", async () => {
    const base = ["kvádr 40 40 20", "válec 20 30 v 80 0 0 nové"];
    const vol = async (l: string) => {
      const r = await run([...base, l, "stav"]);
      expect(bad(r.out), l + r.out).toEqual([]);
      return r.out.match(/objem [\d ,\s]+cm³/)?.[0];
    };
    for (const [cs, en, de] of [
      ["umístit 2 F3 k F9", "place 2 F3 at F9", "platzieren 2 F3 an F9"],
      ["odečíst 1 2 vůle 0,1", "subtract 1 2 clearance 0.1", "abziehen 1 2 spiel 0,1"],
      ["pole celé 3 rozteč 50 vynechat 1", "pattern whole 3 spacing 50 skip 1", "muster ganz 3 abstand 50 auslassen 1"],
      ["smazat těleso 1", "delete body 1", "löschen körper 1"],
    ]) {
      const a = await vol(cs);
      expect(await vol(en), en).toBe(a);
      expect(await vol(de), de).toBe(a);
    }
    const p = await run(["válec 20 10", "pole celé 3 rozteč 30 směr X vynechat 1"]);
    const st = (await E!.host({}).kernel.build(p.doc)).status!.at(-1)!;
    expect(st.info).toBeUndefined();
    const spots = (st.data as { spots: { i: number; p: number[] }[] }).spots;
    expect(spots.map((s) => s.i)).toEqual([0, 1, 2]);
    expect(spots.map((s) => Math.round(s.p[0]))).toEqual([0, 30, 60]);
  }, T);
});
