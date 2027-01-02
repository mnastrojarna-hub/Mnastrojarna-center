/**
 * Vlna 28, LT28-01 – co se o každém výpočtu ví: hlavní hodnoty, předpoklady, ověřený rozsah a nezávislé reference z testů.
 * Hodnoty se tu nepočítají, jen čtou z hotového strojového řádku. Výpočet bez reference je vždy „neověřeno“.
 */
import { tr } from "../i18n";

/** nezávislá reference: test, který ji hlídá (soubor ve `src/cad`, začátek názvu testu), a co je zdroj */
export type Ref = { code: string; text: string; test: string; it: string };
export type Kv = Map<string, string>;
export type Spec = {
  title: string;
  /** hlavní hodnoty podle důležitosti; první, kterou řádek má, je `value=` */
  keys: string[];
  /** nejistota, kterou výpočet sám vypsal (`10%`, `1.8..2.0s`) */
  err?: (k: Kv) => string | undefined;
  assume: [code: string, text: string][];
  range: [code: string, text: string];
  /** největší odchylka proti referencím v testech [%] */
  dev?: number;
  refs: Ref[];
  /** důvod, proč je výsledek mimo ověřený rozsah, navíc k `reliable=no` */
  out?: (k: Kv) => string | undefined;
};

const pctOf = (v: string | undefined): number => Math.abs(parseFloat(v ?? "")) || 0;
/** podíl v procentech; zaokrouhlená nula není dokonalá přesnost */
const share = (key: string) => (k: Kv) => {
  const p = 100 * parseFloat(k.get(key) ?? "");
  return Number.isFinite(p) ? (p < 0.01 ? "<0.01%" : `${Number(p.toPrecision(2))}%`) : undefined;
};
const own = (key: string) => (k: Kv) => k.get(key);
/** rozptyl `klíč.min..klíč.max` */
const span = (...keys: string[]) => (k: Kv) => {
  const q = keys.find((x) => k.has(`${x}.min`) && k.has(`${x}.max`));
  return q && `${parseFloat(k.get(`${q}.min`)!)}..${k.get(`${q}.max`)}`;
};
const flagged = (k: Kv, ids: string): string | undefined => new RegExp(`(?:^|,)(${ids}):(?:warn|bad)`).exec(k.get("checks") ?? "")?.[1];
const ref = (code: string, test: string, it: string, text: string): Ref => ({ code, text, test: `${test}.test.ts`, it });

const AIR = (): [string, string] => ["ideal-gas", tr("vzduch jako ideální plyn")];
const FLOOD = (): [string, string] => ["even-pressure", tr("tlak v komoře všude stejný")];
const PLANE = (): [string, string][] => [["rigid-plane", tr("letadlo jako tuhé těleso")], ["given-coefficients", tr("součinitele a tah podle zadání nebo odhadu, ne z měření")], ["still-std-air", tr("standardní atmosféra, vítr jen zadaný")]];
const SOLID = (): [string, string][] => [["linear", tr("malé deformace, pružný stejnorodý materiál")], ["20C", tr("vlastnosti materiálu při 20 °C")]];
const ONE = (): [string, string] => ["design-estimate", tr("výpočet pro návrh, ne měření skutečného stroje")];

const LIST = {
  "flow.pipe": (): Spec => ({
    title: tr("Ztráta v potrubí"), keys: ["dp.loss", "dp.total", "pump.head", "q", "v", "f"], err: () => "10%",
    assume: [["steady", tr("ustálený průtok")], ["full-round", tr("plný kruhový průřez")], ["table-fittings", tr("místní ztráty podle tabulek, nejistota až ±25 %")]],
    range: ["re<2300|re>4000;mach<0.3", tr("Re pod 2300 nebo nad 4000, plyn do 0,3 rychlosti zvuku, kapalina bez odpařování")], dev: 0.6,
    refs: [ref("moody", "w28potrubi/theory", "hodnoty odečtené z tabulky k Moodyho diagramu", tr("Moodyho diagram")), ref("poiseuille", "w28potrubi/theory", "laminární tok: Hagen–Poiseuille", tr("Hagenův–Poiseuilleův vzorec")), ref("textbook", "w28potrubi/theory", "turbulentní tok vody v nerezové trubce", tr("příklad z učebnice"))],
    out: (k) => flagged(k, "regime|gas|vapour|local") ?? (/transition/.test(k.get("regime") ?? "") ? "regime" : undefined),
  }),
  "flow.cylinder": (): Spec => ({
    title: tr("Hydraulický válec v ustáleném chodu"), keys: ["out.force", "out.v", "out.time", "p.need"],
    assume: [["steady", tr("stálá rychlost bez rozjezdu a brzdění")], ["rigid-oil", tr("nestlačitelný olej")], ["no-buckling", tr("vzpěr pístnice se neposuzuje")]],
    range: ["steady", tr("ustálený pohyb")], dev: 0.1,
    refs: [ref("force-balance", "w28potrubi/theory", "63/36 při 160 bar", tr("ruční výpočet F = p·A a v = Q/A"))],
  }),
  "belt.v": (): Spec => ({
    title: tr("Pohon klínovými řemeny"), keys: ["cap", "belts", "shaft", "tension", "length", "axis"], err: own("spread"),
    assume: [["steady", tr("ustálený chod")], ["lower-catalogue", tr("nižší výkon ze dvou katalogů; nejistota je rozdíl mezi nimi")], ["no-slip", tr("prokluz se neodečítá")]],
    range: ["d.cat;v<=vmax;arc>=90", tr("malá řemenice z katalogové řady, rychlost a ohyby do meze profilu, opásání od 90°")], dev: 2.5,
    refs: [ref("two-catalogues", "w28remen/theory", "výkon jednoho řemene sedí na tabulky obou katalogů", tr("tabulky dvou výrobců")), ref("iso5292", "w28remen/theory", "opásání podle ISO 5292", tr("ISO 5292")), ref("worked-example", "w28remen/theory", "příklad z katalogu: 5 × XPB", tr("spočítaný příklad z katalogu"))],
    out: (k) => flagged(k, "table|range|small|speed|flex") ?? (/(?:^|,)arc:bad/.test(k.get("checks") ?? "") ? "arc" : undefined),
  }),
  "belt.timing": (): Spec => ({
    title: tr("Pohon ozubeným řemenem"), keys: ["cap", "width", "length", "axis"],
    assume: [["steady", tr("ustálený chod")], ["lower-catalogue", tr("nižší výkon ze dvou katalogů")], ["single-source-tension", tr("předpětí, síla na hřídel a hmotnost řemene jsou jen z jednoho zdroje, neověřené")]],
    range: ["z.cat;n.cat;two-sources", tr("zuby a otáčky z tabulky, kterou mají oba katalogy")], dev: 3,
    refs: [ref("worked-example", "w28remen/theory", "příklad 1: 30 kW", tr("spočítaný příklad z katalogu")), ref("worked-example-b", "w28remen/theory", "příklad 2: 60 kW", tr("příklad z druhého katalogu"))],
    out: (k) => flagged(k, "table|width|small|mesh") ?? (/teeth|width/.test(k.get("unverified") ?? "") ? "single-source" : undefined),
  }),
  "hydro.cylinder": (): Spec => ({
    title: tr("Hydraulický válec v čase"), keys: ["out.time", "in.time", "out.v.mean", "out.p.peak"], err: span("out.time", "in.time"),
    assume: [["aerated-oil", tr("olej stlačitelný, s pohlceným vzduchem")], FLOOD(), ["lumped-line", tr("vedení jako jeden sloupec oleje")]],
    range: ["p<=350bar;v>=10mm/s", tr("tlak do 350 bar, rychlost od 10 mm/s, krátké vedení")], dev: 2,
    refs: [ref("force-flow-balance", "w28hydro/theory", "rychlost danou čerpadlem v = Q/A", tr("rovnováha sil a průtoku")), ref("golden", "w28hydro/run", "zlatý příklad: válec 63/36", tr("ručně spočtená doba zdvihu"))],
  }),
  "hydro.servo": (): Spec => ({
    title: tr("Hydraulické servo"), keys: ["time", "error", "overshoot", "v.max"], err: span("time"),
    assume: [["aerated-oil", tr("olej stlačitelný, s pohlceným vzduchem")], FLOOD(), ["linear-valve", tr("ventil 2. řádu podle katalogu")]],
    range: ["p<=350bar;gain<=gain.max", tr("zesílení pod mezí stability, tlak do 350 bar")], dev: 4,
    refs: [ref("linear-loop", "w28hydro/theory", "rychlý ventil: x = xž", tr("přesné řešení smyčky 1. a 3. řádu"))],
  }),
  "hydro.acc": (): Spec => ({
    title: tr("Hydraulický akumulátor"), keys: ["time", "oil", "size.min"], err: span("time"),
    assume: [["polytropic", tr("dusík jako ideální plyn mezi stálou teplotou a dějem bez výměny tepla")], ["orifice", tr("výtok clonou")]],
    range: ["p<=200bar", tr("tlak do 200 bar")], dev: 2,
    refs: [ref("gas-law", "w28hydro/theory", "vydaný objem: izotermicky", tr("plynové zákony")), ref("orifice-integral", "w28hydro/theory", "vyprázdnění clonou ⌀5", tr("přesný vzorec vyprázdnění clonou"))],
  }),
  "hydro.surge": (): Spec => ({
    title: tr("Tlakový ráz"), keys: ["p.max", "shock", "a", "echo"],
    assume: [["elastic-pipe", tr("pružná trubka a stlačitelný olej")], ["no-cavitation", tr("sloupec oleje se neodtrhne")]],
    range: ["v<=10m/s;p.min>0", tr("rychlost do 10 m/s, tlak za vlnou nad nulou")], dev: 5,
    refs: [ref("joukowsky", "w28hydro/theory", "náhlé zavření podle Žukovského", tr("Žukovského vzorec")), ref("allievi", "w28hydro/theory", "zavření do 2L/a dá plný ráz", tr("Allieviho vzorec"))],
  }),
  "hydro.steps": (): Spec => ({
    title: tr("Hydraulický sled kroků"), keys: ["cycle", "p.low", "shaft"],
    assume: [["aerated-oil", tr("olej stlačitelný, s pohlceným vzduchem")], ["instant-switch", tr("krok začíná hned po dojezdu předchozího")]],
    range: ["p<=350bar", tr("tlak do 350 bar")], dev: 3,
    refs: [ref("volume-flow", "w28hydro/run", "kroky A+ B+ B- A-", tr("ručně spočtený objem dělený průtokem"))],
    out: (k) => (parseFloat(k.get("p") ?? "") > 350 ? "p" : undefined),
  }),
  "pneu.cylinder": (): Spec => ({
    title: tr("Pneumatický válec v čase"), keys: ["out.time", "in.time", "out.v.mean", "air"], err: span("out.time", "in.time"),
    assume: [AIR(), ["iso6358", tr("průtok podle ISO 6358")], FLOOD(), ["friction-guess", tr("tření odhadem, když není zadané")]],
    range: ["p<=10bar;0.03<=v<=3m/s", tr("tlak do 10 bar, rychlost 0,03 až 3 m/s, krátká hadice")], dev: 1,
    refs: [ref("choked-exhaust", "w28pneu/theory", "ustálená rychlost při kritickém škrcení", tr("vzorec ustálené rychlosti")), ref("energy", "w28pneu/theory", "energie při vysunutí bez výměny tepla", tr("bilance energie"))],
  }),
  "pneu.design": (): Spec => ({
    title: tr("Návrh pneumatického válce"), keys: ["force.out", "piston", "use.out", "buckling.safety", "cushion.length"],
    assume: [["friction-10pct", tr("tření 10 % síly")], ["euler", tr("vzpěr podle Eulera")], ["valve-reserve", tr("rozvodič s rezervou 50 %")]],
    range: ["p<=10bar", tr("tlak do 10 bar")], dev: 0.5,
    refs: [ref("hand-sizing", "w28pneu/run", "ruční příklad: 500 N, 6 bar", tr("ruční výpočet síly a vzpěru")), ref("cushion", "w28pneu/run", "vzorec: 2 J, píst 16,49 cm²", tr("ruční výpočet délky tlumení"))],
  }),
  "pneu.tank": (): Spec => ({
    title: tr("Plnění a vyprázdnění nádoby"), keys: ["time", "air", "T.end"], err: span("time"),
    assume: [AIR(), ["iso6358", tr("průtok podle ISO 6358")], ["wall20C", tr("stěna nádoby má 20 °C")]],
    range: ["p<=10bar", tr("tlak do 10 bar")], dev: 3,
    refs: [ref("exact-filling", "w28pneu/theory", "plnění 10 l při stálé teplotě", tr("přesné vzorce plnění a vyprázdnění")), ref("measured", "w28pneu/theory", "naměřená data (Dutton, Coverdill", tr("zveřejněné měření dvou nádob"))],
  }),
  "pneu.steps": (): Spec => ({
    title: tr("Pneumatický sled kroků"), keys: ["cycle", "air", "p.low"],
    assume: [AIR(), ["instant-switch", tr("krok začíná hned po dojezdu předchozího")]],
    range: ["none", tr("žádný, srovnání s nezávislým výpočtem chybí")], refs: [],
  }),
  circuit: (): Spec => ({
    title: tr("Elektrický obvod"), keys: ["drop", "p.source", "w.source", "u", "i"],
    assume: [["ideal-parts", tr("součástky s hodnotami podle zadání")], ["20C-wire", tr("odpor vodiče podle průřezu a teploty")]],
    range: ["f<=1kHz;S<=50mm2", tr("vodiče do 50 mm² a 1 kHz, ostatní obvody do 100 kHz")], dev: 0.1,
    refs: [ref("transients", "w28obvody/theory", "RLC podtlumený", tr("přesná řešení RC, RL a RLC")), ref("millman", "w28obvody/theory", "trojfázová souměrná", tr("Millmanova věta pro třífázovou zátěž")), ref("divider", "w28obvody/theory", "dělič napětí a můstek", tr("Théveninova věta"))],
  }),
  "circuit.parts": (): Spec => ({
    title: tr("Elektronický obvod"), keys: ["p.source", "w.source", "u", "logic"],
    assume: [["junction-models", tr("polovodiče podle základních rovnic při 27 °C")], ["no-heating", tr("součástky se neohřívají")]],
    range: ["i<=1A;f<=1MHz", tr("malé proudy do 1 A, nebo zadaný odpor přívodů; do 1 MHz")], dev: 2.5,
    refs: [ref("textbook", "w28obvody/elektronika", "Sedra–Smith příklad 5.10", tr("příklady z učebnice elektroniky")), ref("lambert", "w28obvody/elektronika", "dioda s odporem", tr("přesné řešení diody s odporem"))],
  }),
  "circuit.protect": (): Spec => ({
    title: tr("Doba vypnutí jističe a pojistky"), keys: ["short.trip", "fuse.trip", "short.i"],
    assume: [["norm-band", tr("pásmo vypnutí podle mezí z normy, ne podle výrobce")]],
    range: ["none", tr("žádný, srovnání s nezávislým výpočtem chybí")], refs: [],
  }),
  "circuit.async": (): Spec => ({
    title: tr("Asynchronní motor v obvodu"), keys: ["motor.torque", "motor.rpm", "motor.start"],
    assume: [["nameplate", tr("náhradní schéma odhadnuté ze štítku")]],
    range: ["none", tr("žádný, srovnání s nezávislým výpočtem chybí")], refs: [],
  }),
  system: (): Spec => ({
    title: tr("Soustava v čase"), keys: ["goal1.settle", "y1.end", "y1.max"], err: share("num.error"),
    assume: [["lumped", tr("tělesa, pružiny a bloky podle zadání, bez vlastní pružnosti dílů")], ["ideal-control", tr("signály bez rušení")]],
    range: ["num.error<=1%;p<=350bar", tr("rozdíl dvou přesností výpočtu do 1 %, tlak do 350 bar, natočení páky do 15°")], dev: 0.2,
    refs: [ref("spring-mass", "w28soustava/theory", "hmota 2 kg, pružina 800 N/m", tr("přesné řešení hmoty na pružině")), ref("pid-eigen", "w28soustava/theory", "PID s filtrem na soustavě 2. řádu", tr("přesné řešení regulační smyčky"))],
  }),
  "flight.trim": (): Spec => ({
    title: tr("Ustálený let"), keys: ["alpha", "elevator", "throttle", "CL", "nz"], err: (k) => k.get("alpha.tol"),
    assume: PLANE(), range: ["alpha<=table;mach<mach.crit;h<=32km", tr("náběh a výchylky v mezích součinitelů, pod kritickým Machovým číslem, do 32 km")], dev: 1,
    refs: [ref("etkin", "w28let/theory", "dopravní letoun (Etkin, Reid)", tr("učebnicový dopravní letoun")), ref("nelson", "w28let/theory", "lehké letadlo (Nelson)", tr("učebnicové lehké letadlo")), ref("turn", "w28let/theory", "vodorovná zatáčka", tr("vzorec zatáčky"))],
  }),
  "flight.time": (): Spec => ({
    title: tr("Let v čase"), keys: ["h.end", "V.end", "cas.end", "time", "h", "V"], err: share("num.error"),
    assume: PLANE(), range: ["alpha<=table;mach<mach.crit;h<=32km", tr("náběh a výchylky v mezích součinitelů, pod kritickým Machovým číslem, do 32 km")], dev: 1,
    refs: [ref("linear-response", "w28let/theory", "odezva dopravního letounu na výškovku", tr("přesné řešení lineární soustavy")), ref("gust", "w28let/theory", "poryv 1 − cos", tr("odezva na poryv s jedním stupněm volnosti")), ref("check-cases", "w28let/theory", "koule s odporem na kulaté zemi", tr("veřejné zkušební případy letové mechaniky"))],
  }),
  "flight.ground": (): Spec => ({
    title: tr("Rozjezd na dráze"), keys: ["rotate.s", "rotate.t", "rotate.cas"], err: share("num.error"),
    assume: PLANE(), range: ["dry-runway", tr("suchá rovná dráha, rozjezd po zvednutí přídě")], dev: 0.2,
    refs: [ref("ground-run", "w28let/theory", "vypuštění z klidu na podvozku", tr("vzorec rozjezdu s odporem"))],
  }),
  "flight.takeoff": (): Spec => ({
    title: tr("Odpoutání a výška nad překážkou"), keys: ["screen.s", "liftoff.s", "liftoff.cas"],
    assume: [...PLANE(), ["pilot-model", tr("zvednutí přídě řídí zjednodušený pilot")]], range: ["none", tr("žádný, srovnání s nezávislým výpočtem chybí")], refs: [],
  }),
  "flight.landing": (): Spec => ({
    title: tr("Přistání"), keys: ["stop.s", "screen.s", "touch.s", "time"],
    assume: [...PLANE(), ["pilot-model", tr("podrovnání řídí zjednodušený pilot")]], range: ["none", tr("žádný, srovnání s nezávislým výpočtem chybí")], refs: [],
  }),
  cockpit: (): Spec => ({
    title: tr("Údaje přístrojů v letu"), keys: ["ias", "alt", "vs", "nz", "time"], err: share("num.error"),
    assume: PLANE(), range: ["alpha<=table;mach<mach.crit;h<=32km", tr("náběh a výchylky v mezích součinitelů, pod kritickým Machovým číslem, do 32 km")], dev: 1,
    refs: [ref("icao", "w28let/theory", "ISA proti tabulkám normy", tr("tabulky standardní atmosféry")), ref("instrument-laws", "w28kabina/read", "tlaková výška obrací standardní atmosféru", tr("vzorce rychloměru a výškoměru"))],
  }),
  "turbo.propeller": (): Spec => ({
    title: tr("Vrtule"), keys: ["thrust", "power", "eta"], assume: [["blade-elements", tr("lopatka po pásech, sousední pásy se neovlivňují")], ONE()],
    range: ["re=foil;sigma<=1;attached", tr("úzké listy, Re a náběh v rozsahu změřeného profilu")], dev: 21,
    refs: [ref("measured-props", "w28stroje/theory", "dvoulistá na místě", tr("zveřejněná měření vrtulí")), ref("measured-rotor", "w28stroje/theory", "rotor na místě", tr("zveřejněné měření rotoru"))],
  }),
  "turbo.fan": (): Spec => ({
    title: tr("Ventilátor"), keys: ["dp", "q", "power", "eta"], assume: [["blade-elements", tr("lopatka po pásech, sousední pásy se neovlivňují")], ONE()],
    range: ["none", tr("žádný, srovnání s nezávislým výpočtem chybí")], refs: [],
  }),
  "turbo.axial-compressor": (): Spec => ({
    title: tr("Osový kompresor"), keys: ["pr", "eta", "power", "p.out"], assume: [["mean-line", tr("výpočet na středním průměru")], ONE()],
    range: ["0.5<=sigma<=2.2;re>=20000", tr("hustota mříže 0,5 až 2,2, Re nad 20 tisíc")], dev: 1.5,
    refs: [ref("published-stage", "w28stroje/theory", "první stupeň: úhly proudu", tr("zveřejněný příklad stupně"))],
  }),
  "turbo.centrifugal-compressor": (): Spec => ({
    title: tr("Odstředivý kompresor"), keys: ["pr", "eta", "power", "p.out"], assume: [["mean-line", tr("výpočet na středním průměru")], ONE()],
    range: ["known-inlet-angle", tr("zadaný úhel lopatky na vstupu")], dev: 7,
    refs: [ref("measured-wheels", "w28stroje/theory", "kolo 152 mm, 0,69 kg/s", tr("zveřejněná měření kol"))],
  }),
  "turbo.axial-turbine": (): Spec => ({
    title: tr("Osová turbína"), keys: ["power", "eta", "er", "T.out"], assume: [["mean-line", tr("výpočet na středním průměru")], ["uncooled", tr("lopatky bez chlazení")], ONE()],
    range: ["0.5<=sigma<=2.2;re>=20000", tr("hustota mříže 0,5 až 2,2, Re nad 20 tisíc")], dev: 5,
    refs: [ref("measured-turbine", "w28stroje/theory", "dvoustupňová turbína proti měření", tr("zveřejněné měření dvoustupňové turbíny"))],
  }),
  "turbo.centrifugal-pump": (): Spec => ({
    title: tr("Odstředivé čerpadlo"), keys: ["head", "power", "eta", "dp"], assume: [["mean-line", tr("výpočet na středním průměru")], ONE()],
    range: ["10<=nq<=100;0.5<=q/q.best<=1.25;q>=5l/s", tr("rychloběžnost 10 až 100, průtok 50 až 125 % bezrázového, od 5 l/s")], dev: 6,
    refs: [ref("euler", "w28stroje/theory", "teoretická výška podle Eulera", tr("Eulerova rovnice")), ref("correlation", "w28stroje/theory", "účinnost u rozměrově běžných čerpadel", tr("statistika vyrobených čerpadel"))],
  }),
  "turbo.turbofan": (): Spec => ({
    title: tr("Proudový motor"), keys: ["thrust", "fuel", "sfc", "n1"], assume: [["cycle", tr("oběh s účinnostmi podle zadání nebo obvyklými")], ONE()],
    range: ["n1>=60%;mach<=0.9", tr("otáčky dmychadla od 60 %, do Machova čísla 0,9")], dev: 3,
    refs: [ref("published-cycle", "w28stroje/theory", "publikovaný příklad: teploty kompresoru", tr("zveřejněný příklad oběhu"))],
  }),
  "strength.static": (): Spec => ({
    title: tr("Napětí a průhyb dílu"), keys: ["vm.max", "u.max", "safety"],
    err: (k) => `${Number(Math.max(pctOf(k.get("trend")), pctOf(k.get("mesh.error"))).toPrecision(2))}%`,
    assume: [...SOLID(), ["ideal-supports", tr("dokonale tuhé podpory, bez vůlí a předpětí")]], range: ["trend<10%;mesh.error<15%", tr("napětí ustálené na dvou sítích")], dev: 6,
    refs: [ref("beam", "w28pevnost/solve", "ohyb vetknutého nosníku", tr("vzorce pro nosník")), ref("lame", "w28pevnost/solve", "tlustostěnná trubka s vnitřním tlakem", tr("Lamého řešení trubky")), ref("disc", "w28pevnost/rotor", "kotouč s dírou bez podpory", tr("vzorec rotujícího kotouče"))],
    // na samé mezi rozhoduje opatrnější strana: číslo v řádku je zaokrouhlené a okno už varuje
    out: (k) => (k.get("vm.chip") === "yes" ? "chip" : pctOf(k.get("trend")) >= 10 ? "trend" : pctOf(k.get("mesh.error")) >= 15 ? "mesh" : undefined),
  }),
  "strength.modes": (): Spec => ({
    title: tr("Vlastní kmity dílu"), keys: ["modes"], assume: [...SOLID(), ["no-spin-stiffening", tr("bez ztužení otáčkami a předpětím")]],
    range: ["solid-part", tr("jeden souvislý díl")], dev: 2.5, refs: [ref("euler-bernoulli", "w28pevnost/solve", "vlastní kmity: vetknutý nosník", tr("vzorce kmitů nosníku"))],
  }),
  "strength.fatigue": (): Spec => ({
    title: tr("Únava dílu"), keys: ["fatigue.cycles", "fatigue.safety", "fatigue.limit"], assume: [["tensile-estimate", tr("mez únavy odhadnutá z pevnosti v tahu, povrchu a velikosti")]],
    range: ["none", tr("žádný, srovnání s nezávislým výpočtem chybí")], refs: [],
  }),
  heat: (): Spec => ({
    title: tr("Teplota dílu"), keys: ["T.max", "T.min", "heat.out"], err: (k) => k.get("trend")?.replace("-", ""),
    assume: [["constant-k", tr("vodivost a měrné teplo při 20 °C")], ["no-radiation", tr("bez sálání a tání")]], range: ["T<=warm;mesh-settled", tr("teplota, kde se materiál ještě nemění, a ustálená síť")], dev: 1,
    refs: [ref("rod", "w28teplo/theory", "tyč s danými teplotami", tr("přesné řešení tyče")), ref("cylinder-wall", "w28teplo/theory", "dutý válec: logaritmický průběh", tr("přesné řešení duté stěny")), ref("cooling", "w28teplo/theory", "chladnutí malého dílu", tr("přesné řešení chladnutí"))],
    out: (k) => /warm|mesh/.exec(k.get("doubts") ?? "")?.[0],
  }),
  "heat.stress": (): Spec => ({
    title: tr("Napětí z tepla"), keys: ["vm.max", "grow", "safety"], assume: SOLID(), out: (k) => /warm|stress/.exec(k.get("doubts") ?? "")?.[0], range: ["T<=warm;stress-settled", tr("teplota, kde se materiál ještě nemění, a napětí ustálené na dvou sítích")], dev: 1,
    refs: [ref("held-rod", "w28teplo/theory", "tepelné napětí: sevřená tyč", tr("přesné řešení sevřené tyče"))],
  }),
  tunnel: (): Spec => ({
    title: tr("Obtékání tělesa"), keys: ["drag", "lift", "cd"], err: own("drag.err"), assume: [["incompressible", tr("nestlačitelné proudění")], ["free-stream", tr("volný proud bez země a stěn")], ["smooth", tr("hladký povrch")]],
    range: ["re<=re.max;grid-settled", tr("Re do meze sítě a ustálený výsledek na dvou sítích")], dev: 7.5,
    refs: [ref("sphere", "w28tunel/theory", "koule při Re 10 a 100", tr("odpor koule podle Schillera a Naumanna")), ref("naca0012", "w28tunel/theory", "NACA 0012 při Re 500", tr("zveřejněný odpor profilu"))],
  }),
  channel: (): Spec => ({
    title: tr("Proudění v kanálu dílu"), keys: ["dp", "v.max", "out.flow"], err: own("dp.err"), assume: [["incompressible", tr("nestlačitelné proudění")], ["smooth", tr("hladký povrch")], ["developed-inlet", tr("před vstupem je rovná trubka")]],
    range: ["re<=2000;grid-settled", tr("Re do 2000 a ustálený výsledek na dvou sítích")], dev: 7,
    refs: [ref("poiseuille", "w28kanaly/channel", "trubka Re %i", tr("Hagenův–Poiseuilleův vzorec")), ref("square-duct", "w28kanaly/channel", "čtvercový kanál", tr("přesné řešení čtvercového kanálu"))],
  }),
  couple: (): Spec => ({
    title: tr("Proudění a pevnost najednou"), keys: ["vm.max", "u.max", "T.max", "force", "safety"], err: own("err"),
    assume: [["one-way", tr("průhyb zpětně nemění proudění")], ["incompressible", tr("nestlačitelné proudění")], ...SOLID()],
    range: ["re<=re.max;grid-settled;err<15%", tr("proudění v mezích sítě a napětí ustálené na dvou sítích")], dev: 21,
    refs: [ref("drag-beam", "w28soubeh/run", "sloupek v hustém proudu", tr("vzorce pro nosník")), ref("lame", "w28soubeh/run", "olej pod tlakem v trubce", tr("Lamého řešení trubky")), ref("held-rod", "w28soubeh/run", "sevřený prut v teplé vodě", tr("přesné řešení sevřené tyče"))],
    out: (k) => (k.get("reliable") === "no" ? "flow" : pctOf(k.get("err")) >= 15 ? "mesh" : undefined),
  }),
  airframe: (): Spec => ({
    title: tr("Hmotnost a těžiště draku"), keys: ["mass", "cog", "Ixx", "Iyy", "Izz"], assume: [["wall-as-structure", tr("stěna zastupuje potah i výztuhy")], ["given-masses", tr("vybavení a náklad podle zadání")]],
    range: ["invalid=0;unchecked=0", tr("všechny díly platné a změřené")], dev: 8,
    refs: [ref("outline-integral", "w28drak/kernel", "křídlo: plná i skutečná hmotnost", tr("integrace obrysu křídla")), ref("tube", "w28drak/kernel", "trup jako válec", tr("vzorce trubky"))],
    out: (k) => (k.get("invalid") !== "0" ? "invalid" : k.has("unchecked") ? "unchecked" : undefined),
  }),
  wingload: (): Spec => ({
    title: tr("Zatížení křídla"), keys: ["root.M", "root.V", "vm", "tip"],
    assume: [["rigid-static", tr("vyvážený let, tuhé křídlo, poryv jako ustálený násobek")], ["closed-box", tr("skříň křídla bez otvorů a spojů")]],
    range: ["reliable=yes", tr("bez zvlnění potahu, známé meze materiálu, rychlost v mezích výpočtu")], dev: 6,
    refs: [ref("uniform-beam", "w28zatizeni/wing", "rovnoměrné zatížení rovného křídla", tr("vzorce pro nosník")), ref("gust-unsteady", "w28zatizeni/wing", "zmírnění poryvu souhlasí", tr("integrace poryvu s neustáleným vztlakem")), ref("solid-model", "w28zatizeni/kernel", "drak s nosníky", tr("výpočet pevnosti dílu nosníku"))],
  }),
  "wingload.life": (): Spec => ({
    title: tr("Únava křídla"), keys: ["life", "life.low"], assume: [["block-spectrum", tr("odhad zatížení z jednoho letu a součet poškození")]],
    range: ["none", tr("žádný, srovnání s nezávislým výpočtem chybí")], refs: [],
  }),
  aero: (): Spec => ({
    title: tr("Součinitele letounu"), keys: ["CL", "CD", "Cm", "CL.a", "margin"], err: own("grid.err"), assume: [["vortex-lattice", tr("tenké plochy, proud se neodtrhává")], ["friction-estimate", tr("tření podle hladké desky")]],
    range: ["alpha=alpha.ok;mach<mach.crit", tr("náběh bez odtržení a pod kritickým Machovým číslem")], dev: 4,
    refs: [ref("exact-wings", "w28drak/vlm", "obdélníkové křídlo: sklon", tr("přesná řešení křídel")), ref("other-program", "w28drak/vlm", "celý letoun proti jinému programu", tr("nezávislý program"))],
  }),
  "print.support": (): Spec => ({
    title: tr("Podpory při tisku"), keys: ["support", "overhang"], assume: [["layers", tr("převisy po vrstvách podle mezního úhlu")]], range: ["closed-body", tr("uzavřené těleso")], dev: 5,
    refs: [ref("hand-volume", "w28tisk/print", "T: jak stojí, potřebuje podpory", tr("ručně spočtený objem pod převisem"))], out: (k) => (k.get("closed") === "no" ? "open" : undefined),
  }),
  "print.mass": (): Spec => ({
    title: tr("Hmotnost a čas tisku"), keys: ["time", "mass"], err: span("time"), assume: [["generic-machine", tr("obvyklá tiskárna a výplň, ne vaše nastavení")]],
    range: ["none", tr("žádný, srovnání s nezávislým výpočtem chybí")], refs: [],
  }),
} satisfies Record<string, () => Spec>;

/** slovy pojmenovaná hlavní hodnota; co tu není, ukáže se klíčem strojového řádku */
export const NAMES = (): Record<string, string> => ({
  "dp.total": tr("celkový rozdíl tlaku"), "dp.loss": tr("tlaková ztráta"), dp: tr("rozdíl tlaku"), "out.force": tr("síla při vysouvání"), "out.time": tr("doba vysunutí"), "in.time": tr("doba zasunutí"), time: tr("doba"),
  error: tr("odchylka polohy"), oil: tr("vydaný objem oleje"), "p.max": tr("největší tlak"), cycle: tr("doba cyklu"), "p.low": tr("nejnižší tlak"), "force.out": tr("síla při vysouvání"), drop: tr("úbytek napětí"),
  "p.source": tr("výkon ze zdrojů"), "w.source": tr("energie ze zdrojů"), "short.trip": tr("vypnutí zkratu"), "fuse.trip": tr("vypnutí při provozu"), "motor.torque": tr("moment motoru"), "goal1.settle": tr("doba ustálení"),
  "y1.end": tr("první veličina na konci"), alpha: tr("úhel náběhu"), "h.end": tr("výška na konci"), h: tr("výška"), "rotate.s": tr("rozjezd do zvednutí přídě"), "screen.s": tr("vzdálenost do výšky 15 m"), "stop.s": tr("vzdálenost do zastavení"),
  ias: tr("údaj rychloměru"), thrust: tr("tah"), pr: tr("stlačení"), power: tr("výkon"), head: tr("dopravní výška"), "vm.max": tr("největší redukované napětí"), modes: tr("vlastní frekvence [Hz]"), "fatigue.cycles": tr("počet cyklů"),
  "T.max": tr("nejvyšší teplota"), cap: tr("přenesený výkon"), belts: tr("počet řemenů"), width: tr("šířka řemene"), shaft: tr("síla na hřídel"), tension: tr("předpětí řemene"), length: tr("délka řemene"), axis: tr("osová vzdálenost"), drag: tr("odpor"), mass: tr("hmotnost"), CL: tr("součinitel vztlaku"), support: tr("objem podpor"),
});

export type CalcId = keyof typeof LIST;
export const SPECS: Record<CalcId, () => Spec> = LIST;
