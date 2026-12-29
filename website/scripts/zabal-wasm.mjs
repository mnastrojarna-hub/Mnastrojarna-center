// Vlna 28 (VE28-11): velké soubory jádra (.wasm) dostanou vedle sebe zabalenou kopii .wasm.br – hosting je sám nebalí a jádro CADu
// šlo na mobil celých 23 MB místo 4,8 MB. Kopii místo originálu posílá pravidlo v out/.htaccess (gen-htaccess.mjs).
import crypto from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import zlib from "node:zlib";

const brotli = promisify(zlib.brotliCompress);
const MIN = 500_000;
const CACHE = "node_modules/.cache/mcad-br";

export async function packWasm(dirs = ["out/_next/static/media", "out/vendor"]) {
  const files = dirs
    .filter((d) => existsSync(d))
    .flatMap((d) => readdirSync(d, { recursive: true }).map((f) => path.join(d, String(f))))
    .filter((f) => f.endsWith(".wasm"));
  mkdirSync(CACHE, { recursive: true });
  const done = [];
  await Promise.all(
    files.map(async (f) => {
      const raw = readFileSync(f);
      if (raw.length < MIN) return;
      const kept = path.join(CACHE, crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24) + ".br");
      const { BROTLI_PARAM_QUALITY: Q, BROTLI_PARAM_LGWIN: W, BROTLI_PARAM_SIZE_HINT: S } = zlib.constants;
      if (!existsSync(kept)) writeFileSync(kept, await brotli(raw, { params: { [Q]: 11, [W]: 24, [S]: raw.length } }));
      const br = readFileSync(kept);
      if (!zlib.brotliDecompressSync(br).equals(raw)) throw new Error(`${f}: zabalená kopie nesouhlasí`);
      writeFileSync(`${f}.br`, br);
      done.push(`${path.basename(f)} ${(raw.length / 1e6).toFixed(1)} → ${(br.length / 1e6).toFixed(1)} MB`);
    }),
  );
  return done;
}
