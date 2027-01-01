/**
 * LT28-07 – zápis `drak …` (en `airframe`, de `flugwerk`): části oddělené středníkem. Délky v mm (i `m`), hmotnosti v kg (i `t`),
 * úhly ve stupních. Bez zadání nebo se slovem `ukázka` vznikne ukázkový dopravní letoun; další části ho mění.
 */
import { DETAIL, type Detail } from "./frame-body";
import { fold } from "../agent-asm";
import { tr } from "../i18n";
import { readCycle } from "../w28let/cycle";
import { FlightError } from "../w28let/plane";
import { nameOf, rings, type Box, type Craft, type Ctrl, type CtrlKind, type Gear, type Mass, type Pod, type Ring, type Seg, type SurfKind, type V3 } from "./craft";
import { foilFromPoints, naca4 } from "./foil";

const HEAD = ["drak", "airframe", "flugwerk"];
export const AIRFRAME_COMMANDS = [
  { cmd: 'drak ["Název"] [ukázka] [; trup délka 59 m průměr 5,8 m] [; křídlo v X Y Z hloubka C; úsek L …] [; nosníky] [; konstrukce 2] [; klapka "K" od 10 do 40]', en: 'airframe ["Name"] [sample] [; fuselage …] [; wing …; segment …] [; spars] [; structure 2] [; flap …]', de: 'flugwerk ["Name"] [beispiel] [; rumpf …] [; flügel …; abschnitt …] [; holme] [; struktur 2] [; klappe …]', desc: tr("Drak letadla z parametrů jako sestava běžných dílů: trup, křídlo, ocasní plochy, kormidla a klapky s osou, gondoly, podvozek; vypíše hmotnost po celcích, těžiště a setrvačnost a zkontroluje průniky.") },
  { cmd: "drak celé", en: "airframe complete", de: "flugwerk komplett", desc: tr("Celé letadlo jako sestava: drak, dva motory rozkreslené podle oběhu, hydraulika s válci kormidel, elektřina, podvozek a pilotní kabina.") },
  { cmd: "drak hmotnost", en: "airframe weight", de: "flugwerk gewicht", desc: tr("Znovu změří otevřenou sestavu draku: hmotnost po celcích, těžiště, momenty setrvačnosti, průniky dílů.") },
];

/** vymyšlený dvoumotorový dálkový dolnoplošník se širokým trupem; žádný skutečný typ */
export const SAMPLE_TEXT = [
  "trup délka 59 m průměr 5,8 m příď 8 m záď 18 m stěna 5",
  "křídlo v 20 m 1,8 m -1,6 m hloubka 11,2 m profil 2412 nastavení 2 stěna 9",
  "úsek 7,4 m hloubka 7,2 m šíp 34 vzepětí 6 kroucení -1 profil 2411",
  "úsek 19,3 m hloubka 2,3 m šíp 32 vzepětí 6 kroucení -4 profil 2410",
  "nosníky",
  "vop v 50,5 m 0,6 m 1,3 m hloubka 5,6 m profil 0010 nastavení -1,5 stěna 6",
  "úsek 9,4 m hloubka 2 m šíp 36 vzepětí 6",
  "sop v 46,6 m 0 2,3 m hloubka 8,7 m profil 0010 stěna 6",
  "úsek 10,5 m hloubka 3,2 m šíp 40",
  'klapka "Klapka vnitřní" od 16 do 27 hloubka 25 meze 0 35',
  'klapka "Klapka vnější" od 28,5 do 66 hloubka 25 meze 0 35',
  'křidélko "Křidélko" od 70 do 93 hloubka 25 meze -25 25',
  'výškovka "Výškové kormidlo" od 14 do 95 hloubka 30 meze -25 20',
  'směrovka "Směrové kormidlo" od 12 do 92 hloubka 32 meze -25 25',
  'gondola "M" v 20,3 m 9,6 m -3,3 m průměr 3,3 m délka 5,2 m stěna 4 motor 7,5 t',
  'podvozek "příďový" v 5,5 m 0 -5,4 m kola 2 kolo 1050 400 110 noha 220',
  'podvozek "hlavní" v 29,3 m 5 m -5,25 m kola 4 kolo 1350 500 210 noha 380',
  'hmota "Vybavení a soustavy" 48 t v 27 m 0 -0,3 m',
  'hmota "Náklad" 30 t v 27,5 m 0 0,4 m',
  'hmota "Palivo" 60 t v 27,5 m 8 m -0,8 m souměrně',
];

/** celé letadlo: ukázka s motory z oběhu, soustavami a kabinou; vybavení je o nakreslené díly lehčí, celek zůstává 200 t */
export const FULL_TEXT = [
  'gondola "M" v 20 m 9,6 m -3,5 m průměr 3,7 m délka 5,6 m',
  "motory [průtok 1000 kg/s obtok 6 dmychadlo 1.6 stlačení 30 teplota 1600 K]",
  "soustavy",
  "kabina",
  'hmota "Vybavení a soustavy" 46 t v 27 m 0 -0,3 m',
];

const KEYS: [string, string[]][] = [
  ["full", ["cele", "cely", "complete", "komplett"]],
  ["engines", ["motory", "engines", "triebwerke"]],
  ["systems", ["soustavy", "systems", "systeme"]],
  ["cabin", ["kabina", "cockpit"]],
  ["detail", ["konstrukce", "structure", "struktur"]],
  ["sample", ["ukazka", "sample", "example", "beispiel"]],
  ["body", ["trup", "fuselage", "body", "rumpf"]],
  ["wing", ["kridlo", "wing", "flugel", "tragflugel"]],
  ["htail", ["vop", "htail", "tailplane", "hohenleitwerk"]],
  ["vtail", ["sop", "vtail", "fin", "seitenleitwerk"]],
  ["box", ["nosniky", "spars", "holme"]],
  ["seg", ["usek", "segment", "abschnitt"]],
  ["flap", ["klapka", "flap", "klappe"]],
  ["aileron", ["kridelko", "aileron", "querruder"]],
  ["elevator", ["vyskovka", "elevator", "hohenruder"]],
  ["rudder", ["smerovka", "rudder", "seitenruder"]],
  ["pod", ["gondola", "nacelle", "gondel"]],
  ["gear", ["podvozek", "gear", "fahrwerk"]],
  ["mass", ["hmota", "mass", "masse"]],
  ["foil", ["profil", "profile", "airfoil"]],
  ["material", ["material", "werkstoff"]],
];
/** stupně konstrukce: bez ní, hlavní díly, i spojky, všechno */
const DETAIL_WORDS = [["bez", "zadna", "none", "off", "ohne"], ["hlavni", "main", "haupt", "hauptteile"], ["spojky", "joints", "verbinder"], ["vse", "plna", "all", "full", "alles", "voll"]];
const WORDS: Record<string, string[]> = {
  frame: ["prepazky", "frames", "spante"],
  len: ["delka", "length", "lange"], w: ["sirka", "width", "breite"], h: ["vyska", "height", "hohe"], d: ["prumer", "diameter", "durchmesser"],
  nose: ["prid", "nose", "bug"], tail: ["zad", "tail", "heck"], skin: ["stena", "skin", "wand"], at: ["v", "at", "bei"],
  chord: ["hloubka", "chord", "tiefe"], foil: ["profil", "profile", "airfoil"], inc: ["nastaveni", "incidence", "einstellwinkel"], sweep: ["sip", "sweep", "pfeilung"],
  dihedral: ["vzepeti", "dihedral", "v-stellung", "vstellung"], twist: ["krouceni", "twist", "schrankung"], from: ["od", "from", "von"], to: ["do", "to", "bis"],
  defl: ["vychylka", "deflection", "ausschlag"], lim: ["meze", "limits", "grenzen"], engine: ["motor", "engine", "triebwerk"], n: ["kola", "wheels", "rader"], wheel: ["kolo", "wheel", "rad"],
  web: ["stojina", "web", "steg"], cap: ["pasnice", "cap", "gurt"], tip: ["konec", "tip", "ende"], rib: ["zebra", "ribs", "rippen"], str: ["podelniky", "stringers", "stringer"],
  leg: ["noha", "leg", "bein"], legkg: ["hmotnost", "mass", "masse"], up: ["zasunuty", "zasunuto", "retracted", "eingefahren"], pair: ["soumerne", "pair", "symmetrisch"], rings: ["rezy", "sections", "schnitte"], pts: ["body", "points", "punkte"], asm: ["sestava", "assembly", "baugruppe"], rm: ["bez", "without", "ohne"],
};

type Tok = { raw: string; f: string; q?: boolean };
const toks = (s: string): Tok[] => [...s.matchAll(/"([^"]*)"|„([^“]*)“|([^\s"]+)/g)].map((m) => (m[3] !== undefined ? { raw: m[3], f: fold(m[3]) } : { raw: (m[1] ?? m[2])!, f: "", q: true }));
const NUM = /^([+-]?\d+(?:[.,]\d+)?)(mm|cm|m|t|kg|%|°)?$/;

class Clause {
  i = 0;
  constructor(readonly t: Tok[], readonly text: string) {}
  bad(why: string): never {
    throw new Error(tr("drak: část „{0}“ – {1}", this.text, why));
  }
  get done() {
    return this.i >= this.t.length;
  }
  name(): string | null {
    return this.t[this.i]?.q ? this.t[this.i++].raw : null;
  }
  word(): string | null {
    const f = this.t[this.i]?.f;
    const hit = Object.entries(WORDS).find(([, w]) => w.includes(f));
    if (hit) this.i++;
    return hit?.[0] ?? null;
  }
  isNum() {
    return NUM.test(this.t[this.i]?.raw.replace("−", "-") ?? "");
  }
  num(kind: "len" | "kg" | "deg" | "pc" | "n", lo = -Infinity, hi = Infinity): number {
    const raw = this.t[this.i]?.raw.replace("−", "-");
    const m = raw?.match(NUM);
    if (!m) return this.bad(tr("čekám číslo, je tu „{0}“", raw ?? "–"));
    this.i++;
    let u = m[2];
    if (!u && /^(mm|cm|m|t|kg|%|°)$/.test(this.t[this.i]?.raw ?? "")) u = this.t[this.i++].raw;
    const ok: Record<string, string[]> = { len: ["mm", "cm", "m"], kg: ["kg", "t"], deg: ["°"], pc: ["%"], n: [] };
    if (u && !ok[kind].includes(u)) this.bad(tr("jednotka „{0}“ sem nepatří", u));
    const v = Number(m[1].replace(",", ".")) * (u === "m" ? 1000 : u === "cm" ? 10 : u === "t" ? 1000 : 1);
    if (v < lo || v > hi) this.bad(tr("hodnota {0} je mimo {1} až {2}", raw!, lo, hi));
    return v;
  }
  at(): V3 {
    return [this.num("len"), this.num("len"), this.num("len")];
  }
}

const LEN = 200_000;

export type AirframeCmd = { op: "build"; craft: Craft; /** zkontrolovat průniky dílů */ clash: boolean } | { op: "weigh"; clash: boolean };

/** `bare` = jen zapsané části, bez doplnění ukázky (okno přidává části po jedné) */
export function parseCraft(text: string, bare = false): Craft {
  const parts = text.split(";").map((s) => s.trim()).filter(Boolean);
  const c: Craft = { name: tr("Drak letadla"), foils: {}, surfs: [], ctrls: [], pods: [], gears: [], masses: [], material: "hlinik", text: "" };
  const src: string[] = [];
  const box: { body: { len?: number; w?: number; h?: number; nose?: number; tail?: number; skin: number; rings?: Ring[] } | null } = { body: null };
  let last: SurfKind | null = null;
  let segsFresh = false;
  const surf = (k: SurfKind) => c.surfs.find((s) => s.kind === k);
  const put = <T extends { id: string }>(list: T[], v: T) => {
    const i = list.findIndex((x) => x.id === v.id);
    if (i < 0) list.push(v);
    else list[i] = v;
  };
  const clause = (p: string, keep: boolean) => {
    const q = new Clause(toks(p), p);
    if (q.t.length === 1 && q.t[0].q) {
      c.name = q.t[0].raw || c.name;
      return;
    }
    const key = KEYS.find(([, w]) => w.includes(q.t[0].f))?.[0];
    if (!key) q.bad(tr("čekám jedno ze slov: trup, křídlo, vop, sop, úsek, nosníky, klapka, křidélko, výškovka, směrovka, gondola, podvozek, hmota, profil, materiál, motory, soustavy, kabina, konstrukce, ukázka, celé"));
    q.i = 1;
    if (key === "sample") {
      for (const s of SAMPLE_TEXT) clause(s, true);
      return;
    }
    if (key === "full") {
      if (q.t.length > 2 || (q.t[1] && !/^(letadlo|letoun|aircraft|flugzeug)$/.test(q.t[1].f))) q.bad(tr("slovu „{0}“ tady nerozumím", q.t[q.t.length - 1].raw));
      for (const s of [...SAMPLE_TEXT, ...FULL_TEXT]) clause(s, true);
      return;
    }
    if (keep) src.push(p);
    const unknown = (): never => q.bad(tr("slovu „{0}“ tady nerozumím", q.t[q.i]?.raw ?? ""));
    switch (key) {
      case "engines": {
        const m = /\[([^[\]]*)\]\s*$/.exec(p);
        if (!m || !m[1].trim()) return q.bad(tr("zadání motoru patří do hranatých závorek, třeba: {0}", FULL_TEXT[1]));
        try {
          c.engines = { text: m[1].trim(), flow: readCycle(m[1]).cycle.m };
        } catch (e) {
          if (!(e instanceof FlightError)) throw e;
          q.bad(e.what);
        }
        return;
      }
      case "systems":
      case "cabin": {
        if (!q.done) unknown();
        c[key] = true;
        return;
      }
      case "detail": {
        const v: Detail = { ...(c.detail ?? DETAIL) };
        const grade = q.t[1] && DETAIL_WORDS.findIndex((w) => w.includes(q.t[1].f));
        if (q.t[1] && grade! >= 0) {
          q.i++;
          if (!grade) {
            delete c.detail;
            if (!q.done) unknown();
            return;
          }
          v.level = grade as Detail["level"];
        } else if (q.isNum()) v.level = Math.round(q.num("n", 1, 3)) as Detail["level"];
        while (!q.done) {
          const w = q.word();
          if (w === "frame") v.frame = q.num("len", 200, 2000);
          else if (w === "str") v.str = q.num("len", 60, 1000);
          else unknown();
        }
        c.detail = v;
        return;
      }
      case "material": {
        c.material = q.t[1]?.f === "aluminium" ? "hlinik" : (q.t[1]?.f ?? "hlinik");
        return;
      }
      case "foil": {
        const id = q.t[1]?.raw ?? q.bad(tr("chybí název profilu"));
        q.i = 2;
        if (/^naca$/.test(q.t[2]?.f ?? "") || /^\d{4}$/.test(q.t[2]?.raw ?? "")) {
          const code = q.t[q.t[2].f === "naca" ? 3 : 2]?.raw ?? "";
          c.foils[id] = { ...naca4(code), id };
          return;
        }
        if (q.word() !== "pts") unknown();
        const v: number[] = [];
        while (!q.done) v.push(q.num("n"));
        if (v.length % 2) q.bad(tr("body jsou dvojice x z, zadáno {0} čísel", v.length));
        c.foils[id] = foilFromPoints(id, Array.from({ length: v.length / 2 }, (_, i) => [v[2 * i], v[2 * i + 1]]));
        return;
      }
      case "body": {
        const body = (box.body ??= { skin: 5 });
        while (!q.done) {
          const w = q.word();
          if (w === "len") body.len = q.num("len", 500, LEN);
          else if (w === "d") body.w = body.h = q.num("len", 50, 20_000);
          else if (w === "w") body.w = q.num("len", 50, 20_000);
          else if (w === "h") body.h = q.num("len", 50, 20_000);
          else if (w === "nose") body.nose = q.num("len", 50, LEN);
          else if (w === "tail") body.tail = q.num("len", 50, LEN);
          else if (w === "skin") body.skin = q.num("len", 0.3, 200);
          else if (w === "rings") {
            body.rings = [];
            while (q.isNum()) {
              body.rings.push({ x: q.num("len"), w: q.num("len", 10, 20_000), h: q.num("len", 10, 20_000), z: q.num("len") });
              if (q.t[q.i]?.raw === "/") q.i++;
            }
            if (body.rings.length < 2 || body.rings.some((r, i) => i && r.x <= body.rings![i - 1].x)) q.bad(tr("řezy trupu: aspoň dva, každý x šířka výška z, oddělené lomítkem a seřazené podle x"));
          } else unknown();
        }
        return;
      }
      case "wing":
      case "htail":
      case "vtail": {
        const s = surf(key) ?? { kind: key, at: [0, 0, 0] as V3, chord: 1000, foil: key === "wing" ? "2412" : "0010", twist: 0, skin: 3, segs: [] as Seg[] };
        if (!surf(key)) c.surfs.push(s);
        while (!q.done) {
          const w = q.word();
          if (w === "at") s.at = q.at();
          else if (w === "chord") s.chord = q.num("len", 20, 50_000);
          else if (w === "foil") s.foil = q.t[q.i++]?.raw ?? "";
          else if (w === "inc") s.twist = q.num("deg", -15, 15);
          else if (w === "skin") s.skin = q.num("len", 0.3, 100);
          else unknown();
        }
        if (s.at[1] < 0) q.bad(tr("zadává se pravá strana, y musí být kladné nebo nula; levá vznikne zrcadlením"));
        last = key;
        segsFresh = true;
        return;
      }
      case "seg": {
        const s = last ? surf(last) : undefined;
        if (!s) return q.bad(tr("úsek patří za křídlo, vop nebo sop"));
        if (segsFresh) s.segs = [];
        segsFresh = false;
        const prev = s.segs[s.segs.length - 1];
        const g: Seg = { len: q.num("len", 50, 100_000), chord: prev?.chord ?? s.chord, sweep: 0, dihedral: 0, twist: prev?.twist ?? 0, foil: prev?.foil ?? s.foil };
        while (!q.done) {
          const w = q.word();
          if (w === "chord") g.chord = q.num("len", 20, 50_000);
          else if (w === "sweep") g.sweep = q.num("deg", -45, 65);
          else if (w === "dihedral") g.dihedral = q.num("deg", -30, 45);
          else if (w === "twist") g.twist = q.num("deg", -15, 15);
          else if (w === "foil") g.foil = q.t[q.i++]?.raw ?? "";
          else unknown();
        }
        s.segs.push(g);
        return;
      }
      case "box": {
        const s = surf("wing");
        if (!s) return q.bad(tr("nosníky patří do křídla; zadej nejdřív křídlo"));
        // bez rozměrů rozumné první hodnoty podle hloubky u kořene a stěny
        const R = (v: number, to: number) => Math.max(to, Math.round(v / to) * to);
        const str = R(0.02 * s.chord, 20);
        const b: Box = { ...(s.box ?? { front: 15, rear: 60, web: R(1.5 * s.skin, 0.5), cap: [R(0.0375 * s.chord, 5), R(0.0045 * s.chord, 0.5)], tip: [R(0.01 * s.chord, 5), R(0.0011 * s.chord, 0.5)], rib: { pitch: R(0.08 * s.chord, 50), t: s.skin }, str: { pitch: str, A: R(str * s.skin, 5) } }) };
        if (q.isNum()) [b.front, b.rear] = [q.num("pc", 5, 50), q.num("pc", 20, 85)];
        while (!q.done) {
          const w = q.word();
          if (w === "web") b.web = q.num("len", 0.3, 200);
          else if (w === "cap") b.tip = b.cap = [q.num("len", 3, 2000), q.num("len", 0.5, 300)];
          else if (w === "tip") b.tip = [q.num("len", 3, 2000), q.num("len", 0.5, 300)];
          else if (w === "rib") b.rib = { pitch: q.num("len", 50, 20_000), t: q.num("len", 0.3, 100) };
          else if (w === "str") b.str = { pitch: q.num("len", 20, 5000), A: q.num("n", 1, 50_000) };
          else unknown();
        }
        if (b.rear - b.front < 10) q.bad(tr("zadní nosník musí být aspoň o 10 % hloubky za předním"));
        s.box = b;
        return;
      }
      case "flap":
      case "aileron":
      case "elevator":
      case "rudder": {
        const on: SurfKind = key === "elevator" ? "htail" : key === "rudder" ? "vtail" : "wing";
        const lab: Record<CtrlKind, string> = { flap: tr("Klapka"), aileron: tr("Křidélko"), elevator: tr("Výškové kormidlo"), rudder: tr("Směrové kormidlo") };
        const id = q.name() ?? lab[key];
        const x: Ctrl = { ...(c.ctrls.find((o) => same(o.id, id)) ?? { id, kind: key, on, from: 10, to: 60, depth: 25, defl: 0, min: key === "flap" ? 0 : -25, max: key === "flap" ? 35 : 25, skin: 0 }) };
        while (!q.done) {
          const w = q.word();
          if (w === "from") x.from = q.num("pc", 0, 100);
          else if (w === "to") x.to = q.num("pc", 0, 100);
          else if (w === "chord") x.depth = q.num("pc", 8, 50);
          else if (w === "defl") x.defl = q.num("deg", -45, 45);
          else if (w === "skin") x.skin = q.num("len", 0.3, 100);
          else if (w === "lim") [x.min, x.max] = [q.num("deg", -45, 0), q.num("deg", 0, 45)];
          else unknown();
        }
        if (x.to - x.from < 2) q.bad(tr("od {0} do {1} %: konec musí být aspoň o 2 % dál než začátek", x.from, x.to));
        if (x.defl < x.min || x.defl > x.max) q.bad(tr("výchylka {0}° je mimo meze {1} až {2}°", x.defl, x.min, x.max));
        put(c.ctrls, x);
        return;
      }
      case "pod": {
        const id = q.name() ?? "M";
        const p: Pod = { ...(c.pods.find((o) => same(o.id, id)) ?? { id, at: [0, 0, 0] as V3, d: 1000, len: 2000, skin: 3, engine: 0 }) };
        while (!q.done) {
          const w = q.word();
          if (w === "at") p.at = q.at();
          else if (w === "d") p.d = q.num("len", 100, 10_000);
          else if (w === "len") p.len = q.num("len", 150, 30_000);
          else if (w === "skin") p.skin = q.num("len", 0.5, 50);
          else if (w === "engine") p.engine = q.num("kg", 0, 50_000);
          else if (w === "asm") p.asm = q.name() || q.bad(tr("za slovo sestava patří název otevřené sestavy motoru v uvozovkách, třeba: sestava \"Motor\""));
          else unknown();
        }
        put(c.pods, p);
        return;
      }
      case "gear": {
        const id = q.name() ?? tr("hlavní");
        const g: Gear = { ...(c.gears.find((o) => same(o.id, id)) ?? { id, at: [0, 0, 0] as V3, n: 2, d: 800, w: 300, wheelKg: 60, leg: 160, up: false, legKg: 0 }) };
        while (!q.done) {
          const w = q.word();
          if (w === "at") g.at = q.at();
          else if (w === "n") g.n = q.num("n", 2, 6);
          else if (w === "wheel") [g.d, g.w, g.wheelKg] = [q.num("len", 50, 4000), q.num("len", 20, 1500), q.num("kg", 0.05, 3000)];
          else if (w === "leg") g.leg = q.num("len", 10, 1500);
          else if (w === "legkg") g.legKg = q.num("kg", 0, 20_000);
          else if (w === "up") g.up = true;
          else unknown();
        }
        if (g.n % 2) q.bad(tr("kol na jedné noze může být 2, 4 nebo 6"));
        put(c.gears, g);
        return;
      }
      case "mass": {
        const id = q.name() ?? q.bad(tr("hmota potřebuje název v uvozovkách, třeba \"Palivo\""));
        const m: Mass = { ...(c.masses.find((o) => same(o.id, id)) ?? { id, kg: 0, at: [0, 0, 0] as V3, pair: false }) };
        if (q.isNum()) m.kg = q.num("kg", 0, 1e6);
        while (!q.done) {
          const w = q.word();
          if (w === "at") m.at = q.at();
          else if (w === "pair") m.pair = true;
          else unknown();
        }
        if (!(m.kg > 0)) {
          c.masses = c.masses.filter((o) => !same(o.id, id));
          return;
        }
        put(c.masses, m);
        return;
      }
    }
  };
  // bez trupu i nosné plochy není co stavět: vezme se ukázka a ostatní části ji mění
  const first = (p: string) => KEYS.find(([, w]) => w.includes(toks(p)[0]?.f))?.[0] ?? "";
  if (!bare && !parts.some((p) => ["sample", "full", "body", "wing", "htail", "vtail", "seg"].includes(first(p)))) parts.unshift("ukázka");
  for (const p of parts) clause(p, true);
  if (box.body) {
    const b = box.body;
    if (!b.rings) {
      if (!b.len || !b.w || !b.h) throw new Error(tr("drak: trup potřebuje délku a průměr (nebo šířku a výšku), třeba: trup délka 59 m průměr 5,8 m; nebo řezy"));
      const nose = b.nose ?? 1.4 * b.w;
      const tail = b.tail ?? 3 * b.w;
      if (nose + tail > b.len) throw new Error(tr("drak: příď {0} a záď {1} mm jsou dohromady delší než trup {2} mm", Math.round(nose), Math.round(tail), Math.round(b.len)));
      c.body = { rings: rings(b.len, b.w, b.h, nose, tail), skin: b.skin, shape: { len: b.len, w: b.w, h: b.h, nose, tail } };
    } else c.body = { rings: b.rings, skin: b.skin };
  }
  c.text = src.join("; ");
  return c;
}

/** táž část: podle zapsaného i přeloženého názvu */
const same = (a: string, b: string): boolean => fold(a) === fold(b) || fold(nameOf(a)) === fold(b);

/** null = jiný příkaz */
export function parseAirframeLine(line: string): AirframeCmd | null {
  const m = line.trim().match(/^([^\s;]+)[\s;]*([\s\S]*)$/);
  if (!m || !HEAD.includes(fold(m[1]))) return null;
  const parts = m[2].split(";").map((x) => x.trim()).filter(Boolean);
  const rest = parts.filter((x) => !/^(bez kolizi|no clash|ohne kollision)$/.test(fold(x)));
  if (rest.length === 1 && /^(hmotnost|hmotnosti|weight|weigh|gewicht)$/.test(fold(rest[0]))) return { op: "weigh", clash: rest.length === parts.length };
  return { op: "build", craft: parseCraft(rest.join(";")), clash: rest.length === parts.length };
}
