/**
 * Vlna 28, LT28-11 – kresba přístrojů (SVG, vlastní podoba podle barev firmy). Každý přístroj má stálé pozadí `face` a pohyblivou část
 * `live`; okno přepisuje jen pohyblivou, obrázek z příkazu složí obojí. Ručička i číslo tak jdou všude z téhož výpočtu.
 * Přístroj má 200 × 200 dílků. Údaj mimo stupnici nechá ručičku na dorazu a řekne to; chybějící údaj ukáže „bez údaje“.
 */
import { cadLocale, getLang, tr } from "../i18n";
import { RAD } from "../w28let/plane";
import type { LogInfo } from "../w28let/log";
import type { Readings } from "./read";

export type Units = "metric" | "aviation";
export type Look = "light" | "dark";
export type Ctx = { units: Units; look: Look; info?: LogInfo; /** mez rychlosti m/s */ vmax?: number };
const PAL = {
  light: { card: "#ffffff", well: "#f6f5f5", ink: "#272425", dim: "#5f5d5e", line: "#c4bfc0", sky: "#8fb8d8", land: "#b08a63", on: "#ffffff", mark: "#272425", brand: "#c92e26", amber: "#9a5b00", ok: "#1f7a4d", bug: "#0b62a8" },
  dark: { card: "#1f1d1e", well: "#2b2829", ink: "#f4f2f2", dim: "#b9b5b6", line: "#5a5657", sky: "#2f6690", land: "#70512f", on: "#ffffff", mark: "#ffffff", brand: "#ff6b62", amber: "#ffb74a", ok: "#5cc98f", bug: "#6db8ff" },
};
const KT = 1852 / 3600;
const FT = 0.3048;
const no = () => tr("bez údaje");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** číslo s pevným počtem míst; záporná nula se nepíše */
export const fix = (v: number, d = 0): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toLocaleString(cadLocale(), { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−");
const r2 = (v: number) => Math.round(v * 100) / 100 + 0;

// ── kreslení
type Col = (typeof PAL)["light"];
const text = (x: number, y: number, s: string, c: string, size = 13, o: { a?: "start" | "middle" | "end"; b?: boolean } = {}) =>
  `<text x="${r2(x)}" y="${r2(y)}" fill="${c}" font-size="${size}" text-anchor="${o.a ?? "middle"}"${o.b ? ' font-weight="700"' : ""}>${esc(s)}</text>`;
const line = (x1: number, y1: number, x2: number, y2: number, c: string, w = 1.5) => `<path d="M${r2(x1)} ${r2(y1)}L${r2(x2)} ${r2(y2)}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
const rect = (x: number, y: number, w: number, h: number, c: string, rx = 0) => `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(Math.max(0, w))}" height="${r2(Math.max(0, h))}" fill="${c}"${rx ? ` rx="${rx}"` : ""}/>`;
/** bod na kružnici; úhel od svislice po směru hodin */
const on = (r: number, deg: number, cx = 100, cy = 100): [number, number] => [cx + r * Math.sin(deg * RAD), cy - r * Math.cos(deg * RAD)];
const arc = (r: number, a0: number, a1: number, c: string, w: number, cx = 100, cy = 100) => {
  const [p, q] = [on(r, a0, cx, cy), on(r, a1, cx, cy)];
  return `<path d="M${p.map(r2).join(" ")}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${q.map(r2).join(" ")}" stroke="${c}" stroke-width="${w}" fill="none"/>`;
};
const needle = (deg: number, r: number, c: string, w = 4, cx = 100, cy = 100) => `<path data-needle="" d="M${cx - w / 2} ${cy + 10}L${cx - w / 2} ${cy - r + 9}L${cx} ${cy - r}L${cx + w / 2} ${cy - r + 9}L${cx + w / 2} ${cy + 10}Z" fill="${c}" transform="rotate(${r2(deg)} ${cx} ${cy})"/>`;
/** podklad pod číslem, jen tak široký, aby ručičku zakryl co nejmíň */
const plate = (s: string, size: number, y: number, c: Col) => rect(97 - s.length * size * 0.28, y, 6 + s.length * size * 0.56, size, c.card, 3);
const title = (s: string, c: Col) => text(100, 12, s, c.dim, 12.5);
/** chybějící údaj */
const empty = (c: Col, y = 104) => rect(52, y - 17, 96, 25, c.well, 4) + text(100, y, no(), c.dim, 14);
const out = (c: Col, y = 168) => text(100, y, tr("mimo stupnici"), c.brand, 12, { b: true });

/** stupnice: hodnoty na krajích a jim odpovídající úhly */
export type Scale = { lo: number; hi: number; a0: number; a1: number; major: number; minor: number };
/** úhel ručičky; za koncem stupnice stojí na dorazu */
export function angleOf(s: Scale, v: number): { a: number; over: boolean } {
  const k = Math.min(1, Math.max(0, (v - s.lo) / (s.hi - s.lo)));
  return { a: s.a0 + k * (s.a1 - s.a0), over: v < s.lo || v > s.hi };
}
function dial(s: Scale, c: Col, label: (v: number) => string, r = 82): string {
  let t = arc(r, s.a0, s.a1, c.line, 1.5);
  for (let k = 0; k <= Math.round((s.hi - s.lo) / s.minor); k++) {
    const v = s.lo + k * s.minor;
    const { a } = angleOf(s, v);
    const big = Math.abs(v / s.major - Math.round(v / s.major)) < 1e-6;
    t += line(...on(r, a), ...on(r - (big ? 10 : 5), a), big ? c.ink : c.line, big ? 2 : 1.2);
    if (big) {
      const [x, y] = on(r - 21, a);
      t += text(x, y + 4.5, label(v), c.ink, 13);
    }
  }
  return t;
}
export const speedScale = (x: Pick<Ctx, "units" | "info">): Scale => {
  const fast = !x.info || x.info.engines.some((e) => e.kind !== "prop");
  const hi = x.units === "metric" ? (fast ? 800 : 400) : fast ? 450 : 250;
  return { lo: 0, hi, a0: -140, a1: 140, major: fast ? (hi === 800 ? 100 : 50) : 50, minor: fast && hi === 800 ? 20 : 10 };
};
export const varioScale = (x: Pick<Ctx, "units">): Scale => (x.units === "metric" ? { lo: -20, hi: 20, a0: -240, a1: 60, major: 5, minor: 1 } : { lo: -4, hi: 4, a0: -240, a1: 60, major: 1, minor: 0.2 });
export const TURN_SCALE: Scale = { lo: -6, hi: 6, a0: -60, a1: 60, major: 3, minor: 1 };
export const ALPHA_SCALE: Scale = { lo: -10, hi: 20, a0: -130, a1: 70, major: 5, minor: 1 };
/** kulička: dílků na stupeň a doraz */
export const BALL = { per: 3, max: 45 };
/** horizont: dílků na stupeň sklonu */
export const PITCH = 2.6;
const kmh = (x: Pick<Ctx, "units">) => (x.units === "metric" ? 3.6 : 1 / KT);
const meters = (x: Pick<Ctx, "units">) => (x.units === "metric" ? 1 : 1 / FT);
const climb = (x: Pick<Ctx, "units">) => (x.units === "metric" ? 1 : 60 / FT / 1000);
const WIND: Record<string, string[]> = { cs: ["S", "V", "J", "Z"], en: ["N", "E", "S", "W"], de: ["N", "O", "S", "W"] };

export type GaugeId = "speed" | "horizon" | "altitude" | "vario" | "heading" | "turn" | "alpha" | "engines" | "fuel" | "pressure" | "surfaces";
export type Gauge = { id: GaugeId; name: () => string; face: (x: Ctx) => string; live: (r: Readings, x: Ctx) => string; /** totéž slovy */ say: (r: Readings, x: Ctx) => string };
const pal = (x: Ctx) => PAL[x.look];
/** otáčky dmychadla a jádra motorů; zná je jen motor zadaný strojem */
function turns(r: Readings): string {
  if (!r.engines.length || r.engines.every((e) => e.fan === undefined)) return `${tr("otáčky")}: ${no()}`;
  const one = (v: number | undefined) => (v === undefined ? "–" : fix(100 * v));
  const all = (k: "fan" | "core") => r.engines.slice(0, 4).map((e) => one(e[k])).join(" ");
  return `N1 ${all("fan")} · N2 ${all("core")} %`;
}
const or = (v: number | undefined, f: (v: number) => string) => (v === undefined ? no() : f(v));
const hdgDeg = (v: number) => Math.round(v / RAD) % 360;
const SURF = () => [["e", tr("Výškovka")], ["a", tr("Křidélka")], ["rud", tr("Směrovka")], ["f", tr("Klapky")], ["s", tr("Rušiče")]] as const;
const spareTime = (s: number) => (s >= 360_000 ? "> 99 h" : `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} h`);
const gearText = (g: number) => (g > 0.995 ? tr("dole") : g < 0.005 ? tr("zasunutý") : tr("v pohybu {0} %", fix(100 * g)));

export const GAUGES: readonly Gauge[] = [
  {
    id: "speed", name: () => tr("Přístrojová rychlost"),
    face: (x) => {
      const [c, s] = [pal(x), speedScale(x)];
      const red = x.vmax === undefined ? "" : arc(82, Math.min(s.a1 - 1, angleOf(s, x.vmax * kmh(x)).a), s.a1, c.brand, 5);
      return title(tr("RYCHLOST"), c) + dial(s, c, (v) => (v % (s.hi > 400 ? 100 : 50) ? "" : fix(v))) + red;
    },
    live: (r, x) => {
      const c = pal(x);
      if (r.ias === undefined) return empty(c);
      const v = r.ias * kmh(x);
      const q = angleOf(speedScale(x), v);
      return needle(q.a, 74, c.ink) + plate(fix(v), 25, 110, c) + rect(80, 134, 40, 18, c.card) + text(100, 131, fix(v), c.ink, 25, { b: true }) + text(100, 148, `${x.units === "metric" ? "km/h" : "kt"}`, c.dim, 13) + (q.over ? out(c, 170) : "") + text(100, 190, r.mach === undefined ? "" : `M ${fix(r.mach, 2)}`, c.dim, 13);
    },
    say: (r, x) => or(r.ias, (v) => `${fix(v * kmh(x))} ${x.units === "metric" ? "km/h" : "kt"}`),
  },
  {
    id: "horizon", name: () => tr("Umělý horizont"),
    face: (x) => {
      const c = pal(x);
      return `<defs><clipPath id="kabina-hz"><circle cx="100" cy="100" r="80"/></clipPath></defs>` + title(tr("HORIZONT"), c);
    },
    live: (r, x) => {
      const c = pal(x);
      if (r.pitch === undefined || r.roll === undefined) return empty(c);
      const [p, f] = [r.pitch / RAD, r.roll / RAD];
      let ladder = "";
      for (let k = -80; k <= 80; k += 10) {
        if (!k || Math.abs(k - p) > 32) continue;
        const y = 100 - k * PITCH;
        const w = k % 20 ? 14 : 24;
        ladder += line(100 - w, y, 100 + w, y, c.on, 1.6) + (k % 20 ? "" : text(100 + w + 13, y + 4.5, fix(Math.abs(k)), c.on, 12));
      }
      const ball = `<g clip-path="url(#kabina-hz)"><g data-roll="" transform="rotate(${r2(-f)} 100 100)"><g data-pitch="" transform="translate(0 ${r2(p * PITCH)})">${rect(-200, -500, 600, 600, c.sky)}${rect(-200, 100, 600, 600, c.land)}${line(-200, 100, 400, 100, c.on, 2.4)}${ladder}</g></g></g>`;
      let ring = "";
      for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) ring += line(...on(80, a), ...on(a % 30 ? 75 : 71, a), c.on, a % 30 ? 1.4 : 2.2);
      const ptr = `<path d="M100 31L94 42L106 42Z" fill="${c.on}" stroke="${c.mark}" stroke-width=".6" transform="rotate(${r2(-f)} 100 100)"/>`;
      const me = `<path d="M50 100H80L87 108M150 100H120L113 108" stroke="#272425" stroke-width="6.5" fill="none"/><path d="M50 100H80L87 108M150 100H120L113 108" stroke="#ffd23f" stroke-width="3.5" fill="none"/><circle cx="100" cy="100" r="3" fill="#ffd23f" stroke="#272425"/>`;
      return ball + ring + ptr + me + `<circle cx="100" cy="100" r="80" fill="none" stroke="${c.line}" stroke-width="1.5"/>` + text(6, 194, `${fix(p, 1)}°`, c.ink, 15, { a: "start", b: true }) + text(194, 194, `${fix(Math.abs(f), 0)}° ${Math.abs(f) < 0.5 ? "" : f > 0 ? tr("vpravo") : tr("vlevo")}`.trim(), c.ink, 15, { a: "end", b: true });
    },
    say: (r) => (r.pitch === undefined || r.roll === undefined ? no() : tr("příď {0}°, náklon {1}°", fix(r.pitch / RAD, 1), fix(r.roll / RAD, 1))),
  },
  {
    id: "altitude", name: () => tr("Výškoměr"),
    face: (x) => {
      const c = pal(x);
      let t = title(tr("VÝŠKA"), c);
      for (let k = 0; k < 50; k++) {
        const big = k % 5 === 0;
        t += line(...on(82, k * 7.2), ...on(big ? 72 : 77, k * 7.2), big ? c.ink : c.line, big ? 2 : 1.2);
        if (big) {
          const [px, py] = on(61, k * 7.2);
          t += text(px, py + 5, String(k / 5), c.ink, 14);
        }
      }
      return t;
    },
    live: (r, x) => {
      const c = pal(x);
      if (r.alt === undefined) return empty(c);
      const v = r.alt * meters(x);
      const turn = (per: number) => ((((v % per) + per) % per) / per) * 360;
      return needle(turn(10_000), 46, c.dim, 8) + needle(turn(1000), 74, c.ink) + plate(fix(v), 22, 108, c) + rect(86, 130, 28, 17, c.card) + text(100, 127, fix(v), c.ink, 22, { b: true }) + text(100, 143, x.units === "metric" ? "m" : "ft", c.dim, 13) + text(100, 196, `QNH ${fix(r.qnh / 100, r.qnh % 100 ? 1 : 0)} hPa`, c.dim, 12.5);
    },
    say: (r, x) => or(r.alt, (v) => `${fix(v * meters(x))} ${x.units === "metric" ? "m" : "ft"}`),
  },
  {
    id: "vario", name: () => tr("Variometr"),
    face: (x) => title(tr("STOUPÁNÍ"), pal(x)) + dial(varioScale(x), pal(x), (v) => fix(Math.abs(v))),
    live: (r, x) => {
      const c = pal(x);
      if (r.vs === undefined) return empty(c);
      const v = r.vs * climb(x);
      const q = angleOf(varioScale(x), v);
      const m = x.units === "metric";
      return needle(q.a, 74, c.ink) + text(138, 97, `${v > 0 && fix(v, m ? 1 : 2) !== fix(0, m ? 1 : 2) ? "+" : ""}${m ? fix(v, 1) : fix(v * 1000)}`, c.ink, 19, { b: true }) + text(138, 113, m ? "m/s" : "ft/min", c.dim, 12.5) + (q.over ? out(c, 196) : "");
    },
    say: (r, x) => or(r.vs, (v) => (x.units === "metric" ? `${fix(v, 1)} m/s` : `${fix((v * 60) / FT)} ft/min`)),
  },
  {
    id: "heading", name: () => tr("Kurz"),
    face: (x) => title(tr("KURZ"), pal(x)) + `<path d="M100 20L94 30L106 30Z" fill="${pal(x).brand}"/>`,
    live: (r, x) => {
      const c = pal(x);
      if (r.hdg === undefined) return empty(c);
      const h = r.hdg / RAD;
      let rose = "";
      for (let k = 0; k < 36; k++) {
        const big = k % 3 === 0;
        rose += line(...on(76, k * 10), ...on(big ? 67 : 71, k * 10), big ? c.ink : c.line, big ? 2 : 1.2);
        if (big) rose += `<g transform="rotate(${k * 10} 100 100)">${text(100, 49, k % 9 ? String(k) : WIND[getLang()][k / 9], k % 9 ? c.ink : c.brand, 14, { b: !(k % 9) })}</g>`;
      }
      const bug = r.ap?.on && r.ap.psi !== undefined ? `<path d="M92 19H108V25H103L100 29L97 25H92Z" fill="${c.bug}" transform="rotate(${r2(r.ap.psi / RAD)} 100 100)"/>` : "";
      return `<g data-rose="" transform="rotate(${r2(-h)} 100 100)">${rose}${bug}</g>` + text(100, 110, `${String(hdgDeg(r.hdg)).padStart(3, "0")}°`, c.ink, 26, { b: true });
    },
    say: (r) => or(r.hdg, (v) => `${hdgDeg(v)}°`),
  },
  {
    id: "turn", name: () => tr("Zatáčkoměr a skluz"),
    face: (x) => {
      const c = pal(x);
      let t = title(tr("ZATÁČKA A SKLUZ"), c) + arc(74, -60, 60, c.line, 1.5);
      for (const v of [-6, -3, 0, 3, 6]) t += line(...on(74, v * 10), ...on(62, v * 10), v % 2 ? c.brand : c.ink, v % 6 ? 4 : 2);
      t += text(34, 84, "L", c.dim, 14) + text(166, 84, getLang() === "cs" ? "P" : "R", c.dim, 14);
      return t + `<rect x="42" y="140" width="116" height="22" rx="11" fill="${c.well}" stroke="${c.line}"/>` + line(87, 138, 87, 164, c.ink, 2) + line(113, 138, 113, 164, c.ink, 2);
    },
    live: (r, x) => {
      const c = pal(x);
      let t = "";
      if (r.turn === undefined) t += empty(c);
      else {
        const q = angleOf(TURN_SCALE, r.turn / RAD);
        t += needle(q.a, 66, c.ink) + text(100, 131, `${fix(Math.abs(r.turn / RAD), 1)} °/s`, c.ink, 16, { b: true }) + (q.over ? text(100, 54, tr("mimo stupnici"), c.brand, 12, { b: true }) : "");
      }
      if (r.ball === undefined) return t + text(100, 156, no(), c.dim, 13);
      const d = (r.ball / RAD) * BALL.per;
      const over = Math.abs(d) > BALL.max;
      return t + `<circle data-ball="" cx="${r2(100 + Math.max(-BALL.max, Math.min(BALL.max, d)))}" cy="151" r="9" fill="${over ? c.brand : c.ink}"/>` + text(100, 184, `${tr("skluz")} ${fix(Math.abs(r.ball / RAD), 1)}° ${Math.abs(r.ball / RAD) < 0.05 ? "" : r.ball > 0 ? tr("vpravo") : tr("vlevo")}`.trim(), c.dim, 13);
    },
    say: (r) => `${or(r.turn, (v) => `${fix(v / RAD, 1)} °/s`)}; ${tr("skluz")} ${or(r.ball, (v) => `${fix(v / RAD, 1)}°`)}`,
  },
  {
    id: "alpha", name: () => tr("Úhel náběhu a přetížení"),
    face: (x) => title(tr("NÁBĚH A PŘETÍŽENÍ"), pal(x)) + dial(ALPHA_SCALE, pal(x), (v) => fix(v)),
    live: (r, x) => {
      const c = pal(x);
      const top = r.amax === undefined ? "" : arc(82, angleOf(ALPHA_SCALE, r.amax / RAD).a, ALPHA_SCALE.a1, c.brand, 5);
      const g = text(100, 190, `${tr("přetížení")} ${or(r.nz, (v) => `${fix(v, 2)} g`)}`, c.ink, 15, { b: true });
      if (r.alpha === undefined) return empty(c) + g;
      const q = angleOf(ALPHA_SCALE, r.alpha / RAD);
      return top + needle(q.a, 74, c.ink) + text(128, 148, `${fix(r.alpha / RAD, 1)}°`, c.ink, 23, { b: true }) + (q.over ? out(c, 168) : "") + g;
    },
    say: (r) => `${or(r.alpha, (v) => `${fix(v / RAD, 1)}°`)}, ${tr("přetížení")} ${or(r.nz, (v) => `${fix(v, 2)} g`)}`,
  },
  {
    id: "engines", name: () => tr("Motory"),
    face: (x) => title(tr("MOTORY – TAH"), pal(x)),
    live: (r, x) => {
      const c = pal(x);
      const n = r.engines.length;
      if (!n) return empty(c);
      const w = Math.min(60, 180 / n);
      const x0 = 100 - (w * n) / 2;
      let t = "";
      r.engines.forEach((e, i) => {
        const m = x0 + w * (i + 0.5);
        const b = Math.min(20, w * 0.45);
        t += rect(m - b / 2, 42, b, 88, c.well, 2) + `<rect x="${r2(m - b / 2)}" y="42" width="${r2(b)}" height="88" fill="none" stroke="${c.line}"/>`;
        if (e.n !== undefined) {
          const h = 88 * Math.min(1, Math.max(0, e.n));
          t += `<rect data-bar="" x="${r2(m - b / 2)}" y="${r2(130 - h)}" width="${r2(b)}" height="${r2(h)}" fill="${c.ink}"/>`;
        }
        if (n <= 4) t += text(m, 36, e.n === undefined ? "–" : `${fix(100 * e.n)} %`, c.ink, 14, { b: true }) + text(m, 147, e.thrust === undefined ? no() : `${fix(e.thrust / 1000, e.thrust < 99_950 ? 1 : 0)} kN`, c.ink, 14);
        else t += text(m, 36, String(i + 1), c.dim, 12);
      });
      const all = r.engines.every((e) => e.thrust !== undefined) ? r.engines.reduce((a, e) => a + e.thrust!, 0) : undefined;
      if (n > 1) t += text(100, 168, `${tr("celkem")} ${or(all, (v) => `${fix(v / 1000, 1)} kN`)}`, c.ink, 14);
      return t + text(100, 190, turns(r), c.dim, 13);
    },
    say: (r) => (r.engines.length ? r.engines.map((e, i) => `${i + 1}: ${or(e.n, (v) => `${fix(100 * v)} %`)} ${or(e.thrust, (v) => `${fix(v / 1000, 1)} kN`)}`).join("; ") + `; ${turns(r).replace(": ", " ")}` : no()),
  },
  {
    id: "fuel", name: () => tr("Palivo"),
    face: (x) => {
      const c = pal(x);
      let t = title(tr("PALIVO"), c) + arc(72, -90, 90, c.line, 1.5, 100, 108);
      for (let k = 0; k <= 4; k++) t += line(...on(72, -90 + 45 * k, 100, 108), ...on(62, -90 + 45 * k, 100, 108), c.ink, 2);
      return t + text(44, 124, "0", c.ink, 14) + text(156, 124, tr("plno"), c.ink, 13);
    },
    live: (r, x) => {
      const c = pal(x);
      if (!r.fuel) return empty(c);
      const { kg, share, flow, last } = r.fuel;
      return (share === undefined ? empty(c, 90) : needle(-90 + 180 * Math.min(1, Math.max(0, share)), 62, c.ink, 4, 100, 108)) + text(100, 146, or(kg, (v) => `${fix(v)} kg`), c.ink, 21, { b: true }) + text(100, 168, `${tr("spotřeba")} ${or(flow, (v) => `${fix(3600 * v)} kg/h`)}`, c.dim, 13) + text(100, 189, `${tr("vydrží")} ${last === undefined ? (flow === 0 ? "–" : no()) : spareTime(last)}`, c.ink, 14);
    },
    say: (r) => (r.fuel ? or(r.fuel.kg, (v) => `${fix(v)} kg`) : no()),
  },
  {
    id: "pressure", name: () => tr("Tlak okruhů"),
    face: (x) => title(tr("HYDRAULIKA"), pal(x)),
    live: (r, x) => {
      const c = pal(x);
      const n = r.circuits.length;
      if (!n) return empty(c) + text(100, 130, tr("letadlo nemá okruhy"), c.dim, 12.5);
      let t = "";
      r.circuits.forEach((q, i) => {
        const m = 100 + (i - (n - 1) / 2) * 56;
        t += rect(m - 11, 44, 22, 100, c.well, 2);
        if (q.set) t += rect(m - 11, 102, 22, 42, c.card) + `<rect x="${m - 11}" y="102" width="22" height="42" fill="none" stroke="${c.brand}"/>`;
        t += `<rect x="${m - 11}" y="44" width="22" height="100" fill="none" stroke="${c.line}"/>`;
        // stupnice je 0 až 120 % nastaveného tlaku
        const h = q.p === undefined || !q.set ? undefined : 100 * Math.min(1, Math.max(0, q.p / q.set / 1.2));
        const low = !!q.set && q.p !== undefined && q.p < 0.5 * q.set;
        if (h !== undefined) t += `<rect data-bar="" x="${m - 8}" y="${r2(144 - h)}" width="16" height="${r2(h)}" fill="${low ? c.brand : c.ink}"/>` + line(m - 16, 144 - 100 / 1.2, m + 16, 144 - 100 / 1.2, c.ok, 2.5);
        t += text(m, 37, "ABC"[i], c.ink, 15, { b: true }) + text(m, 164, q.p === undefined ? "–" : fix(q.p / 1e5), low ? c.brand : c.ink, 17, { b: true });
      });
      return t + text(100, 186, "bar", c.dim, 13);
    },
    say: (r) => (r.circuits.length ? r.circuits.map((q, i) => `${"ABC"[i]} ${or(q.p, (v) => `${fix(v / 1e5)} bar`)}`).join("; ") : no()),
  },
  {
    id: "surfaces", name: () => tr("Kormidla, klapky a podvozek"),
    face: (x) => {
      const c = pal(x);
      return title(tr("KORMIDLA A PODVOZEK"), c) + SURF().map(([, l], i) => text(6, 42 + 27 * i, l, c.ink, 13, { a: "start" })).join("") + text(6, 190, tr("Podvozek"), c.ink, 13, { a: "start" });
    },
    live: (r, x) => {
      const c = pal(x);
      let t = "";
      SURF().forEach(([k], i) => {
        const y = 38 + 27 * i;
        const { v, lim } = r.surf[k];
        if (v === undefined || !lim || !(lim[1] > lim[0])) return void (t += text(194, y + 4, no(), c.dim, 13, { a: "end" }));
        const at = (q: number) => 74 + 76 * Math.min(1, Math.max(0, (q - lim[0]) / (lim[1] - lim[0])));
        t += rect(74, y - 3, 76, 6, c.well, 3) + `<rect x="74" y="${y - 3}" width="76" height="6" rx="3" fill="none" stroke="${c.line}"/>` + line(at(0), y - 7, at(0), y + 7, c.dim, 1.5) + `<rect data-slide="${k}" x="${r2(at(v) - 3)}" y="${y - 8}" width="6" height="16" rx="2" fill="${c.ink}"/>` + text(195, y + 4.5, `${fix(v / RAD, 1)}°`, c.ink, 13.5, { a: "end", b: true });
      });
      const g = r.gear;
      const col = g === undefined ? c.dim : g > 0.995 ? c.ok : g < 0.005 ? c.ink : c.amber;
      return t + text(195, 190, or(g, gearText), col, 13.5, { a: "end", b: true }) + (g === undefined ? "" : `<circle cx="76" cy="185.500" r="6" fill="${g > 0.995 ? c.ok : g < 0.005 ? "none" : c.amber}" stroke="${col}" stroke-width="2"/>`);
    },
    say: (r) => `${SURF().map(([k, l]) => `${l} ${or(r.surf[k].v, (v) => `${fix(v / RAD, 1)}°`)}`).join("; ")}; ${tr("Podvozek")} ${or(r.gear, gearText)}`,
  },
];
export const cardColor = (look: Look): string => PAL[look].card;
export const svgOf = (g: Gauge, r: Readings, x: Ctx): string => g.face(x) + `<g data-live="">${g.live(r, x)}</g>`;

/** celá přístrojová deska jako obrázek */
export function panelSvg(r: Readings, x: Ctx, o: { cols?: number; title?: string } = {}): string {
  const cols = o.cols ?? 4;
  const [G, H] = [208, 34 + 20 * Math.max(1, r.warn.length)];
  const rows = Math.ceil(GAUGES.length / cols);
  const c = pal(x);
  const [w, h] = [cols * G + 8, rows * G + H + 8];
  const warn = r.warn.length ? r.warn.map((q, i) => text(w / 2, 46 + 20 * i, q.text, q.level === "warn" ? c.brand : c.amber, 15, { b: true })).join("") : text(w / 2, 46, tr("bez výstrah"), c.dim, 13);
  const cells = GAUGES.map((g, i) => `<g transform="translate(${8 + (i % cols) * G} ${H + 8 + Math.floor(i / cols) * G})">${rect(0, 0, 200, 200, c.card, 8)}${svgOf(g, r, x)}</g>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Roboto, Arial, sans-serif">${rect(0, 0, w, h, c.well)}${text(w / 2, 22, `${o.title ? `${o.title} – ` : ""}${tr("čas {0} s", fix(r.t, 1))}`, c.ink, 15, { b: true })}${warn}${cells}</svg>`;
}
