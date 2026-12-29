import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { projectFile } from "../engine/files";
import { readDocument } from "../engine/open-file";
import { writeZip } from "../formats/zip";
import type { CadDoc } from "../types";
import { endJobInDocs } from "../w25hook2/end-job";
import { stampZip } from "../w28hlaseni/stamp-zip";
import { PACK_FROM, packProject, readProjectText } from "./pack-file";
import { projectFileBytes, projectFileText } from "./pack-file-node";

/** projekt nad mez: mnoho různých prvků */
const big = (extra: object = {}): CadDoc =>
  ({ app: "mnastrojarna-cad", version: 2, name: "Velký", kind: "part", material: "ocel", features: Array.from({ length: 30000 }, (_, i) => ({ id: `f${i}`, type: "cylinder", name: `Válec příliš žluťoučký ${i}`, radius: 1 + i / 7, height: 10, position: [i, 0, 0], axis: "Z", mode: "new", suppressed: true })), ...extra }) as unknown as CadDoc;

/** VE28-12: velký projekt zabalený, malý čitelný; otevře se obojí */
describe("zabalený projekt .mcad", () => {
  it("malý zůstane textem, velký se zabalí a přečte stejně v prohlížeči i na disku", async () => {
    const small = new TextEncoder().encode('{"name":"ř"}');
    expect(await packProject(small)).toBe(small);
    expect(await readProjectText(small)).toBe('{"name":"ř"}');
    const data = projectFile(big(), "x").data;
    expect(data.length).toBeGreaterThan(PACK_FROM);
    const packed = await packProject(data);
    expect(packed.length).toBeLessThan(data.length / 3);
    expect(await packProject(packed)).toBe(packed);
    const text = new TextDecoder().decode(data);
    expect((await readProjectText(packed)) === text).toBe(true);
    expect((await readProjectText(new Blob([packed as BlobPart]))) === text).toBe(true);
    expect(projectFileText(Buffer.from(packed)) === text).toBe(true);
    expect(projectFileText(projectFileBytes(text)) === text).toBe(true);
    const doc = (await readDocument({ inputs: { read: async (name: string) => ({ name, data: packed }) }, kernel: {} } as never, "Velký.mcad")).doc;
    expect(doc.features.length).toBe(30000);
  }, 60_000);

  it("poškozený balík se neotevře", async () => {
    const packed = await packProject(projectFile(big(), "x").data);
    await expect(readProjectText(packed.slice(0, 2000))).rejects.toThrow();
  }, 60_000);

  it("ukončení zakázky a doplnění hlášení přepíší i zabalený soubor a nechají ho zabalený", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mcad-pack-"));
    try {
      const job = { id: "Z1", kind: "model", started: "2026-01-01T00:00:00Z", runs: [] };
      const file = path.join(dir, "Velký.mcad");
      const text = JSON.stringify(big({ job }));
      fs.writeFileSync(file, projectFileBytes(text));
      expect(endJobInDocs({ out: dir, job: "Z1", at: "2026-01-02T00:00:00Z" })).toEqual([file]);
      const raw = fs.readFileSync(file);
      expect(raw[0]).toBe(0x1f);
      expect((JSON.parse(projectFileText(raw)) as { job: { ended?: string } }).job.ended).toBe("2026-01-02T00:00:00Z");
      const zip = Buffer.from(writeZip([{ name: "Velký.mcad", data: new Uint8Array(projectFileBytes(text)) }]));
      let seen = "";
      const out = stampZip(zip, (t) => ((seen = t), `${t} `))!;
      expect(seen === text).toBe(true);
      stampZip(Buffer.from(out), (t) => ((seen = t), null));
      expect(seen === `${text} `).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
