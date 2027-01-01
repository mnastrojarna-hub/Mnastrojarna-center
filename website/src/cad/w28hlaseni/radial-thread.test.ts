/** LT28-19 (podvozek): šrouby v závitech vrtaných z boku do náboje a rozmnožených kolem osy jsou závitový spoj, ne kolize. */
import { describe, expect, it } from "vitest";
import { runReal } from "../w26drobnosti/real-run";
import { isFastener } from "../w26vykres/uncut";

const clash = (r: Awaited<ReturnType<typeof runReal>>) => r.entries.filter((e) => e.code?.startsWith("clash.")).map((e) => `${e.code} ${e.text}`);
/** trubka Ø120/Ø90 podél X, tři závity M8 zvenku po 120°; druhý šroub je na místě rozmnožené díry */
const ring = (hole: string, second: string) => `nový díl "Náboj"
trubka 120 90 60 osa X
${hole}
pole kruhové 3 osa X
normálie ISO 4762 M8x12
nová sestava "S"
vložit "Náboj" v 0 0 0 ukotvit
vložit "Šroub M8×12 ISO 4762" v 30 0 60
vložit "Šroub M8×12 ISO 4762" v ${second} otočení 240 0 0
kolize`;
const y = (60 * Math.sin((2 * Math.PI) / 3)).toFixed(6);

describe("závit z boku náboje v kruhovém poli", () => {
  it("původní i rozmnožený šroub = clash.thread", async () => {
    const c = clash(await runReal(ring("díra závit M8 skrz v 30 0 60", `30 ${y} -30`)));
    expect(c.some((t) => /^clash\.real/.test(t)), c.join("\n")).toBe(false);
    expect(c.some((t) => /^clash\.thread.*2×/.test(t)), c.join("\n")).toBe(true);
  }, 120_000);
  it("hladká menší díra zůstane hlášená a šroub mimo díru je skutečná kolize", async () => {
    const plain = clash(await runReal(ring("díra 6,8 skrz v 30 0 60", `30 ${y} -30`)));
    expect(plain.some((t) => /^clash\.(real|undetermined)/.test(t)), plain.join("\n")).toBe(true);
    const off = clash(await runReal(ring("díra závit M8 skrz v 30 0 60", `45 ${y} -30`)));
    expect(off.some((t) => /^clash\.real/.test(t)), off.join("\n")).toBe(true);
  }, 120_000);
});

describe("součást, která se v řezu neřeže, podle hlavního slova názvu", () => {
  it("válec s čepy, držák šroubu a klínová řemenice se řežou; šroub, podložka pod hlavou a pero ne", () => {
    for (const n of ["Vnější válec s čepy", "Držák šroubu", "Klínová řemenice SPZ", "Šroubení G1/4", "Objímka kolíků", "Housing with bolts", "Platte mit Schrauben"]) expect(isFastener(n), n).toBe(false);
    for (const n of ["Šroub M8×20 ISO 4762", "Podložka pod hlavou", "Čep vahadla", "Vodicí čep", "Klín 6x6x20", "Pero 8x7x30", "Matice M16 ISO 4032", "Hex bolt M8", "Kolík 6 m6"]) expect(isFastener(n), n).toBe(true);
  });
});
