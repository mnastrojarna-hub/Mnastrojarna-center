/** VE28-02: zkratky pro překreslení okna dávají totéž co úplný výpočet */
import * as THREE from "three";
import { expect, it } from "vitest";
import { setBounds } from "../../components/cad/w28pamet-bounds";
import { allColored } from "../asm-color";
import { emptyDoc, type AsmComponent, type CadDoc } from "../types";
import { isBigAsm } from "../w26vykon/asm-jobs";
import { assumedDensityParts } from "../w26vykres/asm-mass";

const part = (name: string, more: object = {}) => ({ ...emptyDoc(name), features: [{ id: "b", name: "Kvádr", type: "box", size: [10, 20, 5], position: [0, 0, 0], centered: false, mode: "new" }], ...more }) as unknown as CadDoc;
const comp = (id: string, doc: CadDoc, more: object = {}) => ({ id, name: doc.name, source: { kind: doc.kind === "assembly" ? "asm" : "part", doc }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] }, ...more }) as unknown as AsmComponent;
const asm = (components: AsmComponent[]) => ({ ...emptyDoc("S"), kind: "assembly", components }) as unknown as CadDoc;

it("velká sestava podle viditelných kusů i v podsestavách; skryté se nepočítají", () => {
  const p = part("A");
  const n = (k: number, more: object = {}) => Array.from({ length: k }, (_, i) => comp(`c${i}`, p, more));
  expect(isBigAsm(asm(n(299)))).toBe(false);
  expect(isBigAsm(asm(n(300)))).toBe(true);
  expect(isBigAsm(asm(n(400, { hidden: true })))).toBe(false);
  const sub = asm(n(100));
  expect(isBigAsm(asm([comp("a", sub), comp("b", sub), comp("c", sub)]))).toBe(true);
  expect(isBigAsm(asm([comp("a", sub), comp("b", sub), comp("c", sub, { hidden: true })]))).toBe(false);
});

it("předpokládaná hustota: každý díl jednou, i když se opakuje a jméno se shoduje s potvrzeným", () => {
  const [ok, open] = [part("Čep"), part("Deska", { material: "nerez", materialName: "XYZ-77" })];
  const twin = part("Čep", { material: "nerez", materialName: "XYZ-77" });
  expect(assumedDensityParts(asm([comp("1", ok), comp("2", open), comp("3", open), comp("4", ok)]))).toEqual(["Deska"]);
  expect(assumedDensityParts(asm([comp("1", ok), comp("2", twin), comp("3", asm([comp("x", open)]))]))).toEqual(["Čep", "Deska"]);
});

it("barva komponent: zkratka podle první komponenty nemění odpověď", () => {
  const p = part("A");
  const d = asm([comp("a", p, { color: "#AA0000" }), comp("b", p, { color: "#aa0000" }), comp("c", p, { color: "#00aa00" })]);
  expect(allColored(d, ["a", "b"], "#aa0000")).toBe(true);
  expect(allColored(d, ["a", "b", "c"], "#aa0000")).toBe(false);
  expect(allColored(d, ["c"], "#aa0000")).toBe(false);
  expect(allColored(d, ["není", "a"], "#aa0000")).toBe(true);
  expect(allColored(d, [], "#aa0000")).toBe(false);
});

it("obálka sítě z paměti = spočítaná; změna geometrie okna paměť nepoškodí", () => {
  const v = Float32Array.from({ length: 300 }, (_, i) => Math.sin(i * 7.3) * 50);
  const make = () => new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(v, 3));
  const [a, b, c] = [make(), make(), make()];
  c.computeBoundingSphere();
  c.computeBoundingBox();
  setBounds(a, v);
  a.boundingSphere!.radius = 1;
  a.boundingBox!.makeEmpty();
  setBounds(b, v);
  expect(b.boundingSphere).toEqual(c.boundingSphere);
  expect(b.boundingBox).toEqual(c.boundingBox);
});
