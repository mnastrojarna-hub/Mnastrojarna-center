/**
 * ZIP psaný po souborech (PR28-02): hotový soubor se hned zkomprimuje a drží se jen komprimovaný, takže projekt o stovkách dílů
 * nepotřebuje paměť na všechny soubory najednou. Názvy UTF-8, složky, bez závislostí.
 */
import { crc32 } from "../formats/zip";
import { tr } from "../i18n";

type Part = Uint8Array<ArrayBuffer>;
const LIMIT = 0xfffffffe; // bez ZIP64
const own = (u: Uint8Array): Part => (u.buffer instanceof ArrayBuffer ? (u as Part) : new Uint8Array(u));

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([own(data)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
function head(sig: number, size: number, at: number, o: { method: number; crc: number; packed: number; raw: number; name: Uint8Array; when: number }): Uint8Array {
  const u = new Uint8Array(size + o.name.length);
  const v = new DataView(u.buffer);
  v.setUint32(0, sig, true);
  v.setUint16(at - 2, 20, true);
  v.setUint16(at, 0x0800, true); // UTF-8 názvy
  v.setUint16(at + 2, o.method, true);
  v.setUint32(at + 4, o.when, true);
  v.setUint32(at + 8, o.crc, true);
  v.setUint32(at + 12, o.packed, true);
  v.setUint32(at + 16, o.raw, true);
  v.setUint16(at + 20, o.name.length, true);
  u.set(o.name, size);
  return u;
}

export class ZipPack {
  private parts: Part[] = [];
  private central: Part[] = [];
  private offset = 0;
  private when: number;
  readonly names = new Map<string, number>(); // cesta → velikost obsahu
  constructor(now = new Date()) {
    this.when = ((((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) << 16) | (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  }
  get bytes(): number {
    return this.offset;
  }
  async add(path: string, data: Uint8Array): Promise<void> {
    const packed = data.length > 200 && !/\.(?:zip|png|jpe?g)$/i.test(path) ? await deflate(data) : data;
    const small = packed.length < data.length;
    const body = small ? packed : data;
    const name = new TextEncoder().encode(path);
    const o = { method: small ? 8 : 0, crc: crc32(data), packed: body.length, raw: data.length, name, when: this.when };
    const local = head(0x04034b50, 30, 6, o);
    const c = head(0x02014b50, 46, 8, o);
    new DataView(c.buffer).setUint16(4, 20, true);
    new DataView(c.buffer).setUint32(42, this.offset, true);
    if (this.offset + local.length + body.length > LIMIT) throw new Error(tr("Balík projektu je větší než 4 GB – vyberte méně položek nebo formátů."));
    this.parts.push(own(local), own(body));
    this.central.push(own(c));
    this.offset += local.length + body.length;
    this.names.set(path, data.length);
  }
  finish(): Blob {
    const size = this.central.reduce((s, x) => s + x.length, 0);
    const n = this.central.length;
    if (n > 0xffff) throw new Error(tr("Balík projektu má víc než 65 535 souborů – vyberte méně položek nebo formátů."));
    const end = new Uint8Array(22);
    const v = new DataView(end.buffer);
    v.setUint32(0, 0x06054b50, true);
    v.setUint16(8, n, true);
    v.setUint16(10, n, true);
    v.setUint32(12, size, true);
    v.setUint32(16, this.offset, true);
    return new Blob([...this.parts, ...this.central, end], { type: "application/zip" });
  }
}
