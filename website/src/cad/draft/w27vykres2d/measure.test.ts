/** Měření jedním klepnutím (DD27-04): hodnoty proti ručnímu výpočtu, text pro agenty a kóta z výsledku. */
import { describe, expect, it } from "vitest";
import "../index";
import { runScript } from "../commands";
import { newDraftModel } from "../doc";
import { sessionFor } from "../session";
import type { Measurement } from "./measure";

const plate = "hladina nová OSY barva 1 typ CENTER2; obdélník zaoblení 10 0,0 120,80; kružnice 60,40 průměr 30; hladina aktuální OSY; čára 60,-5 60,85; čára -5,40 125,40; hladina aktuální 0; čára 0,100 30,140; čára 0,110 30,110; čára 0,125 90,125";
const base = () => {
  const m = newDraftModel({ units: "mm" });
  return runScript(m, sessionFor(m), plate).model;
};
const meas = (cmd: string, m = base()) => {
  const r = runScript(m, sessionFor(m), cmd).results.at(-1)!;
  expect(r.error, cmd).toBeUndefined();
  return r.data!.measurements as Measurement[];
};

describe("změřit", () => {
  it("úsek obrysu, díra, roh, dva body, kolmá vzdálenost", () => {
    const [len] = meas("změřit e1@60,0");
    expect(len.kind).toBe("length");
    expect(len.value).toBeCloseTo(100, 9); // rovná část mezi rohy R10
    expect(len.rows.find(([k]) => k === "plocha")![1]).toBe(`${String(Math.round((9600 - (4 - Math.PI) * 100) * 100) / 100).replace(".", ",")} mm²`);
    const [dia] = meas("změřit e2@75,40");
    expect([dia.kind, dia.value, dia.text]).toEqual(["diameter", 30, "Ø 30 mm"]);
    const [rad] = meas("změřit e1@2.9289,2.9289");
    expect(rad.text).toBe("R 10 mm");
    const [d] = meas("změřit 0,0 30,40");
    expect(d.value).toBeCloseTo(50, 9);
    expect(d.rows.map((r) => r[1])).toEqual(["30 mm", "40 mm", "53,13°"]);
    const [perp] = meas("změřit 60,40 e1@60,0");
    expect(perp.value).toBeCloseTo(40, 9);
  });
  it("dvě čáry: rozteč rovnoběžných, úhel ostatních; volby úhel a plocha", () => {
    const two = meas("změřit e6 e7");
    expect(two[1].kind).toBe("gap");
    expect(two[1].value).toBeCloseTo(15, 9);
    const [ang] = meas("změřit úhel e5 e6");
    expect(ang.value).toBeCloseTo((Math.atan2(40, 30) * 180) / Math.PI, 9);
    // osy přes desku plochu nedělí, díra se odečte
    const [ar] = meas("změřit plocha 20,20");
    expect(ar.value).toBeCloseTo(9600 - (4 - Math.PI) * 100 - Math.PI * 225, 6);
  });
  it("výsledek jde rovnou změnit na kótu", () => {
    const m = base();
    for (const [cmd, at, val] of [["změřit e1@60,0", "60,-15", 100], ["změřit e2@75,40", "90,60", 30], ["změřit 0,0 30,40", "30,10", 50], ["změřit úhel e5 e6", "30,122", 53.1301]] as const) {
      const d = meas(cmd, m)[0].dim!;
      const r = runScript(m, sessionFor(m), `${d.cmd} ${d.pre.join(" ")} ${at}`).results[0];
      expect(r.error, cmd).toBeUndefined();
      expect(r.data!.measurement as number).toBeCloseTo(val, 3);
    }
  });
  it("přepsaná kóta: ukáže skutečnou míru a upozorní", () => {
    const m = base();
    const r = runScript(m, sessionFor(m), "kóta 0,0 100,0 50,-15");
    expect(r.results[0].error).toBeUndefined();
    const id = r.results[0].created[0];
    const r2 = runScript(r.model, sessionFor(r.model), `nastavit ${id} text 101; změřit ${id}`);
    const x = r2.results.at(-1)!.data!.measurement as Measurement;
    expect(x.value).toBeCloseTo(100, 9);
    expect(x.warn).toBeTruthy();
  });
});
