/** AU28-03, 04, 28, 29: co rozhraní řekne – rozsah platnosti, jméno souboru × dokumentu, skutečný úběr díry, náhled dílu. */
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "../engine/memory-workspace";
import { stateText } from "../drawing-outgate";
import { realKernel, runReal, texts } from "../w26drobnosti/real-run";

beforeAll(() => realKernel());

describe("audit rozhraní", () => {
  it("vložit najde díl i podle jména uloženého souboru a řekne to", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReal('nový díl "Čep A"\nválec 10 20\nuložit cep_finalni\nnová sestava "Celek"\nvložit "cep_finalni" v 0 0 0 ukotvit', {}, ws);
    const t = texts(r).join("\n");
    expect(t).toMatch(/„cep_finalni“ je jméno souboru – vkládá se dokument „Čep A“/);
    expect(ws.present().components).toHaveLength(1);
  }, 120_000);

  it("díra zadaná uvnitř materiálu řekne, kde úběr doopravdy začíná", async () => {
    const r = await runReal('nový díl "Kostka"\nkvádr 40 40 40 v 0 0 0\ndíra 10 hloubka 10 v 0 0 20', {}, new MemoryWorkspace());
    expect(texts(r).join("\n")).toMatch(/Skutečný úběr začíná v bodě \[0; 0; (2[1-9]|3\d)/);
  }, 120_000);

  it("neúplný výkres dílu: výrobní PDF ne, kontrolní náhled se seznamem ano", async () => {
    const ws = new MemoryWorkspace();
    const r = await runReal('nový díl "Deska"\nmateriál S235\nkvádr 60 40 10 v 0 0 0\ndíra 8 skrz v 15 10 10\nvýkres auto\nvýkres smazat a1 a2\nvýkres náhled kontrolní "Deska"', {}, ws);
    const t = texts(r).join("\n");
    expect(t).toMatch(/Deska_JEN-PRO-KONTROLU/);
    expect(t).toMatch(/otevřených bodů [1-9]\d* – seznam je na konci PDF/);
  }, 120_000);

  it("HOTOVO má rozsah platnosti", () => {
    expect(stateText({ state: "hotovo", open: [] } as never)).toMatch(/HOTOVO pro výrobu.*funkci konstrukce.*neposuzuje/);
  });
});
