// Vygeneruje out/.htaccess pro statický export na Apache hostingu (Hosting90 / Webglobe).
// Spouští se po `STATIC_EXPORT=1 next build` (npm run build:ftp).
// Přesměrování a bezpečnostní hlavičky bere z next.config.mjs, aby byly na Vercelu i na FTP stejné.
import { rootCertificates } from "node:tls";
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { packParts, packWasm } from "./zabal-wasm.mjs";
import { preloadStart } from "./prednacteni.mjs";
import { legacy, legacyDirs, securityHeaders } from "../next.config.mjs";

if (!existsSync("out")) {
  console.error("[htaccess] složka out/ neexistuje — nejdřív spusť STATIC_EXPORT=1 next build");
  process.exit(1);
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// cíl smí nést parametry (…/cad?kod=1): lomítko na konci patří před „?“
const target = (to) => {
  const [p, q] = to.split("?");
  return (p === "/" ? "/" : p + (p.includes(".") ? "" : "/")) + (q ? "?" + q : "");
};
const rules = legacy
  .map(([from, to]) => `RewriteRule ^${esc(from.replace(/^\//, ""))}/?$ ${target(to)} [R=301,L,NC]`)
  .join("\n");
// přejmenované složky: celý obsah (obrázky…) na stejné jméno souboru v nové složce
const dirRules = legacyDirs.map(([from, to]) => `RewriteRule ^${esc(from.replace(/^\//, ""))}/(.+)$ ${to}/$1 [R=301,L,NC]`).join("\n");

const headers = securityHeaders
  .filter((h) => h.key !== "Strict-Transport-Security")
  .map((h) => `  Header always set ${h.key} "${h.value}"`)
  .join("\n");
const hsts = securityHeaders.find((h) => h.key === "Strict-Transport-Security");

const htaccess = `# Vygenerováno scripts/gen-htaccess.mjs — neupravovat ručně
DirectoryIndex index.html index.php
Options -Indexes
AddDefaultCharset utf-8

<IfModule mod_mime.c>
  AddType application/manifest+json .webmanifest
  AddType application/wasm .wasm
  AddType font/woff2 .woff2
  AddType application/javascript .mjs
  AddType application/gzip .tgz
  AddType text/x-component .txt
</IfModule>
# .txt je text/x-component kvůli RSC datům Next.js; soubory pro roboty a AI musí být text/plain
<FilesMatch "^(robots|llms|llms-full|humans|security)\\.txt$">
  ForceType text/plain
</FilesMatch>
# ověření domény pro katalog ChatGPT (public/.well-known/openai-apps-challenge, soubor bez přípony)
<Files "openai-apps-challenge">
  ForceType text/plain
</Files>
<Files "opengraph-image">
  ForceType image/png
</Files>

ErrorDocument 404 /404/index.html

<IfModule mod_rewrite.c>
  RewriteEngine On

  # mnastrojarna.cz → www.mnastrojarna.cz (zachová http/https)
  RewriteCond %{HTTP_HOST} ^mnastrojarna\\.cz$ [NC]
  RewriteCond %{HTTPS} =on
  RewriteRule ^(.*)$ https://www.mnastrojarna.cz/$1 [R=301,L]
  RewriteCond %{HTTP_HOST} ^mnastrojarna\\.cz$ [NC]
  RewriteRule ^(.*)$ http://www.mnastrojarna.cz/$1 [R=301,L]

  # Jádro CADu zabalené (.wasm.br, scripts/zabal-wasm.mjs): 4,8 MB místo 23 MB. „?cele“ = originál, když by se zabalené nenačetlo.
  <IfModule mod_headers.c>
    RewriteCond %{HTTP:Accept-Encoding} (^|[\\s,])br([\\s,;]|$)
    RewriteCond %{QUERY_STRING} !cele
    RewriteCond %{REQUEST_FILENAME}.br -f
    RewriteRule ^(.+\\.wasm)$ /$1.br [L]
  </IfModule>

  # Automatická aktualizace webu (PHP, out/nasazeni/index.php)
  RewriteRule ^nasazeni/ - [L]

  # Vzdálený MCP server MCADu: /mcp → předání do Supabase (PHP, out/mcp-predani/index.php). Bez přesměrování – klienti
  # posílají POST a přesměrování by ho ztratilo.
  RewriteRule ^mcp/?$ /mcp-predani/index.php [L]
  RewriteRule ^mcp-predani/ - [L]

  # Příjem hlášení chyb CADu (PHP, out/cad/report/index.php → databáze CADu)
  RewriteRule ^cad/report/ - [L]

  # Počítadlo používání CADu (PHP, out/cad/pocitadlo/index.php)
  RewriteRule ^cad/pocitadlo/ - [L]

  # Úložiště sdílených odkazů CADu (PHP, out/cad/share/index.php) – nikdy nepřepisovat ani nepřesměrovávat
  RewriteRule ^cad/share/ - [L]

  # Staré adresy původního webu → nové stránky
${rules}
${dirRules}

  # Chybějící lomítko na konci (statický export používá složka/index.html)
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME}/index.html -f
  RewriteRule ^(.*[^/])$ /$1/ [R=301,L]

  # Neexistující stránky v EN/DE → 404 v daném jazyce
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule ^(en|de)/ /$1/404/index.html [L]
</IfModule>

<IfModule mod_headers.c>
${headers}
  # HSTS jen přes HTTPS (na HTTP by prohlížeč hlavičku stejně ignoroval)
  Header always set ${hsts.key} "${hsts.value}" env=HTTPS
  <FilesMatch "\\.(js|css|woff2|wasm|png|jpe?g|webp|avif|svg|ico)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
  <FilesMatch "\\.wasm\\.br$">
    ForceType application/wasm
    Header set Content-Encoding br
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
  <FilesMatch "\\.(html|txt|xml|webmanifest)$">
    Header set Cache-Control "public, max-age=0, must-revalidate"
  </FilesMatch>
</IfModule>

# jádro CADu je zabalené předem – druhé zabalení by ho prohlížeči rozbilo
<IfModule mod_setenvif.c>
  SetEnvIf Request_URI "\\.wasm(\\.br)?$" no-gzip=1 no-brotli=1
</IfModule>
<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/css text/plain text/xml application/javascript application/json application/manifest+json image/svg+xml
</IfModule>
`;

writeFileSync("out/.htaccess", htaccess);
for (const l of [...(await packWasm()), ...(await packParts())]) console.log(`[htaccess] zabaleno: ${l}`);
console.log(`[htaccess] out/.htaccess zapsán (${legacy.length + legacyDirs.length} přesměrování)`);

// Úložiště krátkých sdílených odkazů CADu: PHP skript + jeho .htaccess / .user.ini (statický export kopíruje public/,
// pro jistotu se soubory doplní, kdyby chyběly – např. tečkové soubory).
const SHARE = ["index.php", ".htaccess", ".user.ini"];
mkdirSync("out/cad/share", { recursive: true });
for (const f of SHARE) if (!existsSync(`out/cad/share/${f}`) && existsSync(`public/cad/share/${f}`)) copyFileSync(`public/cad/share/${f}`, `out/cad/share/${f}`);
const missing = SHARE.filter((f) => !existsSync(`out/cad/share/${f}`));
if (missing.length) console.warn(`[htaccess] POZOR: v out/cad/share chybí ${missing.join(", ")} – krátké sdílené odkazy CADu nebudou fungovat`);
else console.log("[htaccess] out/cad/share/ (index.php, .htaccess, .user.ini) – úložiště krátkých sdílených odkazů CADu; po nahrání ověřte https://www.mnastrojarna.cz/cad/share/?ping");

// CLI mcad (scripts/cad-cli-build.mjs, prebuild): verzované složky cad/cli/<verze>/ jsou neměnné (rok v mezipaměti),
// ukazatel latest.json a README.txt se nesmí ukládat do mezipaměti; .txt jako text/plain (ne RSC text/x-component).
if (existsSync("out/cad/cli")) {
  writeFileSync(
    "out/cad/cli/.htaccess",
    `# Vygenerováno scripts/gen-htaccess.mjs — CLI mcad (verzované svazky cad/cli/<verze>/)
<IfModule mod_mime.c>
  AddType application/javascript .mjs
  AddType application/gzip .tgz
  AddType application/wasm .wasm
  AddType application/json .json
  AddType text/plain .txt
</IfModule>
# odkazy ze starého jména programu
<IfModule mod_alias.c>
  RedirectMatch 302 ^/cad/cli/(.*)mncad\\.(mjs|mcpb)$ /cad/cli/$1mcad.$2
</IfModule>
<Files "SHA256SUMS">
  ForceType text/plain
</Files>
# popis balíku pro npx (cad/cli/mncad, soubor bez přípony)
<Files "mncad">
  ForceType application/json
</Files>
<IfModule mod_headers.c>
  <FilesMatch "\\.(mjs|tgz|wasm|ttf)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
  <FilesMatch "^(latest\\.json|README\\.txt|mncad)$">
    Header set Cache-Control "no-cache, max-age=0, must-revalidate"
  </FilesMatch>
</IfModule>
`,
  );
  console.log("[htaccess] out/cad/cli/.htaccess zapsán (MIME .mjs/.tgz, bez mezipaměti latest.json a README.txt)");
} else console.warn("[htaccess] POZOR: out/cad/cli chybí – CLI mcad se nepublikuje (npm run cad:cli)");

// Vzdálený MCP server MCADu: předání (mcp-predani/index.php) a svazek funkce (cad/mcp, vkládá se odkazem do Supabase)
if (existsSync("out/mcp-predani/index.php")) {
  for (const f of [".htaccess", ".user.ini"]) if (!existsSync(`out/mcp-predani/${f}`)) copyFileSync(`public/mcp-predani/${f}`, `out/mcp-predani/${f}`);
  console.log("[htaccess] out/mcp-predani/ – vzdálený MCP server; po nahrání ověřte https://www.mnastrojarna.cz/mcp?stav");
} else console.warn("[htaccess] POZOR: out/mcp-predani chybí – adresa /mcp nebude fungovat");
if (existsSync("out/cad/mcp")) {
  writeFileSync(
    "out/cad/mcp/.htaccess",
    `# Vygenerováno scripts/gen-htaccess.mjs — svazek vzdáleného MCP serveru
AddType application/javascript .mjs
AddType text/plain .txt
<IfModule mod_headers.c>
  Header set Cache-Control "no-cache, max-age=0, must-revalidate"
</IfModule>
`,
  );
}

// Automatická aktualizace webu (nasazeni/index.php): kořenové certifikáty pro ověření HTTPS GitHubu – PHP na hostingu
// může mít vlastní sadu zastaralou nebo žádnou.
if (existsSync("out/nasazeni/index.php")) {
  writeFileSync("out/nasazeni/cacert.pem", rootCertificates.join("\n") + "\n");
  if (!existsSync("out/nasazeni/.htaccess")) copyFileSync("public/nasazeni/.htaccess", "out/nasazeni/.htaccess");
  console.log("[htaccess] out/nasazeni/ – automatická aktualizace webu; stav: https://www.mnastrojarna.cz/nasazeni/?stav");
} else console.warn("[htaccess] POZOR: out/nasazeni chybí – web se nebude aktualizovat sám");
for (const l of preloadStart()) console.log(`[htaccess] předstažení startu CADu ${l}`);
