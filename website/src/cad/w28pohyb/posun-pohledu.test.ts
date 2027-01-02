/** LT28-19 (polovina kola): posun jednoho pohledu nesmí přeskládat kóty ostatních – v řezu se dřív sešly dvě řady na jedné čáře */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { MemoryWorkspace } from "@/cad/engine/memory-workspace";
import { onlyMoved, sameGen } from "../drawing-dims";
import { realKernel, runReal } from "../w26drobnosti/real-run";

describe("posun pohledu a kóty", { timeout: 400_000 }, () => {
  beforeAll(async () => void (await realKernel()), 60_000);
  it("otisk pozná posun od změny modelu nebo měřítka; starší uložený list se nepřegeneruje", () => {
    expect(sameGen("abc", "abc-m1")).toBe(true);
    expect(onlyMoved("abc-m1", "def-m1")).toBe(true);
    expect(onlyMoved("abc-m1", "def-m2")).toBe(false);
    expect(onlyMoved("abc", "def-m1")).toBe(false);
  });
  it("řady kót v řezu zůstanou, kde jsou, a list nemá nové překryvy", async () => {
    const part = readFileSync("testdata/letadlo/podvozek/kolo.txt", "utf8").split("\n").filter((l) => !/^(výkres|export|stav)/.test(l)).join("\n");
    const ws = new MemoryWorkspace();
    const a = await runReal(`${part}\nvýkres auto\nvýkres stav`, {}, ws);
    const rows = () => ws.listDocs()[0].doc.drawings![0].annotations.flatMap((x) => (x.type === "dim" && x.view === "front" ? [`${x.kind} ${x.a} ${x.b} ${x.offset}`] : []));
    const was = rows();
    expect(was.length).toBeGreaterThan(15);
    const b = await runReal("výkres pohled levý posun 60 0\nvýkres stav", {}, ws);
    expect(rows()).toEqual(was);
    const hits = (r: typeof a) => Number(/(\d+) překryv/.exec(r.entries.filter((e) => e.code === "drawing.overlap").map((e) => e.text).join("\n"))?.[1] ?? 0);
    expect(hits(b)).toBe(hits(a));
  });
});
