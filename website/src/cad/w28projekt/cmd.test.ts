import { describe, expect, it } from "vitest";
import { parseOutLine } from "../agent-out";
import type { ProjectItem } from "./inventory";
import { formatsOf, pickKeys, pickText } from "./cmd";

const line = (s: string) => {
  const w = [...s.matchAll(/"([^"]*)"|(\S+)/g)];
  return parseOutLine(w.map((m) => m[1] ?? m[2]), w.map((m) => m[1] !== undefined));
};
const it4 = (i: number, path: string, name: string, type: ProjectItem["type"], key = `k${i}`): ProjectItem => ({ key, path, parent: null, depth: 0, name, type, count: 1, doc: () => ({}) as never });
const items = [it4(0, "0", "Stroj", "assembly"), it4(1, "0/1", "Rám", "assembly"), it4(2, "0/1/2", "Deska", "part"), it4(3, "0/1/2/v", "List 1", "drawing"), it4(4, "0/4", "Čep", "part")];

describe("export celý projekt – zápis", () => {
  it("česky, anglicky, německy; `export projekt` zůstává uložením .mncad", () => {
    expect(line("export celý projekt")).toEqual({ kind: "project", act: "export" });
    expect(line("export celý projekt seznam")).toEqual({ kind: "project", act: "list" });
    expect(line('export whole project only drawings "Rám" #2-#4 formats pdf,dxf as zakázka')).toEqual({ kind: "project", act: "export", pick: { types: ["drawing", "draft"], names: ["Rám"], ranges: [[2, 4]] }, formats: ["pdf", "dxf"], name: "zakázka" });
    expect(line('exportieren ganzes projekt nur teile formate step "Paket A"')).toEqual({ kind: "project", act: "export", pick: { types: ["part"], names: [], ranges: [] }, formats: ["step"], name: "Paket A" });
    expect(line("export projekt")).toMatchObject({ kind: "export", format: "mncad" });
  });
  it("chybný zápis řekne správný", () => {
    expect(() => line("export celý projekt formáty doc")).toThrow(/doc/);
    expect(() => line("export celý projekt jen")).toThrow(/jen/);
    expect(() => line("export celý projekt a b")).toThrow(/„a“/);
  });
  it("výběr: větev názvem, druh, čísla; zápis výběru z okna je totéž", () => {
    const p = (types: ProjectItem["type"][], names: string[] = [], ranges: [number, number][] = []) => [...pickKeys(items, { types, names, ranges })];
    expect(p([], ["ram"])).toEqual(["k1", "k2", "k3"]);
    expect(p(["drawing"], ["Rám"])).toEqual(["k3"]);
    expect(p(["part"])).toEqual(["k2", "k4"]);
    expect(p([], [], [[1, 2], [5, 5]])).toEqual(["k0", "k1", "k4"]);
    expect(() => p([], ["Nic"])).toThrow(/Nic/);
    expect(() => p([], [], [[9, 9]])).toThrow(/#9/);
    const keys = new Set(["k0", "k1", "k3"]);
    const back = line(`export celý projekt jen ${pickText(items, keys)}`);
    expect(back?.kind === "project" && pickKeys(items, back.pick)).toEqual(keys);
    expect(formatsOf(["pdf", "csv"])).toEqual({ model: [], drawing: ["pdf"], draft: [], bom: true });
  });
});
