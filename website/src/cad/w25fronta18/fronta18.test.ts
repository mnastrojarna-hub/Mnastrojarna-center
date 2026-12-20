/**
 * Kolo 18 vlny 25 – stopa „fronta“: regresní testy chyb z fronty hlášení (neutrální syntetické vstupy, vlastní texty).
 */
import { describe, expect, it } from "vitest";
import { titleDataIn } from "../drawing-notes-rules";
import { parseMotionText, type MotionCmd } from "../agent-motion";
import type { MotionViewCmd } from "../agent-motion-view";
import { pickSection, sectionPart } from "./section-pick";
import type { Vec3 } from "../types";
import "../draft/index";
import { applyDraftText } from "../draft/agent";
import { emptyDraftDoc } from "../draft/doc";

const keys = (t: string) => titleDataIn(t).map((p) => p.key);

describe("F1/F7 údaj razítka – materiál jen ze skutečného označení", () => {
  it("otáčky a identifikátor nejsou materiál", () => {
    expect(keys("Provoz 12 345 ot/min")).not.toContain("material");
    expect(keys("Otáčky 11 200 rpm")).not.toContain("material");
    expect(keys("Poloha C01")).not.toContain("material");
    expect(titleDataIn("C01", [], true).map((p) => p.key)).not.toContain("material");
  });
  it("skutečné označení materiálu zůstává", () => {
    expect(keys("Materiál C45")).toContain("material");
    expect(keys("C45E")).toContain("material");
    expect(keys("Ocel 11 523")).toContain("material");
    expect(keys("S235")).toContain("material");
  });
});

describe("F5 pohyb pohled uložit – vlastní kamera", () => {
  const view = (line: string): MotionViewCmd => {
    const c = parseMotionText(line);
    expect(c.op, line).toBe("view");
    return (c as Extract<MotionCmd, { op: "view" }>).cmd;
  };
  it("kamera směr … cíl … výška bez předvolby", () => {
    expect(view('pohyb pohled uložit "Celek" bez řezu kamera směr 1 -1.5 2 cíl 0 0 30 výška 400')).toEqual({ k: "save", name: "Celek", section: null, camera: { dir: [1, -1.5, 2], target: [0, 0, 30], height: 400 } });
    expect(view('pohyb pohled uložit "Celek" kamera přední')).toMatchObject({ camera: { view: "front" } });
    expect(() => view('pohyb pohled uložit "Celek" kamera bokem')).toThrow(/kamera/);
  });
});

describe("F4 výkres z modelu – výchozí řez tělesem", () => {
  const bb = (a: Vec3, b: Vec3): [Vec3, Vec3] => [a, b];
  it("válec mimo Y = 0: řez osou", () => {
    const p = pickSection([{ type: "cylinder", axis: "z", position: [0, 10.5, 0], mode: "new" }], bb([-5, 5.5, 0], [5, 15.5, 20]))!;
    expect(p).toMatchObject({ plane: "XZ", coord: 10.5, by: "axis" });
    expect(sectionPart(p)).toBe("řez XZ odsazení -10.5");
  });
  it("osa Y: rovina YZ osou", () => {
    expect(pickSection([{ type: "cylinder", axis: "y", position: [7, 0, 0], mode: "new" }], bb([2, 0, -5], [12, 30, 5]))).toMatchObject({ plane: "YZ", coord: 7, by: "axis" });
  });
  it("hranol mimo počátek: řez středem obálky", () => {
    expect(pickSection([{ type: "extrude" }], bb([0, 5.5, 0], [60, 15.5, 20]))).toMatchObject({ plane: "XZ", coord: 10.5, by: "center" });
  });
  it("osa díry mimo těleso se nevybere", () => {
    expect(pickSection([{ type: "cylinder", axis: "z", position: [0, 0, 0], mode: "cut" }], bb([0, 5, 0], [10, 9, 4]))).toMatchObject({ coord: 7, by: "center" });
  });
});

describe("F12 pružina – zdvih větší, než dá: hláška nabídne L0 / n", () => {
  const base = { d: 2.5, De: 18, ends: "ground", material: "SH", nu: "0.5" };
  const sugg = (t: string) => {
    const m = /L0 ([\d,]+) mm, n ([\d,]+)/.exec(t);
    return m ? { L0: Number(m[1].replace(",", ".")), n: Number(m[2].replace(",", ".")) } : null;
  };
  it("vzpěr: návrh je ověřený výpočtem (zdvih bez vzpěru a nad Ln + Sa)", async () => {
    const { calcCompression } = await import("../springs/compression");
    const r = calcCompression({ ...base, L0: 120, n: 20, L1: 110, L2: 80 } as never);
    const w = r.issues.find((i) => /vybočí/.test(i.text))!;
    const s = sugg(w.text)!;
    expect(s).not.toBeNull();
    const q = calcCompression({ ...base, L0: s.L0, n: s.n, L2: s.L0 - 40 } as never);
    expect(q.issues.filter((i) => /vybočí|doraz|Ln \+ Sa/.test(i.text))).toEqual([]);
  });
  it("pracovní délka pod Ln: návrh dá požadovaný zdvih", async () => {
    const { calcCompression } = await import("../springs/compression");
    const r = calcCompression({ ...base, L0: 60, n: 15, L2: 30 } as never);
    const e = r.issues.find((i) => /kratší než délka na doraz/.test(i.text))!;
    const s = sugg(e.text)!;
    const q = calcCompression({ ...base, L0: s.L0, n: s.n, L2: s.L0 - 30 } as never);
    expect(q.issues.filter((i) => i.level === "error" || /vybočí|Ln \+ Sa/.test(i.text))).toEqual([]);
  });
});

describe("F1 2D příkazy z fronty: křivka s opakovaným režimem, text s údajem, kód pravidla", () => {
  it("křivka: oblouk za obloukem, úsečka za úsečkou, uzavřít – jedna entita", async () => {
    const r = await applyDraftText(emptyDraftDoc("T"), "křivka 0,0 10,0 úsečka 20,0 oblouk druhý 25,5 20,10 oblouk druhý 15,15 10,10 úsečka 0,10 uzavřít; šrafa vzor ANSI31 měřítko 1.4 úhel 0 5,5");
    expect(r.results.map((x) => [x.ok, x.error ?? ""])).toEqual([[true, ""], [true, ""]]);
    const pl = r.doc.draft!.entities.find((e) => e.type === "polyline") as { pts: unknown[]; closed?: boolean };
    expect(pl.pts).toHaveLength(6);
    expect(pl.closed).toBe(true);
  });
  it("text s otáčkami / identifikátorem projde, skutečný materiál ne – a nese kód pravidla", async () => {
    const r = await applyDraftText(emptyDraftDoc("T"), 'text 10,10 3 0 "Provoz 12 345 ot/min"; text 10,20 3 0 "Poloha C01"; text 10,30 3 0 "Ocel 11 523"');
    expect(r.results.map((x) => x.ok)).toEqual([true, true, false]);
    expect(Object.values(r.logCode ?? {})).toEqual(["drawing.note-title-data"]);
  });
});

describe("F2 předloha PDF bez prohlížeče (CLI)", () => {
  /** nejmenší PDF: jedna úsečka a text „AB 12“ (pdf.js toleruje přibližnou tabulku xref) */
  const tinyPdf = () => {
    const stream = "BT /F1 12 Tf 20 20 Td (AB 12) Tj ET 10 10 m 100 10 l S";
    const objs = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ];
    let out = "%PDF-1.4\n";
    const offs: number[] = [];
    objs.forEach((o, i) => {
      offs.push(out.length);
      out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const x = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
    return new TextEncoder().encode(out);
  };
  it("nodePdfJs načte pdf.js v Node a přečte text i vektory", async () => {
    const { nodePdfJs } = await import("./node-pdfjs");
    const { lib, docOptions } = await nodePdfJs();
    const doc = await lib.getDocument({ data: tinyPdf(), ...docOptions }).promise;
    const page = await doc.getPage(1);
    const tc = await page.getTextContent();
    expect(tc.items.map((i) => ("str" in i ? i.str : "")).join("")).toContain("AB 12");
    const ops = await page.getOperatorList();
    expect(ops.fnArray.length).toBeGreaterThan(3);
    await doc.cleanup();
  });
});

describe("F3 předat: výjimka podpříkazu pod vlastním kódem", () => {
  it("CodedError drawing.output-mismatch zůstane drawing.output-mismatch (ne op.failed), jiná výjimka = op.failed", async () => {
    const { subErrorEntry } = await import("./sub-error");
    const { CodedError } = await import("../engine/codes");
    const a = subErrorEntry("výkres ověřit výstup pdf", new CodedError("drawing.output-mismatch", ["PDF", "text chybí"]));
    expect(a.code).toBe("drawing.output-mismatch");
    expect(a.init.text).toContain("text chybí");
    const b = subErrorEntry("x", new Error("boom"));
    expect(b.code).toBe("op.failed");
    expect(String(b.init.args?.[0])).toBe("x: boom");
  });
});

describe("NS18-06 číslo normy v dotazu knihovny", () => {
  it("ISO 4026 = stavěcí šroub, DIN 912 = ISO 4762, DIN 913 = stavěcí, ISO 4762 beze změny", async () => {
    const { search, makeFromText } = await import("../library");
    expect(search("ISO 4026 M8x10", 1)[0].family.id).toBe("iso4026");
    expect(search("ISO 4026 M8x10", 1)[0].designation).toContain("M8×10");
    expect(makeFromText("DIN 912 M6x20")?.result.family.id).toBe("iso4762");
    expect(makeFromText("DIN 912 M6x20")?.result.designation).toContain("M6×20");
    expect(search("DIN 913 M8x10", 1)[0].family.id).toBe("iso4026");
    expect(search("ISO 4762 M8x30", 1)[0].family.id).toBe("iso4762");
    expect(search("M8x30", 1)[0].family.id).toBe("iso4762");
  });
});

describe("NS18-04/05 kusovník: stejné normálie = 1 řádek, pružina sestavy = normálie", () => {
  it("4× normálie M8x30 → jeden řádek 4 ks; vlastní díl 2× → 2 ks", async () => {
    const { makeFromText } = await import("../library");
    const { computeBom, partComponent } = await import("../assembly");
    const { emptyDoc } = await import("../types");
    const comps = [1, 2, 3, 4].map((i) => {
      const m = makeFromText("M8x30")!;
      return partComponent(m.doc, { position: [i * 20, 0, 0] }, { group: "Normálie", number: m.doc.props?.number });
    });
    const own = { ...emptyDoc("Deska"), features: [] };
    const asm = { ...emptyDoc("S"), kind: "assembly" as const, components: [...comps, partComponent(own), partComponent(own, { position: [0, 50, 0] })] };
    const rows = computeBom(asm, () => ({}));
    const screws = rows.filter((r) => /M8×30/.test(r.name));
    expect(screws.map((r) => r.qty)).toEqual([4]);
    expect(rows.find((r) => r.name === "Deska")?.qty).toBe(2);
  });
  it("springPartDoc: druh normálie, DIN 2095, materiál = drát", async () => {
    const { springPartDoc } = await import("../asm-spring-between");
    const { supplyOf } = await import("../bom-model");
    const { partComponent } = await import("../assembly");
    const d = springPartDoc({ d: 2, De: 16, L0: 25, n: 6 }, "P");
    expect(d.supply?.kind).toBe("standard");
    expect(d.props?.number).toMatch(/^DIN 2095 – 2×16×25 n 6/);
    expect(d.materialName).toMatch(/SH/);
    expect(supplyOf(partComponent(d)).kind).toBe("standard");
  });
});

describe("NS18-02 otisk dílu po přidání prvku na místě", () => {
  it("copyOrigin vidí prvek přidaný do téhož pole (mezipaměť podle objektu nesmí vrátit starý otisk)", async () => {
    const { copyOrigin } = await import("../asm-refresh");
    const { emptyDoc, uid } = await import("../types");
    const d = { ...emptyDoc("D"), features: [{ id: uid(), name: "K", type: "box", size: [10, 10, 10], position: [0, 0, 0], mode: "new" }] } as unknown as import("../types").CadDoc;
    const a = copyOrigin(d).sig;
    (d.features as unknown[]).push({ id: uid(), name: "V", type: "box", size: [5, 5, 5], position: [0, 0, 10], mode: "add" });
    const b = copyOrigin(d).sig;
    expect(b).not.toBe(a);
    expect(b).toBe(copyOrigin(JSON.parse(JSON.stringify(d))).sig);
  });
});
