/**
 * Vlna 24, kolo 6, stopa tc1 – RPL-2D-DIMLWD-NUM: tloušťka čar kótovacího stylu (DIMLWD / DIMLWE) má stejné pravidlo jako
 * tloušťka entity a hladiny (lineweight.ts): 0–2,11 mm, ByLayer / ByBlock / Default a kódy DXF −1 / −2 / −3. Dřív kótovací
 * styl přijal libovolné číslo a export DXF zapsal −2 / −1 jako 0 (0,00 mm) – tichá ztráta.
 */
import { describe, expect, it } from "vitest";
import "./index";
import { runScript } from "./commands";
import { newDraftModel } from "./doc";
import { sessionFor } from "./session";
import { draftExport } from "./io/index";
import { parseLw } from "./lineweight";
import type { DraftModel } from "./model";
import { cadLw } from "./io/to-cad";
import { setLang } from "../i18n";

const style = (m: DraftModel, name = "ISO-25") => m.dimStyles!.find((s) => s.name === name)!;
/** hodnota skupiny `code` v záznamu DIMSTYLE daného názvu (ASCII DXF) */
function dimstyleCode(txt: string, name: string, code: string): string | undefined {
  const tok = txt.split(/\r?\n/).map((v) => v.trim());
  for (let i = 0; i + 1 < tok.length; i += 2) {
    if (!(tok[i] === "0" && tok[i + 1] === "DIMSTYLE")) continue;
    let nm = "";
    let val: string | undefined;
    for (let k = i + 2; k + 1 < tok.length && tok[k] !== "0"; k += 2) {
      if (tok[k] === "2") nm = tok[k + 1];
      if (tok[k] === code) val = tok[k + 1];
    }
    if (nm === name) return val;
  }
  return undefined;
}

describe("RPL-2D-DIMLWD-NUM – DIMLWD / DIMLWE číslem", () => {
  it("−2 / −1 = ByBlock / ByLayer (kódy DXF) a export DXF zapíše 371=−2, 372=−1", async () => {
    const m0 = newDraftModel({ units: "mm" });
    const r = runScript(m0, sessionFor(m0), "kótovací-styl upravit ISO-25 dimlwd -2 dimlwe -1");
    const s = style(r.model);
    expect(s.dimlwd).toBe("ByBlock");
    expect(s.dimlwe ?? "ByLayer").toBe("ByLayer");
    const f = await draftExport(r.model, "dxf");
    expect(dimstyleCode(f.text!, "ISO-25", "371")).toBe("-2");
    expect(dimstyleCode(f.text!, "ISO-25", "372")).toBe("-1");
  });
  it("jiné záporné číslo a číslo nad 2,11 mm = chyba, nic se nezmění; mm a slova dál platí", () => {
    const m0 = newDraftModel({ units: "mm" });
    for (const bad of ["dimlwd -5", "dimlwe 35", "dimlwd -0,5"]) {
      const r = runScript(m0, sessionFor(m0), `kótovací-styl upravit ISO-25 ${bad}`);
      expect(r.results[0].ok, bad).toBe(false);
      expect(r.results[0].error, bad).toMatch(/^DIMLW[DE]: tloušťka čáry: 0–2,11 mm, ByLayer, ByBlock nebo Default/);
      expect(r.model, bad).toBe(m0); // nic se nezměnilo
    }
    const ok = runScript(m0, sessionFor(m0), "kótovací-styl upravit ISO-25 dimlwd 0,35 dimlwe byblock");
    expect(style(ok.model).dimlwd).toBe(0.35);
    expect(style(ok.model).dimlwe).toBe("ByBlock");
  });
  it("jedno pravidlo: parseLw (vlastnosti, hladina, CELWEIGHT) bere tytéž kódy; uložené −2 export nezahodí", () => {
    expect(parseLw("-2")).toBe("ByBlock");
    expect(parseLw("-1")).toBe("ByLayer");
    expect(parseLw("-3")).toBe("Default");
    expect(() => parseLw("-4")).toThrow(/0–2,11 mm, ByLayer, ByBlock nebo Default/);
    expect(cadLw(-2)).toBe(cadLw("ByBlock"));
    expect(cadLw(-1)).toBe(cadLw("ByLayer"));
    expect(cadLw(0.35)).toBe(35);
  });
  it("chyba nese název proměnné (EN)", () => {
    setLang("en");
    try {
      const m0 = newDraftModel({ units: "mm" });
      const r = runScript(m0, sessionFor(m0), "dimstyle modify ISO-25 dimlwd -7");
      expect(r.results[0].error).toMatch(/^DIMLWD: lineweight: 0–2\.11 mm/);
    } finally {
      setLang("cs");
    }
  });
});
