// VE28-11: na webu se část importů přesměruje, aby je stránka a výpočetní vlákno nestahovaly při startu. Jen sestavení pro
// prohlížeč (next.config.mjs); CLI, testy a server mají importy, jak jsou napsané. Cesty jsou od složky src/, bez přípony.
// * replicad a stavba modelu: náhrada se jmény, kterou naplní vlákno (cad/w28start/late-*.ts) – stránka je nikdy nevolá
// * rozbor textových příkazů (cad/agent): soubory startu mají náhradu, která ožije, jakmile se agent.ts odkudkoli stáhne
// * stavba prvků rozšíření a bohatých prvků (cad/ext, cad/feat): vlákno je dostane s cad/w28start/kernel-late.ts
import path from "node:path";

/** soubory startu stránky, které volají rozbor textových příkazů až po `loadTextEngine()` */
export const START_AGENT = ["cad/provenance", "cad/auto-report", "cad/agent-measure-run", "cad/engine/asm-status", "cad/engine/run-doc", "cad/w26menu/refused-sheet", "cad/w26pohyb/continue-run", "components/cad/cad-app", "components/cad/agent-api-host", "components/cad/entity-multi-pick", "components/cad/w27mcp/script-run"];

/** `from` = kdo importuje (chybí = kdokoli), `not` = pro koho neplatí, `lazy` = i pro `import()` (jinak líné importy dostanou skutečný soubor) */
export const CUTS = [
  { what: "cad/agent", to: "cad/w28start/late-agent", from: START_AGENT, lazy: true },
  { what: "cad/agent", to: "cad/w28start/fill-agent", not: START_AGENT, lazy: true },
  { what: "replicad", to: "cad/w28start/late-replicad", not: ["cad/w28start/fill-replicad"] },
  { what: "cad/build", to: "cad/w28start/late-build", not: ["cad/w28start/fill-build"] },
  { what: "cad/library/index", to: "cad/w28start/late-library", from: ["cad/agent-catalog"] },
  ...["create", "edit", "ext", "job", "sketchdraw", "tvary"].map((p) => ({ what: `cad/help/tips/${p}.cs`, to: "cad/w28start/no-tips", from: ["cad/help/tips/index"] })),
  { what: "cad/ext/index", to: "cad/ext/registry", from: ["cad/build"] },
  { what: "cad/feat/index", to: "cad/feat/registry", from: ["cad/build"] },
];

const bare = (f) => f.replace(/\\/g, "/").replace(/\.tsx?$/, "");

/** náhrada za `request` v souboru `issuer` (obojí od src/, bez přípony), nebo null */
export function cutOf(issuer, request, lazy = false) {
  for (const c of CUTS) {
    if (lazy && !c.lazy) continue;
    if (c.what !== request && c.what !== `${request}/index`) continue;
    if (c.to === issuer || c.not?.includes(issuer) || (c.from && !c.from.includes(issuer))) continue;
    return c.to;
  }
  return null;
}

export class StartCutsPlugin {
  constructor(webpack, src) {
    this.webpack = webpack;
    this.src = src;
  }
  apply(compiler) {
    const src = this.src;
    new this.webpack.NormalModuleReplacementPlugin(/^(\.|@\/|replicad$)/, (r) => {
      const issuer = r.contextInfo?.issuer;
      if (!issuer?.startsWith(src + path.sep)) return;
      const abs = r.request.startsWith("@/") ? path.join(src, r.request.slice(2)) : r.request.startsWith(".") ? path.resolve(r.context, r.request) : null;
      const to = cutOf(bare(path.relative(src, issuer)), abs ? bare(path.relative(src, abs)) : r.request, r.dependencies?.[0]?.type === "import()");
      if (to) r.request = path.join(src, to);
    }).apply(compiler);
  }
}
