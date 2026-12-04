/**
 * Vlna 24 kolo 4, stopa vp – zpětné čtení výstupu (R19) bez falešné zelené (OPP2-13, OPP2-14): soubor, který na papíře / v CADu
 * neukazuje obsah listu, nesmí projít jako „ověřeno“. PDF: CropBox, ořezová cesta (W n), překrývající bílá výplň, neviditelný
 * text (Tr 3), průhlednost (ca 0), vypnutá vrstva (OCG), useknutý konec. DXF: zmrazená / vypnutá hladina, neviditelná entita.
 * Soubory vznikají z vlastního exportu neutrální desky (drawing-fixture.ts) přírůstkovou aktualizací PDF (nový objekt stránky
 * / obsahu, xref, trailer) – tak jak by soubor upravil cizí nástroj.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { withAnnotations, type DrawingResult } from "../drawing";
import { drawingFile } from "../drawing-export";
import { fixtureCompute, plateDoc } from "../drawing-fixture";
import { verifyDrawingOutput } from "../drawing-outcheck";
import { readDxfPage, readPdfPages } from "../drawing-readback";
import { setHostAssets } from "../host-assets";
import type { DrawingAnnotation } from "../types";

const fonts = join(__dirname, "../../../public/fonts");
beforeAll(() => {
  setHostAssets({ font: async (n) => new Uint8Array(readFileSync(join(fonts, n))).buffer });
});

async function sheet(): Promise<DrawingResult> {
  const res = await fixtureCompute(plateDoc(), { name: "Deska", material: "Ocel" }, { dimensions: "none" });
  const anns = [
    { id: "a1", view: "top", type: "dim", kind: "horizontal", a: [-50, -30], b: [50, -30], offset: 10 },
    { id: "a2", view: "top", type: "dim", kind: "vertical", a: [50, 30], b: [50, -30], offset: 10 },
    { id: "a3", view: "front", type: "dim", kind: "vertical", a: [50, 0], b: [50, -20], offset: 8 },
  ] as DrawingAnnotation[];
  return withAnnotations(res, anns);
}

const latin = (u: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return s;
};
const bytesOf = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);

/** přírůstková aktualizace PDF: objekty `objs` (číslo → tělo) přidané na konec s vlastní tabulkou xref a trailerem */
function update(pdf: Uint8Array, objs: Record<number, string>): Uint8Array {
  const src = latin(pdf);
  const prev = Number(/startxref\s+(\d+)/.exec(src.slice(-64))![1]);
  const tr = src.slice(src.lastIndexOf("trailer"));
  const root = /\/Root\s+(\d+)\s+0\s+R/.exec(tr)![1];
  const size = Math.max(Number(/\/Size\s+(\d+)/.exec(tr)![1]), ...Object.keys(objs).map((n) => Number(n) + 1));
  let out = src.endsWith("\n") ? src : `${src}\n`;
  const offs: [number, number][] = [];
  for (const [n, body] of Object.entries(objs)) {
    offs.push([Number(n), out.length]);
    out += `${n} 0 obj\n${body}\nendobj\n`;
  }
  const xref = out.length;
  out += "xref\n";
  for (const [n, o] of offs) out += `${n} 1\n${String(o).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${size} /Root ${root} 0 R /Prev ${prev} >>\nstartxref\n${xref}\n%%EOF\n`;
  return bytesOf(out);
}
const stream = (s: string) => `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;

/** stránka vlastního exportu: číslo objektu, tělo slovníku a odkaz na obsah */
function pageOf(pdf: Uint8Array): { n: number; dict: string; contents: string } {
  const src = latin(pdf);
  const m = /(\d+) 0 obj\s*(<<\s*\/Type\s*\/Page\b[\s\S]*?>>)\s*endobj/.exec(src)!;
  const c = /\/Contents\s+(\d+\s+0\s+R|\[[^\]]*\])/.exec(m[2])!;
  return { n: Number(m[1]), dict: m[2], contents: c[1] };
}

/** nová verze stránky: obsah = [před, původní, po] a další položky slovníku */
function patchPage(pdf: Uint8Array, opt: { before?: string; after?: string; extra?: string }): Uint8Array {
  const pg = pageOf(pdf);
  const objs: Record<number, string> = {};
  const src = latin(pdf);
  const size = Number(/\/Size\s+(\d+)/.exec(src.slice(src.lastIndexOf("trailer")))![1]);
  let next = size;
  const refs: string[] = [];
  if (opt.before !== undefined) {
    objs[next] = stream(opt.before);
    refs.push(`${next++} 0 R`);
  }
  refs.push(pg.contents.replace(/^\[|\]$/g, ""));
  if (opt.after !== undefined) {
    objs[next] = stream(opt.after);
    refs.push(`${next++} 0 R`);
  }
  let dict = pg.dict.replace(/\/Contents\s+(\d+\s+0\s+R|\[[^\]]*\])/, `/Contents [${refs.join(" ")}]`);
  if (opt.extra) dict = dict.replace(/>>\s*$/, `${opt.extra}\n>>`);
  objs[pg.n] = dict;
  return update(pdf, objs);
}

describe("OPP2-13 – PDF: co není vidět, není ve výstupu", () => {
  it("vlastní export projde; bílé pozadí PŘED obsahem nic nezakryje; nesouvisející přírůstková aktualizace projde", async () => {
    const out = await sheet();
    const f = (await drawingFile(out, "pdf", { base: "t", title: "Deska" })).data;
    const ok = await verifyDrawingOutput([{ out, name: "List 1" }], "pdf", f);
    expect(ok.errors).toEqual([]);
    expect(ok.state).toBe("ok");
    const bg = patchPage(f, { before: "q 1 g 0 0 5000 5000 re f Q" });
    const r = await verifyDrawingOutput([{ out, name: "List 1" }], "pdf", bg);
    expect(r.errors).toEqual([]);
    expect(r.state).toBe("ok");
    // šedé čáry navíc přes list = obsah navíc, ne chybějící obsah
    const gray = patchPage(f, { after: "q 0.5 G 0 0 m 10 10 l S Q" });
    expect((await verifyDrawingOutput([{ out, name: "List 1" }], "pdf", gray)).state).toBe("ok");
  });

  it("CropBox (levá dolní čtvrtina), bílá výplň přes list, ořez 5 × 5 pt, Tr 3, ca 0 → ✗ neodpovídá listu", async () => {
    const out = await sheet();
    const f = (await drawingFile(out, "pdf", { base: "t", title: "Deska" })).data;
    const W = 1190.55;
    const H = 841.89;
    const cases: [string, Uint8Array, RegExp][] = [
      ["crop", patchPage(f, { extra: `/CropBox [0 0 ${W / 2} ${H / 2}]` }), /chybí kóta/],
      ["white", patchPage(f, { after: `q 1 g 0 0 ${W} ${H} re f Q` }), /chybí kóta/],
      ["white-rgb", patchPage(f, { after: `q 1 1 1 rg 0 0 ${W} ${H} re f Q` }), /chybí kóta/],
      ["clip", patchPage(f, { before: "q 0 0 5 5 re W n", after: "Q" }), /chybí kóta/],
      ["invis", patchPage(f, { before: "3 Tr" }), /texty/],
    ];
    for (const [name, data, re] of cases) {
      const r = await verifyDrawingOutput([{ out, name: "List 1" }], "pdf", data);
      expect(r.state, name).toBe("mismatch");
      expect(r.errors.join("\n"), name).toMatch(re);
    }
  });

  it("useknutý konec (bez startxref / %%EOF) a startxref mimo tabulku xref → ✗", async () => {
    const out = await sheet();
    const f = (await drawingFile(out, "pdf", { base: "t", title: "Deska" })).data;
    const cut = await verifyDrawingOutput([{ out, name: "List 1" }], "pdf", f.slice(0, f.length - 16));
    expect(cut.state).toBe("mismatch");
    expect(cut.errors.join("\n")).toMatch(/useknutý/);
    const src = latin(f);
    const sx = /startxref\s+(\d+)/.exec(src.slice(-64))!;
    const bad = bytesOf(src.slice(0, src.length - 64) + src.slice(-64).replace(sx[0], `startxref\n${Number(sx[1]) + 7}`));
    const r = await verifyDrawingOutput([{ out, name: "List 1" }], "pdf", bad);
    expect(r.state).toBe("mismatch");
    expect(r.errors.join("\n")).toMatch(/startxref/);
  });

  it("ruční PDF: průhledný text (ca 0), vypnutá vrstva OCG, bílý text, text pod pozdější bílou výplní; viditelný text zůstane", async () => {
    const font = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
    const mk = (content: string, extraRoot = "", extraRes = "") => {
      const objs = [
        `<< /Type /Catalog /Pages 2 0 R ${extraRoot} >>`,
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 5 0 R >> ${extraRes} >> /Contents 4 0 R >>`,
        stream(content),
        font,
        "<< /Type /ExtGState /ca 0 >>",
        "<< /Type /OCG /Name (skryto) >>",
      ];
      let s = "%PDF-1.5\n";
      const offs: number[] = [];
      objs.forEach((b, i) => {
        offs.push(s.length);
        s += `${i + 1} 0 obj\n${b}\nendobj\n`;
      });
      const x = s.length;
      s += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
      s += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
      return bytesOf(s);
    };
    const txt = (s: string) => `BT /F1 10 Tf 20 100 Td (${s}) Tj ET`;
    const texts = async (b: Uint8Array) => (await readPdfPages(b))[0].texts.map((t) => t.s);
    expect(await texts(mk(txt("VIDET")))).toEqual(["VIDET"]);
    expect(await texts(mk(`q /G0 gs ${txt("PRUHLEDNE")} Q ${txt("VIDET")}`, "", "/ExtGState << /G0 6 0 R >>"))).toEqual(["VIDET"]);
    expect(await texts(mk(`/OC /V1 BDC ${txt("VRSTVA")} EMC ${txt("VIDET")}`, "/OCProperties << /OCGs [7 0 R] /D << /OFF [7 0 R] >> >>", "/Properties << /V1 7 0 R >>"))).toEqual(["VIDET"]);
    // vrstva zapnutá (není v OFF) → text vidět
    expect(await texts(mk(`/OC /V1 BDC ${txt("VRSTVA")} EMC`, "/OCProperties << /OCGs [7 0 R] /D << /OFF [] >> >>", "/Properties << /V1 7 0 R >>"))).toEqual(["VRSTVA"]);
    expect(await texts(mk(`q 1 g ${txt("BILY")} Q ${txt("VIDET")}`))).toEqual(["VIDET"]);
    expect(await texts(mk(`${txt("ZAKRYTO")} q 1 g 0 90 200 30 re f Q`))).toEqual([]);
    // bílá výplň jinde text nezakryje; čára přes výplň zůstane mimo zakrytou část
    const p = (await readPdfPages(mk(`${txt("VIDET")} 0 0 m 200 0 l S q 1 g 50 -10 100 20 re f Q`)))[0];
    expect(p.texts.map((t) => t.s)).toEqual(["VIDET"]);
    expect(p.lines).toHaveLength(2);
  });

  it("obrázek / formulář přes list po obsahu zakryje obsah; malý obrázek (logo) a obrázek PŘED obsahem ne", async () => {
    // 5 = písmo, 6 = obrázek 1×1, 7 = formulář s BBox 0 0 1 1
    const mk = (content: string) => {
      const objs = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 5 0 R >> /XObject << /Im1 6 0 R /Fm1 7 0 R >> >> /Contents 4 0 R >>",
        stream(content),
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        "<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 1 >>\nstream\n\xff\nendstream",
        "<< /Type /XObject /Subtype /Form /BBox [0 0 1 1] /Matrix [200 0 0 200 0 0] /Length 0 >>\nstream\n\nendstream",
      ];
      let s = "%PDF-1.5\n";
      const offs: number[] = [];
      objs.forEach((b, i) => {
        offs.push(s.length);
        s += `${i + 1} 0 obj\n${b}\nendobj\n`;
      });
      const x = s.length;
      s += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
      s += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
      return bytesOf(s);
    };
    const body = "BT /F1 10 Tf 20 100 Td (OBSAH) Tj ET 0 50 m 200 50 l S";
    const pg = async (c: string) => (await readPdfPages(mk(c)))[0];
    const plain = await pg(body);
    expect(plain.texts.map((t) => t.s)).toEqual(["OBSAH"]);
    expect(plain.lines).toHaveLength(1);
    const img = await pg(`${body} q 200 0 0 200 0 0 cm /Im1 Do Q`);
    expect(img.texts).toEqual([]);
    expect(img.lines).toEqual([]);
    const form = await pg(`${body} /Fm1 Do`);
    expect(form.texts).toEqual([]);
    expect(form.lines).toEqual([]);
    // obrázek pod obsahem (pozadí) a malé logo v rohu obsah nechají
    expect((await pg(`q 200 0 0 200 0 0 cm /Im1 Do Q ${body}`)).texts.map((t) => t.s)).toEqual(["OBSAH"]);
    const logo = await pg(`${body} q 30 0 0 20 160 170 cm /Im1 Do Q`);
    expect(logo.texts.map((t) => t.s)).toEqual(["OBSAH"]);
    expect(logo.lines).toHaveLength(1);
  });
});

describe("OPP2-14 – DXF: zmrazená / vypnutá hladina a neviditelná entita se nečtou", () => {
  it("vlastní export projde; všechny hladiny zmrazené → ✗; jen hladina kót vypnutá → chybí kóty", async () => {
    const out = await sheet();
    const f = await drawingFile(out, "dxf", { base: "t", title: "Deska" });
    const dxf = new TextDecoder().decode(f.data);
    const ok = await verifyDrawingOutput([{ out, name: "List 1" }], "dxf", f.data);
    expect(ok.state).toBe("ok");
    // tabulka LAYER: 70 → 1 (zmrazená) u všech hladin
    const lines = dxf.split(/\r?\n/);
    const patch = (fn: (name: string, code: number, v: string) => string | null) => {
      const o = [...lines];
      let inLayer = false;
      let name = "";
      for (let i = 0; i + 1 < o.length; i += 2) {
        const c = parseInt(o[i].trim(), 10);
        if (c === 0) inLayer = o[i + 1].trim() === "LAYER";
        if (!inLayer) continue;
        if (c === 2) name = o[i + 1].trim();
        const v = fn(name, c, o[i + 1]);
        if (v !== null) o[i + 1] = v;
      }
      return new TextEncoder().encode(o.join("\n"));
    };
    const frozen = patch((_, c) => (c === 70 ? "1" : null));
    const r1 = await verifyDrawingOutput([{ out, name: "List 1" }], "dxf", frozen);
    expect(r1.state).toBe("mismatch");
    expect(r1.errors.join("\n")).toMatch(/chybí kóta/);
    expect(readDxfPage(new TextDecoder().decode(frozen), out.sheet).lines).toHaveLength(0);
    // jen hladina kót vypnutá (záporná barva) → chybí kóty, obrys listu zůstane
    const kotyOff = patch((n, c, v) => (c === 62 && /^KOTY$/i.test(n) ? `-${v.trim()}` : null));
    const r2 = await verifyDrawingOutput([{ out, name: "List 1" }], "dxf", kotyOff);
    expect(r2.state).toBe("mismatch");
    expect(r2.errors.join("\n")).toMatch(/chybí kóta/);
    const pg = readDxfPage(new TextDecoder().decode(kotyOff), out.sheet);
    expect(pg.lines.length).toBeGreaterThan(0);
    expect(pg.texts.some((t) => t.layer === "KOTY")).toBe(false);
  });

  it("entita s 60 = 1 (neviditelná) se nečte; hladina 0 bez tabulky se čte", () => {
    const d = (ents: string, tables = "") => `0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n70\n1\n${tables}0\nENDTAB\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${ents}0\nENDSEC\n0\nEOF\n`;
    const line = (extra = "") => `0\nLINE\n8\n0\n${extra}10\n0\n20\n0\n11\n10\n21\n0\n`;
    expect(readDxfPage(d(line()), { w: 100, h: 100 }).lines).toHaveLength(1);
    expect(readDxfPage(d(line("60\n1\n")), { w: 100, h: 100 }).lines).toHaveLength(0);
    expect(readDxfPage(d(line(), "0\nLAYER\n2\n0\n70\n0\n62\n-7\n"), { w: 100, h: 100 }).lines).toHaveLength(0);
    expect(readDxfPage(d(line(), "0\nLAYER\n2\n0\n70\n0\n62\n7\n"), { w: 100, h: 100 }).lines).toHaveLength(1);
  });
});
