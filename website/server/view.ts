/** Podoba úlohy pro uživatele a podepsané odkazy na soubory (SV28-01, SV28-06). */
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Service } from "./service";
import { REASON, type Lang } from "./texts";
import type { Job, OutFile } from "./store";

export const MIME: Record<string, string> = { step: "model/step", pdf: "application/pdf", dxf: "image/vnd.dxf", dwg: "image/vnd.dwg", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", stl: "model/stl", mcad: "application/json", json: "application/json", csv: "text/csv; charset=utf-8", txt: "text/plain; charset=utf-8", zip: "application/zip", "3mf": "model/3mf", glb: "model/gltf-binary" };
/** soubory pro člověka; obrázek modelu má vlastní adresu */
export const shown = (j: Job): { f: OutFile; n: number }[] => j.outs.map((f, n) => ({ f, n })).filter((x) => !x.f.inner);
export const previewOf = (j: Job): number => j.outs.findIndex((f) => f.preview);

export function jobJson(j: Job, s: Service, lang: Lang): Record<string, unknown> {
  const before = j.status === "queued" ? [...s.jobs.values()].filter((x) => x.status === "queued" && x.created < j.created).length : undefined;
  return {
    id: j.id,
    kind: j.spec.kind === "tool" ? j.spec.tool : "script",
    status: j.status,
    ...(j.ended ? { ok: j.ok ?? false } : {}),
    ...(j.reason ? { reason: j.reason, message: REASON[j.reason][lang] } : {}),
    created: new Date(j.created).toISOString(),
    ...(j.started ? { started: new Date(j.started).toISOString() } : {}),
    ...(j.ended ? { ended: new Date(j.ended).toISOString(), expires: new Date(j.expires!).toISOString() } : {}),
    ...(before !== undefined ? { ahead: before } : {}),
    ...(j.progress && !j.ended ? { progress: j.progress } : {}),
    attempts: j.runs,
    minutes_limit: j.minutes,
    seconds: Math.round(j.usedSec * 10) / 10,
    peak_mb: j.peakMB,
    ...(j.ended ? { result: j.result ?? {}, files: shown(j).map(({ f, n }) => ({ n, name: f.name, format: f.format, bytes: f.bytes, sha256: f.sha256 })), preview: previewOf(j) >= 0, protocol: j.text !== undefined } : {}),
  };
}

/* ───────── odkaz na jeden soubor: číslo úlohy, pořadí, konec platnosti a podpis ───────── */
const LINK_MS = 15 * 60_000;
const sign = (key: Buffer, s: string) => createHmac("sha256", key).update(`odkaz:${s}`).digest("base64url").slice(0, 32);
export function linkPath(key: Buffer, j: Job, n: number, now = Date.now()): string {
  const s = `${j.id}.${n}.${Math.ceil((now + LINK_MS) / 1000)}`;
  return `/d/${s}.${sign(key, s)}`;
}
export function readLink(key: Buffer, v: string, now = Date.now()): { id: string; n: number } | null {
  const m = /^((S-[0-9a-z]{20})\.(\d{1,5})\.(\d{1,12}))\.([\w-]{32})$/.exec(v);
  if (!m || Number(m[4]) * 1000 < now) return null;
  return timingSafeEqual(Buffer.from(sign(key, m[1])), Buffer.from(m[5])) ? { id: m[2], n: Number(m[3]) } : null;
}
