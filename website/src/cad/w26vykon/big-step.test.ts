/** Vlna 26, A5: čtení sestavy STEP po blocích – stejný výsledek jako z paměti, posuny nad 4 GB, data dílů až na vyžádání. */
import { mkdtempSync, openAsBlob, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { backBlob, blobId, blobOf, blobsPending, blobSize, BLOB_PREFIX, ensureBlobs, ensureDocBlobs, missingBlobFiles, releaseBlob } from "../blobs";
import { splitStepAssembly } from "../formats/step-assembly";
import { indexStep, pointsBox, typeOf } from "../formats/step-tree";
import { emptyDoc, type CadDoc } from "../types";
import { heldSource, PagedBytes, type ByteSource } from "./byte-source";
import { fsSource } from "./lite-fs";
import { readSlices } from "./read-slices";

const enc = new TextEncoder();
/** `n` dílů (bod + plocha) v jedné sestavě; čísla entit jdou za sebou jako ze zapisovače */
function asm(n: number, eol = "\n"): string {
  const l: string[] = [];
  let id = 0;
  const add = (t: string) => (l.push(`#${++id} = ${t};`), id);
  const ctx = add("( GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNIT_ASSIGNED_CONTEXT((#2)) REPRESENTATION_CONTEXT('','') )");
  add("( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )");
  const org = add("CARTESIAN_POINT('',(0.,0.,0.))");
  const z = add("DIRECTION('',(0.,0.,1.))");
  const x = add("DIRECTION('',(1.,0.,0.))");
  const ax0 = add(`AXIS2_PLACEMENT_3D('',#${org},#${z},#${x})`);
  const product = (name: string, items: string) => {
    const p = add(`PRODUCT('${name}','${name}; čep ''A''','',())`);
    const pdf = add(`PRODUCT_DEFINITION_FORMATION('','',#${p})`);
    const pd = add(`PRODUCT_DEFINITION('design','',#${pdf},$)`);
    const pds = add(`PRODUCT_DEFINITION_SHAPE('','',#${pd})`);
    const rep = add(`SHAPE_REPRESENTATION('',(${items}),#${ctx})`);
    add(`SHAPE_DEFINITION_REPRESENTATION(#${pds},#${rep})`);
    return { pd, rep };
  };
  const root = product("Linka", `#${ax0}`);
  for (let i = 0; i < n; i++) {
    const p1 = add(`CARTESIAN_POINT('',(${i}.,0.,0.))`);
    const p2 = add(`CARTESIAN_POINT('',(${i + 10}.,20.,${i % 7}.5))`);
    const face = add(`ADVANCED_FACE('',(#${p1},#${p2}),$,.T.)`);
    const c = product(`Dil ${i}`, `#${face}`);
    const at = add(`CARTESIAN_POINT('',(${i * 5}.,0.,0.))`);
    const ax = add(`AXIS2_PLACEMENT_3D('',#${at},#${z},#${x})`);
    const idt = add(`ITEM_DEFINED_TRANSFORMATION('','',#${ax0},#${ax})`);
    const rr = add(`( REPRESENTATION_RELATIONSHIP('','',#${c.rep},#${root.rep}) REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION(#${idt}) SHAPE_REPRESENTATION_RELATIONSHIP() )`);
    const nauo = add(`NEXT_ASSEMBLY_USAGE_OCCURRENCE('${i}','v${i}','',#${root.pd},#${c.pd},$)`);
    const pds = add(`PRODUCT_DEFINITION_SHAPE('','',#${nauo})`);
    add(`CONTEXT_DEPENDENT_SHAPE_REPRESENTATION(#${rr},#${pds})`);
  }
  return ["ISO-10303-21;", "HEADER;", "FILE_SCHEMA(('AUTOMOTIVE_DESIGN'));", "ENDSEC;", "DATA;", "/* komentář; se středníkem */", ...l, "ENDSEC;", "END-ISO-10303-21;", ""].join(eol);
}
const blocks = (b: Uint8Array): ByteSource => ({ size: b.length, read: (s, e) => b.slice(s, e) });
const dir = mkdtempSync(path.join(tmpdir(), "mnbig-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("index STEP po blocích", () => {
  it("jakkoli malé bloky dají stejný index jako celý soubor v paměti", () => {
    for (const eol of ["\n", "\r\n"]) {
      const b = enc.encode(asm(12, eol));
      const a = indexStep(b);
      for (const block of [600, 777, 4096]) {
        const c = indexStep(blocks(b), { block });
        expect([c.count, c.maxId, c.schema, c.complete]).toEqual([a.count, a.maxId, a.schema, true]);
        expect(c.lo).toEqual(a.lo);
        expect(c.len).toEqual(a.len);
        expect(c.byType).toEqual(a.byType);
      }
      const cut = indexStep(blocks(b.slice(0, b.length - 300)), { block: 700 });
      expect(cut.complete).toBe(false);
      expect(cut.count).toBeLessThan(a.count);
    }
  });

  it("posuny nad 4 GB: příkazy za velkou mezerou se najdou a přečtou", () => {
    // hlavička, 4,1 GB mezer (vyrobí se po oknech), pak data
    const txt = asm(3);
    const at = txt.indexOf("#1 =");
    const [head, tail] = [enc.encode(txt.slice(0, at)), enc.encode(txt.slice(at))];
    const gap = Math.round(4.1 * 1024 ** 3);
    const size = head.length + gap + tail.length;
    const src: ByteSource = {
      size,
      read(s, e) {
        const o = new Uint8Array(e - s).fill(32);
        if (s < head.length) o.set(head.subarray(s, Math.min(head.length, e)));
        const t0 = head.length + gap;
        if (e > t0) o.set(tail.subarray(Math.max(0, s - t0), e - t0), Math.max(0, t0 - s));
        return o;
      },
    };
    const ix = indexStep(src, { block: 64 * 1048576 });
    expect(ix.count).toBe(indexStep(enc.encode(txt)).count);
    expect(ix.hi[1]).toBe(1);
    expect(typeOf(ix, 3)).toBe("CARTESIAN_POINT");
  }, 60_000);

  it("sestava ze souboru = sestava z paměti: strom, otisky i data dílů; v paměti nic nezůstane", async () => {
    const b = enc.encode(asm(40));
    const file = path.join(dir, "a.step");
    writeFileSync(file, b);
    const a = splitStepAssembly(b)!;
    const seen: number[] = [];
    const c = splitStepAssembly(fsSource(file), undefined, (d) => seen.push(d))!;
    expect(c.nodes).toEqual(a.nodes);
    expect(c.roots).toEqual(a.roots);
    expect(c.leafInstances).toBe(40);
    const blob = await openAsBlob(file);
    for (const [i, p] of c.parts.entries()) {
      expect(p.bytes.length).toBe(0);
      expect(p.id).toBe(blobId(a.parts[i].bytes));
      const back = await readSlices(blob, p.slices!);
      expect(back).toEqual(a.parts[i].bytes);
      // sousední entity jsou jeden úsek, ne úsek na entitu
      expect(p.slices!.ranges.length).toBeLessThan(24);
    }
    expect(c.parts[3].box).toEqual([[3, 0, 0], [13, 20, 3.5]]);
    writeFileSync(file, "ISO-10303-21; zmeneno");
    await expect(readSlices(blob, c.parts[0].slices!)).rejects.toThrow(/změnil/);
  });
  it("soubor do povolených stránek se z disku přečte jednou, větší po stránkách – výsledek je stejný", () => {
    const b = enc.encode(asm(4000)); // přes 1 MB, úseky dílů tedy přecházejí hranici stránek
    expect(b.length).toBeGreaterThan(2 * 1048576);
    const a = splitStepAssembly(b)!;
    const run = (pages?: number) => {
      const reads: [number, number][] = [];
      const c = splitStepAssembly({ size: b.length, pages, read: (s, e) => (reads.push([s, e]), b.slice(s, e)) })!;
      expect(c.nodes).toEqual(a.nodes);
      expect(c.parts.map((p) => p.id)).toEqual(a.parts.map((p) => blobId(p.bytes)));
      return reads;
    };
    // vlna 27: dřív 4 000 dílů = tisíce malých čtení (v prohlížeči každé kolem milisekundy)
    expect(run()).toEqual([[0, b.length]]);
    const paged = run(2);
    expect(paged.length).toBeGreaterThan(1);
    expect(paged.length).toBeLessThan(200);
  });
  it("krátký úsek přes hranici stránek se složí ze stránek, dlouhý se čte rovnou", () => {
    const b = Uint8Array.from({ length: 3 * 1048576 }, (_, i) => (i * 31) >> 3);
    let n = 0;
    const p = new PagedBytes({ size: b.length, read: (s, e) => (n++, b.slice(s, e)) }, 2);
    expect(p.slice(1048570, 1048590)).toEqual(b.slice(1048570, 1048590));
    expect(p.slice(1048500, 1048600)).toEqual(b.slice(1048500, 1048600));
    expect(n).toBe(2);
    expect(p.slice(10, 2 * 1048576 + 10)).toEqual(b.slice(10, 2 * 1048576 + 10));
    expect(n).toBe(3);
  });
  it("podržený soubor se po rozdělení z paměti pustí, vstup volajícího ne", () => {
    const b = enc.encode(asm(3));
    const held = heldSource({ size: b.length, read: (s, e) => b.slice(s, e) });
    expect(held.bytes).toBeUndefined();
    held.read(0, b.length);
    const all = held.bytes!;
    expect(all).toEqual(b);
    held.close!();
    expect(all.length).toBe(0);
    splitStepAssembly(b);
    expect(b.length).toBeGreaterThan(0);
  });
  it("souřadnice bodů se čtou přesně jako Number(text)", () => {
    let r = 7;
    const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647;
    const nums = ["0.", "-0.", "+1.5", ".5", "1E3", "-1.E-3", "1.e+05", "123456789.12345678", "1.7976931348623157E308", "4.9E-324", "0.1", "1.E-23", "9007199254740993.", "0.000000000000000000000001"];
    for (let i = 0; i < 3000; i++) nums.push(((rnd() - 0.5) * 10 ** Math.floor(rnd() * 12 - 4)).toString().toUpperCase(), ((rnd() - 0.5) * 1000).toFixed(Math.floor(rnd() * 14)));
    for (const t of nums) expect([t, pointsBox(enc.encode(`#1=CARTESIAN_POINT('',(${t}, ${t} ,1.));`))![0].slice(0, 2)]).toEqual([t, [Number(t), Number(t)]]);
    for (const t of ["", "x", "1.E", "1.2.3", "#4", "-"]) expect(pointsBox(enc.encode(`#1=CARTESIAN_POINT('',(1.,${t},1.));`))).toBeNull();
  });
  it("obálka bodů přepočte jednotky a přeskočí cizí zápis", () => {
    expect(pointsBox(enc.encode("#1=CARTESIAN_POINT ( 'a' , ( 1. , -2.E0 , 3.) ) ;\n#2 = CARTESIAN_POINT('',(5.,6.));\n#3 = LINE('',#1);"), 25.4)).toEqual([[25.4, -50.8, 3 * 25.4], [25.4, -50.8, 3 * 25.4]]);
    expect(pointsBox(enc.encode("#1 = LINE('');"))).toBeNull();
  });
});

describe("data dílů ze souboru až na vyžádání", () => {
  const doc = (ref: string): CadDoc => ({ ...emptyDoc("S"), kind: "assembly", components: [{ id: "c", name: "c", source: { kind: "file", fileName: "d.step", format: "step", data: ref }, placement: { position: [0, 0, 0], rotation: [0, 0, 0] } }] }) as CadDoc;
  it("načte se jen potřebné, po předání jádru se pustí a jde přečíst znovu", async () => {
    let n = 0;
    for (const id of ["f1", "f2"]) backBlob(id, 3, async () => (n++, new Uint8Array([1, 2, 3])));
    const [r1, r2] = [BLOB_PREFIX + "f1", BLOB_PREFIX + "f2"];
    expect(blobSize(r1)).toBe(3);
    expect(blobsPending([r1])).toBe(true);
    expect(missingBlobFiles(doc(r1))).toEqual([]); // nejsou ztracená
    await ensureBlobs(); // otevření z mezipaměti: soubor se kvůli tomu nečte
    expect(n).toBe(0);
    await ensureBlobs([r1]);
    expect(blobOf(r1)?.length).toBe(3);
    expect(blobOf(r2)).toBeUndefined();
    releaseBlob(r1);
    expect(blobOf(r1)).toBeUndefined();
    await ensureDocBlobs(doc(r1));
    expect(n).toBe(2);
  });
  it("uložení sestavy nad mez skončí hláškou dřív, než se začnou číst data", async () => {
    let n = 0;
    backBlob("huge", 2 * 1024 ** 3, async () => (n++, new Uint8Array(0)));
    await expect(ensureDocBlobs(doc(BLOB_PREFIX + "huge"))).rejects.toThrow(/2048 MB/);
    expect(n).toBe(0);
  });
});
