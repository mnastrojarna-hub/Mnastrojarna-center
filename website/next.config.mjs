import { StartCutsPlugin } from "./scripts/rezy-startu.mjs";
import { RetryPartsPlugin } from "./scripts/opakuj-casti.mjs";
import { WorkerIdsPlugin } from "./scripts/cisla-vlaken.mjs";
import { partsStamp } from "./scripts/rozdel-wasm.mjs";
import { shapeStamp } from "./scripts/otisk-tvaru.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** verze svazku CLI (public/cad/cli/latest.json); bez sestaveného CLI „0.1.0-dev“ */
function mcadCliVersion() {
  try {
    const v = JSON.parse(fs.readFileSync(new URL("./public/cad/cli/latest.json", import.meta.url), "utf8")).version;
    return /^\d+\.\d+\.\d+-[0-9a-f]{8}$/.test(v) ? v : "0.1.0-dev";
  } catch {
    return "0.1.0-dev";
  }
}

/** @type {import('next').NextConfig} */
const legacy = [
  // zakázka přejmenovaná bez roku v adrese
  ["/zakazky/upinaci-pripravek-2015", "/zakazky/upinaci-pripravek-s-celistmi"],
  ["/en/projects/clamping-fixture-2015", "/en/projects/clamping-fixture-with-jaws"],
  ["/de/projekte/spannvorrichtung-2015", "/de/projekte/spannvorrichtung-mit-wechselbacken"],
  ["/cz", "/"],
  ["/cz/o-nas/o-nas", "/o-nas"],
  ["/cz/o-nas/certifikaty", "/kvalita"],
  ["/cz/o-nas/reference", "/reference"],
  ["/cz/o-nas/galerie", "/strojovy-park"],
  ["/cz/o-nas/akce", "/kontakt"],
  ["/cz/sluzby/oblasti-cinnosti", "/sluzby"],
  ["/cz/sluzby/vyroba-dilu-na-zakazku", "/sluzby/cnc-obrabeni"],
  ["/cz/technologie/cnc-obrabeni", "/sluzby/cnc-obrabeni"],
  ["/cz/technologie/petiose-cnc-obrabeni", "/sluzby/petiose-cnc-obrabeni"],
  ["/cz/technologie/elektroerozivni-obrabeni", "/sluzby/elektroerozivni-obrabeni"],
  ["/cz/technologie/mereni-a-kontrola-kvality", "/sluzby/mereni-a-kontrola-kvality"],
  ["/cz/kariera", "/kariera"],
  ["/cz/kontakt", "/kontakt"],
  ["/cz/mapa-stranek", "/sitemap.xml"],
  ["/3d-prohlizec", "/cad"],
  // nejkratší sdílený odkaz CADu: https://mnastrojarna.cz/s#<KÓD> → /cad (část za # prohlížeč přes přesměrování zachová).
  // Parametr kod=1 řekne stránce, že příjemce přišel přes /s: bez kódu za # se CAD zeptá na kód (src/cad/share-entry.ts),
  // s kódem parametr hned zmizí z adresy.
  ["/s", "/cad?kod=1"],
  ["/en/s", "/en/cad?kod=1"],
  ["/de/s", "/de/cad?kod=1"],
  // živý sdílený odkaz CADu (vlna 24 kolo 5, K13): https://mnastrojarna.cz/l#<KÓD> → /cad?zive=1 (kód za # se zachová)
  ["/l", "/cad?zive=1"],
  ["/en/l", "/en/cad?zive=1"],
  ["/de/l", "/de/cad?zive=1"],
  // poptávkový formulář byl zrušen → kontakt (primární kontakt Vít Volný)
  ["/poptavka", "/kontakt"],
  ["/en/request-a-quote", "/en/contact"],
  ["/de/anfrage", "/de/kontakt"],
];

/** Přejmenované složky: přesměruje se celý obsah (soubor po souboru), např. obrázky zakázky bez roku v adrese. */
const legacyDirs = [
  ["/img/zakazky/upinaci-pripravek-2015", "/img/zakazky/upinaci-pripravek-s-celistmi"],
];

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

// STATIC_EXPORT=1 → čisté HTML do složky out/ pro klasický FTP hosting (Hosting90/Webglobe).
// Přesměrování a hlavičky pak řeší public/.htaccess (vygeneruje scripts/gen-htaccess.mjs).
const staticExport = process.env.STATIC_EXPORT === "1";

const nextConfig = {
  reactStrictMode: true,
  ...(staticExport ? { output: "export", trailingSlash: true } : {}),
  outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url)),
  poweredByHeader: false,
  // jen místní zkouška na stroji s málo paměti: typy a eslint se pak pouštějí zvlášť (tsc, npm run lint)
  ...(process.env.MCAD_BEZ_TYPU === "1" ? { typescript: { ignoreBuildErrors: true }, eslint: { ignoreDuringBuilds: true } } : {}),
  // jen místní rozbor výkonu: mapy zdrojů, aby profil procesoru ukázal skutečná jména funkcí
  ...(process.env.MCAD_MAPY === "1" ? { productionBrowserSourceMaps: true } : {}),
  // verze sestavení pro živý sdílený odkaz (vlna 24 kolo 5, K13): různá u účastníků → výzva k obnovení stránky
  // kolo 18 gui: verze MCADu v GUI = verze CLI (0.1.0-<hash> z public/cad/cli/latest.json, vzniká v prebuild před next build)
  env: { NEXT_PUBLIC_CAD_BUILD: process.env.NEXT_PUBLIC_CAD_BUILD || Date.now().toString(36), NEXT_PUBLIC_MCAD_VERSION: process.env.NEXT_PUBLIC_MCAD_VERSION || mcadCliVersion(), NEXT_PUBLIC_MCAD_SHAPES: shapeStamp(), NEXT_PUBLIC_WASM_BR: process.env.STATIC_EXPORT ? "1" : "", NEXT_PUBLIC_WASM_DILY: process.env.STATIC_EXPORT ? partsStamp() : "" },
  images: staticExport ? { unoptimized: true } : { formats: ["image/avif", "image/webp"] },
  webpack(config, { isServer, webpack }) {
    if (!isServer) {
      config.plugins.push(new RetryPartsPlugin(webpack)); // výpadek sítě při stahování části programu (VE28-11)
      config.plugins.push(new WorkerIdsPlugin()); // vlákna se stálým jménem – sestavení z mezipaměti jinak rozbilo jádro (VE28-13)
      config.plugins.push(new StartCutsPlugin(webpack, fileURLToPath(new URL("./src", import.meta.url)))); // co start nepotřebuje (VE28-11)
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^node:/, (r) => { r.request = r.request.replace(/^node:/, ""); }));
      // slovníky EN / DE se v prohlížeči stahují, až když jsou potřeba (cad/i18n/dicts.ts, VE28-11)
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^\.\/dicts$/, (r) => { if (/[\\/]cad[\\/]i18n$/.test(r.context)) r.request = "./dicts.web"; }));
      // Emscripten glue OpenCascade obsahuje větve pro Node — v prohlížeči je nepotřebujeme
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false, crypto: false, module: false, url: false, worker_threads: false, perf_hooks: false };
    }
    config.experiments = { ...config.experiments, asyncWebAssembly: true };
    // acad-ts (DWG/DXF) hledá typy DXF podle jména třídy (constructor.name). Minifikace produkčního buildu třídy
    // přejmenuje („h is not a DXF subclass“) – proto předpřipravený balík knihovny, který jména drží (esbuild keepNames).
    config.resolve.alias = {
      ...config.resolve.alias,
      "@node-projects/acad-ts$": fileURLToPath(new URL("./node_modules/@node-projects/acad-ts/dist/index-min.js", import.meta.url)),
    };
    return config;
  },
  ...(staticExport ? {} : {
  async redirects() {
    return [
      ...legacy.map(([source, destination]) => ({ source, destination, permanent: true })),
      ...legacyDirs.map(([from, to]) => ({ source: `${from}/:file*`, destination: `${to}/:file*`, permanent: true })),
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/vendor/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
  }),
};

export { legacy, legacyDirs, securityHeaders };
export default nextConfig;
