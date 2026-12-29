/** UI26-08: žádné tlačítko, pole ani volba CADu bez vysvětlivky – buď vlastní (mikronávod, title), nebo popisek, ze kterého ji složí control-help. */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { controlHelp, exactHelp, type ControlKind } from "./control-help";
import { cadUiFiles, scanControls } from "./controls-scan";

const ROOT = path.resolve(__dirname, "../../components/cad");

describe("vysvětlivky", () => {
  it("100 % prvků má vysvětlivku nebo popisek", () => {
    const { controls } = scanControls(cadUiFiles(ROOT), ROOT);
    expect(controls.length).toBeGreaterThan(800);
    expect(controls.filter((c) => !c.help && !c.label && !c.near).map((c) => `${c.file}:${c.line} <${c.tag}>`)).toEqual([]);
  });
  it("věta podle popisku, jinak podle druhu; bez popisku nic", () => {
    expect(controlHelp({ kind: "button", label: "Storno" })?.text).toContain("Esc");
    expect(controlHelp({ kind: "button", label: "Něco nového", group: "Kusovník" })?.text).toContain("Kusovník");
    expect(controlHelp({ kind: "button", label: " " })).toBeNull();
    for (const kind of ["button", "toggle", "option", "number", "text", "select", "range", "color", "file", "summary"] as ControlKind[]) expect(controlHelp({ kind, label: "Hodnota" })!.text.length).toBeGreaterThan(15);
    const keys = exactHelp().map(([k]) => k);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
