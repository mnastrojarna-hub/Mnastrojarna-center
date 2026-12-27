/** DD27-09: převod DWG ↔ DXF ve všech verzích se zpětným čtením; DD27-06: volba listu a měřítka. */
import { describe, expect, it } from "vitest";
import "../index";
import { newDraftModel } from "../doc";
import { runCommandLine } from "../commands";
import { sessionFor } from "../session";
import { fullModel } from "../io/__fixtures__/full-model";
import { DXF_VERSIONS } from "../io";
import { convertFile, exportChecked } from "./convert";
import { pickSheet } from "./sheet";

const plate = (w: number, h: number) => {
  let m = newDraftModel({ units: "mm" });
  for (const l of [`obdélník 0,0 ${w},${h}`, `kružnice ${w / 2},${h / 2} ${h / 5}`, `text 5,5 3 0 "Příruba č. 1 – žíháno"`, `kóta-lineární 0,0 ${w},0 0,-10`]) {
    const r = runCommandLine(m, sessionFor(m), l);
    if (!r.result.ok) throw new Error(r.result.error);
    m = r.model;
  }
  return m;
};

describe("převod DWG a DXF", () => {
  for (const v of DXF_VERSIONS)
    for (const f of ["dxf", "dwg"] as const) {
      if (f === "dwg" && v === "R12") continue;
      it(`deska s kótou a češtinou: ${f} ${v}`, async () => {
        const r = await exportChecked(plate(120, 80), f, v, "deska");
        expect(r.check.lost.filter((l) => v !== "R12" || !/rozlož|křivk/i.test(l))).toEqual([]);
        expect(r.check.entities[0]).toBe(4);
      });
    }
  it("plný výkres (bloky, listy, šrafy, odkazy): DWG → DXF → DWG, ztráty vypíše", async () => {
    const m = fullModel();
    for (const [f, v] of [["dwg", "R2018"], ["dwg", "R2010"], ["dwg", "R2000"], ["dxf", "R2018"], ["dxf", "R2000"]] as const) expect([f, v, ...(await exportChecked(m, f, v)).check.lost]).toEqual([f, v]);
    // R12 je z roku 1992: listy, elipsy a odstavce neumí a program to řekne předem
    const old = (await exportChecked(m, "dxf", "R12")).check.lost.join("\n");
    expect(old).toContain("Elipsa");
    expect(old).toMatch(/listy|rozvržení/);
    const a = await exportChecked(plate(120, 80), "dwg", "R2010", "deska");
    const b = await convertFile("deska.dwg", a.file.data, "dxf", "R2013");
    expect(b.from).toContain("DWG");
    expect(b.file.name).toBe("deska.dxf");
    expect(b.check.lost).toEqual([]);
  }, 60000);
});

describe("list a měřítko pro PDF", () => {
  it("deska 120 × 80 → A4 na šířku 1:1; velký díl → A3 v normalizovaném měřítku; rámeček se pozná", () => {
    expect(pickSheet(plate(120, 80))).toMatchObject({ size: "A4", landscape: true, ratio: 1 });
    expect(pickSheet(plate(1500, 700))).toMatchObject({ size: "A3", landscape: true, ratio: 1 / 5 });
    expect(pickSheet(plate(80, 200))).toMatchObject({ size: "A4", landscape: false, ratio: 1 });
    let m = newDraftModel({ units: "mm" });
    m = runCommandLine(m, sessionFor(m), "obdélník 0,0 840,594").model;
    expect(pickSheet(m)).toMatchObject({ size: "A1", landscape: true, ratio: 1, frame: true });
  });
});
