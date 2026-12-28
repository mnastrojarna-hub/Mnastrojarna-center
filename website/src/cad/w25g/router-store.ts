/**
 * Vlna 25 kolo 7 (stopa qr): místní úložiště přesně podle návodu public/cad/mistni-uloziste.md – `php -S 127.0.0.1:<port>
 * -t <web> <web>/cad/share/router.php` nad KOPIÍ public/cad/share (index.php, store.php, router.php), BEZ podvržených
 * stránek /s a /cad (ty obslouží směrovač). `router: false` = týž server bez směrovače. Nikdy produkce ani Supabase.
 */
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { noteBug } from "../w28hlaseni/quiet";

const SHARE = path.resolve(__dirname, "../../../public/cad/share");

export async function routerStore(o: { router?: false } = {}): Promise<{ base: string; stop: () => void } | null> {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "mn-w25g-"));
  const www = path.join(root, "web");
  fs.mkdirSync(path.join(www, "cad", "share"), { recursive: true });
  for (const f of ["index.php", "store.php", "router.php"]) fs.copyFileSync(path.join(SHARE, f), path.join(www, "cad", "share", f));
  const port = await new Promise<number>((res, rej) => {
    const sv = net.createServer();
    sv.once("error", rej);
    sv.listen(0, "127.0.0.1", () => {
      const pt = (sv.address() as net.AddressInfo).port;
      sv.close(() => res(pt));
    });
  });
  const args = ["-S", `127.0.0.1:${port}`, "-t", www, ...(o.router === false ? [] : [path.join(www, "cad", "share", "router.php")])];
  const php: ChildProcess = spawn("php", args, { stdio: "ignore" });
  const stop = () => {
    php.kill();
    fs.rmSync(root, { recursive: true, force: true });
  };
  const base = `http://127.0.0.1:${port}/cad/share/`;
  for (let i = 0; i < 200; i++) {
    try {
      if ((await fetch(`${base}?ping`)).ok) return { base, stop };
    } catch (bug0) {
      noteBug(bug0, "router-store.routerStore");
      /* ještě neběží */
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  stop();
  return null;
}
