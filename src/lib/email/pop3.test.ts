import { describe, it, expect } from "vitest";
import net from "node:net";
import { Pop3Client } from "./pop3";

/**
 * POP3 klient — příjem odpovědí (bez sítě: data se podávají přímo jako pakety ze socketu).
 * 8. 12.: velká zpráva (přílohy) se zpracovávala kvadraticky — každý paket kopíroval a prohledával
 * vše dosud přijaté (20 MB ≈ 8 s, 35 MB ≈ 24 s CPU) a stahování schránky nestihlo časový limit.
 */

type Raw = {
  read(multi: boolean): Promise<{ line: string; body?: Buffer }>;
  onData(d: Buffer): void;
  close(): void;
};
const client = (): Raw => new (Pop3Client as unknown as { new (s: net.Socket, t: number): Raw })(new net.Socket(), 8000);

/** Podá data po paketech dané velikosti. */
function feed(c: Raw, data: Buffer, size: number) {
  for (let i = 0; i < data.length; i += size) c.onData(data.subarray(i, i + size));
}

describe("POP3 klient — příjem odpovědí", () => {
  it("víceřádková odpověď: konec rozdělený mezi pakety, tečkování, prázdné tělo, dvě odpovědi v jednom paketu", async () => {
    const msg = "Subject: Test\r\n\r\nprvni\r\n..tecka na zacatku\r\n.. \r\nposledni";
    for (const size of [1, 2, 3, 5, 7, 64, 4096]) {
      const c = client();
      const p = c.read(true);
      feed(c, Buffer.from(`+OK 99 octets\r\n${msg}\r\n.\r\n`, "latin1"), size);
      const r = await p;
      expect(r.line).toBe("+OK 99 octets");
      expect(r.body!.toString("latin1")).toBe("Subject: Test\r\n\r\nprvni\r\n.tecka na zacatku\r\n. \r\nposledni");
      c.close();
    }
    // prázdné tělo
    const e = client();
    const pe = e.read(true);
    feed(e, Buffer.from("+OK\r\n.\r\n", "latin1"), 2);
    expect((await pe).body!.length).toBe(0);
    e.close();
    // chyba místo víceřádkové odpovědi = jen řádek
    const x = client();
    const px = x.read(true);
    x.onData(Buffer.from("-ERR no such message\r\n"));
    expect(await px).toEqual({ line: "-ERR no such message" });
    x.close();
    // dvě odpovědi najednou (STAT + víceřádková) a třetí rozdělená
    const d = client();
    const p1 = d.read(false);
    const p2 = d.read(true);
    const p3 = d.read(false);
    d.onData(Buffer.from("+OK 2 320\r\n+OK\r\n1 a\r\n2 b\r\n.\r\n+OK by"));
    d.onData(Buffer.from("e\r\n"));
    expect((await p1).line).toBe("+OK 2 320");
    expect((await p2).body!.toString()).toBe("1 a\r\n2 b");
    expect((await p3).line).toBe("+OK bye");
    d.close();
  });

  it("20MB zpráva po 16kB paketech (TLS) se přijme rychle — dřív ≈ 8 s čistého CPU", async () => {
    const line = `${"A".repeat(76)}\r\n`;
    const count = Math.round((20 * 1024 * 1024) / line.length);
    const data = Buffer.from(`+OK\r\n${line.repeat(count)}.\r\n`, "latin1");
    const c = client();
    const p = c.read(true);
    const t0 = Date.now();
    feed(c, data, 16384);
    const r = await p;
    const ms = Date.now() - t0;
    expect(r.body!.length).toBe(count * line.length - 2);
    expect(ms).toBeLessThan(2500);
    c.close();
  }, 60_000);
});
