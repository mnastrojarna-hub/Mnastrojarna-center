import { describe, expect, it } from "vitest";
import { runReal, texts } from "../w26drobnosti/real-run";

const at = (v: string) => `nový díl "Dvě"\nkvádr 20 20 20\nkvádr 20 20 20 v ${v} nové\nstav`;
describe("KT28-16: překryv těles uvnitř dílu", () => {
  it("dvě tělesa 5 mm v sobě = varování s objemem, dotyk a mezera nic", async () => {
    const bad = texts(await runReal(at("15 0 0"), {})).join?.("\n") ?? "";
    expect(bad).toContain("sahají do sebe");
    expect(bad).toContain("2000 mm³");
    for (const v of ["20 0 0", "30 0 0"]) expect(String(texts(await runReal(at(v), {})))).not.toContain("sahají do sebe");
  }, 60_000);
  it("po odečtení jednoho tělesa od druhého varování není", async () => {
    const r = String(texts(await runReal(`${at("15 0 0").replace("\nstav", "")}\nodečíst 1 2 ponechat\nstav`, {})));
    expect(r).not.toContain("error");
    expect(r).not.toContain("sahají do sebe");
  }, 60_000);
  it("tupý svar T spoje nezasahuje do plechu: objem se nepočítá dvakrát", async () => {
    const r = String(texts(await runReal('nový díl "Svařenec"\nkvádr 200 100 12 v -100 0 0\nkvádr 10 100 80 v -5 0 12 nové\nsvar tupý V 60 hrana E8\nstav', {})));
    expect(r).not.toContain("error");
    expect(r).toContain("Tupý svar");
    expect(r).not.toContain("⚠");
    expect(r).not.toContain("sahají do sebe");
  }, 60_000);
});
