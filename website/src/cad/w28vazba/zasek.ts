/**
 * ZV28-06: zaseknutý mechanismus – ke které poloze motor dojel, která vazba brání, které díly to jsou a které spolu drhnou,
 * a příkaz, po kterém studie projde. Čistě z výsledku studie; popisná věta je v motion.ts (`motionFindings`).
 */
import { isFault } from "../clash-rules";
import { fmtPt, leafLabel, nf, pathA, pathB } from "../clash-report";
import { tr } from "../i18n";
import type { MotionResult, MotionStep } from "../motion";
import { mateComps } from "../motion-quasi";
import type { CadDoc, Mate, Vec3 } from "../types";

export type Jam = {
  step: number;
  t: number;
  /** motor (pořadí od 1), žádaná a dosažená hodnota */
  motor?: number;
  want?: number;
  reached?: number;
  unit?: "mm" | "°";
  /** vazby, které brání: číslo v seznamu, název */
  mates: { no: number; name: string }[];
  /** díly těch vazeb a jejich poloha při zaseknutí */
  parts: { name: string; at: Vec3 }[];
  /** dvojice, které se v té poloze kříží */
  rub: { a: string; b: string; at?: Vec3 }[];
  /** příkaz s rozsahem, který mechanismus dovolí */
  cmd?: string;
};

const real = (c: { cls?: string }) => !c.cls || isFault(c.cls as never);
/** číslo do příkazu dolů k výchozí poloze: dosažená hodnota se zaokrouhlí dovnitř rozsahu */
const inside = (from: number, to: number) => {
  const k = to >= from ? Math.floor(to * 1000 + 1e-6) : Math.ceil(to * 1000 - 1e-6);
  return k / 1000 + 0;
};

/** zaseknutí od kroku `s0`; null = krok je v pořádku */
export function jamAt(res: MotionResult, doc: CadDoc, s0: MotionStep): Jam | null {
  if (!s0.status) return null;
  const mates = res.mates ?? doc.mates ?? [];
  const find = (id: string) => mates.find((m) => m.id === id);
  const mi = res.motors.findIndex((_m, i) => (s0.reached ? Math.abs(s0.reached[i] - s0.motors[i]) > 1e-3 : (s0.devs ?? []).some((d) => d.motor === i)));
  const own = mi >= 0 ? find(res.motors[mi].mate) : undefined;
  const block = [...new Set((s0.devs ?? []).filter((d) => d.motor === undefined).map((d) => d.id))].map(find).filter((m): m is Mate => !!m && m !== own);
  const comps = [...new Set([...(own ? mateComps(own) : []), ...block.flatMap((m) => mateComps(m))])];
  const name = (id: string) => leafLabel(doc, [id]);
  const at = (id: string) => (s0.place[id]?.position ?? doc.components?.find((c) => c.id === id)?.placement.position ?? [0, 0, 0]) as Vec3;
  // drhnutí: poslední krok před zaseknutím, zaseknutý krok a kontakt nalezený mezi nimi
  const near = res.steps.filter((s) => s.i <= s0.i && s.i >= s0.i - 1).flatMap((s) => s.clashes ?? []);
  const rub = new Map(near.filter(real).map((c) => [`${pathA(c).join("/")}|${pathB(c).join("/")}`, { a: leafLabel(doc, pathA(c)), b: leafLabel(doc, pathB(c)), ...(c.at ? { at: c.at } : {}) }]));
  const mo = mi >= 0 ? res.motors[mi] : undefined;
  // poslední hodnota, kterou motor opravdu splnil; u kroku na mezi je to dosažená poloha
  const ok = [...res.steps].reverse().find((s) => s.i < s0.i && !s.status);
  const reached = mi >= 0 ? (s0.reached?.[mi] ?? ok?.motors[mi]) : undefined;
  const plain = mo && !mo.legs?.length && !(mo.keys && mo.keys.length > 1) && !mo.phase && !mo.window && !mo.back && own;
  const end = reached !== undefined && mo ? inside(mo.from, reached) : undefined;
  const c = (v: number) => String(Math.round(v * 1e6) / 1e6 + 0);
  return {
    step: s0.i,
    t: Math.round(s0.t * 1e4) / 1e4,
    ...(mi >= 0 ? { motor: mi + 1, want: s0.motors[mi], unit: mo!.kind === "rotary" ? "°" as const : "mm" as const } : {}),
    ...(reached !== undefined && Number.isFinite(reached) ? { reached } : {}),
    mates: block.map((m) => ({ no: mates.indexOf(m) + 1, name: m.name ?? m.type })),
    parts: comps.map((id) => ({ name: name(id), at: at(id) })),
    rub: [...rub.values()].slice(0, 5),
    ...(plain && end !== undefined && Number.isFinite(end) && Math.abs(end - mo!.from) > 1e-3
      ? { cmd: `pohyb motor ${mo!.kind === "rotary" ? "rotační" : "lineární"} vazba ${mates.indexOf(own!) + 1} ${c(mo!.from)}..${c(end)}${mo!.speed && mo!.ranged ? ` ${mo!.kind === "rotary" ? `ot/min ${c(mo!.speed)}` : `rychlost ${c(mo!.speed)}`}` : ""} kroky ${doc.motion?.steps ?? res.steps.length - 1}${mo!.atLimit === "error" ? " na mezi chyba" : ""}` }
      : {}),
  };
}

/** dovětek věty o zaseknutí: díly s polohou, drhnoucí dvojice, příkaz */
export function jamText(j: Jam): string {
  const out: string[] = [];
  if (j.parts.length) out.push(tr("díly: {0}", j.parts.slice(0, 4).map((p) => `„${p.name}“ ${fmtPt(p.at)}`).join(", ")));
  if (j.rub.length) out.push(tr("drhnou o sebe: {0}", j.rub.map((r) => `„${r.a}“ × „${r.b}“${r.at ? ` ${fmtPt(r.at)}` : ""}`).join(", ")));
  if (j.reached !== undefined && j.motor) out.push(tr("motor {0} jde bez zaseknutí do {1} {2}", j.motor, nf(j.reached, 3), j.unit ?? ""));
  if (j.cmd) out.push(tr("rada: zkrať rozsah ({0}), nebo uvolni bránící vazbu", j.cmd));
  return out.length ? ` · ${out.join(" · ")}` : "";
}
/** strojová část na konec řádku `= … motion` – první zaseknutí studie */
export function jamKv(res: MotionResult, doc?: CadDoc): string {
  const s = res.steps.find((q) => q.status);
  const j = s && doc ? jamAt(res, doc, s) : null;
  if (!j) return "";
  const q = (l: string[]) => `"${l.join(";").replace(/"/g, "'")}"`;
  return ` jam=step:${j.step},t:${j.t}${j.motor ? `,motor:${j.motor}` : ""}${j.want !== undefined ? `,want:${Math.round(j.want * 1e3) / 1e3}` : ""}${j.reached !== undefined ? `,reached:${Math.round(j.reached * 1e3) / 1e3}` : ""} jam-mates=${j.mates.map((m) => m.no).join(",") || "-"} jam-parts=${q(j.parts.map((p) => p.name))}${j.rub.length ? ` jam-rub=${q(j.rub.map((r) => `${r.a}×${r.b}`))}` : ""}${j.cmd ? ` jam-cmd=${q([j.cmd])}` : ""}`;
}
