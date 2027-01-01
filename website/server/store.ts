/**
 * Úlohy na disku (SV28-02): `<data>/firmy/<otisk firmy>/<číslo>/` – `klic` (zabalený), `zaznam` (celé zadání i stav), `vstup-N`,
 * `bod` (průběžný stav složky), `vystup-N`. Všechno kromě čísla úlohy je šifrované; názvy dílů ani firem na disku čitelné nejsou.
 */
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Who } from "./auth";
import { firmTag, newJobKey, openBytes, openJobKey, openParts, sealBytes, SealWriter, writeAtomic, type JobKey } from "./crypt";

export type InFile = { name: string; bytes: number };
export type OutFile = { /** cesta ve výstupní složce */ name: string; format: string; bytes: number; sha256: string; /** vnitřní soubor MCADu: nenabízí se, slouží navazující úloze */ inner?: true; preview?: true };
export type JobStatus = "queued" | "running" | "done" | "failed" | "cancelled";
/** proč úloha neskončila v pořádku */
export type Reason = "script" | "strict" | "input" | "crash" | "time" | "memory" | "disk" | "server";
export type JobSpec = { kind: "script"; script: string; formats: string; strict: boolean; lang: "cs" | "en" | "de" } | { kind: "tool"; tool: string; input: Record<string, unknown>; lang: "cs" | "en" | "de" };
export type Progress = { line?: number; lines?: number; steps?: number; what?: string; at: number };
export type Job = {
  v: 1;
  id: string;
  tag: string;
  firm: string;
  user: string;
  priority: number;
  spec: JobSpec;
  files: InFile[];
  /** úloha, na jejíž výstupy tahle navazuje */
  after?: string;
  created: number;
  started?: number;
  ended?: number;
  expires?: number;
  status: JobStatus;
  reason?: Reason;
  /** spuštění celkem a pádů za sebou */
  runs: number;
  crashes: number;
  alone?: boolean;
  /** odpočítané minuty a spotřebovaný čas výpočtu ze všech spuštění [s] */
  minutes: number;
  usedSec: number;
  settled?: boolean;
  peakMB: number;
  cpuSec: number;
  /** ok = výpočet prošel bez chyby */
  ok?: boolean;
  outs: OutFile[];
  text?: string;
  result?: Record<string, unknown>;
  progress?: Progress;
};
export type Upload = { id: string; tag: string; user: string; name: string; bytes: number; expires: number };

const ALPHA = "0123456789abcdefghjkmnpqrstvwxyz";
const newId = (kind: "S" | "N"): string => `${kind}-${[...randomBytes(20)].map((b) => ALPHA[b % 32]).join("")}`;
export const JOB_ID = /^S-[0-9a-hjkmnp-tv-z]{20}$/;
export const UPLOAD_ID = /^N-[0-9a-hjkmnp-tv-z]{20}$/;

export class Store {
  private readonly root: string;
  private readonly keys = new Map<string, JobKey>();
  constructor(private readonly master: Buffer, dataDir: string) {
    this.root = path.join(dataDir, "firmy");
    fs.mkdirSync(this.root, { recursive: true, mode: 0o700 });
  }
  tag(firm: string): string {
    return firmTag(this.master, firm);
  }
  private dir(x: { tag: string; id: string }): string {
    return path.join(this.root, x.tag, x.id);
  }
  private make(tag: string, id: string): void {
    const dir = this.dir({ tag, id });
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const { jk, wrapped } = newJobKey(this.master, tag, id);
    writeAtomic(path.join(dir, "klic"), wrapped);
    this.keys.set(id, jk);
  }
  private key(x: { tag: string; id: string }): JobKey {
    let k = this.keys.get(x.id);
    if (!k) this.keys.set(x.id, (k = openJobKey(this.master, x.tag, x.id, fs.readFileSync(path.join(this.dir(x), "klic")))));
    return k;
  }

  create(who: Who, spec: JobSpec, files: InFile[], after?: string): Job {
    const job: Job = { v: 1, id: newId("S"), tag: this.tag(who.firm), firm: who.firm, user: who.user, priority: who.priority, spec, files, ...(after ? { after } : {}), created: Date.now(), status: "queued", runs: 0, crashes: 0, minutes: 0, usedSec: 0, peakMB: 0, cpuSec: 0, outs: [] };
    this.make(job.tag, job.id);
    return job;
  }
  save(j: Job): void {
    writeAtomic(path.join(this.dir(j), "zaznam"), sealBytes(this.key(j), "zaznam", Buffer.from(JSON.stringify(j))));
  }
  saveUpload(u: Upload): void {
    writeAtomic(path.join(this.dir(u), "zaznam"), sealBytes(this.key(u), "zaznam", Buffer.from(JSON.stringify(u))));
  }
  newUpload(tag: string): string {
    const id = newId("N");
    this.make(tag, id);
    return id;
  }
  writer(x: { tag: string; id: string }, name: string): SealWriter {
    return new SealWriter(path.join(this.dir(x), name), this.key(x), name);
  }
  parts(x: { tag: string; id: string }, name: string): Generator<Buffer> {
    return openParts(path.join(this.dir(x), name), this.key(x), name);
  }
  has(x: { tag: string; id: string }, name: string): boolean {
    return fs.existsSync(path.join(this.dir(x), name));
  }
  drop(x: { tag: string; id: string }, name: string): void {
    fs.rmSync(path.join(this.dir(x), name), { force: true });
  }
  /** smaže úlohu; klíč jde první, zbytek je od té chvíle nečitelný */
  remove(x: { tag: string; id: string }): void {
    const dir = this.dir(x);
    fs.rmSync(path.join(dir, "klic"), { force: true });
    this.keys.delete(x.id);
    fs.rmSync(dir, { recursive: true, force: true });
  }
  /** vše, co na disku přežilo restart; nečitelný zbytek (nedokončené založení, cizí klíč) vrátí jen jako počet */
  load(): { jobs: Job[]; uploads: Upload[]; broken: number } {
    const jobs: Job[] = [];
    const uploads: Upload[] = [];
    let broken = 0;
    for (const tag of fs.readdirSync(this.root)) {
      for (const id of fs.readdirSync(path.join(this.root, tag))) {
        try {
          const rec = JSON.parse(openBytes(this.key({ tag, id }), "zaznam", fs.readFileSync(path.join(this.root, tag, id, "zaznam"))).toString()) as Job & Upload;
          if (JOB_ID.test(id)) jobs.push(rec);
          else uploads.push(rec);
        } catch {
          this.keys.delete(id);
          broken++;
          // bez klíče nebo záznamu (pád při zakládání) už nepůjde přečíst nikdy; cizí hlavní klíč je omyl nastavení, nic nemaže
          const dir = path.join(this.root, tag, id);
          if (Date.now() - fs.statSync(dir).mtimeMs > 86_400_000 && !["klic", "zaznam"].every((f) => fs.existsSync(path.join(dir, f)))) fs.rmSync(dir, { recursive: true, force: true });
        }
      }
    }
    return { jobs, uploads, broken };
  }
}
