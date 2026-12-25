// Zabalí out/ do vydání pro automatickou aktualizaci webu (public/nasazeni/index.php):
//   <cíl>/manifest.json + pack-NNN.bin. Použití: node scripts/web-release.mjs <out> <cíl> <tag> <git sha>
import { createHash } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";

const [src, dst, tag, version] = process.argv.slice(2);
if (!src || !dst || !/^web-[0-9A-Za-z.-]{1,60}$/.test(tag ?? "") || !/^[0-9a-f]{40}$/.test(version ?? "")) {
  console.error("použití: node scripts/web-release.mjs <out> <cíl> web-<číslo> <git sha 40 znaků>");
  process.exit(2);
}
const PACK = 12 * 1024 * 1024;
const sha = (b) => createHash("sha256").update(b).digest("hex");
const walk = (d, p = "") =>
  readdirSync(join(d, p), { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : 1))
    .flatMap((e) => (e.isDirectory() ? walk(d, p + e.name + "/") : e.isFile() ? [p + e.name] : []));

const list = walk(src).filter((p) => !/^(cad\/share|nasazeni)\/data\//.test(p));
for (const must of ["index.html", ".htaccess", "nasazeni/index.php", "nasazeni/cacert.pem", "cad/share/index.php", "cad/cli/latest.json", "cad/index.html"])
  if (!list.includes(must)) {
    console.error(`vydání nejde sestavit: v ${src} chybí ${must}`);
    process.exit(1);
  }
mkdirSync(dst, { recursive: true });
const packs = [];
const files = [];
const seen = new Map(); // stejný obsah jen jednou
let cur = null;
const close = () => {
  if (!cur) return;
  closeSync(cur.fd);
  packs.push({ name: cur.name, size: cur.size, sha256: cur.hash.digest("hex") });
  cur = null;
};
for (const p of list) {
  const b = readFileSync(join(src, p));
  const h = sha(b);
  let at = seen.get(h);
  if (!at) {
    if (cur && cur.size + b.length > PACK) close();
    if (!cur) {
      const name = `pack-${String(packs.length).padStart(3, "0")}.bin`;
      cur = { name, fd: openSync(join(dst, name), "w"), size: 0, hash: createHash("sha256") };
    }
    at = { k: packs.length, o: cur.size };
    writeSync(cur.fd, b);
    cur.hash.update(b);
    cur.size += b.length;
    seen.set(h, at);
  }
  files.push({ p, s: b.length, h, ...at });
}
close();
const cli = existsSync(join(src, "cad/cli/latest.json")) ? JSON.parse(readFileSync(join(src, "cad/cli/latest.json"), "utf8")).version : null;
writeFileSync(join(dst, "manifest.json"), JSON.stringify({ format: 1, tag, version, cli, created: new Date().toISOString(), packs, files }));
console.log(`vydání ${tag}: ${files.length} souborů, ${packs.length} balíků, ${(packs.reduce((a, x) => a + x.size, 0) / 1e6).toFixed(1)} MB, CLI ${cli}`);
