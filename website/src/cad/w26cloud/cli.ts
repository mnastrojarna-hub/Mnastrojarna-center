/**
 * Cloudová mezipaměť v CLI (vlna 26, C1): jen s přepínačem `--cloud[=dní]` nebo MNCAD_CLOUD. Klíče uložených sestav jsou
 * v `~/.mncad/cloud.json` (jen pro vlastníka). Na nic se neptá.
 */
import fs from "node:fs";
import path from "node:path";
import type { KernelClient } from "../kernel-client";
import { sealKeyFile } from "../w25jobfix/job-seal";
import { LIVE_DEFAULT_KEY } from "../live/config";
import { getSaved } from "./asm";
import { CLOUD_DAYS, setCloudConfig } from "./config";
import { setCloudHost } from "./host";
import { clampDays, setCloudStore } from "./state";

export type CloudInit = { days: number; /** jiný server (jen tento počítač nebo https) */ url?: string; /** kopie z repozitáře: na skutečný server nikdy */ block?: boolean };

/** `--cloud`, `--cloud=5`, MNCAD_CLOUD=1 / 5; null = vypnuto */
export function cloudInit(opt: string | true | undefined, env: Record<string, string | undefined>, block: boolean): CloudInit | null {
  const v = opt ?? env.MNCAD_CLOUD?.trim();
  if (!v || (typeof v === "string" && /^(0|off|vyp|aus|false|no)$/i.test(v))) return null;
  const url = env.MNCAD_CLOUD_URL?.trim().replace(/\/+$/, "");
  // MNCAD_CLOUD=1 je „zapnout“, --cloud=1 jeden den
  const days = opt !== undefined ? (opt === true ? CLOUD_DAYS : clampDays(opt)) : Number(v) > 1 ? clampDays(v) : CLOUD_DAYS;
  return { days, ...(url && /^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)(:|$))/.test(url) ? { url } : block ? { block: true } : {}) };
}

/** vlákno běhu: nastaví server, úložiště klíčů a volby */
export function installCloud(c: CloudInit | undefined): void {
  if (!c || c.block) setCloudConfig(null);
  else if (c.url) setCloudConfig({ url: c.url, key: LIVE_DEFAULT_KEY });
  const file = path.join(path.dirname(sealKeyFile()), "cloud.json");
  setCloudStore({
    read: () => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null),
    write: (s) => {
      if (s === null) return fs.rmSync(file, { force: true });
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      const tmp = `${file}.${process.pid}`;
      fs.writeFileSync(tmp, s, { mode: 0o600 });
      fs.renameSync(tmp, file);
    },
  });
  setCloudHost({ allowed: () => !!c, days: () => c?.days ?? CLOUD_DAYS });
}

/** jádro, které díly dříve uložené sestavy vezme z cloudu (jeden díl = přesná stavba, tu dělá jádro) */
export function withCloud<K extends Pick<KernelClient, "asmParts" | "asmKnow">>(kernel: K, version: string): K {
  const build = kernel.asmParts;
  return {
    ...kernel,
    asmParts: async (parts, offset, total, lod, drop) => {
      if (parts.length < 2) return build(parts, offset, total, lod, drop);
      const got = new Map<string, Awaited<ReturnType<typeof build>>[number]>();
      const hits = await getSaved(parts, version, (l) => l.forEach((r) => got.set(r.key, r))).catch(() => new Set<string>());
      const rest = parts.filter((p) => !hits.has(p.key));
      if (hits.size) await kernel.asmKnow(parts.filter((p) => hits.has(p.key)));
      if (rest.length) for (const r of await build(rest, (offset ?? 0) + hits.size, total ?? parts.length, lod, drop)) got.set(r.key, r);
      return parts.map((p) => got.get(p.key)).filter((r): r is NonNullable<typeof r> => !!r);
    },
  };
}
