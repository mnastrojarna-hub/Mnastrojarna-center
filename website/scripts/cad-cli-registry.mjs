/**
 * Stálá adresa balíku MCADu na našem webu (vlna 28, AG28-05): malý statický registr npm vedle distribuce CLI.
 *
 *   npx -y --registry=https://www.mnastrojarna.cz/cad/cli/ mncad balik "…"
 *
 * Soubor `<outRoot>/mncad` (popis balíku, JSON bez přípony) vznikne při každém sestavení a vede na .tgz ve
 * složce verze. Leží vedle složek verzí schválně: npm 12 pustí jen .tgz pod adresou registru. Proč registr, a ne pevné jméno souboru .tgz: npx si balík z pevné adresy uloží a další verzi už
 * nestáhne a npm 12 adresu souboru bez další volby odmítne. S registrem se verze ověří při každém spuštění (zkoušeno
 * s npm 10, 11 a 12) a npm zkontroluje otisk SHA-512.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const VERSION_DIR = /^\d+\.\d+\.\d+-[0-9a-f]{8}$/;

/** popis balíku ze složek verzí v `outRoot`; `latest` = právě sestavená verze */
export function packument(outRoot, latest, site = "https://www.mnastrojarna.cz") {
  const versions = {};
  const time = {};
  for (const v of fs.readdirSync(outRoot).filter((d) => VERSION_DIR.test(d))) {
    const tgz = path.join(outRoot, v, `mncad-${v}.tgz`);
    const pj = path.join(outRoot, v, "package.json");
    if (!fs.existsSync(tgz) || !fs.existsSync(pj)) continue;
    const data = fs.readFileSync(tgz);
    versions[v] = {
      ...JSON.parse(fs.readFileSync(pj, "utf8")),
      dist: {
        tarball: `${site}/cad/cli/${v}/mncad-${v}.tgz`,
        integrity: `sha512-${crypto.createHash("sha512").update(data).digest("base64")}`,
        shasum: crypto.createHash("sha1").update(data).digest("hex"),
      },
    };
    time[v] = fs.statSync(tgz).mtime.toISOString();
  }
  if (!versions[latest]) return null;
  return { name: "mncad", "dist-tags": { latest }, versions, time: { modified: time[latest], ...time } };
}

/** zapíše registr do `<outRoot>/mncad` (bez .tgz ho smaže – popis by vedl na soubor, který není) */
export function writeRegistry(outRoot, latest) {
  const p = packument(outRoot, latest);
  const file = path.join(outRoot, "mncad");
  fs.rmSync(file, { recursive: true, force: true });
  if (!p) return null;
  fs.writeFileSync(file, JSON.stringify(p) + "\n");
  return file;
}
