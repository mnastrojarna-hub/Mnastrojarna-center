// Vlna 28 (VE28-11): program se stahuje po částech až když jsou potřeba. Jediný výpadek sítě dřív shodil stránku (ChunkLoadError)
// a nestažená část výpočetního vlákna ho nechala navždy viset bez hlášení. Zavaděč (stránka i vlákna) proto stahování opakuje.

/** běží v prohlížeči uvnitř zavaděče webpacku: bez importů, vloží se jako text */
export function retryParts(req, waits, scope) {
  const plain = req.e;
  let starting = true; // části potřebné ke startu vlákna se žádají hned po zavaděči
  scope.setTimeout(() => { starting = false; }, 0);
  const online = () => new Promise((done) => {
    if (!scope.navigator || scope.navigator.onLine !== false || !scope.addEventListener) return done();
    // okno o čekání řekne (w28vazba/prubeh-okna.ts), jinak to vypadá jako zaseknutý výpočet
    const tell = (on) => { if (scope.CustomEvent && scope.dispatchEvent) scope.dispatchEvent(new scope.CustomEvent("mcad-bez-site", { detail: on })); };
    const go = () => { scope.clearTimeout(t); scope.removeEventListener("online", go); tell(false); done(); };
    const t = scope.setTimeout(go, 120000);
    scope.addEventListener("online", go);
    tell(true);
  });
  // zprávy, které přijdou, než je vlákno připravené, by prohlížeč zahodil: podrží se a doručí ve stejném pořadí
  const held = [];
  let holding = false;
  let bootLeft = 0;
  const hold = (ev) => { ev.stopImmediatePropagation(); held.push(ev); };
  const release = () => {
    if (--bootLeft || !holding) return;
    scope.setTimeout(() => {
      scope.removeEventListener("message", hold);
      for (const ev of held.splice(0)) scope.dispatchEvent(new MessageEvent("message", { data: ev.data, ports: [...ev.ports] }));
    }, 0);
  };
  req.e = (id) => {
    const boot = starting && typeof scope.importScripts === "function";
    if (boot) bootLeft++;
    const go = (i) =>
      new Promise((ok) => ok(plain(id))).catch((e) => {
        if (boot && !holding) {
          holding = true;
          scope.addEventListener("message", hold);
        }
        if (i < waits.length) return new Promise((r) => scope.setTimeout(r, waits[i])).then(online).then(() => go(i + 1));
        // vlákno se nespustí: chyba musí ven (worker.onerror), jinak by na něj stránka čekala navždy
        if (boot) scope.setTimeout(() => { throw e; }, 0);
        throw e;
      });
    const all = go(0);
    if (boot) all.then(release, () => undefined);
    return all;
  };
}

export class RetryPartsPlugin {
  constructor(webpack, waits = [300, 1000, 3000, 8000]) {
    this.webpack = webpack;
    this.waits = waits;
  }
  apply(compiler) {
    const { RuntimeModule, RuntimeGlobals } = this.webpack;
    const code = `(${retryParts.toString()})(${RuntimeGlobals.require}, ${JSON.stringify(this.waits)}, self);`;
    class RetryParts extends RuntimeModule {
      constructor() {
        super("retry parts", RuntimeModule.STAGE_TRIGGER);
      }
      generate() {
        return code;
      }
    }
    compiler.hooks.thisCompilation.tap("RetryParts", (c) => {
      const seen = new WeakSet();
      c.hooks.runtimeRequirementInTree.for(RuntimeGlobals.ensureChunk).tap("RetryParts", (chunk) => {
        if (seen.has(chunk)) return;
        seen.add(chunk);
        c.addRuntimeModule(chunk, new RetryParts());
      });
    });
  }
}
