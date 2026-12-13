/**
 * Integrace kola 12 (souhra r24x × `mncad overit`): běh bez měření (ověření STEP, stav bez tělesa) nesmí přepsat fakta
 * zakázky prázdnými hodnotami. Nalezeno poctivou cestou CLI: `předat` → `overit` → v tahu „Objem dílu je 28,0 cm³.“
 * (skutečně 28,04 cm³) → hák Stop planě BLOCK „tvrdí stav… objem“, protože `.mncad-fakta.json` měl po overit null.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { falseFacts, readFacts, recordFacts } from "../w25r24x/turn-facts";

describe("fakta zakázky po běhu bez měření", () => {
  let tmp: string;
  let home: string | undefined;
  beforeAll(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mncad-int12-"));
    home = process.env.HOME;
    process.env.HOME = tmp;
  });
  afterAll(() => {
    process.env.HOME = home;
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  it("overit (dokument bez objemu, hmotnosti a .mncad) fakta nepřepíše; pravdivý objem projde, nepravdivý ne", () => {
    const out = path.join(tmp, "out");
    fs.mkdirSync(out);
    const doc = path.join(out, "Lista.mncad");
    fs.writeFileSync(doc, JSON.stringify({ name: "Lista", material: "S235" }));
    const run = { docs: [{ ref: "d1", name: "Lista", kind: "part" as const, main: true, volume_mm3: 28040, mass_kg: 0.22 }], files: [{ name: "Lista.mncad", format: "mncad", bytes: 1, sha256: "x", doc: "Lista", path: doc }] };
    expect(recordFacts(out, run, "J job=Z1 verified=1 rev=r·b920d0")).not.toBeNull();
    const verifyOnly = { docs: [{ ref: "d1", name: "Lista", kind: "part" as const, main: true }], files: [] };
    expect(recordFacts(out, verifyOnly, "J job=Z1 verified=1 rev=-")).toBeNull();
    const f = readFacts(out);
    expect(f).toMatchObject({ volume_mm3: 28040, rev: "r·b920d0" });
    expect(falseFacts("Objem dílu je 28,0 cm³.", f)).toEqual([]);
    expect(falseFacts("Objem dílu je 40,0 cm³.", f).length).toBe(1);
  });
  it("bez dřívějších fakt běh bez měření nic nezapíše – číslo v tahu zůstane nedoložené", () => {
    const out = path.join(tmp, "out2");
    fs.mkdirSync(out);
    expect(recordFacts(out, { docs: [{ ref: "d1", name: "X", kind: "part" as const, main: true }], files: [] }, null)).toBeNull();
    expect(readFacts(out)).toBeNull();
    expect(falseFacts("Objem dílu je 28,0 cm³.", readFacts(out)).length).toBe(1);
  });
});
