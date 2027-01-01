/** Vlna 28, 3T28-01 – hrubý odhad materiálu a času. Přesná čísla dá až kráječ; rozsah říká, jak moc hrubý odhad je. */
import type { Setup, Tech } from "./tech";

export type Bill = {
  /** vytištěný materiál dílu a podpor mm³ */ part: number; support: number;
  /** hmotnost g */ mass: number;
  /** vrstev */ count: number;
  /** čas s a jeho rozsah */ time: number; range: [number, number];
};
export type Load = { volume: number; area: number; height: number; support: number; copies: number };

/** objem vytištěné struny: plný obvod a dno, uvnitř výplň */
export function plastic(volume: number, area: number, s: Setup): number {
  const shell = Math.min(volume, area * s.walls * s.line);
  return shell + (volume - shell) * s.infill;
}
export function estimate(tech: Tech, s: Setup, q: Load): Bill {
  const n = q.copies;
  const part = n * (tech === "fff" ? plastic(q.volume, q.area, s) : q.volume);
  const support = n * q.support * s.dense;
  const count = Math.max(1, Math.ceil(q.height / s.layer - 1e-6));
  const mass = ((part + support) * s.density) / 1000;
  let time: number;
  let spread: [number, number];
  if (tech === "fff") {
    time = (part + support) / (s.layer * s.line * s.speed) + count * s.pause * n;
    spread = [0.6, 1.6];
  } else if (tech === "resin") {
    time = count * s.pause;
    spread = [0.6, 1.8];
  } else {
    time = count * s.pause + part / s.melt;
    spread = [0.5, 2];
  }
  return { part, support, mass, count, time, range: [time * spread[0], time * spread[1]] };
}
