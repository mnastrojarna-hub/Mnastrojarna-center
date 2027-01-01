/**
 * Šifrování dat úloh na disku (SV28-02): AES-256-GCM po 1MB částech. Klíč úlohy je náhodný a leží vedle dat zabalený klíčem firmy;
 * klíč firmy se odvozuje z hlavního klíče serveru. Firma, úloha a název části jsou součástí ověření – soubor jedné firmy nejde
 * podstrčit druhé ani přečíst jejím klíčem. Smazáním zabaleného klíče jsou data nečitelná i ze zálohy disku.
 */
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import fs from "node:fs";

const PART = 1048576;
const TAG = 16;
const IV = 12;

const firmKey = (master: Buffer, firm: string) => Buffer.from(hkdfSync("sha256", master, Buffer.from(firm), "mcad-server/firma/1", 32));
/** název složky firmy: bez hlavního klíče z něj firmu nejde určit */
export const firmTag = (master: Buffer, firm: string): string => createHmac("sha256", master).update(`firma:${firm}`).digest("hex").slice(0, 24);

/** pořadí části a příznak poslední jsou v ověřených datech: část nejde vynechat, prohodit ani uříznout konec */
const aad = (label: string, n: number, last: boolean) => Buffer.from(`${label}|${n}|${last ? 1 : 0}`);
function seal(key: Buffer, data: Uint8Array, a: Buffer): Buffer {
  const iv = randomBytes(IV);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(a);
  return Buffer.concat([iv, c.update(data), c.final(), c.getAuthTag()]);
}
function unseal(key: Buffer, box: Buffer, a: Buffer): Buffer {
  const d = createDecipheriv("aes-256-gcm", key, box.subarray(0, IV));
  d.setAAD(a);
  d.setAuthTag(box.subarray(box.length - TAG));
  return Buffer.concat([d.update(box.subarray(IV, box.length - TAG)), d.final()]);
}

export type JobKey = { key: Buffer; label: string };
export function newJobKey(master: Buffer, firm: string, job: string): { jk: JobKey; wrapped: Buffer } {
  const key = randomBytes(32);
  return { jk: { key, label: job }, wrapped: seal(firmKey(master, firm), key, aad(`klic|${firm}|${job}`, 0, true)) };
}
export const openJobKey = (master: Buffer, firm: string, job: string, wrapped: Buffer): JobKey => ({ key: unseal(firmKey(master, firm), wrapped, aad(`klic|${firm}|${job}`, 0, true)), label: job });

/** malý záznam celý v paměti */
export const sealBytes = (jk: JobKey, name: string, data: Uint8Array): Buffer => seal(jk.key, data, aad(`${jk.label}|${name}`, 0, true));
export const openBytes = (jk: JobKey, name: string, box: Buffer): Buffer => unseal(jk.key, box, aad(`${jk.label}|${name}`, 0, true));

/** zápis přes dočasný soubor: po výpadku je na disku buď starý, nebo nový obsah */
export function writeAtomic(file: string, data: Uint8Array): void {
  const tmp = `${file}.tmp`;
  const fd = fs.openSync(tmp, "w", 0o600);
  try {
    fs.writeSync(fd, data);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
}

/** šifrovaný soubor po částech; vrací délku původních dat */
export class SealWriter {
  private readonly fd: number;
  private buf: Buffer[] = [];
  private size = 0;
  private n = 0;
  total = 0;
  constructor(private readonly file: string, private readonly jk: JobKey, private readonly name: string) {
    this.fd = fs.openSync(`${file}.tmp`, "w", 0o600);
  }
  private put(data: Buffer, last: boolean): void {
    const box = seal(this.jk.key, data, aad(`${this.jk.label}|${this.name}`, this.n++, last));
    for (let o = 0; o < box.length; ) o += fs.writeSync(this.fd, box, o);
  }
  write(data: Uint8Array): void {
    this.total += data.length;
    this.buf.push(Buffer.from(data));
    this.size += data.length;
    if (this.size <= PART) return;
    const all = Buffer.concat(this.buf);
    let o = 0;
    for (; all.length - o > PART; o += PART) this.put(all.subarray(o, o + PART), false);
    this.buf = [Buffer.from(all.subarray(o))];
    this.size = all.length - o;
  }
  end(): void {
    this.put(Buffer.concat(this.buf), true);
    fs.fsyncSync(this.fd);
    fs.closeSync(this.fd);
    fs.renameSync(`${this.file}.tmp`, this.file);
  }
  abort(): void {
    fs.closeSync(this.fd);
    fs.rmSync(`${this.file}.tmp`, { force: true });
  }
}

export function* openParts(file: string, jk: JobKey, name: string): Generator<Buffer> {
  const fd = fs.openSync(file, "r");
  try {
    const left0 = fs.fstatSync(fd).size;
    const full = PART + IV + TAG;
    const box = Buffer.allocUnsafe(full);
    for (let left = left0, n = 0; left > 0; n++) {
      const want = Math.min(full, left);
      let got = 0;
      while (got < want) {
        const r = fs.readSync(fd, box, got, want - got, null);
        if (!r) throw new Error("zkrácený soubor");
        got += r;
      }
      left -= want;
      yield unseal(jk.key, box.subarray(0, want), aad(`${jk.label}|${name}`, n, left === 0));
    }
  } finally {
    fs.closeSync(fd);
  }
}
