/** Q26-14: bod mimo pohled se znaménkem opačným, než má pohled → hláška poradí bod, který v pohledu leží. */
import { describe, expect, it } from "vitest";
import { runReal, texts } from "./real-run";

describe("Q26-14 bod mimo pohled – rada na opačné znaménko", () => {
  it("spodní pohled: střed díry zadaný s opačným Y → rada s bodem v pohledu; bod úplně mimo radu nemá", async () => {
    const DIL = 'nový díl "Lista"\nkvádr 60 30 10 v 0 0 0\ndíra 6 skrz v 20 22\nvýkres A3 pohledy přední,horní,spodní';
    // rozsah spodního pohledu z hlášky o bodu daleko mimo („x a…b, y c…d mm“)
    const far = await runReal(`${DIL}\nvýkres kóta průměr pohled spodní střed 5000 7000`);
    const f = far.entries.find((q) => q.level === "error" && /je mimo pohled/.test(q.text));
    expect(f?.text, texts(far).join("\n")).toBeTruthy();
    expect(f!.text).not.toMatch(/opačné znaménko/);
    const m = /x ([-−]?[\d,]+)…([-−]?[\d,]+), y ([-−]?[\d,]+)…([-−]?[\d,]+) mm/.exec(f!.text)!;
    const n = (x: string) => Number(x.replace("−", "-").replace(",", "."));
    const [y0, y1] = [n(m[3]), n(m[4])];
    // bod ve třetině výšky pohledu a jeho zrcadlo přes osu X (zrcadlo leží mimo pohled i s okrajem)
    const yIn = y0 + (y1 - y0) / 3 === 0 ? y0 + (y1 - y0) / 4 : y0 + (y1 - y0) / 3;
    const x = (n(m[1]) + n(m[2])) / 2;
    expect(-yIn < Math.min(y0, y1) - 6 || -yIn > Math.max(y0, y1) + 6, `spodní pohled y ${y0}…${y1}`).toBe(true);
    const r = await runReal(`${DIL}\nvýkres kóta průměr pohled spodní střed ${x} ${-yIn}`);
    const e = r.entries.find((q) => q.level === "error" && /je mimo pohled/.test(q.text));
    expect(e?.text, texts(r).join("\n")).toMatch(/myslel jste \[[^\]]+\]\? \(opačné znaménko y\)/);
  }, 180_000);
});
