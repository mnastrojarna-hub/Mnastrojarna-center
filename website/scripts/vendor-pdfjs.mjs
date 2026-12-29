// Zkopíruje čtečku PDF (pdfjs-dist, sestavení „legacy“) do public/vendor, odkud ji CAD líně načítá při vložení
// stránky PDF jako podkladu skici (src/cad/pdfjs.ts). Stejný postup jako u OpenCascade (vendor-occt.mjs).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkgDir = path.join(root, "node_modules", "pdfjs-dist");
if (!fs.existsSync(pkgDir)) {
  console.warn("[vendor-pdfjs] pdfjs-dist chybí — přeskakuji.");
  process.exit(0);
}
const { version } = JSON.parse(fs.readFileSync(path.join(pkgDir, "package.json"), "utf8"));
const outDir = path.join(root, "public", "vendor", `pdfjs-${version}`);
fs.mkdirSync(outDir, { recursive: true });
const copy = (src, dst) => {
  if (!fs.existsSync(dst) || fs.statSync(dst).size !== fs.statSync(src).size) fs.copyFileSync(src, dst);
};
// knihovna a její worker. Sestavení „legacy“ doplňuje chybějící funkce samo, kromě těchto tří – bez nich se PDF v Chromu do 118
// (poslední pro Windows 7 je 109) vůbec neotevře nebo ztratí texty. Worker má vlastní prostředí, proto do obou souborů. Změna = zvednout `?v` v pdfjs.ts.
const COMPAT = `Promise.withResolvers||(Promise.withResolvers=function(){let resolve,reject;const promise=new this((a,b)=>{resolve=a;reject=b});return{promise,resolve,reject}});
"any"in AbortSignal||(AbortSignal.any=(l)=>{const c=new AbortController();for(const s of l){if(s.aborted){c.abort(s.reason);break}s.addEventListener("abort",()=>c.abort(s.reason),{once:true,signal:c.signal})}return c.signal});
ArrayBuffer.prototype.transferToFixedLength||(ArrayBuffer.prototype.transferToFixedLength=function(n=this.byteLength){const r=new ArrayBuffer(n);new Uint8Array(r).set(new Uint8Array(this,0,Math.min(n,this.byteLength)));return r});
`;
for (const f of ["pdf.min.mjs", "pdf.worker.min.mjs"]) {
  const text = COMPAT + fs.readFileSync(path.join(pkgDir, "legacy", "build", f), "utf8");
  const dst = path.join(outDir, f);
  if (!fs.existsSync(dst) || fs.readFileSync(dst, "utf8") !== text) fs.writeFileSync(dst, text);
}
// písma pro PDF bez vložených písem, tabulky znaků, dekodéry obrázků (JPEG 2000, JBIG2) a barevné profily
for (const dir of ["standard_fonts", "cmaps", "wasm", "iccs"]) {
  const from = path.join(pkgDir, dir);
  if (!fs.existsSync(from)) continue;
  fs.mkdirSync(path.join(outDir, dir), { recursive: true });
  for (const f of fs.readdirSync(from)) if (fs.statSync(path.join(from, f)).isFile()) copy(path.join(from, f), path.join(outDir, dir, f));
}
console.log(`[vendor-pdfjs] public/vendor/pdfjs-${version} připraveno.`);
